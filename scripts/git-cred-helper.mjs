// Git credential helper for HTTPS pushes using GITHUB_TOKEN from ../credentials.env.
// Usage: git -c credential.helper= -c "credential.helper=!node C:/Users/Basilio/projects/factoria/scripts/git-cred-helper.mjs" push origin <branch>
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const op = process.argv[2] ?? "";
if (op !== "get") process.exit(0);

const here = dirname(fileURLToPath(import.meta.url));
const credentialsPath = resolve(here, "..", "credentials.env");
if (!existsSync(credentialsPath)) {
  process.stderr.write("credentials.env not found\n");
  process.exit(1);
}
const env = {};
for (const line of readFileSync(credentialsPath, "utf8").split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
  if (m && !line.trimStart().startsWith("#")) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}
const token = env.GITHUB_TOKEN;
if (!token) {
  process.stderr.write("GITHUB_TOKEN missing\n");
  process.exit(1);
}
process.stdout.write(`username=x-access-token\npassword=${token}\n`);
