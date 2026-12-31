import {
  CABINET_KIND,
  DISPENSER_SLOT,
  DEFAULT_COLORS,
  uid,
  createDefaultCategories,
  applyCategoryRevision,
  dropRemovedGroups,
  CATEGORY_REVISION,
  createDefaultLevels,
  getBuiltinLevelsUpdatedAt,
  hydrateCategoryPreviews,
  normalizeLevel,
  createBlankLevel,
  exportLevelToJson,
  importLevelFromJson,
  exportCategoriesCatalog,
  importCategoriesCatalog,
  getCategoryChildren,
  parseUnityAsset,
  generateCSharpStructs
} from './schema.js';
import {
  validateLevel,
  syncBoxQueueWithItems,
  shuffleBoardItems,
  autoFillBalancedLevel
} from './validator.js';
import { PlaytestSession } from './playtest.js?v=7';
import {
  evaluateLevelWinrate,
  smartAutoFillLevel
} from './botEvaluator.js?v=6';
import { mergeCloudLevels, listUnsynced, levelFingerprint, fingerprintAll } from './cloudSync.js';
import { difficultyLabel, difficultyOfWinRate, suggestMoveLimit } from './difficulty.js';
import { createZip } from './zipWriter.js';

const STORAGE_KEY = 'category_sort_editor_state_v4';
const CLOUD_CONFIG_KEY = 'category_sort_cloud_config_v1';
const DEFAULT_WORKER_URL = 'https://category-sort-level-mcp.catesort.workers.dev';
const VERSION_HISTORY_KEY = 'category_sort_history_v1';
const STALE_READ_WINDOW_MS = 60000;
const MAX_HISTORY = 40;
const MAX_VERSION_SNAPSHOTS = 15;

let cloudConfig = { workerUrl: '', apiKey: '' };
let lastCloudUpdatedAt = null;
let cloudPollTimer = null;
let cloudSyncQueued = false;
let cloudQueue = Promise.resolve();
let cloudStatus = 'checking'; // checking | ok | auth | offline
let cloudChecksConflicts = false; // the deployed Worker rejects stale saves by itself
let cloudBase = {}; // level id -> fingerprint of the cloud version it was last in step with
let cloudConflictIds = new Set();
let cloudCopies = new Map(); // level id -> cloud version of a conflicting level
let storedCloudUpdatedAt = '';
let lastPush = { at: 0, updatedAt: '' };
let clipboardSlotItems = null;
let canvasZoom = 1;
let lastSavedAt = null;
let autoFillState = {
  difficulty: 'normal',
  trials: 100,
  candidateResult: null,
  running: false
};

// Application State
let state = {
  categories: [],
  levels: [],
  activeLevelId: null,
  brush: { categoryId: null, spriteIndex: 0 },
  toolMode: 'inspect', // paint | stack | inspect
  selectedSlot: null, // { cabIdx, slotIdx }
  jsonFormat: 'embedded', // embedded | normalized
  jsonTab: 'json' // json | csharp
};

let undoStack = [];
let redoStack = [];
let workingLevel = null;
let editingCategoryId = null;
let editingCategoryDraft = null;
let dragPayload = null;
let paletteDragPayload = null;
let boxDragIdx = null;
let cabDragCellIdx = null;
let playtestSession = null;
const openCategoryIds = new Set();
const MAX_AUTO_OPEN_CATEGORIES = 4;
const SOLVE_DELAY_MS = 250;
let solverWorker = null;
let solverRequestId = 0;
const solverRequests = new Map();
let solveTimer = null;
let solvedKey = null;
let benchmarkRun = 0;

// DOM References
const els = {
  workspace: document.querySelector('.workspace'),
  btnToggleLeft: document.getElementById('btnToggleLeft'),
  btnToggleRight: document.getElementById('btnToggleRight'),
  btnVersionHistory: document.getElementById('btnVersionHistory'),
  btnShortcutsHelp: document.getElementById('btnShortcutsHelp'),
  levelSelect: document.getElementById('levelSelect'),
  levelNameInput: document.getElementById('levelNameInput'),
  btnNewLevel: document.getElementById('btnNewLevel'),
  btnDuplicateLevel: document.getElementById('btnDuplicateLevel'),
  btnDeleteLevel: document.getElementById('btnDeleteLevel'),
  btnCloudSync: document.getElementById('btnCloudSync'),
  btnSaveLevel: document.getElementById('btnSaveLevel'),
  btnDiscardLevel: document.getElementById('btnDiscardLevel'),
  btnUndo: document.getElementById('btnUndo'),
  btnRedo: document.getElementById('btnRedo'),
  btnPlaytest: document.getElementById('btnPlaytest'),
  btnImportFile: document.getElementById('btnImportFile'),
  fileImportInput: document.getElementById('fileImportInput'),
  btnJsonPreview: document.getElementById('btnJsonPreview'),
  btnExportJson: document.getElementById('btnExportJson'),
  btnExportAll: document.getElementById('btnExportAll'),
  fileMenu: document.getElementById('fileMenu'),

  btnAddCategory: document.getElementById('btnAddCategory'),
  btnAddParentGroup: document.getElementById('btnAddParentGroup'),
  btnExportCategoriesJson: document.getElementById('btnExportCategoriesJson'),
  toolModeControl: document.getElementById('toolModeControl'),
  activeBrushCard: document.getElementById('activeBrushCard'),
  categorySearchInput: document.getElementById('categorySearchInput'),
  categoryList: document.getElementById('categoryList'),
  onlyUsedCategories: document.getElementById('onlyUsedCategories'),

  inputDifficulty: document.getElementById('inputDifficulty'),
  inputMoveLimit: document.getElementById('inputMoveLimit'),
  inputColumns: document.getElementById('inputColumns'),
  inputVisibleBoxes: document.getElementById('inputVisibleBoxes'),
  inputFallingRows: document.getElementById('inputFallingRows'),
  btnAddCabinet: document.getElementById('btnAddCabinet'),
  btnAddEmptyCell: document.getElementById('btnAddEmptyCell'),
  btnGenerateLevel: document.getElementById('btnGenerateLevel'),
  btnShuffleBoard: document.getElementById('btnShuffleBoard'),
  btnClearBoard: document.getElementById('btnClearBoard'),

  boxQueueSummary: document.getElementById('boxQueueSummary'),
  btnAutoSyncBoxes: document.getElementById('btnAutoSyncBoxes'),
  btnAddBox: document.getElementById('btnAddBox'),
  boxQueueTrack: document.getElementById('boxQueueTrack'),

  cabinetSummary: document.getElementById('cabinetSummary'),
  btnZoomOut: document.getElementById('btnZoomOut'),
  btnZoomIn: document.getElementById('btnZoomIn'),
  btnZoomReset: document.getElementById('btnZoomReset'),
  zoomLabel: document.getElementById('zoomLabel'),
  selectionToolbar: document.getElementById('selectionToolbar'),
  selectionToolbarLabel: document.getElementById('selectionToolbarLabel'),
  btnCtxCopySlot: document.getElementById('btnCtxCopySlot'),
  btnCtxPasteSlot: document.getElementById('btnCtxPasteSlot'),
  btnCtxDupCab: document.getElementById('btnCtxDupCab'),
  btnCtxClearSlot: document.getElementById('btnCtxClearSlot'),
  btnCtxDeselect: document.getElementById('btnCtxDeselect'),
  cabinetGrid: document.getElementById('cabinetGrid'),

  inspectorSlotLabel: document.getElementById('inspectorSlotLabel'),
  slotInspectorBody: document.getElementById('slotInspectorBody'),
  validationBadge: document.getElementById('validationBadge'),
  balanceTable: document.getElementById('balanceTable'),
  validationList: document.getElementById('validationList'),
  solverResult: document.getElementById('solverResult'),
  btnSuggestMoves: document.getElementById('btnSuggestMoves'),
  moveSuggestion: document.getElementById('moveSuggestion'),

  // Bot Winrate panel & Benchmark modal
  winrateDiffBadge: document.getElementById('winrateDiffBadge'),
  botStrategySelect: document.getElementById('botStrategySelect'),
  botTrialsInput: document.getElementById('botTrialsInput'),
  botVisualErrors: document.getElementById('botVisualErrors'),
  botVisualErrorsWrap: document.getElementById('botVisualErrorsWrap'),
  btnRunWinrate: document.getElementById('btnRunWinrate'),
  winrateResultCard: document.getElementById('winrateResultCard'),
  btnBenchmarkAll: document.getElementById('btnBenchmarkAll'),
  benchmarkModal: document.getElementById('benchmarkModal'),
  benchmarkSummaryLabel: document.getElementById('benchmarkSummaryLabel'),
  btnRerunBenchmark: document.getElementById('btnRerunBenchmark'),
  benchmarkTableBody: document.getElementById('benchmarkTableBody'),

  // Category modal
  categoryModal: document.getElementById('categoryModal'),
  categoryModalTitle: document.getElementById('categoryModalTitle'),
  catDisplayName: document.getElementById('catDisplayName'),
  catColor: document.getElementById('catColor'),
  catParentSelect: document.getElementById('catParentSelect'),
  catParentHint: document.getElementById('catParentHint'),
  catChildrenGroup: document.getElementById('catChildrenGroup'),
  catChildrenSearch: document.getElementById('catChildrenSearch'),
  catChildrenList: document.getElementById('catChildrenList'),
  btnAddSprite: document.getElementById('btnAddSprite'),
  btnUploadSprites: document.getElementById('btnUploadSprites'),
  spriteImageInput: document.getElementById('spriteImageInput'),
  spriteEditorList: document.getElementById('spriteEditorList'),
  btnDeleteCategoryModal: document.getElementById('btnDeleteCategoryModal'),
  btnSaveCategory: document.getElementById('btnSaveCategory'),

  // JSON modal
  jsonModal: document.getElementById('jsonModal'),
  jsonTabControl: document.getElementById('jsonTabControl'),
  jsonFormatOptions: document.getElementById('jsonFormatOptions'),
  jsonFormatSelect: document.getElementById('jsonFormatSelect'),
  jsonPreviewCode: document.getElementById('jsonPreviewCode'),
  btnCopyCode: document.getElementById('btnCopyCode'),
  btnDownloadJsonModal: document.getElementById('btnDownloadJsonModal'),

  // Playtest modal
  playtestModal: document.getElementById('playtestModal'),
  playtestVersionBadge: document.getElementById('playtestVersionBadge'),
  playtestStatusBadge: document.getElementById('playtestStatusBadge'),
  playtestMoves: document.getElementById('playtestMoves'),
  playtestRemaining: document.getElementById('playtestRemaining'),
  playtestCompleted: document.getElementById('playtestCompleted'),
  btnAutoplayPlaytest: document.getElementById('btnAutoplayPlaytest'),
  btnRestartPlaytest: document.getElementById('btnRestartPlaytest'),
  playtestBoxes: document.getElementById('playtestBoxes'),
  playtestBuffer: document.getElementById('playtestBuffer'),
  playtestMessage: document.getElementById('playtestMessage'),
  playtestCabinets: document.getElementById('playtestCabinets'),

  // Cloud Sync modal
  cloudModal: document.getElementById('cloudModal'),
  cloudWorkerUrl: document.getElementById('cloudWorkerUrl'),
  cloudApiKey: document.getElementById('cloudApiKey'),
  cloudPendingBox: document.getElementById('cloudPendingBox'),
  conflictModal: document.getElementById('conflictModal'),
  conflictBody: document.getElementById('conflictBody'),
  btnConflictUseMine: document.getElementById('btnConflictUseMine'),
  btnConflictUseCloud: document.getElementById('btnConflictUseCloud'),
  btnDisconnectCloud: document.getElementById('btnDisconnectCloud'),
  btnSaveCloudConfig: document.getElementById('btnSaveCloudConfig'),

  // Shortcuts & History modals
  shortcutsModal: document.getElementById('shortcutsModal'),
  historyModal: document.getElementById('historyModal'),
  historyModalTitle: document.getElementById('historyModalTitle'),
  historyList: document.getElementById('historyList'),

  // Smart Auto-Fill modal
  autoFillModal: document.getElementById('autoFillModal'),
  autoFillTierGroup: document.getElementById('autoFillTierGroup'),
  autoFillBotSelect: document.getElementById('autoFillBotSelect'),
  autoFillTrialsGroup: document.getElementById('autoFillTrialsGroup'),
  autoFillDispenserCount: document.getElementById('autoFillDispenserCount'),
  autoFillDispenserItems: document.getElementById('autoFillDispenserItems'),
  autoFillStepLocks: document.getElementById('autoFillStepLocks'),
  autoFillLockSteps: document.getElementById('autoFillLockSteps'),
  autoFillCatLocks: document.getElementById('autoFillCatLocks'),
  autoFillOrderBoxes: document.getElementById('autoFillOrderBoxes'),
  autoFillVisualErrors: document.getElementById('autoFillVisualErrors'),
  autoFillVisualErrorsWrap: document.getElementById('autoFillVisualErrorsWrap'),
  autoFillResultBox: document.getElementById('autoFillResultBox'),
  btnAutoFillRun: document.getElementById('btnAutoFillRun'),
  btnAutoFillApply: document.getElementById('btnAutoFillApply'),

  toastContainer: document.getElementById('toastContainer')
};

// Helpers
function getSavedActiveLevel() {
  return state.levels.find((l) => l.id === state.activeLevelId) || state.levels[0];
}

function getActiveLevel() {
  if (!workingLevel) {
    workingLevel = cloneData(getSavedActiveLevel());
  }
  return workingLevel;
}

function isLevelDirty() {
  const saved = getSavedActiveLevel();
  if (!workingLevel || !saved) return false;
  return JSON.stringify(workingLevel) !== JSON.stringify(saved);
}

function loadWorkingLevelFromSaved() {
  workingLevel = cloneData(getSavedActiveLevel());
  undoStack = [];
  redoStack = [];
}

function confirmDiscardIfDirty() {
  if (!isLevelDirty()) return true;
  const saved = getSavedActiveLevel();
  return confirm(`You have unsaved changes in "${saved?.levelName || 'this level'}". Discard them?`);
}

function updateSaveButtons() {
  const dirty = isLevelDirty();
  if (els.btnSaveLevel) {
    els.btnSaveLevel.disabled = !dirty;
    els.btnSaveLevel.classList.toggle('is-dirty', dirty);
    els.btnSaveLevel.textContent = dirty ? '● Unsaved · Save' : '✓ Saved';
    els.btnSaveLevel.title = dirty
      ? 'You have unsaved changes — click or press Ctrl+S to save'
      : lastSavedAt
        ? `All changes saved (last saved ${new Date(lastSavedAt).toLocaleTimeString()})`
        : 'All changes saved';
  }
  if (els.btnDiscardLevel) {
    els.btnDiscardLevel.disabled = !dirty;
  }
  const saved = getSavedActiveLevel();
  const opt = saved && els.levelSelect?.querySelector(`option[value="${saved.id}"]`);
  if (opt) {
    opt.textContent = dirty ? `● ${saved.levelName}` : saved.levelName;
  }
}

function recordVersionSnapshot(levelObj, source = 'Manual Save') {
  try {
    const raw = localStorage.getItem(VERSION_HISTORY_KEY);
    const store = raw ? JSON.parse(raw) : {};
    const list = Array.isArray(store[levelObj.id]) ? store[levelObj.id] : [];
    const totalItems = levelObj.cabinets.reduce(
      (s, c) => s + c.slots.reduce((s2, sl) => s2 + sl.items.filter((i) => i.categoryId != null).length, 0),
      0
    );
    list.unshift({
      savedAt: new Date().toISOString(),
      source,
      levelName: levelObj.levelName,
      cabinets: levelObj.cabinets.length,
      totalItems,
      moveLimit: levelObj.moveLimit,
      snapshot: cloneData(levelObj)
    });
    store[levelObj.id] = list.slice(0, MAX_VERSION_SNAPSHOTS);
    localStorage.setItem(VERSION_HISTORY_KEY, JSON.stringify(store));
  } catch {
    // ignore storage quota errors
  }
}

function getVersionSnapshots(levelId) {
  try {
    const raw = localStorage.getItem(VERSION_HISTORY_KEY);
    const store = raw ? JSON.parse(raw) : {};
    return Array.isArray(store[levelId]) ? store[levelId] : [];
  } catch {
    return [];
  }
}

function openHistoryModal() {
  const level = getSavedActiveLevel();
  if (!level) return;
  els.historyModalTitle.textContent = `Version History — ${level.levelName}`;
  const list = getVersionSnapshots(level.id);
  els.historyList.innerHTML = '';

  if (list.length === 0) {
    els.historyList.innerHTML =
      '<p class="empty-hint">No saved snapshots yet for this level. Snapshots are created automatically each time you click <strong>Save</strong>.</p>';
  } else {
    list.forEach((entry, idx) => {
      const row = document.createElement('div');
      row.className = 'history-row';
      const timeStr = new Date(entry.savedAt).toLocaleString();
      row.innerHTML = `
        <div class="history-meta">
          <span class="history-time">${idx === 0 ? 'Latest · ' : ''}${escapeHtml(timeStr)}</span>
          <span class="history-sub">${escapeHtml(entry.source)} · ${entry.cabinets} cab · ${entry.totalItems} items · moveLimit ${entry.moveLimit}</span>
        </div>
        <button type="button" class="btn btn-secondary btn-xs btn-restore-ver">Restore</button>
      `;
      row.querySelector('.btn-restore-ver').addEventListener('click', () => {
        if (!confirm(`Restore snapshot from ${timeStr} into your working draft? (Click Save afterward to apply)`)) {
          return;
        }
        pushHistory();
        workingLevel = { ...normalizeLevel(cloneData(entry.snapshot)), id: level.id };
        state.selectedSlot = null;
        els.historyModal.classList.add('hidden');
        renderAll();
        toast('Restored snapshot into draft — click Save to apply', 'ok');
      });
      els.historyList.appendChild(row);
    });
  }

  els.historyModal.classList.remove('hidden');
}

function loadCloudConfig() {
  try {
    const raw = localStorage.getItem(CLOUD_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      cloudConfig = {
        workerUrl: String(parsed.workerUrl || DEFAULT_WORKER_URL).trim().replace(/\/+$/, ''),
        apiKey: String(parsed.apiKey || '').trim()
      };
    } else {
      cloudConfig = { workerUrl: DEFAULT_WORKER_URL, apiKey: '' };
    }
  } catch {
    cloudConfig = { workerUrl: DEFAULT_WORKER_URL, apiKey: '' };
  }

  // Allow 1-click team invite URL: ?key=<API_KEY>&worker=<OPTIONAL_URL>
  try {
    const params = new URLSearchParams(window.location.search);
    const urlKey = params.get('key');
    const urlWorker = params.get('worker');
    if (urlKey !== null || urlWorker !== null) {
      if (urlWorker) cloudConfig.workerUrl = urlWorker.trim().replace(/\/+$/, '');
      if (urlKey !== null) cloudConfig.apiKey = urlKey.trim();
      saveCloudConfig();
      params.delete('key');
      params.delete('worker');
      const cleanQuery = params.toString();
      const cleanUrl = window.location.pathname + (cleanQuery ? `?${cleanQuery}` : '') + window.location.hash;
      window.history.replaceState({}, '', cleanUrl);
    }
  } catch {
    // ignore URL parse errors
  }

  updateCloudButton();
}

function saveCloudConfig() {
  try {
    localStorage.setItem(CLOUD_CONFIG_KEY, JSON.stringify(cloudConfig));
  } catch {
    // ignore
  }
  updateCloudButton();
}

const CLOUD_STATUS = {
  off: { text: '☁ Local only', cls: '', title: 'Not connected: levels are kept in this browser only' },
  checking: { text: '☁ Checking…', cls: '', title: 'Reading levels from the cloud' },
  ok: { text: '☁ Synced', cls: 'btn-cloud-connected', title: 'Every saved level matches the cloud' },
  auth: { text: '☁ API key needed', cls: 'btn-cloud-error', title: 'The cloud refused the API key: nothing is being synced' },
  offline: { text: '☁ Cloud unreachable', cls: 'btn-cloud-error', title: 'Could not reach the cloud: nothing is being synced' }
};

function getUnsynced() {
  return listUnsynced(state.levels, cloudBase);
}

function updateCloudButton() {
  if (!els.btnCloudSync) return;
  const status = CLOUD_STATUS[cloudConfig.workerUrl ? cloudStatus : 'off'];
  let { text, cls, title } = status;
  if (cloudConfig.workerUrl && cloudStatus === 'ok') {
    const unsynced = getUnsynced();
    const count = unsynced.changed.length + unsynced.deletedIds.length;
    if (cloudConflictIds.size > 0) {
      text = `☁ ${cloudConflictIds.size} conflict${cloudConflictIds.size > 1 ? 's' : ''}`;
      cls = 'btn-cloud-error';
      title = 'A level was changed here and in the cloud: click to choose which version to keep';
    } else if (count > 0) {
      text = `☁ ${count} not on cloud`;
      cls = 'btn-cloud-pending';
      title = 'Saved in this browser only: click to push';
    }
  }
  els.btnCloudSync.className = `btn btn-ghost btn-sm ${cls}`;
  els.btnCloudSync.textContent = text;
  els.btnCloudSync.title = title;
}

function setCloudStatus(status) {
  cloudStatus = status;
  updateCloudButton();
}

function cloudHeaders(extra = {}) {
  const h = { ...extra };
  if (cloudConfig.apiKey) {
    h.Authorization = `Bearer ${cloudConfig.apiKey}`;
  }
  return h;
}

// Reads and writes run one at a time, so a poll never merges a copy older than our own push
function enqueueCloud(task) {
  const run = cloudQueue.then(task, task);
  cloudQueue = run.catch(() => {});
  return run;
}

async function cloudRequest(path, options = {}) {
  let res;
  try {
    res = await fetch(`${cloudConfig.workerUrl}${path}`, {
      cache: 'no-store',
      ...options,
      headers: cloudHeaders(options.headers)
    });
  } catch (err) {
    setCloudStatus('offline');
    throw err;
  }
  if (res.status === 401) {
    setCloudStatus('auth');
    const err = new Error('Missing or invalid API Key — enter API Key in ☁ Cloud to commit.');
    err.code = 401;
    throw err;
  }
  const text = await res.text();
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {
    // Not JSON: reported below
  }
  if (res.status === 409) {
    const err = new Error('Changed in the cloud since your last sync');
    err.code = 409;
    err.cloudLevel = body?.level ? normalizeLevel(body.level) : null;
    throw err;
  }
  if (!res.ok || !body) {
    if (res.status >= 500) setCloudStatus('offline');
    const err = new Error(body?.error || text.slice(0, 200) || `HTTP ${res.status}`);
    err.code = res.status;
    throw err;
  }
  return body;
}

async function fetchCloudLevels() {
  const data = await cloudRequest('/api/levels');
  if (!Array.isArray(data.levels) || !data.levels.length) {
    setCloudStatus('offline');
    throw new Error('Empty levels response from Worker');
  }
  cloudChecksConflicts = data.checksConflicts === true;
  data.levels = data.levels.map(normalizeLevel);
  return data;
}

function mergeIncomingLevels(incomingLevels) {
  const activeId = state.activeLevelId;
  const savedBefore = JSON.stringify(getSavedActiveLevel());
  const merged = mergeCloudLevels({
    localLevels: state.levels,
    incomingLevels,
    base: cloudBase,
    heldId: isLevelDirty() ? activeId : null
  });
  const before = fingerprintAll(state.levels);
  const after = fingerprintAll(merged.levels);
  const changedCount = new Set(
    [...Object.keys(before), ...Object.keys(after)].filter((id) => before[id] !== after[id])
  ).size;

  state.levels = merged.levels;
  cloudBase = merged.base;
  if (!state.levels.some((l) => l.id === activeId)) state.activeLevelId = state.levels[0].id;
  // Undo history and selection survive as long as the open level itself did not change
  const isActiveUntouched =
    state.activeLevelId === activeId && JSON.stringify(getSavedActiveLevel()) === savedBefore;
  if (!isActiveUntouched) {
    state.selectedSlot = null;
    loadWorkingLevelFromSaved();
  }
  return { changedCount, isActiveUntouched, conflictIds: merged.conflictIds };
}

function syncLevelsFromCloud(silent = false) {
  if (!cloudConfig.workerUrl) return Promise.resolve(false);
  if (silent && cloudSyncQueued) return Promise.resolve(false);
  cloudSyncQueued = true;
  return enqueueCloud(() => runCloudSync(silent)).finally(() => {
    cloudSyncQueued = false;
  });
}

async function runCloudSync(silent) {
  if (!cloudConfig.workerUrl) return false;
  try {
    const data = await fetchCloudLevels();
    const incomingUpdatedAt = data.updatedAt || JSON.stringify(data.levels.map((l) => l.id));
    // Right after a push the cloud may still answer with the copy from before it
    const isStaleRead =
      Date.now() - lastPush.at < STALE_READ_WINDOW_MS && data.updatedAt && data.updatedAt < lastPush.updatedAt;
    if (isStaleRead) return false;
    if (silent && incomingUpdatedAt === lastCloudUpdatedAt && cloudConflictIds.size === 0) {
      setCloudStatus('ok');
      return false;
    }

    const isFirstSync = lastCloudUpdatedAt === null;
    const knownConflicts = cloudConflictIds;
    lastCloudUpdatedAt = incomingUpdatedAt;
    const { changedCount, isActiveUntouched, conflictIds } = mergeIncomingLevels(data.levels);
    cloudConflictIds = new Set(conflictIds);
    cloudCopies = new Map(data.levels.filter((l) => cloudConflictIds.has(l.id)).map((l) => [l.id, l]));
    persistSavedState();
    setCloudStatus('ok');
    if (isActiveUntouched) renderTopbar();
    else renderAll();

    const newConflicts = conflictIds.filter((id) => !knownConflicts.has(id));
    if (newConflicts.length > 0) {
      const names = newConflicts.map((id) => state.levels.find((l) => l.id === id)?.levelName).join(', ');
      toast(`⚠ Changed both here and in the cloud: ${names}. Your version is kept.`, 'err');
    } else if (!silent || (changedCount > 0 && !isFirstSync)) {
      toast(`☁ Up to date with "${data.branch || 'deploy'}" (${changedCount} level(s) updated)`, 'ok');
    }
    return true;
  } catch (err) {
    if (!silent) toast(`Cloud sync failed: ${err.message}`, 'err');
    return false;
  }
}

function startCloudPolling() {
  stopCloudPolling();
  if (!cloudConfig.workerUrl) return;
  cloudPollTimer = setInterval(() => {
    if (document.visibilityState === 'visible') {
      syncLevelsFromCloud(true);
    }
  }, 10000);
}

function stopCloudPolling() {
  if (cloudPollTimer) {
    clearInterval(cloudPollTimer);
    cloudPollTimer = null;
  }
}

function markConflict(levelId, cloudLevel) {
  cloudConflictIds.add(levelId);
  if (cloudLevel) cloudCopies.set(levelId, cloudLevel);
  else cloudCopies.delete(levelId);
  updateCloudButton();
}

function clearConflict(levelId) {
  cloudConflictIds.delete(levelId);
  cloudCopies.delete(levelId);
}

// A Worker deployed before conflict checks existed overwrites blindly, so look first
async function assertCloudUnchanged(levelId) {
  if (cloudChecksConflicts) return;
  const data = await fetchCloudLevels();
  if (cloudChecksConflicts) return;
  const inCloud = data.levels.find((l) => l.id === levelId);
  const cloudPrint = inCloud ? levelFingerprint(inCloud) : null;
  const basePrint = cloudBase[levelId] ?? null;
  const isAlreadyThere = cloudPrint === levelFingerprint(state.levels.find((l) => l.id === levelId) || {});
  if (cloudPrint === basePrint || isAlreadyThere) return;
  if (!inCloud && basePrint) return;
  const err = new Error('Changed in the cloud since your last sync');
  err.code = 409;
  err.cloudLevel = inCloud;
  throw err;
}

function rememberPush(git) {
  lastPush = { at: Date.now(), updatedAt: git?.updatedAt || '' };
}

function pushLevelToCloud(levelId, commitMessage) {
  if (!cloudConfig.workerUrl) return Promise.resolve(null);
  return enqueueCloud(async () => {
    const level = state.levels.find((l) => l.id === levelId);
    if (!level) return null;
    try {
      await assertCloudUnchanged(levelId);
      const sentPrint = levelFingerprint(level);
      const res = await cloudRequest(`/api/levels/${encodeURIComponent(levelId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ level, commitMessage, baseFingerprint: cloudBase[levelId] ?? null })
      });
      rememberPush(res.git);
      const storedPrint = res.level ? levelFingerprint(normalizeLevel(res.level)) : sentPrint;
      cloudBase[levelId] = storedPrint;
      clearConflict(levelId);
      persistSavedState();
      setCloudStatus('ok');
      return { ...res, isStoredAsSent: storedPrint === sentPrint };
    } catch (err) {
      if (err.code === 409) markConflict(levelId, err.cloudLevel);
      throw err;
    }
  });
}

function deleteLevelFromCloud(levelId) {
  if (!cloudConfig.workerUrl || !cloudBase[levelId]) return Promise.resolve(null);
  return enqueueCloud(async () => {
    await assertCloudUnchanged(levelId);
    let res = null;
    try {
      res = await cloudRequest(
        `/api/levels/${encodeURIComponent(levelId)}?baseFingerprint=${encodeURIComponent(cloudBase[levelId])}`,
        { method: 'DELETE' }
      );
    } catch (err) {
      if (err.code !== 404) throw err;
    }
    rememberPush(res?.git);
    delete cloudBase[levelId];
    persistSavedState();
    setCloudStatus('ok');
    return res;
  });
}

function openCloudModal() {
  els.cloudWorkerUrl.value = cloudConfig.workerUrl || DEFAULT_WORKER_URL;
  els.cloudApiKey.value = cloudConfig.apiKey;
  els.btnDisconnectCloud.style.display = cloudConfig.workerUrl ? '' : 'none';
  renderCloudPending();
  els.cloudModal.classList.remove('hidden');
}

function renderCloudPending() {
  const box = els.cloudPendingBox;
  if (!box) return;
  const { changed, deletedIds } = cloudConfig.workerUrl ? getUnsynced() : { changed: [], deletedIds: [] };
  const pending = changed.filter((l) => !cloudConflictIds.has(l.id));
  const conflicts = state.levels.filter((l) => cloudConflictIds.has(l.id));
  box.innerHTML = '';
  conflicts.forEach((level) => {
    const row = document.createElement('div');
    row.className = 'val-item err cloud-pending-row';
    row.innerHTML = `<span><strong>${escapeHtml(level.levelName)}</strong> changed here and in the cloud</span>
      <button type="button" class="btn btn-secondary btn-xs">Choose version…</button>`;
    row.querySelector('button').addEventListener('click', () => openConflictModal(level.id));
    box.appendChild(row);
  });
  if (pending.length + deletedIds.length === 0) return;
  const parts = [];
  if (pending.length) parts.push(`Saved in this browser only: ${pending.map((l) => l.levelName).join(', ')}`);
  if (deletedIds.length) parts.push(`${deletedIds.length} level(s) deleted here but still in the cloud`);
  const row = document.createElement('div');
  row.className = 'val-item warn cloud-pending-row';
  row.innerHTML = `<span>${escapeHtml(parts.join(' · '))}</span>
    <button type="button" class="btn btn-primary btn-xs">Push all</button>`;
  row.querySelector('button').addEventListener('click', pushAllPending);
  box.appendChild(row);
}

async function pushAllPending() {
  const { changed, deletedIds } = getUnsynced();
  const pending = changed.filter((l) => !cloudConflictIds.has(l.id));
  let done = 0;
  try {
    for (const level of pending) {
      try {
        const res = await pushLevelToCloud(level.id, `chore(levels): save ${level.levelName} via Web Editor`);
        if (res?.isStoredAsSent) done++;
        else warnOutdatedWorker();
      } catch (err) {
        if (err.code !== 409) throw err;
      }
      renderCloudPending();
    }
    for (const id of deletedIds) {
      try {
        await deleteLevelFromCloud(id);
        done++;
      } catch (err) {
        if (err.code !== 409) throw err;
        restoreCloudLevel(id, err.cloudLevel);
      }
    }
    toast(`Pushed ${done} change(s) → deploy`, 'ok');
  } catch (err) {
    toast(`Pushed ${done} change(s), then failed: ${err.message}`, 'err');
  }
  updateCloudButton();
  renderCloudPending();
}

function warnOutdatedWorker() {
  toast('The cloud did not store every field (difficulty). The Worker needs to be redeployed.', 'err');
}

// Deleted here, but someone changed it meanwhile: their work wins over the deletion
function restoreCloudLevel(levelId, cloudLevel) {
  delete cloudBase[levelId];
  if (!cloudLevel) return;
  state.levels.push(cloudLevel);
  cloudBase[levelId] = levelFingerprint(cloudLevel);
  persistSavedState();
  renderTopbar();
  toast(`"${cloudLevel.levelName}" was changed in the cloud, so it was restored instead of deleted`, 'err');
}

function openConflictModal(levelId) {
  const mine = levelId === state.activeLevelId ? getActiveLevel() : state.levels.find((l) => l.id === levelId);
  if (!mine) return;
  const theirs = cloudCopies.get(levelId);
  const describe = (level) => {
    if (!level) return 'Deleted in the cloud';
    const items = level.boxQueue.reduce((sum, box) => sum + box.capacity, 0);
    return `${escapeHtml(level.levelName)} · ${level.moveLimit} moves · ${level.cabinets.length} cabinets · ${
      level.boxQueue.length
    } boxes (${items} items) · ${difficultyLabel(level.difficulty)}`;
  };
  els.conflictBody.innerHTML = `
    <p class="empty-hint" style="margin-bottom:10px"><strong>${escapeHtml(mine.levelName)}</strong> was changed in the cloud after your last sync. The version you do not keep goes to 🕘 History.</p>
    <div class="conflict-version"><span class="field-label">Yours</span>${describe(mine)}</div>
    <div class="conflict-version"><span class="field-label">Cloud</span>${describe(theirs)}</div>
  `;
  els.btnConflictUseMine.onclick = () => resolveConflict(levelId, 'mine');
  els.btnConflictUseCloud.onclick = () => resolveConflict(levelId, 'cloud');
  els.conflictModal.classList.remove('hidden');
}

async function resolveConflict(levelId, choice) {
  const idx = state.levels.findIndex((l) => l.id === levelId);
  if (idx === -1) return;
  const isActive = levelId === state.activeLevelId;
  const mine = isActive ? cloneData(getActiveLevel()) : state.levels[idx];
  const theirs = cloudCopies.get(levelId);
  els.conflictModal.classList.add('hidden');

  if (choice === 'cloud') {
    recordVersionSnapshot(mine, 'My version (replaced by cloud)');
    if (theirs) {
      state.levels[idx] = theirs;
      cloudBase[levelId] = levelFingerprint(theirs);
    } else {
      state.levels.splice(idx, 1);
      delete cloudBase[levelId];
      if (isActive) state.activeLevelId = state.levels[0].id;
    }
    clearConflict(levelId);
    if (isActive) {
      state.selectedSlot = null;
      loadWorkingLevelFromSaved();
    }
    persistSavedState();
    renderAll();
    toast('Using the cloud version', 'ok');
  } else {
    if (isActive) state.levels[idx] = cloneData(getActiveLevel());
    if (theirs) {
      recordVersionSnapshot(theirs, 'Cloud version (replaced by mine)');
      cloudBase[levelId] = levelFingerprint(theirs);
    } else {
      delete cloudBase[levelId];
    }
    await pushSavedLevel(levelId, `chore(levels): save ${mine.levelName} via Web Editor (conflict resolved)`);
  }
  updateCloudButton();
  renderCloudPending();
}

// Pushes a level already saved in this browser and reports the outcome
async function pushSavedLevel(levelId, commitMessage, successText = 'Saved') {
  const name = state.levels.find((l) => l.id === levelId)?.levelName;
  if (!cloudConfig.workerUrl) {
    toast(`${successText} "${name}"`, 'ok');
    return;
  }
  try {
    const res = await pushLevelToCloud(levelId, commitMessage);
    if (res && !res.isStoredAsSent) warnOutdatedWorker();
    else toast(`${successText} "${name}" → deploy (${res?.git?.commitSha || 'ok'})`, 'ok');
  } catch (err) {
    if (err.code === 409) {
      openConflictModal(levelId);
      return;
    }
    toast(`${successText} "${name}" in this browser only: ${err.message}`, 'err');
    if (err.code === 401) {
      openCloudModal();
      els.cloudApiKey.focus();
    }
  } finally {
    updateCloudButton();
    updateSaveButtons();
  }
}

function findSameNamedLevel(name, exceptId = null) {
  const key = name.trim().toLowerCase();
  return state.levels.find((l) => l.id !== exceptId && l.levelName.trim().toLowerCase() === key);
}

function nextFreeLevelName() {
  let number = state.levels.length + 1;
  const nameOf = (n) => `Level_${String(n).padStart(2, '0')}`;
  while (findSameNamedLevel(nameOf(number))) number++;
  return nameOf(number);
}

async function commitWorkingLevel() {
  if (!workingLevel || !isLevelDirty()) return;
  if (!workingLevel.levelName.trim()) {
    toast('Enter a level name first', 'err');
    return;
  }
  if (findSameNamedLevel(workingLevel.levelName, workingLevel.id)) {
    toast(`Another level is already named "${workingLevel.levelName}"`, 'err');
    return;
  }
  const idx = state.levels.findIndex((l) => l.id === state.activeLevelId);
  const committed = cloneData(workingLevel);
  if (idx !== -1) {
    state.levels[idx] = committed;
  } else {
    state.levels.push(committed);
    state.activeLevelId = committed.id;
  }
  persistSavedState();
  lastSavedAt = Date.now();
  recordVersionSnapshot(committed, cloudConfig.workerUrl ? 'Cloud + Local Save' : 'Local Save');
  renderTopbar();
  if (cloudConfig.workerUrl && els.btnSaveLevel) els.btnSaveLevel.textContent = '☁ Saving...';
  await pushSavedLevel(committed.id);
}

function discardWorkingLevel() {
  if (!isLevelDirty()) return;
  loadWorkingLevelFromSaved();
  state.selectedSlot = null;
  renderAll();
  toast('Discarded unsaved changes');
}

function getCategory(id) {
  return state.categories.find((c) => c.id === id);
}

function cloneData(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function pushHistory() {
  undoStack.push(cloneData(getActiveLevel()));
  if (undoStack.length > MAX_HISTORY) undoStack.shift();
  redoStack = [];
  updateHistoryButtons();
}

function undo() {
  if (!undoStack.length) return;
  redoStack.push(cloneData(getActiveLevel()));
  workingLevel = undoStack.pop();
  state.selectedSlot = null;
  renderAll();
  toast('Undid last action');
}

function redo() {
  if (!redoStack.length) return;
  undoStack.push(cloneData(getActiveLevel()));
  workingLevel = redoStack.pop();
  state.selectedSlot = null;
  renderAll();
  toast('Redid action');
}

function updateHistoryButtons() {
  els.btnUndo.disabled = undoStack.length === 0;
  els.btnRedo.disabled = redoStack.length === 0;
}

function persistSavedState() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        categories: state.categories,
        categoryRevision: CATEGORY_REVISION,
        levels: state.levels,
        activeLevelId: state.activeLevelId,
        jsonFormat: state.jsonFormat,
        cloudBase,
        cloudUpdatedAt: lastCloudUpdatedAt || storedCloudUpdatedAt
      })
    );
  } catch (e) {
    console.warn('Could not persist state to localStorage:', e);
    toast('This browser could not store your levels (storage full). Export them before closing.', 'err');
  }
  updateCloudButton();
}

// Draft edit hook: does NOT apply edits to state.levels until Save is clicked
function saveState() {
  updateSaveButtons();
}

function mergeBuiltinCategories(existingCategories) {
  const hydrated = hydrateCategoryPreviews(existingCategories);
  const builtins = createDefaultCategories();
  const byId = new Map(hydrated.map((c) => [c.id, c]));
  const byGuid = new Map(hydrated.filter((c) => c.guid).map((c) => [c.guid, c]));
  const byName = new Map(hydrated.map((c) => [(c.displayName || '').trim().toLowerCase(), c]));

  builtins.forEach((b) => {
    const existing =
      byId.get(b.id) ||
      (b.guid && byGuid.get(b.guid)) ||
      byName.get(b.displayName.toLowerCase());
    if (!existing) {
      hydrated.push(b);
      byId.set(b.id, b);
      if (b.guid) byGuid.set(b.guid, b);
      byName.set(b.displayName.toLowerCase(), b);
    }
  });

  // Backfill builtin parentId links for categories that don't yet have a parent assigned
  const builtinById = new Map(builtins.map((b) => [b.id, b]));
  builtins.forEach((b) => {
    if (!b.parentId) return;
    const target =
      byId.get(b.id) ||
      (b.guid && byGuid.get(b.guid)) ||
      byName.get(b.displayName.toLowerCase());
    if (!target) return;
    // Allow migrating old cat_drinks parent link to cat_parent_beverages; otherwise preserve user-chosen parentId
    const shouldMigrateDrinksParent =
      b.parentId === 'cat_parent_beverages' && target.parentId === 'cat_drinks';
    if (target.parentId && !shouldMigrateDrinksParent) return;
    // Do not assign a parent if this category already has children of its own (except cat_drinks being migrated)
    if (hydrated.some((c) => c.parentId === target.id && !(target.id === 'cat_drinks' && (c.id === 'cat_juice' || c.id === 'cat_coffee_drinks')))) return;
    const builtinParent = builtinById.get(b.parentId);
    const resolvedParent =
      byId.get(b.parentId) ||
      (builtinParent && byName.get(builtinParent.displayName.toLowerCase()));
    if (resolvedParent && resolvedParent.id !== target.id && !resolvedParent.parentId) {
      target.parentId = resolvedParent.id;
    }
  });

  return hydrated;
}

// Older versions did not store what the cloud last held: treat known levels as in step with it
function readStoredCloudBase(parsed) {
  if (parsed.cloudBase && typeof parsed.cloudBase === 'object') return parsed.cloudBase;
  const builtinIds = new Set(createDefaultLevels().map((l) => l.id));
  return fingerprintAll(state.levels.filter((l) => builtinIds.has(l.id)));
}

function loadState() {
  const latestBuiltinAt = getBuiltinLevelsUpdatedAt();
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (Array.isArray(parsed?.levels) && parsed.levels.length) {
      if (Array.isArray(parsed.categories) && !(parsed.categoryRevision >= CATEGORY_REVISION)) {
        applyCategoryRevision(parsed.categories);
      }
      state.categories = Array.isArray(parsed.categories)
        ? mergeBuiltinCategories(parsed.categories)
        : createDefaultCategories();
      state.levels = parsed.levels.map(normalizeLevel);
      state.jsonFormat = parsed.jsonFormat || 'embedded';
      cloudBase = readStoredCloudBase(parsed);
      state.activeLevelId = state.levels.some((l) => l.id === parsed.activeLevelId)
        ? parsed.activeLevelId
        : state.levels[0].id;
      loadWorkingLevelFromSaved();

      storedCloudUpdatedAt = parsed.cloudUpdatedAt || parsed.builtinUpdatedAt || '';
      if (latestBuiltinAt && latestBuiltinAt > storedCloudUpdatedAt) {
        mergeIncomingLevels(createDefaultLevels());
        storedCloudUpdatedAt = latestBuiltinAt;
        persistSavedState();
      }
      state.categories = dropRemovedGroups(state.categories, [...state.levels, getActiveLevel()]);
      return;
    }
  } catch (e) {
    console.warn('Resetting state due to load error:', e);
  }
  state.categories = createDefaultCategories();
  state.levels = createDefaultLevels();
  state.activeLevelId = state.levels[0].id;
  cloudBase = fingerprintAll(state.levels);
  storedCloudUpdatedAt = latestBuiltinAt || '';
  loadWorkingLevelFromSaved();
}

function toast(msg, type = 'info') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  els.toastContainer.appendChild(el);
  setTimeout(() => el.remove(), 2800);
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function ensureValidBrush() {
  if (!state.categories.length) {
    state.brush = { categoryId: null, spriteIndex: 0 };
    return;
  }
  const cat = getCategory(state.brush.categoryId) || state.categories[0];
  state.brush.categoryId = cat.id;
  if (state.brush.spriteIndex >= cat.itemSprites.length) {
    state.brush.spriteIndex = 0;
  }
}

// Rendering
function renderAll() {
  ensureValidBrush();
  updateHistoryButtons();
  renderTopbar();
  renderCategories();
  renderParams();
  renderBoxQueue();
  renderCabinetGrid();
  renderSlotInspector();
  renderValidation();
  resetWinrateCard();
}

function getWinrateColor(winRate) {
  if (winRate > 95) return '#10b981';
  if (winRate > 65) return '#f59e0b';
  if (winRate > 40) return '#fb7185';
  return '#ef4444';
}

function resetWinrateCard() {
  if (!els.winrateDiffBadge || !els.winrateResultCard) return;
  els.winrateDiffBadge.className = 'badge badge-muted';
  els.winrateDiffBadge.textContent = 'Not run';
  els.winrateResultCard.innerHTML =
    '<p class="empty-hint">Click <strong>▶ Run</strong> to simulate this level with the autoplay bot.</p>';
}

function getVisualRiskMeta(riskLevel) {
  if (riskLevel === 'high') return { cls: 'badge-err', label: 'High' };
  if (riskLevel === 'medium') return { cls: 'badge-warn', label: 'Medium' };
  return { cls: 'badge-ok', label: 'Low' };
}

function buildVisualRiskHtml(visualRisk, avgVisualMistakes) {
  if (!visualRisk && !(typeof avgVisualMistakes === 'number' && avgVisualMistakes > 0)) {
    return '';
  }
  const meta = getVisualRiskMeta(visualRisk?.riskLevel);
  const score = typeof visualRisk?.score === 'number' ? Math.round(visualRisk.score) : 0;
  const topPairs = Array.isArray(visualRisk?.topPairs) ? visualRisk.topPairs.slice(0, 3) : [];
  const hasMisclicks = typeof avgVisualMistakes === 'number' && avgVisualMistakes > 0;

  const pairsHtml = topPairs.length
    ? `<div class="visual-risk-pairs">${topPairs
        .map((p) => {
          const nameA = escapeHtml(p.nameA || p.catA || '?');
          const nameB = escapeHtml(p.nameB || p.catB || '?');
          const pct = Math.round((Number(p.confusion) || 0) * 100);
          return `<div class="visual-pair-row"><span class="visual-pair-names">${nameA} ↔ ${nameB}</span><span class="visual-pair-pct">(${pct}%)</span></div>`;
        })
        .join('')}</div>`
    : '';

  return `
    <div class="visual-risk-block">
      <div class="visual-risk-header">
        <span class="badge ${meta.cls}">👁 Visual Risk: ${meta.label} (${score})</span>
        ${hasMisclicks ? `<span class="visual-misclicks-stat">Avg Misclicks: <strong>${avgVisualMistakes.toFixed(1)}</strong> / game</span>` : ''}
      </div>
      ${pairsHtml}
    </div>
  `;
}

function updateVisualErrorsToggleStates() {
  if (els.botVisualErrorsWrap && els.botStrategySelect) {
    els.botVisualErrorsWrap.classList.toggle('is-inactive', els.botStrategySelect.value !== 'human');
  }
  if (els.autoFillVisualErrorsWrap && els.autoFillBotSelect) {
    els.autoFillVisualErrorsWrap.classList.toggle('is-inactive', els.autoFillBotSelect.value !== 'human');
  }
}

function difficultyMismatchHtml(winRate, difficulty) {
  const measured = difficultyOfWinRate(winRate);
  if (!difficulty || measured === difficulty) return '';
  const measuredText = measured ? difficultyLabel(measured) : 'harder than Super Hard';
  return `<div class="val-item warn">⚠ Set to ${difficultyLabel(difficulty)}, but plays like ${measuredText}</div>`;
}

function renderWinrateReportIntoCard(rep, difficulty) {
  els.winrateDiffBadge.className = `badge ${rep.difficulty.cls}`;
  els.winrateDiffBadge.textContent = rep.difficulty.label;

  const barColor = getWinrateColor(rep.winRate);
  const visualHtml = buildVisualRiskHtml(rep.visualRisk, rep.avgVisualMistakes);
  els.winrateResultCard.innerHTML = `
    <div class="winrate-big-row">
      <strong class="winrate-pct" style="color:${barColor}">${rep.winRate}%</strong>
      <span class="muted">${rep.wins}/${rep.trials} wins · ${rep.strategy === 'human' ? 'Human' : rep.strategy === 'smart' ? 'Smart' : 'Casual'}</span>
    </div>
    <div class="winrate-bar">
      <div class="winrate-bar-fill" style="width:${rep.winRate}%;background:${barColor}"></div>
    </div>
    <div class="winrate-stats-grid">
      <div class="winrate-stat">
        <span>Avg Moves (Win)</span>
        <strong>${rep.avgMovesOnWin !== null ? `${rep.avgMovesOnWin} / ${rep.moveLimit}` : `— / ${rep.moveLimit}`}</strong>
      </div>
      <div class="winrate-stat">
        <span>Avg Buffer Peak</span>
        <strong>${rep.avgBufferPeak} / 3</strong>
      </div>
      <div class="winrate-stat">
        <span>Deadlocks</span>
        <strong>${rep.deadlocks}</strong>
      </div>
      <div class="winrate-stat">
        <span>Out of Moves</span>
        <strong>${rep.outOfMoves}</strong>
      </div>
    </div>
    ${rep.strategy === 'human' ? difficultyMismatchHtml(rep.winRate, difficulty) : ''}
    ${visualHtml}
  `;
}

function runCurrentLevelWinrate() {
  const level = getActiveLevel();
  const strategy = els.botStrategySelect?.value || 'smart';
  const trials = Math.min(500, Math.max(10, Number(els.botTrialsInput?.value) || 100));
  const visualErrors = els.botVisualErrors ? els.botVisualErrors.checked : true;
  const rep = evaluateLevelWinrate(level, state.categories, { trials, strategy, visualErrors });
  renderWinrateReportIntoCard(rep, level.difficulty);
}

function openAutoFillModal() {
  autoFillState.candidateResult = null;
  const lvl = getActiveLevel();
  const curDispensers = lvl.cabinets.filter((c) => c.kind === CABINET_KIND.DISPENSER).length;
  const curLocks = Array.isArray(lvl.cabinetLocks) ? lvl.cabinetLocks : [];
  const curStepLocks = curLocks.filter((l) => l.categoryId == null);
  const curCatLocks = curLocks.filter((l) => l.categoryId != null);

  if (els.autoFillDispenserCount) els.autoFillDispenserCount.value = curDispensers;
  if (els.autoFillDispenserItems) els.autoFillDispenserItems.value = 5;
  if (els.autoFillStepLocks) els.autoFillStepLocks.value = curStepLocks.length;
  if (els.autoFillLockSteps) els.autoFillLockSteps.value = curStepLocks[0]?.count || 8;
  if (els.autoFillCatLocks) els.autoFillCatLocks.value = curCatLocks.length;

  if (els.autoFillBotSelect && els.botStrategySelect) {
    els.autoFillBotSelect.value = els.botStrategySelect.value;
  }
  if (els.autoFillVisualErrors && els.botVisualErrors) {
    els.autoFillVisualErrors.checked = els.botVisualErrors.checked;
  }
  updateVisualErrorsToggleStates();
  if (els.btnAutoFillApply) els.btnAutoFillApply.disabled = true;
  if (els.btnAutoFillRun) {
    els.btnAutoFillRun.disabled = false;
    els.btnAutoFillRun.textContent = '✦ Generate';
  }
  if (els.autoFillResultBox) {
    els.autoFillResultBox.innerHTML =
      '<p class="empty-hint">Configure difficulty, Dispensers, Lock Cabinets, bot mode, and trials (100 / 300 / 500), then click <strong>✦ Generate</strong>.</p>';
  }
  els.autoFillModal?.classList.remove('hidden');
}

async function runSmartAutoFillSearch() {
  if (autoFillState.running) return;
  autoFillState.running = true;
  autoFillState.candidateResult = null;
  els.btnAutoFillRun.disabled = true;
  els.btnAutoFillApply.disabled = true;
  els.btnAutoFillRun.textContent = '⏳ Searching...';

  const strategy = els.autoFillBotSelect?.value || 'smart';
  const trials = autoFillState.trials;
  const difficulty = autoFillState.difficulty;
  const dispenserCount = Math.max(0, Number(els.autoFillDispenserCount?.value) || 0);
  const dispenserItems = Math.min(10, Math.max(2, Number(els.autoFillDispenserItems?.value) || 5));
  const stepLockCount = Math.max(0, Number(els.autoFillStepLocks?.value) || 0);
  const lockSteps = Math.max(1, Number(els.autoFillLockSteps?.value) || 8);
  const categoryLockCount = Math.max(0, Number(els.autoFillCatLocks?.value) || 0);
  const autoOrderBoxes = els.autoFillOrderBoxes ? els.autoFillOrderBoxes.checked : true;
  const visualErrors = els.autoFillVisualErrors ? els.autoFillVisualErrors.checked : true;

  try {
    const res = await smartAutoFillLevel(getActiveLevel(), state.categories, {
      difficulty,
      strategy,
      trials,
      visualErrors,
      dispenserCount,
      dispenserItems,
      stepLockCount,
      lockSteps,
      categoryLockCount,
      autoOrderBoxes,
      onProgress: ({ tested, maxCandidates, lastWinRate }) => {
        els.autoFillResultBox.innerHTML = `
          <div class="winrate-big-row">
            <strong>Testing candidate ${tested} / ${maxCandidates}...</strong>
            <span class="muted">Last screen: ${lastWinRate}%</span>
          </div>
          <div class="winrate-bar">
            <div class="winrate-bar-fill" style="width:${Math.round((tested / maxCandidates) * 100)}%;background:var(--primary)"></div>
          </div>
        `;
      }
    });

    autoFillState.candidateResult = res;
    const rep = res.report;
    const barColor = getWinrateColor(rep.winRate);
    const matchBadge = res.matched
      ? `<span class="badge badge-ok">✓ Matched ${res.tier.label} (${res.tier.desc})</span>`
      : res.solvable
        ? `<span class="badge badge-warn">Closest Solvable (${rep.winRate}%)</span>`
        : '<span class="badge badge-err">Unsolvable — check moveLimit or locks</span>';

    els.autoFillResultBox.innerHTML = `
      <div class="winrate-big-row">
        <strong class="winrate-pct" style="color:${barColor}">${rep.winRate}%</strong>
        ${matchBadge}
      </div>
      <div class="winrate-bar">
        <div class="winrate-bar-fill" style="width:${rep.winRate}%;background:${barColor}"></div>
      </div>
      <div class="winrate-stats-grid">
        <div class="winrate-stat">
          <span>Wins / Trials</span>
          <strong>${rep.wins} / ${rep.trials} (${rep.strategy === 'human' ? 'Human' : rep.strategy === 'smart' ? 'Smart' : 'Casual'})</strong>
        </div>
        <div class="winrate-stat">
          <span>Avg Moves / Limit</span>
          <strong>${rep.avgMovesOnWin !== null ? rep.avgMovesOnWin : '—'} / ${rep.moveLimit}</strong>
        </div>
        <div class="winrate-stat">
          <span>Deadlocks / OOM</span>
          <strong>${rep.deadlocks} / ${rep.outOfMoves}</strong>
        </div>
        <div class="winrate-stat">
          <span>Candidates Tested</span>
          <strong>${res.testedCandidates} · Buf Peak ${rep.avgBufferPeak}</strong>
        </div>
      </div>
      ${buildVisualRiskHtml(rep.visualRisk, rep.avgVisualMistakes)}
    `;
    els.btnAutoFillApply.disabled = !res.solvable;
  } catch (err) {
    els.autoFillResultBox.innerHTML = `<div class="val-item err">Error: ${escapeHtml(err.message)}</div>`;
  } finally {
    autoFillState.running = false;
    els.btnAutoFillRun.disabled = false;
    els.btnAutoFillRun.textContent = '↻ Re-roll';
  }
}

function openLevelFromBenchmark(levelId) {
  if (!confirmDiscardIfDirty()) return;
  state.activeLevelId = levelId;
  state.selectedSlot = null;
  loadWorkingLevelFromSaved();
  els.benchmarkModal.classList.add('hidden');
  renderAll();
  runCurrentLevelWinrate();
}

function createBenchmarkRow(level, report, solution) {
  const tr = document.createElement('tr');
  const barColor = getWinrateColor(report.winRate);
  const measured = difficultyOfWinRate(report.winRate);
  const isMismatch = report.strategy === 'human' && level.difficulty && level.difficulty !== measured;
  const minMoves = solution.status === 'solvable' ? solution.minMoves ?? '?' : solution.status === 'unknown' ? '?' : 'none';
  tr.innerHTML = `
    <td><button type="button" class="benchmark-level-btn">${escapeHtml(level.levelName)}</button></td>
    <td>
      <div class="benchmark-bar-cell">
        <div class="winrate-bar"><div class="winrate-bar-fill" style="width:${report.winRate}%;background:${barColor}"></div></div>
        <strong style="color:${barColor};min-width:42px;text-align:right">${report.winRate}%</strong>
      </div>
    </td>
    <td><span class="badge ${report.difficulty.cls}">${report.difficulty.label}</span></td>
    <td><span class="${isMismatch ? 'badge badge-warn' : 'muted'}" ${isMismatch ? 'title="Plays differently from the difficulty set on the level"' : ''}>${isMismatch ? '⚠ ' : ''}${difficultyLabel(level.difficulty)}</span></td>
    <td>${report.wins} / ${report.deadlocks} / ${report.outOfMoves}</td>
    <td>${minMoves} / ${report.avgMovesOnWin ?? '—'} / ${report.moveLimit}</td>
    <td>${report.avgBufferPeak}</td>
  `;
  tr.querySelector('.benchmark-level-btn').addEventListener('click', () => openLevelFromBenchmark(level.id));
  return tr;
}

async function runAllLevelsBenchmark() {
  const run = ++benchmarkRun;
  const strategy = els.botStrategySelect?.value || 'smart';
  const trials = Math.min(200, Math.max(10, Number(els.botTrialsInput?.value) || 50));
  const visualErrors = els.botVisualErrors ? els.botVisualErrors.checked : true;
  const levels = [...state.levels];
  let totalWinRate = 0;

  els.benchmarkTableBody.innerHTML = '';
  for (let i = 0; i < levels.length; i++) {
    els.benchmarkSummaryLabel.textContent = `Evaluating ${i + 1} / ${levels.length}…`;
    const report = evaluateLevelWinrate(levels[i], state.categories, { trials, strategy, visualErrors });
    const solution = await solveInBackground(levels[i]);
    // Lets the page repaint between levels; a newer run or closing the window stops this one
    await new Promise((resolve) => setTimeout(resolve, 0));
    if (run !== benchmarkRun || els.benchmarkModal.classList.contains('hidden')) return;
    totalWinRate += report.winRate;
    els.benchmarkTableBody.appendChild(createBenchmarkRow(levels[i], report, solution));
  }

  const visualTag = strategy === 'human' ? (visualErrors ? ' · 👁 Visual On' : ' · 👁 Visual Off') : '';
  const botName = strategy === 'human' ? 'Human Bot' : strategy === 'smart' ? 'Smart Bot' : 'Casual Bot';
  els.benchmarkSummaryLabel.textContent = `${levels.length} levels · ${trials} trials each · ${botName}${visualTag} · Avg Winrate: ${(totalWinRate / levels.length).toFixed(1)}%`;
}

function renderTopbar() {
  const level = getActiveLevel();
  const dirty = isLevelDirty();
  els.levelSelect.innerHTML = state.levels
    .map(
      (l) =>
        `<option value="${l.id}" ${l.id === level.id ? 'selected' : ''}>${
          l.id === level.id && dirty ? '● ' : ''
        }${escapeHtml(l.levelName)}</option>`
    )
    .join('');
  els.levelNameInput.value = level.levelName;
  els.btnDeleteLevel.disabled = state.levels.length <= 1;
  updateSaveButtons();
}

function createSpriteChip(cat, idx, ownerName) {
  const spriteName = cat.itemSprites[idx];
  const chip = document.createElement('button');
  const isActive = state.brush.categoryId === cat.id && state.brush.spriteIndex === idx;
  chip.className = `sprite-chip ${isActive ? 'active' : ''}`;
  chip.title = `${ownerName} [${idx}] (${spriteName}) — Click to select or drag into a cabinet slot`;
  chip.draggable = true;
  const preview = cat.spritePreviews?.[idx];
  chip.innerHTML = preview ? `<img src="${preview}" alt="" loading="lazy" />` : `${idx}`;
  chip.addEventListener('click', () => {
    state.brush = { categoryId: cat.id, spriteIndex: idx };
    if (state.toolMode === 'inspect') setToolMode('paint');
    else renderCategories();
  });
  chip.addEventListener('dragstart', (e) => {
    paletteDragPayload = { categoryId: cat.id, spriteIndex: idx };
    state.brush = { categoryId: cat.id, spriteIndex: idx };
    chip.classList.add('dragging-chip');
    els.cabinetGrid.classList.add('is-dragging-palette');
    e.dataTransfer.effectAllowed = 'copy';
    e.dataTransfer.setData('text/plain', `palette:${cat.id}:${idx}`);
  });
  chip.addEventListener('dragend', () => {
    paletteDragPayload = null;
    chip.classList.remove('dragging-chip');
    els.cabinetGrid.classList.remove('is-dragging-palette');
    els.cabinetGrid.querySelectorAll('.drag-over').forEach((el) => el.classList.remove('drag-over'));
  });
  return chip;
}

function createSpriteGrid(cat, children) {
  const grid = document.createElement('div');
  grid.className = 'sprite-grid';
  cat.itemSprites.forEach((_, idx) => grid.appendChild(createSpriteChip(cat, idx, cat.displayName)));
  if (cat.itemSprites.length > 0) return grid;
  if (children.length === 0) {
    grid.innerHTML = '<div class="cat-parent-empty-hint">No sprites — edit to assign child categories</div>';
  }
  children.forEach((child) => {
    const subLabel = document.createElement('div');
    subLabel.className = 'cat-parent-sublabel';
    subLabel.textContent = `↳ ${child.displayName}`;
    grid.appendChild(subLabel);
    child.itemSprites.forEach((_, idx) =>
      grid.appendChild(createSpriteChip(child, idx, `${cat.displayName} → ${child.displayName}`))
    );
  });
  return grid;
}

function getUsedCategoryIds(level) {
  const ids = new Set(level.boxQueue.map((box) => box.categoryId));
  level.cabinets.forEach((cab) =>
    cab.slots.forEach((slot) => slot.items.forEach((it) => it.categoryId && ids.add(it.categoryId)))
  );
  return ids;
}

function renderCategories() {
  // Active brush card
  const brushCat = getCategory(state.brush.categoryId);
  if (!brushCat) {
    els.activeBrushCard.innerHTML = '<div class="brush-meta"><div class="brush-title">No Category</div><div class="brush-sub">Create a category to paint items</div></div>';
  } else {
    const preview = brushCat.spritePreviews?.[state.brush.spriteIndex];
    const spriteName = brushCat.itemSprites[state.brush.spriteIndex] || `#${state.brush.spriteIndex}`;
    els.activeBrushCard.innerHTML = `
      <div class="brush-swatch ${preview ? 'has-img' : ''}" style="--cat-color:${brushCat.color};${preview ? '' : `background:${brushCat.color}`}">
        ${preview ? `<img src="${preview}" alt="" />` : `#${state.brush.spriteIndex}`}
      </div>
      <div class="brush-meta">
        <div class="brush-title">${escapeHtml(brushCat.displayName)}</div>
        <div class="brush-sub">sprite[${state.brush.spriteIndex}]: ${escapeHtml(spriteName)}</div>
      </div>
    `;
  }

  // Category list: only open cards hold their sprites, so the page stays light
  const query = (els.categorySearchInput?.value || '').trim().toLowerCase();
  const usedIds = els.onlyUsedCategories?.checked ? getUsedCategoryIds(getActiveLevel()) : null;
  const visibleCats = state.categories.filter(
    (c) => (!query || c.displayName.toLowerCase().includes(query)) && (!usedIds || usedIds.has(c.id))
  );
  const opensMatches = query && visibleCats.length <= MAX_AUTO_OPEN_CATEGORIES;
  els.categoryList.innerHTML = '';
  if (visibleCats.length === 0) {
    els.categoryList.innerHTML = '<p class="empty-hint">No matching categories.</p>';
  }
  visibleCats.forEach((cat) => {
    const isSelectedCat = cat.id === state.brush.categoryId;
    const isOpen = opensMatches || openCategoryIds.has(cat.id);
    const card = document.createElement('div');
    card.className = `category-card ${isSelectedCat ? 'selected' : ''} ${isOpen ? 'is-open' : ''}`;
    card.style.setProperty('--cat-color', cat.color);

    const parentCat = cat.parentId ? getCategory(cat.parentId) : null;
    const children = getCategoryChildren(cat.id, state.categories);
    const hierarchyBadge = parentCat
      ? `<span class="cat-parent-badge is-child" title="Child of ${escapeHtml(parentCat.displayName)} — items also fit ${escapeHtml(parentCat.displayName)} box">↳ ${escapeHtml(parentCat.displayName)}</span>`
      : children.length > 0
        ? `<span class="cat-parent-badge is-parent" title="Parent of: ${escapeHtml(children.map((c) => c.displayName).join(', '))}">📁 ${children.length}</span>`
        : '';
    const thumb = [cat, ...children].map((c) => c.spritePreviews?.[0]).find(Boolean);

    const header = document.createElement('div');
    header.className = 'category-card-header';
    header.innerHTML = `
      <button type="button" class="cat-toggle" aria-expanded="${isOpen}" title="${isOpen ? 'Hide' : 'Show'} sprites">
        <span class="cat-caret" aria-hidden="true">${isOpen ? '▾' : '▸'}</span>
        ${thumb ? `<img class="cat-thumb" src="${thumb}" alt="" loading="lazy" />` : ''}
        <span class="cat-dot" style="background:${cat.color}"></span>
        <span class="cat-name" title="${escapeHtml(cat.displayName)}">${escapeHtml(cat.displayName)}</span>
      </button>
      ${hierarchyBadge}
      <button type="button" class="icon-btn cat-edit" title="Edit category">✎</button>
    `;
    header.querySelector('.cat-toggle').addEventListener('click', () => {
      if (openCategoryIds.has(cat.id)) openCategoryIds.delete(cat.id);
      else openCategoryIds.add(cat.id);
      renderCategories();
    });
    header.querySelector('.cat-edit').addEventListener('click', () => openCategoryModal(cat.id));
    card.appendChild(header);
    if (isOpen) card.appendChild(createSpriteGrid(cat, children));
    els.categoryList.appendChild(card);
  });
}

function renderParams() {
  const level = getActiveLevel();
  els.inputDifficulty.value = level.difficulty || '';
  els.inputMoveLimit.value = level.moveLimit;
  els.inputColumns.value = level.columns;
  els.inputVisibleBoxes.value = level.visibleBoxCount;
  if (els.inputFallingRows) {
    els.inputFallingRows.value = level.visibleRowsWhenFalling || 0;
  }
}

function buildCategoryOptionsHtml(selectedId) {
  const ordered = [];
  const added = new Set();

  // 1. Parent categories (with children) followed immediately by their children
  state.categories.forEach((c) => {
    if (c.parentId) return;
    const kids = getCategoryChildren(c.id, state.categories);
    if (kids.length > 0) {
      ordered.push({ cat: c, label: `📁 ${c.displayName} (Parent)` });
      added.add(c.id);
      kids.forEach((ch) => {
        ordered.push({ cat: ch, label: `   ↳ ${ch.displayName}` });
        added.add(ch.id);
      });
    }
  });

  // 2. Remaining standalone categories (and any orphan children)
  state.categories.forEach((c) => {
    if (added.has(c.id)) return;
    const parent = c.parentId ? getCategory(c.parentId) : null;
    const label = parent ? `↳ ${c.displayName} (${parent.displayName})` : c.displayName;
    ordered.push({ cat: c, label });
    added.add(c.id);
  });

  return ordered
    .map(
      ({ cat, label }) =>
        `<option value="${cat.id}" ${cat.id === selectedId ? 'selected' : ''}>${escapeHtml(label)}</option>`
    )
    .join('');
}

function switchBoxBetweenParentAndChild(level, box, targetCatId, direction) {
  const oldCatId = box.categoryId;
  const oldCat = getCategory(oldCatId);
  const targetCat = getCategory(targetCatId);
  if (!oldCat || !targetCat || oldCatId === targetCatId) return;

  pushHistory();

  let changedItems = 0;
  if (direction === 'to-parent') {
    // Remember previous child so switching back restores the exact child category
    box._prevChildCategoryId = oldCatId;
    box.categoryId = targetCatId;

    // Sync items: if parent has its own sprites, switch child items to parent;
    // if parent has 0 own sprites (pure group), keep child items' sprites (Unity CategoryData.Includes accepts them).
    const parentHasSprites = (targetCat.itemSprites?.length || 0) > 0;
    if (parentHasSprites) {
      const spriteCount = targetCat.itemSprites.length;
      level.cabinets.forEach((cab) =>
        cab.slots.forEach((slot) =>
          slot.items.forEach((it) => {
            if (it.categoryId === oldCatId) {
              it.categoryId = targetCatId;
              it.spriteIndex = it.spriteIndex % spriteCount;
              changedItems++;
            }
          })
        )
      );
    }

    // Sync category locks waiting on oldChild -> parent
    if (Array.isArray(level.cabinetLocks)) {
      const stillHasOldBox = level.boxQueue.some((b) => b.categoryId === oldCatId);
      if (!stillHasOldBox) {
        level.cabinetLocks.forEach((l) => {
          if (l.categoryId === oldCatId) l.categoryId = targetCatId;
        });
      }
    }

    saveState();
    renderAll();
    toast(
      parentHasSprites
        ? `Switched box & ${changedItems} item(s) to parent "${targetCat.displayName}"`
        : `Switched box to parent "${targetCat.displayName}" (child sprites kept & accepted by parent)`,
      'ok'
    );
  } else {
    // direction === 'to-child': switch parent box back to target child & sync all family items
    const children = getCategoryChildren(oldCatId, state.categories);
    const familyIds = new Set([oldCatId, ...children.map((c) => c.id)]);
    const childSpriteCount = Math.max(1, targetCat.itemSprites?.length || 1);

    box.categoryId = targetCatId;
    level.cabinets.forEach((cab) =>
      cab.slots.forEach((slot) =>
        slot.items.forEach((it) => {
          if (it.categoryId != null && familyIds.has(it.categoryId)) {
            if (it.categoryId !== targetCatId) {
              it.categoryId = targetCatId;
              it.spriteIndex = it.spriteIndex % childSpriteCount;
              changedItems++;
            }
          }
        })
      )
    );

    if (Array.isArray(level.cabinetLocks)) {
      const stillHasParentBox = level.boxQueue.some((b) => b.categoryId === oldCatId);
      if (!stillHasParentBox) {
        level.cabinetLocks.forEach((l) => {
          if (l.categoryId === oldCatId) l.categoryId = targetCatId;
        });
      }
    }

    saveState();
    renderAll();
    toast(`Switched box & ${changedItems} item(s) back to child "${targetCat.displayName}"`, 'ok');
  }
}

function renderBoxQueue() {
  const level = getActiveLevel();
  const totalCap = level.boxQueue.reduce((s, b) => s + b.capacity, 0);
  els.boxQueueSummary.textContent = `${level.boxQueue.length} boxes · ${totalCap} total capacity`;

  els.boxQueueTrack.innerHTML = '';
  if (level.boxQueue.length === 0) {
    els.boxQueueTrack.innerHTML = '<div class="empty-hint">No boxes in queue. Click "+ Add Box" or "Sync with Items".</div>';
    return;
  }

  level.boxQueue.forEach((box, idx) => {
    const cat = getCategory(box.categoryId);
    const isVisible = idx < level.visibleBoxCount;
    const card = document.createElement('div');
    card.className = `box-card ${isVisible ? 'visible-box' : 'queued-box'}`;
    card.style.setProperty('--cat-color', cat?.color || '#6366f1');
    card.draggable = true;
    card.title = 'Drag onto another box to swap positions';

    const catOptions = buildCategoryOptionsHtml(box.categoryId);
    const parentCat = cat?.parentId ? getCategory(cat.parentId) : null;
    const childCats = cat && !cat.parentId ? getCategoryChildren(cat.id, state.categories) : [];
    const fallbackChild =
      childCats.find((c) => c.id === box._prevChildCategoryId) || childCats[0] || null;
    const catIcon = cat?.spritePreviews?.[0] || fallbackChild?.spritePreviews?.[0];

    let parentToggleHtml = '';
    if (parentCat) {
      parentToggleHtml = `<button type="button" class="btn-box-parent-toggle to-parent" title="Switch box &amp; items to parent category '${escapeHtml(parentCat.displayName)}'">↑ ${escapeHtml(parentCat.displayName)}</button>`;
    } else if (fallbackChild) {
      parentToggleHtml = `<button type="button" class="btn-box-parent-toggle to-child" title="Switch box &amp; items back to child category '${escapeHtml(fallbackChild.displayName)}'">↓ ${escapeHtml(fallbackChild.displayName)}</button>`;
    }

    card.innerHTML = `
      <div class="box-card-top">
        <span class="box-index" title="${isVisible ? 'Active visible box' : 'Queued box'}">#${idx + 1}</span>
        ${parentToggleHtml}
        <button class="icon-btn btn-del-box" title="Remove box">✕</button>
      </div>
      <div class="box-cat-row">
        ${catIcon ? `<img class="box-cat-icon" src="${catIcon}" alt="" />` : ''}
        <select class="select-input box-cat-select">${catOptions}</select>
      </div>
      <div class="box-cap-row">
        <div class="stepper" title="Box capacity">
          <button class="btn-cap-dec">−</button>
          <span>${box.capacity}</span>
          <button class="btn-cap-inc">+</button>
        </div>
      </div>
    `;

    const toggleParentBtn = card.querySelector('.btn-box-parent-toggle');
    if (toggleParentBtn) {
      toggleParentBtn.addEventListener('click', () => {
        if (parentCat) {
          switchBoxBetweenParentAndChild(level, box, parentCat.id, 'to-parent');
        } else if (fallbackChild) {
          switchBoxBetweenParentAndChild(level, box, fallbackChild.id, 'to-child');
        }
      });
    }

    card.querySelector('.box-cat-select').addEventListener('change', (e) => {
      const nextCatId = e.target.value;
      const curCat = getCategory(box.categoryId);
      if (curCat?.parentId === nextCatId) {
        switchBoxBetweenParentAndChild(level, box, nextCatId, 'to-parent');
        return;
      }
      if (getCategory(nextCatId)?.parentId === box.categoryId) {
        switchBoxBetweenParentAndChild(level, box, nextCatId, 'to-child');
        return;
      }
      pushHistory();
      box.categoryId = nextCatId;
      saveState();
      renderBoxQueue();
      renderValidation();
    });
    card.querySelector('.btn-cap-dec').addEventListener('click', () => {
      if (box.capacity <= 1) return;
      pushHistory();
      box.capacity--;
      saveState();
      renderBoxQueue();
      renderValidation();
    });
    card.querySelector('.btn-cap-inc').addEventListener('click', () => {
      pushHistory();
      box.capacity++;
      saveState();
      renderBoxQueue();
      renderValidation();
    });
    card.querySelector('.btn-del-box').addEventListener('click', () => {
      pushHistory();
      level.boxQueue.splice(idx, 1);
      saveState();
      renderBoxQueue();
      renderValidation();
    });

    // Drag to swap two boxes in the queue
    card.addEventListener('dragstart', (e) => {
      if (e.target.closest('select, button, input')) {
        e.preventDefault();
        return;
      }
      boxDragIdx = idx;
      card.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', String(idx));
    });
    card.addEventListener('dragend', () => {
      boxDragIdx = null;
      card.classList.remove('dragging');
      els.boxQueueTrack.querySelectorAll('.box-card.drag-over').forEach((el) => el.classList.remove('drag-over'));
    });
    card.addEventListener('dragover', (e) => {
      if (boxDragIdx === null || boxDragIdx === idx) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      card.classList.add('drag-over');
    });
    card.addEventListener('dragleave', (e) => {
      if (!card.contains(e.relatedTarget)) {
        card.classList.remove('drag-over');
      }
    });
    card.addEventListener('drop', (e) => {
      e.preventDefault();
      card.classList.remove('drag-over');
      if (boxDragIdx === null || boxDragIdx === idx) return;
      const fromIdx = boxDragIdx;
      boxDragIdx = null;
      pushHistory();
      [level.boxQueue[fromIdx], level.boxQueue[idx]] = [level.boxQueue[idx], level.boxQueue[fromIdx]];
      saveState();
      renderBoxQueue();
      renderValidation();
    });

    els.boxQueueTrack.appendChild(card);
  });
}

function getCabinetCellIndex(level, cabIdx) {
  const emptySet = new Set(Array.isArray(level.emptyCells) ? level.emptyCells : []);
  let seenCabs = 0;
  const totalCells = level.cabinets.length + emptySet.size;
  for (let cell = 0; cell < totalCells; cell++) {
    if (!emptySet.has(cell)) {
      if (seenCabs === cabIdx) return cell;
      seenCabs++;
    }
  }
  return totalCells;
}

function swapBoardCells(level, cellA, cellB) {
  if (cellA === cellB) return;
  const fallingRows = Math.max(0, Number(level.visibleRowsWhenFalling) || 0);
  const emptySet = fallingRows > 0 ? new Set() : new Set(Array.isArray(level.emptyCells) ? level.emptyCells : []);
  const totalCells = level.cabinets.length + emptySet.size;
  if (cellA < 0 || cellA >= totalCells || cellB < 0 || cellB >= totalCells) return;

  const boardCells = [];
  let cabCursor = 0;
  for (let c = 0; c < totalCells; c++) {
    if (emptySet.has(c)) {
      boardCells.push({ type: 'empty' });
    } else {
      boardCells.push({ type: 'cab', cab: level.cabinets[cabCursor], oldIdx: cabCursor });
      cabCursor++;
    }
  }

  [boardCells[cellA], boardCells[cellB]] = [boardCells[cellB], boardCells[cellA]];

  const newCabinets = [];
  const newEmptyCells = [];
  const oldToNew = new Map();
  boardCells.forEach((entry, idx) => {
    if (entry.type === 'empty') {
      newEmptyCells.push(idx);
    } else {
      oldToNew.set(entry.oldIdx, newCabinets.length);
      newCabinets.push(entry.cab);
    }
  });

  level.cabinets = newCabinets;
  if (fallingRows === 0) {
    level.emptyCells = newEmptyCells;
  }
  if (Array.isArray(level.cabinetLocks)) {
    level.cabinetLocks = level.cabinetLocks.map((l) => ({
      ...l,
      cabinet: oldToNew.has(l.cabinet) ? oldToNew.get(l.cabinet) : l.cabinet
    }));
  }
}

function attachCabinetCellDrag(card, headerEl, level, cellIdx) {
  headerEl.draggable = true;
  headerEl.classList.add('cab-drag-header');
  headerEl.addEventListener('dragstart', (e) => {
    if (e.target.closest('button, select, input')) {
      e.preventDefault();
      return;
    }
    cabDragCellIdx = cellIdx;
    card.classList.add('cab-dragging');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', `cab:${cellIdx}`);
  });
  headerEl.addEventListener('dragend', () => {
    cabDragCellIdx = null;
    card.classList.remove('cab-dragging');
    els.cabinetGrid.querySelectorAll('.cab-drag-over').forEach((el) => el.classList.remove('cab-drag-over'));
  });
  card.addEventListener('dragover', (e) => {
    if (cabDragCellIdx === null || cabDragCellIdx === cellIdx) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    card.classList.add('cab-drag-over');
  });
  card.addEventListener('dragleave', (e) => {
    if (!card.contains(e.relatedTarget)) {
      card.classList.remove('cab-drag-over');
    }
  });
  card.addEventListener('drop', (e) => {
    if (cabDragCellIdx === null) return;
    e.preventDefault();
    card.classList.remove('cab-drag-over');
    const fromCell = cabDragCellIdx;
    cabDragCellIdx = null;
    if (fromCell === cellIdx) return;
    pushHistory();
    swapBoardCells(level, fromCell, cellIdx);
    state.selectedSlot = null;
    saveState();
    renderAll();
  });
}

function renderCabinetGrid() {
  const level = getActiveLevel();
  const locks = Array.isArray(level.cabinetLocks) ? level.cabinetLocks : [];
  const emptyCells = Array.isArray(level.emptyCells) ? level.emptyCells : [];
  const totalItems = level.cabinets.reduce(
    (sum, c) =>
      sum +
      c.slots.reduce(
        (s2, sl) => s2 + sl.items.filter((it) => it.categoryId != null).length,
        0
      ),
    0
  );
  const cols = Math.max(1, Number(level.columns) || 1);
  const fallingRows = Math.max(0, Number(level.visibleRowsWhenFalling) || 0);
  if (els.btnAddEmptyCell) {
    els.btnAddEmptyCell.disabled = fallingRows > 0;
    els.btnAddEmptyCell.title =
      fallingRows > 0
        ? 'Falling cabinets cannot have empty cells (set Visible Rows to 0 first)'
        : 'Add an empty board cell (blank space, no cabinet)';
  }
  const emptyPart = emptyCells.length > 0 ? ` · ${emptyCells.length} empty` : '';
  els.cabinetSummary.textContent =
    fallingRows > 0
      ? `${level.cabinets.length} cabinets · ${totalItems} items · Falling (${fallingRows} visible)`
      : `${level.cabinets.length} cabinets${emptyPart} · ${totalItems} items`;
  els.cabinetGrid.style.gridTemplateColumns = `repeat(${cols}, minmax(220px, 1fr))`;
  els.cabinetGrid.classList.toggle('is-falling-editor', fallingRows > 0);

  els.cabinetGrid.innerHTML = '';
  const cardsByIndex = [];
  level.cabinets.forEach((cab, ci) => {
    const isDispenser = cab.kind === CABINET_KIND.DISPENSER;
    const lockIdx = locks.findIndex((l) => l.cabinet === ci);
    const lock = lockIdx !== -1 ? locks[lockIdx] : null;
    const isByCategory = lock && lock.categoryId != null;
    const fallRow = Math.floor(ci / cols);
    const isWaitingAbove = fallingRows > 0 && fallRow >= fallingRows;
    const card = document.createElement('div');
    card.className = `cabinet-card ${isDispenser ? 'cabinet-dispenser' : ''} ${lock ? 'cabinet-locked' : ''} ${isWaitingAbove ? 'cabinet-waiting-above' : ''}`;

    let lockControlsHtml = `
      <div class="cab-lock-controls ${lock ? 'is-locked' : ''}">
        <button type="button" class="icon-btn btn-cab-lock" title="${lock ? 'Unlock cabinet' : 'Lock cabinet'}">${lock ? '🔒' : '🔓'}</button>
    `;
    if (lock) {
      if (isByCategory) {
        const lockCatOptions = buildCategoryOptionsHtml(lock.categoryId);
        lockControlsHtml += `
          <select class="select-input cab-lock-cat" title="Unlock when category box completes">${lockCatOptions}</select>
          <button type="button" class="btn-cab-lock-mode" title="Mode: Category — click to switch to Step Count">Cat ⇄</button>
        `;
      } else {
        const stepOrder = locks.filter((l, idx) => idx <= lockIdx && l.categoryId == null).length;
        const totalStepLocks = locks.filter((l) => l.categoryId == null).length;
        const orderBtnHtml =
          totalStepLocks > 1
            ? `<button type="button" class="btn-cab-lock-mode btn-cab-lock-order" title="Unlock order #${stepOrder} of ${totalStepLocks} (click to move earlier in lock list)">#${stepOrder}</button>`
            : '';
        lockControlsHtml += `
          ${orderBtnHtml}
          <input type="number" min="1" max="99" value="${Math.max(1, lock.count || 1)}" class="num-input cab-lock-count" title="Steps to unlock (counts down after earlier locks open)" />
          <button type="button" class="btn-cab-lock-mode" title="Mode: Step Count — click to switch to Category">Step ⇄</button>
        `;
      }
    }
    lockControlsHtml += '</div>';

    const fallingBadgeHtml =
      fallingRows > 0
        ? isWaitingAbove
          ? `<span class="badge badge-muted cab-falling-badge" title="Row ${fallRow + 1}: stacked above board — drops into reach when a cabinet below in Column #${(ci % cols) + 1} is cleared">R${fallRow + 1} ↑</span>`
          : `<span class="badge badge-ok cab-falling-badge" title="Row ${fallRow + 1}: starts visible & reachable on the board">R${fallRow + 1}</span>`
        : '';

    const header = document.createElement('div');
    header.className = 'cabinet-header';
    header.innerHTML = `
      <div class="cabinet-title-group">
        <span class="cab-drag-grip" title="Drag header to swap cabinet position">⠿</span>
        <span class="cabinet-title">Cabinet #${ci + 1}</span>
        ${fallingBadgeHtml}
        <select class="select-input cabinet-kind-select" title="Cabinet kind">
          <option value="0" ${!isDispenser ? 'selected' : ''}>Shelf</option>
          <option value="1" ${isDispenser ? 'selected' : ''}>Dispenser</option>
        </select>
        ${lockControlsHtml}
      </div>
      <div class="cabinet-actions">
        ${fallingRows === 0 ? '<button class="icon-btn btn-cab-insert-empty" title="Insert empty cell before this cabinet">⬚</button>' : ''}
        <button class="icon-btn btn-cab-dup" title="Duplicate cabinet">❐</button>
        <button class="icon-btn btn-cab-del" title="Delete cabinet">✕</button>
      </div>
    `;
    header.querySelector('.btn-cab-lock').addEventListener('click', () => {
      pushHistory();
      if (!Array.isArray(level.cabinetLocks)) level.cabinetLocks = [];
      if (lock) {
        level.cabinetLocks = level.cabinetLocks.filter((l) => l.cabinet !== ci);
      } else {
        level.cabinetLocks.push({ cabinet: ci, count: 3, categoryId: null });
      }
      saveState();
      renderCabinetGrid();
      renderValidation();
    });
    const lockOrderBtn = header.querySelector('.btn-cab-lock-order');
    if (lockOrderBtn) {
      lockOrderBtn.addEventListener('click', () => {
        if (!Array.isArray(level.cabinetLocks)) return;
        const curIdx = level.cabinetLocks.findIndex((l) => l.cabinet === ci);
        if (curIdx === -1) return;
        // Find previous step-lock to swap with (or wrap to end if already first)
        let prevStepIdx = -1;
        for (let k = curIdx - 1; k >= 0; k--) {
          if (level.cabinetLocks[k].categoryId == null) {
            prevStepIdx = k;
            break;
          }
        }
        pushHistory();
        if (prevStepIdx !== -1) {
          [level.cabinetLocks[prevStepIdx], level.cabinetLocks[curIdx]] = [
            level.cabinetLocks[curIdx],
            level.cabinetLocks[prevStepIdx]
          ];
        } else {
          const [moved] = level.cabinetLocks.splice(curIdx, 1);
          level.cabinetLocks.push(moved);
        }
        saveState();
        renderCabinetGrid();
        renderValidation();
      });
    }
    const lockCountInput = header.querySelector('.cab-lock-count');
    if (lockCountInput) {
      lockCountInput.addEventListener('change', (e) => {
        pushHistory();
        lock.count = Math.max(1, Number(e.target.value) || 1);
        lock.categoryId = null;
        saveState();
        renderCabinetGrid();
        renderValidation();
      });
    }
    const lockCatSelect = header.querySelector('.cab-lock-cat');
    if (lockCatSelect) {
      lockCatSelect.addEventListener('change', (e) => {
        pushHistory();
        lock.categoryId = e.target.value;
        lock.count = 0;
        saveState();
        renderCabinetGrid();
        renderValidation();
      });
    }
    const lockModeBtn = header.querySelector('.btn-cab-lock-mode');
    if (lockModeBtn) {
      lockModeBtn.addEventListener('click', () => {
        pushHistory();
        if (lock.categoryId != null) {
          lock.categoryId = null;
          lock.count = Math.max(1, lock.count || 3);
        } else {
          lock.categoryId = state.brush.categoryId || state.categories[0]?.id || null;
          lock.count = 0;
        }
        saveState();
        renderCabinetGrid();
        renderValidation();
      });
    }
    header.querySelector('.cabinet-kind-select').addEventListener('change', (e) => {
      pushHistory();
      cab.kind = Number(e.target.value) === CABINET_KIND.DISPENSER
        ? CABINET_KIND.DISPENSER
        : CABINET_KIND.SHELF;
      if (cab.kind === CABINET_KIND.DISPENSER) {
        cab.slots.forEach((slot, si) => {
          if (si !== DISPENSER_SLOT) slot.items = [];
        });
      }
      saveState();
      renderAll();
    });
    const insertEmptyBtn = header.querySelector('.btn-cab-insert-empty');
    if (insertEmptyBtn) {
      insertEmptyBtn.addEventListener('click', () => {
        pushHistory();
        if (!Array.isArray(level.emptyCells)) level.emptyCells = [];
        const cellIdx = getCabinetCellIndex(level, ci);
        level.emptyCells = level.emptyCells.map((c) => (c >= cellIdx ? c + 1 : c));
        level.emptyCells.push(cellIdx);
        level.emptyCells.sort((a, b) => a - b);
        saveState();
        renderAll();
      });
    }
    header.querySelector('.btn-cab-dup').addEventListener('click', () => {
      pushHistory();
      const cellIdx = getCabinetCellIndex(level, ci);
      level.cabinets.splice(ci + 1, 0, cloneData(cab));
      if (Array.isArray(level.emptyCells) && level.emptyCells.length > 0) {
        level.emptyCells = level.emptyCells.map((c) => (c > cellIdx ? c + 1 : c));
      }
      if (Array.isArray(level.cabinetLocks)) {
        level.cabinetLocks.forEach((l) => {
          if (l.cabinet > ci) l.cabinet++;
        });
      }
      saveState();
      renderAll();
    });
    header.querySelector('.btn-cab-del').addEventListener('click', () => {
      const cabItemCount = cab.slots.reduce(
        (s, sl) => s + sl.items.filter((it) => it.categoryId != null).length,
        0
      );
      if (cabItemCount > 0 && !confirm(`Delete Cabinet #${ci + 1} (contains ${cabItemCount} item(s))?`)) {
        return;
      }
      pushHistory();
      const cellIdx = getCabinetCellIndex(level, ci);
      level.cabinets.splice(ci, 1);
      if (Array.isArray(level.emptyCells) && level.emptyCells.length > 0) {
        level.emptyCells = level.emptyCells.map((c) => (c > cellIdx ? c - 1 : c));
      }
      if (Array.isArray(level.cabinetLocks)) {
        level.cabinetLocks = level.cabinetLocks
          .filter((l) => l.cabinet !== ci)
          .map((l) => (l.cabinet > ci ? { ...l, cabinet: l.cabinet - 1 } : l));
      }
      state.selectedSlot = null;
      saveState();
      renderAll();
    });
    card.appendChild(header);
    const cabCellIdx = fallingRows > 0 ? ci : getCabinetCellIndex(level, ci);
    attachCabinetCellDrag(card, header, level, cabCellIdx);

    const slotsEl = document.createElement('div');
    slotsEl.className = 'cabinet-slots';

    cab.slots.forEach((slot, si) => {
      // Dispenser only displays its 1 single queue slot (index 1)
      if (isDispenser && si !== DISPENSER_SLOT) return;

      const inactiveDispenserSlot = false;
      const cell = document.createElement('div');
      const isSelected =
        state.selectedSlot &&
        state.selectedSlot.cabIdx === ci &&
        state.selectedSlot.slotIdx === si;
      cell.className = `slot-cell ${isSelected ? 'selected' : ''} ${isDispenser ? 'dispenser-single-slot' : ''}`;
      const top = slot.items[0];
      const hasFrontItem = top && top.categoryId != null;
      cell.draggable = hasFrontItem;

      const deleteSlotHtml = !isDispenser && cab.slots.length > 1
        ? '<button type="button" class="slot-del-btn" title="Delete this slot">✕</button>'
        : '';

      if (inactiveDispenserSlot) {
        cell.innerHTML = `${deleteSlotHtml}<span class="slot-empty-label">—</span>`;
      } else {
        const backItems = slot.items.slice(1);
        const queueColumnHtml = backItems.length
          ? `<div class="slot-queue-column" title="${backItems.length} item(s) queued behind">${backItems
              .map((bi, bIdx) => {
                const layerNum = bIdx + 1;
                if (bi.categoryId == null) {
                  return `
                    <div class="slot-queue-row is-empty" data-layer-idx="${layerNum}" draggable="true" title="Layer ${layerNum}: Empty Spacer (drag to swap in cabinet or right-click to remove)">
                      <span class="slot-queue-layer">L${layerNum}</span>
                      <span class="slot-queue-thumb">∅</span>
                      <span class="slot-queue-name">Empty</span>
                    </div>
                  `;
                }
                const bCat = getCategory(bi.categoryId);
                const bPrev = bCat?.spritePreviews?.[bi.spriteIndex];
                return `
                  <div class="slot-queue-row" data-layer-idx="${layerNum}" draggable="true" style="--chip-color:${bCat?.color || '#64748b'}" title="Layer ${layerNum}: ${escapeHtml(bCat?.displayName || '?')} #${bi.spriteIndex} (drag to swap in cabinet or right-click to remove)">
                    <span class="slot-queue-layer">L${layerNum}</span>
                    <span class="slot-queue-thumb">${bPrev ? `<img src="${bPrev}" alt="" />` : `#${bi.spriteIndex}`}</span>
                    <span class="slot-queue-name">${escapeHtml(bCat?.displayName || '?')}</span>
                  </div>
                `;
              })
              .join('')}</div>`
          : '';

        const quickAddHtml = '<button type="button" class="slot-quick-add" title="Queue current brush item behind this slot">+</button>';
        const queueDropHtml = slot.items.length > 0
          ? '<div class="slot-queue-dropzone">↓ Drag here to queue</div>'
          : '';

        if (!hasFrontItem) {
          const layerBadge = slot.items.length > 0 ? `<span class="slot-stack-badge">×${slot.items.length}</span>` : '';
          cell.innerHTML = `${quickAddHtml}${deleteSlotHtml}${layerBadge}<span class="slot-empty-label">Empty</span>${queueColumnHtml}${queueDropHtml}`;
        } else {
          const cat = getCategory(top.categoryId);
          const preview = cat?.spritePreviews?.[top.spriteIndex];
          const hasBack = backItems.length > 0;
          cell.style.setProperty('--cat-color', cat?.color || '#6366f1');
          cell.innerHTML = `
            ${quickAddHtml}
            ${deleteSlotHtml}
            ${hasBack ? `<span class="slot-stack-badge">×${slot.items.length}</span>` : ''}
            <div class="slot-item-visual ${preview ? 'has-img' : ''} ${hasBack ? 'is-queue-top' : ''}">
              ${preview ? `<img src="${preview}" alt="" />` : `#${top.spriteIndex}`}
            </div>
            <div class="slot-item-name">${escapeHtml(cat?.displayName || 'Unknown')}</div>
            <div class="slot-item-idx">idx ${top.spriteIndex}</div>
            ${queueColumnHtml}
            ${queueDropHtml}
          `;
        }

        // Interactions & drag-and-drop for queued back items (Layer 1+)
        cell.querySelectorAll('.slot-queue-row').forEach((qRow) => {
          const layerIdx = Number(qRow.dataset.layerIdx);

          qRow.addEventListener('click', (e) => {
            e.stopPropagation();
            state.selectedSlot = { cabIdx: ci, slotIdx: si };
            if (state.toolMode === 'paint') {
              if (!state.brush.categoryId) {
                toast('Create a category first!', 'err');
                return;
              }
              pushHistory();
              slot.items[layerIdx] = {
                categoryId: state.brush.categoryId,
                spriteIndex: state.brush.spriteIndex
              };
              saveState();
              renderCabinetGrid();
              renderSlotInspector();
              renderValidation();
              return;
            }
            if (state.toolMode === 'stack') {
              if (!state.brush.categoryId) {
                toast('Create a category first!', 'err');
                return;
              }
              pushHistory();
              slot.items.splice(layerIdx + 1, 0, {
                categoryId: state.brush.categoryId,
                spriteIndex: state.brush.spriteIndex
              });
              saveState();
              renderCabinetGrid();
              renderSlotInspector();
              renderValidation();
              return;
            }
            renderCabinetGrid();
            renderSlotInspector();
          });

          qRow.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            e.stopPropagation();
            pushHistory();
            slot.items.splice(layerIdx, 1);
            state.selectedSlot = { cabIdx: ci, slotIdx: si };
            saveState();
            renderCabinetGrid();
            renderSlotInspector();
            renderValidation();
          });

          qRow.addEventListener('dragstart', (e) => {
            e.stopPropagation();
            dragPayload = { cabIdx: ci, slotIdx: si, layerIdx };
            qRow.classList.add('dragging-item');
            card.classList.add('is-dragging-cabinet');
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', `${ci}:${si}:${layerIdx}`);
          });

          qRow.addEventListener('dragend', (e) => {
            e.stopPropagation();
            dragPayload = null;
            qRow.classList.remove('dragging-item');
            card.classList.remove('is-dragging-cabinet');
            els.cabinetGrid.querySelectorAll('.drag-over').forEach((el) => el.classList.remove('drag-over'));
          });

          qRow.addEventListener('dragover', (e) => {
            const canAcceptPalette = paletteDragPayload != null;
            const canAcceptSameCab =
              dragPayload != null &&
              dragPayload.cabIdx === ci &&
              !(dragPayload.slotIdx === si && dragPayload.layerIdx === layerIdx);
            if (!canAcceptPalette && !canAcceptSameCab) return;
            e.preventDefault();
            e.stopPropagation();
            e.dataTransfer.dropEffect = canAcceptPalette ? 'copy' : 'move';
            qRow.classList.add('drag-over');
            cell.classList.remove('drag-over');
          });

          qRow.addEventListener('dragleave', () => {
            qRow.classList.remove('drag-over');
          });

          qRow.addEventListener('drop', (e) => {
            e.preventDefault();
            e.stopPropagation();
            qRow.classList.remove('drag-over');
            card.classList.remove('is-dragging-cabinet');
            els.cabinetGrid.classList.remove('is-dragging-palette');

            if (paletteDragPayload) {
              const { categoryId, spriteIndex } = paletteDragPayload;
              paletteDragPayload = null;
              pushHistory();
              slot.items[layerIdx] = { categoryId, spriteIndex };
              state.selectedSlot = { cabIdx: ci, slotIdx: si };
              saveState();
              renderCabinetGrid();
              renderSlotInspector();
              renderValidation();
              return;
            }

            if (!dragPayload || dragPayload.cabIdx !== ci) return;
            const { cabIdx: fromC, slotIdx: fromS, layerIdx: fromL } = dragPayload;
            dragPayload = null;
            if (fromS === si && fromL === layerIdx) return;

            const fromSlot = level.cabinets[fromC]?.slots[fromS];
            if (!fromSlot || !fromSlot.items[fromL] || !slot.items[layerIdx]) return;

            pushHistory();
            const tmp = fromSlot.items[fromL];
            fromSlot.items[fromL] = slot.items[layerIdx];
            slot.items[layerIdx] = tmp;
            state.selectedSlot = { cabIdx: ci, slotIdx: si };
            saveState();
            renderCabinetGrid();
            renderSlotInspector();
            renderValidation();
          });
        });

        const queueDropzone = cell.querySelector('.slot-queue-dropzone');
        if (queueDropzone) {
          queueDropzone.addEventListener('dragover', (e) => {
            const canAcceptPalette = paletteDragPayload != null;
            const canAcceptSameCab =
              dragPayload != null &&
              dragPayload.cabIdx === ci &&
              !(dragPayload.slotIdx === si && dragPayload.layerIdx === 0);
            if (!canAcceptPalette && !canAcceptSameCab) return;
            e.preventDefault();
            e.stopPropagation();
            e.dataTransfer.dropEffect = canAcceptPalette ? 'copy' : 'move';
            queueDropzone.classList.add('drag-over');
            cell.classList.remove('drag-over');
          });
          queueDropzone.addEventListener('dragleave', () => {
            queueDropzone.classList.remove('drag-over');
          });
          queueDropzone.addEventListener('drop', (e) => {
            e.preventDefault();
            e.stopPropagation();
            queueDropzone.classList.remove('drag-over');
            card.classList.remove('is-dragging-cabinet');
            els.cabinetGrid.classList.remove('is-dragging-palette');

            if (paletteDragPayload) {
              const { categoryId, spriteIndex } = paletteDragPayload;
              paletteDragPayload = null;
              pushHistory();
              slot.items.push({ categoryId, spriteIndex });
              state.selectedSlot = { cabIdx: ci, slotIdx: si };
              saveState();
              renderCabinetGrid();
              renderSlotInspector();
              renderValidation();
              return;
            }

            if (!dragPayload || dragPayload.cabIdx !== ci) return;
            const { cabIdx: fromC, slotIdx: fromS, layerIdx: fromL } = dragPayload;
            dragPayload = null;
            if (fromS === si && fromL === slot.items.length - 1) return;

            const fromSlot = level.cabinets[fromC]?.slots[fromS];
            if (!fromSlot || !fromSlot.items[fromL]) return;

            pushHistory();
            const [moved] = fromSlot.items.splice(fromL, 1);
            slot.items.push(moved);
            state.selectedSlot = { cabIdx: ci, slotIdx: si };
            saveState();
            renderCabinetGrid();
            renderSlotInspector();
            renderValidation();
          });
        }

        const quickAddBtn = cell.querySelector('.slot-quick-add');
        if (quickAddBtn) {
          quickAddBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (!state.brush.categoryId) {
              toast('Create a category first!', 'err');
              return;
            }
            pushHistory();
            slot.items.push({
              categoryId: state.brush.categoryId,
              spriteIndex: state.brush.spriteIndex
            });
            state.selectedSlot = { cabIdx: ci, slotIdx: si };
            saveState();
            renderCabinetGrid();
            renderSlotInspector();
            renderValidation();
          });
        }
      }

      const delSlotBtn = cell.querySelector('.slot-del-btn');
      if (delSlotBtn) {
        delSlotBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (cab.slots.length <= 1) return;
          pushHistory();
          cab.slots.splice(si, 1);
          if (state.selectedSlot && state.selectedSlot.cabIdx === ci) {
            state.selectedSlot = null;
          }
          saveState();
          renderAll();
        });
      }

      // Click handler
      cell.addEventListener('click', () => {
        if (inactiveDispenserSlot) return;
        state.selectedSlot = { cabIdx: ci, slotIdx: si };
        if (state.toolMode === 'inspect') {
          renderCabinetGrid();
          renderSlotInspector();
          return;
        }
        if (!state.brush.categoryId) {
          toast('Create a category first!', 'err');
          return;
        }
        pushHistory();
        const newItem = {
          categoryId: state.brush.categoryId,
          spriteIndex: state.brush.spriteIndex
        };
        if (state.toolMode === 'paint') {
          if (slot.items.length === 0) {
            slot.items.push(newItem);
          } else {
            slot.items[0] = newItem;
          }
        } else if (state.toolMode === 'stack') {
          slot.items.push(newItem);
        }
        saveState();
        renderCabinetGrid();
        renderSlotInspector();
        renderValidation();
      });

      // Right-click to pop top item
      cell.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        if (inactiveDispenserSlot || slot.items.length === 0) return;
        pushHistory();
        slot.items.shift();
        saveState();
        renderCabinetGrid();
        renderSlotInspector();
        renderValidation();
      });

      // Drag and drop between slots (swap & queue ONLY within the same cabinet)
      cell.addEventListener('dragstart', (e) => {
        if (!hasFrontItem) return;
        dragPayload = { cabIdx: ci, slotIdx: si, layerIdx: 0 };
        cell.classList.add('dragging-source');
        card.classList.add('is-dragging-cabinet');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', `${ci}:${si}:0`);
      });
      cell.addEventListener('dragend', () => {
        dragPayload = null;
        cell.classList.remove('dragging-source');
        card.classList.remove('is-dragging-cabinet');
        els.cabinetGrid.querySelectorAll('.drag-over').forEach((el) => el.classList.remove('drag-over'));
      });
      cell.addEventListener('dragover', (e) => {
        if (inactiveDispenserSlot) return;
        const canAcceptPalette = paletteDragPayload != null;
        const canAcceptSameCab =
          dragPayload != null &&
          dragPayload.cabIdx === ci &&
          !(dragPayload.slotIdx === si && dragPayload.layerIdx === 0);
        if (!canAcceptPalette && !canAcceptSameCab) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = canAcceptPalette ? 'copy' : 'move';
        cell.classList.add('drag-over');
      });
      cell.addEventListener('dragleave', (e) => {
        if (!cell.contains(e.relatedTarget)) {
          cell.classList.remove('drag-over');
        }
      });
      cell.addEventListener('drop', (e) => {
        e.preventDefault();
        cell.classList.remove('drag-over');
        card.classList.remove('is-dragging-cabinet');
        els.cabinetGrid.classList.remove('is-dragging-palette');
        if (inactiveDispenserSlot) return;

        if (paletteDragPayload) {
          const { categoryId, spriteIndex } = paletteDragPayload;
          paletteDragPayload = null;
          pushHistory();
          const newItem = { categoryId, spriteIndex };
          if (slot.items.length === 0) {
            slot.items.push(newItem);
          } else {
            slot.items[0] = newItem;
          }
          state.selectedSlot = { cabIdx: ci, slotIdx: si };
          saveState();
          renderCabinetGrid();
          renderSlotInspector();
          renderValidation();
          return;
        }

        if (!dragPayload) return;
        const { cabIdx: fromC, slotIdx: fromS, layerIdx: fromL } = dragPayload;
        dragPayload = null;
        // Only allow swapping within the same cabinet
        if (fromC !== ci) return;
        if (fromS === si && fromL === 0) return;

        const fromSlot = level.cabinets[fromC]?.slots[fromS];
        if (!fromSlot || fromSlot.items.length === 0) return;

        pushHistory();
        if (fromL === 0) {
          // Front-to-slot drop in same cabinet: swap entire slot queues
          const tempItems = fromSlot.items;
          fromSlot.items = slot.items;
          slot.items = tempItems;
        } else {
          // Queued item dropped onto front slot in same cabinet: swap with Layer 0 (or move to front if empty)
          if (slot.items.length === 0) {
            const [moved] = fromSlot.items.splice(fromL, 1);
            slot.items.push(moved);
          } else {
            const tmp = fromSlot.items[fromL];
            fromSlot.items[fromL] = slot.items[0];
            slot.items[0] = tmp;
          }
        }
        state.selectedSlot = { cabIdx: ci, slotIdx: si };
        saveState();
        renderCabinetGrid();
        renderSlotInspector();
        renderValidation();
      });

      slotsEl.appendChild(cell);
    });

    if (!isDispenser) {
      const addSlotBtn = document.createElement('button');
      addSlotBtn.type = 'button';
      addSlotBtn.className = 'slot-add-tile';
      addSlotBtn.title = 'Add slot to this cabinet';
      addSlotBtn.textContent = '+';
      addSlotBtn.addEventListener('click', () => {
        pushHistory();
        cab.slots.push({ items: [] });
        saveState();
        renderCabinetGrid();
        renderValidation();
      });
      slotsEl.appendChild(addSlotBtn);
    }

    if (lock) {
      const lockCat = lock.categoryId != null ? getCategory(lock.categoryId) : null;
      const lockIcon = lockCat?.spritePreviews?.[0];
      const coreContent = lock.categoryId != null
        ? (lockIcon ? `<img src="${lockIcon}" alt="" />` : escapeHtml((lockCat?.displayName || '?').slice(0, 2)))
        : String(Math.max(1, lock.count || 1));
      const overlay = document.createElement('div');
      overlay.className = 'cabinet-lock-overlay';
      overlay.innerHTML = `
        <svg class="cabinet-lock-chains" viewBox="0 0 240 120" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="chainGradEd_${ci}" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#f1f5f9"/>
              <stop offset="50%" stop-color="#94a3b8"/>
              <stop offset="100%" stop-color="#475569"/>
            </linearGradient>
          </defs>
          <g stroke="#1e293b" stroke-width="11" stroke-linecap="round" stroke-dasharray="14 8" fill="none">
            <line x1="36" y1="6" x2="204" y2="114"/>
            <line x1="204" y1="6" x2="36" y2="114"/>
          </g>
          <g stroke="url(#chainGradEd_${ci})" stroke-width="7" stroke-linecap="round" stroke-dasharray="14 8" fill="none">
            <line x1="36" y1="6" x2="204" y2="114"/>
            <line x1="204" y1="6" x2="36" y2="114"/>
          </g>
          <g stroke="#e2e8f0" stroke-width="2" stroke-linecap="round" stroke-dasharray="8 14" stroke-dashoffset="-2" fill="none">
            <line x1="36" y1="6" x2="204" y2="114"/>
            <line x1="204" y1="6" x2="36" y2="114"/>
          </g>
        </svg>
        <div class="cabinet-lock-padlock">
          <div class="padlock-shackle"></div>
          <div class="padlock-body">
            <div class="padlock-core">${coreContent}</div>
          </div>
        </div>
      `;
      slotsEl.appendChild(overlay);
    }

    card.appendChild(slotsEl);
    card.dataset.cabIdx = String(ci);
    cardsByIndex.push(card);
  });

  if (fallingRows > 0 && cardsByIndex.length > 0) {
    // Mirror Unity BoardView.PlaceInStack: Row 1 (#1..#cols) at the BOTTOM, higher rows stacked ABOVE
    const totalRows = Math.ceil(cardsByIndex.length / cols);
    const hiddenRows = Math.max(0, totalRows - fallingRows);

    for (let r = totalRows - 1; r >= 0; r--) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        if (idx < cardsByIndex.length) {
          els.cabinetGrid.appendChild(cardsByIndex[idx]);
        } else {
          const spacer = document.createElement('div');
          spacer.className = 'cabinet-falling-spacer';
          els.cabinetGrid.appendChild(spacer);
        }
      }
      if (r === fallingRows) {
        const cutoff = document.createElement('div');
        cutoff.className = 'editor-falling-cutoff';
        cutoff.textContent = `▲ Waiting above (${hiddenRows} hidden row${hiddenRows > 1 ? 's' : ''}) · ▼ Visible on board (${fallingRows} row${fallingRows > 1 ? 's' : ''})`;
        els.cabinetGrid.appendChild(cutoff);
      }
    }
  } else if (emptyCells.length > 0) {
    const emptySet = new Set(emptyCells);
    const totalCells = cardsByIndex.length + emptySet.size;
    let cabCursor = 0;

    for (let cellIdx = 0; cellIdx < totalCells; cellIdx++) {
      if (emptySet.has(cellIdx)) {
        const insertCabPos = cabCursor;
        const emptyCard = document.createElement('div');
        emptyCard.className = 'cabinet-card cabinet-empty-cell';
        emptyCard.innerHTML = `
          <div class="cabinet-header">
            <div class="cabinet-title-group">
              <span class="cab-drag-grip" title="Drag header to swap empty cell position">⠿</span>
              <span class="cabinet-title">Empty · Cell #${cellIdx}</span>
            </div>
            <div class="cabinet-actions">
              <button type="button" class="icon-btn btn-empty-fill" title="Replace with a new Shelf cabinet">+ Cab</button>
              <button type="button" class="icon-btn btn-empty-del" title="Remove empty cell">✕</button>
            </div>
          </div>
          <div class="empty-cell-body">
            <span class="empty-cell-x">✕</span>
            <span class="empty-cell-label">Empty Cell (no cabinet)</span>
          </div>
        `;
        attachCabinetCellDrag(emptyCard, emptyCard.querySelector('.cabinet-header'), level, cellIdx);
        emptyCard.querySelector('.btn-empty-fill').addEventListener('click', () => {
          pushHistory();
          level.emptyCells = (level.emptyCells || []).filter((c) => c !== cellIdx);
          level.cabinets.splice(insertCabPos, 0, {
            kind: CABINET_KIND.SHELF,
            slots: [{ items: [] }, { items: [] }, { items: [] }]
          });
          if (Array.isArray(level.cabinetLocks)) {
            level.cabinetLocks.forEach((l) => {
              if (l.cabinet >= insertCabPos) l.cabinet++;
            });
          }
          saveState();
          renderAll();
        });
        emptyCard.querySelector('.btn-empty-del').addEventListener('click', () => {
          pushHistory();
          level.emptyCells = (level.emptyCells || [])
            .filter((c) => c !== cellIdx)
            .map((c) => (c > cellIdx ? c - 1 : c));
          saveState();
          renderAll();
        });
        els.cabinetGrid.appendChild(emptyCard);
      } else if (cabCursor < cardsByIndex.length) {
        els.cabinetGrid.appendChild(cardsByIndex[cabCursor++]);
      }
    }
    while (cabCursor < cardsByIndex.length) {
      els.cabinetGrid.appendChild(cardsByIndex[cabCursor++]);
    }
  } else {
    cardsByIndex.forEach((card) => els.cabinetGrid.appendChild(card));
  }

  renderSelectionToolbar();
  applyCanvasZoom();
}

function applyCanvasZoom() {
  if (!els.cabinetGrid) return;
  els.cabinetGrid.style.zoom = String(canvasZoom);
  if (els.zoomLabel) {
    els.zoomLabel.textContent = `${Math.round(canvasZoom * 100)}%`;
  }
}

function renderSelectionToolbar() {
  if (!els.selectionToolbar) return;
  const level = getActiveLevel();
  const sel = state.selectedSlot;
  const slot = sel && level.cabinets[sel.cabIdx]?.slots[sel.slotIdx];
  if (!slot) {
    els.selectionToolbar.classList.add('hidden');
    return;
  }
  els.selectionToolbar.classList.remove('hidden');
  els.selectionToolbarLabel.textContent = `Selected: Cab #${sel.cabIdx + 1} · Slot #${sel.slotIdx + 1} (${slot.items.length} layer${slot.items.length === 1 ? '' : 's'})`;
  if (els.btnCtxPasteSlot) {
    els.btnCtxPasteSlot.disabled = !Array.isArray(clipboardSlotItems);
  }
  if (els.btnCtxClearSlot) {
    els.btnCtxClearSlot.disabled = slot.items.length === 0;
  }
}

function focusValidationTarget(target) {
  if (!target) return;
  const level = getActiveLevel();
  if (target.cabIdx !== undefined && target.slotIdx !== undefined && level.cabinets[target.cabIdx]?.slots[target.slotIdx]) {
    state.selectedSlot = { cabIdx: target.cabIdx, slotIdx: target.slotIdx };
    renderCabinetGrid();
    renderSlotInspector();
  }
  const cabCard = els.cabinetGrid?.querySelector(`.cabinet-card[data-cab-idx="${target.cabIdx}"]`);
  if (cabCard) {
    cabCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
    cabCard.classList.remove('cabinet-flash');
    void cabCard.offsetWidth;
    cabCard.classList.add('cabinet-flash');
  }
}

function renderSlotInspector() {
  const level = getActiveLevel();
  const sel = state.selectedSlot;
  if (!sel || !level.cabinets[sel.cabIdx]?.slots[sel.slotIdx]) {
    els.inspectorSlotLabel.textContent = 'None selected';
    els.slotInspectorBody.innerHTML =
      '<p class="empty-hint">Click any slot (or switch to Inspect mode) to view and edit stacked item layers.</p>';
    return;
  }

  const slot = level.cabinets[sel.cabIdx].slots[sel.slotIdx];
  els.inspectorSlotLabel.textContent = `Cab #${sel.cabIdx + 1} · Slot #${sel.slotIdx + 1}`;
  els.slotInspectorBody.innerHTML = '';

  const addBtnRow = document.createElement('div');
  addBtnRow.style.display = 'flex';
  addBtnRow.style.gap = '6px';
  addBtnRow.innerHTML = `
    <button class="btn btn-secondary btn-xs flex-1" id="btnPushLayer">+ Brush</button>
    <button class="btn btn-ghost btn-xs" id="btnPushSpacer" title="Push empty back-layer spacer">+ Empty</button>
    <button class="btn btn-ghost btn-xs btn-danger-hover" id="btnClearSlot" ${slot.items.length === 0 ? 'disabled' : ''}>Clear</button>
  `;
  addBtnRow.querySelector('#btnPushLayer').addEventListener('click', () => {
    if (!state.brush.categoryId) return;
    pushHistory();
    slot.items.push({
      categoryId: state.brush.categoryId,
      spriteIndex: state.brush.spriteIndex
    });
    saveState();
    renderCabinetGrid();
    renderSlotInspector();
    renderValidation();
  });
  addBtnRow.querySelector('#btnPushSpacer').addEventListener('click', () => {
    pushHistory();
    slot.items.push({ categoryId: null, spriteIndex: 0 });
    saveState();
    renderCabinetGrid();
    renderSlotInspector();
    renderValidation();
  });
  addBtnRow.querySelector('#btnClearSlot').addEventListener('click', () => {
    pushHistory();
    slot.items = [];
    saveState();
    renderCabinetGrid();
    renderSlotInspector();
    renderValidation();
  });
  els.slotInspectorBody.appendChild(addBtnRow);

  if (slot.items.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'empty-hint';
    empty.textContent = 'Slot is empty.';
    els.slotInspectorBody.appendChild(empty);
    return;
  }

  slot.items.forEach((item, layerIdx) => {
    const isEmptySpacer = item.categoryId == null;
    const cat = isEmptySpacer ? null : getCategory(item.categoryId);
    const row = document.createElement('div');
    row.className = `stack-item-row ${isEmptySpacer ? 'empty-spacer' : ''}`;
    row.style.setProperty('--cat-color', cat?.color || '#64748b');

    const catOptions =
      `<option value="" ${isEmptySpacer ? 'selected' : ''}>— Empty Spacer (null) —</option>` +
      buildCategoryOptionsHtml(item.categoryId);

    const maxIdx = Math.max(0, (cat?.itemSprites.length || 1) - 1);
    const preview = cat?.spritePreviews?.[item.spriteIndex];

    row.innerHTML = `
      <div class="stack-item-top">
        <span class="stack-item-label">
          <span class="stack-item-thumb">${isEmptySpacer ? '∅' : (preview ? `<img src="${preview}" alt="" />` : `#${item.spriteIndex}`)}</span>
          ${layerIdx === 0 ? 'Front (Layer 0)' : `Back (Layer ${layerIdx})`}
        </span>
        <div class="btn-group">
          <button class="icon-btn btn-up" title="Move toward front" ${layerIdx === 0 ? 'disabled' : ''}>↑</button>
          <button class="icon-btn btn-dn" title="Move toward back" ${layerIdx === slot.items.length - 1 ? 'disabled' : ''}>↓</button>
          <button class="icon-btn btn-rm" title="Remove layer">✕</button>
        </div>
      </div>
      <div class="stack-item-controls">
        <select class="select-input select-sm layer-cat">${catOptions}</select>
        <input type="number" min="0" max="${maxIdx}" value="${item.spriteIndex}" class="num-input layer-idx" style="width:100%" title="spriteIndex" ${isEmptySpacer ? 'disabled' : ''} />
      </div>
    `;

    row.querySelector('.layer-cat').addEventListener('change', (e) => {
      pushHistory();
      const val = e.target.value;
      if (!val) {
        item.categoryId = null;
        item.spriteIndex = 0;
      } else {
        item.categoryId = val;
        const newCat = getCategory(item.categoryId);
        if (newCat && item.spriteIndex >= newCat.itemSprites.length) {
          item.spriteIndex = 0;
        }
      }
      saveState();
      renderCabinetGrid();
      renderSlotInspector();
      renderValidation();
    });
    row.querySelector('.layer-idx').addEventListener('change', (e) => {
      pushHistory();
      item.spriteIndex = Math.max(0, Number(e.target.value) || 0);
      saveState();
      renderCabinetGrid();
      renderSlotInspector();
      renderValidation();
    });
    row.querySelector('.btn-up').addEventListener('click', () => {
      if (layerIdx === 0) return;
      pushHistory();
      [slot.items[layerIdx - 1], slot.items[layerIdx]] = [slot.items[layerIdx], slot.items[layerIdx - 1]];
      saveState();
      renderCabinetGrid();
      renderSlotInspector();
    });
    row.querySelector('.btn-dn').addEventListener('click', () => {
      if (layerIdx >= slot.items.length - 1) return;
      pushHistory();
      [slot.items[layerIdx + 1], slot.items[layerIdx]] = [slot.items[layerIdx], slot.items[layerIdx + 1]];
      saveState();
      renderCabinetGrid();
      renderSlotInspector();
    });
    row.querySelector('.btn-rm').addEventListener('click', () => {
      pushHistory();
      slot.items.splice(layerIdx, 1);
      saveState();
      renderCabinetGrid();
      renderSlotInspector();
      renderValidation();
    });

    els.slotInspectorBody.appendChild(row);
  });
}

function renderValidation() {
  const level = getActiveLevel();
  const report = validateLevel(level, state.categories);
  scheduleSolve();

  els.validationBadge.className = `badge badge-${report.status}`;
  els.validationBadge.textContent =
    report.status === 'ok' ? 'Balanced ✓' : report.status === 'warn' ? 'Warnings' : 'Issues Found';

  // Balance rows (family-aware for parent-child categories)
  els.balanceTable.innerHTML = '';
  report.balance.forEach((b) => {
    const row = document.createElement('div');
    row.className = 'balance-row';
    const isOk = b.familyBalanced !== undefined ? b.familyBalanced : b.delta === 0;
    const badgeClass = isOk ? 'badge-ok' : 'badge-err';
    const deltaLabel =
      b.delta === 0
        ? 'OK'
        : isOk && b.parentName && b.delta > 0
          ? `+${b.delta} → ${b.parentName}`
          : isOk && b.delta < 0
            ? 'Family OK'
            : b.delta > 0
              ? `+${b.delta}`
              : `${b.delta}`;
    const parentTag = b.parentName
      ? `<span class="cat-parent-badge is-child" style="margin-left:4px;">↳ ${escapeHtml(b.parentName)}</span>`
      : '';
    row.innerHTML = `
      <span class="cat-dot" style="background:${b.color}"></span>
      <span class="balance-name">${escapeHtml(b.displayName)}${parentTag}</span>
      <span class="balance-nums">${b.items} / ${b.capacity}</span>
      <span class="badge ${badgeClass}">${deltaLabel}</span>
    `;
    els.balanceTable.appendChild(row);
  });

  // Issues list (categorized: Error / Warning / Suggestion / Info + click-to-navigate)
  els.validationList.innerHTML = '';
  if (report.info) {
    const infoDiv = document.createElement('div');
    infoDiv.className = 'val-item info';
    infoDiv.textContent = `ℹ ${report.info.cabinets} cabinets · ${report.totalItems} items · ${report.info.boxes} boxes · +${report.info.bufferMoves} buffer moves`;
    els.validationList.appendChild(infoDiv);
  }
  let visualRiskRow = null;
  if (report.visualRisk) {
    const vr = report.visualRisk;
    const meta = getVisualRiskMeta(vr.riskLevel);
    const vrDiv = document.createElement('div');
    vrDiv.className = 'val-visual-risk';
    vrDiv.id = 'validationVisualRisk';
    const pairs = Array.isArray(vr.topPairs) ? vr.topPairs.slice(0, 2) : [];
    const pairsText = pairs.length
      ? pairs
          .map((p) => `${escapeHtml(p.nameA || p.catA || '?')} ↔ ${escapeHtml(p.nameB || p.catB || '?')} (${Math.round((Number(p.confusion) || 0) * 100)}%)`)
          .join(' · ')
      : '';
    vrDiv.innerHTML = `
      <div title="Design hint only: does not affect the validation status"><span class="badge ${meta.cls}">👁 Look-alike items: ${meta.label} (${Math.round(vr.score || 0)})</span></div>
      ${pairsText ? `<div class="val-visual-risk-pairs">${pairsText}</div>` : ''}
    `;
    visualRiskRow = vrDiv;
  }
  if (report.issues.length === 0) {
    const okDiv = document.createElement('div');
    okDiv.className = 'val-item ok';
    okDiv.textContent = '✓ All category item counts match boxQueue capacities and constraints pass.';
    els.validationList.appendChild(okDiv);
  } else {
    const prefixMap = { err: '✕ ', warn: '⚠ ', suggestion: '💡 ', info: 'ℹ ' };
    report.issues.forEach((issue) => {
      const div = document.createElement('div');
      div.className = `val-item ${issue.severity} ${issue.target ? 'is-clickable' : ''}`;
      div.textContent = (prefixMap[issue.severity] || '') + issue.message;
      if (issue.target) {
        div.title = 'Click to jump to this cabinet/slot';
        div.addEventListener('click', () => focusValidationTarget(issue.target));
      }
      els.validationList.appendChild(div);
    });
  }
  if (visualRiskRow) els.validationList.appendChild(visualRiskRow);
}

// Solver & move limit suggestion
function solveInBackground(level) {
  if (!solverWorker) {
    solverWorker = new Worker(new URL('./solverWorker.js', import.meta.url), { type: 'module' });
    solverWorker.addEventListener('message', ({ data }) => {
      solverRequests.get(data.requestId)?.(data.result);
      solverRequests.delete(data.requestId);
    });
    solverWorker.addEventListener('error', () => {
      solverRequests.forEach((resolve) => resolve({ status: 'unknown' }));
      solverRequests.clear();
    });
  }
  const requestId = ++solverRequestId;
  return new Promise((resolve) => {
    solverRequests.set(requestId, resolve);
    solverWorker.postMessage({ requestId, level, categories: slimCategories() });
  });
}

// The solver only needs the hierarchy, not the preview images
function slimCategories() {
  return state.categories.map(({ id, parentId }) => ({ id, parentId }));
}

function scheduleSolve() {
  clearTimeout(solveTimer);
  const key = levelFingerprint(getActiveLevel());
  if (key === solvedKey) return;
  solvedKey = key;
  els.moveSuggestion.innerHTML = '';
  els.solverResult.className = 'val-item info';
  els.solverResult.textContent = 'Finding minimum moves…';
  solveTimer = setTimeout(async () => {
    const level = cloneData(getActiveLevel());
    const result = await solveInBackground(level);
    if (solvedKey === key) renderSolverResult(result, level.moveLimit);
  }, SOLVE_DELAY_MS);
}

function describeSolution(result, moveLimit) {
  if (result.status === 'unsolvable') {
    return { cls: 'err', text: '✕ Cannot be solved with 3 open holding slots, whatever the move limit' };
  }
  if (result.status === 'unknown') return { cls: 'info', text: 'ℹ Too complex to check for a solution' };
  if (result.minMoves === null) return { cls: 'ok', text: '✓ Solvable (minimum moves not found in time)' };
  const spare = moveLimit - result.minMoves;
  return spare < 0
    ? { cls: 'err', text: `✕ Needs at least ${result.minMoves} moves, limit is ${moveLimit}` }
    : { cls: 'ok', text: `✓ Minimum moves: ${result.minMoves} · limit ${moveLimit} (+${spare})` };
}

function renderSolverResult(result, moveLimit) {
  const { cls, text } = describeSolution(result, moveLimit);
  els.solverResult.className = `val-item ${cls}`;
  els.solverResult.textContent = text;
}

async function suggestMovesForActiveLevel() {
  const level = cloneData(getActiveLevel());
  const key = levelFingerprint(level);
  els.btnSuggestMoves.disabled = true;
  els.moveSuggestion.innerHTML = '<div class="val-item info">Playing 300 games with the Human Bot…</div>';
  await new Promise((resolve) => setTimeout(resolve, 20));
  try {
    const solution = await solveInBackground(level);
    const totalItems = level.boxQueue.reduce((sum, box) => sum + box.capacity, 0);
    // A roomy limit shows how many moves wins really take
    const roomy = { ...level, moveLimit: Math.max(totalItems * 3, level.moveLimit) };
    const report = evaluateLevelWinrate(roomy, state.categories, { trials: 300, strategy: 'human' });
    if (levelFingerprint(getActiveLevel()) !== key) {
      els.moveSuggestion.innerHTML = '';
      return;
    }
    const suggested = suggestMoveLimit({
      difficulty: level.difficulty,
      winMoves: report.winMoves,
      minMoves: solution.minMoves
    });
    if (!suggested) {
      els.moveSuggestion.innerHTML = '<div class="val-item err">✕ The Human Bot never won, so there is nothing to base a limit on</div>';
      return;
    }
    const check = evaluateLevelWinrate({ ...level, moveLimit: suggested }, state.categories, { trials: 300, strategy: 'human' });
    const tier = difficultyLabel(level.difficulty || 'normal');
    els.moveSuggestion.innerHTML = `
      <div class="val-item info move-suggestion-row">
        <span>For ${tier}: <strong>${suggested} moves</strong> (Human Bot wins ${check.winRate}%). 90% of its wins take up to ${report.winMoves.p90} moves.</span>
        ${suggested === level.moveLimit ? '' : `<button type="button" class="btn btn-primary btn-xs">Use ${suggested}</button>`}
      </div>
      ${difficultyMismatchHtml(check.winRate, level.difficulty)}`;
    els.moveSuggestion.querySelector('button')?.addEventListener('click', () => {
      pushHistory();
      getActiveLevel().moveLimit = suggested;
      saveState();
      renderParams();
      renderValidation();
    });
  } finally {
    els.btnSuggestMoves.disabled = false;
  }
}

// Tool Mode
function setToolMode(mode) {
  state.toolMode = mode;
  els.toolModeControl.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mode === mode);
  });
  if (els.cabinetGrid) {
    els.cabinetGrid.dataset.toolMode = mode;
  }
}

// Category Modal
let editingChildIds = new Set();

function renderCatChildrenChecklist() {
  if (!els.catChildrenList || !els.catChildrenGroup || !editingCategoryDraft) return;
  const hasParent = Boolean(els.catParentSelect?.value);
  els.catChildrenGroup.style.display = hasParent ? 'none' : '';
  if (hasParent) return;

  const q = (els.catChildrenSearch?.value || '').trim().toLowerCase();
  const eligible = state.categories.filter((c) => {
    if (c.id === editingCategoryDraft.id) return false;
    // Cannot adopt a category that already has its own children (max 2 tiers)
    if (getCategoryChildren(c.id, state.categories).length > 0) return false;
    if (q && !c.displayName.toLowerCase().includes(q)) return false;
    return true;
  });

  els.catChildrenList.innerHTML = '';
  if (eligible.length === 0) {
    els.catChildrenList.innerHTML = '<div class="empty-hint">No matching categories.</div>';
    return;
  }

  eligible.forEach((c) => {
    const checked = editingChildIds.has(c.id);
    const otherParent = c.parentId && c.parentId !== editingCategoryDraft.id ? getCategory(c.parentId) : null;
    const item = document.createElement('label');
    item.className = `cat-child-check ${checked ? 'is-checked' : ''}`;
    item.innerHTML = `
      <input type="checkbox" ${checked ? 'checked' : ''} />
      <span class="cat-dot" style="background:${c.color}"></span>
      <span class="cat-child-name">${escapeHtml(c.displayName)}</span>
      ${otherParent ? `<span class="muted" style="font-size:10px;">(from ${escapeHtml(otherParent.displayName)})</span>` : ''}
    `;
    item.querySelector('input').addEventListener('change', (e) => {
      if (e.target.checked) editingChildIds.add(c.id);
      else editingChildIds.delete(c.id);
      item.classList.toggle('is-checked', e.target.checked);
      if (els.catParentSelect) {
        els.catParentSelect.disabled = editingChildIds.size > 0;
      }
    });
    els.catChildrenList.appendChild(item);
  });
}

function openCategoryModal(categoryId = null, { asParentGroup = false } = {}) {
  editingCategoryId = categoryId;
  editingChildIds = new Set();
  if (els.catChildrenSearch) els.catChildrenSearch.value = '';

  if (categoryId) {
    const cat = getCategory(categoryId);
    editingCategoryDraft = cloneData(cat);
    getCategoryChildren(categoryId, state.categories).forEach((c) => editingChildIds.add(c.id));
    els.categoryModalTitle.textContent = `Edit Category: ${cat.displayName}`;
    els.btnDeleteCategoryModal.style.display = state.categories.length > 1 ? '' : 'none';
  } else {
    const nextNum = state.categories.length + 1;
    const slug = `cat${nextNum}`;
    editingCategoryDraft = {
      id: uid('cat'),
      guid: '',
      displayName: asParentGroup ? `Group_${nextNum}` : `Category_${nextNum}`,
      parentId: null,
      color: DEFAULT_COLORS[state.categories.length % DEFAULT_COLORS.length],
      itemSprites: asParentGroup ? [] : Array.from({ length: 6 }, (_, i) => `${slug}_${i}`),
      spritePreviews: {}
    };
    els.categoryModalTitle.textContent = asParentGroup
      ? 'New Parent Category Group (0 own sprites)'
      : 'New Category (CategoryData SO Struct)';
    els.btnDeleteCategoryModal.style.display = 'none';
  }

  els.catDisplayName.value = editingCategoryDraft.displayName;
  els.catColor.value = editingCategoryDraft.color;
  if (els.catParentSelect) {
    const eligibleParents = state.categories.filter(
      (c) => c.id !== editingCategoryDraft.id && !c.parentId
    );
    els.catParentSelect.innerHTML =
      `<option value="">— None (Top-level) —</option>` +
      eligibleParents
        .map(
          (c) =>
            `<option value="${c.id}" ${c.id === (editingCategoryDraft.parentId || '') ? 'selected' : ''}>${escapeHtml(c.displayName)}</option>`
        )
        .join('');
    els.catParentSelect.disabled = editingChildIds.size > 0;
    if (els.catParentHint) {
      els.catParentHint.textContent =
        editingChildIds.size > 0
          ? `Has ${editingChildIds.size} child category(ies) (max 2 tiers).`
          : 'Items in a child category also fit into its parent category box (a level uses either parent OR child boxes, never both).';
    }
  }
  renderCatChildrenChecklist();
  renderSpriteEditorList();
  els.categoryModal.classList.remove('hidden');
}

function renderSpriteEditorList() {
  els.spriteEditorList.innerHTML = '';
  if (editingCategoryDraft.itemSprites.length === 0) {
    els.spriteEditorList.innerHTML =
      '<div class="empty-hint">No sprites (valid for parent-only categories that group child categories).</div>';
    return;
  }
  editingCategoryDraft.itemSprites.forEach((spriteName, idx) => {
    const row = document.createElement('div');
    row.className = 'sprite-editor-row';
    const preview = editingCategoryDraft.spritePreviews?.[idx];
    row.innerHTML = `
      <div class="sprite-thumb">${preview ? `<img src="${preview}" alt="" />` : idx}</div>
      <input type="text" class="text-input flex-1 sprite-name-input" value="${escapeHtml(spriteName)}" />
      <button class="icon-btn btn-rm-sprite" title="Remove sprite">✕</button>
    `;
    row.querySelector('.sprite-name-input').addEventListener('input', (e) => {
      editingCategoryDraft.itemSprites[idx] = e.target.value;
    });
    row.querySelector('.btn-rm-sprite').addEventListener('click', () => {
      editingCategoryDraft.itemSprites.splice(idx, 1);
      // Shift previews
      const newPreviews = {};
      Object.entries(editingCategoryDraft.spritePreviews || {}).forEach(([k, v]) => {
        const ki = Number(k);
        if (ki < idx) newPreviews[ki] = v;
        else if (ki > idx) newPreviews[ki - 1] = v;
      });
      editingCategoryDraft.spritePreviews = newPreviews;
      renderSpriteEditorList();
    });
    els.spriteEditorList.appendChild(row);
  });
}

function resizeImageToDataUrl(file, maxSize = 96) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/png'));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

// JSON & C# Modal (uses saved level)
function openJsonModal() {
  if (isLevelDirty()) {
    toast('Showing last saved level — click Save to apply current edits.', 'info');
  }
  els.jsonFormatSelect.value = state.jsonFormat;
  renderJsonModalContent();
  els.jsonModal.classList.remove('hidden');
}

function renderJsonModalContent() {
  const level = getSavedActiveLevel();
  els.jsonTabControl.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === state.jsonTab);
  });
  els.jsonFormatOptions.style.display = 'flex';

  if (state.jsonTab === 'json') {
    const obj = exportLevelToJson(level, state.categories, state.jsonFormat);
    els.jsonPreviewCode.textContent = JSON.stringify(obj, null, 2);
  } else {
    els.jsonPreviewCode.textContent = generateCSharpStructs(state.jsonFormat);
  }
}

function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

function levelJsonText(level) {
  return JSON.stringify(exportLevelToJson(level, state.categories, state.jsonFormat), null, 2);
}

function downloadActiveLevelJson() {
  if (isLevelDirty()) {
    toast('Exporting last saved level — click Save first to include new edits.', 'info');
  }
  const level = getSavedActiveLevel();
  const fileName = `${level.levelName || 'Level'}.json`;
  downloadBlob(new Blob([levelJsonText(level)], { type: 'application/json' }), fileName);
  toast(`Exported ${fileName}`, 'ok');
}

// One zip of saved levels: unzip it and pick the folder in Unity's importer
function downloadAllLevels() {
  const broken = state.levels.filter((l) => validateLevel(l, state.categories).status === 'err');
  if (
    broken.length > 0 &&
    !confirm(`${broken.length} level(s) have errors and Unity will reject them: ${broken.map((l) => l.levelName).join(', ')}. Export anyway?`)
  ) {
    return;
  }
  const files = state.levels.map((level) => ({
    name: `${level.levelName.replace(/[^a-zA-Z0-9_-]+/g, '_') || level.id}.json`,
    text: levelJsonText(level)
  }));
  downloadBlob(createZip(files), 'levels.zip');
  toast(`Exported ${files.length} saved levels${isLevelDirty() ? ' (unsaved edits not included)' : ''}`, 'ok');
}

// Import (.json or Unity .asset): kept in this browser until pushed from ☁
function addImportedLevel(level) {
  const sameNamed = findSameNamedLevel(level.levelName);
  if (sameNamed) {
    if (!confirm(`"${level.levelName}" already exists. Replace it with the imported file? (The current version goes to History)`)) {
      return false;
    }
    recordVersionSnapshot(sameNamed, 'Before import');
    level.id = sameNamed.id;
    level.difficulty = level.difficulty ?? sameNamed.difficulty;
    state.levels[state.levels.indexOf(sameNamed)] = level;
  } else {
    state.levels.push(level);
  }
  state.activeLevelId = level.id;
  return true;
}

async function handleFileImport(files) {
  if (!files || !files.length) return;
  if (!confirmDiscardIfDirty()) return;
  let importedLevels = 0;
  let importedCats = 0;

  for (const file of files) {
    const text = await file.text();
    try {
      if (file.name.endsWith('.json') || text.trim().startsWith('{')) {
        const parsed = JSON.parse(text);
        if (Array.isArray(parsed?.categories) && !Array.isArray(parsed?.cabinets)) {
          const catRes = importCategoriesCatalog(parsed, state.categories);
          state.categories = catRes.categories;
          importedCats += Math.max(1, catRes.updatedCount + catRes.createdNames.length);
        } else {
          const res = importLevelFromJson(parsed, state.categories);
          state.categories = res.categories;
          if (addImportedLevel(normalizeLevel(res.level))) importedLevels++;
        }
      } else {
        const res = parseUnityAsset(text, state.categories);
        state.categories = res.categories;
        if (res.type !== 'level') importedCats++;
        else if (addImportedLevel(normalizeLevel(res.level))) importedLevels++;
      }
    } catch (err) {
      toast(`Failed to import ${file.name}: ${err.message}`, 'err');
    }
  }

  state.selectedSlot = null;
  loadWorkingLevelFromSaved();
  persistSavedState();
  renderAll();

  if (importedLevels || importedCats) {
    const parts = [];
    if (importedLevels) parts.push(`${importedLevels} level(s)`);
    if (importedCats) parts.push(`${importedCats} category(ies)`);
    const hint = importedLevels && cloudConfig.workerUrl ? ' — in this browser only, click ☁ to push' : '';
    toast(`Imported ${parts.join(' & ')}${hint}`, 'ok');
  }
}

// Event Wiring
function bindEvents() {
  // Close modals
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.closeModal === 'playtestModal' && playtestSession) {
        playtestSession.stopAutoplay();
      }
      document.getElementById(btn.dataset.closeModal).classList.add('hidden');
    });
  });
  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) {
        if (backdrop.id === 'playtestModal' && playtestSession) {
          playtestSession.stopAutoplay();
        }
        backdrop.classList.add('hidden');
      }
    });
  });

  // Cloud Sync Modal
  els.btnCloudSync?.addEventListener('click', openCloudModal);
  document.getElementById('btnCopyTeamLink')?.addEventListener('click', async () => {
    const url = (els.cloudWorkerUrl.value || cloudConfig.workerUrl || DEFAULT_WORKER_URL).trim().replace(/\/+$/, '');
    const key = (els.cloudApiKey.value || cloudConfig.apiKey || '').trim();
    const base = window.location.origin + window.location.pathname;
    const params = new URLSearchParams();
    if (key) params.set('key', key);
    if (url && url !== DEFAULT_WORKER_URL) params.set('worker', url);
    const shareUrl = params.toString() ? `${base}?${params.toString()}` : base;
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast('Copied 1-click Team Link to clipboard!', 'ok');
    } catch {
      toast('Could not copy link', 'err');
    }
  });
  els.btnSaveCloudConfig?.addEventListener('click', async () => {
    const url = els.cloudWorkerUrl.value.trim().replace(/\/+$/, '');
    if (!url) {
      toast('Enter your Cloudflare Worker URL', 'err');
      return;
    }
    cloudConfig = { workerUrl: url, apiKey: els.cloudApiKey.value.trim() };
    lastCloudUpdatedAt = null;
    cloudChecksConflicts = false;
    cloudStatus = 'checking';
    saveCloudConfig();
    els.cloudModal.classList.add('hidden');
    await syncLevelsFromCloud(false);
    startCloudPolling();
  });
  els.btnDisconnectCloud?.addEventListener('click', () => {
    cloudConfig = { workerUrl: '', apiKey: '' };
    lastCloudUpdatedAt = null;
    stopCloudPolling();
    saveCloudConfig();
    els.cloudModal.classList.add('hidden');
    toast('Disconnected Cloud Sync (using local browser storage)');
  });

  window.addEventListener('focus', () => {
    if (cloudConfig.workerUrl) syncLevelsFromCloud(true);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && cloudConfig.workerUrl) {
      syncLevelsFromCloud(true);
    }
  });

  // Save / Discard
  els.btnSaveLevel?.addEventListener('click', commitWorkingLevel);
  els.btnDiscardLevel?.addEventListener('click', discardWorkingLevel);

  // Level switcher
  els.levelSelect.addEventListener('change', (e) => {
    if (!confirmDiscardIfDirty()) {
      els.levelSelect.value = state.activeLevelId;
      return;
    }
    state.activeLevelId = e.target.value;
    state.selectedSlot = null;
    loadWorkingLevelFromSaved();
    persistSavedState();
    renderAll();
  });
  els.levelNameInput.addEventListener('input', (e) => {
    const level = getActiveLevel();
    level.levelName = e.target.value;
    saveState();
  });
  const addLevel = async (level, verb) => {
    state.levels.push(level);
    state.activeLevelId = level.id;
    state.selectedSlot = null;
    loadWorkingLevelFromSaved();
    persistSavedState();
    renderAll();
    await pushSavedLevel(level.id, `feat(levels): create ${level.levelName} via Web Editor`, verb);
  };
  els.btnNewLevel.addEventListener('click', () => {
    if (!confirmDiscardIfDirty()) return;
    addLevel(createBlankLevel(nextFreeLevelName(), state.categories), 'Created');
  });
  els.btnDuplicateLevel.addEventListener('click', () => {
    if (!confirmDiscardIfDirty()) return;
    const copy = cloneData(getSavedActiveLevel());
    copy.id = uid('lvl');
    copy.levelName = nextFreeLevelName();
    addLevel(copy, 'Duplicated as');
  });
  els.btnDeleteLevel.addEventListener('click', async () => {
    if (state.levels.length <= 1) return;
    const level = getSavedActiveLevel();
    if (!confirm(`Delete "${level.levelName}"?`)) return;
    state.levels = state.levels.filter((l) => l.id !== level.id);
    state.activeLevelId = state.levels[0].id;
    state.selectedSlot = null;
    clearConflict(level.id);
    loadWorkingLevelFromSaved();
    persistSavedState();
    renderAll();
    try {
      await deleteLevelFromCloud(level.id);
      toast(`Deleted ${level.levelName}`);
    } catch (err) {
      if (err.code === 409) restoreCloudLevel(level.id, err.cloudLevel);
      else toast(`Deleted in this browser only: ${err.message}`, 'err');
    }
    updateCloudButton();
  });

  // Sidebar toggles, History, Shortcuts, Zoom, Contextual Selection Bar
  els.btnToggleLeft?.addEventListener('click', () => {
    els.workspace?.classList.toggle('collapse-left');
  });
  els.btnToggleRight?.addEventListener('click', () => {
    els.workspace?.classList.toggle('collapse-right');
  });
  els.btnVersionHistory?.addEventListener('click', openHistoryModal);
  els.btnShortcutsHelp?.addEventListener('click', () => {
    els.shortcutsModal?.classList.remove('hidden');
  });
  els.btnZoomOut?.addEventListener('click', () => {
    canvasZoom = Math.max(0.6, Number((canvasZoom - 0.1).toFixed(2)));
    applyCanvasZoom();
  });
  els.btnZoomIn?.addEventListener('click', () => {
    canvasZoom = Math.min(1.3, Number((canvasZoom + 0.1).toFixed(2)));
    applyCanvasZoom();
  });
  els.btnZoomReset?.addEventListener('click', () => {
    canvasZoom = 1;
    applyCanvasZoom();
  });

  const copySelectedSlot = () => {
    const sel = state.selectedSlot;
    const slot = sel && getActiveLevel().cabinets[sel.cabIdx]?.slots[sel.slotIdx];
    if (!slot) return;
    clipboardSlotItems = cloneData(slot.items);
    renderSelectionToolbar();
    toast(`Copied ${clipboardSlotItems.length} item(s) from Cab #${sel.cabIdx + 1} Slot #${sel.slotIdx + 1}`);
  };
  const pasteIntoSelectedSlot = () => {
    if (!Array.isArray(clipboardSlotItems)) return;
    const sel = state.selectedSlot;
    const level = getActiveLevel();
    const cab = sel && level.cabinets[sel.cabIdx];
    const slot = cab?.slots[sel.slotIdx];
    if (!slot) return;
    if (cab.kind === CABINET_KIND.DISPENSER && sel.slotIdx !== DISPENSER_SLOT) {
      toast('Cannot paste into inactive Dispenser slot', 'err');
      return;
    }
    pushHistory();
    slot.items = cloneData(clipboardSlotItems);
    saveState();
    renderCabinetGrid();
    renderSlotInspector();
    renderValidation();
    toast(`Pasted ${slot.items.length} item(s) into Cab #${sel.cabIdx + 1} Slot #${sel.slotIdx + 1}`, 'ok');
  };
  const duplicateSelectedCabinet = () => {
    const sel = state.selectedSlot;
    const level = getActiveLevel();
    if (!sel || !level.cabinets[sel.cabIdx]) return;
    pushHistory();
    level.cabinets.splice(sel.cabIdx + 1, 0, cloneData(level.cabinets[sel.cabIdx]));
    if (Array.isArray(level.cabinetLocks)) {
      level.cabinetLocks.forEach((l) => {
        if (l.cabinet > sel.cabIdx) l.cabinet++;
      });
    }
    state.selectedSlot = { cabIdx: sel.cabIdx + 1, slotIdx: sel.slotIdx };
    saveState();
    renderAll();
    toast(`Duplicated Cabinet #${sel.cabIdx + 1}`, 'ok');
  };
  const clearSelectedSlot = () => {
    const sel = state.selectedSlot;
    const slot = sel && getActiveLevel().cabinets[sel.cabIdx]?.slots[sel.slotIdx];
    if (!slot || slot.items.length === 0) return;
    pushHistory();
    slot.items = [];
    saveState();
    renderCabinetGrid();
    renderSlotInspector();
    renderValidation();
  };

  els.btnCtxCopySlot?.addEventListener('click', copySelectedSlot);
  els.btnCtxPasteSlot?.addEventListener('click', pasteIntoSelectedSlot);
  els.btnCtxDupCab?.addEventListener('click', duplicateSelectedCabinet);
  els.btnCtxClearSlot?.addEventListener('click', clearSelectedSlot);
  els.btnCtxDeselect?.addEventListener('click', () => {
    state.selectedSlot = null;
    renderCabinetGrid();
    renderSlotInspector();
  });

  // Warn before closing/reloading tab with unsaved changes
  window.addEventListener('beforeunload', (e) => {
    if (isLevelDirty()) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  // Undo / Redo / Save / Productivity shortcuts
  els.btnUndo.addEventListener('click', undo);
  els.btnRedo.addEventListener('click', redo);
  window.addEventListener('keydown', (e) => {
    const tag = document.activeElement?.tagName;
    const inTextField = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      if (isLevelDirty()) commitWorkingLevel();
      return;
    }
    if (e.key === 'Escape') {
      const openModal = document.querySelector('.modal-backdrop:not(.hidden)');
      if (openModal) {
        if (openModal.id === 'playtestModal' && playtestSession) playtestSession.stopAutoplay();
        openModal.classList.add('hidden');
        return;
      }
      if (state.selectedSlot) {
        state.selectedSlot = null;
        renderCabinetGrid();
        renderSlotInspector();
      }
      return;
    }
    if (inTextField) return;

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
      e.preventDefault();
      undo();
    } else if (
      ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') ||
      ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'z')
    ) {
      e.preventDefault();
      redo();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' && state.selectedSlot) {
      e.preventDefault();
      copySelectedSlot();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v' && state.selectedSlot && clipboardSlotItems) {
      e.preventDefault();
      pasteIntoSelectedSlot();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd' && state.selectedSlot) {
      e.preventDefault();
      duplicateSelectedCabinet();
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && state.selectedSlot) {
      e.preventDefault();
      clearSelectedSlot();
    } else if (e.key === '1') {
      setToolMode('inspect');
    } else if (e.key === '2') {
      setToolMode('paint');
    } else if (e.key === '3') {
      setToolMode('stack');
    } else if (e.key === '?') {
      els.shortcutsModal?.classList.remove('hidden');
    }
  });

  // Tool modes
  els.toolModeControl.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => setToolMode(btn.dataset.mode));
  });
  els.categorySearchInput?.addEventListener('input', () => renderCategories());

  // Level parameters
  els.inputDifficulty.addEventListener('change', (e) => {
    pushHistory();
    getActiveLevel().difficulty = e.target.value || null;
    saveState();
    renderValidation();
  });
  els.btnSuggestMoves.addEventListener('click', suggestMovesForActiveLevel);
  els.onlyUsedCategories.addEventListener('change', renderCategories);
  els.inputMoveLimit.addEventListener('change', (e) => {
    pushHistory();
    getActiveLevel().moveLimit = Math.max(1, Number(e.target.value) || 1);
    saveState();
    renderValidation();
  });
  els.inputColumns.addEventListener('change', (e) => {
    pushHistory();
    getActiveLevel().columns = Math.min(8, Math.max(1, Number(e.target.value) || 1));
    saveState();
    renderCabinetGrid();
  });
  els.inputVisibleBoxes.addEventListener('change', (e) => {
    pushHistory();
    getActiveLevel().visibleBoxCount = Math.max(1, Number(e.target.value) || 1);
    saveState();
    renderBoxQueue();
    renderValidation();
  });
  els.inputFallingRows?.addEventListener('change', (e) => {
    pushHistory();
    getActiveLevel().visibleRowsWhenFalling = Math.max(0, Number(e.target.value) || 0);
    saveState();
    renderCabinetGrid();
    renderValidation();
  });

  // Board actions
  els.btnAddCabinet.addEventListener('click', () => {
    pushHistory();
    getActiveLevel().cabinets.push({
      kind: CABINET_KIND.SHELF,
      slots: [{ items: [] }, { items: [] }, { items: [] }]
    });
    saveState();
    renderCabinetGrid();
    renderValidation();
  });
  els.btnAddEmptyCell?.addEventListener('click', () => {
    const lvl = getActiveLevel();
    if ((Number(lvl.visibleRowsWhenFalling) || 0) > 0) {
      toast('Falling cabinets cannot have empty cells (set Visible Rows to 0 first).', 'err');
      return;
    }
    pushHistory();
    if (!Array.isArray(lvl.emptyCells)) lvl.emptyCells = [];
    const nextCell = lvl.cabinets.length + lvl.emptyCells.length;
    lvl.emptyCells.push(nextCell);
    lvl.emptyCells.sort((a, b) => a - b);
    saveState();
    renderCabinetGrid();
    renderValidation();
  });
  els.btnGenerateLevel.addEventListener('click', openAutoFillModal);
  els.autoFillTierGroup?.querySelectorAll('.autofill-tier-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      autoFillState.difficulty = btn.dataset.tier;
      els.autoFillTierGroup.querySelectorAll('.autofill-tier-btn').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
    });
  });
  els.autoFillTrialsGroup?.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      autoFillState.trials = Number(btn.dataset.trials) || 100;
      els.autoFillTrialsGroup.querySelectorAll('.seg-btn').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
    });
  });
  els.btnAutoFillRun?.addEventListener('click', runSmartAutoFillSearch);
  els.btnAutoFillApply?.addEventListener('click', () => {
    const res = autoFillState.candidateResult;
    if (!res || !res.level) return;
    pushHistory();
    workingLevel = normalizeLevel(cloneData(res.level));
    if (res.matched) workingLevel.difficulty = res.tier.id;
    state.selectedSlot = null;
    els.autoFillModal.classList.add('hidden');
    saveState();
    renderAll();
    renderWinrateReportIntoCard(res.report, workingLevel.difficulty);
    toast(
      `Applied Auto-Fill (${res.report.winRate}% winrate over ${res.report.trials} trials)`,
      'ok'
    );
  });
  els.btnShuffleBoard.addEventListener('click', () => {
    pushHistory();
    shuffleBoardItems(getActiveLevel());
    saveState();
    renderCabinetGrid();
    renderSlotInspector();
    toast('Shuffled board items');
  });
  els.btnClearBoard.addEventListener('click', () => {
    const level = getActiveLevel();
    const total = level.cabinets.reduce(
      (s, c) => s + c.slots.reduce((s2, sl) => s2 + sl.items.filter((i) => i.categoryId != null).length, 0),
      0
    );
    if (total > 0 && !confirm(`Clear all ${total} item(s) across ${level.cabinets.length} cabinets in "${level.levelName}"?`)) {
      return;
    }
    pushHistory();
    level.cabinets.forEach((c) => c.slots.forEach((s) => (s.items = [])));
    saveState();
    renderAll();
    toast('Cleared all items from cabinets');
  });

  // Box Queue actions
  els.btnAddBox.addEventListener('click', () => {
    if (!state.categories.length) return;
    pushHistory();
    getActiveLevel().boxQueue.push({
      categoryId: state.brush.categoryId || state.categories[0].id,
      capacity: 4
    });
    saveState();
    renderBoxQueue();
    renderValidation();
  });
  els.btnAutoSyncBoxes.addEventListener('click', () => {
    pushHistory();
    syncBoxQueueWithItems(getActiveLevel());
    saveState();
    renderBoxQueue();
    renderValidation();
    toast('Synced boxQueue capacities with placed items', 'ok');
  });

  // Category Modal & Categories Catalog Export
  els.btnAddCategory.addEventListener('click', () => openCategoryModal(null));
  els.btnAddParentGroup?.addEventListener('click', () => openCategoryModal(null, { asParentGroup: true }));
  els.catParentSelect?.addEventListener('change', () => renderCatChildrenChecklist());
  els.catChildrenSearch?.addEventListener('input', () => renderCatChildrenChecklist());
  els.btnExportCategoriesJson?.addEventListener('click', () => {
    const catalog = exportCategoriesCatalog(state.categories);
    const blob = new Blob([JSON.stringify(catalog, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'categories.json';
    a.click();
    URL.revokeObjectURL(url);
    toast('Exported categories.json (Unity Category Parent Import format)', 'ok');
  });
  els.btnAddSprite.addEventListener('click', () => {
    const idx = editingCategoryDraft.itemSprites.length;
    const base = (els.catDisplayName.value || 'item').trim().toLowerCase().replace(/\s+/g, '_');
    editingCategoryDraft.itemSprites.push(`${base}_${idx}`);
    renderSpriteEditorList();
  });
  els.btnUploadSprites.addEventListener('click', () => els.spriteImageInput.click());
  els.spriteImageInput.addEventListener('change', async (e) => {
    const files = [...e.target.files];
    if (!files.length) return;
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      const dataUrl = await resizeImageToDataUrl(f, 96);
      const cleanName = f.name.replace(/\.[^.]+$/, '');
      if (i < editingCategoryDraft.itemSprites.length) {
        editingCategoryDraft.itemSprites[i] = cleanName;
        editingCategoryDraft.spritePreviews[i] = dataUrl;
      } else {
        const newIdx = editingCategoryDraft.itemSprites.length;
        editingCategoryDraft.itemSprites.push(cleanName);
        editingCategoryDraft.spritePreviews[newIdx] = dataUrl;
      }
    }
    els.spriteImageInput.value = '';
    renderSpriteEditorList();
    toast(`Loaded ${files.length} sprite preview(s)`, 'ok');
  });
  els.btnSaveCategory.addEventListener('click', () => {
    const name = els.catDisplayName.value.trim();
    if (!name) {
      toast('displayName is required', 'err');
      return;
    }
    pushHistory();
    editingCategoryDraft.displayName = name;
    editingCategoryDraft.color = els.catColor.value;
    const chosenParentId = els.catParentSelect ? (els.catParentSelect.value || null) : (editingCategoryDraft.parentId ?? null);
    if (chosenParentId) {
      const parentObj = getCategory(chosenParentId);
      if (chosenParentId === editingCategoryDraft.id || editingChildIds.size > 0 || parentObj?.parentId) {
        toast('Invalid parent category: only 2 tiers are allowed.', 'err');
        return;
      }
    }
    editingCategoryDraft.parentId = chosenParentId;
    if (editingCategoryId) {
      const idx = state.categories.findIndex((c) => c.id === editingCategoryId);
      if (idx !== -1) state.categories[idx] = editingCategoryDraft;
    } else {
      state.categories.push(editingCategoryDraft);
      if (editingCategoryDraft.itemSprites.length > 0) {
        state.brush = { categoryId: editingCategoryDraft.id, spriteIndex: 0 };
      }
    }
    // Apply bulk child assignments (if top-level category)
    if (!chosenParentId) {
      state.categories.forEach((c) => {
        if (c.id === editingCategoryDraft.id) return;
        if (editingChildIds.has(c.id)) {
          c.parentId = editingCategoryDraft.id;
        } else if (c.parentId === editingCategoryDraft.id) {
          c.parentId = null;
        }
      });
    }
    els.categoryModal.classList.add('hidden');
    persistSavedState();
    renderAll();
    toast(`Saved category "${name}"`, 'ok');
  });
  els.btnDeleteCategoryModal.addEventListener('click', () => {
    if (!editingCategoryId || state.categories.length <= 1) return;
    const cat = getCategory(editingCategoryId);
    const affectedLevels = state.levels.filter(
      (lvl) =>
        lvl.boxQueue.some((b) => b.categoryId === editingCategoryId) ||
        lvl.cabinets.some((c) => c.slots.some((s) => s.items.some((i) => i.categoryId === editingCategoryId)))
    ).length;
    if (
      affectedLevels > 0 &&
      !confirm(
        `Category "${cat?.displayName || editingCategoryId}" is used in ${affectedLevels} level(s). Delete it and remove all its items/boxes?`
      )
    ) {
      return;
    }
    state.categories = state.categories
      .filter((c) => c.id !== editingCategoryId)
      .map((c) => (c.parentId === editingCategoryId ? { ...c, parentId: null } : c));
    // Clean references across saved levels & working draft
    const targets = workingLevel ? [...state.levels, workingLevel] : state.levels;
    targets.forEach((lvl) => {
      lvl.cabinets.forEach((cab) =>
        cab.slots.forEach((slot) => {
          slot.items = slot.items.filter((it) => it.categoryId !== editingCategoryId);
        })
      );
      lvl.boxQueue = lvl.boxQueue.filter((b) => b.categoryId !== editingCategoryId);
      if (Array.isArray(lvl.cabinetLocks)) {
        lvl.cabinetLocks = lvl.cabinetLocks.filter((l) => l.categoryId !== editingCategoryId);
      }
    });
    els.categoryModal.classList.add('hidden');
    persistSavedState();
    renderAll();
    toast('Deleted category');
  });

  // JSON & C# Modal
  els.btnJsonPreview.addEventListener('click', openJsonModal);
  els.btnExportJson.addEventListener('click', downloadActiveLevelJson);
  els.btnExportAll.addEventListener('click', downloadAllLevels);
  document.addEventListener('click', (e) => {
    const isInsideSummary = e.target.closest('#fileMenu summary');
    if (!isInsideSummary) els.fileMenu.open = false;
  });
  els.btnDownloadJsonModal.addEventListener('click', downloadActiveLevelJson);
  els.jsonTabControl.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.jsonTab = btn.dataset.tab;
      renderJsonModalContent();
    });
  });
  els.jsonFormatSelect.addEventListener('change', (e) => {
    state.jsonFormat = e.target.value;
    persistSavedState();
    renderJsonModalContent();
  });
  els.btnCopyCode.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(els.jsonPreviewCode.textContent);
      toast('Copied to clipboard!', 'ok');
    } catch {
      toast('Clipboard copy failed', 'err');
    }
  });

  // File Import
  els.btnImportFile.addEventListener('click', () => els.fileImportInput.click());
  els.fileImportInput.addEventListener('change', (e) => {
    handleFileImport(e.target.files);
    els.fileImportInput.value = '';
  });

  // Bot Winrate & Benchmark
  els.botStrategySelect?.addEventListener('change', updateVisualErrorsToggleStates);
  els.autoFillBotSelect?.addEventListener('change', updateVisualErrorsToggleStates);
  els.btnRunWinrate?.addEventListener('click', runCurrentLevelWinrate);
  els.btnBenchmarkAll?.addEventListener('click', () => {
    els.benchmarkModal.classList.remove('hidden');
    runAllLevelsBenchmark();
  });
  els.btnRerunBenchmark?.addEventListener('click', runAllLevelsBenchmark);

  // Playtest (uses the working draft, saved or not)
  els.btnPlaytest.addEventListener('click', () => {
    const level = cloneData(getActiveLevel());
    const dirty = isLevelDirty();
    els.playtestVersionBadge.textContent = `${level.levelName} · ${dirty ? 'Unsaved draft' : 'Saved'}`;
    els.playtestVersionBadge.className = `badge ${dirty ? 'badge-warn' : 'badge-muted'}`;
    if (playtestSession) playtestSession.stopAutoplay();
    playtestSession = new PlaytestSession(level, state.categories, {
      movesEl: els.playtestMoves,
      remainingEl: els.playtestRemaining,
      completedEl: els.playtestCompleted,
      statusBadge: els.playtestStatusBadge,
      boxesEl: els.playtestBoxes,
      bufferEl: els.playtestBuffer,
      messageEl: els.playtestMessage,
      cabinetsEl: els.playtestCabinets,
      autoplayBtn: els.btnAutoplayPlaytest
    });
    els.playtestModal.classList.remove('hidden');
  });
  els.btnAutoplayPlaytest?.addEventListener('click', () => {
    if (!playtestSession) return;
    const strategy = els.botStrategySelect?.value || 'smart';
    playtestSession.toggleAutoplay(strategy, 260);
  });
  els.btnRestartPlaytest.addEventListener('click', () => {
    if (playtestSession) playtestSession.reset();
  });
}

// Init
loadCloudConfig();
loadState();
bindEvents();
updateVisualErrorsToggleStates();
renderAll();
if (cloudConfig.workerUrl) {
  syncLevelsFromCloud(true);
  startCloudPolling();
}
