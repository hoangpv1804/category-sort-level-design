// Bot Winrate Evaluator & Autoplay Decision Engine for Category Sort levels.
// Mirrors Unity BoardModel rules: 4 open buffer slots, cabinet-wide queue[0] -> queue[1]
// layer sync, Dispenser cabinets, count locks (per collected item), and category locks.

import { CABINET_KIND } from './schema.js';
import { validateLevel } from './validator.js';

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

export function getDifficultyBadge(winRate) {
  if (winRate >= 90) return { label: 'Very Easy', cls: 'badge-ok' };
  if (winRate >= 70) return { label: 'Easy', cls: 'badge-ok' };
  if (winRate >= 45) return { label: 'Medium', cls: 'badge-accent' };
  if (winRate >= 20) return { label: 'Hard', cls: 'badge-warn' };
  return { label: 'Very Hard', cls: 'badge-err' };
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
  { trials = 50, strategy = 'smart', holdingOpen = 4 } = {}
) {
  const numTrials = Math.min(300, Math.max(1, Number(trials) || 50));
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
