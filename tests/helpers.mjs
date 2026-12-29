import { createDefaultCategories } from '../js/schema.js';

export const categories = createDefaultCategories();
const plain = categories.filter((c) => c.itemSprites.length >= 8 && !categories.some((o) => o.parentId === c.id));
export const [A, B, C] = plain.map((c) => c.id);

// layers: front to back, each a list of up to 3 category ids
export function shelf(...layers) {
  return {
    kind: 0,
    slots: [0, 1, 2].map((s) => ({
      items: layers.map((layer) => ({ categoryId: layer[s] ?? null, spriteIndex: 0 }))
    }))
  };
}

export function makeLevel(overrides = {}) {
  return {
    id: 'lvl_test',
    levelName: 'Level_01',
    difficulty: null,
    moveLimit: 20,
    columns: 2,
    visibleBoxCount: 2,
    visibleRowsWhenFalling: 0,
    cabinets: [shelf([A, A, A]), shelf([B, B, B])],
    emptyCells: [],
    boxQueue: [
      { categoryId: A, capacity: 3 },
      { categoryId: B, capacity: 3 }
    ],
    cabinetLocks: [],
    ...overrides
  };
}
