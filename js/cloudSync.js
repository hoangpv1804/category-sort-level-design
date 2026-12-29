// Pure sync logic shared by the web editor and the Cloudflare Worker.
// A "base" is the fingerprint of the cloud version a local level was last in step with.

function hashText(text) {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}

export function levelFingerprint(level) {
  return hashText(
    JSON.stringify([
      level.levelName,
      level.difficulty || null,
      level.moveLimit,
      level.columns,
      level.visibleBoxCount,
      level.visibleRowsWhenFalling || 0,
      (level.cabinets || []).map((cab) => [
        cab.kind,
        cab.slots.map((slot) => slot.items.map((it) => [it.categoryId ?? null, it.spriteIndex]))
      ]),
      level.emptyCells || [],
      (level.boxQueue || []).map((box) => [box.categoryId, box.capacity]),
      (level.cabinetLocks || []).map((lock) => [lock.cabinet, lock.count, lock.categoryId ?? null])
    ])
  );
}

export function fingerprintAll(levels) {
  return Object.fromEntries(levels.map((level) => [level.id, levelFingerprint(level)]));
}

/**
 * Three-way merge: untouched levels follow the cloud, local work is never dropped.
 * heldId: a level with an open unsaved draft; it is left alone so Save can detect the conflict.
 */
export function mergeCloudLevels({ localLevels, incomingLevels, base, heldId = null }) {
  const localById = new Map(localLevels.map((level) => [level.id, level]));
  const incomingIds = new Set(incomingLevels.map((level) => level.id));
  const nextBase = {};
  const levels = [];
  const conflictIds = [];

  for (const incoming of incomingLevels) {
    const { id } = incoming;
    const local = localById.get(id);
    const cloudPrint = levelFingerprint(incoming);
    const basePrint = base[id];

    if (!local) {
      if (basePrint === cloudPrint) nextBase[id] = basePrint;
      else {
        levels.push(incoming);
        nextBase[id] = cloudPrint;
      }
      continue;
    }

    const localPrint = levelFingerprint(local);
    if (localPrint === cloudPrint) {
      levels.push(local);
      nextBase[id] = cloudPrint;
    } else if (localPrint === basePrint && id !== heldId) {
      levels.push(incoming);
      nextBase[id] = cloudPrint;
    } else {
      levels.push(local);
      if (basePrint) nextBase[id] = basePrint;
      if (basePrint !== cloudPrint) conflictIds.push(id);
    }
  }

  for (const local of localLevels) {
    if (incomingIds.has(local.id)) continue;
    const basePrint = base[local.id];
    const removedInCloud = basePrint && basePrint === levelFingerprint(local) && local.id !== heldId;
    if (removedInCloud) continue;
    levels.push(local);
  }

  return { levels, base: nextBase, conflictIds };
}

export function listUnsynced(levels, base) {
  const ids = new Set(levels.map((level) => level.id));
  return {
    changed: levels.filter((level) => base[level.id] !== levelFingerprint(level)),
    deletedIds: Object.keys(base).filter((id) => !ids.has(id))
  };
}
