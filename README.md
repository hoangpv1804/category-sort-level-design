# Category Sort — Web Level Editor

A static, zero-build web level editor for **Category Sort** (`CategorySort.Gameplay.Data.LevelData` & `CategoryData`), deployed on **GitHub Pages**.

- **Repository**: https://github.com/hoangpv1804/category-sort-level-design
- **Live Editor (GitHub Pages)**: https://hoangpv1804.github.io/category-sort-level-design/

---

## Project Structure

```text
category-sort-level-design/
├── index.html          # Main 3-column studio UI & modals (Category, JSON/C#, Playtest)
├── styles.css          # Dark studio theme, item icon framing (object-fit: contain)
├── .nojekyll           # Disables Jekyll processing on GitHub Pages
├── assets/
│   └── items/          # 112 item PNG icons across 20 category folders (synced from Unity)
│       ├── 1_cats/
│       ├── 2_dogs/
│       ├── ...
│       └── 20_laboratory/
├── data/
│   └── levels/         # Clean normalized JSON files synced by the MCP server
├── mcp/
│   ├── server.js       # Zero-dependency stdio MCP server (11 tools for Claude & Antigravity)
│   ├── levelStore.js   # Shared storage, atomic edit ops, and headless bot simulator
│   ├── package.json
│   └── README.md       # Setup guide for Antigravity, Claude Desktop, and Claude Code
└── js/
    ├── builtinLevels.js # All 19 Unity levels (Level_01..Level_19) synced in LevelDatabase order
    ├── schema.js        # 20 built-in categories, GUID/sprite mappings, JSON/YAML import-export, C# struct gen
    ├── app.js           # Editor state, localStorage persistence, undo/redo, UI rendering & events
    ├── validator.js     # Level balance & Unity-mirrored validation (dispensers, falling rows, lock deadlocks)
    └── playtest.js      # Interactive in-browser playtest simulator (with locks & dispensers)
```

---

## Features

- **Visual Cabinet Grid Editor**: Configure `moveLimit`, `columns`, `visibleBoxCount`, and `visibleRowsWhenFalling`, toggle cabinet `kind` (`0 = Shelf`, `1 = Dispenser`), manage `cabinetLocks` (by completed box count or by category), add/duplicate/remove cabinets and slots, drag-and-drop items between slots, and inspect/edit stacked item layers (`items[]`, including empty back-layer spacers `category: null`) with live item icon thumbnails.
- **19 Built-in Unity Levels**: Preloaded with `Level_01` through `Level_19` in `LevelDatabase.asset` order (covering standard shelves, multi-layer spacers, falling rows, dispensers, and count/category cabinet locks).
- **20 Built-in Categories with Item Icons**: Preloaded with all 20 Unity `CategoryData` categories (`Cats`, `Dogs`, `Flower`, `Windows`, `Baby`, `Royalty`, `Baby Item`, `Vehicles`, `Book`, `Vegetables`, `Yellow Fruit`, `Cupcakes`, `Fish`, `Clocks`, `Blue Aliens`, `Yellow Hair`, `Dog Bone`, `Hot Drink`, `Greek Gods`, `Laboratory`) and their 112 PNG item sprites, plus a sidebar search filter (`Filter categories...`) and custom image upload support.
- **Box Queue Editor**: Reorder boxes, adjust `capacity`, see `Visible` vs `Queued` boxes with category icons, and **Sync with Items** in one click.
- **Live Validation & Balance**: Checks per-category item count vs. total `boxQueue` capacity, `moveLimit`, `visibleBoxCount`, and `spriteIndex` bounds.
- **Import / Export**:
  - Export clean `.json` in either **Embedded Category Struct** format (1:1 mirror of `LevelData` + `CategoryData` SOs) or **Normalized** format (`categories[]` + `displayName` references).
  - Import `.json` OR raw Unity `.asset` YAML files (`Level_01.asset`, `Baby.asset`, etc.) — imported categories automatically resolve built-in item icons via `guid` or `displayName`.
  - Built-in copyable Unity C# `[Serializable]` structs (`{ } JSON` → `Unity C# Structs`).
- **Interactive Playtest Mode**: Click through and test-solve levels right in the browser with item and box icons.

---

## Built-in Categories & Unity Sync

All 20 built-in categories in `js/schema.js` (`BUILTIN_CATEGORY_DEFS`) mirror the Unity project (`d:\Projects\category-sort`):
- **Sprite source**: `Assets/_Project/Art/Sprites/Temp/Items/<folder>/*.png` → copied to `assets/items/<folder>/` (without `.meta` files).
- **Category metadata**: `Assets/_Project/Data/Categories/*.asset` (`displayName`, `guid`, and exact `itemSprites[]` order).
- **Built-in levels**: `js/builtinLevels.js` mirrors all 19 Unity levels (`Level_01.asset`–`Level_19.asset`) in `LevelDatabase.asset` order.

| # | Category (`displayName`) | Folder | Sprites | Unity GUID |
|---:|---|---|---:|---|
| 1 | Cats | `1_cats` | 6 | `002aa5ab3459109468062639249c5a61` |
| 2 | Dogs | `2_dogs` | 6 | `f78118aa2fc51dc4e8b4a11c188ff20c` |
| 3 | Flower | `3_flower` | 6 | `c94d494d7411c0e408b65b64334cc7e6` |
| 4 | Windows | `4_windows` | 4 | `a0b45cf85a7e1c2459c4afc4e47dcc60` |
| 5 | Baby | `5_baby` | 6 | `1453acf59ef53b9409c6d06707e17fa9` |
| 6 | Royalty | `6_royalty` | 5 | `df5c27df69c3d8d429d1fa5745d65e7e` |
| 7 | Baby Item | `7_baby_item` | 6 | `70e3baa8c1246ae498d9340fe8f96c90` |
| 8 | Vehicles | `8_vehicles` | 8 | `f4790797b36392f41875997a33c7359e` |
| 9 | Book | `9_book` | 6 | `351baaf4c5128f54db45c31650720472` |
| 10 | Vegetables | `10_vegetables` | 4 | `7f093bebbf4f2f44bab4dcf67cee7365` |
| 11 | Yellow Fruit | `11_yellow_fruit` | 6 | `26e89a272ce204d4aaef533ed8813e00` |
| 12 | Cupcakes | `12_cupcakes` | 7 | `b4f8c0799ee7ca047a857c40ccf932c9` |
| 13 | Fish | `13_fish` | 6 | `169bfd398caf4f94cb236f6f8a9fe43f` |
| 14 | Clocks | `14_clocks` | 6 | `2d5a6ada33b986242b275077afbddfc5` |
| 15 | Blue Aliens | `15_blue_aliens` | 5 | `acee7f05efa8e4f40a58ae4dba67ef44` |
| 16 | Yellow Hair | `16_yellow_hair` | 5 | `03b7f3a5541ca844082e5f827d00f58b` |
| 17 | Dog Bone | `17_dog_bone` | 6 | `c49a1e343b4108b41a1323e1c08f00a0` |
| 18 | Hot Drink | `18_hot_drink` | 4 | `38c4d09bac0e5f94db3b5ac78b312652` |
| 19 | Greek Gods | `19_greek_gods` | 4 | `3c414ab6d01a4c042b602480c1dfa150` |
| 20 | Laboratory | `20_laboratory` | 6 | `e14c5c026a8878b41a8440134cc20f11` |

---

## JSON Schema (Default: Embedded Category Struct)

`spritePreviews` are editor-only and are **not** included in exported JSON.

```json
{
  "levelName": "Level_01",
  "moveLimit": 20,
  "columns": 2,
  "visibleBoxCount": 2,
  "visibleRowsWhenFalling": 0,
  "cabinets": [
    {
      "kind": 0,
      "slots": [
        {
          "items": [
            {
              "category": {
                "displayName": "Baby Item",
                "itemSprites": ["beby_items1", "beby_item2", "beby_item3", "beby_item4", "beby_item5", "beby_item6"]
              },
              "spriteIndex": 1
            }
          ]
        }
      ]
    }
  ],
  "boxQueue": [
    {
      "category": {
        "displayName": "Cats",
        "itemSprites": ["cat_1", "cat_2", "cat_3", "cat_4", "cat_5", "cat_6"]
      },
      "capacity": 4
    }
  ],
  "cabinetLocks": [
    {
      "cabinet": 5,
      "count": 8,
      "category": null
    }
  ]
}
```

- `cabinets[].kind`: `0` = `Shelf`, `1` = `Dispenser` (only slot index `1` holds items, max 10).
- `slots[].items[]`: back layers (`index >= 1`) may use `{ "category": null, "spriteIndex": 0 }` as an empty layer spacer.
- `cabinetLocks[]`: unlocks either after `count` completed boxes (`category: null`) or when `category`'s box completes (`count: 0`).

---

## Notes for AI Agents & Contributors

- **Zero-build static ES modules**: Do not introduce bundlers or frameworks unless requested. Keep all asset paths relative (`./assets/...`, `./js/...`) so GitHub Pages subpath hosting (`/category-sort-level-design/`) works out of the box.
- **Sprite URLs & filenames**: `buildCategory()` in `js/schema.js` uses `encodeURIComponent(file)` to safely handle filenames with spaces (e.g., `4_windows/window_ 1.png`). Keep `object-fit: contain` on icon images since item sprites are transparent, non-square PNGs.
- **State & Hydration**:
  - Editor state is saved in `localStorage` under `STORAGE_KEY = 'category_sort_editor_state_v3'` in `js/app.js`.
  - `hydrateCategoryPreviews(categories)` in `js/schema.js` runs on `loadState()`, `importLevelFromJson()`, and `parseUnityAsset()` to backfill missing `spritePreviews` by matching `guid` or `displayName` while preserving custom uploaded previews.
- **Adding/Updating Categories**:
  1. Copy new PNGs into `assets/items/<folder>/` (no `.meta` files).
  2. Add/update the entry in `BUILTIN_CATEGORY_DEFS` in `js/schema.js` (matching Unity `guid` and `itemSprites` order).
  3. If breaking default categories for existing users, bump `STORAGE_KEY` in `js/app.js`.
- **Quick Verification**:
  ```bash
  node --check js/builtinLevels.js
  node --check js/schema.js
  node --check js/app.js
  node --check js/playtest.js
  node --check js/validator.js
  ```

---

## Deploy Live on GitHub Pages

1. Push changes to the `main` branch.
2. Open **Settings → Pages** (`https://github.com/hoangpv1804/category-sort-level-design/settings/pages`).
3. Under **Build and deployment → Source**, select **Deploy from a branch**.
4. Choose branch **`main`** and folder **`/ (root)`**, then click **Save**.
5. Live URL: `https://hoangpv1804.github.io/category-sort-level-design/`.

## Local Preview

Because ES modules require HTTP (not `file://`), run any static server in this folder:

```bash
python -m http.server 8080
# or
npx serve .
```

Then open `http://localhost:8080`.
