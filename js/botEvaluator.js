// Bot Winrate Evaluator & Autoplay Decision Engine for Category Sort levels.
// Mirrors Unity BoardModel rules: 4 open buffer slots, cabinet-wide queue[0] -> queue[1]
// layer sync, Dispenser cabinets, count locks (per collected item), and category locks.

import { CABINET_KIND, DISPENSER_SLOT, MAX_DISPENSER_ITEMS } from './schema.js';
import { validateLevel, syncBoxQueueWithItems } from './validator.js';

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

export const DIFFICULTY_TIERS = {
  normal: {
    id: 'normal',
    label: 'Normal',
    desc: '> 95% winrate',
    min: 95,
    max: 100,
    target: 98,
    cls: 'badge-ok'
  },
  hard: {
    id: 'hard',
    label: 'Hard',
    desc: '> 65% winrate',
    min: 65,
    max: 95,
    target: 78,
    cls: 'badge-warn'
  },
  super_hard: {
    id: 'super_hard',
    label: 'Super Hard',
    desc: '> 40% winrate',
    min: 40,
    max: 65,
    target: 52,
    cls: 'badge-err'
  }
};

export function getDifficultyBadge(winRate) {
  if (winRate > 95) return { label: 'Normal (>95%)', cls: 'badge-ok' };
  if (winRate > 65) return { label: 'Hard (>65%)', cls: 'badge-warn' };
  if (winRate > 40) return { label: 'Super Hard (>40%)', cls: 'badge-err' };
  return { label: 'Unsolvable / ≤40%', cls: 'badge-err' };
}

/**
 * Pick the next move for either a live PlaytestSession or headless bot state.
 * State shape: { cabinets, boxQueue, visibleBoxCount, holdingSlots, holdingOpenCount, isCabinetLocked(ci) }
 * Returns: { type: 'holding', index } | { type: 'cabinet', cabIdx, slotIdx } | null
 */
export function pickNextBotMove(simState, strategy = 'smart') {
  const {
    cabinets,
    boxQueue,
    visibleBoxCount,
    holdingSlots,
    holdingOpenCount,
    isCabinetLocked
  } = simState;

  const visible = boxQueue.slice(0, visibleBoxCount);
  const findBox = (catId) =>
    visible.findIndex((b) => b.categoryId === catId && b.filled < b.capacity);

  // 1. Collect from holding buffer if any buffered item matches an active box
  const holdMatches = [];
  for (let i = 0; i < holdingOpenCount; i++) {
    const item = holdingSlots[i];
    if (!item) continue;
    const bIdx = findBox(item.categoryId);
    if (bIdx !== -1) {
      const box = visible[bIdx];
      const completesBox = box.filled + 1 >= box.capacity ? 10 : 0;
      holdMatches.push({ index: i, score: 20 + completesBox + Math.random() * 2 });
    }
  }
  if (holdMatches.length > 0) {
    if (strategy === 'smart') {
      holdMatches.sort((a, b) => b.score - a.score);
      return { type: 'holding', index: holdMatches[0].index };
    }
    const pick = holdMatches[Math.floor(Math.random() * holdMatches.length)];
    return { type: 'holding', index: pick.index };
  }

  // 2. Collect matching front item from an unlocked cabinet
  const directMoves = [];
  for (let ci = 0; ci < cabinets.length; ci++) {
    if (isCabinetLocked(ci)) continue;
    const cab = cabinets[ci];
    const frontCount = cab.slots.filter((s) => s.items.length > 0 && s.items[0].categoryId != null).length;
    const hasBackLayer = cab.slots.some((s) => s.items.length > 1 && s.items.slice(1).some((it) => it.categoryId != null));

    for (let si = 0; si < cab.slots.length; si++) {
      const top = cab.slots[si].items[0];
      if (!top || top.categoryId == null) continue;
      const bIdx = findBox(top.categoryId);
      if (bIdx === -1) continue;

      let score = Math.random() * 3;
      if (strategy === 'smart') {
        const box = visible[bIdx];
        if (box.filled + 1 >= box.capacity) score += 12; // Completing a box opens next box / category locks
        if (hasBackLayer && frontCount === 1) score += 10; // Last item blocking back layer
        if (hasBackLayer && frontCount === 2) score += 4;
        if (cab.kind === CABINET_KIND.DISPENSER) score += 6; // Uncover dispenser queue
      }
      directMoves.push({ ci, si, score });
    }
  }

  if (directMoves.length > 0) {
    if (strategy === 'smart') {
      directMoves.sort((a, b) => b.score - a.score);
      // Slight stochasticity among top moves so multi-trial winrate reflects realistic play
      const topPool = directMoves.slice(0, Math.min(2, directMoves.length));
      const chosen = Math.random() < 0.8 ? topPool[0] : topPool[topPool.length - 1];
      return { type: 'cabinet', cabIdx: chosen.ci, slotIdx: chosen.si };
    }
    const pick = directMoves[Math.floor(Math.random() * directMoves.length)];
    return { type: 'cabinet', cabIdx: pick.ci, slotIdx: pick.si };
  }

  // 3. No direct match -> buffer a front item if a free buffer slot exists
  let hasFreeBuf = false;
  for (let i = 0; i < holdingOpenCount; i++) {
    if (!holdingSlots[i]) {
      hasFreeBuf = true;
      break;
    }
  }
  if (!hasFreeBuf) return null;

  // Compute upcoming box distance for each category (so Smart Bot prefers buffering soon-needed items)
  const boxDist = new Map();
  boxQueue.forEach((b, idx) => {
    if (!boxDist.has(b.categoryId)) boxDist.set(b.categoryId, idx);
  });

  const bufferMoves = [];
  for (let ci = 0; ci < cabinets.length; ci++) {
    if (isCabinetLocked(ci)) continue;
    const cab = cabinets[ci];
    const frontCount = cab.slots.filter((s) => s.items.length > 0 && s.items[0].categoryId != null).length;
    const hasBackLayer = cab.slots.some((s) => s.items.length > 1 && s.items.slice(1).some((it) => it.categoryId != null));
    const backMatchesVisible =
      hasBackLayer &&
      cab.slots.some(
        (s) => s.items.length > 1 && s.items[1].categoryId != null && findBox(s.items[1].categoryId) !== -1
      );

    for (let si = 0; si < cab.slots.length; si++) {
      const top = cab.slots[si].items[0];
      if (!top || top.categoryId == null) continue;

      let score = Math.random() * 2.5;
      if (strategy === 'smart') {
        if (backMatchesVisible && frontCount === 1) score += 25; // Immediately reveals a matching item!
        else if (backMatchesVisible) score += 14 - frontCount * 2;
        else if (hasBackLayer) score += 8 - frontCount;
        if (cab.kind === CABINET_KIND.DISPENSER) {
          const next = cab.slots[si].items[1];
          score += next && findBox(next.categoryId) !== -1 ? 24 : 7;
        }
        const dist = boxDist.has(top.categoryId) ? boxDist.get(top.categoryId) : 20;
        score += Math.max(0, 6 - dist); // Prefer buffering items whose box arrives sooner
      } else {
        if (hasBackLayer) score += 4;
      }
      bufferMoves.push({ ci, si, score });
    }
  }

  if (bufferMoves.length === 0) return null;

  if (strategy === 'smart') {
    bufferMoves.sort((a, b) => b.score - a.score);
    const topPool = bufferMoves.slice(0, Math.min(2, bufferMoves.length));
    const chosen = Math.random() < 0.8 ? topPool[0] : topPool[topPool.length - 1];
    return { type: 'cabinet', cabIdx: chosen.ci, slotIdx: chosen.si };
  }
  const pick = bufferMoves[Math.floor(Math.random() * bufferMoves.length)];
  return { type: 'cabinet', cabIdx: pick.ci, slotIdx: pick.si };
}

function runSingleTrial(level, { strategy = 'smart', holdingOpen = 4 } = {}) {
  let movesLeft = level.moveLimit;
  let movesUsed = 0;
  let bufferPeak = 0;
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

  const holdingSlots = Array.from({ length: holdingOpen }, () => null);
  const locks = (level.cabinetLocks || []).map((l) => ({
    cabinet: l.cabinet,
    remainingCount: l.categoryId != null ? 0 : Math.max(0, l.count || 0),
    categoryId: l.categoryId ?? null,
    unlocked: false
  }));

  const isCabinetLocked = (ci) => locks.some((l) => l.cabinet === ci && !l.unlocked);

  const countDownLocks = () => {
    for (const l of locks) {
      if (!l.unlocked && l.categoryId == null && l.remainingCount > 0) {
        l.remainingCount--;
        if (l.remainingCount <= 0) l.unlocked = true;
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
    for (const h of holdingSlots) if (h) n++;
    return n;
  };

  const simState = {
    cabinets,
    boxQueue,
    visibleBoxCount,
    holdingSlots,
    holdingOpenCount: holdingOpen,
    isCabinetLocked
  };

  let safety = 0;
  while (safety++ < 1000) {
    if (remainingItems() === 0 && boxQueue.length === 0) {
      return { status: 'won', movesUsed, bufferPeak };
    }
    if (movesLeft <= 0) {
      return { status: 'lost', reason: 'out_of_moves', movesUsed, bufferPeak };
    }

    const move = pickNextBotMove(simState, strategy);
    if (!move) {
      return { status: 'lost', reason: 'deadlock', movesUsed, bufferPeak };
    }

    const visible = boxQueue.slice(0, visibleBoxCount);
    const findBox = (catId) =>
      visible.findIndex((b) => b.categoryId === catId && b.filled < b.capacity);

    if (move.type === 'holding') {
      const item = holdingSlots[move.index];
      const bIdx = findBox(item.categoryId);
      holdingSlots[move.index] = null;
      movesLeft--;
      movesUsed++;
      boxQueue[bIdx].filled++;
      countDownLocks();
      if (boxQueue[bIdx].filled >= boxQueue[bIdx].capacity) {
        const doneCat = boxQueue[bIdx].categoryId;
        boxQueue.splice(bIdx, 1);
        openCatLocks(doneCat);
      }
    } else {
      const cab = cabinets[move.cabIdx];
      const slot = cab.slots[move.slotIdx];
      const item = { ...slot.items[0] };
      const bIdx = findBox(item.categoryId);

      if (cab.kind === CABINET_KIND.DISPENSER) {
        slot.items.shift();
        advanceCabinetLayers(cab);
      } else {
        slot.items[0] = { categoryId: null, spriteIndex: 0 };
        advanceCabinetLayers(cab);
      }

      movesLeft--;
      movesUsed++;

      if (bIdx !== -1) {
        boxQueue[bIdx].filled++;
        countDownLocks();
        if (boxQueue[bIdx].filled >= boxQueue[bIdx].capacity) {
          const doneCat = boxQueue[bIdx].categoryId;
          boxQueue.splice(bIdx, 1);
          openCatLocks(doneCat);
        }
      } else {
        const freeIdx = holdingSlots.indexOf(null);
        holdingSlots[freeIdx] = item;
        const usedBuf = holdingSlots.filter(Boolean).length;
        if (usedBuf > bufferPeak) bufferPeak = usedBuf;
      }
    }
  }

  return { status: 'lost', reason: 'deadlock', movesUsed, bufferPeak };
}

export function evaluateLevelWinrate(
  level,
  categories,
  { trials = 100, strategy = 'smart', holdingOpen = 4 } = {}
) {
  const numTrials = Math.min(500, Math.max(1, Number(trials) || 100));
  const openSlots = Math.min(5, Math.max(1, Number(holdingOpen) || 4));
  const strat = strategy === 'casual' ? 'casual' : 'smart';

  let wins = 0;
  let deadlocks = 0;
  let outOfMoves = 0;
  let totalWinMoves = 0;
  let minWinMoves = Infinity;
  let maxWinMoves = 0;
  let totalBufferPeak = 0;

  for (let i = 0; i < numTrials; i++) {
    const res = runSingleTrial(level, { strategy: strat, holdingOpen: openSlots });
    totalBufferPeak += res.bufferPeak;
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

  const winRate = Number(((wins / numTrials) * 100).toFixed(1));
  const difficulty = getDifficultyBadge(winRate);
  const validation = validateLevel(level, categories);

  return {
    levelId: level.id,
    levelName: level.levelName,
    strategy: strat,
    trials: numTrials,
    holdingOpen: openSlots,
    winRate,
    difficulty,
    wins,
    deadlocks,
    outOfMoves,
    avgMovesOnWin: wins > 0 ? Number((totalWinMoves / wins).toFixed(1)) : null,
    minMovesOnWin: wins > 0 ? minWinMoves : null,
    maxMovesOnWin: wins > 0 ? maxWinMoves : null,
    avgBufferPeak: Number((totalBufferPeak / numTrials).toFixed(1)),
    moveLimit: level.moveLimit,
    totalItems: validation.totalItems,
    validationStatus: validation.status
  };
}

export function evaluateAllLevels(levels, categories, options = {}) {
  return levels.map((lvl) => evaluateLevelWinrate(lvl, categories, options));
}

function shuffleInPlace(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Generate a single valid candidate arrangement for `sourceLevel` with controllable
 * burialBias (0 = early-box items on front layer / easiest, 1 = early-box items buried / hardest).
 */
function generateCandidateBoard(sourceLevel, categories, burialBias = 0) {
  const candidate = JSON.parse(JSON.stringify(sourceLevel));
  const catMap = new Map(categories.map((c) => [c.id, c]));

  // Collect active slots (respecting Dispenser slot 1)
  const activeSlotRefs = [];
  candidate.cabinets.forEach((cab, ci) => {
    const isDispenser = cab.kind === CABINET_KIND.DISPENSER;
    cab.slots.forEach((slot, si) => {
      slot.items = [];
      if (!isDispenser || si === DISPENSER_SLOT) {
        activeSlotRefs.push({ ci, si, slot, isDispenser });
      }
    });
  });
  if (activeSlotRefs.length === 0) return candidate;

  // Build balanced item pool from boxQueue (or evenly from categories if boxQueue is empty)
  const pool = [];
  const spriteCursor = new Map();
  const nextSpriteIdx = (cat) => {
    const count = Math.max(1, cat.itemSprites.length);
    const cur = spriteCursor.get(cat.id) ?? Math.floor(Math.random() * count);
    spriteCursor.set(cat.id, cur + 1);
    return cur % count;
  };

  if (candidate.boxQueue.length > 0) {
    candidate.boxQueue.forEach((box, boxOrder) => {
      const cat = catMap.get(box.categoryId) || categories[0];
      for (let i = 0; i < box.capacity; i++) {
        pool.push({
          categoryId: cat.id,
          spriteIndex: nextSpriteIdx(cat),
          boxOrder
        });
      }
    });
  } else {
    for (let i = 0; i < activeSlotRefs.length; i++) {
      const cat = categories[i % categories.length];
      pool.push({
        categoryId: cat.id,
        spriteIndex: nextSpriteIdx(cat),
        boxOrder: i % Math.max(1, categories.length)
      });
    }
  }

  // Track category-locked cabinets so we never create a circular lock deadlock
  const catLockedCabinets = new Map();
  (candidate.cabinetLocks || []).forEach((l) => {
    if (l.categoryId != null) catLockedCabinets.set(l.cabinet, l.categoryId);
  });

  // Sort pool according to burialBias:
  // burialBias ~ 0 => early boxOrder items go into Layer 0 first (easier)
  // burialBias ~ 1 => late boxOrder items go into Layer 0 first, burying early items in Layer 1+ (harder)
  const maxBoxOrder = Math.max(1, ...pool.map((p) => p.boxOrder));
  pool.forEach((item) => {
    const normOrder = item.boxOrder / maxBoxOrder; // 0 = earliest box, 1 = latest box
    // When burialBias = 0: early items get small sortKey (placed first -> Layer 0)
    // When burialBias = 1: late items get small sortKey (placed first -> Layer 0, burying early items)
    const targetKey = (1 - burialBias) * normOrder + burialBias * (1 - normOrder);
    item._sortKey = targetKey + (Math.random() - 0.5) * 0.45;
  });
  pool.sort((a, b) => a._sortKey - b._sortKey);

  // Determine slot capacities (respecting Dispenser max 10 & falling cabinets single-layer rule)
  const hasFalling = (Number(candidate.visibleRowsWhenFalling) || 0) > 0;
  const maxSlotDepth = (ref) => {
    if (ref.isDispenser) return MAX_DISPENSER_ITEMS;
    if (hasFalling) return 1;
    return 12;
  };

  // Fill Layer 0 first across all active slots, then Layer 1, Layer 2, ...
  const remaining = [...pool];
  let layer = 0;
  while (remaining.length > 0 && layer < 12) {
    const layerSlots = shuffleInPlace(
      activeSlotRefs.filter((ref) => ref.slot.items.length === layer && layer < maxSlotDepth(ref))
    );
    if (layerSlots.length === 0) break;

    for (const ref of layerSlots) {
      if (remaining.length === 0) break;
      const forbiddenCat = catLockedCabinets.get(ref.ci);
      // Prefer an item that does not violate this cabinet's category lock
      let pickIdx = remaining.findIndex((it) => it.categoryId !== forbiddenCat);
      if (pickIdx === -1) pickIdx = 0;
      const [chosen] = remaining.splice(pickIdx, 1);
      ref.slot.items.push({
        categoryId: chosen.categoryId,
        spriteIndex: chosen.spriteIndex
      });
    }
    layer++;
  }

  // Pad uneven back layers within each Shelf cabinet with explicit null spacers so layers align cleanly
  candidate.cabinets.forEach((cab) => {
    if (cab.kind === CABINET_KIND.DISPENSER) return;
    const maxLen = Math.max(0, ...cab.slots.map((s) => s.items.length));
    if (maxLen <= 1) return;
    cab.slots.forEach((s) => {
      while (s.items.length < maxLen) {
        s.items.push({ categoryId: null, spriteIndex: 0 });
      }
    });
  });

  if (candidate.boxQueue.length === 0) {
    syncBoxQueueWithItems(candidate);
  }

  return candidate;
}

function inDifficultyBand(winRate, tier) {
  if (tier.id === 'normal') return winRate > 95;
  if (tier.id === 'hard') return winRate > 65 && winRate <= 95;
  if (tier.id === 'super_hard') return winRate > 40 && winRate <= 65;
  return winRate > 0;
}

function distanceToTier(winRate, tier) {
  if (inDifficultyBand(winRate, tier)) return Math.abs(winRate - tier.target) * 0.1;
  if (winRate <= 0) return 1000;
  if (winRate <= tier.min) return (tier.min - winRate) + 20;
  return (winRate - tier.max) + 10;
}

/**
 * Smart Auto-Fill: generates valid, solvable candidate arrangements and evaluates them
 * with the selected bot (`smart` | `casual`) over `trials` (100 | 300 | 500) to match
 * the target difficulty tier (`normal` >95%, `hard` >65%, `super_hard` >40%).
 */
export async function smartAutoFillLevel(
  sourceLevel,
  categories,
  {
    difficulty = 'normal',
    strategy = 'smart',
    trials = 100,
    holdingOpen = 4,
    maxCandidates = 28,
    onProgress = null
  } = {}
) {
  const tier = DIFFICULTY_TIERS[difficulty] || DIFFICULTY_TIERS.normal;
  const finalTrials = [100, 300, 500].includes(Number(trials)) ? Number(trials) : 100;
  const screenTrials = 25;

  // Adaptive bracket search over burialBias in [0.0, 1.0]
  // bias=0 => easiest (highest winrate), bias=1 => hardest (lowest winrate)
  let lowBias = tier.id === 'normal' ? 0.0 : 0.05;
  let highBias = tier.id === 'normal' ? 0.35 : 0.95;

  let bestCandidate = null;
  let bestScreenScore = Infinity;
  let matchedCandidate = null;
  let matchedReport = null;
  let tested = 0;

  for (let i = 0; i < maxCandidates; i++) {
    tested++;
    const mid = (lowBias + highBias) / 2;
    const jitter = (Math.random() - 0.5) * Math.max(0.06, (highBias - lowBias) * 0.35);
    const bias = Math.max(0, Math.min(1, i === 0 && tier.id === 'normal' ? 0 : mid + jitter));

    const cand = generateCandidateBoard(sourceLevel, categories, bias);
    const val = validateLevel(cand, categories);
    if (val.status === 'err') continue;

    // Stage 1: fast screening
    const screenRep = evaluateLevelWinrate(cand, categories, {
      trials: screenTrials,
      strategy,
      holdingOpen
    });

    // Adapt bracket toward target winrate band
    if (screenRep.winRate > tier.max) {
      lowBias = Math.min(highBias - 0.02, Math.max(lowBias, bias));
    } else if (screenRep.winRate <= tier.min) {
      highBias = Math.max(lowBias + 0.02, Math.min(highBias, bias));
    }

    const score = distanceToTier(screenRep.winRate, tier);
    if (screenRep.wins > 0 && score < bestScreenScore) {
      bestScreenScore = score;
      bestCandidate = cand;
    }

    if (onProgress) {
      onProgress({ tested, maxCandidates, lastWinRate: screenRep.winRate });
      // Yield to browser event loop so UI stays responsive
      await new Promise((r) => setTimeout(r, 0));
    }

    // Stage 2: if screening hits inside target band, verify with full 100/300/500 trials
    if (inDifficultyBand(screenRep.winRate, tier)) {
      const fullRep = evaluateLevelWinrate(cand, categories, {
        trials: finalTrials,
        strategy,
        holdingOpen
      });
      if (inDifficultyBand(fullRep.winRate, tier)) {
        matchedCandidate = cand;
        matchedReport = fullRep;
        break;
      }
      const fullScore = distanceToTier(fullRep.winRate, tier);
      if (fullRep.wins > 0 && fullScore < bestScreenScore) {
        bestScreenScore = fullScore;
        bestCandidate = cand;
      }
    }
  }

  if (matchedCandidate && matchedReport) {
    return {
      matched: true,
      solvable: matchedReport.wins > 0,
      testedCandidates: tested,
      tier,
      level: matchedCandidate,
      report: matchedReport
    };
  }

  // Fallback: run full evaluation on the best solvable candidate found
  const finalCand = bestCandidate || generateCandidateBoard(sourceLevel, categories, 0);
  const finalRep = evaluateLevelWinrate(finalCand, categories, {
    trials: finalTrials,
    strategy,
    holdingOpen
  });

  return {
    matched: inDifficultyBand(finalRep.winRate, tier),
    solvable: finalRep.wins > 0,
    testedCandidates: tested,
    tier,
    level: finalCand,
    report: finalRep
  };
}
