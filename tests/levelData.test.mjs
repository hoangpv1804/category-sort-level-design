import test from 'node:test';
import assert from 'node:assert/strict';
import { crc32 } from 'node:zlib';
import { createDefaultLevels, exportLevelToJson, importLevelFromJson, normalizeLevel } from '../js/schema.js';
import { validateLevel } from '../js/validator.js';
import { parseDifficulty, suggestMoveLimit, difficultyOfWinRate } from '../js/difficulty.js';
import { evaluateLevelWinrate } from '../js/botEvaluator.js';
import { levelFingerprint } from '../js/cloudSync.js';
import { createZip } from '../js/zipWriter.js';
import { categories, makeLevel, shelf, A, B } from './helpers.mjs';

test('export then import keeps every level, in both formats', () => {
  for (const level of createDefaultLevels()) {
    for (const format of ['embedded', 'normalized']) {
      const source = { ...level, difficulty: 'super_hard' };
      const json = JSON.stringify(exportLevelToJson(source, categories, format));
      const back = importLevelFromJson(json, categories).level;
      assert.equal(levelFingerprint(normalizeLevel(back)), levelFingerprint(source), `${level.levelName} ${format}`);
    }
  }
});

test('difficulty is exported with the Unity names and left out when not set', () => {
  assert.equal(exportLevelToJson(makeLevel({ difficulty: 'super_hard' }), categories, 'normalized').difficulty, 'SuperHard');
  assert.ok(!('difficulty' in exportLevelToJson(makeLevel(), categories, 'normalized')));
});

test('difficulty is read from names, ids and enum numbers', () => {
  assert.equal(parseDifficulty('SuperHard'), 'super_hard');
  assert.equal(parseDifficulty('super_hard'), 'super_hard');
  assert.equal(parseDifficulty('1'), 'hard');
  assert.equal(parseDifficulty(0), 'normal');
  assert.equal(parseDifficulty('easy'), null);
  assert.equal(parseDifficulty(null), null);
});

test('what Unity rejects is an error, look-alike items are not an issue', () => {
  for (const level of createDefaultLevels()) assert.equal(validateLevel(level, categories).status, 'ok', level.levelName);
  const emptyFront = makeLevel({ cabinets: [shelf([A, A, A]), shelf([B, B, B]), shelf([])] });
  assert.equal(validateLevel(emptyFront, categories).status, 'err');
  const badSprite = makeLevel();
  badSprite.cabinets[0].slots[0].items[0].spriteIndex = 999;
  assert.equal(validateLevel(badSprite, categories).status, 'err');
});

test('the bot reports how many moves its wins take', () => {
  const report = evaluateLevelWinrate(makeLevel(), categories, { trials: 20, strategy: 'smart' });
  assert.equal(report.winRate, 100);
  assert.deepEqual(report.winMoves, { p75: 6, p90: 6, p95: 6 });
});

test('the suggested limit is tighter for harder levels and never below the minimum', () => {
  const winMoves = { p75: 60, p90: 64, p95: 66 };
  const of = (difficulty) => suggestMoveLimit({ difficulty, winMoves, minMoves: 55 });
  assert.ok(of('normal') > of('hard') && of('hard') > of('super_hard'));
  assert.equal(suggestMoveLimit({ difficulty: 'super_hard', winMoves, minMoves: 70 }), 72);
  assert.equal(suggestMoveLimit({ difficulty: 'hard', winMoves: null, minMoves: 70 }), null);
  assert.deepEqual([96, 95, 65, 40].map(difficultyOfWinRate), ['normal', 'hard', 'super_hard', null]);
});

test('the zip has one stored entry per file', async () => {
  const bytes = Buffer.from(await createZip([{ name: 'a.json', text: '{}' }, { name: 'b.json', text: 'é' }]).arrayBuffer());
  assert.equal(bytes.readUInt32LE(0), 0x04034b50);
  assert.equal(bytes.readUInt32LE(14), crc32('{}'));
  assert.equal(bytes.readUInt16LE(bytes.length - 12), 2);
});
