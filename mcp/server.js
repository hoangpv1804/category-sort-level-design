#!/usr/bin/env node
// Category Sort Level Design — Zero-dependency MCP Server (JSON-RPC 2.0 over stdio)
// Compatible with Claude Desktop, Claude Code, Antigravity, and any MCP client.

import fs from 'fs';
import path from 'path';
import readline from 'readline';
import { exportLevelToJson, generateCSharpStructs } from '../js/schema.js';
import { validateLevel } from '../js/validator.js';
import { evaluateLevelWinrate, generateLevelBySpec } from '../js/botEvaluator.js';
import { solveLevel } from '../js/solver.js';
import {
  REPO_ROOT,
  DATA_LEVELS_DIR,
  DEPLOY_BRANCH,
  getCategories,
  loadAllLevels,
  saveAllLevels,
  commitLevelsToDeployBranch,
  findLevelIndex,
  normalizeExternalLevelInput,
  applyEditOps
} from './levelStore.js';

const SERVER_INFO = {
  name: 'category-sort-level-design',
  version: '1.0.0'
};

const SUPPORTED_PROTOCOL_VERSION = '2024-11-05';

const RULES_DOC = {
  summary: 'Category Sort level design rules and JSON schema (mirrors Unity LevelData + LevelEntries).',
  levelFields: {
    levelName: 'Unique level name, e.g. "Level_20"',
    difficulty: 'Optional "Normal" | "Hard" | "SuperHard". Sets the win reward in Unity. Omitted = Unity keeps the difficulty it already has.',
    moveLimit: 'Integer >= 1. Must be >= total non-empty items (usually totalItems + 4..12 buffer moves).',
    columns: 'Integer 1..8. Number of cabinet columns in grid layout (typically 2 or 3).',
    visibleBoxCount: 'Integer >= 1 (typically 2). Number of active boxes visible simultaneously.',
    visibleRowsWhenFalling: 'Integer >= 0. 0 = static cabinets; > 0 = falling cabinets (non-dispenser cabinets must have at most 1 layer).',
    cabinets: 'Array of { kind: 0|1, slots: [{ items: [{ category, spriteIndex }] }] }.',
    boxQueue: 'Array of { category, capacity } in arrival order. Sum of capacities per category MUST equal item count per category.',
    cabinetLocks: 'Array of { cabinet: <0-based index>, count: <int>, category: <string|null> }.'
  },
  cabinetRules: {
    slotCount: 'Each cabinet has 3 slots (indices 0, 1, 2).',
    kind0_Shelf: 'Standard shelf. Every slot MUST start with a non-empty front item (items[0]). Back layers (items[1..]) may use { category: null, spriteIndex: 0 } as empty spacers so layers stay aligned, but no back layer across all 3 slots may be completely empty.',
    kind1_Dispenser: 'Dispenser cabinet. Only slot index 1 holds items (max 10 items); slots 0 and 2 MUST be empty [].',
    layerUnlockRule: 'During gameplay, queue[1] of a shelf cabinet only unlocks after ALL queue[0] items across all 3 slots of that cabinet are removed.'
  },
  lockRules: {
    countLock: 'category = null, count >= 1. Counts down by 1 per item collected into any box, one lock at a time in list order.',
    categoryLock: 'category = <categoryName>, count = 0. Unlocks when all boxes of that category are completed. Must not create a circular deadlock.',
    constraints: 'At most 1 lock per cabinet; not every cabinet can be locked.'
  },
  bufferSlotRules: {
    openAtStart: 3,
    maxCapacity: 5,
    behavior: 'Clicking a non-matching cabinet item moves it to an open buffer slot (-1 move). Clicking a buffered item when its box is visible sorts it (-1 move). A blocked click (buffer full, or no box for a buffered item) also costs 1 move. The level is lost when every open slot is full and no reachable item matches a visible box.'
  }
};

const TOOLS = [
  {
    name: 'get_schema_and_rules',
    description: 'Get Category Sort level design rules, JSON schema, cabinet kinds, lock rules, buffer rules, and optional Unity C# structs.',
    inputSchema: {
      type: 'object',
      properties: {
        includeCSharp: {
          type: 'boolean',
          description: 'If true, include Unity C# JSON struct definitions.'
        }
      }
    }
  },
  {
    name: 'list_categories',
    description: 'List all built-in categories with their id, displayName, guid, spriteCount, and itemSprites[] names.',
    inputSchema: {
      type: 'object',
      properties: {}
    }
  },
  {
    name: 'list_levels',
    description: 'List all levels in the workspace with summary stats (moveLimit, columns, cabinets, boxes, locks, items, validation status).',
    inputSchema: {
      type: 'object',
      properties: {}
    }
  },
  {
    name: 'get_level',
    description: 'Read a level by levelName or id, returning its full JSON structure and live validation report.',
    inputSchema: {
      type: 'object',
      properties: {
        levelName: {
          type: 'string',
          description: 'Level name (e.g. "Level_01") or level id (e.g. "level_01").'
        },
        format: {
          type: 'string',
          enum: ['normalized', 'embedded'],
          description: 'JSON format to return (default "normalized" — more compact for agents).'
        }
      },
      required: ['levelName']
    }
  },
  {
    name: 'create_level',
    description: 'Create and save a new level. Automatically validates, syncs to data/levels/*.json + js/builtinLevels.js, and commits onto the "deploy" branch by default.',
    inputSchema: {
      type: 'object',
      properties: {
        level: {
          type: 'object',
          description: 'Full level definition object (levelName, moveLimit, columns, visibleBoxCount, visibleRowsWhenFalling, cabinets, boxQueue, cabinetLocks).'
        },
        autoSyncBoxQueue: {
          type: 'boolean',
          description: 'If true and boxQueue is omitted/empty, auto-generate balanced boxQueue from placed items.'
        },
        overwrite: {
          type: 'boolean',
          description: 'If true, overwrite an existing level with the same levelName.'
        },
        autoCommit: {
          type: 'boolean',
          description: 'Automatically commit level changes to the "deploy" branch (default: true).'
        },
        commitMessage: {
          type: 'string',
          description: 'Optional custom git commit message.'
        },
        push: {
          type: 'boolean',
          description: 'If true, also push the "deploy" branch to origin (default: false).'
        }
      },
      required: ['level']
    }
  },
  {
    name: 'update_level',
    description: 'Update an existing level by levelName or id (partial patch or full replacement). Validates, saves, and commits onto the "deploy" branch by default.',
    inputSchema: {
      type: 'object',
      properties: {
        levelName: {
          type: 'string',
          description: 'Existing levelName or id to update.'
        },
        patch: {
          type: 'object',
          description: 'Fields to update (any subset of: levelName, moveLimit, columns, visibleBoxCount, visibleRowsWhenFalling, cabinets, boxQueue, cabinetLocks).'
        },
        autoCommit: {
          type: 'boolean',
          description: 'Automatically commit level changes to the "deploy" branch (default: true).'
        },
        commitMessage: {
          type: 'string',
          description: 'Optional custom git commit message.'
        },
        push: {
          type: 'boolean',
          description: 'If true, also push the "deploy" branch to origin (default: false).'
        }
      },
      required: ['levelName', 'patch']
    }
  },
  {
    name: 'edit_level_ops',
    description: 'Apply a list of targeted atomic edits to an existing level and commit onto the "deploy" branch by default. Supported ops: set_params, add_cabinet, remove_cabinet, set_cabinet_kind, set_slot_items, push_slot_item, remove_slot_item, swap_slots, set_cabinet_lock, set_box_queue, sync_box_queue, shuffle_items.',
    inputSchema: {
      type: 'object',
      properties: {
        levelName: {
          type: 'string',
          description: 'Target levelName or id.'
        },
        ops: {
          type: 'array',
          description: 'Ordered list of edit operation objects, each with an "op" field.',
          items: { type: 'object' }
        },
        dryRun: {
          type: 'boolean',
          description: 'If true, validate and preview without saving or committing.'
        },
        autoCommit: {
          type: 'boolean',
          description: 'Automatically commit level changes to the "deploy" branch (default: true).'
        },
        commitMessage: {
          type: 'string',
          description: 'Optional custom git commit message.'
        },
        push: {
          type: 'boolean',
          description: 'If true, also push the "deploy" branch to origin (default: false).'
        }
      },
      required: ['levelName', 'ops']
    }
  },
  {
    name: 'delete_level',
    description: 'Delete a level by levelName or id from js/builtinLevels.js and data/levels/, and commit onto the "deploy" branch by default.',
    inputSchema: {
      type: 'object',
      properties: {
        levelName: {
          type: 'string',
          description: 'Level name or id to delete.'
        },
        autoCommit: {
          type: 'boolean',
          description: 'Automatically commit deletion to the "deploy" branch (default: true).'
        },
        commitMessage: {
          type: 'string',
          description: 'Optional custom git commit message.'
        },
        push: {
          type: 'boolean',
          description: 'If true, also push the "deploy" branch to origin (default: false).'
        }
      },
      required: ['levelName']
    }
  },
  {
    name: 'publish_to_deploy',
    description: 'Commit any pending level changes onto the "deploy" branch and optionally push to origin/deploy.',
    inputSchema: {
      type: 'object',
      properties: {
        commitMessage: {
          type: 'string',
          description: 'Optional git commit message.'
        },
        push: {
          type: 'boolean',
          description: 'If true, push the "deploy" branch to origin (default: false).'
        }
      }
    }
  },
  {
    name: 'validate_level',
    description: 'Validate either a saved level (by levelName) or an unsaved draft level JSON object against Unity LevelData.Validate + CategoryLockDeadlock rules.',
    inputSchema: {
      type: 'object',
      properties: {
        levelName: {
          type: 'string',
          description: 'Saved levelName or id to validate (mutually exclusive with level).'
        },
        level: {
          type: 'object',
          description: 'Draft level JSON object to validate without saving.'
        }
      }
    }
  },
  {
    name: 'generate_level',
    description: 'Auto-generate a valid, solvable level by target difficulty (normal >95%, hard >65%, super_hard >40%), exact boxCount (= distinct categories, 1 box per category), optional specific categories, and optional trap config (dispensers, step locks, category locks). Any omitted parameter is chosen automatically. Saves & auto-commits to "deploy" branch by default.',
    inputSchema: {
      type: 'object',
      properties: {
        levelName: { type: 'string' },
        difficulty: { type: 'string', enum: ['normal', 'hard', 'super_hard'] },
        boxCount: { type: 'integer' },
        categories: { type: 'array', items: { type: 'string' } },
        boxCapacity: { description: 'Integer or [min, max] range.' },
        columns: { type: 'integer' },
        cabinetCount: { type: 'integer' },
        visibleBoxCount: { type: 'integer' },
        visibleRowsWhenFalling: { type: 'integer' },
        moveLimit: { type: 'integer' },
        traps: {
          type: 'object',
          properties: {
            dispenserCount: { type: 'integer' },
            dispenserItems: { type: 'integer' },
            stepLockCount: { type: 'integer' },
            lockSteps: { type: 'integer' },
            categoryLockCount: { type: 'integer' }
          }
        },
        strategy: { type: 'string', enum: ['human', 'smart', 'casual'] },
        trials: { type: 'integer', enum: [100, 300, 500] },
        autoOrderBoxes: { type: 'boolean' },
        save: { type: 'boolean' },
        overwrite: { type: 'boolean' },
        autoCommit: { type: 'boolean' },
        commitMessage: { type: 'string' },
        push: { type: 'boolean' }
      }
    }
  },
  {
    name: 'simulate_level',
    description: 'Run headless playtest bot trials (Smart Bot or Casual Bot) on a saved or draft level to check win rate, difficulty tier, deadlocks, avg moves, and buffer peak.',
    inputSchema: {
      type: 'object',
      properties: {
        levelName: { type: 'string' },
        level: { type: 'object' },
        strategy: { type: 'string', enum: ['human', 'smart', 'casual'] },
        trials: { type: 'integer' },
        holdingOpen: { type: 'integer' }
      }
    }
  },
  {
    name: 'export_level_json',
    description: 'Export a saved level to Unity-compatible JSON ("normalized" or "embedded") and optionally write it to a file inside the repo.',
    inputSchema: {
      type: 'object',
      properties: {
        levelName: {
          type: 'string',
          description: 'Saved levelName or id.'
        },
        format: {
          type: 'string',
          enum: ['normalized', 'embedded'],
          description: 'Export format (default "normalized").'
        },
        outputPath: {
          type: 'string',
          description: 'Optional relative path inside category-sort-level-design to write the JSON file (e.g. "data/levels/Level_20.json").'
        }
      },
      required: ['levelName']
    }
  }
];

async function handleToolCall(name, args = {}) {
  const categories = getCategories();

  switch (name) {
    case 'get_schema_and_rules': {
      const result = { ...RULES_DOC };
      if (args.includeCSharp) {
        result.csharpNormalized = generateCSharpStructs('normalized');
        result.csharpEmbedded = generateCSharpStructs('embedded');
      }
      return result;
    }

    case 'list_categories': {
      const catById = new Map(categories.map((c) => [c.id, c]));
      return {
        count: categories.length,
        categories: categories.map((c) => ({
          id: c.id,
          displayName: c.displayName,
          parentId: c.parentId || null,
          parent: c.parentId ? (catById.get(c.parentId)?.displayName || '') : '',
          guid: c.guid,
          spriteCount: c.itemSprites.length,
          itemSprites: c.itemSprites
        }))
      };
    }

    case 'list_levels': {
      const levels = loadAllLevels();
      return {
        count: levels.length,
        dataLevelsDir: DATA_LEVELS_DIR,
        levels: levels.map((lvl) => {
          const rep = validateLevel(lvl, categories);
          return {
            id: lvl.id,
            levelName: lvl.levelName,
            moveLimit: lvl.moveLimit,
            columns: lvl.columns,
            visibleBoxCount: lvl.visibleBoxCount,
            visibleRowsWhenFalling: lvl.visibleRowsWhenFalling || 0,
            cabinetCount: lvl.cabinets.length,
            dispenserCount: lvl.cabinets.filter((c) => c.kind === 1).length,
            boxCount: lvl.boxQueue.length,
            lockCount: (lvl.cabinetLocks || []).length,
            totalItems: rep.totalItems,
            validationStatus: rep.status,
            issueCount: rep.issues.length
          };
        })
      };
    }

    case 'get_level': {
      const levels = loadAllLevels();
      const idx = findLevelIndex(levels, args.levelName);
      if (idx === -1) throw new Error(`Level "${args.levelName}" not found.`);
      const lvl = levels[idx];
      const fmt = args.format === 'embedded' ? 'embedded' : 'normalized';
      return {
        level: exportLevelToJson(lvl, categories, fmt),
        validation: validateLevel(lvl, categories)
      };
    }

    case 'create_level': {
      const levels = loadAllLevels();
      const nextNum = String(levels.length + 1).padStart(2, '0');
      let newLevel = normalizeExternalLevelInput(args.level, categories, `Level_${nextNum}`);
      if (args.autoSyncBoxQueue && newLevel.boxQueue.length === 0) {
        newLevel = applyEditOps(newLevel, [{ op: 'sync_box_queue' }], categories);
      }

      const existingIdx = findLevelIndex(levels, newLevel.levelName);
      if (existingIdx !== -1 && !args.overwrite) {
        throw new Error(
          `Level "${newLevel.levelName}" already exists. Pass overwrite: true or use update_level.`
        );
      }

      if (existingIdx !== -1) {
        levels[existingIdx] = newLevel;
      } else {
        levels.push(newLevel);
      }

      const savedMeta = saveAllLevels(levels, categories);
      const gitResult =
        args.autoCommit === false
          ? { branch: DEPLOY_BRANCH, committed: false }
          : commitLevelsToDeployBranch({
              message:
                args.commitMessage ||
                `feat(levels): ${existingIdx !== -1 ? 'overwrite' : 'create'} ${newLevel.levelName}`,
              push: Boolean(args.push)
            });
      const validation = validateLevel(newLevel, categories);
      return {
        saved: true,
        ...savedMeta,
        git: gitResult,
        levelName: newLevel.levelName,
        validation,
        level: exportLevelToJson(newLevel, categories, 'normalized')
      };
    }

    case 'update_level': {
      const levels = loadAllLevels();
      const idx = findLevelIndex(levels, args.levelName);
      if (idx === -1) throw new Error(`Level "${args.levelName}" not found.`);
      const current = levels[idx];
      const merged = {
        ...exportLevelToJson(current, categories, 'normalized'),
        ...args.patch,
        id: current.id
      };
      const updated = normalizeExternalLevelInput(merged, categories, current.levelName);
      levels[idx] = updated;
      const savedMeta = saveAllLevels(levels, categories);
      const gitResult =
        args.autoCommit === false
          ? { branch: DEPLOY_BRANCH, committed: false }
          : commitLevelsToDeployBranch({
              message: args.commitMessage || `chore(levels): update ${updated.levelName}`,
              push: Boolean(args.push)
            });
      return {
        saved: true,
        ...savedMeta,
        git: gitResult,
        levelName: updated.levelName,
        validation: validateLevel(updated, categories),
        level: exportLevelToJson(updated, categories, 'normalized')
      };
    }

    case 'edit_level_ops': {
      const levels = loadAllLevels();
      const idx = findLevelIndex(levels, args.levelName);
      if (idx === -1) throw new Error(`Level "${args.levelName}" not found.`);
      const updated = applyEditOps(levels[idx], args.ops || [], categories);
      const validation = validateLevel(updated, categories);

      let gitResult = { branch: DEPLOY_BRANCH, committed: false };
      if (!args.dryRun) {
        levels[idx] = updated;
        saveAllLevels(levels, categories);
        if (args.autoCommit !== false) {
          gitResult = commitLevelsToDeployBranch({
            message:
              args.commitMessage ||
              `chore(levels): edit ${updated.levelName} (${(args.ops || []).length} ops)`,
            push: Boolean(args.push)
          });
        }
      }

      return {
        saved: !args.dryRun,
        git: gitResult,
        levelName: updated.levelName,
        appliedOps: (args.ops || []).length,
        validation,
        level: exportLevelToJson(updated, categories, 'normalized')
      };
    }

    case 'delete_level': {
      const levels = loadAllLevels();
      const idx = findLevelIndex(levels, args.levelName);
      if (idx === -1) throw new Error(`Level "${args.levelName}" not found.`);
      if (levels.length <= 1) throw new Error('Cannot delete the last remaining level.');
      const [removed] = levels.splice(idx, 1);
      const savedMeta = saveAllLevels(levels, categories);
      const gitResult =
        args.autoCommit === false
          ? { branch: DEPLOY_BRANCH, committed: false }
          : commitLevelsToDeployBranch({
              message: args.commitMessage || `chore(levels): delete ${removed.levelName}`,
              push: Boolean(args.push)
            });
      return {
        deleted: removed.levelName,
        remainingCount: savedMeta.count,
        git: gitResult
      };
    }

    case 'publish_to_deploy': {
      const levels = loadAllLevels();
      saveAllLevels(levels, categories);
      return commitLevelsToDeployBranch({
        message: args.commitMessage || 'chore(levels): publish levels to deploy',
        push: Boolean(args.push)
      });
    }

    case 'validate_level': {
      let target;
      if (args.level) {
        target = normalizeExternalLevelInput(args.level, categories, 'Draft');
      } else if (args.levelName) {
        const levels = loadAllLevels();
        const idx = findLevelIndex(levels, args.levelName);
        if (idx === -1) throw new Error(`Level "${args.levelName}" not found.`);
        target = levels[idx];
      } else {
        throw new Error('Provide either "levelName" or "level".');
      }
      return {
        levelName: target.levelName,
        validation: validateLevel(target, categories),
        solution: solveLevel(target, categories)
      };
    }

    case 'generate_level': {
      const levels = loadAllLevels();
      const nextNum = String(levels.length + 1).padStart(2, '0');
      const levelName = String(args.levelName || `Level_${nextNum}`).trim();
      const existingIdx = findLevelIndex(levels, levelName);
      if (args.save !== false && existingIdx !== -1 && !args.overwrite) {
        throw new Error(`Level "${levelName}" already exists. Pass overwrite: true or choose another levelName.`);
      }

      const genRes = await generateLevelBySpec(categories, {
        ...args,
        levelName
      });

      let gitResult = { branch: DEPLOY_BRANCH, committed: false };
      const shouldSave = args.save !== false;
      if (shouldSave) {
        if (existingIdx !== -1) levels[existingIdx] = genRes.level;
        else levels.push(genRes.level);
        saveAllLevels(levels, categories);
        if (args.autoCommit !== false) {
          gitResult = commitLevelsToDeployBranch({
            message:
              args.commitMessage ||
              `feat(levels): generate ${genRes.level.levelName} (${genRes.tier.label}, ${genRes.report.winRate}% winrate)`,
            push: Boolean(args.push)
          });
        }
      }

      return {
        saved: shouldSave,
        git: gitResult,
        matchedDifficulty: genRes.matched,
        solvable: genRes.solvable,
        testedCandidates: genRes.testedCandidates,
        targetDifficulty: genRes.tier.label,
        evaluation: genRes.report,
        validation: validateLevel(genRes.level, categories),
        level: exportLevelToJson(genRes.level, categories, 'normalized')
      };
    }

    case 'simulate_level': {
      let target;
      if (args.level) {
        target = normalizeExternalLevelInput(args.level, categories, 'Draft');
      } else if (args.levelName) {
        const levels = loadAllLevels();
        const idx = findLevelIndex(levels, args.levelName);
        if (idx === -1) throw new Error(`Level "${args.levelName}" not found.`);
        target = levels[idx];
      } else {
        throw new Error('Provide either "levelName" or "level".');
      }
      return evaluateLevelWinrate(target, categories, {
        trials: args.trials ?? 100,
        strategy: args.strategy || 'human',
        holdingOpen: args.holdingOpen ?? 3
      });
    }

    case 'export_level_json': {
      const levels = loadAllLevels();
      const idx = findLevelIndex(levels, args.levelName);
      if (idx === -1) throw new Error(`Level "${args.levelName}" not found.`);
      const fmt = args.format === 'embedded' ? 'embedded' : 'normalized';
      const exported = exportLevelToJson(levels[idx], categories, fmt);

      let writtenTo = null;
      if (args.outputPath) {
        const abs = path.resolve(REPO_ROOT, args.outputPath);
        if (!abs.startsWith(REPO_ROOT)) {
          throw new Error('outputPath must stay inside the category-sort-level-design directory.');
        }
        fs.mkdirSync(path.dirname(abs), { recursive: true });
        fs.writeFileSync(abs, JSON.stringify(exported, null, 2) + '\n', 'utf8');
        writtenTo = abs;
      }

      return {
        levelName: levels[idx].levelName,
        format: fmt,
        writtenTo,
        json: exported
      };
    }

    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + '\n');
}

async function handleMessage(msg) {
  if (!msg || typeof msg !== 'object') return;
  const { id, method, params } = msg;

  // Notifications have no id and expect no response
  if (id === undefined || id === null) {
    return;
  }

  try {
    if (method === 'initialize') {
      const clientVersion = params?.protocolVersion || SUPPORTED_PROTOCOL_VERSION;
      send({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: clientVersion,
          capabilities: {
            tools: {}
          },
          serverInfo: SERVER_INFO
        }
      });
      return;
    }

    if (method === 'ping') {
      send({ jsonrpc: '2.0', id, result: {} });
      return;
    }

    if (method === 'tools/list') {
      send({
        jsonrpc: '2.0',
        id,
        result: { tools: TOOLS }
      });
      return;
    }

    if (method === 'tools/call') {
      const toolName = params?.name;
      const toolArgs = params?.arguments || {};
      try {
        const data = await handleToolCall(toolName, toolArgs);
        send({
          jsonrpc: '2.0',
          id,
          result: {
            content: [
              {
                type: 'text',
                text: JSON.stringify(data, null, 2)
              }
            ]
          }
        });
      } catch (toolErr) {
        send({
          jsonrpc: '2.0',
          id,
          result: {
            isError: true,
            content: [
              {
                type: 'text',
                text: `Error in ${toolName}: ${toolErr.message}`
              }
            ]
          }
        });
      }
      return;
    }

    send({
      jsonrpc: '2.0',
      id,
      error: {
        code: -32601,
        message: `Method not found: ${method}`
      }
    });
  } catch (err) {
    send({
      jsonrpc: '2.0',
      id,
      error: {
        code: -32603,
        message: err.message || 'Internal server error'
      }
    });
  }
}

const rl = readline.createInterface({
  input: process.stdin,
  terminal: false
});

rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  try {
    const msg = JSON.parse(trimmed);
    handleMessage(msg);
  } catch (err) {
    process.stderr.write(`[category-sort-mcp] Failed to parse JSON-RPC line: ${err.message}\n`);
  }
});
