import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeCloudLevels, listUnsynced, fingerprintAll, levelFingerprint } from '../js/cloudSync.js';
import { makeLevel } from './helpers.mjs';

const lvl = (id, moveLimit = 20) => makeLevel({ id, levelName: id, moveLimit });
const movesOf = (levels) => Object.fromEntries(levels.map((l) => [l.id, l.moveLimit]));

test('an untouched level follows the cloud', () => {
  const local = [lvl('a')];
  const res = mergeCloudLevels({ localLevels: local, incomingLevels: [lvl('a', 30), lvl('b')], base: fingerprintAll(local) });
  assert.deepEqual(movesOf(res.levels), { a: 30, b: 20 });
  assert.deepEqual(res.conflictIds, []);
  assert.deepEqual(listUnsynced(res.levels, res.base), { changed: [], deletedIds: [] });
});

test('a level saved only here survives a sync and stays listed as unsynced', () => {
  const cloud = [lvl('a'), lvl('b')];
  const res = mergeCloudLevels({ localLevels: [lvl('a', 55), lvl('b'), lvl('new')], incomingLevels: cloud, base: fingerprintAll(cloud) });
  assert.deepEqual(movesOf(res.levels), { a: 55, b: 20, new: 20 });
  assert.deepEqual(res.conflictIds, []);
  assert.deepEqual(listUnsynced(res.levels, res.base).changed.map((l) => l.id), ['a', 'new']);
});

test('a change on both sides keeps mine and reports a conflict until resolved', () => {
  const base = fingerprintAll([lvl('a')]);
  const first = mergeCloudLevels({ localLevels: [lvl('a', 55)], incomingLevels: [lvl('a', 77)], base });
  assert.deepEqual(movesOf(first.levels), { a: 55 });
  assert.deepEqual(first.conflictIds, ['a']);
  const second = mergeCloudLevels({ localLevels: first.levels, incomingLevels: [lvl('a', 77)], base: first.base });
  assert.deepEqual(second.conflictIds, ['a']);
});

test('the level with an open draft is not replaced under the user', () => {
  const local = [lvl('a')];
  const res = mergeCloudLevels({ localLevels: local, incomingLevels: [lvl('a', 77)], base: fingerprintAll(local), heldId: 'a' });
  assert.deepEqual(movesOf(res.levels), { a: 20 });
  assert.deepEqual(res.conflictIds, ['a']);
});

test('deletions: cloud removal is followed, local removal is remembered, edits win over removal', () => {
  const base = fingerprintAll([lvl('a'), lvl('b'), lvl('c')]);
  const res = mergeCloudLevels({ localLevels: [lvl('a'), lvl('c', 9)], incomingLevels: [lvl('b')], base });
  assert.deepEqual(movesOf(res.levels), { c: 9 });
  assert.deepEqual(listUnsynced(res.levels, res.base).deletedIds, ['b']);
  const revived = mergeCloudLevels({ localLevels: [], incomingLevels: [lvl('b', 31)], base });
  assert.deepEqual(movesOf(revived.levels), { b: 31 });
});

test('the fingerprint sees every exported field', () => {
  const print = levelFingerprint(lvl('a'));
  assert.equal(print, levelFingerprint(structuredClone(lvl('a'))));
  for (const change of [{ difficulty: 'hard' }, { columns: 3 }, { emptyCells: [1] }, { visibleRowsWhenFalling: 2 }, { cabinetLocks: [{ cabinet: 0, count: 2, categoryId: null }] }]) {
    assert.notEqual(print, levelFingerprint({ ...lvl('a'), ...change }));
  }
});
