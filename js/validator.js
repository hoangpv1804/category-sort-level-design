// Level validation, balance checking, auto-sync boxQueue, auto-fill & shuffle.

export function validateLevel(level, categories) {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const itemCounts = new Map();
  const boxCaps = new Map();
  const issues = [];

  let totalItems = 0;
  let totalCapacity = 0;

  level.cabinets.forEach((cab, ci) => {
    cab.slots.forEach((slot, si) => {
      slot.items.forEach((it, ii) => {
        totalItems++;
        itemCounts.set(it.categoryId, (itemCounts.get(it.categoryId) || 0) + 1);
        const cat = catMap.get(it.categoryId);
        if (!cat) {
          issues.push({
            severity: 'err',
            message: `Cabinet #${ci + 1} Slot #${si + 1} item #${ii + 1} references missing category.`
          });
        } else if (it.spriteIndex < 0 || it.spriteIndex >= cat.itemSprites.length) {
          issues.push({
            severity: 'warn',
            message: `Cabinet #${ci + 1} Slot #${si + 1}: spriteIndex ${it.spriteIndex} is out of range for "${cat.displayName}" (0..${Math.max(0, cat.itemSprites.length - 1)}).`
          });
        }
      });
    });
  });

  level.boxQueue.forEach((box, bi) => {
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

  if (totalItems === 0) {
    issues.push({
      severity: 'warn',
      message: 'Board has 0 items placed in cabinets.'
    });
  }

  if (level.boxQueue.length === 0) {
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
  }

  const hasErrors = issues.some((i) => i.severity === 'err');
  const hasWarnings = issues.some((i) => i.severity === 'warn');

  return {
    totalItems,
    totalCapacity,
    balance,
    issues,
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
 * Shuffle all existing items across all slots while preserving slot stack sizes.
 */
export function shuffleBoardItems(level) {
  const pool = [];
  const lengths = [];

  level.cabinets.forEach((cab) =>
    cab.slots.forEach((slot) => {
      lengths.push(slot.items.length);
      slot.items.forEach((it) => pool.push({ ...it }));
    })
  );

  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  let cursor = 0;
  let slotIdx = 0;
  level.cabinets.forEach((cab) =>
    cab.slots.forEach((slot) => {
      const len = lengths[slotIdx++];
      slot.items = pool.slice(cursor, cursor + len);
      cursor += len;
    })
  );
}

/**
 * Auto-fill all cabinet slots with balanced random items matching the boxQueue
 * (or evenly across categories if boxQueue is empty).
 */
export function autoFillBalancedLevel(level, categories) {
  if (!categories.length) return;
  const catMap = new Map(categories.map((c) => [c.id, c]));

  const totalSlots = level.cabinets.reduce((sum, c) => sum + c.slots.length, 0);
  if (totalSlots === 0) return;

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
    for (let i = 0; i < totalSlots; i++) {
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

  // Clear slots first
  const allSlots = [];
  level.cabinets.forEach((cab) =>
    cab.slots.forEach((slot) => {
      slot.items = [];
      allSlots.push(slot);
    })
  );

  // Distribute items across slots (stacks evenly if pool > totalSlots)
  pool.forEach((item, idx) => {
    allSlots[idx % allSlots.length].items.push(item);
  });

  if (level.boxQueue.length === 0) {
    syncBoxQueueWithItems(level);
  }
}
