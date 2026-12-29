// Port of Unity's Editor/LevelImport/BoardSolver.cs, so the tool agrees with the importer.
// Collecting a matching item is always right, so the only choice is which cabinet's
// front layer to move into the holding slots to uncover what is behind it.

import { CABINET_KIND, DISPENSER_SLOT, categoryIncludes } from './schema.js';

const DEFAULT_NODE_BUDGET = 400_000;
const OPEN_HOLDING_SLOTS = 3;

function readCabinet(cab) {
  if (cab.kind === CABINET_KIND.DISPENSER) {
    return (cab.slots[DISPENSER_SLOT]?.items || []).filter((it) => it?.categoryId != null).map((it) => [it.categoryId]);
  }
  const depth = Math.max(0, ...cab.slots.map((slot) => slot.items.length));
  return Array.from({ length: depth }, (_, d) =>
    cab.slots.map((slot) => slot.items[d]?.categoryId).filter((id) => id != null)
  ).filter((layer) => layer.length > 0);
}

function createBoard(level, holdingSlots) {
  const cabinets = level.cabinets.map(readCabinet);
  const visibleRows = Math.max(0, Number(level.visibleRowsWhenFalling) || 0);
  let columns = null;
  if (visibleRows > 0) {
    columns = Array.from({ length: Math.max(1, level.columns) }, () => []);
    cabinets.forEach((layers, c) => {
      if (layers.length > 0) columns[c % columns.length].push(c);
    });
  }
  const boxes = level.boxQueue.map((box) => ({ id: box.categoryId, left: box.capacity }));
  const visible = Math.max(1, level.visibleBoxCount || 1);
  return {
    cabinets,
    columns,
    visibleRows,
    open: boxes.slice(0, visible),
    queue: boxes.slice(visible),
    held: [],
    holdingSlots,
    locks: (level.cabinetLocks || []).map((lock) => ({
      cabinet: lock.cabinet,
      count: lock.count,
      categoryId: lock.categoryId ?? null
    })),
    remaining: cabinets.reduce((sum, layers) => sum + layers.reduce((n, layer) => n + layer.length, 0), 0)
  };
}

function cloneBoard(board) {
  return {
    ...board,
    cabinets: board.cabinets.map((layers) => layers.map((layer) => [...layer])),
    columns: board.columns && board.columns.map((column) => [...column]),
    open: board.open.map((box) => ({ ...box })),
    queue: [...board.queue],
    held: [...board.held],
    locks: board.locks.map((lock) => ({ ...lock }))
  };
}

const isLocked = (board, c) => board.locks.some((lock) => lock.cabinet === c);

function isReachable(board, c) {
  if (!board.columns) return true;
  const row = board.columns[c % board.columns.length].indexOf(c);
  return row !== -1 && row < board.visibleRows;
}

function takeFromFront(board, c, index) {
  const layers = board.cabinets[c];
  layers[0].splice(index, 1);
  if (layers[0].length === 0) layers.shift();
  if (layers.length === 0 && board.columns) {
    const column = board.columns[c % board.columns.length];
    column.splice(column.indexOf(c), 1);
  }
}

function collectInto(board, boxIndex) {
  const box = board.open[boxIndex];
  box.left--;
  board.remaining--;

  const countLock = board.locks.findIndex((lock) => lock.categoryId === null);
  if (countLock !== -1 && --board.locks[countLock].count <= 0) board.locks.splice(countLock, 1);

  if (box.left > 0) return;
  if (board.queue.length > 0) board.open[boxIndex] = { ...board.queue.shift() };
  else board.open.splice(boxIndex, 1);
  const isWaitedFor = [...board.open, ...board.queue].some((other) => other.id === box.id);
  if (!isWaitedFor) board.locks = board.locks.filter((lock) => lock.categoryId !== box.id);
}

/**
 * Returns { status: 'solvable', minMoves } | { status: 'unsolvable' } | { status: 'unknown' }.
 * minMoves ignores the level's moveLimit, so callers can compare the two. 'unknown' = search budget spent.
 */
export function solveLevel(level, categories, { holdingSlots = OPEN_HOLDING_SLOTS, nodeBudget = DEFAULT_NODE_BUDGET } = {}) {
  const catMap = new Map(categories.map((cat) => [cat.id, cat]));
  const start = createBoard(level, holdingSlots);
  if (start.remaining === 0 || level.boxQueue.length === 0) return { status: 'unsolvable' };

  const acceptCache = new Map();
  const accepts = (boxId, itemId) => {
    const key = `${boxId}|${itemId}`;
    if (!acceptCache.has(key)) acceptCache.set(key, categoryIncludes(boxId, itemId, catMap));
    return acceptCache.get(key);
  };
  const acceptingBox = (board, itemId) => board.open.findIndex((box) => accepts(box.id, itemId));

  // Items that end up in the same box are interchangeable
  const groups = new Map();
  const groupOf = (itemId) => {
    if (!groups.has(itemId)) groups.set(itemId, level.boxQueue.find((box) => accepts(box.categoryId, itemId))?.categoryId ?? itemId);
    return groups.get(itemId);
  };

  let nodes = 0;
  let isBudgetSpent = false;

  const collectGreedily = (board) => {
    let used = 0;
    let progressed = true;
    while (progressed) {
      progressed = false;
      for (let c = 0; c < board.cabinets.length; c++) {
        for (let i = 0; i < (board.cabinets[c][0]?.length || 0); ) {
          if (isLocked(board, c) || !isReachable(board, c)) break;
          const box = acceptingBox(board, board.cabinets[c][0][i]);
          if (box === -1) {
            i++;
            continue;
          }
          takeFromFront(board, c, i);
          collectInto(board, box);
          used++;
          progressed = true;
        }
      }
      for (let h = 0; h < board.held.length; ) {
        const box = acceptingBox(board, board.held[h]);
        if (box === -1) {
          h++;
          continue;
        }
        board.held.splice(h, 1);
        collectInto(board, box);
        used++;
        progressed = true;
      }
    }
    return used;
  };

  const revealsItems = (board, c) => {
    if (board.cabinets[c].length === 0 || isLocked(board, c)) return false;
    const hasMoreLayers = board.cabinets[c].length >= 2;
    if (!board.columns) return hasMoreLayers;
    return isReachable(board, c) && (hasMoreLayers || board.columns[c % board.columns.length].length > board.visibleRows);
  };

  const cabinetKey = (board, c) => {
    const lock = board.locks.find((entry) => entry.cabinet === c);
    return `${lock ? `${lock.count}*${lock.categoryId ?? ''}*` : ''}${board.cabinets[c]
      .map((layer) => layer.map(groupOf).sort().join(','))
      .join('/')}`;
  };

  const boardKey = (board) => {
    const cabinets = board.columns
      ? board.columns.map((column) => {
          const keys = column.map((c) => cabinetKey(board, c));
          return `${keys.slice(0, board.visibleRows).sort().join('+')}^${keys.slice(board.visibleRows).join('+')}`;
        })
      : board.cabinets.map((_, c) => cabinetKey(board, c));
    return `${cabinets.sort().join('|')}#${board.held.map(groupOf).sort().join(',')}#${board.open
      .map((box) => `${box.id}:${box.left}`)
      .join(';')}#${board.queue.length}`;
  };

  const search = (board, moves, seen) => {
    if (++nodes > nodeBudget) {
      isBudgetSpent = true;
      return false;
    }
    let movesLeft = moves - collectGreedily(board);
    if (movesLeft < 0) return false;
    if (board.remaining === 0) return true;
    if (movesLeft < board.remaining + 1) return false;
    const free = board.holdingSlots - board.held.length;
    if (free <= 0) return false;

    const key = boardKey(board);
    if (seen.has(key) && seen.get(key) >= movesLeft) return false;
    seen.set(key, movesLeft);

    for (let c = 0; c < board.cabinets.length; c++) {
      if (!revealsItems(board, c)) continue;
      const count = board.cabinets[c][0].length;
      if (count > free) continue;
      const next = cloneBoard(board);
      for (let i = 0; i < count; i++) {
        next.held.push(next.cabinets[c][0][0]);
        takeFromFront(next, c, 0);
      }
      if (search(next, movesLeft - count, seen)) return true;
      if (isBudgetSpent) return false;
    }
    return false;
  };

  // Every item is held at most once, so twice the item count is always enough moves
  const mostMoves = start.remaining * 2;
  if (!search(cloneBoard(start), mostMoves, new Map())) return { status: isBudgetSpent ? 'unknown' : 'unsolvable' };

  nodes = 0;
  for (let limit = start.remaining; limit <= mostMoves; limit++) {
    if (search(cloneBoard(start), limit, new Map())) return { status: 'solvable', minMoves: limit };
    if (isBudgetSpent) return { status: 'solvable', minMoves: null };
  }
  return { status: 'solvable', minMoves: null };
}
