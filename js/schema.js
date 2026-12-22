// Data models, default sample (from Level_01.asset & Baby.asset),
// JSON serialization (Embedded Struct & Normalized), C# struct generator,
// and Unity .asset YAML parser.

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
    id: 'cat_cats',
    guid: '002aa5ab3459109468062639249c5a61',
    displayName: 'Cats',
    color: '#f97316',
    folder: '1_cats',
    files: ['cat_1.png', 'cat_2.png', 'cat_3.png', 'cat_4.png', 'cat_5.png', 'cat_6.png']
  },
  {
    id: 'cat_dogs',
    guid: 'f78118aa2fc51dc4e8b4a11c188ff20c',
    displayName: 'Dogs',
    color: '#a855f7',
    folder: '2_dogs',
    files: ['dog_1.png', 'dog_2.png', 'dog_3.png', 'dog_4.png', 'dog_5.png', 'dog_6.png']
  },
  {
    id: 'cat_flower',
    guid: 'c94d494d7411c0e408b65b64334cc7e6',
    displayName: 'Flower',
    color: '#ec4899',
    folder: '3_flower',
    files: ['flower1.png', 'flower2.png', 'flower3.png', 'flower4.png', 'flower5.png', 'flower6.png']
  },
  {
    id: 'cat_windows',
    guid: 'a0b45cf85a7e1c2459c4afc4e47dcc60',
    displayName: 'Windows',
    color: '#38bdf8',
    folder: '4_windows',
    files: ['window_ 1.png', 'window_2.png', 'window_3.png', 'window_4.png']
  },
  {
    id: 'cat_baby',
    guid: '1453acf59ef53b9409c6d06707e17fa9',
    displayName: 'Baby',
    color: '#fb7185',
    folder: '5_baby',
    files: ['baby1.png', 'baby2.png', 'baby3.png', 'baby4.png', 'baby5.png', 'baby6.png']
  },
  {
    id: 'cat_royalty',
    guid: 'df5c27df69c3d8d429d1fa5745d65e7e',
    displayName: 'Royalty',
    color: '#eab308',
    folder: '6_royalty',
    files: ['royalty_1.png', 'royalty_2.png', 'royalty_3.png', 'royalty_4.png', 'royalty_5.png']
  },
  {
    id: 'cat_baby_item',
    guid: '70e3baa8c1246ae498d9340fe8f96c90',
    displayName: 'Baby Item',
    color: '#f472b6',
    folder: '7_baby_item',
    files: ['beby_items1.png', 'beby_item2.png', 'beby_item3.png', 'beby_item4.png', 'beby_item5.png', 'beby_item6.png']
  },
  {
    id: 'cat_vehicles',
    guid: 'f4790797b36392f41875997a33c7359e',
    displayName: 'Vehicles',
    color: '#ef4444',
    folder: '8_vehicles',
    files: [
      'vehicle_1.png', 'vehicle_2.png', 'vehicle_3.png', 'vehicle_4.png',
      'vehicle_5.png', 'vehicle_6.png', 'vehicle_7.png', 'vehicle_8.png'
    ]
  },
  {
    id: 'cat_book',
    guid: '351baaf4c5128f54db45c31650720472',
    displayName: 'Book',
    color: '#8b5cf6',
    folder: '9_book',
    files: ['book1.png', 'book2.png', 'book3.png', 'book4.png', 'book5.png', 'book6.png']
  },
  {
    id: 'cat_vegetables',
    guid: '7f093bebbf4f2f44bab4dcf67cee7365',
    displayName: 'Vegetables',
    color: '#22c55e',
    folder: '10_vegetables',
    files: ['vegetable_1.png', 'vegetable_2.png', 'vegetable_3.png', 'vegetable_4.png']
  },
  {
    id: 'cat_yellow_fruit',
    guid: '26e89a272ce204d4aaef533ed8813e00',
    displayName: 'Yellow Fruit',
    color: '#facc15',
    folder: '11_yellow_fruit',
    files: [
      'yellow_fruits1.png', 'yellow_fruits2.png', 'yellow_fruits3.png',
      'yellow_fruits4.png', 'yellow_fruits5.png', 'yellow_fruits6.png'
    ]
  },
  {
    id: 'cat_cupcakes',
    guid: 'b4f8c0799ee7ca047a857c40ccf932c9',
    displayName: 'Cupcakes',
    color: '#fb923c',
    folder: '12_cupcakes',
    files: [
      'cupcake_1.png', 'cupcake_2.png', 'cupcake_3.png', 'cupcake_4.png',
      'cupcake_5.png', 'cupcake_6.png', 'cupcake_7.png'
    ]
  },
  {
    id: 'cat_fish',
    guid: '169bfd398caf4f94cb236f6f8a9fe43f',
    displayName: 'Fish',
    color: '#06b6d4',
    folder: '13_fish',
    files: ['fish1.png', 'fish2.png', 'fish3.png', 'fish4.png', 'fish5.png', 'fish6.png']
  },
  {
    id: 'cat_clocks',
    guid: '2d5a6ada33b986242b275077afbddfc5',
    displayName: 'Clocks',
    color: '#6366f1',
    folder: '14_clocks',
    files: ['clock_1.png', 'clock_2.png', 'clock_3.png', 'clock_4.png', 'clock_5.png', 'clock_6.png']
  },
  {
    id: 'cat_blue_aliens',
    guid: 'acee7f05efa8e4f40a58ae4dba67ef44',
    displayName: 'Blue Aliens',
    color: '#3b82f6',
    folder: '15_blue_aliens',
    files: ['alien1.png', 'alien2.png', 'alien3.png', 'alien4.png', 'alien5.png']
  },
  {
    id: 'cat_yellow_hair',
    guid: '03b7f3a5541ca844082e5f827d00f58b',
    displayName: 'Yellow Hair',
    color: '#eab308',
    folder: '16_yellow_hair',
    files: ['yellowhair_1.png', 'yellowhair_2.png', 'yellowhair_3.png', 'yellowhair_4.png', 'yellowhair_5.png']
  },
  {
    id: 'cat_dog_bone',
    guid: 'c49a1e343b4108b41a1323e1c08f00a0',
    displayName: 'Dog Bone',
    color: '#d97706',
    folder: '17_dog_bone',
    files: ['bone1.png', 'bone2.png', 'bone3.png', 'bone4.png', 'bone5.png', 'bone6.png']
  },
  {
    id: 'cat_hot_drink',
    guid: '38c4d09bac0e5f94db3b5ac78b312652',
    displayName: 'Hot Drink',
    color: '#c2410c',
    folder: '18_hot_drink',
    files: ['hot_drink_1.png', 'hot_drink_2.png', 'hot_drink_3.png', 'hot_drink_4.png']
  },
  {
    id: 'cat_greek_gods',
    guid: '3c414ab6d01a4c042b602480c1dfa150',
    displayName: 'Greek Gods',
    color: '#14b8a6',
    folder: '19_greek_gods',
    files: ['god1.png', 'god2.png', 'god3.png', 'god4.png']
  },
  {
    id: 'cat_laboratory',
    guid: 'e14c5c026a8878b41a8440134cc20f11',
    displayName: 'Laboratory',
    color: '#10b981',
    folder: '20_laboratory',
    files: [
      'laboratory_1.png', 'laboratory_2.png', 'laboratory_3.png',
      'laboratory_4.png', 'laboratory_5.png', 'laboratory_6.png'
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

// Mirrors the Unity Level_01.asset exactly (Baby Item, Book, Cats)
export function createSampleLevel01() {
  return {
    id: 'lvl_01',
    levelName: 'Level_01',
    moveLimit: 20,
    columns: 2,
    visibleBoxCount: 3,
    cabinets: [
      {
        slots: [
          { items: [{ categoryId: 'cat_baby_item', spriteIndex: 1 }] },
          { items: [{ categoryId: 'cat_book', spriteIndex: 5 }] },
          { items: [{ categoryId: 'cat_cats', spriteIndex: 0 }] }
        ]
      },
      {
        slots: [
          { items: [{ categoryId: 'cat_book', spriteIndex: 2 }] },
          { items: [{ categoryId: 'cat_baby_item', spriteIndex: 5 }] },
          { items: [{ categoryId: 'cat_book', spriteIndex: 0 }] }
        ]
      },
      {
        slots: [
          { items: [{ categoryId: 'cat_cats', spriteIndex: 3 }] },
          { items: [{ categoryId: 'cat_cats', spriteIndex: 1 }] },
          { items: [{ categoryId: 'cat_baby_item', spriteIndex: 0 }] }
        ]
      },
      {
        slots: [
          { items: [{ categoryId: 'cat_cats', spriteIndex: 5 }] },
          { items: [{ categoryId: 'cat_book', spriteIndex: 1 }] },
          { items: [{ categoryId: 'cat_baby_item', spriteIndex: 4 }] }
        ]
      }
    ],
    boxQueue: [
      { categoryId: 'cat_cats', capacity: 4 },
      { categoryId: 'cat_book', capacity: 4 },
      { categoryId: 'cat_baby_item', capacity: 4 }
    ]
  };
}

export function createBlankLevel(name = 'Level_02', categories = []) {
  const firstCat = categories[0]?.id || null;
  return {
    id: uid('lvl'),
    levelName: name,
    moveLimit: 20,
    columns: 2,
    visibleBoxCount: 3,
    cabinets: [
      { slots: [{ items: [] }, { items: [] }, { items: [] }] },
      { slots: [{ items: [] }, { items: [] }, { items: [] }] }
    ],
    boxQueue: firstCat ? [{ categoryId: firstCat, capacity: 3 }] : []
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
 * - 'embedded': stores CategoryData as a nested struct inside every item & boxQueue entry (1:1 SO mirror).
 * - 'normalized': stores CategoryData structs in a root `categories[]` array and references them by `displayName`.
 */
export function exportLevelToJson(level, categories, format = 'embedded') {
  const catMap = new Map(categories.map((c) => [c.id, c]));

  if (format === 'normalized') {
    const usedIds = new Set();
    level.cabinets.forEach((cab) =>
      cab.slots.forEach((slot) =>
        slot.items.forEach((it) => usedIds.add(it.categoryId))
      )
    );
    level.boxQueue.forEach((b) => usedIds.add(b.categoryId));

    const usedCategories = categories
      .filter((c) => usedIds.has(c.id))
      .map(toCategoryStruct);

    return {
      levelName: level.levelName,
      moveLimit: level.moveLimit,
      columns: level.columns,
      visibleBoxCount: level.visibleBoxCount,
      categories: usedCategories,
      cabinets: level.cabinets.map((cab) => ({
        slots: cab.slots.map((slot) => ({
          items: slot.items.map((it) => ({
            category: catMap.get(it.categoryId)?.displayName || 'Unknown',
            spriteIndex: it.spriteIndex
          }))
        }))
      })),
      boxQueue: level.boxQueue.map((box) => ({
        category: catMap.get(box.categoryId)?.displayName || 'Unknown',
        capacity: box.capacity
      }))
    };
  }

  // Default: 'embedded' struct (exact mirror of LevelData + CategoryData SOs)
  return {
    levelName: level.levelName,
    moveLimit: level.moveLimit,
    columns: level.columns,
    visibleBoxCount: level.visibleBoxCount,
    cabinets: level.cabinets.map((cab) => ({
      slots: cab.slots.map((slot) => ({
        items: slot.items.map((it) => ({
          category: toCategoryStruct(catMap.get(it.categoryId)),
          spriteIndex: it.spriteIndex
        }))
      }))
    })),
    boxQueue: level.boxQueue.map((box) => ({
      category: toCategoryStruct(catMap.get(box.categoryId)),
      capacity: box.capacity
    }))
  };
}

/**
 * Import JSON (either 'embedded' or 'normalized' format) into internal state.
 * Returns { level, newCategories }
 */
export function importLevelFromJson(rawJson, existingCategories) {
  const data = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
  if (!data || !Array.isArray(data.cabinets) || !Array.isArray(data.boxQueue)) {
    throw new Error('Invalid level JSON: missing cabinets[] or boxQueue[].');
  }

  const categories = [...existingCategories];
  const byName = new Map(categories.map((c) => [c.displayName.toLowerCase(), c]));

  const ensureCategory = (catField) => {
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
    visibleBoxCount: Math.max(1, Number(data.visibleBoxCount) || 3),
    cabinets: data.cabinets.map((cab) => ({
      slots: (cab.slots || []).map((slot) => ({
        items: (slot.items || []).map((it) => ({
          categoryId: ensureCategory(it.category),
          spriteIndex: Math.max(0, Number(it.spriteIndex) || 0)
        }))
      }))
    })),
    boxQueue: data.boxQueue.map((b) => ({
      categoryId: ensureCategory(b.category),
      capacity: Math.max(1, Number(b.capacity) || 3)
    }))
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
    const spriteMatches = [...text.matchAll(/guid:\s*([a-f0-9]+)/gi)];
    // Skip first guid if it is m_Script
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
    const visibleBoxCount = Number(text.match(/visibleBoxCount:\s*(\d+)/)?.[1] || 3);

    const lines = text.split(/\r?\n/);
    const cabinets = [];
    const boxQueue = [];

    let section = null;
    let curCabinet = null;
    let curSlot = null;
    let curItem = null;
    let curBox = null;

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

      if (section === 'cabinets') {
        if (/^\s{2}-\s+slots:/.test(line)) {
          curCabinet = { slots: [] };
          cabinets.push(curCabinet);
          curSlot = null;
          curItem = null;
        } else if (/^\s{4}-\s+items:/.test(line)) {
          curSlot = { items: [] };
          if (curCabinet) curCabinet.slots.push(curSlot);
          curItem = null;
        } else if (/^\s{6}-\s+category:/.test(line)) {
          const g = line.match(/guid:\s*([a-f0-9]+)/i)?.[1] || 'unknown';
          curItem = { categoryId: ensureByGuid(g), spriteIndex: 0 };
          if (curSlot) curSlot.items.push(curItem);
        } else if (/^\s{8}spriteIndex:\s*(\d+)/.test(line)) {
          const idx = Number(line.match(/spriteIndex:\s*(\d+)/)[1]);
          if (curItem) curItem.spriteIndex = idx;
        }
      } else if (section === 'boxQueue') {
        if (/^\s{2}-\s+category:/.test(line)) {
          const g = line.match(/guid:\s*([a-f0-9]+)/i)?.[1] || 'unknown';
          curBox = { categoryId: ensureByGuid(g), capacity: 3 };
          boxQueue.push(curBox);
        } else if (/^\s{4}capacity:\s*(\d+)/.test(line)) {
          const cap = Number(line.match(/capacity:\s*(\d+)/)[1]);
          if (curBox) curBox.capacity = cap;
        }
      }
    }

    const level = {
      id: uid('lvl'),
      levelName: mName,
      moveLimit,
      columns,
      visibleBoxCount,
      cabinets,
      boxQueue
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
    [Serializable]
    public struct CategoryDataJson
    {
        public string displayName;
        public List<string> itemSprites;
    }

    [Serializable]
    public struct SlotItemJson
    {
        public string category; // matches CategoryDataJson.displayName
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
        public List<CabinetSlotJson> slots;
    }

    [Serializable]
    public struct BoxQueueEntryJson
    {
        public string category; // matches CategoryDataJson.displayName
        public int capacity;
    }

    [Serializable]
    public struct LevelDataJson
    {
        public string levelName;
        public int moveLimit;
        public int columns;
        public int visibleBoxCount;
        public List<CategoryDataJson> categories;
        public List<CabinetJson> cabinets;
        public List<BoxQueueEntryJson> boxQueue;
    }
}`;
  }

  return `using System;
using System.Collections.Generic;

namespace CategorySort.Gameplay.Data
{
    [Serializable]
    public struct CategoryDataJson
    {
        public string displayName;
        public List<string> itemSprites;
    }

    [Serializable]
    public struct SlotItemJson
    {
        public CategoryDataJson category;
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
        public List<CabinetSlotJson> slots;
    }

    [Serializable]
    public struct BoxQueueEntryJson
    {
        public CategoryDataJson category;
        public int capacity;
    }

    [Serializable]
    public struct LevelDataJson
    {
        public string levelName;
        public int moveLimit;
        public int columns;
        public int visibleBoxCount;
        public List<CabinetJson> cabinets;
        public List<BoxQueueEntryJson> boxQueue;
    }
}`;
}
