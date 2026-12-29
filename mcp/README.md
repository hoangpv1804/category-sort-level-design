# Category Sort — MCP Level Design Server

A zero-dependency **Model Context Protocol (MCP)** stdio server that lets AI Agents (**Claude Desktop**, **Claude Code**, **Antigravity**, etc.) inspect, create, edit, validate, simulate, and export **Category Sort** levels.

Every save (`create_level`, `update_level`, `edit_level_ops`, `delete_level`) automatically:
- Updates `js/builtinLevels.js` (picked up automatically when you refresh the Web Level Editor)
- Updates `data/levels/<levelName>.json` (clean normalized JSON files)
- **Auto-commits** those level files onto the **`deploy`** branch (uses a temporary `git worktree` if your main repo is on `main`, so your active branch stays untouched; pass `push: true` to also push `origin/deploy`, or `autoCommit: false` to skip committing).

---

## Requirements

- **Node.js 18+** (no `npm install` required — zero external dependencies).

---

## Connect to AI Agents

### 1. Antigravity (`~/.gemini/antigravity/mcp_config.json`)

Add to your `mcpServers` object:

```json
{
  "mcpServers": {
    "category-sort-level-design": {
      "command": "node",
      "args": ["d:/Projects/category-sort-level-design/mcp/server.js"]
    }
  }
}
```

### 2. Claude Desktop (`%APPDATA%\Claude\claude_desktop_config.json`)

```json
{
  "mcpServers": {
    "category-sort-level-design": {
      "command": "node",
      "args": ["d:/Projects/category-sort-level-design/mcp/server.js"]
    }
  }
}
```

### 3. Claude Code (CLI)

```bash
claude mcp add category-sort-level-design -- node d:/Projects/category-sort-level-design/mcp/server.js
```

---

## Exposed MCP Tools (12)

| Tool | Purpose |
|---|---|
| `get_schema_and_rules` | Returns Category Sort level design rules, JSON schema, cabinet/lock/buffer rules, and optional Unity C# structs. |
| `list_categories` | Lists all built-in categories (`id`, `displayName`, `guid`, `spriteCount`, `itemSprites[]`). |
| `list_levels` | Lists all levels with stats (`moveLimit`, `columns`, cabinets, dispensers, boxes, locks, items, validation status). |
| `get_level` | Reads a level by `levelName` or `id` in `normalized` or `embedded` JSON format + validation report. |
| `create_level` | Creates and saves a new level, validates, syncs to disk, and auto-commits to `deploy` (`autoCommit: true`, optional `push: true`). |
| `update_level` | Patches or replaces fields on an existing level, validates, saves, and auto-commits to `deploy`. |
| `edit_level_ops` | Applies targeted atomic edits (`set_params`, `add_cabinet`, `remove_cabinet`, `set_cabinet_kind`, `set_slot_items`, `push_slot_item`, `remove_slot_item`, `swap_slots`, `set_cabinet_lock`, `set_box_queue`, `sync_box_queue`, `shuffle_items`) with optional `dryRun` and auto-commit to `deploy`. |
| `delete_level` | Deletes a level by `levelName` or `id` and auto-commits to `deploy`. |
| `publish_to_deploy` | Explicitly commits pending level files to `deploy` and optionally pushes to `origin/deploy` (`push: true`). |
| `validate_level` | Validates a saved level or unsaved draft JSON against Unity `LevelData.Validate()` + `CategoryLockDeadlock` rules, and reports whether it can be solved and in how many moves. |
| `simulate_level` | Runs headless playtest bot trials (with 3 open buffer slots, cabinet-wide layer sync, and count/category locks) to report win rate, deadlocks, and average moves. |
| `export_level_json` | Exports a level to `normalized` or `embedded` Unity JSON (and optionally writes to a file inside the repo). |

---

## Example Prompts for Claude / Antigravity

- *"Use `list_categories` and `create_level` to design `Level_20` with 3 columns, 9 cabinets (including 1 dispenser and 2 locked cabinets), balanced boxes, and then run `simulate_level` to confirm win rate is between 60% and 90%."*
- *"Inspect `Level_14` with `get_level`, increase difficulty by adding a second back layer to cabinets 0 and 1 using `edit_level_ops`, sync `boxQueue`, and validate."*
- *"Check all levels with `list_levels` and simulate `Level_15` through `Level_19` to compare their bot win rates."*
