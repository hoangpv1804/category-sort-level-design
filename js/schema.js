// Data models, built-in categories & levels (synced from Unity Assets/_Project/Data),
// JSON serialization (Embedded Struct & Normalized), C# struct generator,
// and Unity .asset YAML parser.

import * as builtinLevelsMod from './builtinLevels.js';

const BUILTIN_LEVEL_DEFS = builtinLevelsMod.BUILTIN_LEVEL_DEFS;

export function getBuiltinLevelsUpdatedAt() {
  return builtinLevelsMod.BUILTIN_LEVELS_UPDATED_AT || null;
}

export const CABINET_KIND = {
  SHELF: 0,
  DISPENSER: 1
};

export const CABINET_SLOT_COUNT = 3;
export const DISPENSER_SLOT = 1;
export const MAX_DISPENSER_ITEMS = 10;
export const DEFAULT_VISIBLE_BOX_COUNT = 2;
export const MAX_EXTRA_ACTIVE_BOXES = 1;

export const DEFAULT_COLORS = [
  '#f97316', '#a855f7', '#ec4899', '#38bdf8',
  '#fb7185', '#eab308', '#f472b6', '#ef4444',
  '#8b5cf6', '#22c55e', '#facc15', '#fb923c',
  '#06b6d4', '#6366f1', '#3b82f6', '#fde047',
  '#d97706', '#c2410c', '#14b8a6', '#10b981'
];

export function uid(prefix = 'id') {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

function buildCategory({ id, guid, displayName, color, folder, files }) {
  const itemSprites = files.map((file) => file.replace(/\.png$/i, ''));
  const spritePreviews = {};
  files.forEach((file, idx) => {
    spritePreviews[idx] = `./assets/items/${folder}/${encodeURIComponent(file)}`;
  });
  return {
    id,
    guid,
    displayName,
    color,
    itemSprites,
    spritePreviews
  };
}

const BUILTIN_CATEGORY_DEFS = [
  {
    "id": "cat_animals",
    "guid": "cf45e910d94fc974f8600e2b5d0c8dc2",
    "displayName": "Animals",
    "color": "#f97316",
    "folder": "01_animals",
    "files": [
      "Item_1.png",
      "Item_2.png",
      "Item_3.png",
      "Item_4.png",
      "Item_5.png",
      "Item_6.png",
      "Item_7.png",
      "Item_8.png",
      "Item_9.png",
      "Item_10.png",
      "Item_11.png",
      "Item_12.png",
      "Item_13.png",
      "Item_14.png",
      "Item_15.png",
      "Item_16.png"
    ]
  },
  {
    "id": "cat_baby_bibs",
    "guid": "ad88502d55ed9c64f802a2a3dc6f2388",
    "displayName": "Baby Bibs",
    "color": "#f472b6",
    "folder": "02_baby_bibs",
    "files": [
      "Item_1.png",
      "Item_2.png",
      "Item_3.png",
      "Item_4.png",
      "Item_5.png",
      "Item_6.png",
      "Item_7.png",
      "Item_8.png",
      "Item_9.png",
      "Item_10.png",
      "Item_11.png",
      "Item_12.png",
      "Item_13.png",
      "Item_14.png",
      "Item_15.png",
      "Item_16.png"
    ]
  },
  {
    "id": "cat_breakfast",
    "guid": "ee3312d142a58bd4381514c7334be68d",
    "displayName": "Breakfast",
    "color": "#f59e0b",
    "folder": "03_breakfast",
    "files": [
      "item_1.png",
      "item_2.png",
      "item_3.png",
      "item_4.png",
      "item_5.png",
      "item_6.png",
      "item_7.png",
      "item_8.png",
      "item_9.png",
      "item_10.png",
      "item_11.png",
      "item_12.png",
      "item_13.png",
      "item_14.png",
      "item_15.png",
      "item_16.png"
    ]
  },
  {
    "id": "cat_cupcakes",
    "guid": "b4f8c0799ee7ca047a857c40ccf932c9",
    "displayName": "Cupcakes",
    "color": "#fb923c",
    "folder": "04_cupcakes",
    "files": [
      "item_1.png",
      "item_2.png",
      "item_3.png",
      "item_4.png",
      "item_5.png",
      "item_6.png",
      "item_7.png",
      "item_8.png",
      "item_9.png",
      "item_10.png",
      "item_11.png",
      "item_12.png",
      "item_13.png",
      "item_14.png",
      "item_15.png",
      "item_16.png"
    ]
  },
  {
    "id": "cat_drinks",
    "guid": "dae17135cfb6871489bfcfb195114e3f",
    "displayName": "Drinks",
    "color": "#38bdf8",
    "folder": "05_drinks",
    "files": [
      "item_1.png",
      "item_2.png",
      "item_3.png",
      "item_4.png",
      "item_5.png",
      "item_6.png",
      "item_7.png",
      "item_8.png",
      "item_9.png",
      "item_10.png",
      "item_11.png",
      "item_12.png",
      "item_13.png",
      "item_14.png",
      "item_15.png",
      "item_16.png"
    ]
  },
  {
    "id": "cat_fast_food",
    "guid": "704601f2bee9bbd42b15620fc1cb72bb",
    "displayName": "Fast Food",
    "color": "#ef4444",
    "folder": "06_fast_food",
    "files": [
      "item_1.png",
      "item_2.png",
      "item_3.png",
      "item_4.png",
      "item_5.png",
      "item_6.png",
      "item_7.png",
      "item_8.png",
      "item_9.png",
      "item_10.png",
      "item_11.png",
      "item_12.png",
      "item_13.png",
      "item_14.png",
      "item_15.png",
      "item_16.png"
    ]
  },
  {
    "id": "cat_flower",
    "guid": "c94d494d7411c0e408b65b64334cc7e6",
    "displayName": "Flower",
    "color": "#ec4899",
    "folder": "07_flower",
    "files": [
      "item_1.png",
      "item_2.png",
      "item_3.png",
      "item_4.png",
      "item_5.png",
      "item_6.png",
      "item_7.png",
      "item_8.png",
      "item_9.png",
      "item_10.png",
      "item_11.png",
      "item_12.png",
      "item_13.png",
      "item_14.png",
      "item_15.png",
      "item_16.png"
    ]
  },
  {
    "id": "cat_fruits",
    "guid": "a9751b155e89a814cb57f20b89a41ebc",
    "displayName": "Fruits",
    "color": "#22c55e",
    "folder": "08_fruits",
    "files": [
      "item_1.png",
      "item_2.png",
      "item_3.png",
      "item_4.png",
      "item_5.png",
      "item_6.png",
      "item_7.png",
      "item_8.png",
      "item_9.png",
      "item_11.png",
      "item_12.png",
      "item_13.png",
      "item_14.png",
      "item_15.png",
      "item_16.png",
      "item_110.png"
    ]
  },
  {
    "id": "cat_garden_tools",
    "guid": "886c784aac3a7314f9ed5d7ec3b67eee",
    "displayName": "Garden Tools",
    "color": "#10b981",
    "folder": "09_garden_tools",
    "files": [
      "1.png",
      "2.png",
      "3.png",
      "4.png",
      "5.png",
      "6.png",
      "7.png",
      "8.png",
      "9.png",
      "10.png",
      "11.png",
      "12.png",
      "13.png",
      "14.png",
      "15.png",
      "16.png"
    ]
  },
  {
    "id": "cat_ice_cream",
    "guid": "9d5ee454fe76e02458322224229fb7ff",
    "displayName": "Ice Cream",
    "color": "#a855f7",
    "folder": "10_ice_cream",
    "files": [
      "Item_1.png",
      "Item_2.png",
      "Item_3.png",
      "Item_4.png",
      "Item_5.png",
      "Item_6.png",
      "Item_7.png",
      "Item_8.png",
      "Item_9.png",
      "Item_10.png",
      "Item_11.png",
      "Item_12.png",
      "Item_13.png",
      "Item_14.png",
      "Item_15.png",
      "Item_16.png"
    ]
  },
  {
    "id": "cat_jam_jars",
    "guid": "3fa2cf3063931be4d8f934f22ea0d6ce",
    "displayName": "Jam Jars",
    "color": "#e11d48",
    "folder": "11_jam_jars",
    "files": [
      "Item_1.png",
      "Item_2.png",
      "Item_3.png",
      "Item_4.png",
      "Item_5.png",
      "Item_6.png",
      "Item_7.png",
      "Item_8.png",
      "Item_9.png",
      "Item_10.png",
      "Item_11.png",
      "Item_12.png",
      "Item_13.png",
      "Item_14.png",
      "Item_15.png",
      "Item_16.png"
    ]
  },
  {
    "id": "cat_juice",
    "guid": "f31514861a0c438498126d38a8aeffa6",
    "displayName": "Juice",
    "color": "#facc15",
    "folder": "12_juice",
    "files": [
      "1.png",
      "2.png",
      "3.png",
      "4.png",
      "5.png",
      "6.png",
      "7.png",
      "8.png",
      "9.png",
      "10.png",
      "11.png",
      "12.png",
      "13.png",
      "14.png",
      "15.png",
      "16.png"
    ]
  },
  {
    "id": "cat_mushroom",
    "guid": "9083d5bb677c94d418b44b2374d09833",
    "displayName": "Mushroom",
    "color": "#b45309",
    "folder": "13_mushroom",
    "files": [
      "1.png",
      "2.png",
      "3.png",
      "4.png",
      "5.png",
      "6.png",
      "7.png",
      "8.png",
      "9.png",
      "10.png",
      "11.png",
      "12.png",
      "13.png",
      "14.png",
      "15.png",
      "16.png"
    ]
  },
  {
    "id": "cat_noodle",
    "guid": "8e4d0e51afc494f42bc40f2305dac59c",
    "displayName": "Noodle",
    "color": "#eab308",
    "folder": "14_noodle",
    "files": [
      "1.png",
      "2.png",
      "3.png",
      "4.png",
      "5.png",
      "6.png",
      "7.png",
      "8.png",
      "9.png",
      "10.png",
      "11.png",
      "12.png",
      "13.png",
      "14.png",
      "15.png",
      "16.png"
    ]
  },
  {
    "id": "cat_nuts",
    "guid": "70159c9555df9fb439a1a10ade8a5f1a",
    "displayName": "Nuts",
    "color": "#d97706",
    "folder": "15_nuts",
    "files": [
      "1.png",
      "2.png",
      "3.png",
      "4.png",
      "5.png",
      "6.png",
      "7.png",
      "8.png",
      "9.png",
      "10.png",
      "11.png",
      "12.png",
      "13.png",
      "14.png",
      "15.png",
      "16.png"
    ]
  },
  {
    "id": "cat_seashells",
    "guid": "c77111ed90688a847a632b97c408f722",
    "displayName": "Seashells",
    "color": "#06b6d4",
    "folder": "16_seashells",
    "files": [
      "Item_1.png",
      "Item_2.png",
      "Item_3.png",
      "Item_4.png",
      "Item_5.png",
      "Item_6.png",
      "Item_7.png",
      "Item_8.png",
      "Item_9.png",
      "Item_10.png",
      "Item_11.png",
      "Item_12.png",
      "Item_13.png",
      "Item_14.png",
      "Item_15.png",
      "Item_16.png"
    ]
  },
  {
    "id": "cat_snacks",
    "guid": "8dbe59be09754b54c8aae94a13777a58",
    "displayName": "Snacks",
    "color": "#8b5cf6",
    "folder": "17_snacks",
    "files": [
      "Item_1.png",
      "Item_2.png",
      "Item_3.png",
      "Item_4.png",
      "Item_5.png",
      "Item_6.png",
      "Item_7.png",
      "Item_8.png",
      "Item_9.png",
      "Item_10.png",
      "Item_11.png",
      "Item_12.png",
      "Item_13.png",
      "Item_14.png",
      "Item_15.png",
      "Item_16.png"
    ]
  },
  {
    "id": "cat_sushi",
    "guid": "1f9e3a970dfb9db47a69d75822c574ba",
    "displayName": "Sushi",
    "color": "#fb7185",
    "folder": "18_sushi",
    "files": [
      "Item_1.png",
      "Item_2.png",
      "Item_3.png",
      "Item_4.png",
      "Item_5.png",
      "Item_6.png",
      "Item_7.png",
      "Item_8.png",
      "Item_9.png",
      "Item_10.png",
      "Item_11.png",
      "Item_12.png",
      "Item_13.png",
      "Item_14.png",
      "Item_15.png",
      "Item_16.png"
    ]
  },
  {
    "id": "cat_vegetables",
    "guid": "7f093bebbf4f2f44bab4dcf67cee7365",
    "displayName": "Vegetables",
    "color": "#16a34a",
    "folder": "19_vegetables",
    "files": [
      "1.png",
      "2.png",
      "3.png",
      "4.png",
      "5.png",
      "6.png",
      "7.png",
      "8.png",
      "9.png",
      "10.png",
      "11.png",
      "12.png",
      "13.png",
      "14.png",
      "15.png",
      "16.png"
    ]
  }
];

export function createDefaultCategories() {
  return BUILTIN_CATEGORY_DEFS.map(buildCategory);
}

/**
 * Fill in any missing spritePreviews on categories that match a built-in category
 * (by guid or displayName). Keeps any user-uploaded previews intact.
 */
export function hydrateCategoryPreviews(categories) {
  const builtins = createDefaultCategories();
  const byGuid = new Map(builtins.map((c) => [c.guid, c]));
  const byName = new Map(builtins.map((c) => [c.displayName.toLowerCase(), c]));

  categories.forEach((cat) => {
    const match =
      (cat.guid && byGuid.get(cat.guid)) ||
      byName.get((cat.displayName || '').trim().toLowerCase());
    if (!match) return;
    if (!cat.spritePreviews) cat.spritePreviews = {};
    Object.entries(match.spritePreviews).forEach(([idx, url]) => {
      if (!cat.spritePreviews[idx]) {
        cat.spritePreviews[idx] = url;
      }
    });
  });

  return categories;
}

export function createDefaultLevels() {
  return JSON.parse(JSON.stringify(BUILTIN_LEVEL_DEFS)).map(normalizeLevel);
}

// Mirrors the Unity Level_01.asset exactly (Baby Item, Book, Cats)
export function createSampleLevel01() {
  return normalizeLevel(JSON.parse(JSON.stringify(BUILTIN_LEVEL_DEFS[0])));
}

export function createBlankLevel(name = 'Level_20', categories = []) {
  const firstCat = categories[0]?.id || null;
  return {
    id: uid('lvl'),
    levelName: name,
    moveLimit: 20,
    columns: 2,
    visibleBoxCount: DEFAULT_VISIBLE_BOX_COUNT,
    visibleRowsWhenFalling: 0,
    cabinets: [
      { kind: CABINET_KIND.SHELF, slots: [{ items: [] }, { items: [] }, { items: [] }] },
      { kind: CABINET_KIND.SHELF, slots: [{ items: [] }, { items: [] }, { items: [] }] }
    ],
    boxQueue: firstCat ? [{ categoryId: firstCat, capacity: 3 }] : [],
    cabinetLocks: []
  };
}

export function parseCabinetKind(raw) {
  if (raw === CABINET_KIND.DISPENSER || raw === '1') return CABINET_KIND.DISPENSER;
  if (typeof raw === 'string' && raw.trim().toLowerCase() === 'dispenser') {
    return CABINET_KIND.DISPENSER;
  }
  return CABINET_KIND.SHELF;
}

export function normalizeLevel(level) {
  const cabinets = (level.cabinets || []).map((cab) => ({
    kind: parseCabinetKind(cab.kind),
    slots: (cab.slots || []).map((slot) => ({
      items: (slot.items || []).map((it) => ({
        categoryId: it.categoryId ?? null,
        spriteIndex: it.categoryId == null ? 0 : Math.max(0, Number(it.spriteIndex) || 0)
      }))
    }))
  }));

  const cabinetLocks = Array.isArray(level.cabinetLocks)
    ? level.cabinetLocks.map((lock) => {
        const categoryId = lock.categoryId ?? null;
        return {
          cabinet: Math.max(0, Number(lock.cabinet) || 0),
          count: categoryId ? 0 : Math.max(0, Number(lock.count) || 0),
          categoryId
        };
      })
    : [];

  return {
    id: level.id || uid('lvl'),
    levelName: level.levelName || 'Level_01',
    moveLimit: Math.max(1, Number(level.moveLimit) || 20),
    columns: Math.max(1, Number(level.columns) || 2),
    visibleBoxCount: Math.max(1, Number(level.visibleBoxCount) || DEFAULT_VISIBLE_BOX_COUNT),
    visibleRowsWhenFalling: Math.max(0, Number(level.visibleRowsWhenFalling) || 0),
    cabinets,
    boxQueue: (level.boxQueue || []).map((b) => ({
      categoryId: b.categoryId,
      capacity: Math.max(1, Number(b.capacity) || 3)
    })),
    cabinetLocks
  };
}

function toCategoryStruct(cat) {
  if (!cat) {
    return { displayName: 'Unknown', itemSprites: [] };
  }
  return {
    displayName: cat.displayName,
    itemSprites: [...cat.itemSprites]
  };
}

/**
 * Serialize a level into clean Unity-compatible JSON.
 * format: 'embedded' | 'normalized'
 * - 'embedded': stores CategoryData as a nested struct inside every item, boxQueue, and cabinetLocks entry (1:1 SO mirror).
 * - 'normalized': stores CategoryData structs in a root `categories[]` array and references them by `displayName`.
 */
export function exportLevelToJson(level, categories, format = 'embedded') {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const locks = Array.isArray(level.cabinetLocks) ? level.cabinetLocks : [];
  const visibleRowsWhenFalling = Math.max(0, Number(level.visibleRowsWhenFalling) || 0);

  if (format === 'normalized') {
    const usedIds = new Set();
    level.cabinets.forEach((cab) =>
      cab.slots.forEach((slot) =>
        slot.items.forEach((it) => {
          if (it.categoryId != null) usedIds.add(it.categoryId);
        })
      )
    );
    level.boxQueue.forEach((b) => {
      if (b.categoryId != null) usedIds.add(b.categoryId);
    });
    locks.forEach((lock) => {
      if (lock.categoryId != null) usedIds.add(lock.categoryId);
    });

    const usedCategories = categories
      .filter((c) => usedIds.has(c.id))
      .map(toCategoryStruct);

    return {
      levelName: level.levelName,
      moveLimit: level.moveLimit,
      columns: level.columns,
      visibleBoxCount: level.visibleBoxCount,
      visibleRowsWhenFalling,
      categories: usedCategories,
      cabinets: level.cabinets.map((cab) => ({
        kind: parseCabinetKind(cab.kind),
        slots: cab.slots.map((slot) => ({
          items: slot.items.map((it) => ({
            category: it.categoryId == null ? null : (catMap.get(it.categoryId)?.displayName || 'Unknown'),
            spriteIndex: it.categoryId == null ? 0 : it.spriteIndex
          }))
        }))
      })),
      boxQueue: level.boxQueue.map((box) => ({
        category: catMap.get(box.categoryId)?.displayName || 'Unknown',
        capacity: box.capacity
      })),
      cabinetLocks: locks.map((lock) => ({
        cabinet: lock.cabinet,
        count: lock.categoryId ? 0 : lock.count,
        category: lock.categoryId ? (catMap.get(lock.categoryId)?.displayName || 'Unknown') : null
      }))
    };
  }

  // Default: 'embedded' struct (exact mirror of LevelData + CategoryData SOs)
  return {
    levelName: level.levelName,
    moveLimit: level.moveLimit,
    columns: level.columns,
    visibleBoxCount: level.visibleBoxCount,
    visibleRowsWhenFalling,
    cabinets: level.cabinets.map((cab) => ({
      kind: parseCabinetKind(cab.kind),
      slots: cab.slots.map((slot) => ({
        items: slot.items.map((it) => ({
          category: it.categoryId == null ? null : toCategoryStruct(catMap.get(it.categoryId)),
          spriteIndex: it.categoryId == null ? 0 : it.spriteIndex
        }))
      }))
    })),
    boxQueue: level.boxQueue.map((box) => ({
      category: toCategoryStruct(catMap.get(box.categoryId)),
      capacity: box.capacity
    })),
    cabinetLocks: locks.map((lock) => ({
      cabinet: lock.cabinet,
      count: lock.categoryId ? 0 : lock.count,
      category: lock.categoryId ? toCategoryStruct(catMap.get(lock.categoryId)) : null
    }))
  };
}

/**
 * Import JSON (either 'embedded' or 'normalized' format) into internal state.
 * Returns { level, categories }
 */
export function importLevelFromJson(rawJson, existingCategories) {
  const data = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
  if (!data || !Array.isArray(data.cabinets) || !Array.isArray(data.boxQueue)) {
    throw new Error('Invalid level JSON: missing cabinets[] or boxQueue[].');
  }

  const categories = [...existingCategories];
  const byName = new Map(categories.map((c) => [c.displayName.toLowerCase(), c]));

  const ensureCategory = (catField, allowNull = false) => {
    if (allowNull && (catField === null || catField === undefined || catField === '')) {
      return null;
    }
    if (catField && typeof catField === 'object') {
      const name = (catField.displayName || 'Category').trim();
      let found = byName.get(name.toLowerCase());
      if (!found) {
        found = {
          id: uid('cat'),
          guid: '',
          displayName: name,
          color: DEFAULT_COLORS[categories.length % DEFAULT_COLORS.length],
          itemSprites: Array.isArray(catField.itemSprites) && catField.itemSprites.length
            ? catField.itemSprites.map(String)
            : [`${name.toLowerCase()}_0`],
          spritePreviews: {}
        };
        categories.push(found);
        byName.set(name.toLowerCase(), found);
      } else if (Array.isArray(catField.itemSprites) && catField.itemSprites.length > found.itemSprites.length) {
        found.itemSprites = catField.itemSprites.map(String);
      }
      return found.id;
    }

    const name = String(catField || 'Category').trim();
    let found = byName.get(name.toLowerCase());
    if (!found) {
      found = {
        id: uid('cat'),
        guid: '',
        displayName: name,
        color: DEFAULT_COLORS[categories.length % DEFAULT_COLORS.length],
        itemSprites: Array.from({ length: 6 }, (_, i) => `${name.toLowerCase()}_${i}`),
        spritePreviews: {}
      };
      categories.push(found);
      byName.set(name.toLowerCase(), found);
    }
    return found.id;
  };

  // Pre-register normalized categories[] if present
  if (Array.isArray(data.categories)) {
    data.categories.forEach((c) => ensureCategory(c));
  }

  const level = {
    id: uid('lvl'),
    levelName: data.levelName || data.m_Name || 'Imported_Level',
    moveLimit: Number(data.moveLimit) || 20,
    columns: Math.max(1, Number(data.columns) || 2),
    visibleBoxCount: Math.max(1, Number(data.visibleBoxCount) || DEFAULT_VISIBLE_BOX_COUNT),
    visibleRowsWhenFalling: Math.max(0, Number(data.visibleRowsWhenFalling) || 0),
    cabinets: data.cabinets.map((cab) => ({
      kind: parseCabinetKind(cab.kind),
      slots: (cab.slots || []).map((slot) => ({
        items: (slot.items || []).map((it) => {
          const categoryId = ensureCategory(it.category, true);
          return {
            categoryId,
            spriteIndex: categoryId == null ? 0 : Math.max(0, Number(it.spriteIndex) || 0)
          };
        })
      }))
    })),
    boxQueue: data.boxQueue.map((b) => ({
      categoryId: ensureCategory(b.category),
      capacity: Math.max(1, Number(b.capacity) || 3)
    })),
    cabinetLocks: Array.isArray(data.cabinetLocks)
      ? data.cabinetLocks.map((lock) => {
          const categoryId = ensureCategory(lock.category, true);
          return {
            cabinet: Math.max(0, Number(lock.cabinet) || 0),
            count: categoryId ? 0 : Math.max(0, Number(lock.count) || 0),
            categoryId
          };
        })
      : []
  };

  hydrateCategoryPreviews(categories);
  return { level, categories };
}

/**
 * Parse a Unity YAML .asset file for either CategoryData or LevelData.
 */
export function parseUnityAsset(text, existingCategories) {
  const isCategory = text.includes('CategoryData') || text.includes('itemSprites:');
  const isLevel = text.includes('LevelData') || text.includes('cabinets:');

  if (isCategory && !isLevel) {
    const nameMatch = text.match(/displayName:\s*(.+)/) || text.match(/m_Name:\s*(.+)/);
    const displayName = (nameMatch ? nameMatch[1] : 'Category').trim();
    const lines = text.split(/\r?\n/);
    const sprites = [];
    let inSprites = false;
    for (const line of lines) {
      if (/^\s*itemSprites:/.test(line)) {
        inSprites = true;
        continue;
      }
      if (inSprites) {
        if (/^\s*-\s*\{/.test(line)) {
          const g = line.match(/guid:\s*([a-f0-9]+)/i);
          sprites.push(g ? g[1] : `${displayName.toLowerCase()}_${sprites.length}`);
        } else if (/^\s*[a-zA-Z_]/.test(line)) {
          inSprites = false;
        }
      }
    }

    const categories = [...existingCategories];
    const existing = categories.find(
      (c) => c.displayName.toLowerCase() === displayName.toLowerCase()
    );
    if (existing) {
      if (sprites.length) existing.itemSprites = sprites;
      return { type: 'category', category: existing, categories };
    }
    const newCat = {
      id: uid('cat'),
      guid: '',
      displayName,
      color: DEFAULT_COLORS[categories.length % DEFAULT_COLORS.length],
      itemSprites: sprites.length ? sprites : [`${displayName.toLowerCase()}_0`],
      spritePreviews: {}
    };
    categories.push(newCat);
    hydrateCategoryPreviews(categories);
    return { type: 'category', category: newCat, categories };
  }

  if (isLevel) {
    const categories = [...existingCategories];
    const byGuid = new Map(categories.filter((c) => c.guid).map((c) => [c.guid, c]));

    const ensureByGuid = (guid) => {
      if (!guid) return null;
      let found = byGuid.get(guid);
      if (!found) {
        const idx = categories.length + 1;
        found = {
          id: uid('cat'),
          guid,
          displayName: `Category_${idx}`,
          color: DEFAULT_COLORS[categories.length % DEFAULT_COLORS.length],
          itemSprites: Array.from({ length: 6 }, (_, i) => `cat${idx}_${i}`),
          spritePreviews: {}
        };
        categories.push(found);
        byGuid.set(guid, found);
      }
      return found.id;
    };

    const mName = (text.match(/m_Name:\s*(.+)/)?.[1] || 'Unity_Level').trim();
    const moveLimit = Number(text.match(/moveLimit:\s*(\d+)/)?.[1] || 20);
    const columns = Number(text.match(/columns:\s*(\d+)/)?.[1] || 2);
    const visibleBoxCount = Number(text.match(/visibleBoxCount:\s*(\d+)/)?.[1] || 2);
    const visibleRowsWhenFalling = Number(text.match(/visibleRowsWhenFalling:\s*(\d+)/)?.[1] || 0);

    const lines = text.split(/\r?\n/);
    const cabinets = [];
    const boxQueue = [];
    const cabinetLocks = [];

    let section = null;
    let curCabinet = null;
    let curSlot = null;
    let curItem = null;
    let curBox = null;
    let curLock = null;

    for (const rawLine of lines) {
      const line = rawLine.replace(/\r$/, '');
      if (/^\s{2}cabinets:/.test(line)) {
        section = 'cabinets';
        continue;
      }
      if (/^\s{2}boxQueue:/.test(line)) {
        section = 'boxQueue';
        continue;
      }
      if (/^\s{2}cabinetLocks:/.test(line)) {
        section = 'cabinetLocks';
        continue;
      }

      if (section === 'cabinets') {
        if (/^\s{2}-\s+kind:\s*(\d+)/.test(line)) {
          const kind = Number(line.match(/kind:\s*(\d+)/)[1]);
          curCabinet = { kind: parseCabinetKind(kind), slots: [] };
          cabinets.push(curCabinet);
          curSlot = null;
          curItem = null;
        } else if (/^\s{2}-\s+slots:/.test(line)) {
          curCabinet = { kind: CABINET_KIND.SHELF, slots: [] };
          cabinets.push(curCabinet);
          curSlot = null;
          curItem = null;
        } else if (/^\s{4}-\s+items:/.test(line)) {
          curSlot = { items: [] };
          if (curCabinet) curCabinet.slots.push(curSlot);
          curItem = null;
        } else if (/^\s{6}-\s+category:/.test(line)) {
          const g = line.match(/guid:\s*([a-f0-9]+)/i)?.[1] || null;
          curItem = { categoryId: ensureByGuid(g), spriteIndex: 0 };
          if (curSlot) curSlot.items.push(curItem);
        } else if (/^\s{8}spriteIndex:\s*(\d+)/.test(line)) {
          const idx = Number(line.match(/spriteIndex:\s*(\d+)/)[1]);
          if (curItem) curItem.spriteIndex = curItem.categoryId == null ? 0 : idx;
        }
      } else if (section === 'boxQueue') {
        if (/^\s{2}-\s+category:/.test(line)) {
          const g = line.match(/guid:\s*([a-f0-9]+)/i)?.[1] || null;
          curBox = { categoryId: ensureByGuid(g) || categories[0]?.id || null, capacity: 3 };
          boxQueue.push(curBox);
        } else if (/^\s{4}capacity:\s*(\d+)/.test(line)) {
          const cap = Number(line.match(/capacity:\s*(\d+)/)[1]);
          if (curBox) curBox.capacity = cap;
        }
      } else if (section === 'cabinetLocks') {
        if (/^\s{2}-\s+cabinet:\s*(\d+)/.test(line)) {
          const cabIdx = Number(line.match(/cabinet:\s*(\d+)/)[1]);
          curLock = { cabinet: cabIdx, count: 0, categoryId: null };
          cabinetLocks.push(curLock);
        } else if (/^\s{4}count:\s*(\d+)/.test(line)) {
          if (curLock) curLock.count = Number(line.match(/count:\s*(\d+)/)[1]);
        } else if (/^\s{4}category:/.test(line)) {
          const g = line.match(/guid:\s*([a-f0-9]+)/i)?.[1] || null;
          if (curLock) curLock.categoryId = ensureByGuid(g);
        }
      }
    }

    const level = {
      id: uid('lvl'),
      levelName: mName,
      moveLimit,
      columns,
      visibleBoxCount,
      visibleRowsWhenFalling,
      cabinets,
      boxQueue,
      cabinetLocks
    };

    hydrateCategoryPreviews(categories);
    return { type: 'level', level, categories };
  }

  throw new Error('Unrecognized Unity .asset file (expected LevelData or CategoryData).');
}

export function generateCSharpStructs(format = 'embedded') {
  if (format === 'normalized') {
    return `using System;
using System.Collections.Generic;

namespace CategorySort.Gameplay.Data
{
    public enum CabinetKindJson
    {
        Shelf = 0,
        Dispenser = 1
    }

    [Serializable]
    public struct CategoryDataJson
    {
        public string displayName;
        public List<string> itemSprites;
    }

    [Serializable]
    public struct SlotItemJson
    {
        public string category; // matches CategoryDataJson.displayName, or null for empty back-layer spacer
        public int spriteIndex;
    }

    [Serializable]
    public struct CabinetSlotJson
    {
        public List<SlotItemJson> items;
    }

    [Serializable]
    public struct CabinetJson
    {
        public CabinetKindJson kind;
        public List<CabinetSlotJson> slots;
    }

    [Serializable]
    public struct BoxQueueEntryJson
    {
        public string category; // matches CategoryDataJson.displayName
        public int capacity;
    }

    [Serializable]
    public struct CabinetLockJson
    {
        public int cabinet;
        public int count;       // > 0 when opening by completed box count (category == null)
        public string category; // matches CategoryDataJson.displayName when opening by category, or null
    }

    [Serializable]
    public struct LevelDataJson
    {
        public string levelName;
        public int moveLimit;
        public int columns;
        public int visibleBoxCount;
        public int visibleRowsWhenFalling;
        public List<CategoryDataJson> categories;
        public List<CabinetJson> cabinets;
        public List<BoxQueueEntryJson> boxQueue;
        public List<CabinetLockJson> cabinetLocks;
    }
}`;
  }

  return `using System;
using System.Collections.Generic;

namespace CategorySort.Gameplay.Data
{
    public enum CabinetKindJson
    {
        Shelf = 0,
        Dispenser = 1
    }

    [Serializable]
    public struct CategoryDataJson
    {
        public string displayName;
        public List<string> itemSprites;
    }

    [Serializable]
    public struct SlotItemJson
    {
        public CategoryDataJson category; // null for empty back-layer spacer
        public int spriteIndex;
    }

    [Serializable]
    public struct CabinetSlotJson
    {
        public List<SlotItemJson> items;
    }

    [Serializable]
    public struct CabinetJson
    {
        public CabinetKindJson kind;
        public List<CabinetSlotJson> slots;
    }

    [Serializable]
    public struct BoxQueueEntryJson
    {
        public CategoryDataJson category;
        public int capacity;
    }

    [Serializable]
    public struct CabinetLockJson
    {
        public int cabinet;
        public int count;                 // > 0 when opening by completed box count (category == null)
        public CategoryDataJson category; // non-null when opening by category
    }

    [Serializable]
    public struct LevelDataJson
    {
        public string levelName;
        public int moveLimit;
        public int columns;
        public int visibleBoxCount;
        public int visibleRowsWhenFalling;
        public List<CabinetJson> cabinets;
        public List<BoxQueueEntryJson> boxQueue;
        public List<CabinetLockJson> cabinetLocks;
    }
}`;
}
