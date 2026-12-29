// Category Sort — Cloudflare Worker Remote MCP (Streamable HTTP) + Web Editor Sync API
// Commits level changes directly to GitHub's `deploy` branch (100% free tier).

import { exportLevelToJson, generateCSharpStructs } from '../../../js/schema.js';
import { validateLevel } from '../../../js/validator.js';
import { evaluateLevelWinrate, generateLevelBySpec } from '../../../js/botEvaluator.js';
import {
  getCategories,
  findLevelIndex,
  normalizeExternalLevelInput,
  applyEditOps
} from './opsAndSim.js';
import {
  getRepoConfig,
  loadLevelsFromGitHub,
  commitLevelsToGitHub,
  retryWhenBranchMoves
} from './githubStore.js';
import { levelFingerprint } from '../../../js/cloudSync.js';
import { solveLevel } from '../../../js/solver.js';

const SERVER_INFO = {
  name: 'category-sort-level-design-cloud',
  version: '1.0.0'
};

const SUPPORTED_PROTOCOL_VERSION = '2024-11-05';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-API-Key, Mcp-Session-Id'
};

const RULES_DOC = {
  summary: 'Category Sort level design rules and JSON schema (mirrors Unity LevelData + LevelEntries).',
  levelFields: {
    levelName: 'Unique level name, e.g. "Level_20"',
    difficulty: 'Optional "Normal" | "Hard" | "SuperHard". Sets the win reward in Unity. Omitted = Unity keeps the difficulty it already has.',
    moveLimit: 'Integer >= 1. Must be >= total non-empty items (usually totalItems + 4..12 buffer moves).',
    columns: 'Integer 1..8. Number of cabinet columns in grid layout (typically 2 or 3).',
    visibleBoxCount: 'Integer >= 1 (typically 2). Number of active boxes visible simultaneously.',
    visibleRowsWhenFalling: 'Integer >= 0. 0 = static cabinets; > 0 = falling cabinets (non-dispenser cabinets must have at most 1 layer).',
    cabinets: 'Array of { kind: 0|1, slots: [{ items: [{ category, spriteIndex }] }] }.',
    boxQueue: 'Array of { category, capacity } in arrival order. Sum of capacities per category MUST equal item count per category.',
    cabinetLocks: 'Array of { cabinet: <0-based index>, count: <int>, category: <string|null> }.'
  },
  cabinetRules: {
    slotCount: 'Each cabinet has 3 slots (indices 0, 1, 2).',
    kind0_Shelf: 'Standard shelf. Every slot MUST start with a non-empty front item (items[0]). Back layers (items[1..]) may use { category: null, spriteIndex: 0 } as empty spacers, but no back layer across all 3 slots may be completely empty.',
    kind1_Dispenser: 'Dispenser cabinet. Only slot index 1 holds items (max 10 items); slots 0 and 2 MUST be empty [].',
    layerUnlockRule: 'During gameplay, queue[1] of a shelf cabinet only unlocks after ALL queue[0] items across all 3 slots of that cabinet are removed.'
  },
  lockRules: {
    countLock: 'category = null, count >= 1. Counts down by 1 per item collected into any box, one lock at a time in list order.',
    categoryLock: 'category = <categoryName>, count = 0. Unlocks when all boxes of that category are completed. Must not create a circular deadlock.',
    constraints: 'At most 1 lock per cabinet; not every cabinet can be locked.'
  },
  bufferSlotRules: {
    openAtStart: 3,
    maxCapacity: 5,
    behavior: 'Clicking a non-matching cabinet item moves it to an open buffer slot (-1 move). Clicking a buffered item when its box is visible sorts it (-1 move). A blocked click (buffer full, or no box for a buffered item) also costs 1 move. The level is lost when every open slot is full and no reachable item matches a visible box.'
  }
};

const TOOLS = [
  {
    name: 'get_schema_and_rules',
    description: 'Get Category Sort level design rules, JSON schema, cabinet kinds, lock rules, buffer rules, and optional Unity C# structs.',
    inputSchema: {
      type: 'object',
      properties: {
        includeCSharp: { type: 'boolean', description: 'Include Unity C# JSON structs.' }
      }
    }
  },
  {
    name: 'list_categories',
    description: 'List all built-in categories with id, displayName, guid, spriteCount, and itemSprites[].',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'list_levels',
    description: 'List all levels from the GitHub deploy branch with summary stats and validation status.',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'get_level',
    description: 'Read a level by levelName or id from the GitHub deploy branch, returning JSON and validation report.',
    inputSchema: {
      type: 'object',
      properties: {
        levelName: { type: 'string', description: 'Level name (e.g. "Level_01") or id.' },
        format: { type: 'string', enum: ['normalized', 'embedded'] }
      },
      required: ['levelName']
    }
  },
  {
    name: 'create_level',
    description: 'Create a new level, validate it, and commit it directly onto the GitHub "deploy" branch.',
    inputSchema: {
      type: 'object',
      properties: {
        level: { type: 'object', description: 'Full level definition.' },
        autoSyncBoxQueue: { type: 'boolean' },
        overwrite: { type: 'boolean' },
        commitMessage: { type: 'string' }
      },
      required: ['level']
    }
  },
  {
    name: 'update_level',
    description: 'Patch or replace an existing level, validate it, and commit onto the GitHub "deploy" branch.',
    inputSchema: {
      type: 'object',
      properties: {
        levelName: { type: 'string' },
        patch: { type: 'object' },
        commitMessage: { type: 'string' }
      },
      required: ['levelName', 'patch']
    }
  },
  {
    name: 'edit_level_ops',
    description: 'Apply atomic edit ops to an existing level and commit onto the GitHub "deploy" branch. Ops: set_params, add_cabinet, remove_cabinet, set_cabinet_kind, set_slot_items, push_slot_item, remove_slot_item, swap_slots, set_cabinet_lock, set_box_queue, sync_box_queue, shuffle_items.',
    inputSchema: {
      type: 'object',
      properties: {
        levelName: { type: 'string' },
        ops: { type: 'array', items: { type: 'object' } },
        dryRun: { type: 'boolean' },
        commitMessage: { type: 'string' }
      },
      required: ['levelName', 'ops']
    }
  },
  {
    name: 'delete_level',
    description: 'Delete a level by levelName or id and commit onto the GitHub "deploy" branch.',
    inputSchema: {
      type: 'object',
      properties: {
        levelName: { type: 'string' },
        commitMessage: { type: 'string' }
      },
      required: ['levelName']
    }
  },
  {
    name: 'validate_level',
    description: 'Validate a saved level (by levelName) or an unsaved draft level JSON object.',
    inputSchema: {
      type: 'object',
      properties: {
        levelName: { type: 'string' },
        level: { type: 'object' }
      }
    }
  },
  {
    name: 'generate_level',
    description: 'Auto-generate a valid, solvable level by target difficulty (normal >95%, hard >65%, super_hard >40%), exact boxCount (= distinct categories, 1 box per category), optional specific categories, and optional trap config (dispensers, step locks, category locks). Any omitted parameter is chosen automatically. Saves & commits to the GitHub "deploy" branch by default.',
    inputSchema: {
      type: 'object',
      properties: {
        levelName: { type: 'string', description: 'Optional level name (defaults to next Level_XX).' },
        difficulty: {
          type: 'string',
          enum: ['normal', 'hard', 'super_hard'],
          description: 'Target winrate tier: normal (>95%), hard (>65%), super_hard (>40%). Default: normal.'
        },
        boxCount: {
          type: 'integer',
          description: 'Number of boxes (= number of distinct categories; 1 box per category). Optional.'
        },
        categories: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional list of specific category displayNames or IDs to include (remaining boxes filled with random distinct categories).'
        },
        boxCapacity: {
          description: 'Optional items per box: integer (e.g. 4) or [min, max] array (e.g. [3, 4]). Default: 3..4.'
        },
        columns: { type: 'integer', description: 'Optional grid columns (1..8).' },
        cabinetCount: { type: 'integer', description: 'Optional total cabinet count.' },
        visibleBoxCount: { type: 'integer', description: 'Optional visible active boxes (default: 2).' },
        visibleRowsWhenFalling: { type: 'integer', description: 'Optional falling rows (0 = static cabinets).' },
        moveLimit: { type: 'integer', description: 'Optional move limit (auto-calculated if omitted).' },
        traps: {
          type: 'object',
          description: 'Optional trap configuration.',
          properties: {
            dispenserCount: { type: 'integer', description: 'Number of Dispenser cabinets (1 slot queue each).' },
            dispenserItems: { type: 'integer', description: 'Queue length per Dispenser (2..10, default 5).' },
            stepLockCount: { type: 'integer', description: 'Number of step-locked cabinets.' },
            lockSteps: { type: 'integer', description: 'Steps to unlock each step lock (default auto/8).' },
            categoryLockCount: { type: 'integer', description: 'Number of category-locked cabinets.' }
          }
        },
        strategy: {
          type: 'string',
          enum: ['human', 'smart', 'casual'],
          description: 'Bot mode used to evaluate winrate (default: human — realistic fog-of-war + softmax).'
        },
        trials: {
          type: 'integer',
          enum: [100, 300, 500],
          description: 'Number of autoplay evaluation trials (default: 100).'
        },
        autoOrderBoxes: { type: 'boolean', description: 'Auto-arrange boxQueue order to find solvable layout (default: true).' },
        save: { type: 'boolean', description: 'Save and commit to GitHub deploy branch (default: true). Set false for dry-run.' },
        overwrite: { type: 'boolean', description: 'Overwrite if levelName already exists (default: false).' },
        commitMessage: { type: 'string', description: 'Optional custom commit message.' }
      }
    }
  },
  {
    name: 'simulate_level',
    description: 'Run headless playtest bot trials (Smart Bot or Casual Bot) on a saved or draft level to measure win rate, difficulty tier (Normal >95% / Hard >65% / Super Hard >40%), deadlocks, avg moves, and buffer peak.',
    inputSchema: {
      type: 'object',
      properties: {
        levelName: { type: 'string' },
        level: { type: 'object' },
        strategy: { type: 'string', enum: ['human', 'smart', 'casual'], description: 'Bot strategy (default: human).' },
        trials: { type: 'integer', description: 'Number of trials (1..500, default: 100).' },
        holdingOpen: { type: 'integer', description: 'Open buffer slots (1..5, default: 3).' }
      }
    }
  },
  {
    name: 'export_level_json',
    description: 'Export a saved level to Unity-compatible JSON ("normalized" or "embedded").',
    inputSchema: {
      type: 'object',
      properties: {
        levelName: { type: 'string' },
        format: { type: 'string', enum: ['normalized', 'embedded'] }
      },
      required: ['levelName']
    }
  }
];

function jsonResponse(obj, status = 200) {
  return new Response(JSON.stringify(obj, null, 2), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS
    }
  });
}

function checkAuth(request, env) {
  if (!env.API_KEY) return true;
  const auth = request.headers.get('Authorization') || '';
  const xKey = request.headers.get('X-API-Key') || '';
  const url = new URL(request.url);
  const qKey = url.searchParams.get('key') || '';
  const bearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  return bearer === env.API_KEY || xKey === env.API_KEY || qKey === env.API_KEY;
}

async function handleToolCall(env, name, args = {}) {
  const categories = getCategories();

  switch (name) {
    case 'get_schema_and_rules': {
      const result = { ...RULES_DOC };
      if (args.includeCSharp) {
        result.csharpNormalized = generateCSharpStructs('normalized');
        result.csharpEmbedded = generateCSharpStructs('embedded');
      }
      return result;
    }

    case 'list_categories': {
      const catById = new Map(categories.map((c) => [c.id, c]));
      return {
        count: categories.length,
        categories: categories.map((c) => ({
          id: c.id,
          displayName: c.displayName,
          parentId: c.parentId || null,
          parent: c.parentId ? (catById.get(c.parentId)?.displayName || '') : '',
          guid: c.guid,
          spriteCount: c.itemSprites.length,
          itemSprites: c.itemSprites
        }))
      };
    }

    case 'list_levels': {
      const { levels, updatedAt, branch, repo } = await loadLevelsFromGitHub(env);
      return {
        repo,
        branch,
        updatedAt,
        count: levels.length,
        levels: levels.map((lvl) => {
          const rep = validateLevel(lvl, categories);
          return {
            id: lvl.id,
            levelName: lvl.levelName,
            moveLimit: lvl.moveLimit,
            columns: lvl.columns,
            visibleBoxCount: lvl.visibleBoxCount,
            visibleRowsWhenFalling: lvl.visibleRowsWhenFalling || 0,
            cabinetCount: lvl.cabinets.length,
            dispenserCount: lvl.cabinets.filter((c) => c.kind === 1).length,
            boxCount: lvl.boxQueue.length,
            lockCount: (lvl.cabinetLocks || []).length,
            totalItems: rep.totalItems,
            validationStatus: rep.status,
            issueCount: rep.issues.length
          };
        })
      };
    }

    case 'get_level': {
      const { levels } = await loadLevelsFromGitHub(env);
      const idx = findLevelIndex(levels, args.levelName);
      if (idx === -1) throw new Error(`Level "${args.levelName}" not found.`);
      const lvl = levels[idx];
      const fmt = args.format === 'embedded' ? 'embedded' : 'normalized';
      return {
        level: exportLevelToJson(lvl, categories, fmt),
        validation: validateLevel(lvl, categories)
      };
    }

    case 'create_level': {
      const { levels } = await loadLevelsFromGitHub(env);
      const nextNum = String(levels.length + 1).padStart(2, '0');
      let newLevel = normalizeExternalLevelInput(args.level, categories, `Level_${nextNum}`);
      if (args.autoSyncBoxQueue && newLevel.boxQueue.length === 0) {
        newLevel = applyEditOps(newLevel, [{ op: 'sync_box_queue' }], categories);
      }

      const existingIdx = findLevelIndex(levels, newLevel.levelName);
      if (existingIdx !== -1 && !args.overwrite) {
        throw new Error(`Level "${newLevel.levelName}" already exists. Pass overwrite: true or use update_level.`);
      }
      if (existingIdx !== -1) levels[existingIdx] = newLevel;
      else levels.push(newLevel);

      const git = await commitLevelsToGitHub(env, levels, categories, {
        message:
          args.commitMessage ||
          `feat(levels): ${existingIdx !== -1 ? 'overwrite' : 'create'} ${newLevel.levelName}`,
        changedLevelNames: [newLevel.levelName]
      });

      return {
        saved: true,
        git,
        levelName: newLevel.levelName,
        validation: validateLevel(newLevel, categories),
        level: exportLevelToJson(newLevel, categories, 'normalized')
      };
    }

    case 'update_level': {
      const { levels } = await loadLevelsFromGitHub(env);
      const idx = findLevelIndex(levels, args.levelName);
      if (idx === -1) throw new Error(`Level "${args.levelName}" not found.`);
      const current = levels[idx];
      const merged = {
        ...exportLevelToJson(current, categories, 'normalized'),
        ...args.patch,
        id: current.id
      };
      const updated = normalizeExternalLevelInput(merged, categories, current.levelName);
      const renamed = updated.levelName !== current.levelName;
      levels[idx] = updated;

      const git = await commitLevelsToGitHub(env, levels, categories, {
        message: args.commitMessage || `chore(levels): update ${updated.levelName}`,
        changedLevelNames: [updated.levelName],
        deletedLevelNames: renamed ? [current.levelName] : []
      });

      return {
        saved: true,
        git,
        levelName: updated.levelName,
        validation: validateLevel(updated, categories),
        level: exportLevelToJson(updated, categories, 'normalized')
      };
    }

    case 'edit_level_ops': {
      const { levels } = await loadLevelsFromGitHub(env);
      const idx = findLevelIndex(levels, args.levelName);
      if (idx === -1) throw new Error(`Level "${args.levelName}" not found.`);
      const prevName = levels[idx].levelName;
      const updated = applyEditOps(levels[idx], args.ops || [], categories);
      const validation = validateLevel(updated, categories);

      let git = { committed: false };
      if (!args.dryRun) {
        levels[idx] = updated;
        git = await commitLevelsToGitHub(env, levels, categories, {
          message:
            args.commitMessage ||
            `chore(levels): edit ${updated.levelName} (${(args.ops || []).length} ops)`,
          changedLevelNames: [updated.levelName],
          deletedLevelNames: updated.levelName !== prevName ? [prevName] : []
        });
      }

      return {
        saved: !args.dryRun,
        git,
        levelName: updated.levelName,
        appliedOps: (args.ops || []).length,
        validation,
        level: exportLevelToJson(updated, categories, 'normalized')
      };
    }

    case 'delete_level': {
      const { levels } = await loadLevelsFromGitHub(env);
      const idx = findLevelIndex(levels, args.levelName);
      if (idx === -1) throw new Error(`Level "${args.levelName}" not found.`);
      if (levels.length <= 1) throw new Error('Cannot delete the last remaining level.');
      const [removed] = levels.splice(idx, 1);

      const git = await commitLevelsToGitHub(env, levels, categories, {
        message: args.commitMessage || `chore(levels): delete ${removed.levelName}`,
        deletedLevelNames: [removed.levelName]
      });

      return {
        deleted: removed.levelName,
        remainingCount: levels.length,
        git
      };
    }

    case 'validate_level': {
      let target;
      if (args.level) {
        target = normalizeExternalLevelInput(args.level, categories, 'Draft');
      } else if (args.levelName) {
        const { levels } = await loadLevelsFromGitHub(env);
        const idx = findLevelIndex(levels, args.levelName);
        if (idx === -1) throw new Error(`Level "${args.levelName}" not found.`);
        target = levels[idx];
      } else {
        throw new Error('Provide either "levelName" or "level".');
      }
      return {
        levelName: target.levelName,
        validation: validateLevel(target, categories),
        solution: solveLevel(target, categories)
      };
    }

    case 'generate_level': {
      const { levels } = await loadLevelsFromGitHub(env);
      const nextNum = String(levels.length + 1).padStart(2, '0');
      const levelName = String(args.levelName || `Level_${nextNum}`).trim();

      const existingIdx = findLevelIndex(levels, levelName);
      if (args.save !== false && existingIdx !== -1 && !args.overwrite) {
        throw new Error(`Level "${levelName}" already exists. Pass overwrite: true or choose another levelName.`);
      }

      const genRes = await generateLevelBySpec(categories, {
        ...args,
        levelName
      });

      let git = { committed: false };
      const shouldSave = args.save !== false;
      if (shouldSave) {
        if (existingIdx !== -1) levels[existingIdx] = genRes.level;
        else levels.push(genRes.level);

        git = await commitLevelsToGitHub(env, levels, categories, {
          message:
            args.commitMessage ||
            `feat(levels): generate ${genRes.level.levelName} (${genRes.tier.label}, ${genRes.report.winRate}% winrate)`,
          changedLevelNames: [genRes.level.levelName]
        });
      }

      return {
        saved: shouldSave,
        git,
        matchedDifficulty: genRes.matched,
        solvable: genRes.solvable,
        testedCandidates: genRes.testedCandidates,
        targetDifficulty: genRes.tier.label,
        evaluation: genRes.report,
        validation: validateLevel(genRes.level, categories),
        level: exportLevelToJson(genRes.level, categories, 'normalized')
      };
    }

    case 'simulate_level': {
      let target;
      if (args.level) {
        target = normalizeExternalLevelInput(args.level, categories, 'Draft');
      } else if (args.levelName) {
        const { levels } = await loadLevelsFromGitHub(env);
        const idx = findLevelIndex(levels, args.levelName);
        if (idx === -1) throw new Error(`Level "${args.levelName}" not found.`);
        target = levels[idx];
      } else {
        throw new Error('Provide either "levelName" or "level".');
      }
      return evaluateLevelWinrate(target, categories, {
        trials: args.trials ?? 100,
        strategy: args.strategy || 'human',
        holdingOpen: args.holdingOpen ?? 3
      });
    }

    case 'export_level_json': {
      const { levels } = await loadLevelsFromGitHub(env);
      const idx = findLevelIndex(levels, args.levelName);
      if (idx === -1) throw new Error(`Level "${args.levelName}" not found.`);
      const fmt = args.format === 'embedded' ? 'embedded' : 'normalized';
      return {
        levelName: levels[idx].levelName,
        format: fmt,
        json: exportLevelToJson(levels[idx], categories, fmt)
      };
    }

    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

function findTargetIndex(levels, targetId) {
  const byId = levels.findIndex((l) => l.id.toLowerCase() === targetId.toLowerCase());
  return byId !== -1 ? byId : findLevelIndex(levels, targetId);
}

// baseFingerprint: the version the editor started from. undefined = an older editor that does not send it
function isStaleSave(cloudLevel, baseFingerprint) {
  if (baseFingerprint === undefined || !cloudLevel) return false;
  return levelFingerprint(cloudLevel) !== baseFingerprint;
}

function conflictResponse(cloudLevel) {
  return jsonResponse({ error: 'Level changed since your last sync.', level: cloudLevel }, 409);
}

// PUT /api/levels/:id (Save/Create level -> commit to deploy)
async function saveLevelFromEditor(env, targetId, payload) {
  const categories = getCategories();
  const { levels } = await loadLevelsFromGitHub(env);
  const rawLevel = payload.level || payload;
  const normalized = normalizeExternalLevelInput(
    { ...rawLevel, id: rawLevel.id || targetId },
    categories,
    rawLevel.levelName || targetId
  );

  const idx = findTargetIndex(levels, targetId);
  const isAlreadySaved = idx !== -1 && levelFingerprint(levels[idx]) === levelFingerprint(normalized);
  if (!isAlreadySaved && isStaleSave(levels[idx], payload.baseFingerprint)) return conflictResponse(levels[idx]);

  const nameKey = normalized.levelName.toLowerCase();
  if (levels.some((l, i) => i !== idx && l.levelName.toLowerCase() === nameKey)) {
    return jsonResponse({ error: `Another level is already named "${normalized.levelName}".` }, 400);
  }

  const prevName = idx !== -1 ? levels[idx].levelName : null;
  if (idx !== -1) levels[idx] = normalized;
  else levels.push(normalized);

  const git = await commitLevelsToGitHub(env, levels, categories, {
    message:
      payload.commitMessage ||
      `${idx !== -1 ? 'chore(levels): save' : 'feat(levels): create'} ${normalized.levelName} via Web Editor`,
    changedLevelNames: [normalized.levelName],
    deletedLevelNames: prevName && prevName !== normalized.levelName ? [prevName] : []
  });
  return jsonResponse({ ok: true, level: normalized, git });
}

// DELETE /api/levels/:id
async function deleteLevelFromEditor(env, targetId, baseFingerprint) {
  const { levels } = await loadLevelsFromGitHub(env);
  const idx = findTargetIndex(levels, targetId);
  if (idx === -1) return jsonResponse({ error: `Level "${targetId}" not found.` }, 404);
  if (isStaleSave(levels[idx], baseFingerprint)) return conflictResponse(levels[idx]);
  if (levels.length <= 1) return jsonResponse({ error: 'Cannot delete the last remaining level.' }, 400);

  const [removed] = levels.splice(idx, 1);
  const git = await commitLevelsToGitHub(env, levels, getCategories(), {
    message: `chore(levels): delete ${removed.levelName} via Web Editor`,
    deletedLevelNames: [removed.levelName]
  });
  return jsonResponse({ ok: true, deleted: removed.levelName, git });
}

async function handleMcpJsonRpc(env, body) {
  const { id, method, params } = body || {};

  // Notification (no id) -> 202 Accepted
  if (id === undefined || id === null) {
    return new Response(null, { status: 202, headers: CORS_HEADERS });
  }

  if (method === 'initialize') {
    return jsonResponse({
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: params?.protocolVersion || SUPPORTED_PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: SERVER_INFO
      }
    });
  }

  if (method === 'ping') {
    return jsonResponse({ jsonrpc: '2.0', id, result: {} });
  }

  if (method === 'tools/list') {
    return jsonResponse({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
  }

  if (method === 'tools/call') {
    const toolName = params?.name;
    const toolArgs = params?.arguments || {};
    try {
      const data = await retryWhenBranchMoves(() => handleToolCall(env, toolName, toolArgs));
      return jsonResponse({
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: JSON.stringify(data, null, 2) }]
        }
      });
    } catch (err) {
      return jsonResponse({
        jsonrpc: '2.0',
        id,
        result: {
          isError: true,
          content: [{ type: 'text', text: `Error in ${toolName}: ${err.message}` }]
        }
      });
    }
  }

  return jsonResponse({
    jsonrpc: '2.0',
    id,
    error: { code: -32601, message: `Method not found: ${method}` }
  });
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/+$/, '') || '/';

    try {
      // Health check (always public)
      if (request.method === 'GET' && (pathname === '/' || pathname === '/api/health')) {
        const cfg = getRepoConfig(env);
        return jsonResponse({
          ok: true,
          server: SERVER_INFO,
          repo: `${cfg.owner}/${cfg.repo}`,
          branch: cfg.branch,
          endpoints: {
            mcp: '/mcp',
            levels: '/api/levels'
          }
        });
      }

      // Auth check for MCP & API routes
      if (!checkAuth(request, env)) {
        return jsonResponse({ error: 'Unauthorized: invalid or missing API key.' }, 401);
      }

      // Remote MCP Streamable HTTP endpoint
      if (pathname === '/mcp') {
        if (request.method === 'GET') {
          return jsonResponse({
            ok: true,
            protocol: 'MCP Streamable HTTP (JSON-RPC 2.0)',
            server: SERVER_INFO,
            toolsCount: TOOLS.length
          });
        }
        if (request.method === 'POST') {
          const body = await request.json();
          if (Array.isArray(body)) {
            const results = [];
            for (const item of body) {
              const res = await handleMcpJsonRpc(env, item);
              if (res.status !== 202) results.push(await res.json());
            }
            return jsonResponse(results);
          }
          return await handleMcpJsonRpc(env, body);
        }
        return jsonResponse({ error: 'Method not allowed' }, 405);
      }

      // Web Editor REST API: GET /api/levels
      if (pathname === '/api/levels' && request.method === 'GET') {
        const data = await loadLevelsFromGitHub(env);
        return jsonResponse({ ...data, checksConflicts: true });
      }

      const levelMatch = pathname.match(/^\/api\/levels\/([^/]+)$/);
      if (levelMatch && request.method === 'PUT') {
        const targetId = decodeURIComponent(levelMatch[1]);
        const payload = await request.json();
        return await retryWhenBranchMoves(() => saveLevelFromEditor(env, targetId, payload));
      }
      if (levelMatch && request.method === 'DELETE') {
        const targetId = decodeURIComponent(levelMatch[1]);
        const baseFingerprint = new URL(request.url).searchParams.get('baseFingerprint') ?? undefined;
        return await retryWhenBranchMoves(() => deleteLevelFromEditor(env, targetId, baseFingerprint));
      }

      return jsonResponse({ error: 'Not found' }, 404);
    } catch (err) {
      return jsonResponse({ error: err.message || 'Internal server error' }, 500);
    }
  }
};
