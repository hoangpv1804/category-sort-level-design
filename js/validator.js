// Level validation (mirrors Unity LevelData.Validate & CategoryLockDeadlock),
// balance checking, auto-sync boxQueue, auto-fill & shuffle.

import {
  CABINET_KIND,
  CABINET_SLOT_COUNT,
  DISPENSER_SLOT,
  MAX_DISPENSER_ITEMS
} from './schema.js';
import { analyzeLevelVisualRisk } from './visualSimilarity.js';

function countLayers(cabinet) {
  let layerCount = 0;
  for (const slot of cabinet.slots || []) {
    if (slot?.items) layerCount = Math.max(layerCount, slot.items.length);
  }
  return layerCount;
}

function findStuckLocks(cabinets, locks) {
  const stuck = [];
  for (let i = 0; i < locks.length; i++) {
    if (locks[i].categoryId != null) stuck.push(i);
  }

  let opened = true;
  while (opened) {
    const hidden = new Set();
    for (const i of stuck) {
      const cab = cabinets[locks[i].cabinet];
      if (!cab) continue;
      for (const slot of cab.slots || []) {
        for (const item of slot.items || []) {
          if (item.categoryId != null) hidden.add(item.categoryId);
        }
      }
    }
    const before = stuck.length;
    for (let idx = stuck.length - 1; idx >= 0; idx--) {
      if (!hidden.has(locks[stuck[idx]].categoryId)) {
        stuck.splice(idx, 1);
      }
    }
    opened = stuck.length < before;
  }

  return stuck;
}

export function validateLevel(level, categories) {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const itemCounts = new Map();
  const boxCaps = new Map();
  const issues = [];

  let totalItems = 0;
  let totalCapacity = 0;
  const hasFallingCabinets = (Number(level.visibleRowsWhenFalling) || 0) > 0;
  const locks = Array.isArray(level.cabinetLocks) ? level.cabinetLocks : [];
  const emptyCells = Array.isArray(level.emptyCells) ? level.emptyCells : [];
  const columns = Number(level.columns) || 0;

  if (columns < 1) {
    issues.push({ severity: 'err', message: 'Level must have at least 1 column.' });
  }
  if (!level.cabinets || level.cabinets.length === 0) {
    issues.push({ severity: 'err', message: 'Level has no cabinets.' });
  }

  (level.cabinets || []).forEach((cab, ci) => {
    const isDispenser = cab.kind === CABINET_KIND.DISPENSER;
    if (!cab.slots || cab.slots.length !== CABINET_SLOT_COUNT) {
      issues.push({
        severity: 'warn',
        target: { cabIdx: ci },
        message: `Cabinet #${ci + 1} has ${cab.slots?.length || 0} slot(s) (Unity expects ${CABINET_SLOT_COUNT}).`
      });
    }

    (cab.slots || []).forEach((slot, si) => {
      const items = slot.items || [];
      if (isDispenser && si !== DISPENSER_SLOT) {
        if (items.length > 0) {
          issues.push({
            severity: 'err',
            target: { cabIdx: ci, slotIdx: si },
            message: `Cabinet #${ci + 1} is a Dispenser: only Slot #${DISPENSER_SLOT + 1} may hold items.`
          });
        }
        return;
      }

      if (items.length === 0 || items[0].categoryId == null) {
        issues.push({
          severity: 'warn',
          target: { cabIdx: ci, slotIdx: si },
          message: `Cabinet #${ci + 1} Slot #${si + 1} has an empty front layer (every active slot must hold an item at the start).`
        });
      }

      items.forEach((it, ii) => {
        if (it.categoryId == null) return; // Empty back-layer spacer
        totalItems++;
        itemCounts.set(it.categoryId, (itemCounts.get(it.categoryId) || 0) + 1);
        const cat = catMap.get(it.categoryId);
        if (!cat) {
          issues.push({
            severity: 'err',
            target: { cabIdx: ci, slotIdx: si },
            message: `Cabinet #${ci + 1} Slot #${si + 1} layer ${ii} references missing category.`
          });
        } else if (it.spriteIndex < 0 || it.spriteIndex >= cat.itemSprites.length) {
          issues.push({
            severity: 'warn',
            target: { cabIdx: ci, slotIdx: si },
            message: `Cabinet #${ci + 1} Slot #${si + 1}: spriteIndex ${it.spriteIndex} is out of range for "${cat.displayName}" (0..${Math.max(0, cat.itemSprites.length - 1)}).`
          });
        }
      });
    });

    // Report empty back layers (mirrors LevelData.ReportEmptyLayers)
    const layerCount = countLayers(cab);
    for (let depth = 1; depth < layerCount; depth++) {
      let hasItem = false;
      for (const slot of cab.slots || []) {
        if (slot.items && depth < slot.items.length && slot.items[depth].categoryId != null) {
          hasItem = true;
          break;
        }
      }
      if (!hasItem) {
        issues.push({
          severity: 'err',
          target: { cabIdx: ci },
          message: `Cabinet #${ci + 1} layer ${depth} has no items (all slots are empty spacers).`
        });
      }
    }

    if (isDispenser && layerCount > MAX_DISPENSER_ITEMS) {
      issues.push({
        severity: 'err',
        target: { cabIdx: ci, slotIdx: DISPENSER_SLOT },
        message: `Cabinet #${ci + 1} dispenses ${layerCount} items (max ${MAX_DISPENSER_ITEMS}).`
      });
    }

    if (hasFallingCabinets && !isDispenser && layerCount > 1) {
      issues.push({
        severity: 'err',
        target: { cabIdx: ci },
        message: `Cabinet #${ci + 1} has ${layerCount} layers: falling cabinets hold a single layer.`
      });
    }
  });

  (level.boxQueue || []).forEach((box, bi) => {
    totalCapacity += box.capacity;
    boxCaps.set(box.categoryId, (boxCaps.get(box.categoryId) || 0) + box.capacity);
    if (!catMap.has(box.categoryId)) {
      issues.push({
        severity: 'err',
        message: `Box #${bi + 1} references a missing category.`
      });
    }
    if (box.capacity < 1) {
      issues.push({
        severity: 'err',
        message: `Box #${bi + 1} has capacity < 1.`
      });
    }
  });

  // Build per-category balance summary
  const allCatIds = new Set([...itemCounts.keys(), ...boxCaps.keys()]);
  const balance = [];

  allCatIds.forEach((catId) => {
    const cat = catMap.get(catId);
    const items = itemCounts.get(catId) || 0;
    const capacity = boxCaps.get(catId) || 0;
    const delta = items - capacity;
    balance.push({
      categoryId: catId,
      displayName: cat?.displayName || 'Unknown',
      color: cat?.color || '#64748b',
      items,
      capacity,
      delta
    });

    if (delta !== 0) {
      const dir = delta > 0 ? `${delta} extra item(s) without box capacity` : `${Math.abs(delta)} unfilled box slot(s)`;
      issues.push({
        severity: 'err',
        message: `"${cat?.displayName || 'Unknown'}": ${items} items vs ${capacity} box capacity (${dir}).`
      });
    }
  });

  // Validate emptyCells (mirrors Unity LevelData.ReportInvalidEmptyCells)
  if (emptyCells.length > 0) {
    if (hasFallingCabinets) {
      issues.push({
        severity: 'err',
        message: 'Falling cabinets cannot have empty cells.'
      });
    } else if (columns >= 1) {
      const cellCount = (level.cabinets?.length || 0) + emptyCells.length;
      const uniqueCells = new Set();
      emptyCells.forEach((cell) => {
        if (!Number.isInteger(cell) || cell < 0 || cell >= cellCount) {
          issues.push({
            severity: 'err',
            message: `Empty cell ${cell} is outside the board of ${cellCount} cells.`
          });
        } else if (uniqueCells.has(cell)) {
          issues.push({
            severity: 'err',
            message: `Empty cell ${cell} is listed again.`
          });
        } else {
          uniqueCells.add(cell);
        }
      });

      for (let rowStart = 0; rowStart < cellCount; rowStart += columns) {
        const rowEnd = Math.min(rowStart + columns, cellCount);
        let rowEmpty = true;
        for (let c = rowStart; c < rowEnd; c++) {
          if (!uniqueCells.has(c)) {
            rowEmpty = false;
            break;
          }
        }
        if (rowEmpty) {
          issues.push({
            severity: 'err',
            message: `Row ${Math.floor(rowStart / columns) + 1} (index ${Math.floor(rowStart / columns)}) has no cabinets.`
          });
        }
      }
    }
  }

  // Validate cabinetLocks (mirrors LevelData.ReportInvalidLocks)
  const lockedCabinets = new Set();
  let lockStructError = false;
  locks.forEach((lock, li) => {
    const opensByCat = lock.categoryId != null;
    if (!opensByCat && (Number(lock.count) || 0) < 1) {
      issues.push({
        severity: 'err',
        message: `Lock #${li + 1} count must be at least 1.`
      });
      lockStructError = true;
    }
    if (opensByCat && !boxCaps.has(lock.categoryId)) {
      const name = catMap.get(lock.categoryId)?.displayName || 'Unknown';
      issues.push({
        severity: 'err',
        message: `Lock #${li + 1} waits for "${name}" but the level has no box of it.`
      });
      lockStructError = true;
    }
    if (lock.cabinet < 0 || lock.cabinet >= (level.cabinets?.length || 0)) {
      issues.push({
        severity: 'err',
        message: `Lock #${li + 1} targets Cabinet #${lock.cabinet + 1} (out of range).`
      });
      lockStructError = true;
    } else if (lockedCabinets.has(lock.cabinet)) {
      issues.push({
        severity: 'err',
        message: `Lock #${li + 1} targets Cabinet #${lock.cabinet + 1} again.`
      });
      lockStructError = true;
    } else {
      lockedCabinets.add(lock.cabinet);
    }
  });

  if (level.cabinets?.length > 0 && lockedCabinets.size === level.cabinets.length) {
    issues.push({ severity: 'err', message: 'Every cabinet is locked.' });
    lockStructError = true;
  }

  if (!lockStructError && locks.length > 0) {
    const stuck = findStuckLocks(level.cabinets, locks);
    stuck.forEach((li) => {
      const name = catMap.get(locks[li].categoryId)?.displayName || 'Unknown';
      issues.push({
        severity: 'err',
        message: `Lock #${li + 1} can never open: "${name}" items are behind locks that wait for each other.`
      });
    });
  }

  if (totalItems === 0) {
    issues.push({
      severity: 'warn',
      message: 'Board has 0 items placed in cabinets.'
    });
  }

  if (!level.boxQueue || level.boxQueue.length === 0) {
    issues.push({
      severity: 'err',
      message: 'Box Queue is empty.'
    });
  }

  if (level.visibleBoxCount > level.boxQueue.length && level.boxQueue.length > 0) {
    issues.push({
      severity: 'warn',
      message: `visibleBoxCount (${level.visibleBoxCount}) exceeds total boxes (${level.boxQueue.length}).`
    });
  }

  if (totalItems > 0 && level.moveLimit < totalItems) {
    issues.push({
      severity: 'err',
      message: `moveLimit (${level.moveLimit}) is less than total items (${totalItems}) — level cannot be completed.`
    });
  } else if (totalItems > 0 && level.moveLimit - totalItems < 4) {
    issues.push({
      severity: 'suggestion',
      message: `Tight move margin: only ${level.moveLimit - totalItems} buffer move(s) above ${totalItems} items. Consider +4..10 buffer moves.`
    });
  }

  const visualRisk = analyzeLevelVisualRisk(level, categories);
  if (
    visualRisk &&
    visualRisk.riskLevel === 'high' &&
    Array.isArray(visualRisk.topPairs) &&
    visualRisk.topPairs.length > 0
  ) {
    const topSummary = visualRisk.topPairs
      .slice(0, 3)
      .map((p) => `${p.nameA} ↔ ${p.nameB} (${Math.round((p.confusion || 0) * 100)}%)`)
      .join(', ');
    issues.push({
      severity: 'warn',
      message: `High visual confusion risk (${visualRisk.score}/100): ${topSummary}. Players may misclick visually similar items.`
    });
  }

  const hasErrors = issues.some((i) => i.severity === 'err');
  const hasWarnings = issues.some((i) => i.severity === 'warn');

  return {
    totalItems,
    totalCapacity,
    balance,
    issues,
    visualRisk,
    info: {
      cabinets: (level.cabinets || []).length,
      boxes: (level.boxQueue || []).length,
      locks: locks.length,
      categoriesUsed: allCatIds.size,
      bufferMoves: Math.max(0, level.moveLimit - totalItems)
    },
    status: hasErrors ? 'err' : hasWarnings ? 'warn' : 'ok'
  };
}

/**
 * Auto-sync boxQueue capacities to match the items currently in cabinets.
 */
export function syncBoxQueueWithItems(level) {
  const counts = new Map();
  level.cabinets.forEach((cab) =>
    cab.slots.forEach((slot) =>
      slot.items.forEach((it) => {
        if (it.categoryId == null) return;
        counts.set(it.categoryId, (counts.get(it.categoryId) || 0) + 1);
      })
    )
  );

  // Preserve existing order of categories in boxQueue where possible
  const newQueue = [];
  const seen = new Set();

  level.boxQueue.forEach((box) => {
    const remaining = counts.get(box.categoryId) || 0;
    if (remaining > 0 && !seen.has(box.categoryId)) {
      seen.add(box.categoryId);
      newQueue.push({ categoryId: box.categoryId, capacity: remaining });
    }
  });

  counts.forEach((count, catId) => {
    if (!seen.has(catId) && count > 0) {
      newQueue.push({ categoryId: catId, capacity: count });
    }
  });

  level.boxQueue = newQueue;
}

/**
 * Shuffle all non-empty items across slots while preserving empty spacer positions.
 */
export function shuffleBoardItems(level) {
  const pool = [];

  level.cabinets.forEach((cab) =>
    cab.slots.forEach((slot) => {
      slot.items.forEach((it) => {
        if (it.categoryId != null) pool.push({ ...it });
      });
    })
  );

  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  let cursor = 0;
  level.cabinets.forEach((cab) =>
    cab.slots.forEach((slot) => {
      slot.items = slot.items.map((it) =>
        it.categoryId == null ? { categoryId: null, spriteIndex: 0 } : pool[cursor++]
      );
    })
  );
}

/**
 * Auto-fill active cabinet slots with balanced random items matching the boxQueue
 * (or evenly across categories if boxQueue is empty).
 */
export function autoFillBalancedLevel(level, categories) {
  if (!categories.length) return;
  const catMap = new Map(categories.map((c) => [c.id, c]));

  const activeSlots = [];
  level.cabinets.forEach((cab) => {
    const isDispenser = cab.kind === CABINET_KIND.DISPENSER;
    cab.slots.forEach((slot, si) => {
      slot.items = [];
      if (!isDispenser || si === DISPENSER_SLOT) {
        activeSlots.push(slot);
      }
    });
  });

  if (activeSlots.length === 0) return;

  // Build item pool from boxQueue if non-empty, otherwise evenly from categories
  const pool = [];
  if (level.boxQueue.length > 0) {
    level.boxQueue.forEach((box) => {
      const cat = catMap.get(box.categoryId) || categories[0];
      const spriteCount = Math.max(1, cat.itemSprites.length);
      for (let i = 0; i < box.capacity; i++) {
        pool.push({
          categoryId: cat.id,
          spriteIndex: Math.floor(Math.random() * spriteCount)
        });
      }
    });
  } else {
    for (let i = 0; i < activeSlots.length; i++) {
      const cat = categories[i % categories.length];
      const spriteCount = Math.max(1, cat.itemSprites.length);
      pool.push({
        categoryId: cat.id,
        spriteIndex: Math.floor(Math.random() * spriteCount)
      });
    }
  }

  // Shuffle pool
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  // Distribute items across active slots
  pool.forEach((item, idx) => {
    activeSlots[idx % activeSlots.length].items.push(item);
  });

  if (level.boxQueue.length === 0) {
    syncBoxQueueWithItems(level);
  }
}
