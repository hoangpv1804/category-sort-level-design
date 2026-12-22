import {
  DEFAULT_COLORS,
  uid,
  createDefaultCategories,
  hydrateCategoryPreviews,
  createSampleLevel01,
  createBlankLevel,
  exportLevelToJson,
  importLevelFromJson,
  parseUnityAsset,
  generateCSharpStructs
} from './schema.js';
import {
  validateLevel,
  syncBoxQueueWithItems,
  shuffleBoardItems,
  autoFillBalancedLevel
} from './validator.js';
import { PlaytestSession } from './playtest.js';

const STORAGE_KEY = 'category_sort_editor_state_v2';
const MAX_HISTORY = 40;

// Application State
let state = {
  categories: [],
  levels: [],
  activeLevelId: null,
  brush: { categoryId: null, spriteIndex: 0 },
  toolMode: 'paint', // paint | stack | inspect
  selectedSlot: null, // { cabIdx, slotIdx }
  jsonFormat: 'embedded', // embedded | normalized
  jsonTab: 'json' // json | csharp
};

let undoStack = [];
let redoStack = [];
let editingCategoryId = null;
let editingCategoryDraft = null;
let dragPayload = null;
let playtestSession = null;

// DOM References
const els = {
  levelSelect: document.getElementById('levelSelect'),
  levelNameInput: document.getElementById('levelNameInput'),
  btnNewLevel: document.getElementById('btnNewLevel'),
  btnDuplicateLevel: document.getElementById('btnDuplicateLevel'),
  btnDeleteLevel: document.getElementById('btnDeleteLevel'),
  btnUndo: document.getElementById('btnUndo'),
  btnRedo: document.getElementById('btnRedo'),
  btnPlaytest: document.getElementById('btnPlaytest'),
  btnImportFile: document.getElementById('btnImportFile'),
  fileImportInput: document.getElementById('fileImportInput'),
  btnJsonPreview: document.getElementById('btnJsonPreview'),
  btnExportJson: document.getElementById('btnExportJson'),

  btnAddCategory: document.getElementById('btnAddCategory'),
  toolModeControl: document.getElementById('toolModeControl'),
  activeBrushCard: document.getElementById('activeBrushCard'),
  categorySearchInput: document.getElementById('categorySearchInput'),
  categoryList: document.getElementById('categoryList'),

  inputMoveLimit: document.getElementById('inputMoveLimit'),
  inputColumns: document.getElementById('inputColumns'),
  inputVisibleBoxes: document.getElementById('inputVisibleBoxes'),
  btnAddCabinet: document.getElementById('btnAddCabinet'),
  btnGenerateLevel: document.getElementById('btnGenerateLevel'),
  btnShuffleBoard: document.getElementById('btnShuffleBoard'),
  btnClearBoard: document.getElementById('btnClearBoard'),

  boxQueueSummary: document.getElementById('boxQueueSummary'),
  btnAutoSyncBoxes: document.getElementById('btnAutoSyncBoxes'),
  btnAddBox: document.getElementById('btnAddBox'),
  boxQueueTrack: document.getElementById('boxQueueTrack'),

  cabinetSummary: document.getElementById('cabinetSummary'),
  cabinetGrid: document.getElementById('cabinetGrid'),

  inspectorSlotLabel: document.getElementById('inspectorSlotLabel'),
  slotInspectorBody: document.getElementById('slotInspectorBody'),
  validationBadge: document.getElementById('validationBadge'),
  balanceTable: document.getElementById('balanceTable'),
  validationList: document.getElementById('validationList'),

  // Category modal
  categoryModal: document.getElementById('categoryModal'),
  categoryModalTitle: document.getElementById('categoryModalTitle'),
  catDisplayName: document.getElementById('catDisplayName'),
  catColor: document.getElementById('catColor'),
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
  playtestStatusBadge: document.getElementById('playtestStatusBadge'),
  playtestMoves: document.getElementById('playtestMoves'),
  playtestRemaining: document.getElementById('playtestRemaining'),
  playtestCompleted: document.getElementById('playtestCompleted'),
  btnRestartPlaytest: document.getElementById('btnRestartPlaytest'),
  playtestBoxes: document.getElementById('playtestBoxes'),
  playtestMessage: document.getElementById('playtestMessage'),
  playtestCabinets: document.getElementById('playtestCabinets'),

  toastContainer: document.getElementById('toastContainer')
};

// Helpers
function getActiveLevel() {
  return state.levels.find((l) => l.id === state.activeLevelId) || state.levels[0];
}

function getCategory(id) {
  return state.categories.find((c) => c.id === id);
}

function cloneData(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function pushHistory() {
  undoStack.push(
    cloneData({
      categories: state.categories,
      levels: state.levels,
      activeLevelId: state.activeLevelId
    })
  );
  if (undoStack.length > MAX_HISTORY) undoStack.shift();
  redoStack = [];
  updateHistoryButtons();
}

function undo() {
  if (!undoStack.length) return;
  redoStack.push(
    cloneData({
      categories: state.categories,
      levels: state.levels,
      activeLevelId: state.activeLevelId
    })
  );
  const prev = undoStack.pop();
  state.categories = prev.categories;
  state.levels = prev.levels;
  state.activeLevelId = prev.activeLevelId;
  state.selectedSlot = null;
  saveState();
  renderAll();
  toast('Undid last action');
}

function redo() {
  if (!redoStack.length) return;
  undoStack.push(
    cloneData({
      categories: state.categories,
      levels: state.levels,
      activeLevelId: state.activeLevelId
    })
  );
  const next = redoStack.pop();
  state.categories = next.categories;
  state.levels = next.levels;
  state.activeLevelId = next.activeLevelId;
  state.selectedSlot = null;
  saveState();
  renderAll();
  toast('Redid action');
}

function updateHistoryButtons() {
  els.btnUndo.disabled = undoStack.length === 0;
  els.btnRedo.disabled = redoStack.length === 0;
}

function saveState() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        categories: state.categories,
        levels: state.levels,
        activeLevelId: state.activeLevelId,
        jsonFormat: state.jsonFormat
      })
    );
  } catch (e) {
    console.warn('Could not persist state to localStorage:', e);
  }
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.categories) && Array.isArray(parsed.levels) && parsed.levels.length) {
        state.categories = hydrateCategoryPreviews(parsed.categories);
        state.levels = parsed.levels;
        state.activeLevelId = parsed.activeLevelId || parsed.levels[0].id;
        state.jsonFormat = parsed.jsonFormat || 'embedded';
        return;
      }
    }
  } catch (e) {
    console.warn('Resetting state due to load error:', e);
  }
  state.categories = createDefaultCategories();
  const sample = createSampleLevel01();
  state.levels = [sample];
  state.activeLevelId = sample.id;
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
}

function renderTopbar() {
  const level = getActiveLevel();
  els.levelSelect.innerHTML = state.levels
    .map(
      (l) =>
        `<option value="${l.id}" ${l.id === level.id ? 'selected' : ''}>${escapeHtml(l.levelName)}</option>`
    )
    .join('');
  els.levelNameInput.value = level.levelName;
  els.btnDeleteLevel.disabled = state.levels.length <= 1;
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

  // Category list
  const query = (els.categorySearchInput?.value || '').trim().toLowerCase();
  els.categoryList.innerHTML = '';
  const visibleCats = query
    ? state.categories.filter((c) => c.displayName.toLowerCase().includes(query))
    : state.categories;
  visibleCats.forEach((cat) => {
    const isSelectedCat = cat.id === state.brush.categoryId;
    const card = document.createElement('div');
    card.className = `category-card ${isSelectedCat ? 'selected' : ''}`;
    card.style.setProperty('--cat-color', cat.color);

    const header = document.createElement('div');
    header.className = 'category-card-header';
    header.innerHTML = `
      <span class="cat-dot" style="background:${cat.color}"></span>
      <span class="cat-name" title="${escapeHtml(cat.displayName)}">${escapeHtml(cat.displayName)}</span>
      <span class="cat-count">${cat.itemSprites.length} spr</span>
      <button class="icon-btn" title="Edit category">✎</button>
    `;
    header.querySelector('button').addEventListener('click', (e) => {
      e.stopPropagation();
      openCategoryModal(cat.id);
    });
    card.appendChild(header);

    const grid = document.createElement('div');
    grid.className = 'sprite-grid';
    cat.itemSprites.forEach((spriteName, idx) => {
      const chip = document.createElement('button');
      const isActive = isSelectedCat && state.brush.spriteIndex === idx;
      chip.className = `sprite-chip ${isActive ? 'active' : ''}`;
      chip.title = `${cat.displayName} [${idx}] (${spriteName})`;
      const preview = cat.spritePreviews?.[idx];
      chip.innerHTML = preview ? `<img src="${preview}" alt="" />` : `${idx}`;
      chip.addEventListener('click', () => {
        state.brush = { categoryId: cat.id, spriteIndex: idx };
        if (state.toolMode === 'inspect') {
          setToolMode('paint');
        }
        renderCategories();
      });
      grid.appendChild(chip);
    });

    card.appendChild(grid);
    els.categoryList.appendChild(card);
  });
}

function renderParams() {
  const level = getActiveLevel();
  els.inputMoveLimit.value = level.moveLimit;
  els.inputColumns.value = level.columns;
  els.inputVisibleBoxes.value = level.visibleBoxCount;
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

    const catOptions = state.categories
      .map(
        (c) =>
          `<option value="${c.id}" ${c.id === box.categoryId ? 'selected' : ''}>${escapeHtml(c.displayName)}</option>`
      )
      .join('');
    const catIcon = cat?.spritePreviews?.[0];

    card.innerHTML = `
      <div class="box-card-top">
        <span class="box-index">${isVisible ? `● Visible #${idx + 1}` : `Queued #${idx + 1}`}</span>
        <button class="icon-btn btn-del-box" title="Remove box">✕</button>
      </div>
      <div class="box-cat-row">
        ${catIcon ? `<img class="box-cat-icon" src="${catIcon}" alt="" />` : ''}
        <select class="select-input box-cat-select">${catOptions}</select>
      </div>
      <div class="box-cap-row">
        <span class="box-cap-label">Capacity</span>
        <div class="stepper">
          <button class="btn-cap-dec">−</button>
          <span>${box.capacity}</span>
          <button class="btn-cap-inc">+</button>
        </div>
      </div>
      <div class="box-card-footer">
        <button class="icon-btn btn-move-left" title="Move left" ${idx === 0 ? 'disabled' : ''}>←</button>
        <button class="icon-btn btn-dup-box" title="Duplicate box">❐</button>
        <button class="icon-btn btn-move-right" title="Move right" ${idx === level.boxQueue.length - 1 ? 'disabled' : ''}>→</button>
      </div>
    `;

    card.querySelector('.box-cat-select').addEventListener('change', (e) => {
      pushHistory();
      box.categoryId = e.target.value;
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
    card.querySelector('.btn-dup-box').addEventListener('click', () => {
      pushHistory();
      level.boxQueue.splice(idx + 1, 0, { ...box });
      saveState();
      renderBoxQueue();
      renderValidation();
    });
    card.querySelector('.btn-move-left').addEventListener('click', () => {
      if (idx === 0) return;
      pushHistory();
      [level.boxQueue[idx - 1], level.boxQueue[idx]] = [level.boxQueue[idx], level.boxQueue[idx - 1]];
      saveState();
      renderBoxQueue();
    });
    card.querySelector('.btn-move-right').addEventListener('click', () => {
      if (idx >= level.boxQueue.length - 1) return;
      pushHistory();
      [level.boxQueue[idx + 1], level.boxQueue[idx]] = [level.boxQueue[idx], level.boxQueue[idx + 1]];
      saveState();
      renderBoxQueue();
    });

    els.boxQueueTrack.appendChild(card);
  });
}

function renderCabinetGrid() {
  const level = getActiveLevel();
  const totalItems = level.cabinets.reduce(
    (sum, c) => sum + c.slots.reduce((s2, sl) => s2 + sl.items.length, 0),
    0
  );
  els.cabinetSummary.textContent = `${level.cabinets.length} cabinets · ${totalItems} items`;
  els.cabinetGrid.style.gridTemplateColumns = `repeat(${Math.max(1, level.columns)}, minmax(220px, 1fr))`;

  els.cabinetGrid.innerHTML = '';
  level.cabinets.forEach((cab, ci) => {
    const card = document.createElement('div');
    card.className = 'cabinet-card';

    const header = document.createElement('div');
    header.className = 'cabinet-header';
    header.innerHTML = `
      <span class="cabinet-title">Cabinet #${ci + 1}</span>
      <div class="cabinet-actions">
        <button class="icon-btn btn-slot-remove" title="Remove last slot" ${cab.slots.length <= 1 ? 'disabled' : ''}>−S</button>
        <button class="icon-btn btn-slot-add" title="Add slot">+S</button>
        <button class="icon-btn btn-cab-dup" title="Duplicate cabinet">❐</button>
        <button class="icon-btn btn-cab-del" title="Delete cabinet">✕</button>
      </div>
    `;
    header.querySelector('.btn-slot-add').addEventListener('click', () => {
      pushHistory();
      cab.slots.push({ items: [] });
      saveState();
      renderCabinetGrid();
    });
    header.querySelector('.btn-slot-remove').addEventListener('click', () => {
      if (cab.slots.length <= 1) return;
      pushHistory();
      cab.slots.pop();
      saveState();
      renderAll();
    });
    header.querySelector('.btn-cab-dup').addEventListener('click', () => {
      pushHistory();
      level.cabinets.splice(ci + 1, 0, cloneData(cab));
      saveState();
      renderAll();
    });
    header.querySelector('.btn-cab-del').addEventListener('click', () => {
      pushHistory();
      level.cabinets.splice(ci, 1);
      state.selectedSlot = null;
      saveState();
      renderAll();
    });
    card.appendChild(header);

    const slotsEl = document.createElement('div');
    slotsEl.className = 'cabinet-slots';

    cab.slots.forEach((slot, si) => {
      const cell = document.createElement('div');
      const isSelected =
        state.selectedSlot &&
        state.selectedSlot.cabIdx === ci &&
        state.selectedSlot.slotIdx === si;
      cell.className = `slot-cell ${isSelected ? 'selected' : ''}`;
      cell.draggable = slot.items.length > 0;

      if (slot.items.length === 0) {
        cell.innerHTML = '<span class="slot-empty-label">Empty</span>';
      } else {
        const top = slot.items[0];
        const cat = getCategory(top.categoryId);
        const preview = cat?.spritePreviews?.[top.spriteIndex];
        cell.style.setProperty('--cat-color', cat?.color || '#6366f1');
        cell.innerHTML = `
          ${slot.items.length > 1 ? `<span class="slot-stack-badge">×${slot.items.length}</span>` : ''}
          <div class="slot-item-visual ${preview ? 'has-img' : ''}">
            ${preview ? `<img src="${preview}" alt="" />` : `#${top.spriteIndex}`}
          </div>
          <div class="slot-item-name">${escapeHtml(cat?.displayName || 'Unknown')}</div>
          <div class="slot-item-idx">idx ${top.spriteIndex}</div>
        `;
      }

      // Click handler
      cell.addEventListener('click', () => {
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
        if (slot.items.length === 0) return;
        pushHistory();
        slot.items.shift();
        saveState();
        renderCabinetGrid();
        renderSlotInspector();
        renderValidation();
      });

      // Drag and drop between slots
      cell.addEventListener('dragstart', (e) => {
        if (slot.items.length === 0) return;
        dragPayload = { cabIdx: ci, slotIdx: si };
        e.dataTransfer.effectAllowed = 'move';
      });
      cell.addEventListener('dragover', (e) => {
        e.preventDefault();
        cell.classList.add('drag-over');
      });
      cell.addEventListener('dragleave', () => {
        cell.classList.remove('drag-over');
      });
      cell.addEventListener('drop', (e) => {
        e.preventDefault();
        cell.classList.remove('drag-over');
        if (!dragPayload) return;
        const { cabIdx: fromC, slotIdx: fromS } = dragPayload;
        dragPayload = null;
        if (fromC === ci && fromS === si) return;

        const fromSlot = level.cabinets[fromC]?.slots[fromS];
        if (!fromSlot || fromSlot.items.length === 0) return;

        pushHistory();
        const moved = fromSlot.items.shift();
        slot.items.unshift(moved);
        state.selectedSlot = { cabIdx: ci, slotIdx: si };
        saveState();
        renderCabinetGrid();
        renderSlotInspector();
        renderValidation();
      });

      slotsEl.appendChild(cell);
    });

    card.appendChild(slotsEl);
    els.cabinetGrid.appendChild(card);
  });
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
    <button class="btn btn-secondary btn-xs flex-1" id="btnPushLayer">+ Push Brush Layer</button>
    <button class="btn btn-ghost btn-xs btn-danger-hover" id="btnClearSlot" ${slot.items.length === 0 ? 'disabled' : ''}>Clear Slot</button>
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
    const cat = getCategory(item.categoryId);
    const row = document.createElement('div');
    row.className = 'stack-item-row';
    row.style.setProperty('--cat-color', cat?.color || '#6366f1');

    const catOptions = state.categories
      .map(
        (c) =>
          `<option value="${c.id}" ${c.id === item.categoryId ? 'selected' : ''}>${escapeHtml(c.displayName)}</option>`
      )
      .join('');

    const maxIdx = Math.max(0, (cat?.itemSprites.length || 1) - 1);
    const preview = cat?.spritePreviews?.[item.spriteIndex];

    row.innerHTML = `
      <div class="stack-item-top">
        <span class="stack-item-label">
          <span class="stack-item-thumb">${preview ? `<img src="${preview}" alt="" />` : `#${item.spriteIndex}`}</span>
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
        <input type="number" min="0" max="${maxIdx}" value="${item.spriteIndex}" class="num-input layer-idx" style="width:100%" title="spriteIndex" />
      </div>
    `;

    row.querySelector('.layer-cat').addEventListener('change', (e) => {
      pushHistory();
      item.categoryId = e.target.value;
      const newCat = getCategory(item.categoryId);
      if (newCat && item.spriteIndex >= newCat.itemSprites.length) {
        item.spriteIndex = 0;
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

  els.validationBadge.className = `badge badge-${report.status}`;
  els.validationBadge.textContent =
    report.status === 'ok' ? 'Balanced ✓' : report.status === 'warn' ? 'Warnings' : 'Issues Found';

  // Balance rows
  els.balanceTable.innerHTML = '';
  report.balance.forEach((b) => {
    const row = document.createElement('div');
    row.className = 'balance-row';
    const badgeClass = b.delta === 0 ? 'badge-ok' : 'badge-err';
    const deltaLabel = b.delta === 0 ? 'OK' : b.delta > 0 ? `+${b.delta}` : `${b.delta}`;
    row.innerHTML = `
      <span class="cat-dot" style="background:${b.color}"></span>
      <span class="balance-name">${escapeHtml(b.displayName)}</span>
      <span class="balance-nums">${b.items} / ${b.capacity}</span>
      <span class="badge ${badgeClass}">${deltaLabel}</span>
    `;
    els.balanceTable.appendChild(row);
  });

  // Issues list
  els.validationList.innerHTML = '';
  if (report.issues.length === 0) {
    els.validationList.innerHTML =
      '<div class="val-item ok">All category item counts match boxQueue capacities and constraints pass.</div>';
  } else {
    report.issues.forEach((issue) => {
      const div = document.createElement('div');
      div.className = `val-item ${issue.severity}`;
      div.textContent = issue.message;
      els.validationList.appendChild(div);
    });
  }
}

// Tool Mode
function setToolMode(mode) {
  state.toolMode = mode;
  els.toolModeControl.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mode === mode);
  });
}

// Category Modal
function openCategoryModal(categoryId = null) {
  editingCategoryId = categoryId;
  if (categoryId) {
    const cat = getCategory(categoryId);
    editingCategoryDraft = cloneData(cat);
    els.categoryModalTitle.textContent = `Edit Category: ${cat.displayName}`;
    els.btnDeleteCategoryModal.style.display = state.categories.length > 1 ? '' : 'none';
  } else {
    const nextNum = state.categories.length + 1;
    const slug = `cat${nextNum}`;
    editingCategoryDraft = {
      id: uid('cat'),
      guid: '',
      displayName: `Category_${nextNum}`,
      color: DEFAULT_COLORS[state.categories.length % DEFAULT_COLORS.length],
      itemSprites: Array.from({ length: 6 }, (_, i) => `${slug}_${i}`),
      spritePreviews: {}
    };
    els.categoryModalTitle.textContent = 'New Category (CategoryData SO Struct)';
    els.btnDeleteCategoryModal.style.display = 'none';
  }

  els.catDisplayName.value = editingCategoryDraft.displayName;
  els.catColor.value = editingCategoryDraft.color;
  renderSpriteEditorList();
  els.categoryModal.classList.remove('hidden');
}

function renderSpriteEditorList() {
  els.spriteEditorList.innerHTML = '';
  editingCategoryDraft.itemSprites.forEach((spriteName, idx) => {
    const row = document.createElement('div');
    row.className = 'sprite-editor-row';
    const preview = editingCategoryDraft.spritePreviews?.[idx];
    row.innerHTML = `
      <div class="sprite-thumb">${preview ? `<img src="${preview}" alt="" />` : idx}</div>
      <input type="text" class="text-input flex-1 sprite-name-input" value="${escapeHtml(spriteName)}" />
      <button class="icon-btn btn-rm-sprite" title="Remove sprite" ${editingCategoryDraft.itemSprites.length <= 1 ? 'disabled' : ''}>✕</button>
    `;
    row.querySelector('.sprite-name-input').addEventListener('input', (e) => {
      editingCategoryDraft.itemSprites[idx] = e.target.value;
    });
    row.querySelector('.btn-rm-sprite').addEventListener('click', () => {
      if (editingCategoryDraft.itemSprites.length <= 1) return;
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

// JSON & C# Modal
function openJsonModal() {
  els.jsonFormatSelect.value = state.jsonFormat;
  renderJsonModalContent();
  els.jsonModal.classList.remove('hidden');
}

function renderJsonModalContent() {
  const level = getActiveLevel();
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

function downloadActiveLevelJson() {
  const level = getActiveLevel();
  const obj = exportLevelToJson(level, state.categories, state.jsonFormat);
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${level.levelName || 'Level'}.json`;
  a.click();
  URL.revokeObjectURL(url);
  toast(`Exported ${a.download}`, 'ok');
}

// Import (.json or Unity .asset)
async function handleFileImport(files) {
  if (!files || !files.length) return;
  pushHistory();
  let importedLevels = 0;
  let importedCats = 0;

  for (const file of files) {
    const text = await file.text();
    try {
      if (file.name.endsWith('.json') || text.trim().startsWith('{')) {
        const res = importLevelFromJson(text, state.categories);
        state.categories = res.categories;
        state.levels.push(res.level);
        state.activeLevelId = res.level.id;
        importedLevels++;
      } else {
        const res = parseUnityAsset(text, state.categories);
        state.categories = res.categories;
        if (res.type === 'level') {
          state.levels.push(res.level);
          state.activeLevelId = res.level.id;
          importedLevels++;
        } else {
          importedCats++;
        }
      }
    } catch (err) {
      toast(`Failed to import ${file.name}: ${err.message}`, 'err');
    }
  }

  state.selectedSlot = null;
  saveState();
  renderAll();

  if (importedLevels || importedCats) {
    toast(
      `Imported ${importedLevels ? `${importedLevels} level(s)` : ''}${importedLevels && importedCats ? ' & ' : ''}${importedCats ? `${importedCats} category(ies)` : ''}`,
      'ok'
    );
  }
}

// Event Wiring
function bindEvents() {
  // Close modals
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.getElementById(btn.dataset.closeModal).classList.add('hidden');
    });
  });
  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) backdrop.classList.add('hidden');
    });
  });

  // Level switcher
  els.levelSelect.addEventListener('change', (e) => {
    state.activeLevelId = e.target.value;
    state.selectedSlot = null;
    saveState();
    renderAll();
  });
  els.levelNameInput.addEventListener('input', (e) => {
    const level = getActiveLevel();
    level.levelName = e.target.value;
    saveState();
    const opt = els.levelSelect.querySelector(`option[value="${level.id}"]`);
    if (opt) opt.textContent = level.levelName;
  });
  els.btnNewLevel.addEventListener('click', () => {
    pushHistory();
    const nextIdx = String(state.levels.length + 1).padStart(2, '0');
    const lvl = createBlankLevel(`Level_${nextIdx}`, state.categories);
    state.levels.push(lvl);
    state.activeLevelId = lvl.id;
    state.selectedSlot = null;
    saveState();
    renderAll();
    toast(`Created ${lvl.levelName}`, 'ok');
  });
  els.btnDuplicateLevel.addEventListener('click', () => {
    pushHistory();
    const copy = cloneData(getActiveLevel());
    copy.id = uid('lvl');
    copy.levelName = `${copy.levelName}_Copy`;
    state.levels.push(copy);
    state.activeLevelId = copy.id;
    state.selectedSlot = null;
    saveState();
    renderAll();
    toast(`Duplicated as ${copy.levelName}`, 'ok');
  });
  els.btnDeleteLevel.addEventListener('click', () => {
    if (state.levels.length <= 1) return;
    const level = getActiveLevel();
    if (!confirm(`Delete "${level.levelName}"?`)) return;
    pushHistory();
    state.levels = state.levels.filter((l) => l.id !== level.id);
    state.activeLevelId = state.levels[0].id;
    state.selectedSlot = null;
    saveState();
    renderAll();
    toast(`Deleted ${level.levelName}`);
  });

  // Undo / Redo
  els.btnUndo.addEventListener('click', undo);
  els.btnRedo.addEventListener('click', redo);
  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
      if (document.activeElement.tagName === 'INPUT') return;
      e.preventDefault();
      undo();
    } else if (
      ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') ||
      ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'z')
    ) {
      if (document.activeElement.tagName === 'INPUT') return;
      e.preventDefault();
      redo();
    }
  });

  // Tool modes
  els.toolModeControl.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => setToolMode(btn.dataset.mode));
  });
  els.categorySearchInput?.addEventListener('input', () => renderCategories());

  // Level parameters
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

  // Board actions
  els.btnAddCabinet.addEventListener('click', () => {
    pushHistory();
    getActiveLevel().cabinets.push({
      slots: [{ items: [] }, { items: [] }, { items: [] }]
    });
    saveState();
    renderCabinetGrid();
  });
  els.btnGenerateLevel.addEventListener('click', () => {
    pushHistory();
    autoFillBalancedLevel(getActiveLevel(), state.categories);
    saveState();
    renderAll();
    toast('Auto-filled balanced items across cabinets', 'ok');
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
    pushHistory();
    getActiveLevel().cabinets.forEach((c) => c.slots.forEach((s) => (s.items = [])));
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

  // Category Modal
  els.btnAddCategory.addEventListener('click', () => openCategoryModal(null));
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
    if (editingCategoryId) {
      const idx = state.categories.findIndex((c) => c.id === editingCategoryId);
      if (idx !== -1) state.categories[idx] = editingCategoryDraft;
    } else {
      state.categories.push(editingCategoryDraft);
      state.brush = { categoryId: editingCategoryDraft.id, spriteIndex: 0 };
    }
    els.categoryModal.classList.add('hidden');
    saveState();
    renderAll();
    toast(`Saved category "${name}"`, 'ok');
  });
  els.btnDeleteCategoryModal.addEventListener('click', () => {
    if (!editingCategoryId || state.categories.length <= 1) return;
    pushHistory();
    state.categories = state.categories.filter((c) => c.id !== editingCategoryId);
    // Clean references across levels
    state.levels.forEach((lvl) => {
      lvl.cabinets.forEach((cab) =>
        cab.slots.forEach((slot) => {
          slot.items = slot.items.filter((it) => it.categoryId !== editingCategoryId);
        })
      );
      lvl.boxQueue = lvl.boxQueue.filter((b) => b.categoryId !== editingCategoryId);
    });
    els.categoryModal.classList.add('hidden');
    saveState();
    renderAll();
    toast('Deleted category');
  });

  // JSON & C# Modal
  els.btnJsonPreview.addEventListener('click', openJsonModal);
  els.btnExportJson.addEventListener('click', downloadActiveLevelJson);
  els.btnDownloadJsonModal.addEventListener('click', downloadActiveLevelJson);
  els.jsonTabControl.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.jsonTab = btn.dataset.tab;
      renderJsonModalContent();
    });
  });
  els.jsonFormatSelect.addEventListener('change', (e) => {
    state.jsonFormat = e.target.value;
    saveState();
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

  // Playtest
  els.btnPlaytest.addEventListener('click', () => {
    playtestSession = new PlaytestSession(getActiveLevel(), state.categories, {
      movesEl: els.playtestMoves,
      remainingEl: els.playtestRemaining,
      completedEl: els.playtestCompleted,
      statusBadge: els.playtestStatusBadge,
      boxesEl: els.playtestBoxes,
      messageEl: els.playtestMessage,
      cabinetsEl: els.playtestCabinets
    });
    els.playtestModal.classList.remove('hidden');
  });
  els.btnRestartPlaytest.addEventListener('click', () => {
    if (playtestSession) playtestSession.reset();
  });
}

// Init
loadState();
bindEvents();
renderAll();
