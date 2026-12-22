// Interactive Playtest Simulator for Category Sort levels.

export class PlaytestSession {
  constructor(level, categories, els) {
    this.sourceLevel = level;
    this.categories = categories;
    this.catMap = new Map(categories.map((c) => [c.id, c]));
    this.els = els;
    this.reset();
  }

  reset() {
    this.movesLeft = this.sourceLevel.moveLimit;
    this.visibleBoxCount = this.sourceLevel.visibleBoxCount;
    this.columns = this.sourceLevel.columns;
    this.cabinets = this.sourceLevel.cabinets.map((cab) => ({
      slots: cab.slots.map((slot) => ({
        items: slot.items.map((it) => ({ ...it }))
      }))
    }));
    this.boxQueue = this.sourceLevel.boxQueue.map((b) => ({
      categoryId: b.categoryId,
      capacity: b.capacity,
      filled: 0
    }));
    this.completedBoxes = 0;
    this.totalBoxes = this.boxQueue.length;
    this.status = 'playing'; // playing | won | lost
    this.message = 'Click any front item in a cabinet to sort it into a matching visible box.';
    this.render();
  }

  getRemainingItems() {
    let count = 0;
    this.cabinets.forEach((c) =>
      c.slots.forEach((s) => {
        count += s.items.length;
      })
    );
    return count;
  }

  handlePick(cabIdx, slotIdx) {
    if (this.status !== 'playing') return;
    const slot = this.cabinets[cabIdx]?.slots[slotIdx];
    if (!slot || slot.items.length === 0) return;

    const topItem = slot.items[0];
    const visibleBoxes = this.boxQueue.slice(0, this.visibleBoxCount);
    const matchIdx = visibleBoxes.findIndex(
      (b) => b.categoryId === topItem.categoryId && b.filled < b.capacity
    );

    if (matchIdx === -1) {
      const catName = this.catMap.get(topItem.categoryId)?.displayName || 'Unknown';
      this.message = `No visible box accepts "${catName}" right now!`;
      this.render();
      return;
    }

    // Perform move
    slot.items.shift();
    this.movesLeft--;
    const box = this.boxQueue[matchIdx];
    box.filled++;

    const catName = this.catMap.get(topItem.categoryId)?.displayName || 'Unknown';
    if (box.filled >= box.capacity) {
      this.boxQueue.splice(matchIdx, 1);
      this.completedBoxes++;
      this.message = `Completed "${catName}" box! Next queued box slides in.`;
    } else {
      this.message = `Sorted "${catName}" #${topItem.spriteIndex} (${box.filled}/${box.capacity}).`;
    }

    const remaining = this.getRemainingItems();
    if (remaining === 0 && this.boxQueue.length === 0) {
      this.status = 'won';
      this.message = `Level Cleared with ${this.movesLeft} move(s) remaining!`;
    } else if (this.movesLeft <= 0) {
      this.status = 'lost';
      this.message = 'Out of moves! Try increasing moveLimit or adjusting box order.';
    } else if (!this.hasAnyValidMove()) {
      this.status = 'lost';
      this.message = 'Deadlock: No front cabinet item matches any visible box!';
    }

    this.render();
  }

  hasAnyValidMove() {
    const visibleCats = new Set(
      this.boxQueue.slice(0, this.visibleBoxCount).map((b) => b.categoryId)
    );
    for (const cab of this.cabinets) {
      for (const slot of cab.slots) {
        if (slot.items.length > 0 && visibleCats.has(slot.items[0].categoryId)) {
          return true;
        }
      }
    }
    return false;
  }

  render() {
    const { movesEl, remainingEl, completedEl, statusBadge, boxesEl, messageEl, cabinetsEl } = this.els;
    movesEl.textContent = String(this.movesLeft);
    remainingEl.textContent = String(this.getRemainingItems());
    completedEl.textContent = `${this.completedBoxes} / ${this.totalBoxes}`;
    messageEl.textContent = this.message;

    statusBadge.className = 'badge ' + (
      this.status === 'won' ? 'badge-ok' : this.status === 'lost' ? 'badge-err' : 'badge-accent'
    );
    statusBadge.textContent =
      this.status === 'won' ? 'Cleared!' : this.status === 'lost' ? 'Failed' : 'Playing';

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
      const queuedCount = this.boxQueue.length - visible.length;
      if (queuedCount > 0) {
        const q = document.createElement('div');
        q.className = 'badge badge-muted';
        q.style.alignSelf = 'center';
        q.textContent = `+${queuedCount} queued`;
        boxesEl.appendChild(q);
      }
    }

    // Cabinets
    cabinetsEl.style.gridTemplateColumns = `repeat(${Math.max(1, this.columns)}, minmax(180px, 1fr))`;
    cabinetsEl.innerHTML = '';
    this.cabinets.forEach((cab, ci) => {
      const card = document.createElement('div');
      card.className = 'cabinet-card';
      const slotsDiv = document.createElement('div');
      slotsDiv.className = 'cabinet-slots';

      cab.slots.forEach((slot, si) => {
        const btn = document.createElement('button');
        btn.className = 'pt-slot-btn';
        if (slot.items.length === 0 || this.status !== 'playing') {
          btn.disabled = true;
        }
        if (slot.items.length === 0) {
          btn.innerHTML = '<span class="slot-empty-label">Empty</span>';
        } else {
          const top = slot.items[0];
          const cat = this.catMap.get(top.categoryId);
          const preview = cat?.spritePreviews?.[top.spriteIndex];
          btn.style.setProperty('--cat-color', cat?.color || '#6366f1');
          btn.innerHTML = `
            ${slot.items.length > 1 ? `<span class="slot-stack-badge">×${slot.items.length}</span>` : ''}
            <div class="slot-item-visual ${preview ? 'has-img' : ''}">
              ${preview ? `<img src="${preview}" alt="" />` : `#${top.spriteIndex}`}
            </div>
            <div class="slot-item-name">${escapeHtml(cat?.displayName || '?')}</div>
          `;
          btn.addEventListener('click', () => this.handlePick(ci, si));
        }
        slotsDiv.appendChild(btn);
      });

      card.appendChild(slotsDiv);
      cabinetsEl.appendChild(card);
    });
  }
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
