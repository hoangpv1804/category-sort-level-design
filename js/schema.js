// Data models, built-in categories & levels (synced from Unity Assets/_Project/Data),
// JSON serialization (Embedded Struct & Normalized), C# struct generator,
// and Unity .asset YAML parser.

import * as builtinLevelsMod from './builtinLevels.js';
import { parseDifficulty, difficultyUnityName } from './difficulty.js';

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

function buildCategory({ id, guid = '', displayName, parentId = null, color, folder = null, files = [] }) {
  const safeFiles = Array.isArray(files) ? files : [];
  const itemSprites = safeFiles.map((file) => file.replace(/\.png$/i, ''));
  const spritePreviews = {};
  if (folder) {
    safeFiles.forEach((file, idx) => {
      spritePreviews[idx] = `./assets/items/${folder}/${encodeURIComponent(file)}`;
    });
  }
  return {
    id,
    guid,
    displayName,
    parentId,
    color,
    itemSprites,
    spritePreviews
  };
}

const BUILTIN_CATEGORY_DEFS = [
  {
    "id": "cat_parent_meals",
    "guid": "",
    "displayName": "Meals",
    "parentId": null,
    "color": "#f97316",
    "folder": null,
    "files": []
  },
  {
    "id": "cat_parent_fruits_veggies",
    "guid": "",
    "displayName": "Veggies",
    "parentId": null,
    "color": "#22c55e",
    "folder": null,
    "files": []
  },
  {
    "id": "cat_parent_sweets",
    "guid": "",
    "displayName": "Sweets",
    "parentId": null,
    "color": "#ec4899",
    "folder": null,
    "files": []
  },
  {
    "id": "cat_parent_snack_foods",
    "guid": "",
    "displayName": "Snack Foods",
    "parentId": null,
    "color": "#f59e0b",
    "folder": null,
    "files": []
  },
  {
    "id": "cat_parent_beverages",
    "guid": "",
    "displayName": "Beverages",
    "parentId": null,
    "color": "#0ea5e9",
    "folder": null,
    "files": []
  },
  {
    "id": "cat_parent_toppings",
    "guid": "",
    "displayName": "Toppings",
    "parentId": null,
    "color": "#ef4444",
    "folder": null,
    "files": []
  },
  {
    "id": "cat_parent_pets",
    "guid": "",
    "displayName": "Pets",
    "parentId": null,
    "color": "#fb7185",
    "folder": null,
    "files": []
  },
  {
    "id": "cat_parent_sea_life",
    "guid": "",
    "displayName": "Sea Life",
    "parentId": null,
    "color": "#06b6d4",
    "folder": null,
    "files": []
  },
  {
    "id": "cat_parent_garden",
    "guid": "",
    "displayName": "Garden",
    "parentId": null,
    "color": "#10b981",
    "folder": null,
    "files": []
  },
  {
    "id": "cat_parent_kitchen",
    "guid": "",
    "displayName": "Kitchen",
    "parentId": null,
    "color": "#ea580c",
    "folder": null,
    "files": []
  },
  {
    "id": "cat_parent_tools",
    "guid": "",
    "displayName": "Tools",
    "parentId": null,
    "color": "#64748b",
    "folder": null,
    "files": []
  },
  {
    "id": "cat_parent_bags",
    "guid": "",
    "displayName": "Bags",
    "parentId": null,
    "color": "#8b5cf6",
    "folder": null,
    "files": []
  },
  {
    "id": "cat_parent_beauty",
    "guid": "",
    "displayName": "Beauty",
    "parentId": null,
    "color": "#f472b6",
    "folder": null,
    "files": []
  },
  {
    "id": "cat_parent_personal_care",
    "guid": "",
    "displayName": "Personal Care",
    "parentId": null,
    "color": "#38bdf8",
    "folder": null,
    "files": []
  },
  {
    "id": "cat_parent_books",
    "guid": "",
    "displayName": "School",
    "parentId": null,
    "color": "#6366f1",
    "folder": null,
    "files": []
  },
  {
    "id": "cat_parent_office",
    "guid": "",
    "displayName": "Office",
    "parentId": null,
    "color": "#3b82f6",
    "folder": null,
    "files": []
  },
  {
    "id": "cat_parent_water",
    "guid": "",
    "displayName": "Water Transport",
    "parentId": null,
    "color": "#0284c7",
    "folder": null,
    "files": []
  },
  {
    "id": "cat_parent_sky",
    "guid": "",
    "displayName": "Air Transport",
    "parentId": null,
    "color": "#818cf8",
    "folder": null,
    "files": []
  },
  {
    "id": "cat_parent_phones",
    "guid": "",
    "displayName": "Phones",
    "parentId": null,
    "color": "#14b8a6",
    "folder": null,
    "files": []
  },
  {
    "id": "cat_parent_audio",
    "guid": "",
    "displayName": "Audio",
    "parentId": null,
    "color": "#a855f7",
    "folder": null,
    "files": []
  },
  {
    "id": "cat_parent_baby_items",
    "guid": "",
    "displayName": "Baby Items",
    "parentId": null,
    "color": "#fda4af",
    "folder": null,
    "files": []
  },
  {
    "id": "cat_parent_playthings",
    "guid": "",
    "displayName": "Playthings",
    "parentId": null,
    "color": "#fb923c",
    "folder": null,
    "files": []
  },
  {
    "id": "cat_parent_tabletop_games",
    "guid": "",
    "displayName": "Tabletop Games",
    "parentId": null,
    "color": "#c084fc",
    "folder": null,
    "files": []
  },
  {
    "id": "cat_parent_festivals",
    "guid": "",
    "displayName": "Festivals",
    "parentId": null,
    "color": "#f43f5e",
    "folder": null,
    "files": []
  },
  {
    "id": "cat_parent_sightseeing",
    "guid": "",
    "displayName": "Sightseeing",
    "parentId": null,
    "color": "#d97706",
    "folder": null,
    "files": []
  },
  {
    "id": "cat_parent_bedroom",
    "guid": "",
    "displayName": "Bedroom",
    "parentId": null,
    "color": "#c084fc",
    "folder": null,
    "files": []
  },
  {
    "id": "cat_parent_cleaning",
    "guid": "",
    "displayName": "Cleaning",
    "parentId": null,
    "color": "#38bdf8",
    "folder": null,
    "files": []
  },
  {
    "id": "cat_parent_hats_shoes",
    "guid": "",
    "displayName": "Accessories",
    "parentId": null,
    "color": "#f97316",
    "folder": null,
    "files": []
  },
  {
    "id": "cat_parent_accessories",
    "guid": "",
    "displayName": "Style",
    "parentId": null,
    "color": "#ec4899",
    "folder": null,
    "files": []
  },
  {
    "id": "cat_parent_art",
    "guid": "",
    "displayName": "Art",
    "parentId": null,
    "color": "#f43f5e",
    "folder": null,
    "files": []
  },
  {
    "id": "cat_parent_science",
    "guid": "",
    "displayName": "Science",
    "parentId": null,
    "color": "#14b8a6",
    "folder": null,
    "files": []
  },
  {
    "id": "cat_parent_land",
    "guid": "",
    "displayName": "Land Transport",
    "parentId": null,
    "color": "#eab308",
    "folder": null,
    "files": []
  },
  {
    "id": "cat_parent_devices",
    "guid": "",
    "displayName": "Devices",
    "parentId": null,
    "color": "#6366f1",
    "folder": null,
    "files": []
  },
  {
    "id": "cat_parent_hobbies",
    "guid": "",
    "displayName": "Hobbies",
    "parentId": null,
    "color": "#22c55e",
    "folder": null,
    "files": []
  },
  {
    "id": "cat_animals",
    "guid": "cf45e910d94fc974f8600e2b5d0c8dc2",
    "displayName": "Wild Animals",
    "parentId": null,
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
    "id": "cat_apron",
    "guid": "c8081f4b6c086bc49acf327b61153801",
    "displayName": "Apron",
    "parentId": "cat_parent_kitchen",
    "color": "#f472b6",
    "folder": "02_apron",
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
    "parentId": "cat_parent_baby_items",
    "color": "#f59e0b",
    "folder": "03_baby_bibs",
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
    "id": "cat_backpacks",
    "guid": "4a3748ddced500747b0221f7e2fd53aa",
    "displayName": "Backpacks",
    "parentId": "cat_parent_bags",
    "color": "#fb923c",
    "folder": "04_backpacks",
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
    "id": "cat_bathroom",
    "guid": "773f62cc884aafe4190ab84d2ff7c7a1",
    "displayName": "Bathroom",
    "parentId": null,
    "color": "#38bdf8",
    "folder": "05_bathroom",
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
    "id": "cat_beach_toys",
    "guid": "913678c698b20234b926d1deb93f749d",
    "displayName": "Sea",
    "parentId": "cat_parent_playthings",
    "color": "#ef4444",
    "folder": "06_beach_toys",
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
    "id": "cat_bells",
    "guid": "02825bd2955ed9e4682743c37844d861",
    "displayName": "Bells",
    "parentId": null,
    "color": "#ec4899",
    "folder": "07_bells",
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
    "id": "cat_brooms",
    "guid": "d80b23e7d2e73eb45bc7b04112ec8fad",
    "displayName": "Brooms",
    "parentId": "cat_parent_cleaning",
    "color": "#3b82f6",
    "folder": "62_brooms",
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
    "id": "cat_bicycles",
    "guid": "fb2e4045605eaa24384232c9b25e4874",
    "displayName": "Bicycles",
    "parentId": "cat_parent_land",
    "color": "#fde047",
    "folder": "63_bicycles",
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
    "id": "cat_birds",
    "guid": "9ffd67a9de0a93c4187e51fdbdd022c0",
    "displayName": "Birds",
    "parentId": null,
    "color": "#22c55e",
    "folder": "08_birds",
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
    "id": "cat_board_games",
    "guid": "32d5d85d0a221144aae46f4e72ffb373",
    "displayName": "Board Games",
    "parentId": "cat_parent_tabletop_games",
    "color": "#10b981",
    "folder": "09_board_games",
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
    "parentId": "cat_parent_meals",
    "color": "#a855f7",
    "folder": "10_breakfast",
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
    "id": "cat_buckets",
    "guid": "ca7e7d35db25fc148913e9bf1cd1307a",
    "displayName": "Buckets",
    "parentId": "cat_parent_cleaning",
    "color": "#10b981",
    "folder": "64_buckets",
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
    "id": "cat_calendar",
    "guid": "1a16ee367aa122745b915241b0c53cc7",
    "displayName": "Calendar",
    "parentId": null,
    "color": "#f97316",
    "folder": "65_calendar",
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
    "id": "cat_candle",
    "guid": "998ccd98e4121e84abdaa5a77a92769c",
    "displayName": "Candles",
    "parentId": null,
    "color": "#e11d48",
    "folder": "11_candle",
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
    "id": "cat_candy",
    "guid": "5b35b64c50474d74a8e9b9c9c535d69f",
    "displayName": "Candy",
    "parentId": "cat_parent_sweets",
    "color": "#facc15",
    "folder": "12_candy",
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
    "id": "cat_cars",
    "guid": "b1fcef69fabe8b848931b20cc24739a6",
    "displayName": "Cars",
    "parentId": "cat_parent_land",
    "color": "#38bdf8",
    "folder": "66_cars",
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
    "id": "cat_cats",
    "guid": "002aa5ab3459109468062639249c5a61",
    "displayName": "Cats",
    "parentId": "cat_parent_pets",
    "color": "#b45309",
    "folder": "13_cats",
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
    "id": "cat_chemical_lab",
    "guid": "037b5c4f03ce2f44b9b3e8831192dc8c",
    "displayName": "Chemical Lab",
    "parentId": "cat_parent_science",
    "color": "#eab308",
    "folder": "67_chemical_lab",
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
    "id": "cat_chess",
    "guid": "9177a395275bb714281f3670a1565cf7",
    "displayName": "Chess",
    "parentId": "cat_parent_tabletop_games",
    "color": "#eab308",
    "folder": "14_chess",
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
    "id": "cat_christmas",
    "guid": "0e55d10fc3058d748badedc1e0a0ba8a",
    "displayName": "Christmas",
    "parentId": "cat_parent_festivals",
    "color": "#d97706",
    "folder": "15_christmas",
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
    "id": "cat_clock",
    "guid": "f74db9c77c390e04d9005b119039cf7f",
    "displayName": "Clocks",
    "parentId": null,
    "color": "#06b6d4",
    "folder": "16_clock",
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
    "id": "cat_coffee_drinks",
    "guid": "a282e8e6d01422443b3a95761a7f0189",
    "displayName": "Coffee Drinks",
    "parentId": "cat_parent_beverages",
    "color": "#8b5cf6",
    "folder": "17_coffee_drinks",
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
    "id": "cat_corals",
    "guid": "fba64bfcb9f77c847b1371c1aedb46b3",
    "displayName": "Corals",
    "parentId": "cat_parent_sea_life",
    "color": "#fb7185",
    "folder": "18_corals",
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
    "id": "cat_cupcakes",
    "guid": "b4f8c0799ee7ca047a857c40ccf932c9",
    "displayName": "Cupcakes",
    "parentId": "cat_parent_sweets",
    "color": "#16a34a",
    "folder": "19_cupcakes",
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
    "id": "cat_dice",
    "guid": "3392baffa7557ed4391b191c8acd289e",
    "displayName": "Dice",
    "parentId": "cat_parent_tabletop_games",
    "color": "#06b6d4",
    "folder": "68_dice",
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
    "id": "cat_dinosaurs",
    "guid": "5f0699ec9f8464f4dab33769f0588de4",
    "displayName": "Dinosaurs",
    "parentId": null,
    "color": "#6366f1",
    "folder": "69_dinosaurs",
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
    "id": "cat_dogs",
    "guid": "f78118aa2fc51dc4e8b4a11c188ff20c",
    "displayName": "Dogs",
    "parentId": "cat_parent_pets",
    "color": "#6366f1",
    "folder": "20_dogs",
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
    "id": "cat_drinks",
    "guid": "dae17135cfb6871489bfcfb195114e3f",
    "displayName": "Drinks",
    "parentId": "cat_parent_beverages",
    "color": "#14b8a6",
    "folder": "21_drinks",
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
    "id": "cat_egypt",
    "guid": "43e7bc9b3268d944aaf7d6f8fd69c4c3",
    "displayName": "Egypt",
    "parentId": "cat_parent_sightseeing",
    "color": "#84cc16",
    "folder": "22_egypt",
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
    "id": "cat_electronics",
    "guid": "ad6c98aa5a686654b855d4e07a7e630d",
    "displayName": "Electronics",
    "parentId": "cat_parent_devices",
    "color": "#c2410c",
    "folder": "70_electronics",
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
    "id": "cat_fast_food",
    "guid": "704601f2bee9bbd42b15620fc1cb72bb",
    "displayName": "Fast Food",
    "parentId": "cat_parent_meals",
    "color": "#0ea5e9",
    "folder": "23_fast_food",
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
    "id": "cat_firework",
    "guid": "5b9339817eb9cef40bcddfe07b5496f3",
    "displayName": "Firework",
    "parentId": "cat_parent_festivals",
    "color": "#d946ef",
    "folder": "24_firework",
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
    "id": "cat_first_aid",
    "guid": "a0d5fc8b6e6419e40a559970a41266c4",
    "displayName": "First Aid",
    "parentId": "cat_parent_personal_care",
    "color": "#f97316",
    "folder": "25_first_aid",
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
    "id": "cat_fish",
    "guid": "169bfd398caf4f94cb236f6f8a9fe43f",
    "displayName": "Fish",
    "parentId": "cat_parent_sea_life",
    "color": "#f472b6",
    "folder": "26_fish",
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
    "id": "cat_flower",
    "guid": "c94d494d7411c0e408b65b64334cc7e6",
    "displayName": "Flower",
    "parentId": "cat_parent_garden",
    "color": "#f59e0b",
    "folder": "27_flower",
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
    "parentId": "cat_parent_fruits_veggies",
    "color": "#fb923c",
    "folder": "28_fruits",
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
    "id": "cat_game_devices",
    "guid": "4f998bf13567d2d4991a55ffc8a6a4ef",
    "displayName": "Game Devices",
    "parentId": "cat_parent_devices",
    "color": "#fb7185",
    "folder": "71_game_devices",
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
    "id": "cat_garden_tools",
    "guid": "886c784aac3a7314f9ed5d7ec3b67eee",
    "displayName": "Garden Tools",
    "parentId": "cat_parent_garden",
    "color": "#38bdf8",
    "folder": "29_garden_tools",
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
    "id": "cat_gifts",
    "guid": "98df0570660d2934ab83cbe5b9b269eb",
    "displayName": "Gifts",
    "parentId": "cat_parent_festivals",
    "color": "#ef4444",
    "folder": "30_gifts",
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
    "id": "cat_glasses",
    "guid": "5c85c2e9458e6044dbedb35055df4bcb",
    "displayName": "Glasses",
    "parentId": "cat_parent_accessories",
    "color": "#ef4444",
    "folder": "72_glasses",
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
    "id": "cat_hair_dryer",
    "guid": "eaf57722dcd358b4594d9af15749469c",
    "displayName": "Hair Dryer",
    "parentId": "cat_parent_personal_care",
    "color": "#ec4899",
    "folder": "31_hair_dryer",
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
    "id": "cat_halloween",
    "guid": "a5a1849f8c0039b459b90123d8fa5359",
    "displayName": "Halloween",
    "parentId": "cat_parent_festivals",
    "color": "#22c55e",
    "folder": "32_halloween",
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
    "id": "cat_hamster",
    "guid": "3c114b92305b1944986deb0daefd0ddd",
    "displayName": "Hamster",
    "parentId": "cat_parent_pets",
    "color": "#facc15",
    "folder": "73_hamster",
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
    "id": "cat_handbag",
    "guid": "be67afe46d899b9479928513e833225e",
    "displayName": "Handbags",
    "parentId": "cat_parent_bags",
    "color": "#10b981",
    "folder": "33_handbag",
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
    "id": "cat_hats",
    "guid": "74dd3966f73b87946842bc2b54d76a6d",
    "displayName": "Hats",
    "parentId": "cat_parent_hats_shoes",
    "color": "#06b6d4",
    "folder": "74_hats",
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
    "id": "cat_ice_cream",
    "guid": "9d5ee454fe76e02458322224229fb7ff",
    "displayName": "Ice Cream",
    "parentId": "cat_parent_sweets",
    "color": "#a855f7",
    "folder": "34_ice_cream",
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
    "id": "cat_instruments",
    "guid": "72f507f0548da7942a686cb98c32c031",
    "displayName": "Instruments",
    "parentId": "cat_parent_hobbies",
    "color": "#3b82f6",
    "folder": "75_instruments",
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
    "parentId": "cat_parent_toppings",
    "color": "#e11d48",
    "folder": "35_jam_jars",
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
    "parentId": "cat_parent_beverages",
    "color": "#facc15",
    "folder": "36_juice",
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
    "id": "cat_keys",
    "guid": "e3bec7fdc01edd9448a4f5ffce381e2a",
    "displayName": "Keys",
    "parentId": "cat_parent_tools",
    "color": "#b45309",
    "folder": "37_keys",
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
    "id": "cat_kites",
    "guid": "75e3664697577db44ba19572d9e0aae4",
    "displayName": "Kite",
    "parentId": "cat_parent_playthings",
    "color": "#14b8a6",
    "folder": "76_kites",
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
    "id": "cat_lamps",
    "guid": "ed454c2083c4cd24d8ac74e3cbbf7795",
    "displayName": "Lamps",
    "parentId": null,
    "color": "#eab308",
    "folder": "38_lamps",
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
    "id": "cat_makeup",
    "guid": "068783beac0802840928ee16c41f92bc",
    "displayName": "Makeup",
    "parentId": "cat_parent_beauty",
    "color": "#d97706",
    "folder": "39_makeup",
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
    "id": "cat_makeup_kit",
    "guid": "cfcb5b4ef5eefb3448d6e93f895f76b5",
    "displayName": "Makeup Kit",
    "parentId": "cat_parent_beauty",
    "color": "#06b6d4",
    "folder": "40_makeup_kit",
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
    "id": "cat_maps",
    "guid": "7cfe02ed28c39d64dac1361b61c811c1",
    "displayName": "Maps",
    "parentId": null,
    "color": "#ec4899",
    "folder": "77_maps",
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
    "id": "cat_masks",
    "guid": "22bb9e5ade156fa43be7e8237d64d0e0",
    "displayName": "Masks",
    "parentId": "cat_parent_accessories",
    "color": "#38bdf8",
    "folder": "78_masks",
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
    "id": "cat_mirrors",
    "guid": "b5220d2dcac04f846a993fd4148dd644",
    "displayName": "Mirrors",
    "parentId": null,
    "color": "#fb7185",
    "folder": "79_mirrors",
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
    "id": "cat_museum",
    "guid": "aa63d7ffd3f7b734eabd17d67beca2c5",
    "displayName": "Museum",
    "parentId": "cat_parent_sightseeing",
    "color": "#eab308",
    "folder": "80_museum",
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
    "id": "cat_mushroom",
    "guid": "9083d5bb677c94d418b44b2374d09833",
    "displayName": "Mushrooms",
    "parentId": "cat_parent_fruits_veggies",
    "color": "#8b5cf6",
    "folder": "41_mushroom",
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
    "id": "cat_nail_polish",
    "guid": "8e6e1d433747a9f4aac24f872ee6deec",
    "displayName": "Nail Polish",
    "parentId": "cat_parent_beauty",
    "color": "#fb7185",
    "folder": "42_nail_polish",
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
    "id": "cat_noodle",
    "guid": "8e4d0e51afc494f42bc40f2305dac59c",
    "displayName": "Noodles",
    "parentId": "cat_parent_meals",
    "color": "#16a34a",
    "folder": "43_noodle",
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
    "id": "cat_notebooks",
    "guid": "f5b828bfa2976224e8de3ebba0e44c06",
    "displayName": "Notebooks",
    "parentId": "cat_parent_books",
    "color": "#6366f1",
    "folder": "44_notebooks",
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
    "id": "cat_nuts",
    "guid": "70159c9555df9fb439a1a10ade8a5f1a",
    "displayName": "Nuts",
    "parentId": "cat_parent_fruits_veggies",
    "color": "#14b8a6",
    "folder": "45_nuts",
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
    "id": "cat_binoculars",
    "guid": "5fcc4eda3a3a76b4cba848429ead9709",
    "displayName": "Binoculars",
    "parentId": "cat_parent_science",
    "color": "#fb923c",
    "folder": "81_binoculars",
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
    "id": "cat_painting",
    "guid": "50a506edaa7d13c428bc02e42f3e57e2",
    "displayName": "Art Supplies",
    "parentId": "cat_parent_art",
    "color": "#06b6d4",
    "folder": "82_painting",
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
    "id": "cat_pens",
    "guid": "7d27b9e084d19f542a32da4bed07b3c9",
    "displayName": "Pens",
    "parentId": "cat_parent_office",
    "color": "#84cc16",
    "folder": "46_pens",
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
    "id": "cat_perfume_bottles",
    "guid": "e2305ed4d0a95dd47aa0dd35199fefdb",
    "displayName": "Perfume Bottles",
    "parentId": "cat_parent_beauty",
    "color": "#0ea5e9",
    "folder": "47_perfume_bottles",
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
    "id": "cat_pillows",
    "guid": "c8dfd93018969ae498fd4a1dba07a1e1",
    "displayName": "Pillows",
    "parentId": "cat_parent_bedroom",
    "color": "#fde047",
    "folder": "83_pillows",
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
    "id": "cat_planes",
    "guid": "df003d7d2bf6eb84d8d69f5965f75278",
    "displayName": "Airplanes",
    "parentId": "cat_parent_sky",
    "color": "#d97706",
    "folder": "84_planes",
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
    "id": "cat_pots",
    "guid": "257111a0ef70230438d4ecddd6dd8a3b",
    "displayName": "Pots",
    "parentId": "cat_parent_kitchen",
    "color": "#c2410c",
    "folder": "85_pots",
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
    "id": "cat_rabbit",
    "guid": "acb4ae9b9d955aa4d9af428ec77e3e95",
    "displayName": "Rabbits",
    "parentId": "cat_parent_pets",
    "color": "#14b8a6",
    "folder": "86_rabbit",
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
    "id": "cat_radio",
    "guid": "db7f8a8e073f827498fff713acc70d25",
    "displayName": "Radios",
    "parentId": "cat_parent_audio",
    "color": "#d946ef",
    "folder": "48_radio",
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
    "id": "cat_repair",
    "guid": "e709e70f61d62be419780d8b61b4edac",
    "displayName": "Repair",
    "parentId": "cat_parent_tools",
    "color": "#f97316",
    "folder": "49_repair",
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
    "id": "cat_road_signs",
    "guid": "343618998dc42354b9531ebcfe88d4ae",
    "displayName": "Road Signs",
    "parentId": "cat_parent_land",
    "color": "#a855f7",
    "folder": "87_road_signs",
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
    "id": "cat_robot",
    "guid": "d1a758f0db61e7946b20185d8ed5300e",
    "displayName": "Robots",
    "parentId": "cat_parent_devices",
    "color": "#ec4899",
    "folder": "88_robot",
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
    "id": "cat_rocket",
    "guid": "527a3f7152b9c2e4c960c530c8abaebd",
    "displayName": "Rocket",
    "parentId": "cat_parent_sky",
    "color": "#38bdf8",
    "folder": "89_rocket",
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
    "id": "cat_rotary_phones",
    "guid": "0960fc3b3e9f0cd4b81c66ce410afe34",
    "displayName": "Rotary Phones",
    "parentId": "cat_parent_phones",
    "color": "#f472b6",
    "folder": "50_rotary_phones",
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
    "id": "cat_sauces",
    "guid": "148fc765a0d1c374cb4cf94be10075d9",
    "displayName": "Sauces",
    "parentId": "cat_parent_toppings",
    "color": "#f59e0b",
    "folder": "51_sauces",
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
    "id": "cat_sea_animals",
    "guid": "7208204318631da4b89c2b398cb31a71",
    "displayName": "Sea Animals",
    "parentId": "cat_parent_sea_life",
    "color": "#f472b6",
    "folder": "90_sea_animals",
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
    "id": "cat_seashells",
    "guid": "c77111ed90688a847a632b97c408f722",
    "displayName": "Seashells",
    "parentId": "cat_parent_sea_life",
    "color": "#fb923c",
    "folder": "52_seashells",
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
    "id": "cat_ships",
    "guid": "60efecb80049f794baac4fbe98bd798d",
    "displayName": "Ships",
    "parentId": "cat_parent_water",
    "color": "#38bdf8",
    "folder": "53_ships",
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
    "id": "cat_shoes",
    "guid": "b7157c2b30f45414b8c627dbc5780e2a",
    "displayName": "Shoes",
    "parentId": "cat_parent_hats_shoes",
    "color": "#22c55e",
    "folder": "91_shoes",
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
    "id": "cat_smartphones",
    "guid": "9e192a5600b401a4d89f72c77da75127",
    "displayName": "Smartphones",
    "parentId": "cat_parent_phones",
    "color": "#ef4444",
    "folder": "54_smartphones",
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
    "parentId": "cat_parent_snack_foods",
    "color": "#ec4899",
    "folder": "55_snacks",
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
    "id": "cat_socks",
    "guid": "93f61bfb63b22ac47a5a8430e43864de",
    "displayName": "Socks",
    "parentId": "cat_parent_hats_shoes",
    "color": "#06b6d4",
    "folder": "92_socks",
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
    "id": "cat_spaceships",
    "guid": "5526ffe845d12c349bbed2a94988a1df",
    "displayName": "Spaceships",
    "parentId": "cat_parent_sky",
    "color": "#22c55e",
    "folder": "56_spaceships",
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
    "id": "cat_speakers",
    "guid": "0196ef4c4a3c21e4f867d4a31cbdfa17",
    "displayName": "Speakers",
    "parentId": "cat_parent_audio",
    "color": "#3b82f6",
    "folder": "93_speakers",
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
    "id": "cat_sports",
    "guid": "fae9d1f7244377346929f061a4eddb79",
    "displayName": "Sports",
    "parentId": "cat_parent_hobbies",
    "color": "#fde047",
    "folder": "94_sports",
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
    "id": "cat_stationery",
    "guid": "cae270f3b11f3cc499601b557c2d153c",
    "displayName": "Stationery",
    "parentId": "cat_parent_office",
    "color": "#d97706",
    "folder": "95_stationery",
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
    "id": "cat_submarines",
    "guid": "38cd03f163f7d7e4b95c6b29a6e4d2c9",
    "displayName": "Submarines",
    "parentId": "cat_parent_water",
    "color": "#10b981",
    "folder": "57_submarines",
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
    "parentId": "cat_parent_meals",
    "color": "#a855f7",
    "folder": "58_sushi",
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
    "id": "cat_textbooks",
    "guid": "4d2b465d54124d94fbdf0a38fa103dc0",
    "displayName": "Textbooks",
    "parentId": "cat_parent_books",
    "color": "#e11d48",
    "folder": "59_textbooks",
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
    "id": "cat_tickets",
    "guid": "3370a146ee3f00041847f6cc73d03eac",
    "displayName": "Tickets",
    "parentId": "cat_parent_sightseeing",
    "color": "#f97316",
    "folder": "96_tickets",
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
    "id": "cat_tote_bags",
    "guid": "047d9fd1e461cc24e8c6078ec5ccfd48",
    "displayName": "Tote Bags",
    "parentId": "cat_parent_bags",
    "color": "#facc15",
    "folder": "60_tote_bags",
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
    "parentId": "cat_parent_fruits_veggies",
    "color": "#b45309",
    "folder": "61_vegetables",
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
    "id": "cat_wonders",
    "guid": "8501d422aa23d054287c57cc59d82393",
    "displayName": "Wonders",
    "parentId": "cat_parent_sightseeing",
    "color": "#38bdf8",
    "folder": "97_wonders",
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
    "id": "cat_yarns",
    "guid": "b969ed895a947c441b5ae8ac04c9952d",
    "displayName": "Yarn",
    "parentId": "cat_parent_art",
    "color": "#fb7185",
    "folder": "98_yarns",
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
  }
];

// Categories renamed or moved to match the "Categories" sheet of the GDD. Ids never change.
// Raise the revision when adding entries, so browsers with stored categories pick them up once.
export const CATEGORY_REVISION = 2;

// 'Accessories' moves from one group to another, so its old owner must be renamed first
const CATEGORY_RENAMES = [
  { id: 'cat_parent_accessories', formerName: 'Accessories' },
  { id: 'cat_parent_hats_shoes', formerName: 'Hats & Shoes' },
  { id: 'cat_parent_fruits_veggies', formerName: 'Fruits & Veggies' },
  { id: 'cat_parent_books', formerName: 'Books' },
  { id: 'cat_parent_land', formerName: 'Land' },
  { id: 'cat_parent_water', formerName: 'Water' },
  { id: 'cat_parent_sky', formerName: 'Sky' },
  { id: 'cat_animals', formerName: 'Animals' },
  { id: 'cat_candle', formerName: 'Candle' },
  { id: 'cat_clock', formerName: 'Clock' },
  { id: 'cat_handbag', formerName: 'Handbag' },
  { id: 'cat_kites', formerName: 'Kites' },
  { id: 'cat_mushroom', formerName: 'Mushroom' },
  { id: 'cat_noodle', formerName: 'Noodle' },
  { id: 'cat_painting', formerName: 'Painting' },
  { id: 'cat_planes', formerName: 'Planes' },
  { id: 'cat_rabbit', formerName: 'Rabbit' },
  { id: 'cat_radio', formerName: 'Radio' },
  { id: 'cat_robot', formerName: 'Robot' },
  { id: 'cat_yarns', formerName: 'Yarns' },
  { id: 'cat_beach_toys', formerName: 'Beach Toys', revision: 2 }
];

const CATEGORY_FORMER_PARENTS = [
  { id: 'cat_calendar', formerParentId: 'cat_parent_books' },
  { id: 'cat_dinosaurs', formerParentId: 'cat_parent_wildlife' },
  { id: 'cat_animals', formerParentId: 'cat_parent_wildlife' },
  { id: 'cat_birds', formerParentId: 'cat_parent_wildlife' },
  { id: 'cat_bells', formerParentId: 'cat_parent_home_decor' },
  { id: 'cat_candle', formerParentId: 'cat_parent_home_decor' },
  { id: 'cat_clock', formerParentId: 'cat_parent_home_decor' },
  { id: 'cat_lamps', formerParentId: 'cat_parent_home_decor' },
  { id: 'cat_mirrors', formerParentId: 'cat_parent_home_decor' },
  { id: 'cat_maps', formerParentId: 'cat_parent_science' },
  { id: 'cat_bathroom', formerParentId: 'cat_parent_personal_care' }
];

// Groups that no longer exist: their categories now stand alone
const REMOVED_GROUPS = [
  { id: 'cat_parent_wildlife', displayName: 'Wildlife' },
  { id: 'cat_parent_home_decor', displayName: 'Home Decor' }
];

/** Removed groups stay only while a stored level or category still needs them. */
export function dropRemovedGroups(categories, levels) {
  const removedIds = new Set(REMOVED_GROUPS.map((group) => group.id));
  const neededIds = new Set(categories.map((c) => c.parentId));
  for (const level of levels) {
    for (const entry of [...level.boxQueue, ...level.cabinetLocks]) neededIds.add(entry.categoryId);
  }
  return categories.filter((c) => !removedIds.has(c.id) || neededIds.has(c.id));
}

function isFormerParent(categoryId, parentId) {
  return CATEGORY_FORMER_PARENTS.some((move) => move.id === categoryId && move.formerParentId === parentId);
}

/** Bring categories stored by an older version up to date, keeping names and parents the user chose. */
export function applyCategoryRevision(categories) {
  const builtinById = new Map(createDefaultCategories().map((c) => [c.id, c]));
  const byId = new Map(categories.map((c) => [c.id, c]));
  for (const { id, formerName } of CATEGORY_RENAMES) {
    const cat = byId.get(id);
    const nextName = builtinById.get(id).displayName;
    const isTaken = categories.some((c) => c !== cat && c.displayName.toLowerCase() === nextName.toLowerCase());
    if (cat && cat.displayName === formerName && !isTaken) cat.displayName = nextName;
  }
  for (const { id, formerParentId } of CATEGORY_FORMER_PARENTS) {
    const cat = byId.get(id);
    if (cat && cat.parentId === formerParentId) cat.parentId = builtinById.get(id).parentId;
  }
  return categories;
}

/**
 * JSON written before the renames uses the former names, which are always understood when no category
 * has that name now. 'Accessories' means a different group in files from before revision 1: such a file
 * has another name only used back then, or a category under its group's former name.
 */
function createNameReader(data, categories) {
  const currentNames = new Set(categories.map((c) => c.displayName.toLowerCase()));
  const nameById = new Map(categories.map((c) => [c.id, c.displayName]));
  const renamed = new Map(
    CATEGORY_RENAMES.filter(({ id }) => nameById.has(id)).map(({ id, formerName }) => [
      formerName.toLowerCase(),
      nameById.get(id)
    ])
  );
  const laterNames = new Set(CATEGORY_RENAMES.filter((r) => r.revision > 1).map((r) => r.formerName.toLowerCase()));
  const parentNameOf = new Map(categories.map((c) => [c.displayName.toLowerCase(), nameById.get(c.parentId)]));
  let isOldFile = false;
  JSON.stringify(data, (key, value) => {
    if ((key === 'displayName' || key === 'parent' || key === 'category') && typeof value === 'string') {
      const name = value.trim().toLowerCase();
      if (renamed.has(name) && !currentNames.has(name) && !laterNames.has(name)) isOldFile = true;
    }
    if (typeof value?.displayName === 'string' && typeof value.parent === 'string') {
      const currentParent = parentNameOf.get(value.displayName.trim().toLowerCase());
      if (currentParent && renamed.get(value.parent.trim().toLowerCase()) === currentParent) isOldFile = true;
    }
    return value;
  });
  return (name) => {
    const key = name.toLowerCase();
    return ((isOldFile || !currentNames.has(key)) && renamed.get(key)) || name;
  };
}

export function categoryIncludes(boxCatId, itemCatId, catMap) {
  if (boxCatId == null || itemCatId == null) return false;
  if (itemCatId === boxCatId) return true;
  const itemCat = catMap.get(itemCatId);
  return Boolean(itemCat && itemCat.parentId && itemCat.parentId === boxCatId);
}

export function getCategoryChildren(parentId, categories) {
  if (!parentId) return [];
  return (categories || []).filter((c) => c.parentId === parentId);
}

export function createDefaultCategories() {
  return BUILTIN_CATEGORY_DEFS.map((def) => ({
    ...buildCategory(def),
    parentId: def.parentId ?? null
  }));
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
    if (cat.parentId === undefined) cat.parentId = null;
    const match =
      (cat.guid && byGuid.get(cat.guid)) ||
      byName.get((cat.displayName || '').trim().toLowerCase());
    if (!match) return;
    if (!cat.spritePreviews) cat.spritePreviews = {};
    Object.entries(match.spritePreviews).forEach(([idx, url]) => {
      const existing = cat.spritePreviews[idx];
      if (!existing || (typeof existing === 'string' && existing.startsWith('./assets/items/'))) {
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
    difficulty: null,
    moveLimit: 20,
    columns: 2,
    visibleBoxCount: DEFAULT_VISIBLE_BOX_COUNT,
    visibleRowsWhenFalling: 0,
    cabinets: [
      { kind: CABINET_KIND.SHELF, slots: [{ items: [] }, { items: [] }, { items: [] }] },
      { kind: CABINET_KIND.SHELF, slots: [{ items: [] }, { items: [] }, { items: [] }] }
    ],
    emptyCells: [],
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

  const emptyCells = Array.isArray(level.emptyCells)
    ? level.emptyCells
        .map((c) => Number(c))
        .filter((c) => Number.isFinite(c))
        .map((c) => Math.trunc(c))
    : [];

  return {
    id: level.id || uid('lvl'),
    levelName: level.levelName || 'Level_01',
    difficulty: parseDifficulty(level.difficulty),
    moveLimit: Math.max(1, Number(level.moveLimit) || 20),
    columns: Math.max(1, Number(level.columns) || 2),
    visibleBoxCount: Math.max(1, Number(level.visibleBoxCount) || DEFAULT_VISIBLE_BOX_COUNT),
    visibleRowsWhenFalling: Math.max(0, Number(level.visibleRowsWhenFalling) || 0),
    cabinets,
    emptyCells,
    boxQueue: (level.boxQueue || []).map((b) => ({
      categoryId: b.categoryId,
      capacity: Math.max(1, Number(b.capacity) || 3)
    })),
    cabinetLocks
  };
}

function toCategoryStruct(cat, catMap = null) {
  if (!cat) {
    return { displayName: 'Unknown', parent: '', itemSprites: [] };
  }
  const parentName = cat.parentId && catMap ? (catMap.get(cat.parentId)?.displayName || '') : '';
  return {
    displayName: cat.displayName,
    parent: parentName,
    itemSprites: [...(cat.itemSprites || [])]
  };
}

/**
 * Export all categories in Unity's `CategoryCatalogJson` format (`Docs/CategoryDataFormat.md`)
 * for `CategorySort/Import Category Parents From JSON`.
 */
export function exportCategoriesCatalog(categories) {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  return {
    categories: categories.map((c) => toCategoryStruct(c, catMap))
  };
}

/**
 * Import Unity's `categories.json` (`{ categories: [{ displayName, parent, itemSprites }] }`)
 * into existing categories, validating the 2-tier parent-child rules.
 * Returns { categories, updatedCount, createdNames, errors }.
 */
export function importCategoriesCatalog(rawJson, existingCategories) {
  const data = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
  if (!data || !Array.isArray(data.categories) || data.categories.length === 0) {
    throw new Error('Invalid category JSON: missing non-empty categories[] array.');
  }

  const categories = existingCategories.map((c) => ({
    ...c,
    parentId: c.parentId ?? null,
    itemSprites: [...(c.itemSprites || [])],
    spritePreviews: { ...(c.spritePreviews || {}) }
  }));
  const byName = new Map(categories.map((c) => [c.displayName.toLowerCase(), c]));
  const readName = createNameReader(data, categories);
  const listedNames = new Set();
  const pendingParents = new Map(); // lowerName -> parentDisplayName ('' if none)
  const createdNames = [];
  const errors = [];

  for (const src of data.categories) {
    const name = readName(String(src?.displayName || '').trim());
    if (!name) {
      errors.push('A category has no displayName.');
      continue;
    }
    const key = name.toLowerCase();
    if (listedNames.has(key)) {
      errors.push(`Category '${name}' is listed again.`);
      continue;
    }
    listedNames.add(key);
    const parentName = readName(String(src.parent || '').trim());
    pendingParents.set(key, parentName);

    const existing = byName.get(key);
    const sprites = Array.isArray(src.itemSprites) ? src.itemSprites.map(String) : [];
    if (!existing) {
      const created = {
        id: uid('cat'),
        guid: '',
        displayName: name,
        parentId: null,
        color: DEFAULT_COLORS[categories.length % DEFAULT_COLORS.length],
        itemSprites: sprites,
        spritePreviews: {}
      };
      categories.push(created);
      byName.set(key, created);
      createdNames.push(name);
    }
  }

  // Validate 2-tier parent rules
  const parentNameLookup = new Map(
    categories.map((c) => {
      const k = c.displayName.toLowerCase();
      if (pendingParents.has(k)) return [k, pendingParents.get(k)];
      const existingParent = c.parentId ? categories.find((p) => p.id === c.parentId) : null;
      return [k, existingParent ? existingParent.displayName : ''];
    })
  );

  for (const [key, parentName] of pendingParents.entries()) {
    if (!parentName) continue;
    const parentKey = parentName.toLowerCase();
    const cat = byName.get(key);
    if (key === parentKey) {
      errors.push(`Category '${cat?.displayName || key}' is its own parent.`);
    } else if (!byName.has(parentKey)) {
      errors.push(`Category '${cat?.displayName || key}' has unknown parent '${parentName}'.`);
    } else if ((parentNameLookup.get(parentKey) || '').length > 0) {
      errors.push(
        `Category '${cat?.displayName || key}' has parent '${parentName}', which already has a parent: only two tiers are allowed.`
      );
    }
  }

  if (errors.length > 0) {
    throw new Error(errors.join('\n'));
  }

  let updatedCount = 0;
  for (const [key, parentName] of pendingParents.entries()) {
    const cat = byName.get(key);
    const nextParentId = parentName ? byName.get(parentName.toLowerCase())?.id || null : null;
    if (cat && cat.parentId !== nextParentId) {
      cat.parentId = nextParentId;
      updatedCount++;
    }
  }

  hydrateCategoryPreviews(categories);
  return { categories, updatedCount, createdNames };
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
  const emptyCells = Array.isArray(level.emptyCells)
    ? level.emptyCells.map((c) => Math.trunc(Number(c))).filter((c) => Number.isFinite(c))
    : [];
  const visibleRowsWhenFalling = Math.max(0, Number(level.visibleRowsWhenFalling) || 0);
  // Left out when not set, so the Unity importer keeps the difficulty it already has
  const difficultyName = difficultyUnityName(level.difficulty);
  const difficultyField = difficultyName ? { difficulty: difficultyName } : {};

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

    // Include parent categories of any used child category
    Array.from(usedIds).forEach((id) => {
      const cat = catMap.get(id);
      if (cat?.parentId) usedIds.add(cat.parentId);
    });

    const usedCategories = categories
      .filter((c) => usedIds.has(c.id))
      .map((c) => toCategoryStruct(c, catMap));

    return {
      levelName: level.levelName,
      ...difficultyField,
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
      emptyCells,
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
    ...difficultyField,
    moveLimit: level.moveLimit,
    columns: level.columns,
    visibleBoxCount: level.visibleBoxCount,
    visibleRowsWhenFalling,
    cabinets: level.cabinets.map((cab) => ({
      kind: parseCabinetKind(cab.kind),
      slots: cab.slots.map((slot) => ({
        items: slot.items.map((it) => ({
          category: it.categoryId == null ? null : toCategoryStruct(catMap.get(it.categoryId), catMap),
          spriteIndex: it.categoryId == null ? 0 : it.spriteIndex
        }))
      }))
    })),
    emptyCells,
    boxQueue: level.boxQueue.map((box) => ({
      category: toCategoryStruct(catMap.get(box.categoryId), catMap),
      capacity: box.capacity
    })),
    cabinetLocks: locks.map((lock) => ({
      cabinet: lock.cabinet,
      count: lock.categoryId ? 0 : lock.count,
      category: lock.categoryId ? toCategoryStruct(catMap.get(lock.categoryId), catMap) : null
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
  const readName = createNameReader(data, categories);

  const ensureCategory = (catField, allowNull = false) => {
    if (allowNull && (catField === null || catField === undefined || catField === '')) {
      return null;
    }
    if (catField && typeof catField === 'object') {
      const name = readName((catField.displayName || 'Category').trim());
      let found = byName.get(name.toLowerCase());
      if (!found) {
        found = {
          id: uid('cat'),
          guid: '',
          displayName: name,
          parentId: null,
          color: DEFAULT_COLORS[categories.length % DEFAULT_COLORS.length],
          itemSprites: Array.isArray(catField.itemSprites)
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

    const name = readName(String(catField || 'Category').trim());
    let found = byName.get(name.toLowerCase());
    if (!found) {
      found = {
        id: uid('cat'),
        guid: '',
        displayName: name,
        parentId: null,
        color: DEFAULT_COLORS[categories.length % DEFAULT_COLORS.length],
        itemSprites: Array.from({ length: 6 }, (_, i) => `${name.toLowerCase()}_${i}`),
        spritePreviews: {}
      };
      categories.push(found);
      byName.set(name.toLowerCase(), found);
    }
    return found.id;
  };

  // Pre-register normalized categories[] if present, then link parent displayNames
  if (Array.isArray(data.categories)) {
    const removedNames = new Set(REMOVED_GROUPS.map((group) => group.displayName));
    data.categories.filter((c) => !removedNames.has(c?.displayName)).forEach((c) => ensureCategory(c));
    data.categories.forEach((c) => {
      if (!c || typeof c !== 'object') return;
      const cat = byName.get(readName(String(c.displayName || '').trim()).toLowerCase());
      if (!cat) return;
      const parentName = readName(String(c.parent || '').trim());
      if (parentName) {
        const parentCat = byName.get(parentName.toLowerCase());
        if (parentCat && parentCat.id !== cat.id && !parentCat.parentId && !isFormerParent(cat.id, parentCat.id)) {
          cat.parentId = parentCat.id;
        }
      }
    });
  }

  const level = {
    id: uid('lvl'),
    levelName: data.levelName || data.m_Name || 'Imported_Level',
    difficulty: parseDifficulty(data.difficulty),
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
    emptyCells: Array.isArray(data.emptyCells)
      ? data.emptyCells.map((c) => Math.trunc(Number(c))).filter((c) => Number.isFinite(c))
      : [],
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
    const emptyCells = [];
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
      if (/^\s{2}emptyCells:/.test(line)) {
        section = 'emptyCells';
        const packed = line.match(/emptyCells:\s*([a-f0-9]{8,})/i)?.[1];
        if (packed) {
          // Unity YAML packs List<int> as little-endian 32-bit hex pairs
          for (let h = 0; h + 8 <= packed.length; h += 8) {
            const b0 = parseInt(packed.slice(h, h + 2), 16);
            const b1 = parseInt(packed.slice(h + 2, h + 4), 16);
            const b2 = parseInt(packed.slice(h + 4, h + 6), 16);
            const b3 = parseInt(packed.slice(h + 6, h + 8), 16);
            emptyCells.push((b0 | (b1 << 8) | (b2 << 16) | (b3 << 24)) | 0);
          }
        }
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

      if (section === 'emptyCells') {
        const m = line.match(/^\s{2}-\s*(-?\d+)/);
        if (m) emptyCells.push(Number(m[1]));
      } else if (section === 'cabinets') {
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
      difficulty: parseDifficulty(text.match(/^  difficulty:\s*(\d+)/m)?.[1]),
      moveLimit,
      columns,
      visibleBoxCount,
      visibleRowsWhenFalling,
      cabinets,
      emptyCells,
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
        public string difficulty; // "Normal", "Hard", "SuperHard"; missing = keep the current one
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
        public string difficulty; // "Normal", "Hard", "SuperHard"; missing = keep the current one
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
