// sync.mjs — archiva los mensajes de todos los canales de texto del server.
// Backfill completo la primera vez; incremental despues (after=lastId).
// Salida: channels/<nombre>.jsonl + state.json
import { readFileSync, writeFileSync, appendFileSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";

const ROOT = "C:/Users/Basilio/projects/factoria/discord-archive";
const GUILD = "1579997304683757690";
mkdirSync(path.join(ROOT, "channels"), { recursive: true });

const creds = Object.fromEntries(
  readFileSync("C:/Users/Basilio/projects/factoria/credentials.env", "utf8")
    .split(/\r?\n/)
    .filter((l) => /^\s*[^#].*=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]),
);
const token = creds.DISCORD_BOT_TOKEN;
const headers = { Authorization: `Bot ${token}`, "User-Agent": "DiscordBot (https://localhost, 1.0)" };
console.log("token ok:", !!token);

const statePath = path.join(ROOT, "state.json");
const state = existsSync(statePath) ? JSON.parse(readFileSync(statePath, "utf8")) : { channels: {} };

async function api(pathname) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const res = await fetch(`https://discord.com/api/v10${pathname}`, { headers });
    if (res.status === 429) {
      const body = await res.json().catch(() => ({}));
      const wait = (body.retry_after ?? 1) * 1000;
      await new Promise((r) => setTimeout(r, wait));
      continue;
    }
    if (!res.ok) throw new Error(`${pathname} -> ${res.status} ${await res.text()}`);
    return res.json();
  }
  throw new Error(`${pathname} -> too many retries`);
}

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function record(m, channelName) {
  return {
    id: m.id,
    ts: m.timestamp,
    channel: channelName,
    channelId: m.channel_id || "",
    author: m.author?.global_name || m.author?.username || "?",
    authorId: m.author?.id || "",
    bot: !!m.author?.bot,
    webhook: !!m.webhook_id,
    content: m.content || "",
    attachments: (m.attachments || []).map((a) => ({ name: a.filename, url: a.url, size: a.size })),
    replyTo: m.referenced_message?.id || null,
  };
}

const channels = (await api(`/guilds/${GUILD}/channels`)).filter((c) =>
  [0, 5, 10, 11, 12, 15].includes(c.type),
);
channels.sort((a, b) => a.name.localeCompare(b.name));
console.log(`canales de texto: ${channels.length}`);

for (const ch of channels) {
  const file = path.join(ROOT, "channels", `${slug(ch.name)}.jsonl`);
  const prev = state.channels[ch.id] || {};
  let lastId = prev.lastId || null;
  if (existsSync(file)) {
    const lines = readFileSync(file, "utf8").split("\n").filter(Boolean);
    const lastLine = lines.at(-1);
    if (lastLine) {
      try {
        const parsed = JSON.parse(lastLine);
        if (parsed.id && (!lastId || BigInt(parsed.id) > BigInt(lastId))) lastId = parsed.id;
      } catch {}
    }
  }
  let added = 0;
  let newest = null;
  if (!lastId) {
    let before = null;
    const batchAll = [];
    while (true) {
      const q = `/channels/${ch.id}/messages?limit=100${before ? `&before=${before}` : ""}`;
      const batch = await api(q);
      if (!batch.length) break;
      batchAll.push(...batch);
      before = batch[batch.length - 1].id;
      await new Promise((r) => setTimeout(r, 120));
    }
    batchAll.sort((a, b) => (BigInt(a.id) < BigInt(b.id) ? -1 : 1));
    for (const m of batchAll) {
      appendFileSync(file, JSON.stringify(record(m, ch.name)) + "\n");
      added++;
    }
    newest = batchAll.at(-1)?.id || null;
    console.log(`#${ch.name}: backfill ${added}`);
  } else {
    let after = lastId;
    while (true) {
      const batch = await api(`/channels/${ch.id}/messages?limit=100&after=${after}`);
      if (!batch.length) break;
      batch.sort((a, b) => (BigInt(a.id) < BigInt(b.id) ? -1 : 1));
      for (const m of batch) {
        appendFileSync(file, JSON.stringify(record(m, ch.name)) + "\n");
        added++;
      }
      after = batch.at(-1).id;
      if (batch.length < 100) break;
      await new Promise((r) => setTimeout(r, 120));
    }
    newest = after;
    console.log(`#${ch.name}: +${added} nuevos`);
  }
  if (newest && (!lastId || BigInt(newest) > BigInt(lastId))) lastId = newest;
  state.channels[ch.id] = { name: ch.name, file: path.relative(ROOT, file).replace(/\\/g, "/"), lastId };
}
writeFileSync(statePath, JSON.stringify(state, null, 2));
console.log("listo");
