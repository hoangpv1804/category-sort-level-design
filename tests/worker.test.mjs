import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../mcp/worker/src/index.js';
import { levelFingerprint } from '../js/cloudSync.js';
import { makeLevel } from './helpers.mjs';

const env = { GITHUB_TOKEN: 'fake', API_KEY: 'k' };

// Just enough of GitHub's Git Data API; onBeforePatch lets another commit slip in
function fakeGitHub(levels) {
  const commits = { c0: levels };
  const blobs = [];
  const trees = [];
  const gh = { head: 'c0', commits, onBeforePatch: null };
  const fileOf = (list) => `export const BUILTIN_LEVELS_UPDATED_AT = "2026-01-01";\nexport const BUILTIN_LEVEL_DEFS = ${JSON.stringify(list)};\n`;
  gh.fetch = async (url, options = {}) => {
    const path = new URL(url).pathname;
    const body = options.body ? JSON.parse(options.body) : null;
    const reply = (obj, status = 200) => new Response(JSON.stringify(obj), { status });
    if (path.includes('/git/ref/heads/')) return reply({ object: { sha: gh.head } });
    if (path.endsWith('/contents/js/builtinLevels.js')) {
      const sha = new URL(url).searchParams.get('ref');
      return reply({ content: Buffer.from(fileOf(commits[sha])).toString('base64') });
    }
    if (path.endsWith('/git/blobs')) return reply({ sha: `b${blobs.push(body.content) - 1}` });
    if (path.endsWith('/git/trees')) return reply({ sha: `t${trees.push(body.tree) - 1}` });
    if (path.endsWith('/git/commits')) {
      const file = trees[Number(body.tree.slice(1))].find((e) => e.path === 'js/builtinLevels.js');
      const sha = `c${Object.keys(commits).length}`;
      commits[sha] = JSON.parse(blobs[Number(file.sha.slice(1))].match(/DEFS = (.*);/)[1]);
      commits[sha].parent = body.parents[0];
      return reply({ sha });
    }
    if (path.includes('/git/commits/')) return reply({ tree: { sha: 'base' } });
    if (options.method === 'PATCH') {
      gh.onBeforePatch?.();
      if (commits[body.sha].parent !== gh.head) return reply({ message: 'Update is not a fast forward' }, 422);
      gh.head = body.sha;
      return reply({});
    }
    throw new Error(`Unexpected ${url}`);
  };
  globalThis.fetch = gh.fetch;
  return gh;
}

const call = (method, path, body) =>
  worker.fetch(new Request(`https://w.test${path}`, { method, headers: { Authorization: 'Bearer k' }, body: body && JSON.stringify(body) }), env);
const lvl = (id, moveLimit = 20) => makeLevel({ id, levelName: id, moveLimit });

test('a save from the current version is stored with its difficulty', async () => {
  const gh = fakeGitHub([lvl('a'), lvl('b')]);
  const res = await call('PUT', '/api/levels/a', { level: { ...lvl('a', 33), difficulty: 'hard' }, baseFingerprint: levelFingerprint(lvl('a')) });
  assert.equal(res.status, 200);
  assert.equal(gh.commits[gh.head][0].moveLimit, 33);
  assert.equal(gh.commits[gh.head][0].difficulty, 'hard');
});

test('a save or delete from an old version is refused and returns the cloud level', async () => {
  const gh = fakeGitHub([lvl('a', 77), lvl('b')]);
  const stale = levelFingerprint(lvl('a'));
  const put = await call('PUT', '/api/levels/a', { level: lvl('a', 99), baseFingerprint: stale });
  assert.equal(put.status, 409);
  assert.equal((await put.json()).level.moveLimit, 77);
  assert.equal((await call('DELETE', `/api/levels/a?baseFingerprint=${stale}`)).status, 409);
  assert.equal(gh.head, 'c0');
});

test('an editor that sends no fingerprint still works', async () => {
  const gh = fakeGitHub([lvl('a', 77), lvl('b')]);
  assert.equal((await call('PUT', '/api/levels/a', { level: lvl('a', 99) })).status, 200);
  assert.equal(gh.commits[gh.head][0].moveLimit, 99);
});

test('a commit landing during a save is kept, not overwritten', async () => {
  const gh = fakeGitHub([lvl('a'), lvl('b')]);
  gh.onBeforePatch = () => {
    gh.onBeforePatch = null;
    gh.commits.other = [lvl('a'), lvl('b', 44)];
    gh.head = 'other';
  };
  const res = await call('PUT', '/api/levels/a', { level: lvl('a', 33), baseFingerprint: levelFingerprint(lvl('a')) });
  assert.equal(res.status, 200);
  assert.deepEqual(gh.commits[gh.head].map((l) => l.moveLimit), [33, 44]);
});

test('a second level cannot take an existing name', async () => {
  fakeGitHub([lvl('a'), lvl('b')]);
  const res = await call('PUT', '/api/levels/new', { level: { ...lvl('new'), levelName: 'a' }, baseFingerprint: null });
  assert.equal(res.status, 400);
});
