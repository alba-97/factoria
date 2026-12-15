// Creates (or finds) a GitHub issue as the factoria GitHub App (factoria-bot).
// Usage: node github-issue.mjs --input <file.json> [--force]
// input.json: { repo, title, bodyFile, search?, update? }
//   repo      "owner/repo"
//   title     issue title
//   bodyFile  UTF-8 markdown file with the body
//   search    optional regex/keyword used to reuse an existing issue
//   update    optional issue number to update instead of creating
// Reads GITHUB_APP_ID and GITHUB_APP_PRIVATE_KEY_PATH from ../credentials.env.
// Never prints the installation token.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const credentialsPath = resolve(here, '..', 'credentials.env');

function parseEnv(file) {
  const out = {};
  if (!existsSync(file)) return out;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (m && !line.trimStart().startsWith('#')) out[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
  return out;
}

const args = process.argv.slice(2);
const inputIdx = args.indexOf('--input');
const inputPath = inputIdx >= 0 ? args[inputIdx + 1] : null;
if (!inputPath) {
  console.error('Missing --input <file.json>');
  process.exit(1);
}
const force = args.includes('--force');
const spec = JSON.parse(readFileSync(inputPath, 'utf8'));
if (!spec.repo || !spec.title || !spec.bodyFile) {
  console.error('input.json needs repo, title and bodyFile');
  process.exit(1);
}

const bodyPath = resolve(spec.bodyFile);
if (!existsSync(bodyPath)) {
  console.error(`bodyFile not found: ${bodyPath}`);
  process.exit(1);
}
const body = readFileSync(bodyPath, 'utf8');

// Mint an installation token without ever printing it.
const tokenScript = join(here, 'github-app-token.mjs');
const token = execFileSync(process.execPath, [tokenScript, spec.repo], {
  encoding: 'utf8',
  env: { ...process.env, GITHUB_APP_ID: parseEnv(credentialsPath).GITHUB_APP_ID },
}).trim();
if (!token) {
  console.error('Could not mint GitHub App installation token');
  process.exit(1);
}

const headers = {
  Authorization: `Bearer ${token}`,
  Accept: 'application/vnd.github+json',
  'User-Agent': 'factoria-factory',
  'Content-Type': 'application/json',
};

async function gh(path, init = {}) {
  const res = await fetch(`https://api.github.com${path}`, { ...init, headers });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) throw new Error(`${path} -> ${res.status}: ${String(text).slice(0, 300)}`);
  return data;
}

let issue = null;
if (spec.update) {
  issue = await gh(`/repos/${spec.repo}/issues/${spec.update}`, {
    method: 'PATCH',
    body: JSON.stringify({ title: spec.title, body }),
  });
  console.log(`updated #${issue.number} ${issue.html_url}`);
} else {
  if (spec.search) {
    const found = await gh(`/repos/${spec.repo}/issues?state=all&per_page=100`);
    const re = new RegExp(spec.search, 'i');
    const hit = Array.isArray(found)
      ? found.find((i) => re.test(i.title) || re.test(i.body ?? ''))
      : null;
    if (hit) {
      console.log(`exists #${hit.number} [${hit.state}] ${hit.html_url} (not creating a duplicate)`);
      process.exit(0);
    }
  }
  issue = await gh(`/repos/${spec.repo}/issues`, {
    method: 'POST',
    body: JSON.stringify({ title: spec.title, body }),
  });
  console.log(`created #${issue.number} ${issue.html_url}`);
}

const detail = await gh(`/repos/${spec.repo}/issues/${issue.number}`);
console.log(`author=${detail.user?.login ?? 'unknown'} state=${detail.state}`);

if (spec.comment) {
  await gh(`/repos/${spec.repo}/issues/${issue.number}/comments`, {
    method: 'POST',
    body: JSON.stringify({ body: spec.comment }),
  });
  console.log('commented');
}

if (spec.close) {
  await gh(`/repos/${spec.repo}/issues/${issue.number}`, {
    method: 'PATCH',
    body: JSON.stringify({
      state: 'closed',
      state_reason: spec.close === 'not_planned' ? 'not_planned' : 'completed',
    }),
  });
  console.log(`closed (${spec.close === 'not_planned' ? 'not planned' : 'completed'})`);
}
