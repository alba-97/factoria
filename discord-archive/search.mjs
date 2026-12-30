// search.mjs — busca en el archivo local del server de Discord.
// Uso:
//   node search.mjs "texto" [--channel nombre] [--author nombre] [--from YYYY-MM-DD] [--to YYYY-MM-DD] [--limit N] [--full] [--regex] [--last N]
import { readFileSync, existsSync, readdirSync } from "node:fs";
import path from "node:path";

const ROOT = "C:/Users/Basilio/projects/factoria/discord-archive";
const dir = path.join(ROOT, "channels");
const args = process.argv.slice(2);
const opts = { limit: 50, full: false, regex: false, last: 0 };
const queryParts = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === "--channel") opts.channel = (args[++i] || "").toLowerCase();
  else if (a === "--author") opts.author = (args[++i] || "").toLowerCase();
  else if (a === "--from") opts.from = args[++i];
  else if (a === "--to") opts.to = args[++i];
  else if (a === "--limit") opts.limit = Number(args[++i]) || 50;
  else if (a === "--last") opts.last = Number(args[++i]) || 0;
  else if (a === "--full") opts.full = true;
  else if (a === "--regex") opts.regex = true;
  else if (a === "--links") opts.links = true;
  else if (a === "--files") opts.files = false;
  else queryParts.push(a);
}
const query = queryParts.join(" ").trim();
const re = query ? (opts.regex ? new RegExp(query, "i") : new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i")) : null;

if (!query && !opts.last) {
  const files = readdirSync(dir).filter((f) => f.endsWith(".jsonl"));
  let total = 0;
  for (const f of files.sort()) {
    const n = readFileSync(path.join(dir, f), "utf8").split("\n").filter(Boolean).length;
    total += n;
    console.log(`#${f.replace(/\.jsonl$/, "")}: ${n} mensajes`);
  }
  console.log(`total: ${total}`);
  process.exit(0);
}

let files = readdirSync(dir).filter((f) => f.endsWith(".jsonl"));
if (opts.channel) files = files.filter((f) => f.includes(opts.channel));
const fromMs = opts.from ? new Date(opts.from + "T00:00:00").getTime() : 0;
const toMs = opts.to ? new Date(opts.to + "T23:59:59").getTime() : Infinity;

const hits = [];
for (const f of files) {
  for (const line of readFileSync(path.join(dir, f), "utf8").split("\n")) {
    if (!line.trim()) continue;
    let m;
    try { m = JSON.parse(line); } catch { continue; }
    const ts = new Date(m.ts).getTime();
    if (ts < fromMs || ts > toMs) continue;
    if (opts.author && !m.author.toLowerCase().includes(opts.author)) continue;
    if (re && !re.test(m.content) && !re.test(m.author)) continue;
    hits.push(m);
  }
}
hits.sort((a, b) => new Date(a.ts) - new Date(b.ts));

let out = hits;
if (opts.last) out = hits.slice(-opts.last);
else if (!query) out = hits.slice(-opts.limit);
else out = hits.slice(-opts.limit);

if (!out.length) { console.log("sin resultados"); process.exit(0); }
for (const m of out) {
  const when = new Date(m.ts).toISOString().slice(0, 16).replace("T", " ");
  const text = opts.full ? m.content : m.content.replace(/\n/g, " ").slice(0, 400);
  const att = m.attachments?.length ? ` [+${m.attachments.length} adjunto(s)]` : "";
  const link =
    opts.links && m.channelId && m.id
      ? ` https://discord.com/channels/1579997304683757690/${m.channelId}/${m.id}`
      : "";
  console.log(`[#${m.channel}] ${when} ${m.author}: ${text}${att}${link}`);
}
console.log(`-- ${out.length} de ${hits.length} coincidencias`);
