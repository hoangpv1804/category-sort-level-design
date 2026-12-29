// GitHub REST & Git Data API store for Cloudflare Workers.
// Reads js/builtinLevels.js from the configured branch (default: "deploy")
// and commits js/builtinLevels.js + changed data/levels/*.json atomically in 1 commit.

import { normalizeLevel, exportLevelToJson } from '../../../js/schema.js';

const GITHUB_API = 'https://api.github.com';

function decodeBase64Utf8(b64) {
  const clean = b64.replace(/\s+/g, '');
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

async function ghFetch(env, apiPath, options = {}) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'category-sort-level-mcp-worker',
    'X-GitHub-Api-Version': '2022-11-28',
    ...(options.headers || {})
  };
  if (env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${env.GITHUB_TOKEN}`;
  }

  const res = await fetch(`${GITHUB_API}${apiPath}`, {
    ...options,
    headers
  });

  if (!res.ok) {
    const errText = await res.text();
    const err = new Error(`GitHub API ${res.status} on ${apiPath}: ${errText}`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export function getRepoConfig(env) {
  return {
    owner: env.GITHUB_OWNER || 'hoangpv1804',
    repo: env.GITHUB_REPO || 'category-sort-level-design',
    branch: env.GITHUB_BRANCH || 'deploy'
  };
}

const MAX_COMMIT_ATTEMPTS = 3;

// The commit each loaded level list came from, so a save is built on exactly what was read
const headOfLoadedLevels = new WeakMap();

class BranchMovedError extends Error {}

/** Re-runs a whole read-change-commit task when another commit landed in between. */
export async function retryWhenBranchMoves(task) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await task();
    } catch (err) {
      if (!(err instanceof BranchMovedError) || attempt >= MAX_COMMIT_ATTEMPTS) throw err;
    }
  }
}

async function getBranchHead(env) {
  const { owner, repo, branch } = getRepoConfig(env);
  const ref = await ghFetch(env, `/repos/${owner}/${repo}/git/ref/heads/${encodeURIComponent(branch)}`);
  return ref.object.sha;
}

export async function loadLevelsFromGitHub(env) {
  const { owner, repo, branch } = getRepoConfig(env);
  const headSha = await getBranchHead(env);
  const data = await ghFetch(
    env,
    `/repos/${owner}/${repo}/contents/js/builtinLevels.js?ref=${headSha}`
  );
  let text = '';
  if (data.content) {
    text = decodeBase64Utf8(data.content);
  } else if (data.sha) {
    // GitHub Contents API omits `content` for files > 1 MB; fetch via Git Blob API (up to 100 MB)
    const blob = await ghFetch(env, `/repos/${owner}/${repo}/git/blobs/${data.sha}`);
    text = decodeBase64Utf8(blob.content || '');
  }
  const match = text.match(/export const BUILTIN_LEVEL_DEFS\s*=\s*(\[[\s\S]*\]);/);
  if (!match) {
    throw new Error('Could not parse BUILTIN_LEVEL_DEFS from js/builtinLevels.js on GitHub.');
  }
  const updatedAtMatch = text.match(/export const BUILTIN_LEVELS_UPDATED_AT\s*=\s*"([^"]+)"/);
  const levels = JSON.parse(match[1]).map(normalizeLevel);
  headOfLoadedLevels.set(levels, headSha);
  return {
    levels,
    updatedAt: updatedAtMatch ? updatedAtMatch[1] : null,
    branch,
    repo: `${owner}/${repo}`
  };
}

/**
 * Atomically commits js/builtinLevels.js and updated/deleted data/levels/<name>.json
 * onto the configured branch (default: "deploy") using GitHub Git Data API.
 */
export async function commitLevelsToGitHub(
  env,
  levels,
  categories,
  { message = 'chore(levels): update levels via Cloud MCP', changedLevelNames = [], deletedLevelNames = [] } = {}
) {
  if (!env.GITHUB_TOKEN) {
    throw new Error('Missing GITHUB_TOKEN secret on Cloudflare Worker. Run: npx wrangler secret put GITHUB_TOKEN');
  }

  const { owner, repo, branch } = getRepoConfig(env);
  const normalized = levels.map(normalizeLevel);
  const updatedAt = new Date().toISOString();

  const builtinJsContent =
    '// Synced via Category Sort Cloud MCP Worker\n' +
    `export const BUILTIN_LEVELS_UPDATED_AT = ${JSON.stringify(updatedAt)};\n` +
    'export const BUILTIN_LEVEL_DEFS = ' +
    JSON.stringify(normalized) +
    ';\n';

  // 1. Build on the commit the levels were read from
  const headCommitSha = headOfLoadedLevels.get(levels) ?? (await getBranchHead(env));
  const headCommit = await ghFetch(
    env,
    `/repos/${owner}/${repo}/git/commits/${headCommitSha}`
  );
  const baseTreeSha = headCommit.tree.sha;

  // 2. Build tree entries (always update js/builtinLevels.js + changed/deleted level JSON files)
  const treeEntries = [];

  const createBlob = async (content) => {
    const blob = await ghFetch(env, `/repos/${owner}/${repo}/git/blobs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content, encoding: 'utf-8' })
    });
    return blob.sha;
  };

  const builtinBlobSha = await createBlob(builtinJsContent);
  treeEntries.push({
    path: 'js/builtinLevels.js',
    mode: '100644',
    type: 'blob',
    sha: builtinBlobSha
  });

  const levelByName = new Map(
    normalized.map((l) => [l.levelName.toLowerCase(), l])
  );

  for (const name of changedLevelNames) {
    const lvl = levelByName.get(String(name).toLowerCase());
    if (!lvl) continue;
    const safeName = lvl.levelName.replace(/[^a-zA-Z0-9_-]+/g, '_') || lvl.id;
    const jsonText = JSON.stringify(exportLevelToJson(lvl, categories, 'normalized'), null, 2) + '\n';
    const blobSha = await createBlob(jsonText);
    treeEntries.push({
      path: `data/levels/${safeName}.json`,
      mode: '100644',
      type: 'blob',
      sha: blobSha
    });
  }

  for (const name of deletedLevelNames) {
    const safeName = String(name).replace(/[^a-zA-Z0-9_-]+/g, '_');
    if (!safeName) continue;
    treeEntries.push({
      path: `data/levels/${safeName}.json`,
      mode: '100644',
      type: 'blob',
      sha: null // deletes file from tree if it exists
    });
  }

  // 3. Create new tree
  const newTree = await ghFetch(env, `/repos/${owner}/${repo}/git/trees`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      base_tree: baseTreeSha,
      tree: treeEntries
    })
  });

  // 4. Create commit
  const newCommit = await ghFetch(env, `/repos/${owner}/${repo}/git/commits`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message,
      tree: newTree.sha,
      parents: [headCommitSha]
    })
  });

  // 5. Move branch ref forward
  try {
    await ghFetch(env, `/repos/${owner}/${repo}/git/refs/heads/${encodeURIComponent(branch)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sha: newCommit.sha, force: false })
    });
  } catch (err) {
    // GitHub answers 422 when the branch is no longer at the parent commit
    if (err.status === 422) throw new BranchMovedError(`Branch "${branch}" changed while saving. Try again.`);
    throw err;
  }

  return {
    branch,
    repo: `${owner}/${repo}`,
    commitSha: newCommit.sha.slice(0, 7),
    commitMessage: message,
    updatedAt,
    count: normalized.length
  };
}
