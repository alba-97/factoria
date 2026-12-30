// Mints a GitHub App installation token for factoria.
// Usage: node github-app-token.mjs [owner/repo]
// Reads GITHUB_APP_ID and GITHUB_APP_PRIVATE_KEY_PATH from ../credentials.env.
import { createSign } from 'node:crypto';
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

const env = { ...parseEnv(credentialsPath), ...process.env };
const appId = env.GITHUB_APP_ID;
const keyPath = env.GITHUB_APP_PRIVATE_KEY_PATH;
if (!appId) throw new Error('GITHUB_APP_ID missing');
if (!keyPath || !existsSync(keyPath)) throw new Error(`Private key not found: ${keyPath}`);

const target = process.argv[2] ?? '';
const now = Math.floor(Date.now() / 1000);
const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
const payload = Buffer.from(JSON.stringify({ iat: now - 60, exp: now + 540, iss: appId })).toString('base64url');
const signer = createSign('RSA-SHA256');
signer.update(`${header}.${payload}`);
signer.end();
const jwt = `${header}.${payload}.${signer.sign(readFileSync(keyPath, 'utf8'), 'base64url')}`;

const gh = async (path, init = {}) => {
  const res = await fetch(`https://api.github.com${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${jwt}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'factoria-factory',
      ...(init.headers ?? {}),
    },
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${path} -> ${res.status}: ${JSON.stringify(body)}`);
  return body;
};

const installations = await gh('/app/installations');
const match = target
  ? installations.find((i) => i.account?.login?.toLowerCase() === target.split('/')[0].toLowerCase())
  : installations[0];
if (!match) throw new Error(`No installation found${target ? ` for ${target}` : ''}`);

const token = await gh(`/app/installations/${match.id}/access_tokens`, { method: 'POST' });
// stdout is the token only; callers must capture it without echoing.
process.stdout.write(token.token);
