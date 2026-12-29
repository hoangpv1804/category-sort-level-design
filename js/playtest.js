// Interactive Playtest Simulator for Category Sort levels
// Mirrors Unity BoardModel, HoldingQueue (3 open + 2 unlockable buffer slots),
// CabinetLayers, and CabinetLocks.

import {
  CABINET_KIND,
  DISPENSER_SLOT,
  DEFAULT_VISIBLE_BOX_COUNT,
  MAX_EXTRA_ACTIVE_BOXES,
  categoryIncludes
} from './schema.js';
import { pickNextBotMove, createFallingColumns } from './botEvaluator.js';

const DEFAULT_HOLDING_CAPACITY = 5;
const DEFAULT_HOLDING_OPEN = 3;

export class PlaytestSession {
  constructor(level, categories, els) {
    this.sourceLevel = level;
    this.categories = categories;
    this.catMap = new Map(categories.map((c) => [c.id, c]));
    this.els = els;
    this.autoplayTimer = null;
    this.autoplayRunning = false;
    this.reset();
  }

  stopAutoplay() {
    if (this.autoplayTimer) {
      clearInterval(this.autoplayTimer);
      this.autoplayTimer = null;
    }
    this.autoplayRunning = false;
    this.updateAutoplayButton();
  }

  updateAutoplayButton() {
    const btn = this.els.autoplayBtn;
    if (!btn) return;
    btn.textContent = this.autoplayRunning ? '⏸ Pause Bot' : '🤖 Autoplay';
    btn.classList.toggle('btn-primary', this.autoplayRunning);
    btn.classList.toggle('btn-secondary', !this.autoplayRunning);
    btn.disabled = this.status !== 'playing';
  }

  toggleAutoplay(strategy = 'smart', intervalMs = 260) {
    if (this.autoplayRunning) {
      this.stopAutoplay();
      return;
    }
    if (this.status !== 'playing') return;
    this.autoplayRunning = true;
    this.updateAutoplayButton();
    const step = () => {
      if (this.status !== 'playing') {
        this.stopAutoplay();
        return;
      }
      const move = pickNextBotMove(
        {
          cabinets: this.cabinets,
          boxQueue: this.boxQueue,
          visibleBoxCount: this.visibleBoxCount,
          holdingSlots: this.holdingSlots,
          holdingOpenCount: this.holdingOpenCount,
          isCabinetLocked: (ci) => Boolean(this.getCabinetLock(ci)),
          isCabinetReachable: (ci) => this.isCabinetReachable(ci),
          fallingColumns: this.fallingColumns,
          catMap: this.catMap
        },
        strategy
      );
      if (!move) {
        this.stopAutoplay();
        return;
      }
      if (move.type === 'holding') {
        this.handlePickHolding(move.index);
      } else {
        this.handlePick(move.cabIdx, move.slotIdx);
      }
      if (this.status !== 'playing') {
        this.stopAutoplay();
      }
    };
    step();
    if (this.autoplayRunning) {
      this.autoplayTimer = setInterval(step, intervalMs);
    }
  }

  reset() {
    this.stopAutoplay();
    this.movesLeft = this.sourceLevel.moveLimit;
    this.visibleBoxCount = Math.max(1, this.sourceLevel.visibleBoxCount || DEFAULT_VISIBLE_BOX_COUNT);
    this.extraBoxesUnlocked = 0;
    this.maxExtraBoxes = MAX_EXTRA_ACTIVE_BOXES;
    this.columns = this.sourceLevel.columns;
    this.cabinets = this.sourceLevel.cabinets.map((cab) => {
      const isDisp = (cab.kind || CABINET_KIND.SHELF) === CABINET_KIND.DISPENSER;
      const cloned = {
        kind: cab.kind || CABINET_KIND.SHELF,
        slots: cab.slots.map((slot, si) => ({
          items: isDisp
            ? (si === DISPENSER_SLOT
                ? slot.items.filter((it) => it && it.categoryId != null).map((it) => ({ ...it }))
                : [])
            : slot.items.map((it) => ({ ...it }))
        }))
      };
      this.advanceCabinetLayers(cloned);
      return cloned;
    });
    this.boxQueue = this.sourceLevel.boxQueue.map((b) => ({
      categoryId: b.categoryId,
      capacity: b.capacity,
      filled: 0
    }));
    this.holdingCapacity = DEFAULT_HOLDING_CAPACITY;
    this.holdingOpenCount = DEFAULT_HOLDING_OPEN;
    this.holdingSlots = Array.from({ length: this.holdingCapacity }, () => null);
    this.locks = (this.sourceLevel.cabinetLocks || []).map((l) => ({
      cabinet: l.cabinet,
      remainingCount: l.categoryId != null ? 0 : Math.max(0, l.count || 0),
      categoryId: l.categoryId ?? null,
      unlocked: false
    }));
    this.visibleRowsWhenFalling = Math.max(0, Number(this.sourceLevel.visibleRowsWhenFalling) || 0);
    this.emptyCells = Array.isArray(this.sourceLevel.emptyCells)
      ? this.sourceLevel.emptyCells.map((c) => Math.trunc(Number(c))).filter((c) => Number.isFinite(c))
      : [];
    this.fallingColumns =
      this.visibleRowsWhenFalling > 0
        ? createFallingColumns(this.cabinets.length, this.columns, this.visibleRowsWhenFalling)
        : null;
    if (this.fallingColumns) {
      this.fallingColumns.dropCleared(this.cabinets);
    }
    this.completedBoxes = 0;
    this.totalBoxes = this.boxQueue.length;
    this.status = 'playing'; // playing | won | lost
    this.message = 'Click a front item to sort into a visible box, or hold a non-matching item in a buffer slot.';
    this.render();
  }

  getCabinetLock(cabIdx) {
    return this.locks.find((l) => l.cabinet === cabIdx && !l.unlocked) || null;
  }

  isCabinetReachable(cabIdx) {
    return !this.fallingColumns || this.fallingColumns.isReachable(cabIdx);
  }

  countDownLocks() {
    // Mirrors Unity CabinetLocks.CountDown(): only the FIRST locked step-lock in list order counts down.
    const opened = [];
    for (const lock of this.locks) {
      if (lock.unlocked || lock.categoryId != null) continue;
      if (lock.remainingCount > 0) {
        lock.remainingCount--;
        if (lock.remainingCount <= 0) {
          lock.unlocked = true;
          opened.push(lock.cabinet + 1);
        }
        break;
      }
    }
    return opened;
  }

  openCategoryLocks(categoryId) {
    // Mirrors BoardModel.RemoveBox: opens when no box of that category remains
    const stillHasBox = this.boxQueue.some((b) => b.categoryId === categoryId);
    if (stillHasBox) return [];
    const opened = [];
    for (const lock of this.locks) {
      if (!lock.unlocked && lock.categoryId === categoryId) {
        lock.unlocked = true;
        opened.push(lock.cabinet + 1);
      }
    }
    return opened;
  }

  advanceCabinetLayers(cab) {
    let safety = 0;
    while (safety++ < 30) {
      const anyFrontItem = cab.slots.some((s) => s.items.length > 0 && s.items[0].categoryId != null);
      const anyRemaining = cab.slots.some((s) => s.items.length > 0);
      if (anyFrontItem || !anyRemaining) break;
      cab.slots.forEach((s) => {
        if (s.items.length > 0) s.items.shift();
      });
    }
  }

  takeFrontItem(cab, slot) {
    if (cab.kind === CABINET_KIND.DISPENSER) {
      slot.items.shift();
      while (slot.items.length > 0 && slot.items[0].categoryId == null) {
        slot.items.shift();
      }
      if (this.fallingColumns) this.fallingColumns.dropCleared(this.cabinets);
      return;
    }
    slot.items[0] = { categoryId: null, spriteIndex: 0 };
    this.advanceCabinetLayers(cab);
    if (this.fallingColumns) this.fallingColumns.dropCleared(this.cabinets);
  }

  getRemainingItems() {
    let count = 0;
    this.cabinets.forEach((c) =>
      c.slots.forEach((s) => {
        s.items.forEach((it) => {
          if (it.categoryId != null) count++;
        });
      })
    );
    this.holdingSlots.forEach((it) => {
      if (it && it.categoryId != null) count++;
    });
    return count;
  }

  firstFreeHoldingIndex() {
    for (let i = 0; i < this.holdingOpenCount; i++) {
      if (!this.holdingSlots[i]) return i;
    }
    return -1;
  }

  unlockExtraBufferSlot() {
    if (this.status !== 'playing') return;
    if (this.holdingOpenCount >= this.holdingCapacity) return;
    this.holdingOpenCount++;
    this.message = `Unlocked buffer slot #${this.holdingOpenCount}!`;
    this.render();
  }

  unlockExtraBox() {
    if (this.status !== 'playing') return;
    if (this.extraBoxesUnlocked >= this.maxExtraBoxes) return;
    this.extraBoxesUnlocked++;
    this.visibleBoxCount++;
    this.message = `Unlocked active box #${this.visibleBoxCount} (${this.extraBoxesUnlocked}/${this.maxExtraBoxes} extra)!`;
    this.render();
  }

  collectItem(item, matchIdx) {
    this.movesLeft--;
    const box = this.boxQueue[matchIdx];
    box.filled++;

    const openedFromCount = this.countDownLocks();
    let openedFromCat = [];
    const catName = this.catMap.get(item.categoryId)?.displayName || 'Unknown';

    if (box.filled >= box.capacity) {
      const completedCatId = box.categoryId;
      this.boxQueue.splice(matchIdx, 1);
      this.completedBoxes++;
      openedFromCat = this.openCategoryLocks(completedCatId);
      const opened = [...openedFromCount, ...openedFromCat];
      this.message =
        `Completed "${catName}" box!` +
        (opened.length ? ` Unlocked Cabinet #${opened.join(', #')}!` : ' Next queued box slides in.');
    } else {
      const opened = openedFromCount;
      this.message =
        `Sorted "${catName}" #${item.spriteIndex} (${box.filled}/${box.capacity}).` +
        (opened.length ? ` Unlocked Cabinet #${opened.join(', #')}!` : '');
    }

    this.checkOutcome();
  }

  findAcceptingBoxIndex(itemCategoryId) {
    const visibleBoxes = this.boxQueue.slice(0, this.visibleBoxCount);
    const exactIdx = visibleBoxes.findIndex(
      (b) => b.categoryId === itemCategoryId && b.filled < b.capacity
    );
    if (exactIdx !== -1) return exactIdx;
    return visibleBoxes.findIndex(
      (b) => categoryIncludes(b.categoryId, itemCategoryId, this.catMap) && b.filled < b.capacity
    );
  }

  handlePick(cabIdx, slotIdx) {
    if (this.status !== 'playing') return;
    if (!this.isCabinetReachable(cabIdx)) return;
    if (this.getCabinetLock(cabIdx)) return;

    const cab = this.cabinets[cabIdx];
    const slot = cab?.slots[slotIdx];
    if (!slot || slot.items.length === 0 || slot.items[0].categoryId == null) return;

    const topItem = slot.items[0];
    const matchIdx = this.findAcceptingBoxIndex(topItem.categoryId);

    if (matchIdx !== -1) {
      this.takeFrontItem(cab, slot);
      this.collectItem(topItem, matchIdx);
      this.render();
      return;
    }

    // Doesn't match any visible box -> try placing into a free buffer slot
    const freeIdx = this.firstFreeHoldingIndex();
    const catName = this.catMap.get(topItem.categoryId)?.displayName || 'Unknown';
    if (freeIdx === -1) {
      this.movesLeft--;
      this.message = `Buffer slots are full! "${catName}" cannot be buffered (-1 move, as in the game).`;
      this.checkOutcome();
      this.render();
      return;
    }

    this.takeFrontItem(cab, slot);
    this.holdingSlots[freeIdx] = { ...topItem };
    this.movesLeft--;
    this.message = `Moved "${catName}" #${topItem.spriteIndex} to Buffer #${freeIdx + 1} (-1 move). Click it later when its box appears.`;
    this.checkOutcome();
    this.render();
  }

  handlePickHolding(holdingIdx) {
    if (this.status !== 'playing') return;
    const item = this.holdingSlots[holdingIdx];
    if (!item) return;

    const matchIdx = this.findAcceptingBoxIndex(item.categoryId);

    if (matchIdx === -1) {
      const catName = this.catMap.get(item.categoryId)?.displayName || 'Unknown';
      this.movesLeft--;
      this.message = `No visible box accepts buffered "${catName}" yet (-1 move, as in the game).`;
      this.checkOutcome();
      this.render();
      return;
    }

    this.holdingSlots[holdingIdx] = null;
    this.collectItem(item, matchIdx);
    this.render();
  }

  checkOutcome() {
    const remaining = this.getRemainingItems();
    if (remaining === 0 && this.boxQueue.length === 0) {
      this.status = 'won';
      this.message = `Level Cleared with ${this.movesLeft} move(s) remaining!`;
    } else if (this.movesLeft <= 0) {
      this.status = 'lost';
      this.message = 'Out of moves! Try increasing moveLimit or adjusting box order.';
    } else if (!this.hasAnyValidMove()) {
      this.status = 'lost';
      this.message = 'Deadlock: Buffer is full and no accessible item matches any visible box!';
    }
  }

  hasAnyValidMove() {
    // 1. Any buffered item matches a visible box (including parent boxes)?
    for (let i = 0; i < this.holdingOpenCount; i++) {
      const item = this.holdingSlots[i];
      if (item && this.findAcceptingBoxIndex(item.categoryId) !== -1) return true;
    }

    // 2. Any unlocked, reachable front cabinet item matches a visible box, or can be buffered?
    const hasFreeBuffer = this.firstFreeHoldingIndex() !== -1;
    for (let ci = 0; ci < this.cabinets.length; ci++) {
      if (!this.isCabinetReachable(ci)) continue;
      if (this.getCabinetLock(ci)) continue;
      const cab = this.cabinets[ci];
      for (const slot of cab.slots) {
        if (slot.items.length > 0 && slot.items[0].categoryId != null) {
          if (hasFreeBuffer || this.findAcceptingBoxIndex(slot.items[0].categoryId) !== -1) {
            return true;
          }
        }
      }
    }
    return false;
  }

  render() {
    const {
      movesEl,
      remainingEl,
      completedEl,
      statusBadge,
      boxesEl,
      bufferEl,
      messageEl,
      cabinetsEl
    } = this.els;

    movesEl.textContent = String(this.movesLeft);
    remainingEl.textContent = String(this.getRemainingItems());
    completedEl.textContent = `${this.completedBoxes} / ${this.totalBoxes}`;
    messageEl.textContent = this.message;

    statusBadge.className = 'badge ' + (
      this.status === 'won' ? 'badge-ok' : this.status === 'lost' ? 'badge-err' : 'badge-accent'
    );
    statusBadge.textContent =
      this.status === 'won' ? 'Cleared!' : this.status === 'lost' ? 'Failed' : 'Playing';
    this.updateAutoplayButton();

    // Visible boxes
    boxesEl.innerHTML = '';
    const visible = this.boxQueue.slice(0, this.visibleBoxCount);
    if (visible.length === 0) {
      boxesEl.innerHTML = '<div class="empty-hint">All boxes completed!</div>';
    } else {
      visible.forEach((b) => {
        const cat = this.catMap.get(b.categoryId);
        const catIcon = cat?.spritePreviews?.[0];
        const pct = Math.round((b.filled / b.capacity) * 100);
        const div = document.createElement('div');
        div.className = 'pt-box';
        div.style.setProperty('--cat-color', cat?.color || '#6366f1');
        div.innerHTML = `
          <div class="pt-box-title">
            <span class="pt-box-name">${catIcon ? `<img class="pt-box-icon" src="${catIcon}" alt="" />` : ''}${escapeHtml(cat?.displayName || 'Unknown')}</span>
            <span>${b.filled}/${b.capacity}</span>
          </div>
          <div class="pt-progress"><div class="pt-progress-fill" style="width:${pct}%"></div></div>
        `;
        boxesEl.appendChild(div);
      });
      const remainingExtra = this.maxExtraBoxes - this.extraBoxesUnlocked;
      const queuedCount = this.boxQueue.length - visible.length;
      for (let e = 0; e < remainingExtra; e++) {
        const unlockBtn = document.createElement('button');
        unlockBtn.type = 'button';
        unlockBtn.className = 'pt-box pt-box-unlock';
        unlockBtn.disabled = this.status !== 'playing' || queuedCount <= 0;
        unlockBtn.title = `Unlock extra active box (${this.extraBoxesUnlocked}/${this.maxExtraBoxes} unlocked)`;
        unlockBtn.innerHTML = `
          <span class="pt-box-unlock-plus">+</span>
          <span class="pt-box-unlock-sub">Open Box</span>
        `;
        unlockBtn.addEventListener('click', () => this.unlockExtraBox());
        boxesEl.appendChild(unlockBtn);
      }
      if (queuedCount > 0) {
        const q = document.createElement('div');
        q.className = 'badge badge-muted';
        q.style.alignSelf = 'center';
        q.textContent = `+${queuedCount} queued`;
        boxesEl.appendChild(q);
      }
    }

    // Buffer / Holding Slots
    if (bufferEl) {
      bufferEl.innerHTML = '';
      for (let i = 0; i < this.holdingCapacity; i++) {
        const isOpen = i < this.holdingOpenCount;
        const item = this.holdingSlots[i];
        const btn = document.createElement('button');

        if (!isOpen) {
          btn.className = 'pt-buffer-slot is-locked';
          btn.title = 'Unlock extra buffer slot (+1)';
          btn.textContent = '+';
          btn.disabled = this.status !== 'playing';
          btn.addEventListener('click', () => this.unlockExtraBufferSlot());
        } else if (!item) {
          btn.className = 'pt-buffer-slot is-empty';
          btn.disabled = true;
          btn.innerHTML = '<span class="slot-empty-label">Empty</span>';
        } else {
          const cat = this.catMap.get(item.categoryId);
          const preview = cat?.spritePreviews?.[item.spriteIndex];
          btn.className = 'pt-buffer-slot has-item';
          btn.style.setProperty('--cat-color', cat?.color || '#6366f1');
          btn.title = `Click to sort "${cat?.displayName || '?'}" (-1 move)`;
          btn.disabled = this.status !== 'playing';
          btn.innerHTML = `
            <div class="slot-item-visual ${preview ? 'has-img' : ''}">
              ${preview ? `<img src="${preview}" alt="" />` : `#${item.spriteIndex}`}
            </div>
            <div class="slot-item-name">${escapeHtml(cat?.displayName || '?')}</div>
          `;
          btn.addEventListener('click', () => this.handlePickHolding(i));
        }

        bufferEl.appendChild(btn);
      }
    }

    // Cabinets
    cabinetsEl.style.gridTemplateColumns = `repeat(${Math.max(1, this.columns)}, minmax(180px, 1fr))`;
    cabinetsEl.classList.toggle('is-falling-board', Boolean(this.fallingColumns));
    cabinetsEl.innerHTML = '';

    const buildCabinetCard = (cab, ci, { isOutOfReach = false, rowIdx = null } = {}) => {
      const lock = this.getCabinetLock(ci);
      const isDispenser = cab.kind === CABINET_KIND.DISPENSER;
      const card = document.createElement('div');
      card.className = `cabinet-card ${lock ? 'cabinet-locked' : ''} ${isDispenser ? 'cabinet-dispenser' : ''} ${isOutOfReach ? 'cabinet-out-of-reach' : ''}`;

      if (lock || isDispenser || rowIdx !== null) {
        const meta = document.createElement('div');
        meta.className = 'cabinet-header';
        const activeStepLock = this.locks.find((l) => !l.unlocked && l.categoryId == null);
        const stepQueuePos =
          lock && lock.categoryId == null
            ? this.locks.filter((l) => !l.unlocked && l.categoryId == null).indexOf(lock) + 1
            : 0;
        const lockLabel = lock
          ? (lock.categoryId != null
              ? `🔒 ${escapeHtml(this.catMap.get(lock.categoryId)?.displayName || '?')}`
              : stepQueuePos > 1
                ? `🔒 ${Math.max(0, lock.remainingCount)} (#${stepQueuePos})`
                : `🔒 ${Math.max(0, lock.remainingCount)}${activeStepLock === lock ? ' · active' : ''}`)
          : '';
        const rowBadge =
          rowIdx !== null
            ? isOutOfReach
              ? `<span class="badge badge-muted">Row ${rowIdx + 1} · Waiting</span>`
              : `<span class="badge badge-ok">Row ${rowIdx + 1}</span>`
            : '';
        meta.innerHTML = `
          <span class="cabinet-title">Cab #${ci + 1}${isDispenser ? ' · Dispenser' : ''}</span>
          <span style="display:flex;gap:4px;align-items:center;">
            ${rowBadge}
            ${lock ? `<span class="badge badge-warn">${lockLabel}</span>` : ''}
          </span>
        `;
        card.appendChild(meta);
      }

      const slotsDiv = document.createElement('div');
      slotsDiv.className = 'cabinet-slots';

      cab.slots.forEach((slot, si) => {
        // Dispenser only displays its 1 single active queue slot (index 1)
        if (isDispenser && si !== DISPENSER_SLOT) return;

        const btn = document.createElement('button');
        btn.className = `pt-slot-btn ${isDispenser ? 'pt-dispenser-slot' : ''}`;
        const top = slot.items[0];
        const nextItem = slot.items[1];
        const hasFront = top && top.categoryId != null;

        if (!hasFront || lock || isOutOfReach || this.status !== 'playing') {
          btn.disabled = true;
        }
        if (!hasFront) {
          if (nextItem && nextItem.categoryId != null) {
            const nonEmptyCount = slot.items.filter((it) => it.categoryId != null).length;
            const backCat = this.catMap.get(nextItem.categoryId);
            const backPreview = backCat?.spritePreviews?.[nextItem.spriteIndex];
            btn.classList.add('slot-waiting-layer');
            btn.title = 'Clear all remaining front items in this cabinet to unlock';
            btn.innerHTML = `
              ${nonEmptyCount > 1 ? `<span class="slot-stack-badge">×${nonEmptyCount}</span>` : ''}
              <div class="slot-item-visual slot-waiting-visual ${backPreview ? 'has-img' : ''}" style="--cat-color:${backCat?.color || '#475569'}">
                ${backPreview ? `<img src="${backPreview}" alt="" />` : `#${nextItem.spriteIndex}`}
              </div>
              <div class="slot-item-name">${escapeHtml(backCat?.displayName || '?')}</div>
            `;
          } else {
            btn.innerHTML = '<span class="slot-empty-label">Empty</span>';
          }
        } else {
          const nonEmptyCount = slot.items.filter((it) => it.categoryId != null).length;
          const cat = this.catMap.get(top.categoryId);
          const preview = cat?.spritePreviews?.[top.spriteIndex];
          let backPeekHtml = '';
          if (nextItem && nextItem.categoryId != null) {
            const backCat = this.catMap.get(nextItem.categoryId);
            const backPreview = backCat?.spritePreviews?.[nextItem.spriteIndex];
            backPeekHtml = `
              <div class="slot-back-peek ${backPreview ? 'has-img' : ''}" style="--back-color:${backCat?.color || '#475569'}">
                ${backPreview ? `<img src="${backPreview}" alt="" />` : `#${nextItem.spriteIndex}`}
              </div>
            `;
          }
          btn.style.setProperty('--cat-color', cat?.color || '#6366f1');
          btn.innerHTML = `
            ${nonEmptyCount > 1 ? `<span class="slot-stack-badge">×${nonEmptyCount}</span>` : ''}
            <div class="slot-visual-stack">
              ${backPeekHtml}
              <div class="slot-item-visual ${preview ? 'has-img' : ''}">
                ${preview ? `<img src="${preview}" alt="" />` : `#${top.spriteIndex}`}
              </div>
            </div>
            <div class="slot-item-name">${escapeHtml(cat?.displayName || '?')}</div>
          `;
          if (!isOutOfReach) {
            btn.addEventListener('click', () => this.handlePick(ci, si));
          }
        }
        slotsDiv.appendChild(btn);
      });

      if (lock) {
        const lockCat = lock.categoryId != null ? this.catMap.get(lock.categoryId) : null;
        const lockIcon = lockCat?.spritePreviews?.[0];
        const coreContent = lock.categoryId != null
          ? (lockIcon ? `<img src="${lockIcon}" alt="" />` : escapeHtml((lockCat?.displayName || '?').slice(0, 2)))
          : String(Math.max(0, lock.remainingCount));
        const overlay = document.createElement('div');
        overlay.className = 'cabinet-lock-overlay';
        overlay.innerHTML = buildLockTrapOverlayHtml(coreContent);
        slotsDiv.appendChild(overlay);
      }

      card.appendChild(slotsDiv);
      return card;
    };

    if (this.fallingColumns) {
      for (let col = 0; col < this.fallingColumns.columnCount; col++) {
        const colWrap = document.createElement('div');
        colWrap.className = 'pt-falling-col';
        const cabIds = this.fallingColumns.cabinetsInColumn(col);
        if (cabIds.length === 0) {
          const empty = document.createElement('div');
          empty.className = 'pt-falling-col-empty';
          empty.textContent = `Col #${col + 1} cleared`;
          colWrap.appendChild(empty);
        } else {
          const visibleCabIds = cabIds.slice(0, this.visibleRowsWhenFalling);
          const hiddenCount = Math.max(0, cabIds.length - visibleCabIds.length);
          visibleCabIds.forEach((ci, rowIdx) => {
            const card = buildCabinetCard(this.cabinets[ci], ci, {
              isOutOfReach: false,
              rowIdx
            });
            colWrap.appendChild(card);
          });
          if (hiddenCount > 0) {
            const cutoff = document.createElement('div');
            cutoff.className = 'pt-falling-cutoff';
            cutoff.textContent = `▲ +${hiddenCount} hidden`;
            colWrap.appendChild(cutoff);
          }
        }
        cabinetsEl.appendChild(colWrap);
      }
    } else if (this.emptyCells.length > 0) {
      const emptySet = new Set(this.emptyCells);
      const totalCells = this.cabinets.length + emptySet.size;
      let cabCursor = 0;
      for (let cellIdx = 0; cellIdx < totalCells; cellIdx++) {
        if (emptySet.has(cellIdx)) {
          const blank = document.createElement('div');
          blank.className = 'pt-empty-cell';
          blank.setAttribute('aria-hidden', 'true');
          cabinetsEl.appendChild(blank);
        } else if (cabCursor < this.cabinets.length) {
          cabinetsEl.appendChild(buildCabinetCard(this.cabinets[cabCursor], cabCursor));
          cabCursor++;
        }
      }
      while (cabCursor < this.cabinets.length) {
        cabinetsEl.appendChild(buildCabinetCard(this.cabinets[cabCursor], cabCursor));
        cabCursor++;
      }
    } else {
      this.cabinets.forEach((cab, ci) => {
        cabinetsEl.appendChild(buildCabinetCard(cab, ci));
      });
    }
  }
}

function buildLockTrapOverlayHtml(coreContent) {
  return `
    <svg class="cabinet-lock-chains" viewBox="0 0 240 120" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="chainGradPt" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#f1f5f9"/>
          <stop offset="50%" stop-color="#94a3b8"/>
          <stop offset="100%" stop-color="#475569"/>
        </linearGradient>
      </defs>
      <g stroke="#1e293b" stroke-width="11" stroke-linecap="round" stroke-dasharray="14 8" fill="none">
        <line x1="36" y1="6" x2="204" y2="114"/>
        <line x1="204" y1="6" x2="36" y2="114"/>
      </g>
      <g stroke="url(#chainGradPt)" stroke-width="7" stroke-linecap="round" stroke-dasharray="14 8" fill="none">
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
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
