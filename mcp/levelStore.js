// Shared storage, editing operations, and headless playtest simulator for the MCP server.
// Uses the exact same schema & validator modules as the web editor.

import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
import {
  CABINET_KIND,
  DISPENSER_SLOT,
  createDefaultCategories,
  createDefaultLevels,
  normalizeLevel,
  parseCabinetKind,
  exportLevelToJson
} from '../js/schema.js';
import {
  validateLevel,
  syncBoxQueueWithItems,
  shuffleBoardItems
} from '../js/validator.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, '..');
export const BUILTIN_LEVELS_PATH = path.join(REPO_ROOT, 'js', 'builtinLevels.js');
export const DATA_LEVELS_DIR = path.join(REPO_ROOT, 'data', 'levels');

export function getCategories() {
  return createDefaultCategories();
}

export function resolveCategoryId(ref, categories, allowNull = false) {
  if (ref === null || ref === undefined || ref === '') {
    if (allowNull) return null;
    throw new Error('Category reference cannot be empty.');
  }
  if (typeof ref === 'object' && ref.displayName) {
    ref = ref.displayName;
  }
  const key = String(ref).trim().toLowerCase();
  const found = categories.find(
    (c) =>
      c.id.toLowerCase() === key ||
      c.displayName.toLowerCase() === key ||
      (c.guid && c.guid.toLowerCase() === key)
  );
  if (!found) {
    throw new Error(
      `Unknown category "${ref}". Call list_categories to see valid category IDs and displayNames.`
    );
  }
  return found.id;
}

export function normalizeExternalLevelInput(input, categories, fallbackName = 'New_Level') {
  if (!input || typeof input !== 'object') {
    throw new Error('Level input must be an object.');
  }

  const levelName = String(input.levelName || fallbackName).trim();
  const id =
    input.id ||
    levelName.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') ||
    `lvl_${Date.now()}`;

  const cabinets = (input.cabinets || []).map((cab) => ({
    kind: parseCabinetKind(cab.kind),
    slots: (cab.slots || []).map((slot) => ({
      items: (slot.items || []).map((it) => {
        if (it === null || it === undefined) {
          return { categoryId: null, spriteIndex: 0 };
        }
        const rawCat = it.categoryId !== undefined ? it.categoryId : it.category;
        const categoryId = resolveCategoryId(rawCat, categories, true);
        return {
          categoryId,
          spriteIndex: categoryId == null ? 0 : Math.max(0, Number(it.spriteIndex) || 0)
        };
      })
    }))
  }));

  const boxQueue = (input.boxQueue || []).map((b) => {
    const rawCat = b.categoryId !== undefined ? b.categoryId : b.category;
    return {
      categoryId: resolveCategoryId(rawCat, categories, false),
      capacity: Math.max(1, Number(b.capacity) || 3)
    };
  });

  const cabinetLocks = (input.cabinetLocks || []).map((lock) => {
    const rawCat = lock.categoryId !== undefined ? lock.categoryId : lock.category;
    const categoryId = resolveCategoryId(rawCat, categories, true);
    return {
      cabinet: Math.max(0, Number(lock.cabinet) || 0),
      count: categoryId ? 0 : Math.max(0, Number(lock.count) || 0),
      categoryId
    };
  });

  const emptyCells = Array.isArray(input.emptyCells)
    ? input.emptyCells.map((c) => Math.trunc(Number(c))).filter((c) => Number.isFinite(c))
    : [];

  return normalizeLevel({
    id,
    levelName,
    moveLimit: Math.max(1, Number(input.moveLimit) || 20),
    columns: Math.max(1, Number(input.columns) || 2),
    visibleBoxCount: Math.max(1, Number(input.visibleBoxCount) || 2),
    visibleRowsWhenFalling: Math.max(0, Number(input.visibleRowsWhenFalling) || 0),
    cabinets,
    emptyCells,
    boxQueue,
    cabinetLocks
  });
}

// Always reads fresh from js/builtinLevels.js on disk so external edits are picked up.
export function loadAllLevels() {
  if (!fs.existsSync(BUILTIN_LEVELS_PATH)) {
    return createDefaultLevels();
  }
  const text = fs.readFileSync(BUILTIN_LEVELS_PATH, 'utf8');
  const match = text.match(/export const BUILTIN_LEVEL_DEFS\s*=\s*(\[[\s\S]*\]);/);
  if (!match) {
    return createDefaultLevels();
  }
  const parsed = JSON.parse(match[1]);
  return parsed.map(normalizeLevel);
}

export function saveAllLevels(levels, categories = getCategories()) {
  const normalized = levels.map(normalizeLevel);
  const updatedAt = new Date().toISOString();

  // 1. Update js/builtinLevels.js (compact JSON to keep bundle fast & well under GitHub 1MB contents limit)
  const jsOut =
    '// Synced from Unity Assets/_Project/Data/Levels & MCP Level Server\n' +
    `export const BUILTIN_LEVELS_UPDATED_AT = ${JSON.stringify(updatedAt)};\n` +
    'export const BUILTIN_LEVEL_DEFS = ' +
    JSON.stringify(normalized) +
    ';\n';
  fs.writeFileSync(BUILTIN_LEVELS_PATH, jsOut, 'utf8');

  // 2. Write clean normalized JSON files to data/levels/<levelName>.json
  fs.mkdirSync(DATA_LEVELS_DIR, { recursive: true });
  const expectedFiles = new Set();
  for (const lvl of normalized) {
    const safeName = lvl.levelName.replace(/[^a-zA-Z0-9_-]+/g, '_') || lvl.id;
    const fileName = `${safeName}.json`;
    expectedFiles.add(fileName);
    const jsonObj = exportLevelToJson(lvl, categories, 'normalized');
    fs.writeFileSync(
      path.join(DATA_LEVELS_DIR, fileName),
      JSON.stringify(jsonObj, null, 2) + '\n',
      'utf8'
    );
  }
  // Remove stale JSON files for deleted levels
  for (const existing of fs.readdirSync(DATA_LEVELS_DIR)) {
    if (existing.endsWith('.json') && !expectedFiles.has(existing)) {
      fs.unlinkSync(path.join(DATA_LEVELS_DIR, existing));
    }
  }

  return { updatedAt, count: normalized.length };
}

export const DEPLOY_BRANCH = 'deploy';

function git(cwd, args) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe']
  }).trim();
}

function copyLevelsIntoDir(targetRepoDir) {
  const dstBuiltin = path.join(targetRepoDir, 'js', 'builtinLevels.js');
  fs.mkdirSync(path.dirname(dstBuiltin), { recursive: true });
  fs.copyFileSync(BUILTIN_LEVELS_PATH, dstBuiltin);

  const dstDataDir = path.join(targetRepoDir, 'data', 'levels');
  fs.mkdirSync(dstDataDir, { recursive: true });

  const srcFiles = new Set(
    fs.existsSync(DATA_LEVELS_DIR)
      ? fs.readdirSync(DATA_LEVELS_DIR).filter((f) => f.endsWith('.json'))
      : []
  );

  for (const f of srcFiles) {
    fs.copyFileSync(path.join(DATA_LEVELS_DIR, f), path.join(dstDataDir, f));
  }
  for (const existing of fs.readdirSync(dstDataDir)) {
    if (existing.endsWith('.json') && !srcFiles.has(existing)) {
      fs.unlinkSync(path.join(dstDataDir, existing));
    }
  }
}

/**
 * Commit js/builtinLevels.js and data/levels/*.json directly onto the `deploy` branch.
 * - If REPO_ROOT is currently on `deploy`, stages & commits in place.
 * - Otherwise, uses a temporary git worktree on `deploy` so the active branch is untouched.
 */
export function commitLevelsToDeployBranch({
  message = 'chore(levels): update levels via MCP',
  push = false
} = {}) {
  const currentBranch = git(REPO_ROOT, ['rev-parse', '--abbrev-ref', 'HEAD']);

  const commitInDir = (workDir) => {
    git(workDir, ['add', '-A', '--', 'js/builtinLevels.js', 'data/levels']);
    const staged = git(workDir, ['diff', '--cached', '--name-only']);
    if (!staged) {
      let pushed = false;
      if (push) {
        git(workDir, ['push', 'origin', DEPLOY_BRANCH]);
        pushed = true;
      }
      const sha = git(workDir, ['rev-parse', '--short', 'HEAD']);
      return {
        branch: DEPLOY_BRANCH,
        committed: false,
        pushed,
        commitSha: sha,
        message: 'No level changes to commit.'
      };
    }

    git(workDir, ['commit', '-m', message]);
    const sha = git(workDir, ['rev-parse', '--short', 'HEAD']);
    let pushed = false;
    if (push) {
      git(workDir, ['push', 'origin', DEPLOY_BRANCH]);
      pushed = true;
    }
    return {
      branch: DEPLOY_BRANCH,
      committed: true,
      pushed,
      commitSha: sha,
      commitMessage: message,
      files: staged.split(/\r?\n/).filter(Boolean)
    };
  };

  if (currentBranch === DEPLOY_BRANCH) {
    return commitInDir(REPO_ROOT);
  }

  // Ensure local `deploy` branch exists
  try {
    git(REPO_ROOT, ['rev-parse', '--verify', DEPLOY_BRANCH]);
  } catch {
    git(REPO_ROOT, ['branch', DEPLOY_BRANCH, `origin/${DEPLOY_BRANCH}`]);
  }

  const tmpWorktree = fs.mkdtempSync(path.join(os.tmpdir(), 'category-sort-deploy-'));
  try {
    git(REPO_ROOT, ['worktree', 'add', tmpWorktree, DEPLOY_BRANCH]);
    copyLevelsIntoDir(tmpWorktree);
    return commitInDir(tmpWorktree);
  } finally {
    try {
      git(REPO_ROOT, ['worktree', 'remove', '--force', tmpWorktree]);
    } catch {
      // Fallback cleanup if worktree remove fails
      fs.rmSync(tmpWorktree, { recursive: true, force: true });
      try {
        git(REPO_ROOT, ['worktree', 'prune']);
      } catch {
        // ignore
      }
    }
  }
}

export function findLevelIndex(levels, levelRef) {
  const key = String(levelRef || '').trim().toLowerCase();
  return levels.findIndex(
    (l) => l.levelName.toLowerCase() === key || l.id.toLowerCase() === key
  );
}

export function applyEditOps(level, ops, categories) {
  const draft = JSON.parse(JSON.stringify(level));
  if (!Array.isArray(draft.cabinetLocks)) draft.cabinetLocks = [];

  for (const op of ops) {
    if (!op || !op.op) throw new Error('Each operation must include an "op" field.');
    switch (op.op) {
      case 'set_params': {
        if (op.levelName !== undefined) draft.levelName = String(op.levelName).trim();
        if (op.moveLimit !== undefined) draft.moveLimit = Math.max(1, Number(op.moveLimit));
        if (op.columns !== undefined) draft.columns = Math.max(1, Number(op.columns));
        if (op.visibleBoxCount !== undefined) draft.visibleBoxCount = Math.max(1, Number(op.visibleBoxCount));
        if (op.visibleRowsWhenFalling !== undefined) {
          draft.visibleRowsWhenFalling = Math.max(0, Number(op.visibleRowsWhenFalling));
        }
        break;
      }

      case 'add_cabinet': {
        const kind = parseCabinetKind(op.kind);
        const slotCount = Math.max(1, Number(op.slotCount) || 3);
        const newCab = {
          kind,
          slots: Array.from({ length: slotCount }, () => ({ items: [] }))
        };
        if (op.index !== undefined && op.index >= 0 && op.index <= draft.cabinets.length) {
          draft.cabinets.splice(op.index, 0, newCab);
          draft.cabinetLocks.forEach((l) => {
            if (l.cabinet >= op.index) l.cabinet++;
          });
        } else {
          draft.cabinets.push(newCab);
        }
        break;
      }

      case 'remove_cabinet': {
        const ci = Number(op.cabinetIndex);
        if (ci < 0 || ci >= draft.cabinets.length) {
          throw new Error(`remove_cabinet: cabinetIndex ${ci} out of range.`);
        }
        draft.cabinets.splice(ci, 1);
        draft.cabinetLocks = draft.cabinetLocks
          .filter((l) => l.cabinet !== ci)
          .map((l) => (l.cabinet > ci ? { ...l, cabinet: l.cabinet - 1 } : l));
        break;
      }

      case 'set_cabinet_kind': {
        const ci = Number(op.cabinetIndex);
        const cab = draft.cabinets[ci];
        if (!cab) throw new Error(`set_cabinet_kind: cabinetIndex ${ci} out of range.`);
        cab.kind = parseCabinetKind(op.kind);
        if (cab.kind === CABINET_KIND.DISPENSER) {
          cab.slots.forEach((s, si) => {
            if (si !== DISPENSER_SLOT) s.items = [];
          });
        }
        break;
      }

      case 'set_slot_items': {
        const cab = draft.cabinets[Number(op.cabinetIndex)];
        const slot = cab?.slots[Number(op.slotIndex)];
        if (!slot) {
          throw new Error(`set_slot_items: invalid cabinetIndex/slotIndex (${op.cabinetIndex}, ${op.slotIndex}).`);
        }
        slot.items = (op.items || []).map((it) => {
          if (it === null || it === undefined) return { categoryId: null, spriteIndex: 0 };
          const rawCat = it.categoryId !== undefined ? it.categoryId : it.category;
          const categoryId = resolveCategoryId(rawCat, categories, true);
          return {
            categoryId,
            spriteIndex: categoryId == null ? 0 : Math.max(0, Number(it.spriteIndex) || 0)
          };
        });
        break;
      }

      case 'push_slot_item': {
        const cab = draft.cabinets[Number(op.cabinetIndex)];
        const slot = cab?.slots[Number(op.slotIndex)];
        if (!slot) {
          throw new Error(`push_slot_item: invalid cabinetIndex/slotIndex (${op.cabinetIndex}, ${op.slotIndex}).`);
        }
        const rawCat = op.categoryId !== undefined ? op.categoryId : op.category;
        const categoryId = resolveCategoryId(rawCat, categories, true);
        slot.items.push({
          categoryId,
          spriteIndex: categoryId == null ? 0 : Math.max(0, Number(op.spriteIndex) || 0)
        });
        break;
      }

      case 'remove_slot_item': {
        const cab = draft.cabinets[Number(op.cabinetIndex)];
        const slot = cab?.slots[Number(op.slotIndex)];
        const li = Number(op.layerIndex);
        if (!slot || li < 0 || li >= slot.items.length) {
          throw new Error(`remove_slot_item: invalid indices (${op.cabinetIndex}, ${op.slotIndex}, ${li}).`);
        }
        slot.items.splice(li, 1);
        break;
      }

      case 'swap_slots': {
        const cab = draft.cabinets[Number(op.cabinetIndex)];
        const sA = cab?.slots[Number(op.slotA)];
        const sB = cab?.slots[Number(op.slotB)];
        if (!sA || !sB) {
          throw new Error(`swap_slots: invalid indices in cabinet ${op.cabinetIndex}.`);
        }
        const tmp = sA.items;
        sA.items = sB.items;
        sB.items = tmp;
        break;
      }

      case 'set_cabinet_lock': {
        const ci = Number(op.cabinetIndex);
        if (ci < 0 || ci >= draft.cabinets.length) {
          throw new Error(`set_cabinet_lock: cabinetIndex ${ci} out of range.`);
        }
        draft.cabinetLocks = draft.cabinetLocks.filter((l) => l.cabinet !== ci);
        if (!op.unlock) {
          const rawCat = op.categoryId !== undefined ? op.categoryId : op.category;
          const categoryId = resolveCategoryId(rawCat, categories, true);
          draft.cabinetLocks.push({
            cabinet: ci,
            count: categoryId ? 0 : Math.max(1, Number(op.count) || 3),
            categoryId
          });
        }
        break;
      }

      case 'set_empty_cells': {
        draft.emptyCells = Array.isArray(op.emptyCells)
          ? op.emptyCells.map((c) => Math.trunc(Number(c))).filter((c) => Number.isFinite(c))
          : [];
        break;
      }

      case 'set_box_queue': {
        draft.boxQueue = (op.boxQueue || []).map((b) => {
          const rawCat = b.categoryId !== undefined ? b.categoryId : b.category;
          return {
            categoryId: resolveCategoryId(rawCat, categories, false),
            capacity: Math.max(1, Number(b.capacity) || 3)
          };
        });
        break;
      }

      case 'sync_box_queue': {
        syncBoxQueueWithItems(draft);
        break;
      }

      case 'shuffle_items': {
        shuffleBoardItems(draft);
        break;
      }

      default:
        throw new Error(`Unknown edit op "${op.op}".`);
    }
  }

  return normalizeLevel(draft);
}

/**
 * Headless playtest simulator mirroring Unity BoardModel / PlaytestSession:
 * - Cabinet-wide queue[0] -> queue[1] layer sync
 * - 3 open holding buffer slots (up to 5 if holdingOpen=5)
 * - Count locks (count down per collected item) & Category locks
 */
export function simulateLevel(level, categories, { trials = 20, holdingOpen = 3 } = {}) {
  const numTrials = Math.min(200, Math.max(1, Number(trials) || 20));
  const openSlots = Math.min(5, Math.max(1, Number(holdingOpen) || 3));

  let wins = 0;
  let deadlocks = 0;
  let outOfMoves = 0;
  let totalWinMoves = 0;
  let minWinMoves = Infinity;
  let maxWinMoves = 0;

  for (let t = 0; t < numTrials; t++) {
    const res = runSingleBotTrial(level, openSlots);
    if (res.status === 'won') {
      wins++;
      totalWinMoves += res.movesUsed;
      if (res.movesUsed < minWinMoves) minWinMoves = res.movesUsed;
      if (res.movesUsed > maxWinMoves) maxWinMoves = res.movesUsed;
    } else if (res.reason === 'out_of_moves') {
      outOfMoves++;
    } else {
      deadlocks++;
    }
  }

  const validation = validateLevel(level, categories);
  return {
    levelName: level.levelName,
    trials: numTrials,
    holdingOpen: openSlots,
    winRate: Number(((wins / numTrials) * 100).toFixed(1)),
    wins,
    deadlocks,
    outOfMoves,
    avgMovesOnWin: wins > 0 ? Number((totalWinMoves / wins).toFixed(1)) : null,
    minMovesOnWin: wins > 0 ? minWinMoves : null,
    maxMovesOnWin: wins > 0 ? maxWinMoves : null,
    moveLimit: level.moveLimit,
    validationStatus: validation.status,
    validationIssues: validation.issues
  };
}

function advanceCabinetLayers(cab) {
  let safety = 0;
  while (safety++ < 30) {
    const anyFront = cab.slots.some((s) => s.items.length > 0 && s.items[0].categoryId != null);
    const anyRem = cab.slots.some((s) => s.items.length > 0);
    if (anyFront || !anyRem) break;
    cab.slots.forEach((s) => {
      if (s.items.length > 0) s.items.shift();
    });
  }
}

function runSingleBotTrial(level, holdingOpen) {
  let movesLeft = level.moveLimit;
  let movesUsed = 0;
  const visibleBoxCount = level.visibleBoxCount;
  const cabinets = level.cabinets.map((cab) => {
    const c = {
      kind: cab.kind || CABINET_KIND.SHELF,
      slots: cab.slots.map((s) => ({ items: s.items.map((it) => ({ ...it })) }))
    };
    advanceCabinetLayers(c);
    return c;
  });
  const boxQueue = level.boxQueue.map((b) => ({
    categoryId: b.categoryId,
    capacity: b.capacity,
    filled: 0
  }));
  const holding = Array.from({ length: holdingOpen }, () => null);
  const locks = (level.cabinetLocks || []).map((l) => ({
    cabinet: l.cabinet,
    remainingCount: l.categoryId != null ? 0 : Math.max(0, l.count || 0),
    categoryId: l.categoryId ?? null,
    unlocked: false
  }));

  const isLocked = (ci) => locks.some((l) => l.cabinet === ci && !l.unlocked);

  const countDownLocks = () => {
    for (const l of locks) {
      if (!l.unlocked && l.categoryId == null && l.remainingCount > 0) {
        l.remainingCount--;
        if (l.remainingCount <= 0) l.unlocked = true;
        break;
      }
    }
  };

  const openCatLocks = (catId) => {
    if (boxQueue.some((b) => b.categoryId === catId)) return;
    for (const l of locks) {
      if (!l.unlocked && l.categoryId === catId) l.unlocked = true;
    }
  };

  const remainingItems = () => {
    let n = 0;
    for (const c of cabinets) {
      for (const s of c.slots) {
        for (const it of s.items) if (it.categoryId != null) n++;
      }
    }
    for (const h of holding) if (h) n++;
    return n;
  };

  let stepSafety = 0;
  while (stepSafety++ < 1000) {
    if (remainingItems() === 0 && boxQueue.length === 0) {
      return { status: 'won', movesUsed };
    }
    if (movesLeft <= 0) {
      return { status: 'lost', reason: 'out_of_moves', movesUsed };
    }

    const visible = boxQueue.slice(0, visibleBoxCount);
    const findBox = (catId) =>
      visible.findIndex((b) => b.categoryId === catId && b.filled < b.capacity);

    // 1. Prefer collecting directly from holding buffer if it matches a visible box
    const holdMatchIdx = holding.findIndex((h) => h && findBox(h.categoryId) !== -1);
    if (holdMatchIdx !== -1) {
      const item = holding[holdMatchIdx];
      const bIdx = findBox(item.categoryId);
      holding[holdMatchIdx] = null;
      movesLeft--;
      movesUsed++;
      boxQueue[bIdx].filled++;
      countDownLocks();
      if (boxQueue[bIdx].filled >= boxQueue[bIdx].capacity) {
        const doneCat = boxQueue[bIdx].categoryId;
        boxQueue.splice(bIdx, 1);
        openCatLocks(doneCat);
      }
      continue;
    }

    // 2. Collect any matching front item from an unlocked cabinet (randomized among matches)
    const directMoves = [];
    for (let ci = 0; ci < cabinets.length; ci++) {
      if (isLocked(ci)) continue;
      const cab = cabinets[ci];
      for (let si = 0; si < cab.slots.length; si++) {
        const top = cab.slots[si].items[0];
        if (top && top.categoryId != null) {
          const bIdx = findBox(top.categoryId);
          if (bIdx !== -1) directMoves.push({ ci, si, bIdx });
        }
      }
    }

    if (directMoves.length > 0) {
      const pick = directMoves[Math.floor(Math.random() * directMoves.length)];
      const cab = cabinets[pick.ci];
      const slot = cab.slots[pick.si];
      if (cab.kind === CABINET_KIND.DISPENSER) {
        slot.items.shift();
        advanceCabinetLayers(cab);
      } else {
        slot.items[0] = { categoryId: null, spriteIndex: 0 };
        advanceCabinetLayers(cab);
      }
      movesLeft--;
      movesUsed++;
      boxQueue[pick.bIdx].filled++;
      countDownLocks();
      if (boxQueue[pick.bIdx].filled >= boxQueue[pick.bIdx].capacity) {
        const doneCat = boxQueue[pick.bIdx].categoryId;
        boxQueue.splice(pick.bIdx, 1);
        openCatLocks(doneCat);
      }
      continue;
    }

    // 3. No direct match -> buffer a front item if a free buffer slot exists
    const freeBuf = holding.indexOf(null);
    if (freeBuf === -1) {
      return { status: 'lost', reason: 'deadlock', movesUsed };
    }

    const bufferCandidates = [];
    for (let ci = 0; ci < cabinets.length; ci++) {
      if (isLocked(ci)) continue;
      const cab = cabinets[ci];
      const hasBack = cab.slots.some((s) => s.items.length > 1);
      for (let si = 0; si < cab.slots.length; si++) {
        const top = cab.slots[si].items[0];
        if (top && top.categoryId != null) {
          bufferCandidates.push({ ci, si, weight: hasBack ? 3 : 1 });
        }
      }
    }

    if (bufferCandidates.length === 0) {
      return { status: 'lost', reason: 'deadlock', movesUsed };
    }

    // Prefer cabinets that have back items to uncover
    const preferred = bufferCandidates.filter((c) => c.weight > 1);
    const pool = preferred.length > 0 ? preferred : bufferCandidates;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    const cab = cabinets[pick.ci];
    const slot = cab.slots[pick.si];
    const item = { ...slot.items[0] };
    if (cab.kind === CABINET_KIND.DISPENSER) {
      slot.items.shift();
      advanceCabinetLayers(cab);
    } else {
      slot.items[0] = { categoryId: null, spriteIndex: 0 };
      advanceCabinetLayers(cab);
    }
    holding[freeBuf] = item;
    movesLeft--;
    movesUsed++;
  }

  return { status: 'lost', reason: 'deadlock', movesUsed };
}
