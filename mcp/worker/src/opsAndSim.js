// Pure JS (Cloudflare Workers compatible) level normalization and atomic edit ops.

import {
  CABINET_KIND,
  DISPENSER_SLOT,
  createDefaultCategories,
  normalizeLevel,
  parseCabinetKind
} from '../../../js/schema.js';
import { parseDifficulty } from '../../../js/difficulty.js';
import {
  validateLevel,
  syncBoxQueueWithItems,
  shuffleBoardItems
} from '../../../js/validator.js';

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
    difficulty: input.difficulty,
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
        if (op.difficulty !== undefined) draft.difficulty = parseDifficulty(op.difficulty);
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
