// Bot Winrate Evaluator & Autoplay Decision Engine for Category Sort levels.
// Mirrors Unity BoardModel rules: 3 open buffer slots, cabinet-wide queue[0] -> queue[1]
// layer sync, Dispenser cabinets, count locks (per collected item), and category locks.

import {
  CABINET_KIND,
  DISPENSER_SLOT,
  MAX_DISPENSER_ITEMS,
  DEFAULT_VISIBLE_BOX_COUNT,
  categoryIncludes,
  getCategoryChildren
} from './schema.js';
import { validateLevel, syncBoxQueueWithItems } from './validator.js';
import {
  getCategoryConfusion,
  getSpriteAmbiguity,
  analyzeLevelVisualRisk
} from './visualSimilarity.js';

function findAcceptingBoxInVisible(visible, itemCatId, catMap) {
  const exactIdx = visible.findIndex((b) => b.categoryId === itemCatId && b.filled < b.capacity);
  if (exactIdx !== -1) return exactIdx;
  if (!catMap) return -1;
  return visible.findIndex(
    (b) => categoryIncludes(b.categoryId, itemCatId, catMap) && b.filled < b.capacity
  );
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

export function isCabinetEmpty(cab) {
  return !cab.slots.some((s) => s.items.some((it) => it && it.categoryId != null));
}

/**
 * Mirrors Unity CategorySort.Gameplay.Model.CabinetColumns.
 * Cabinets are assigned to vertical columns by `cabIdx % columnCount`.
 * Row 0 is at the bottom; rows < visibleRows are reachable; rows >= visibleRows wait above.
 * When a cabinet is cleared (0 items left), it is removed from its column and all cabinets
 * above it in that column drop down by 1 row.
 */
export function createFallingColumns(cabinetCount, columnCount, visibleRows) {
  const cols = Math.max(1, Number(columnCount) || 1);
  const vis = Math.max(1, Number(visibleRows) || 1);
  const columns = Array.from({ length: cols }, () => []);
  for (let c = 0; c < cabinetCount; c++) {
    columns[c % cols].push(c);
  }

  return {
    columnCount: cols,
    visibleRows: vis,
    columnOf(cabIdx) {
      return cabIdx % cols;
    },
    rowOf(cabIdx) {
      const col = columns[cabIdx % cols];
      return col ? col.indexOf(cabIdx) : -1;
    },
    cabinetsInColumn(col) {
      return columns[col] || [];
    },
    isReachable(cabIdx) {
      const row = this.rowOf(cabIdx);
      return row !== -1 && row < vis;
    },
    nextToFallForCabinet(cabIdx) {
      const col = columns[cabIdx % cols];
      return col && col.length > vis ? col[vis] : -1;
    },
    remove(cabIdx) {
      const col = columns[cabIdx % cols];
      if (!col) return false;
      const idx = col.indexOf(cabIdx);
      if (idx === -1) return false;
      col.splice(idx, 1);
      return true;
    },
    dropCleared(cabinets) {
      let dropped = false;
      for (let c = 0; c < cabinets.length; c++) {
        if (this.rowOf(c) !== -1 && isCabinetEmpty(cabinets[c])) {
          this.remove(c);
          dropped = true;
        }
      }
      return dropped;
    }
  };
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

function softmaxPick(candidates, temperature = 3.0) {
  if (candidates.length === 1) return candidates[0];
  const t = Math.max(0.25, temperature);
  let maxScore = -Infinity;
  for (const c of candidates) if (c.score > maxScore) maxScore = c.score;
  let sum = 0;
  const weights = candidates.map((c) => {
    const w = Math.exp((c.score - maxScore) / t);
    sum += w;
    return w;
  });
  let r = Math.random() * sum;
  for (let i = 0; i < candidates.length; i++) {
    r -= weights[i];
    if (r <= 0) return candidates[i];
  }
  return candidates[candidates.length - 1];
}

/**
 * Human-like Bot decision engine:
 * 1. Fog of War: only sees active boxes + 1 preview box, and only Shelf queue[0..1] (never peeks inside Dispenser).
 * 2. Visual Scan Bias: top-to-bottom preference + clustering bonus when multiple matching items share a cabinet.
 * 3. Softmax + Tunnel Vision: probabilistic choice with realistic ~12% tunnel vision when buffer is safe.
 * 4. Buffer Caution: plays defensively (low temperature, zero tunnel vision) when buffer is nearly full.
 * 5. Visual Perception Errors (when visualErrors !== false):
 *    a) Visual Misclick (false positive): confuses a visually similar non-matching item with an active box.
 *    b) Visual Blindness / Clutter Miss: temporarily overlooks a matching item on a cluttered board.
 */
function pickHumanBotMove(simState, { visualErrors = true } = {}) {
  const {
    cabinets,
    boxQueue,
    visibleBoxCount,
    holdingSlots,
    holdingOpenCount,
    isCabinetLocked,
    isCabinetReachable,
    fallingColumns,
    catMap
  } = simState;

  const useVisualErrors = visualErrors !== false && simState.visualErrors !== false;
  const canReach = (ci) => (!isCabinetReachable || isCabinetReachable(ci));

  const visible = boxQueue.slice(0, visibleBoxCount);
  const previewBox = boxQueue[visibleBoxCount] || null; // Fog of War: ONLY 1 preview box visible!
  const findBox = (catId) => findAcceptingBoxInVisible(visible, catId, catMap);

  let usedBuffer = 0;
  for (let i = 0; i < holdingOpenCount; i++) {
    if (holdingSlots[i]) usedBuffer++;
  }
  const freeBuffer = holdingOpenCount - usedBuffer;
  const bufferCritical = freeBuffer <= 1; // 3/4 or 4/4 full -> defensive mode!
  const temperature = bufferCritical ? 1.8 : 4.2;

  // Gather matching holding buffer moves
  const holdMoves = [];
  for (let i = 0; i < holdingOpenCount; i++) {
    const item = holdingSlots[i];
    if (!item) continue;
    const bIdx = findBox(item.categoryId);
    if (bIdx === -1) continue;
    const box = visible[bIdx];
    let score = bufferCritical ? 22 : 14;
    if (box.filled + 1 >= box.capacity) score += 8;
    score -= i * 0.2;
    holdMoves.push({ type: 'holding', index: i, score });
  }

  // Gather matching direct cabinet moves, visible clutter count, and visually confusing non-matching candidates
  const directMoves = [];
  const confusingCandidates = [];
  let visibleReachableItems = 0;
  const activeBoxes = visible.filter((b) => b.filled < b.capacity);

  for (let ci = 0; ci < cabinets.length; ci++) {
    if (!canReach(ci) || isCabinetLocked(ci)) continue;
    const cab = cabinets[ci];
    const isDisp = cab.kind === CABINET_KIND.DISPENSER;
    const frontItems = cab.slots
      .map((s) => (s.items.length > 0 && s.items[0].categoryId != null ? s.items[0] : null))
      .filter(Boolean);
    const frontCount = frontItems.length;
    visibleReachableItems += frontCount;

    // Fog of War: player can see Shelf queue[1] dimly, but Dispenser hides back items
    const visibleBack = !isDisp && cab.slots.some((s) => s.items.length > 1 && s.items[1].categoryId != null);
    const nextFallCab = fallingColumns ? fallingColumns.nextToFallForCabinet(ci) : -1;
    const willDropNewCab = nextFallCab !== -1 && !visibleBack && frontCount === 1;

    // Count matching items in this cabinet (humans notice clusters first!)
    let clusterMatches = 0;
    for (const it of frontItems) {
      if (findBox(it.categoryId) !== -1) {
        clusterMatches++;
      }
    }

    for (let si = 0; si < cab.slots.length; si++) {
      const top = cab.slots[si].items[0];
      if (!top || top.categoryId == null) continue;
      const bIdx = findBox(top.categoryId);

      if (bIdx === -1) {
        // Non-matching item: check if visually confusable with an active visible box
        if (useVisualErrors && activeBoxes.length > 0) {
          let maxConf = 0;
          for (const box of activeBoxes) {
            const c = getCategoryConfusion(top.categoryId, box.categoryId);
            if (c > maxConf) maxConf = c;
          }
          if (maxConf >= 0.42) {
            const amb = getSpriteAmbiguity(top.categoryId, top.spriteIndex ?? 0);
            confusingCandidates.push({
              type: 'cabinet',
              cabIdx: ci,
              slotIdx: si,
              confusion: maxConf,
              ambiguity: amb,
              score: maxConf * 10 + amb * 3 - ci * 0.15
            });
          }
        }
        continue;
      }

      const box = visible[bIdx];
      let score = 10 - ci * 0.25 - si * 0.1; // Visual top-to-bottom scan bias
      if (clusterMatches >= 2) score += 3.5; // Cluster salience
      if (box.filled + 1 >= box.capacity) score += 7; // Closing a box feels rewarding
      if (visibleBack && frontCount === 1) score += 5.5; // Obvious 1-step layer reveal
      if (willDropNewCab) score += 5.5; // Clearing cabinet drops next falling cabinet into reach
      if (isDisp) score += 2.5;

      // Measure local visual similarity in the same cabinet for clutter blindness
      let localSimCount = 0;
      if (useVisualErrors && frontCount > 1) {
        for (let oi = 0; oi < cab.slots.length; oi++) {
          if (oi === si) continue;
          const other = cab.slots[oi].items[0];
          if (other && other.categoryId != null && other.categoryId !== top.categoryId) {
            if (getCategoryConfusion(top.categoryId, other.categoryId) >= 0.35) {
              localSimCount++;
            }
          }
        }
      }

      directMoves.push({
        type: 'cabinet',
        cabIdx: ci,
        slotIdx: si,
        score,
        catId: top.categoryId,
        spriteIndex: top.spriteIndex ?? 0,
        localSimRatio: frontCount > 1 ? localSimCount / (frontCount - 1) : 0
      });
    }
  }

  // Helper: evaluate whether a visual misclick (false positive) occurs on this turn
  const maybeTriggerVisualMisclick = () => {
    if (!useVisualErrors || confusingCandidates.length === 0) return null;
    // With no move left the board is stuck: Unity ends the level before another tap
    if (freeBuffer <= 0 && holdMoves.length === 0 && directMoves.length === 0) return null;
    let bestCand = confusingCandidates[0];
    for (let i = 1; i < confusingCandidates.length; i++) {
      if (confusingCandidates[i].confusion > bestCand.confusion) {
        bestCand = confusingCandidates[i];
      }
    }
    const confFactor = Math.max(0, (bestCand.confusion - 0.36) / 0.64);
    const ambFactor = 0.65 + 0.7 * bestCand.ambiguity;
    const clutterFactor = Math.min(1.4, 0.65 + (visibleReachableItems / 24) * 0.75);
    const distractorFactor = Math.min(1.35, 1 + (confusingCandidates.length - 1) * 0.08);
    const bufferFactor = bufferCritical ? 0.22 : freeBuffer === 2 ? 0.7 : 1.0;

    const misclickProb = Math.min(
      0.24,
      0.14 * confFactor * ambFactor * clutterFactor * distractorFactor * bufferFactor
    );
    if (Math.random() < misclickProb) {
      const picked = softmaxPick(confusingCandidates, temperature);
      return {
        type: 'cabinet',
        cabIdx: picked.cabIdx,
        slotIdx: picked.slotIdx,
        isVisualMistake: true
      };
    }
    return null;
  };

  // 1. If matching buffer moves exist:
  // When buffer is critical, humans almost always clear buffer first.
  // When buffer is safe, ~12% tunnel vision: may click a matching cabinet item instead.
  if (holdMoves.length > 0) {
    if (!bufferCritical && directMoves.length > 0 && Math.random() < 0.12) {
      const misclick = maybeTriggerVisualMisclick();
      if (misclick) return misclick;
      const picked = softmaxPick(directMoves, temperature);
      return { type: 'cabinet', cabIdx: picked.cabIdx, slotIdx: picked.slotIdx };
    }
    return softmaxPick(holdMoves, temperature);
  }

  // 2a. Visual Misclick check when scanning the board for a matching cabinet item
  const boardMisclick = maybeTriggerVisualMisclick();
  if (boardMisclick) return boardMisclick;

  // 2b. Visual Blindness / Clutter Miss: matching items on a cluttered board can be temporarily overlooked
  let perceivedDirectMoves = directMoves;
  if (useVisualErrors && directMoves.length > 0 && visibleReachableItems >= 6) {
    const clutterScale = Math.min(1, (visibleReachableItems - 5) / 20);
    const cautionScale = bufferCritical ? 0.25 : 1.0;
    const cabSpan = Math.max(1, cabinets.length - 1);
    const spotted = directMoves.filter((m) => {
      const rowPos = m.cabIdx / cabSpan;
      const amb = getSpriteAmbiguity(m.catId, m.spriteIndex);
      const overlookProb = Math.min(
        0.28,
        (0.03 + 0.06 * clutterScale + 0.05 * m.localSimRatio + 0.04 * rowPos + 0.04 * amb) * cautionScale
      );
      return Math.random() >= overlookProb;
    });
    // If all matches were overlooked and buffer has no room, fall back to directMoves to avoid fake deadlocks
    if (spotted.length > 0 || freeBuffer > 0) {
      perceivedDirectMoves = spotted;
    }
  }

  // 2c. If perceived direct matching cabinet moves exist:
  if (perceivedDirectMoves.length > 0) {
    const picked = softmaxPick(perceivedDirectMoves, temperature);
    return { type: 'cabinet', cabIdx: picked.cabIdx, slotIdx: picked.slotIdx };
  }

  // 3. No direct match -> must buffer a front item (if free buffer exists)
  if (freeBuffer <= 0) return null;

  const bufferMoves = [];
  for (let ci = 0; ci < cabinets.length; ci++) {
    if (!canReach(ci) || isCabinetLocked(ci)) continue;
    const cab = cabinets[ci];
    const isDisp = cab.kind === CABINET_KIND.DISPENSER;
    const frontCount = cab.slots.filter((s) => s.items.length > 0 && s.items[0].categoryId != null).length;
    const visibleBackMatchesActive =
      !isDisp &&
      cab.slots.some(
        (s) => s.items.length > 1 && s.items[1].categoryId != null && findBox(s.items[1].categoryId) !== -1
      );
    const hasVisibleBack =
      !isDisp && cab.slots.some((s) => s.items.length > 1 && s.items[1].categoryId != null);
    const nextFallCabIdx = fallingColumns ? fallingColumns.nextToFallForCabinet(ci) : -1;
    const nextFallMatchesActive =
      nextFallCabIdx !== -1 &&
      !isCabinetLocked(nextFallCabIdx) &&
      cabinets[nextFallCabIdx].slots.some(
        (s) => s.items.length > 0 && s.items[0].categoryId != null && findBox(s.items[0].categoryId) !== -1
      );

    for (let si = 0; si < cab.slots.length; si++) {
      const top = cab.slots[si].items[0];
      if (!top || top.categoryId == null) continue;

      let score = 5 - ci * 0.2;
      // 1-step lookahead: if moving this reveals a visibly matching Shelf queue[1] or drops a peeking falling cabinet
      if ((visibleBackMatchesActive || (!hasVisibleBack && nextFallMatchesActive)) && frontCount === 1) {
        score += bufferCritical ? 18 : 13;
      } else if (visibleBackMatchesActive || (!hasVisibleBack && nextFallMatchesActive)) {
        score += 7 - frontCount * 1.5;
      } else if (hasVisibleBack || nextFallCabIdx !== -1) {
        score += 3;
      } else if (isDisp) {
        // Dispenser is a mystery box to humans — tempting when nothing else is obvious
        score += 4.5;
      }

      // Fog of War: only knows the 1 preview box (not the rest of boxQueue!)
      if (previewBox && top.categoryId === previewBox.categoryId) {
        score += 5.5;
      }

      bufferMoves.push({ type: 'cabinet', cabIdx: ci, slotIdx: si, score });
    }
  }

  if (bufferMoves.length === 0) return null;
  return softmaxPick(bufferMoves, bufferCritical ? 2.0 : 4.8);
}

/**
 * Pick the next move for either a live PlaytestSession or headless bot state.
 * State shape: { cabinets, boxQueue, visibleBoxCount, holdingSlots, holdingOpenCount, isCabinetLocked(ci) }
 * Returns: { type: 'holding', index } | { type: 'cabinet', cabIdx, slotIdx, isVisualMistake? } | null
 */
export function pickNextBotMove(simState, strategy = 'human', { visualErrors = true } = {}) {
  if (strategy === 'human') {
    return pickHumanBotMove(simState, { visualErrors });
  }
  const {
    cabinets,
    boxQueue,
    visibleBoxCount,
    holdingSlots,
    holdingOpenCount,
    isCabinetLocked,
    isCabinetReachable,
    fallingColumns,
    catMap
  } = simState;

  const canReach = (ci) => (!isCabinetReachable || isCabinetReachable(ci));

  const visible = boxQueue.slice(0, visibleBoxCount);
  const findBox = (catId) => findAcceptingBoxInVisible(visible, catId, catMap);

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

  // 2. Collect matching front item from an unlocked, reachable cabinet
  const directMoves = [];
  for (let ci = 0; ci < cabinets.length; ci++) {
    if (!canReach(ci) || isCabinetLocked(ci)) continue;
    const cab = cabinets[ci];
    const frontCount = cab.slots.filter((s) => s.items.length > 0 && s.items[0].categoryId != null).length;
    const hasBackLayer = cab.slots.some((s) => s.items.length > 1 && s.items.slice(1).some((it) => it.categoryId != null));
    const nextFallCabIdx = fallingColumns ? fallingColumns.nextToFallForCabinet(ci) : -1;

    for (let si = 0; si < cab.slots.length; si++) {
      const top = cab.slots[si].items[0];
      if (!top || top.categoryId == null) continue;
      const bIdx = findBox(top.categoryId);
      if (bIdx === -1) continue;

      let score = Math.random() * 3;
      if (strategy === 'smart') {
        const box = visible[bIdx];
        if (box.filled + 1 >= box.capacity) score += 12; // Completing a box opens next box / category locks
        if ((hasBackLayer || nextFallCabIdx !== -1) && frontCount === 1) score += 10; // Last item blocking back layer or falling cabinet
        if ((hasBackLayer || nextFallCabIdx !== -1) && frontCount === 2) score += 4;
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
    if (!canReach(ci) || isCabinetLocked(ci)) continue;
    const cab = cabinets[ci];
    const frontCount = cab.slots.filter((s) => s.items.length > 0 && s.items[0].categoryId != null).length;
    const hasBackLayer = cab.slots.some((s) => s.items.length > 1 && s.items.slice(1).some((it) => it.categoryId != null));
    const backMatchesVisible =
      hasBackLayer &&
      cab.slots.some(
        (s) => s.items.length > 1 && s.items[1].categoryId != null && findBox(s.items[1].categoryId) !== -1
      );
    const nextFallCabIdx = fallingColumns ? fallingColumns.nextToFallForCabinet(ci) : -1;
    const nextFallMatchesVisible =
      nextFallCabIdx !== -1 &&
      !isCabinetLocked(nextFallCabIdx) &&
      cabinets[nextFallCabIdx].slots.some(
        (s) => s.items.length > 0 && s.items[0].categoryId != null && findBox(s.items[0].categoryId) !== -1
      );

    for (let si = 0; si < cab.slots.length; si++) {
      const top = cab.slots[si].items[0];
      if (!top || top.categoryId == null) continue;

      let score = Math.random() * 2.5;
      if (strategy === 'smart') {
        if ((backMatchesVisible || (!hasBackLayer && nextFallMatchesVisible)) && frontCount === 1) score += 25; // Immediately reveals a matching item!
        else if (backMatchesVisible || (!hasBackLayer && nextFallMatchesVisible)) score += 14 - frontCount * 2;
        else if (hasBackLayer || nextFallCabIdx !== -1) score += 8 - frontCount;
        if (cab.kind === CABINET_KIND.DISPENSER) {
          const next = cab.slots[si].items[1];
          score += next && findBox(next.categoryId) !== -1 ? 24 : 7;
        }
        const dist = boxDist.has(top.categoryId) ? boxDist.get(top.categoryId) : 20;
        score += Math.max(0, 6 - dist); // Prefer buffering items whose box arrives sooner
      } else {
        if (hasBackLayer || nextFallCabIdx !== -1) score += 4;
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

function runSingleTrial(level, { strategy = 'smart', holdingOpen = 3, visualErrors = true, catMap = null } = {}) {
  let movesLeft = level.moveLimit;
  let movesUsed = 0;
  let bufferPeak = 0;
  let visualMistakes = 0;
  let blockedTaps = 0;
  const visibleBoxCount = level.visibleBoxCount;

  const cabinets = level.cabinets.map((cab) => {
    const isDisp = (cab.kind || CABINET_KIND.SHELF) === CABINET_KIND.DISPENSER;
    const c = {
      kind: cab.kind || CABINET_KIND.SHELF,
      slots: cab.slots.map((s, si) => ({
        items: isDisp
          ? (si === DISPENSER_SLOT
              ? s.items.filter((it) => it && it.categoryId != null).map((it) => ({ ...it }))
              : [])
          : s.items.map((it) => ({ ...it }))
      }))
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
  const fallingRows = Math.max(0, Number(level.visibleRowsWhenFalling) || 0);
  const fallingColumns =
    fallingRows > 0
      ? createFallingColumns(cabinets.length, Math.max(1, Number(level.columns) || 2), fallingRows)
      : null;
  if (fallingColumns) fallingColumns.dropCleared(cabinets);
  const isCabinetReachable = (ci) => !fallingColumns || fallingColumns.isReachable(ci);

  const countDownLocks = () => {
    // Mirrors Unity CabinetLocks.CountDown(): sequential — only the first locked step-lock counts down.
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
    for (const h of holdingSlots) if (h) n++;
    return n;
  };

  const simState = {
    cabinets,
    boxQueue,
    visibleBoxCount,
    holdingSlots,
    holdingOpenCount: holdingOpen,
    isCabinetLocked,
    isCabinetReachable,
    fallingColumns,
    catMap
  };

  let safety = 0;
  while (safety++ < 1000) {
    if (remainingItems() === 0 && boxQueue.length === 0) {
      return { status: 'won', movesUsed, bufferPeak, visualMistakes, blockedTaps };
    }
    if (movesLeft <= 0) {
      return { status: 'lost', reason: 'out_of_moves', movesUsed, bufferPeak, visualMistakes, blockedTaps };
    }

    const move = pickNextBotMove(simState, strategy, { visualErrors });
    if (!move) {
      return { status: 'lost', reason: 'deadlock', movesUsed, bufferPeak, visualMistakes, blockedTaps };
    }
    if (move.isVisualMistake) {
      visualMistakes++;
    }

    const visible = boxQueue.slice(0, visibleBoxCount);
    const findBox = (catId) => findAcceptingBoxInVisible(visible, catId, catMap);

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

      if (bIdx === -1 && !holdingSlots.includes(null)) {
        // Unity shakes the item and still spends the move
        movesLeft--;
        movesUsed++;
        blockedTaps++;
        continue;
      }

      if (cab.kind === CABINET_KIND.DISPENSER) {
        slot.items.shift();
        advanceCabinetLayers(cab);
      } else {
        slot.items[0] = { categoryId: null, spriteIndex: 0 };
        advanceCabinetLayers(cab);
      }
      if (fallingColumns) fallingColumns.dropCleared(cabinets);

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

  return { status: 'lost', reason: 'deadlock', movesUsed, bufferPeak, visualMistakes, blockedTaps };
}

export function evaluateLevelWinrate(
  level,
  categories,
  { trials = 100, strategy = 'human', holdingOpen = 3, visualErrors = true } = {}
) {
  const numTrials = Math.min(500, Math.max(1, Number(trials) || 100));
  const openSlots = Math.min(5, Math.max(1, Number(holdingOpen) || 3));
  const strat = strategy === 'casual' ? 'casual' : strategy === 'smart' ? 'smart' : 'human';
  const useVisualErrors = strat === 'human' && visualErrors !== false;

  let wins = 0;
  let deadlocks = 0;
  let outOfMoves = 0;
  let totalWinMoves = 0;
  let minWinMoves = Infinity;
  let maxWinMoves = 0;
  let totalBufferPeak = 0;
  let totalVisualMistakes = 0;
  let totalBlockedTaps = 0;
  const winMoves = [];

  const catMap = new Map((categories || []).map((c) => [c.id, c]));
  for (let i = 0; i < numTrials; i++) {
    const res = runSingleTrial(level, {
      strategy: strat,
      holdingOpen: openSlots,
      visualErrors: useVisualErrors,
      catMap
    });
    totalBufferPeak += res.bufferPeak;
    totalVisualMistakes += res.visualMistakes || 0;
    totalBlockedTaps += res.blockedTaps || 0;
    if (res.status === 'won') {
      wins++;
      totalWinMoves += res.movesUsed;
      winMoves.push(res.movesUsed);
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
  const visualRisk = validation.visualRisk || analyzeLevelVisualRisk(level, categories);

  return {
    levelId: level.id,
    levelName: level.levelName,
    strategy: strat,
    trials: numTrials,
    holdingOpen: openSlots,
    visualErrors: useVisualErrors,
    winRate,
    difficulty,
    wins,
    deadlocks,
    outOfMoves,
    avgMovesOnWin: wins > 0 ? Number((totalWinMoves / wins).toFixed(1)) : null,
    minMovesOnWin: wins > 0 ? minWinMoves : null,
    maxMovesOnWin: wins > 0 ? maxWinMoves : null,
    avgBufferPeak: Number((totalBufferPeak / numTrials).toFixed(1)),
    winMoves: summarizeWinMoves(winMoves),
    avgBlockedTaps: Number((totalBlockedTaps / numTrials).toFixed(1)),
    avgVisualMistakes: Number((totalVisualMistakes / numTrials).toFixed(1)),
    visualRisk,
    moveLimit: level.moveLimit,
    totalItems: validation.totalItems,
    validationStatus: validation.status
  };
}

export function evaluateAllLevels(levels, categories, options = {}) {
  return levels.map((lvl) => evaluateLevelWinrate(lvl, categories, options));
}

function summarizeWinMoves(moves) {
  if (moves.length === 0) return null;
  const sorted = [...moves].sort((a, b) => a - b);
  const at = (share) => sorted[Math.min(sorted.length - 1, Math.ceil(share * sorted.length) - 1)];
  return { p75: at(0.75), p90: at(0.9), p95: at(0.95) };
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
 * burialBias (0 = early-box items on front layer / easiest, 1 = early-box items buried / hardest),
 * plus optional Dispenser & Lock Cabinet configuration.
 */
function generateCandidateBoard(sourceLevel, categories, burialBias = 0, objectCfg = {}) {
  const candidate = JSON.parse(JSON.stringify(sourceLevel));
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const totalCabs = candidate.cabinets.length;
  if (totalCabs === 0) return candidate;

  const hasDispenserCfg = objectCfg.dispenserCount !== undefined && objectCfg.dispenserCount !== null;
  const hasLockCfg =
    (objectCfg.stepLockCount !== undefined && objectCfg.stepLockCount !== null) ||
    (objectCfg.categoryLockCount !== undefined && objectCfg.categoryLockCount !== null);

  // 0. Optionally auto-order boxQueue so the solver explores both box arrival orders & item placements
  if (objectCfg.autoOrderBoxes !== false && Array.isArray(candidate.boxQueue) && candidate.boxQueue.length > 1) {
    const existingCatLockCats = new Set(
      (candidate.cabinetLocks || []).filter((l) => l.categoryId != null).map((l) => l.categoryId)
    );
    const reordered = shuffleInPlace([...candidate.boxQueue]);
    // Keep any existing category-lock unlock categories in the earlier half of boxQueue so locks can open in time
    if (existingCatLockCats.size > 0 && !hasLockCfg) {
      const early = [];
      const rest = [];
      reordered.forEach((b) => {
        if (existingCatLockCats.has(b.categoryId)) early.push(b);
        else rest.push(b);
      });
      const frontSlice = Math.max(early.length, Math.ceil(reordered.length * 0.5));
      const mixedFront = shuffleInPlace([...early, ...rest.slice(0, Math.max(0, frontSlice - early.length))]);
      const tail = rest.slice(Math.max(0, frontSlice - early.length));
      candidate.boxQueue = [...mixedFront, ...tail];
    } else {
      candidate.boxQueue = reordered;
    }
  }

  // 1. Configure cabinet kinds (Dispensers vs Shelves) if specified
  if (hasDispenserCfg) {
    const targetDisp = Math.max(0, Math.min(totalCabs - 1, Number(objectCfg.dispenserCount) || 0));
    const cabIndices = shuffleInPlace(Array.from({ length: totalCabs }, (_, i) => i));
    const dispSet = new Set(cabIndices.slice(0, targetDisp));
    candidate.cabinets.forEach((cab, ci) => {
      cab.kind = dispSet.has(ci) ? CABINET_KIND.DISPENSER : CABINET_KIND.SHELF;
      if (!cab.slots || cab.slots.length < 3) {
        cab.slots = [{ items: [] }, { items: [] }, { items: [] }];
      }
    });
  }

  // 2. Configure cabinet locks (Step Locks & Category Locks) if specified
  if (hasLockCfg) {
    const maxLockable = Math.max(0, totalCabs - 1);
    const reqStep = Math.max(0, Number(objectCfg.stepLockCount) || 0);
    const reqCat = Math.max(0, Number(objectCfg.categoryLockCount) || 0);
    const lockSteps = Math.max(1, Number(objectCfg.lockSteps) || 8);

    // Prefer locking non-dispenser cabinets first, then any cabinet
    const shelfIdx = [];
    const dispIdx = [];
    candidate.cabinets.forEach((c, ci) => {
      if (c.kind === CABINET_KIND.DISPENSER) dispIdx.push(ci);
      else shelfIdx.push(ci);
    });
    const lockPool = [...shuffleInPlace(shelfIdx), ...shuffleInPlace(dispIdx)].slice(0, maxLockable);

    const newLocks = [];
    let cursor = 0;

    // Assign Step Locks
    for (let i = 0; i < reqStep && cursor < lockPool.length; i++) {
      newLocks.push({
        cabinet: lockPool[cursor++],
        count: lockSteps,
        categoryId: null
      });
    }

    // Assign Category Locks (pick distinct early/mid categories from boxQueue)
    const boxCats = [];
    const seenCats = new Set();
    (candidate.boxQueue || []).forEach((b) => {
      if (!seenCats.has(b.categoryId)) {
        seenCats.add(b.categoryId);
        boxCats.push(b.categoryId);
      }
    });
    const eligibleLockCats = boxCats.slice(0, Math.max(1, Math.ceil(boxCats.length * 0.6)));
    for (let i = 0; i < reqCat && cursor < lockPool.length && eligibleLockCats.length > 0; i++) {
      const catId = eligibleLockCats[i % eligibleLockCats.length];
      newLocks.push({
        cabinet: lockPool[cursor++],
        count: 0,
        categoryId: catId
      });
    }

    candidate.cabinetLocks = newLocks;
  }

  // 3. Collect active slots (respecting Dispenser slot 1)
  const hasFalling = (Number(candidate.visibleRowsWhenFalling) || 0) > 0;
  const colCount = Math.max(1, Number(candidate.columns) || 2);
  const targetDispItems = Math.min(
    MAX_DISPENSER_ITEMS,
    Math.max(1, Number(objectCfg.dispenserItems) || 5)
  );

  // If Falling Rows mode is active (single-layer shelf cabinets), ensure enough cabinets exist to hold all boxQueue items
  if (hasFalling && candidate.boxQueue.length > 0) {
    const requiredItems = candidate.boxQueue.reduce((sum, b) => sum + (b.capacity || 0), 0);
    const dispCabs = candidate.cabinets.filter((c) => c.kind === CABINET_KIND.DISPENSER).length;
    const shelfCabs = candidate.cabinets.length - dispCabs;
    const maxCapacity = shelfCabs * 3 + dispCabs * MAX_DISPENSER_ITEMS;
    if (maxCapacity < requiredItems) {
      const extraShelfCabs = Math.ceil((requiredItems - maxCapacity) / 3);
      for (let e = 0; e < extraShelfCabs; e++) {
        candidate.cabinets.push({
          kind: CABINET_KIND.SHELF,
          slots: [{ items: [] }, { items: [] }, { items: [] }]
        });
      }
    }
  }

  const shelfSlotRefs = [];
  const dispenserSlotRefs = [];
  candidate.cabinets.forEach((cab, ci) => {
    const isDispenser = cab.kind === CABINET_KIND.DISPENSER;
    const row = Math.floor(ci / colCount);
    cab.slots.forEach((slot, si) => {
      slot.items = [];
      if (isDispenser) {
        if (si === DISPENSER_SLOT) dispenserSlotRefs.push({ ci, si, row, slot, isDispenser: true });
      } else {
        shelfSlotRefs.push({ ci, si, row, slot, isDispenser: false });
      }
    });
  });

  const activeSlotRefs = [...shelfSlotRefs, ...dispenserSlotRefs];
  if (activeSlotRefs.length === 0) return candidate;

  // 4. Build balanced item pool from boxQueue (or evenly from categories if boxQueue is empty)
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
      const childrenWithSprites = getCategoryChildren(cat.id, categories).filter(
        (ch) => (ch.itemSprites?.length || 0) > 0
      );
      const itemSourceCats =
        (cat.itemSprites?.length || 0) > 0
          ? [cat]
          : childrenWithSprites.length > 0
            ? childrenWithSprites
            : [cat];
      for (let i = 0; i < box.capacity; i++) {
        const srcCat = itemSourceCats[i % itemSourceCats.length];
        pool.push({
          categoryId: srcCat.id,
          spriteIndex: nextSpriteIdx(srcCat),
          boxOrder
        });
      }
    });
  } else {
    const targetDispenserItems = Math.min(MAX_DISPENSER_ITEMS, Math.max(2, Number(objectCfg.dispenserItems) || 5));
    const totalNeeded = shelfSlotRefs.length + dispenserSlotRefs.length * targetDispenserItems;
    for (let i = 0; i < totalNeeded; i++) {
      const cat = categories[i % categories.length];
      pool.push({
        categoryId: cat.id,
        spriteIndex: nextSpriteIdx(cat),
        boxOrder: i % Math.max(1, categories.length)
      });
    }
  }

  // Track all category-lock unlock categories so we NEVER trap any unlock category inside any category-locked cabinet
  const allCatLockUnlockCats = new Set();
  const catLockedCabinetSet = new Set();
  (candidate.cabinetLocks || []).forEach((l) => {
    if (l.categoryId != null) {
      catLockedCabinetSet.add(l.cabinet);
      allCatLockUnlockCats.add(l.categoryId);
    }
  });

  // Sort pool according to burialBias
  const maxBoxOrder = Math.max(1, ...pool.map((p) => p.boxOrder));
  pool.forEach((item) => {
    const normOrder = item.boxOrder / maxBoxOrder;
    const targetKey = (1 - burialBias) * normOrder + burialBias * (1 - normOrder);
    item._sortKey = targetKey + (Math.random() - 0.5) * 0.45;
  });
  pool.sort((a, b) => a._sortKey - b._sortKey);

  const remaining = [...pool];
  const pickForCabinet = (ci) => {
    if (catLockedCabinetSet.has(ci)) {
      const safeIdx = remaining.findIndex((it) => !allCatLockUnlockCats.has(it.categoryId));
      if (safeIdx !== -1) return remaining.splice(safeIdx, 1)[0];
    }
    return remaining.shift();
  };

  // 5. Fill Layer 0 on every active slot first (so no slot starts empty)
  // In Falling Rows mode, fill row-by-row from bottom (row 0 = reachable) upwards so burialBias works!
  const layer0Order = hasFalling
    ? shuffleInPlace([...activeSlotRefs]).sort((a, b) => a.row - b.row)
    : shuffleInPlace([...activeSlotRefs]);
  for (const ref of layer0Order) {
    if (remaining.length === 0) break;
    const chosen = pickForCabinet(ref.ci);
    ref.slot.items.push({ categoryId: chosen.categoryId, spriteIndex: chosen.spriteIndex });
  }

  // 6. Fill Dispenser queues up to configured `dispenserItems` (while reserving items if needed)
  if (dispenserSlotRefs.length > 0 && remaining.length > 0) {
    for (let depth = 1; depth < targetDispItems && remaining.length > 0; depth++) {
      for (const ref of shuffleInPlace([...dispenserSlotRefs])) {
        if (remaining.length === 0) break;
        if (ref.slot.items.length >= MAX_DISPENSER_ITEMS) continue;
        const chosen = pickForCabinet(ref.ci);
        ref.slot.items.push({ categoryId: chosen.categoryId, spriteIndex: chosen.spriteIndex });
      }
    }
  }

  // 7. Distribute any remaining items across back layers (respecting falling cabinets single-layer rule)
  const maxSlotDepth = (ref) => {
    if (ref.isDispenser) return MAX_DISPENSER_ITEMS;
    if (hasFalling) return 1;
    return 12;
  };

  let layer = 1;
  while (remaining.length > 0 && layer < 12) {
    const layerSlots = shuffleInPlace(
      activeSlotRefs.filter((ref) => ref.slot.items.length === layer && layer < maxSlotDepth(ref))
    );
    if (layerSlots.length === 0) {
      // Fallback: push into any dispenser slot that still has room
      const roomDisp = dispenserSlotRefs.filter((ref) => ref.slot.items.length < MAX_DISPENSER_ITEMS);
      if (roomDisp.length === 0) break;
      for (const ref of roomDisp) {
        if (remaining.length === 0) break;
        const chosen = pickForCabinet(ref.ci);
        ref.slot.items.push({ categoryId: chosen.categoryId, spriteIndex: chosen.spriteIndex });
      }
      continue;
    }

    for (const ref of layerSlots) {
      if (remaining.length === 0) break;
      const chosen = pickForCabinet(ref.ci);
      ref.slot.items.push({ categoryId: chosen.categoryId, spriteIndex: chosen.spriteIndex });
    }
    layer++;
  }

  // 8. Pad uneven back layers within each Shelf cabinet with explicit null spacers so layers align cleanly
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
    holdingOpen = 3,
    visualErrors = true,
    maxCandidates = 28,
    dispenserCount = null,
    dispenserItems = 5,
    stepLockCount = null,
    lockSteps = 8,
    categoryLockCount = null,
    autoOrderBoxes = true,
    onProgress = null
  } = {}
) {
  const tier = DIFFICULTY_TIERS[difficulty] || DIFFICULTY_TIERS.normal;
  const finalTrials = [100, 300, 500].includes(Number(trials)) ? Number(trials) : 100;
  const screenTrials = 25;
  const objectCfg = {
    dispenserCount,
    dispenserItems,
    stepLockCount,
    lockSteps,
    categoryLockCount,
    autoOrderBoxes
  };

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

    const cand = generateCandidateBoard(sourceLevel, categories, bias, objectCfg);
    const val = validateLevel(cand, categories);
    if (val.status === 'err') continue;

    // Stage 1: fast screening
    const screenRep = evaluateLevelWinrate(cand, categories, {
      trials: screenTrials,
      strategy,
      holdingOpen,
      visualErrors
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
        holdingOpen,
        visualErrors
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
  const finalCand = bestCandidate || generateCandidateBoard(sourceLevel, categories, 0, objectCfg);
  const finalRep = evaluateLevelWinrate(finalCand, categories, {
    trials: finalTrials,
    strategy,
    holdingOpen,
    visualErrors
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

function resolveCatFromList(ref, allCategories) {
  const key = String(ref || '').trim().toLowerCase();
  const found = allCategories.find(
    (c) =>
      c.id.toLowerCase() === key ||
      c.displayName.toLowerCase() === key ||
      (c.guid && c.guid.toLowerCase() === key)
  );
  if (!found) {
    throw new Error(`Unknown category "${ref}". Call list_categories to see valid category names/IDs.`);
  }
  return found;
}

/**
 * Generate a complete, balanced, solvable level from high-level design specs.
 * Rule: each category has exactly 1 box in boxQueue (boxCount === distinct categories used).
 * Any unspecified parameter is automatically chosen based on difficulty & boxCount.
 */
export async function generateLevelBySpec(allCategories, spec = {}) {
  const difficulty = DIFFICULTY_TIERS[spec.difficulty] ? spec.difficulty : 'normal';
  const strategy = spec.strategy === 'casual' ? 'casual' : spec.strategy === 'smart' ? 'smart' : 'human';
  const trials = [100, 300, 500].includes(Number(spec.trials)) ? Number(spec.trials) : 100;
  const holdingOpen = Math.min(5, Math.max(1, Number(spec.holdingOpen) || 3));
  const visualErrors = spec.visualErrors !== false;
  const visibleBoxCount = Math.max(1, Number(spec.visibleBoxCount) || DEFAULT_VISIBLE_BOX_COUNT);
  const visibleRowsWhenFalling = Math.max(0, Number(spec.visibleRowsWhenFalling) || 0);

  // 1. Resolve explicit categories (deduplicated: 1 box per category)
  const chosenCats = [];
  const chosenIds = new Set();
  if (Array.isArray(spec.categories)) {
    for (const ref of spec.categories) {
      const cat = resolveCatFromList(ref, allCategories);
      if (!chosenIds.has(cat.id)) {
        chosenIds.add(cat.id);
        chosenCats.push(cat);
      }
    }
  }

  // 2. Determine boxCount (= distinct category count)
  const defaultBoxCount =
    difficulty === 'normal' ? 7 : difficulty === 'hard' ? 10 : 12;
  const requestedBoxCount = spec.boxCount !== undefined && spec.boxCount !== null
    ? Math.max(2, Math.min(allCategories.length, Number(spec.boxCount)))
    : Math.max(chosenCats.length, defaultBoxCount);
  const targetBoxCount = Math.max(chosenCats.length, requestedBoxCount);

  if (chosenCats.length < targetBoxCount) {
    const remainingPool = shuffleInPlace(
      allCategories.filter((c) => !chosenIds.has(c.id))
    );
    for (const c of remainingPool) {
      if (chosenCats.length >= targetBoxCount) break;
      chosenIds.add(c.id);
      chosenCats.push(c);
    }
  }

  // 3. Build boxQueue (1 box per category)
  const boxQueue = chosenCats.map((cat) => {
    let cap;
    if (Array.isArray(spec.boxCapacity) && spec.boxCapacity.length >= 2) {
      const lo = Math.max(2, Number(spec.boxCapacity[0]) || 3);
      const hi = Math.max(lo, Number(spec.boxCapacity[1]) || 4);
      cap = lo + Math.floor(Math.random() * (hi - lo + 1));
    } else if (typeof spec.boxCapacity === 'number' && spec.boxCapacity >= 2) {
      cap = Math.floor(spec.boxCapacity);
    } else {
      cap = Math.random() < 0.55 ? 4 : 3;
    }
    return { categoryId: cat.id, capacity: cap };
  });

  const totalItems = boxQueue.reduce((s, b) => s + b.capacity, 0);

  // 4. Resolve traps configuration (dispensers, step locks, category locks)
  const traps = spec.traps && typeof spec.traps === 'object' ? spec.traps : {};
  const dispenserCount =
    traps.dispenserCount !== undefined && traps.dispenserCount !== null
      ? Math.max(0, Number(traps.dispenserCount))
      : difficulty === 'normal'
        ? 0
        : difficulty === 'hard'
          ? (totalItems >= 30 ? 1 : 0)
          : (totalItems >= 36 ? 2 : 1);

  const dispenserItems =
    traps.dispenserItems !== undefined && traps.dispenserItems !== null
      ? Math.min(MAX_DISPENSER_ITEMS, Math.max(2, Number(traps.dispenserItems)))
      : 5;

  const stepLockCount =
    traps.stepLockCount !== undefined && traps.stepLockCount !== null
      ? Math.max(0, Number(traps.stepLockCount))
      : difficulty === 'normal'
        ? 0
        : 1;

  const lockSteps =
    traps.lockSteps !== undefined && traps.lockSteps !== null
      ? Math.max(1, Number(traps.lockSteps))
      : Math.max(4, Math.min(12, Math.round(totalItems * 0.2)));

  const categoryLockCount =
    traps.categoryLockCount !== undefined && traps.categoryLockCount !== null
      ? Math.max(0, Number(traps.categoryLockCount))
      : difficulty === 'super_hard'
        ? 1
        : 0;

  // 5. Auto-size cabinetCount & columns if omitted
  const hasFalling = visibleRowsWhenFalling > 0;
  let cabinetCount;
  if (spec.cabinetCount !== undefined && spec.cabinetCount !== null) {
    cabinetCount = Math.max(dispenserCount + 1, Number(spec.cabinetCount));
  } else if (hasFalling) {
    const shelfItems = Math.max(0, totalItems - dispenserCount * dispenserItems);
    cabinetCount = dispenserCount + Math.max(2, Math.ceil(shelfItems / 3));
  } else {
    // Target ~1.25 - 1.55 average layers on Shelf cabinets for interesting depth
    const shelfItems = Math.max(0, totalItems - dispenserCount * dispenserItems);
    const layerFactor = difficulty === 'normal' ? 1.15 : difficulty === 'hard' ? 1.35 : 1.5;
    const shelfCabs = Math.max(2, Math.ceil(shelfItems / (3 * layerFactor)));
    cabinetCount = dispenserCount + shelfCabs;
  }

  // Ensure enough cabinets for locks
  const totalLocks = stepLockCount + categoryLockCount;
  if (cabinetCount <= totalLocks) {
    cabinetCount = totalLocks + 2;
  }

  const columns =
    spec.columns !== undefined && spec.columns !== null
      ? Math.min(8, Math.max(1, Number(spec.columns)))
      : cabinetCount <= 6
        ? 2
        : 3;

  // 6. Auto-size moveLimit if omitted
  const defaultBuffer =
    difficulty === 'normal' ? 10 : difficulty === 'hard' ? 8 : 7;
  const moveLimit =
    spec.moveLimit !== undefined && spec.moveLimit !== null
      ? Math.max(totalItems, Number(spec.moveLimit))
      : totalItems + defaultBuffer;

  const levelName = String(spec.levelName || 'Generated_Level').trim();
  const id =
    levelName.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') ||
    `lvl_${Date.now()}`;

  const skeleton = {
    id,
    levelName,
    moveLimit,
    columns,
    visibleBoxCount,
    visibleRowsWhenFalling,
    cabinets: Array.from({ length: cabinetCount }, () => ({
      kind: CABINET_KIND.SHELF,
      slots: [{ items: [] }, { items: [] }, { items: [] }]
    })),
    boxQueue,
    cabinetLocks: []
  };

  // 7. Run Smart Auto-Fill solver with all constraints & traps
  const result = await smartAutoFillLevel(skeleton, allCategories, {
    difficulty,
    strategy,
    trials,
    holdingOpen,
    visualErrors,
    maxCandidates: Number(spec.maxCandidates) || 30,
    dispenserCount,
    dispenserItems,
    stepLockCount,
    lockSteps,
    categoryLockCount,
    autoOrderBoxes: spec.autoOrderBoxes !== false
  });
  if (result.matched) result.level.difficulty = result.tier.id;
  return result;
}
