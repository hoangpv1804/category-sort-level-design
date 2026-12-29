# Category Sort — Web Level Editor

A static, zero-build web level editor for **Category Sort** (Unity `LevelData` & `CategoryData`), hosted on **GitHub Pages**.

- **Live editor**: https://hoangpv1804.github.io/category-sort-level-design/
- **Repository**: https://github.com/hoangpv1804/category-sort-level-design

The live site is served from the **`deploy`** branch. Every push to `deploy` goes live, and every cloud Save commits there. `main` is old: do not work from it.

---

## Project structure

```text
index.html, styles.css   # UI
assets/items/            # Item icons, one folder per category (copied from Unity)
data/levels/             # One normalized JSON per level, written by the Worker / MCP server
js/
  app.js                 # Editor state, rendering, events
  schema.js              # Categories, level model, JSON / .asset import and export, C# structs
  builtinLevels.js       # All levels; rewritten by every cloud save, do not edit by hand
  cloudSync.js           # Merge and conflict rules (shared with the Worker)
  difficulty.js          # Difficulty names, winrate tiers, move limit suggestion
  solver.js              # Minimum moves; port of Unity's BoardSolver
  solverWorker.js        # Runs the solver off the UI thread
  botEvaluator.js        # Winrate bots, Auto-Fill, level generator
  validator.js           # Same rules as Unity's LevelData.Validate()
  visualSimilarity.js    # Look-alike item hints
  playtest.js            # Interactive playtest
  zipWriter.js           # "Export all levels"
mcp/                     # Local MCP server (server.js) and Cloudflare Worker (worker/)
tests/                   # node --test
```

---

## Working with levels

- **Save** stores the level in this browser and commits it to `deploy` through the Worker. The ☁ button tells the real state: `Synced`, `N not on cloud` (click to push), `N conflicts`, `API key needed`, `Cloud unreachable` or `Local only`.
- **Conflicts**: if someone else changed the level since your last sync, Save does not overwrite it. You choose a version; the other one goes to *File > History*.
- **Import** keeps the files in this browser until you push them from ☁. A file with the name of an existing level asks before replacing it.
- **Playtest** plays the working draft, saved or not.
- **Difficulty** is stored on the level and exported to Unity. The bot result and the benchmark warn when a level plays differently from what is set.
- **Minimum moves** updates as you edit. **Suggest limit** plays 300 Human Bot games and proposes a move limit for the chosen difficulty.
- **Look-alike items** is a design hint and does not change the validation status.

### Getting levels into Unity

1. *File > Export all levels (.zip)* and unzip it.
2. In Unity: `CategorySort > Import Levels From JSON Folder`, pick that folder, read the report, press Import.

---

## Game rules the tool must follow

The tool simulates the Unity game, so a rule change there needs the same change in `playtest.js`, `botEvaluator.js` and `solver.js`:

- 5 holding slots, 3 open at the start. 2 boxes open, plus one locked preview box.
- Tapping an item costs 1 move, even when it cannot go anywhere. Tapping a locked cabinet or an empty place costs nothing.
- The level is lost when moves run out, or when every open slot is full and no reachable item matches an open box.
- A parent category's box takes items of all its children. A level may not have boxes for both a parent and its child.

---

## JSON Schema (Default: Embedded Category Struct)

`spritePreviews` are editor-only and are **not** included in exported JSON.

```json
{
  "levelName": "Level_01",
  "difficulty": "Hard",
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

- `difficulty`: `"Normal"`, `"Hard"` or `"SuperHard"`. Left out when not set; the Unity importer then keeps the difficulty the level already has (new levels become Normal).
- `emptyCells`: board cells without a cabinet, counted from 0, left to right and top to bottom.
- `cabinets[].kind`: `0` = `Shelf`, `1` = `Dispenser` (only slot index `1` holds items, max 10).
- `slots[].items[]`: back layers (`index >= 1`) may use `{ "category": null, "spriteIndex": 0 }` as an empty layer spacer.
- `cabinetLocks[]`: unlocks either after `count` collected items (`category: null`, one lock at a time in list order) or when every box of `category` is full (`count: 0`).

---

## Notes for contributors

- **Zero-build ES modules**: no bundler or framework. Keep asset paths relative so the GitHub Pages subpath works.
- After changing `app.js` or `styles.css`, raise the `?v=` number in `index.html` so browsers load the new file.
- **Adding categories**: copy the PNGs to `assets/items/<folder>/` (no `.meta`), then add the entry to `BUILTIN_CATEGORY_DEFS` in `schema.js` with the Unity `guid` and the same `itemSprites` order.
- After changing anything in `mcp/worker` or a `js/` file it imports, redeploy the Worker (see `mcp/worker/README.md`). The editor keeps working with an older Worker, but that one drops the `difficulty` field.
- Never commit `.wrangler/` or `.dev.vars`: they hold account data.

### Tests

```bash
node --test "tests/*.test.mjs"
```

### Local preview

ES modules need HTTP, not `file://`:

```bash
npx serve .
```
