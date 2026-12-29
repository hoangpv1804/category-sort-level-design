import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultLevels } from '../js/schema.js';
import { solveLevel } from '../js/solver.js';
import { categories, makeLevel, shelf, A, B, C } from './helpers.mjs';

test('every built-in level is solvable within its move limit', () => {
  for (const level of createDefaultLevels()) {
    const res = solveLevel(level, categories);
    assert.equal(res.status, 'solvable', level.levelName);
    assert.ok(res.minMoves <= level.moveLimit, `${level.levelName}: ${res.minMoves} > ${level.moveLimit}`);
  }
});

test('a board without obstacles takes one move per item', () => {
  assert.deepEqual(solveLevel(makeLevel(), categories), { status: 'solvable', minMoves: 6 });
});

test('items in front of a needed one cost one extra move each', () => {
  const level = makeLevel({
    visibleBoxCount: 1,
    cabinets: [shelf([B, B], [A, A, A])],
    boxQueue: [{ categoryId: A, capacity: 3 }, { categoryId: B, capacity: 2 }]
  });
  assert.deepEqual(solveLevel(level, categories), { status: 'solvable', minMoves: 7 });
});

test('a board that needs more than the open holding slots is unsolvable', () => {
  const level = makeLevel({
    visibleBoxCount: 1,
    cabinets: [shelf([B, B, B], [C, C, C], [A, A, A])],
    boxQueue: [A, B, C].map((categoryId) => ({ categoryId, capacity: 3 }))
  });
  assert.equal(solveLevel(level, categories).status, 'unsolvable');
  assert.equal(solveLevel(level, categories, { holdingSlots: 6 }).status, 'solvable');
});

test('count locks open one after another, category locks when the boxes are done', () => {
  const locked = (cabinetLocks) => solveLevel(makeLevel({ cabinetLocks }), categories).status;
  assert.equal(locked([{ cabinet: 1, count: 3, categoryId: null }]), 'solvable');
  assert.equal(locked([{ cabinet: 1, count: 4, categoryId: null }]), 'unsolvable');
  assert.equal(locked([{ cabinet: 1, count: 0, categoryId: A }]), 'solvable');
  assert.equal(locked([{ cabinet: 1, count: 0, categoryId: B }]), 'unsolvable');
});
