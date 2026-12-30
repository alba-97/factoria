// Creates, inspects and merges GitHub pull requests for factory jobs.
// Usage:
//   node github-pr.mjs --input <pr.json>
//     { repo: "owner/repo", head: "factory/<id>", base: "<defaultBranch>",
//       title, bodyFile, search? }
//     Creates an open PR (reuses an existing open PR for head/base) and prints
//     "created #N url" or "exists #N url".
//   node github-pr.mjs --status <owner/repo#number>
//     Prints a compact JSON summary (state, merged, merged_at, merge_commit_sha, html_url).
//   node github-pr.mjs --merge <owner/repo#number> [--method merge|squash|rebase]
//     Merges an open PR via the GitHub API. Prints "merged <sha> url" or
//     "already-merged <sha> url".
// Auth: GITHUB_TOKEN from ../credentials.env (or the environment). Never prints it.
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const credentialsPath = resolve(here, "..", "credentials.env");

function parseEnv(file) {
  const out = {};
  if (!existsSync(file)) return out;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (m && !line.trimStart().startsWith("#")) out[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return out;
}

const env = { ...parseEnv(credentialsPath), ...process.env };
const token = env.GITHUB_TOKEN;
if (!token) {
  console.error("GITHUB_TOKEN missing");
  process.exit(1);
}

const headers = {
  Authorization: `Bearer ${token}`,
  Accept: "application/vnd.github+json",
  "User-Agent": "factoria-factory",
  "Content-Type": "application/json",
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

function parsePrRef(ref) {
  const m = /^([^/#]+)\/([^#]+)#(\d+)$/.exec(ref);
  if (!m) throw new Error(`Invalid PR ref "${ref}" (expected owner/repo#number)`);
  return { repo: `${m[1]}/${m[2]}`, number: Number(m[3]) };
}

const args = process.argv.slice(2);

if (args[0] === "--input") {
  const inputPath = args[1];
  if (!inputPath) {
    console.error("Missing --input <file.json>");
    process.exit(1);
  }
  const spec = JSON.parse(readFileSync(inputPath, "utf8"));
  if (!spec.repo || !spec.head || !spec.base || !spec.title || !spec.bodyFile) {
    console.error("input.json needs repo, head, base, title and bodyFile");
    process.exit(1);
  }
  const bodyPath = resolve(spec.bodyFile);
  if (!existsSync(bodyPath)) {
    console.error(`bodyFile not found: ${bodyPath}`);
    process.exit(1);
  }
  const body = readFileSync(bodyPath, "utf8");
  const owner = spec.repo.split("/")[0];
  const open = await gh(
    `/repos/${spec.repo}/pulls?state=open&head=${encodeURIComponent(`${owner}:${spec.head}`)}&base=${encodeURIComponent(spec.base)}&per_page=10`,
  );
  const existing = Array.isArray(open)
    ? open.find((p) => p.head?.ref === spec.head && p.base?.ref === spec.base)
    : null;
  if (existing) {
    console.log(`exists #${existing.number} ${existing.html_url}`);
    process.exit(0);
  }
  const pr = await gh(`/repos/${spec.repo}/pulls`, {
    method: "POST",
    body: JSON.stringify({ title: spec.title, body, head: spec.head, base: spec.base }),
  });
  console.log(`created #${pr.number} ${pr.html_url}`);
} else if (args[0] === "--status") {
  const { repo, number } = parsePrRef(args[1] ?? "");
  const pr = await gh(`/repos/${repo}/pulls/${number}`);
  console.log(
    JSON.stringify({
      number: pr.number,
      state: pr.state,
      merged: pr.merged,
      merged_at: pr.merged_at,
      merge_commit_sha: pr.merge_commit_sha,
      html_url: pr.html_url,
      head: { ref: pr.head?.ref, sha: pr.head?.sha },
      base: { ref: pr.base?.ref },
      mergeable_state: pr.mergeable_state,
    }),
  );
} else if (args[0] === "--merge") {
  const { repo, number } = parsePrRef(args[1] ?? "");
  const methodIdx = args.indexOf("--method");
  const method = methodIdx >= 0 ? args[methodIdx + 1] : "merge";
  if (!["merge", "squash", "rebase"].includes(method)) {
    console.error(`Invalid merge method "${method}"`);
    process.exit(1);
  }
  const pr = await gh(`/repos/${repo}/pulls/${number}`);
  if (pr.merged) {
    console.log(`already-merged ${pr.merge_commit_sha ?? ""} ${pr.html_url}`);
    process.exit(0);
  }
  if (pr.state !== "open") {
    console.error(`PR #${number} is ${pr.state}, not open`);
    process.exit(1);
  }
  const merged = await gh(`/repos/${repo}/pulls/${number}/merge`, {
    method: "PUT",
    body: JSON.stringify({ merge_method: method }),
  });
  console.log(`merged ${merged.sha} ${pr.html_url}`);
} else {
  console.error("Usage: --input <file.json> | --status <owner/repo#n> | --merge <owner/repo#n> [--method merge|squash|rebase]");
  process.exit(1);
}
