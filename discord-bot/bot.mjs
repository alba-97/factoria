// Factoria Discord bridge — talks to the local OpenCode service.
// One session per Discord channel; plain messages become prompts, `/command`
// (or !command) messages run OpenCode commands in that channel's project.
import {
  ApplicationCommandOptionType,
  ChannelType,
  Client,
  Events,
  GatewayIntentBits,
  PermissionFlagsBits,
  WebhookClient,
} from "discord.js";
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const factoria = resolve(here, "..");
const configPath = join(here, "config.json");
const examplePath = join(here, "config.example.json");
const statePath = join(here, "state.json");

function parseEnv(file) {
  const out = {};
  if (!existsSync(file)) return out;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (m && !line.trimStart().startsWith("#")) out[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return out;
}

const credentials = parseEnv(join(factoria, "credentials.env"));
const token = credentials.DISCORD_BOT_TOKEN || process.env.DISCORD_BOT_TOKEN;
if (!token) {
  console.error("DISCORD_BOT_TOKEN missing in factoria/credentials.env");
  process.exit(1);
}

if (!existsSync(configPath)) {
  if (existsSync(examplePath)) {
    writeFileSync(configPath, readFileSync(examplePath));
    console.error("Created discord-bot/config.json from config.example.json — edit it and run again.");
  } else {
    console.error("Missing discord-bot/config.json");
  }
  process.exit(1);
}
const config = JSON.parse(readFileSync(configPath, "utf8"));

const DEFAULT_PROJECT_HINT =
  "Factoria project. For multi-step work use /factoria; you can spawn the factoria agents.";

const servicePath = join(homedir(), ".local", "state", "opencode", "service.json");
if (!existsSync(servicePath)) {
  console.error(`OpenCode service not found at ${servicePath}; start OpenCode first.`);
  process.exit(1);
}

let apiBase = "";
let apiAuth = "";
function loadService() {
  const service = JSON.parse(readFileSync(servicePath, "utf8"));
  apiBase = service.url;
  apiAuth = "Basic " + Buffer.from(`opencode:${service.password}`).toString("base64");
}
loadService();

async function requestApi(path, { method = "GET", body, timeout = 30000 } = {}) {
  const response = await fetch(`${apiBase}${path}`, {
    method,
    headers: {
      Authorization: apiAuth,
      Accept: "application/json",
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(timeout),
  });
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(`${method} ${path} -> ${response.status}: ${text.slice(0, 300)}`);
  }
  if (response.status === 204) return null;
  const type = response.headers.get("content-type") ?? "";
  return type.includes("application/json") ? response.json() : response.text();
}

async function api(path, options = {}) {
  try {
    return await requestApi(path, options);
  } catch (error) {
    const message = String(error?.message ?? error);
    if (/ECONNREFUSED|fetch failed|socket|401/i.test(message)) {
      loadService();
      return requestApi(path, options);
    }
    throw error;
  }
}

let state = existsSync(statePath) ? JSON.parse(readFileSync(statePath, "utf8")) : {};
function saveState() {
  writeFileSync(statePath, JSON.stringify(state, null, 2));
}

const queues = new Map();
function enqueue(key, fn) {
  const previous = queues.get(key) ?? Promise.resolve();
  const next = previous.then(fn, fn);
  queues.set(key, next.catch(() => {}));
  return next;
}

const profiles = new Map();
let guild = null;
let ownerIds = new Set();
let channelForHelp = null;

const SLASH_COMMANDS = ["factoria"];

async function saveAttachments(message, profile) {
  const dir = join(profile.directory, "inbox", "discord");
  mkdirSync(dir, { recursive: true });
  const results = [];
  for (const attachment of message.attachments.values()) {
    const safeName = (attachment.name || "attachment").replace(/[^A-Za-z0-9._-]/g, "_");
    const target = join(dir, `${message.id}-${safeName}`);
    try {
      const response = await fetch(attachment.url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const buffer = Buffer.from(await response.arrayBuffer());
      writeFileSync(target, buffer);
      results.push({ path: target, name: attachment.name, contentType: attachment.contentType, error: null });
    } catch (error) {
      console.error(`attachment download failed (${attachment.name}):`, error.message);
      results.push({ path: null, name: attachment.name, contentType: attachment.contentType, error: error.message });
    }
  }
  return results;
}

function attachmentBlock(results) {
  const saved = results.filter((item) => item.path);
  const failed = results.filter((item) => !item.path);
  const lines = [];
  if (saved.length) {
    lines.push("Attached files (saved locally):");
    for (const item of saved) {
      const meta = [item.name, item.contentType].filter(Boolean).join(", ");
      lines.push(`- ${item.path}${meta ? ` (${meta})` : ""}`);
    }
  }
  if (failed.length) {
    lines.push("Attachments that failed to download:");
    for (const item of failed) lines.push(`- ${item.name}: ${item.error}`);
  }
  return lines.join("\n");
}

function parseCommand(text) {
  const match = text.match(/^[/!]([a-zA-Z0-9_-]+)(?:\s+([\s\S]*))?$/);
  return match ? { name: match[1], args: (match[2] ?? "").trim() } : null;
}

function commandAllowed(profile, name) {
  if (!profile.allowedCommandPrefixes?.length) return true;
  return profile.allowedCommandPrefixes.some(
    (prefix) => name === prefix || name.startsWith(prefix),
  );
}

async function ensureCategory(name) {
  const existing = guild.channels.cache.find(
    (c) => c.type === ChannelType.GuildCategory && c.name === name,
  );
  if (existing) return existing;
  if (!config.autoCreate) return null;
  try {
    return await guild.channels.create({ name, type: ChannelType.GuildCategory });
  } catch (error) {
    console.error(`cannot create category "${name}": ${error.message}`);
    return null;
  }
}

async function ensureTextChannel(category, name, topic) {
  const inCategory = guild.channels.cache.find(
    (c) =>
      c.type === ChannelType.GuildText &&
      c.name === name &&
      (!category || c.parentId === category.id),
  );
  if (inCategory) return inCategory;
  const anywhere = guild.channels.cache.find(
    (c) => c.type === ChannelType.GuildText && c.name === name,
  );
  if (anywhere) return anywhere;
  if (!config.autoCreate || !category) return null;
  try {
    return await guild.channels.create({
      name,
      type: ChannelType.GuildText,
      parent: category.id,
      topic,
    });
  } catch (error) {
    console.error(`cannot create channel "#${name}": ${error.message}`);
    return null;
  }
}

function registerProfile(channel, profile) {
  profiles.set(channel.id, { ...profile, channelId: channel.id, channel: channel.name });
}

function isProjectChannel(channel) {
  return (
    !!channel &&
    (channel.type === ChannelType.GuildText || channel.type === ChannelType.GuildAnnouncement)
  );
}

function slugifyChannel(name) {
  return (
    String(name ?? "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 64) || "project"
  );
}

// Minimal factory workspace so Clara can run /factoria in a brand-new channel.
// Only called when the project folder does not exist yet: never writes into an
// existing repo.
function scaffoldProject(dir) {
  mkdirSync(join(dir, "factory"), { recursive: true });
  mkdirSync(join(dir, "apps"), { recursive: true });
  const writeIfMissing = (rel, content) => {
    const file = join(dir, rel);
    if (!existsSync(file)) writeFileSync(file, content);
  };
  writeIfMissing("factory/apps.json", JSON.stringify({ version: 1, apps: [] }, null, 2) + "\n");
  writeIfMissing(
    "factory/board.json",
    JSON.stringify({ version: 2, updated: new Date().toISOString(), jobs: [] }, null, 2) + "\n",
  );
  writeIfMissing("factory/backlog.md", "# Backlog\n\n");
  const template = join(here, "project-template");
  if (existsSync(template)) {
    for (const entry of readdirSync(template, { withFileTypes: true })) {
      if (!entry.isFile()) continue;
      const dest = join(dir, "factory", entry.name);
      if (!existsSync(dest)) copyFileSync(join(template, entry.name), dest);
    }
  }
}

// Maps one Projects-category channel to <projectsRoot>/<slug>, creating the
// workspace on first sight unless autoInitProjects is false.
function registerProjectChannel(channel) {
  if (!isProjectChannel(channel)) return false;
  const slug = slugifyChannel(channel.name);
  const root = config.projectsRoot ?? join(homedir(), "projects");
  const dir = join(root, slug);
  const existed = existsSync(dir);
  if (!existed) {
    if (config.autoInitProjects === false) {
      console.error(`no project folder for #${channel.name} (${dir}); autoInitProjects is off`);
      return false;
    }
    try {
      scaffoldProject(dir);
    } catch (error) {
      console.error(`cannot initialize project for #${channel.name}: ${error.message}`);
      return false;
    }
  }
  registerProfile(channel, {
    kind: "project",
    directory: dir,
    hint: config.projectsHint ?? DEFAULT_PROJECT_HINT,
    agent: "clara",
  });
  console.log(`${existed ? "mapped" : "initialized"} #${channel.name} -> ${dir}`);
  return true;
}

function restoreStateChannels() {
  if (!guild) return;
  for (const [channelId, record] of Object.entries(state)) {
    if (profiles.has(channelId)) continue;
    if (!record?.directory || !record?.agent) continue;
    if (!existsSync(record.directory)) continue;
    const channel = guild.channels.cache.get(channelId);
    if (!isProjectChannel(channel)) continue;
    const isClara = record.agent === "clara";
    registerProfile(channel, {
      kind: isClara ? "project" : "extra",
      directory: record.directory,
      hint: isClara ? (config.projectsHint ?? DEFAULT_PROJECT_HINT) : undefined,
      agent: record.agent,
    });
    console.log(`restored #${channel.name} -> ${record.directory} from state`);
  }
}

async function discoverProjectChannels(projectsCategory) {
  if (!projectsCategory || !guild) return;
  for (const channel of guild.channels.cache.values()) {
    if (channel.parentId !== projectsCategory.id) continue;
    if (profiles.has(channel.id)) continue;
    registerProjectChannel(channel);
  }
}

async function mapEntry(entry, category, kind) {
  let channel = null;
  if (entry.channelId) {
    channel = await guild.channels.fetch(entry.channelId).catch(() => null);
  } else {
    channel = await ensureTextChannel(category, entry.channel, `OpenCode · ${entry.directory}`);
  }
  if (!channel) {
    console.error(`channel for ${kind} "${entry.channel}" not found; skipping`);
    return;
  }
  registerProfile(channel, {
    kind,
    directory: entry.directory,
    hint: entry.hint,
    agent: entry.agent ?? "clara",
    allowedCommandPrefixes: entry.allowedCommandPrefixes,
  });
}

async function setupLayout() {
  await guild.channels.fetch();
  const projectsCategory = await ensureCategory(config.projectsCategory ?? "Projects");

  for (const entry of config.projects ?? []) {
    await mapEntry(entry, projectsCategory, "project");
  }
  if (config.extra?.length) {
    const extraCategory = await ensureCategory(config.extraCategory ?? "Text Channels");
    for (const entry of config.extra) {
      await mapEntry(entry, extraCategory, "extra");
    }
  }

  // General-purpose channels handled by Dan (e.g. #general).
  if (config.general?.length) {
    const generalCategory = await ensureCategory(config.generalCategory ?? "Text Channels");
    for (const entry of config.general) {
      await mapEntry(entry, generalCategory, "general");
    }
  }

  // Recover channels that already have a session in state.json so a partial
  // config.json cannot silently drop them again.
  restoreStateChannels();

  // Every channel in the Projects category, including ones not listed in
  // config.projects, becomes a factory workspace.
  await discoverProjectChannels(projectsCategory);

  channelForHelp = [...profiles.values()][0]?.channelId;
  console.log(
    `mapped ${profiles.size} channel(s): ${[...profiles.values()]
      .map((p) => `#${p.channel} -> ${p.directory}`)
      .join(", ")}`,
  );
  if (profiles.size === 0) {
    console.error(
      "No channels mapped. Give the bot Manage Channels or configure channelId in config.json.",
    );
  }
}

async function registerSlashCommands() {
  if (config.registerSlashCommands === false) return;
  const commands = [
    {
      name: "debug",
      description: "Show the last N lines of the agent session (thinking, tools, subagents)",
      options: [
        {
          name: "lines",
          description: "How many lines (default 50)",
          type: ApplicationCommandOptionType.Integer,
          required: false,
          min_value: 1,
          max_value: 300,
        },
        {
          name: "session",
          description: "Session ID (default: this channel)",
          type: ApplicationCommandOptionType.String,
          required: false,
        },
        {
          name: "children",
          description: "Include subagent sessions (default true)",
          type: ApplicationCommandOptionType.Boolean,
          required: false,
        },
      ],
    },
    {
      name: "oc",
      description: "Send a prompt or an OpenCode /command",
      options: [
        {
          name: "text",
          description: "Prompt, or /command args",
          type: ApplicationCommandOptionType.String,
          required: true,
        },
      ],
    },
    ...SLASH_COMMANDS.map((name) => ({
      name,
      description: `Run /${name} in OpenCode`,
      options: [
        {
          name: "args",
          description: "Command arguments",
          type: ApplicationCommandOptionType.String,
          required: false,
        },
      ],
    })),
  ];
  try {
    await guild.commands.set(commands);
    console.log(`registered ${commands.length} slash command(s)`);
  } catch (error) {
    console.error("Could not register slash commands (retrying):", error.message);
    await sleep(5000);
    try {
      await guild.commands.set(commands);
      console.log(`registered ${commands.length} slash command(s) on retry`);
    } catch (retryError) {
      console.error("Slash command registration failed:", retryError.message);
    }
  }
}

async function ensureSession(profile, label) {
  const record = state[profile.channelId];
  if (
    record?.sessionId &&
    record.directory === profile.directory &&
    record.agent === profile.agent
  ) {
    try {
      await api(`/api/session/${record.sessionId}`);
      return record.sessionId;
    } catch {
      // recreate below
    }
  }
  const created = await api("/api/session", {
    method: "POST",
    body: {
      title: `discord:${label}`,
      location: { directory: profile.directory },
      agent: profile.agent,
    },
  });
  const sessionId = created.data.id;
  state[profile.channelId] = {
    sessionId,
    directory: profile.directory,
    agent: profile.agent,
    createdAt: new Date().toISOString(),
  };
  saveState();
  console.log(`new session ${sessionId} (agent=${profile.agent}) for #${label}`);
  return sessionId;
}

function splitMessage(text, size = 1900) {
  const chunks = [];
  let rest = text;
  while (rest.length > size) {
    let cut = rest.lastIndexOf("\n", size);
    if (cut < size * 0.5) cut = size;
    chunks.push(rest.slice(0, cut));
    rest = rest.slice(cut).trimStart();
  }
  if (rest) chunks.push(rest);
  return chunks;
}

const META_MESSAGE_TYPES = new Set(["model-switched"]);

function lastRealMessage(messages) {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    if (!META_MESSAGE_TYPES.has(messages[i].type)) return messages[i];
  }
  return null;
}

function extractReply(messages, since) {
  const items = Array.isArray(messages) ? messages : [];
  const recent = items.filter((m) => (m.time?.created ?? 0) >= since);
  const assistants = recent
    .filter((m) => m.type === "assistant")
    .sort((a, b) => (a.time?.created ?? 0) - (b.time?.created ?? 0));
  const stopped = assistants.filter((m) => m.finish === "stop");
  const pick = stopped.at(-1) ?? assistants.at(-1);
  const text = (pick?.content ?? [])
    .filter((part) => part.type === "text")
    .map((part) => part.text)
    .join("\n")
    .trim();
  const idle = recent.find((m) => m.type === "idle");
  return { text, idle, pick };
}

// Visible identities per agent: the bot listens as Factoria, but replies
// through a channel webhook with the agent's name and avatar.
const agentIdentities = {
  dan: { name: "Dan", avatar: "https://api.dicebear.com/9.x/bottts/png?seed=Dan&size=128" },
  clara: { name: "Clara", avatar: "https://api.dicebear.com/9.x/bottts/png?seed=Clara&size=128" },
  rengoku: { name: "Rengoku", avatar: "https://api.dicebear.com/9.x/bottts/png?seed=Rengoku&size=128" },
  namecheap: { name: "Nico", avatar: "https://api.dicebear.com/9.x/bottts/png?seed=Nico&size=128" },
  supervisor: { name: "Sofia", avatar: "https://api.dicebear.com/9.x/bottts/png?seed=Sofia&size=128" },
  auditor: { name: "Alex", avatar: "https://api.dicebear.com/9.x/bottts/png?seed=Alex&size=128" },
  "spec-writer": { name: "Lucas", avatar: "https://api.dicebear.com/9.x/bottts/png?seed=Lucas&size=128" },
  builder: { name: "Mateo", avatar: "https://api.dicebear.com/9.x/bottts/png?seed=Mateo&size=128" },
  "security-reviewer": { name: "Bruno", avatar: "https://api.dicebear.com/9.x/bottts/png?seed=Bruno&size=128" },
  "ux-reviewer": { name: "Valentina", avatar: "https://api.dicebear.com/9.x/bottts/png?seed=Valentina&size=128" },
  "ui-reviewer": { name: "Camila", avatar: "https://api.dicebear.com/9.x/bottts/png?seed=Camila&size=128" },
  "code-reviewer": { name: "Tomas", avatar: "https://api.dicebear.com/9.x/bottts/png?seed=Tomas&size=128" },
  approver: { name: "Martin", avatar: "https://api.dicebear.com/9.x/bottts/png?seed=Martin&size=128" },
  librarian: { name: "Lia", avatar: "https://api.dicebear.com/9.x/bottts/png?seed=Lia&size=128" },
  "netlify-dns": { name: "Dante", avatar: "https://api.dicebear.com/9.x/bottts/png?seed=Dante&size=128" },
  autopilot: { name: "Rex", avatar: "https://api.dicebear.com/9.x/bottts/png?seed=Rex&size=128" },
  "chain-builder": { name: "Ivo", avatar: "https://api.dicebear.com/9.x/bottts/png?seed=Ivo&size=128" },
  "recon-agent": { name: "Rafa", avatar: "https://api.dicebear.com/9.x/bottts/png?seed=Rafa&size=128" },
  "recon-ranker": { name: "Lola", avatar: "https://api.dicebear.com/9.x/bottts/png?seed=Lola&size=128" },
  "report-writer": { name: "Emma", avatar: "https://api.dicebear.com/9.x/bottts/png?seed=Emma&size=128" },
  validator: { name: "Vera", avatar: "https://api.dicebear.com/9.x/bottts/png?seed=Vera&size=128" },
  "web3-auditor": { name: "Ciro", avatar: "https://api.dicebear.com/9.x/bottts/png?seed=Ciro&size=128" },
};
const WEBHOOK_NAME = "Factoria Bridge";
const agentWebhooks = new Map();

async function webhookFor(channel) {
  if (agentWebhooks.has(channel.id)) return agentWebhooks.get(channel.id);
  if (!guild) return null;
  let hooks;
  try {
    hooks = await channel.fetchWebhooks();
  } catch (error) {
    console.error(`fetchWebhooks #${channel.name}:`, error?.message ?? error);
    return null;
  }
  let hook = hooks.find((h) => h.name === WEBHOOK_NAME && h.owner?.id === client.user?.id);
  if (!hook) {
    try {
      hook = await channel.createWebhook({
        name: WEBHOOK_NAME,
        reason: "Agent identities (Dan/Clara/Rengoku)",
      });
    } catch (error) {
      console.error(
        `webhook create #${channel.name} (missing Manage Webhooks?):`,
        error?.message ?? error,
      );
      return null;
    }
  }
  if (!hook?.token) return null;
  const clientHook = new WebhookClient({ id: hook.id, token: hook.token });
  agentWebhooks.set(channel.id, clientHook);
  return clientHook;
}

async function sendChunk(channel, content, { mention = false } = {}) {
  const users = mention ? [...ownerIds] : [];
  const prefix = users.length ? `<@${users[0]}> ` : "";
  const profile = profiles.get(channel.id);
  const identity = profile ? agentIdentities[profile.agent] : null;
  let hook = identity ? await webhookFor(channel) : null;
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      if (hook) {
        return await hook.send({
          content: `${prefix}${content}`,
          username: identity.name,
          avatarURL: identity.avatar,
          allowedMentions: { users },
        });
      }
      return await channel.send({
        content: `${prefix}${content}`,
        allowedMentions: { users },
      });
    } catch (error) {
      lastError = error;
      console.error(`send attempt ${attempt} failed:`, error?.message ?? error);
      if (hook) hook = null; // if the webhook failed, fall back to channel.send
      await sleep(1200 * attempt);
    }
  }
  throw lastError;
}

async function sendLong(channel, text, options = {}) {
  let first = true;
  for (const chunk of splitMessage(text)) {
    // Mention once per message batch, not on every chunk.
    await sendChunk(channel, chunk, first ? options : { ...options, mention: false });
    first = false;
  }
}

// Agent replies mention the owner unless config.mentionReplies is explicitly false.
function replyOptions() {
  return config.mentionReplies === false ? {} : { mention: true };
}

// The "typing…" indicator is always shown by the bot account (Factoria):
// webhooks cannot emit typing. It is disabled by default to keep the
// illusion; enable it with config.typingIndicator = true.
function startTyping(channel) {
  if (config.typingIndicator !== true) return { stop() {} };
  channel.sendTyping().catch(() => {});
  const timer = setInterval(() => channel.sendTyping().catch(() => {}), 8000);
  return { stop: () => clearInterval(timer) };
}

async function notifyOwner(channel, text) {
  await sendLong(channel, text, { mention: true });
}

async function inspectTurn(sessionId, since) {
  const snapshot = await api(`/api/session/${sessionId}/message`).catch(() => null);
  if (!snapshot) return { hasContent: false, error: null, idle: null };
  const messages = (snapshot.data ?? [])
    .filter((m) => (m.time?.created ?? 0) >= since)
    .sort((a, b) => (a.time?.created ?? 0) - (b.time?.created ?? 0));
  const assistants = messages.filter((m) => m.type === "assistant");
  return {
    hasContent: assistants.some((m) => (m.content ?? []).length > 0),
    error: assistants.find((m) => m.finish === "error") ?? null,
    idle: messages.find((m) => m.type === "idle") ?? null,
  };
}

function redact(value) {
  return String(value ?? "")
    .replace(/(password|token|secret|api[_-]?key|authorization)(\s*[:=]\s*)\S+/gi, "$1$2***")
    .replace(/(mongodb(?:\+srv)?:\/\/)[^\s"']+/gi, "$1***")
    .replace(/\bghp_[A-Za-z0-9]+/g, "ghp_***");
}

function toolInputSummary(part) {
  const input = part.state?.input ?? {};
  const value =
    input.command ??
    input.path ??
    input.filePath ??
    input.pattern ??
    input.url ??
    input.id ??
    input.agent ??
    "";
  const extra = input.description ? ` — ${input.description}` : "";
  return redact(`${value}${extra}`).slice(0, 300) || "(no input)";
}

async function collectChildSessions(parentId) {
  const list = await api("/api/session");
  const byParent = new Map();
  for (const session of list.data ?? []) {
    if (!session.parentID) continue;
    if (!byParent.has(session.parentID)) byParent.set(session.parentID, []);
    byParent.get(session.parentID).push(session);
  }
  const out = [];
  const queue = [{ id: parentId, depth: 0 }];
  while (queue.length) {
    const { id, depth } = queue.shift();
    if (depth >= 2) continue;
    for (const child of byParent.get(id) ?? []) {
      out.push(child);
      queue.push({ id: child.id, depth: depth + 1 });
    }
  }
  return out;
}

async function debugText(sessionId, lines, includeChildren) {
  const entries = [];
  const addMessage = (msg, prefix) => {
    const time = msg.time?.created ?? 0;
    if (msg.type === "user") {
      const text = String(msg.text ?? "");
      const tag = text.startsWith("<background-result") ? "SUBAGENT" : "USER";
      for (const line of text.split("\n")) {
        entries.push({ t: time, line: `${prefix}${tag}: ${redact(line).slice(0, 500)}` });
      }
    } else if (msg.type === "assistant") {
      for (const part of msg.content ?? []) {
        if (part.type === "text") {
          for (const line of String(part.text ?? "").split("\n")) {
            entries.push({
              t: time,
              line: `${prefix}ASSISTANT${msg.finish ? ` (${msg.finish})` : ""}: ${line.slice(0, 500)}`,
            });
          }
        } else if (part.type === "reasoning") {
          for (const line of String(part.text ?? "").split("\n")) {
            entries.push({ t: time, line: `${prefix}THINKING: ${line.slice(0, 500)}` });
          }
        } else if (part.type === "tool") {
          const name = part.name ?? part.tool ?? "tool";
          entries.push({ t: time, line: `${prefix}TOOL ${name}: ${toolInputSummary(part)}` });
          const result = (part.state?.content ?? [])
            .filter((c) => c.type === "text")
            .map((c) => c.text)
            .join(" ")
            .trim();
          if (result) {
            for (const line of result.split("\n").slice(0, 3)) {
              entries.push({
                t: part.time?.completed ?? time,
                line: `${prefix}RESULT ${name}: ${redact(line).slice(0, 500)}`,
              });
            }
          }
        }
      }
    } else if (msg.type === "idle") {
      entries.push({ t: time, line: `${prefix}IDLE: ${msg.outcome ?? ""}` });
    } else if (msg.type !== "model-switched") {
      entries.push({ t: time, line: `${prefix}${String(msg.type).toUpperCase()}` });
    }
  };

  const main = await api(`/api/session/${sessionId}/message`);
  for (const message of main.data ?? []) addMessage(message, "");

  if (includeChildren) {
    const children = await collectChildSessions(sessionId);
    for (const child of children) {
      const prefix = `[${child.title ?? child.id}] `;
      entries.push({
        t: child.time?.created ?? 0,
        line: `=== ${prefix}agent=${child.agent ?? "?"} ===`,
      });
      const childMessages = await api(`/api/session/${child.id}/message`).catch(() => null);
      for (const message of childMessages?.data ?? []) addMessage(message, prefix);
    }
  }

  entries.sort((a, b) => a.t - b.t);
  const limit = Math.max(1, Math.min(300, lines));
  return entries
    .slice(-limit)
    .map((entry) => entry.line)
    .join("\n");
}

async function debugChannel(channel, profile, lines) {
  const record = state[channel.id];
  if (!record) {
    await channel.send("No session yet for this channel.");
    return;
  }
  const body = await debugText(record.sessionId, lines, true);
  const header = `🔍 Debug \`${record.sessionId}\` — last ${lines} lines + subagents`;
  for (const chunk of splitMessage(`${header}\n${body || "(no lines)"}`)) {
    await channel.send({ content: chunk, allowedMentions: { parse: [] } });
  }
}

const MAX_QUEUE = 5;
const activeChannels = new Set();
const queuedAcks = new Map();

function sleep(ms) {
  return new Promise((resolveSleep) => setTimeout(resolveSleep, ms));
}

const postedByChannel = new Map();

function postedSet(channelId) {
  let set = postedByChannel.get(channelId);
  if (!set) {
    set = new Set();
    postedByChannel.set(channelId, set);
  }
  return set;
}

async function postCompletedText(channel, record, sessionId, since) {
  const snapshot = await api(`/api/session/${sessionId}/message`).catch(() => null);
  if (!snapshot) return 0;
  const posted = postedSet(channel.id);
  const assistants = (snapshot.data ?? [])
    .filter((m) => m.type === "assistant" && (m.time?.created ?? 0) >= since)
    .sort((a, b) => (a.time?.created ?? 0) - (b.time?.created ?? 0));
  let count = 0;
  for (const message of assistants) {
    if (posted.has(message.id)) continue;
    if (message.finish !== "stop" && message.finish !== "tool-calls") continue;
    const text = (message.content ?? [])
      .filter((part) => part.type === "text")
      .map((part) => part.text)
      .join("\n")
      .trim();
    if (!text) {
      posted.add(message.id);
      continue;
    }
    try {
      await sendLong(channel, text, replyOptions());
    } catch (error) {
      console.error(`send failed for ${message.id}:`, error?.message ?? error);
      return count;
    }
    posted.add(message.id);
    record.lastPostedAt = message.time?.created ?? Date.now();
    saveState();
    count += 1;
  }
  return count;
}

async function listForms(sessionId) {
  const response = await api(`/api/session/${sessionId}/form`).catch(() => null);
  return Array.isArray(response?.data) ? response.data : [];
}

function visibleFields(form) {
  return (form.fields ?? []).filter((field) => !field.hidden);
}

function formPrompt(form, field, index, total) {
  const lines = [`❓ **${form.title ?? "Question"}**${total > 1 ? ` (field ${index + 1}/${total})` : ""}`];
  if (field.title) lines.push(`**${field.title}**`);
  if (field.description) lines.push(field.description);
  const options = field.options ?? [];
  if (options.length) {
    options.forEach((option, i) => {
      const description = option.description ? ` — ${String(option.description).slice(0, 200)}` : "";
      lines.push(`${i + 1}. ${option.label}${description}`);
    });
    if (field.type === "multiselect") {
      lines.push("Choose one or more numbers, separated by commas.");
    } else if (field.custom) {
      lines.push("Reply with the number or type your answer.");
    } else {
      lines.push(`Reply with the number (1-${options.length}).`);
    }
  } else if (field.type === "boolean") {
    lines.push("Reply yes or no.");
  } else if (field.type === "number" || field.type === "integer") {
    lines.push("Reply with a number.");
  } else {
    lines.push("Reply with the text.");
  }
  return lines.join("\n");
}

function parseFieldAnswer(field, text) {
  const raw = text.trim();
  if (!raw) {
    if (field.required === false) return { value: field.type === "multiselect" ? [] : "" };
    return { error: "The answer cannot be empty." };
  }
  if (field.type === "boolean") {
    if (/^(yes|true|1)$/i.test(raw)) return { value: true };
    if (/^(no|false|0)$/i.test(raw)) return { value: false };
    return { error: "Reply yes or no." };
  }
  if (field.type === "number" || field.type === "integer") {
    const value = Number(raw);
    if (!Number.isFinite(value)) return { error: "Reply with a number." };
    return { value: field.type === "integer" ? Math.trunc(value) : value };
  }
  const options = field.options ?? [];
  const matchOption = (part) => {
    const index = Number(part);
    if (Number.isInteger(index) && index >= 1 && index <= options.length) {
      return options[index - 1].value;
    }
    const match = options.find(
      (option) =>
        option.label.toLowerCase() === part.toLowerCase() ||
        option.value.toLowerCase() === part.toLowerCase(),
    );
    return match?.value;
  };
  if (field.type === "multiselect") {
    const parts = raw.split(/[,;]+|\s+/).filter(Boolean);
    const values = [];
    for (const part of parts) {
      const value = matchOption(part);
      if (value !== undefined) values.push(value);
      else if (field.custom) values.push(part);
      else return { error: `Invalid option: ${part}` };
    }
    if (!values.length) return { error: "Choose at least one option." };
    return { value: values };
  }
  if (options.length) {
    const value = matchOption(raw);
    if (value !== undefined) return { value };
    if (!field.custom) return { error: `Invalid option. Choose 1-${options.length}.` };
  }
  return { value: raw };
}

async function postForm(channel, record, form) {
  const fields = visibleFields(form);
  if (!fields.length) return false;
  record.pendingForm = {
    sessionId: record.sessionId,
    formId: form.id,
    form,
    index: 0,
    answers: {},
  };
  saveState();
  await sendLong(channel, formPrompt(form, fields[0], 0, fields.length), { mention: true });
  return true;
}

async function handleFormAnswer(channel, profile, record, text) {
  const pending = record.pendingForm;
  if (!pending) return;
  const fields = visibleFields(pending.form);
  const field = fields[pending.index];
  if (!field) {
    delete record.pendingForm;
    saveState();
    return;
  }
  const parsed = parseFieldAnswer(field, text);
  if (parsed.error) {
    await channel.send(parsed.error);
    await sendLong(channel, formPrompt(pending.form, field, pending.index, fields.length));
    return;
  }
  pending.answers[field.key] = parsed.value;
  pending.index += 1;
  saveState();
  if (pending.index < fields.length) {
    await sendLong(
      channel,
      formPrompt(pending.form, fields[pending.index], pending.index, fields.length),
    );
    return;
  }
  const { sessionId, formId, answers } = pending;
  delete record.pendingForm;
  saveState();
  await runTurn(channel, profile, { formReply: { sessionId, formId, answers } });
}

async function cancelPendingForm(record, reason) {
  if (!record?.pendingForm) return false;
  const { sessionId, formId } = record.pendingForm;
  await api(
    `/api/session/${sessionId}/form/${formId}?message=${encodeURIComponent(reason)}`,
    { method: "DELETE" },
  ).catch(() => {});
  delete record.pendingForm;
  saveState();
  return true;
}

// Follows a session after the turn went idle, to capture background subagent
// results. If the parent went idle with an unanswered <background-result>,
// it nudges it once to continue.
const followers = new Set();

async function sessionMessages(sessionId) {
  const snapshot = await api(`/api/session/${sessionId}/message`).catch(() => null);
  return (snapshot?.data ?? [])
    .slice()
    .sort((a, b) => (a.time?.created ?? 0) - (b.time?.created ?? 0));
}

async function followBackground(channel, record, sessionId, since) {
  if (followers.has(sessionId)) return;
  followers.add(sessionId);
  const epoch = record.followEpoch ?? 0;
  const started = Date.now();
  const maxMs = 30 * 60 * 1000;
  const quietChildrenMs = 3 * 60 * 1000;
  const quietNoChildrenMs = 20 * 1000;
  let lastActivity = Date.now();
  let nudgedFor = null;
  try {
    while (Date.now() - started < maxMs) {
      await sleep(5000);
      if ((record.followEpoch ?? 0) !== epoch) return; // another turn started
      if (record.sessionId !== sessionId) return;

      const from =
        record.lastPostedAt != null ? Math.max(since, record.lastPostedAt + 1) : since;
      await postCompletedText(channel, record, sessionId, from);

      const messages = await sessionMessages(sessionId);
      if (!messages.length) continue;
      const last = lastRealMessage(messages);

      const children = await collectChildSessions(sessionId);
      let running = 0;
      for (const child of children) {
        const childMessages = await sessionMessages(child.id);
        const childLast = childMessages[childMessages.length - 1];
        if (childLast && childLast.type !== "idle") running += 1;
      }

      const lastAssistant = [...messages].reverse().find((m) => m.type === "assistant");
      const lastBg = [...messages]
        .reverse()
        .find((m) => m.type === "user" && String(m.text ?? "").startsWith("<background-result"));
      const bgPending =
        lastBg &&
        (!lastAssistant || (lastBg.time?.created ?? 0) > (lastAssistant.time?.created ?? 0));

      if (bgPending && (!last || last.type === "idle") && nudgedFor !== lastBg.id) {
        nudgedFor = lastBg.id;
        await api(`/api/session/${sessionId}/prompt`, {
          method: "POST",
          body: {
            text: "Subagent result received. Continue with the task and reply with the final result.",
          },
        }).catch((error) => console.error("follow nudge failed:", error?.message ?? error));
        lastActivity = Date.now();
        continue;
      }

      if (last && last.type !== "idle") {
        lastActivity = Date.now();
        continue;
      }
      if (running > 0) {
        lastActivity = Date.now();
        continue;
      }
      const quiet = children.length > 0 ? quietChildrenMs : quietNoChildrenMs;
      if (Date.now() - lastActivity > quiet) return;
    }
  } catch (error) {
    console.error(`follow ${sessionId} failed:`, error?.message ?? error);
  } finally {
    followers.delete(sessionId);
  }
}

async function runTurn(channel, profile, { commandName, prompt, formReply }) {
  const label = `${guild.name}/${profile.channel}`;
  const sessionId = formReply?.sessionId ?? (await ensureSession(profile, label));
  const since = Date.now() - 2000;
  const record =
    state[profile.channelId] ??
    (state[profile.channelId] = {
      sessionId,
      directory: profile.directory,
      agent: profile.agent,
    });
  record.followEpoch = (record.followEpoch ?? 0) + 1;
  activeChannels.add(channel.id);
  queuedAcks.delete(channel.id);
  const typing = startTyping(channel);
  try {
    if (!formReply) {
      const pendingForms = await listForms(sessionId);
      if (pendingForms.length) {
        await postForm(channel, record, pendingForms[0]);
        return;
      }
    }
    if (formReply) {
      await api(`/api/session/${formReply.sessionId}/form/${formReply.formId}/reply`, {
        method: "POST",
        body: { answer: formReply.answers },
      });
    } else if (commandName) {
      if (!commandAllowed(profile, commandName)) {
        const allowed = profile.allowedCommandPrefixes?.join(", ") ?? "all";
        await channel.send(
          `The command \`/${commandName}\` is not allowed in this channel. Allowed: ${allowed}.`,
        );
        return;
      }
      await api(`/api/session/${sessionId}/command`, {
        method: "POST",
        body: { name: commandName, text: prompt ?? "" },
      });
    } else {
      const text = profile.hint ? `${profile.hint}\n\n${prompt}` : prompt;
      await api(`/api/session/${sessionId}/prompt`, {
        method: "POST",
        body: { text },
      });
    }

    let done = false;
    const waitPromise = api(`/api/experimental/session/${sessionId}/wait`, {
      method: "POST",
      timeout: 45 * 60 * 1000,
    })
      .then(() => null)
      .catch((error) => error)
      .finally(() => {
        done = true;
      });

    const posted = postedSet(channel.id);
    let postedCount = 0;
    const postNewText = () => postCompletedText(channel, record, sessionId, since);
    const turnStarted = Date.now();
    let warned = false;

    while (!done) {
      await sleep(2500);
      if (done) break;
      postedCount += await postNewText();
      const forms = await listForms(sessionId);
      if (forms.length) {
        await postForm(channel, record, forms[0]);
        return;
      }
      const health = await inspectTurn(sessionId, since);
      if (health.error) {
        const detail = health.error.error?.message ?? health.error.error?.type ?? "model error";
        await notifyOwner(channel, `⚠️ The model failed: ${detail}. Retry the message.`);
        await api(`/api/session/${sessionId}/interrupt`, { method: "POST" }).catch(() => {});
        return;
      }
      if (!health.hasContent) {
        const silence = Date.now() - turnStarted;
        if (!warned && silence > 90000) {
          warned = true;
          await notifyOwner(
            channel,
            "⚠️ The model has not emitted anything yet. If this continues, send `!stop` and try again.",
          );
        }
        if (silence > 300000) {
          await notifyOwner(
            channel,
            "⏱️ 5 minutes without a model response; interrupting the session to release it. Try again.",
          );
          await api(`/api/session/${sessionId}/interrupt`, { method: "POST" }).catch(() => {});
          return;
        }
      }
    }

    const waitError = await waitPromise;
    if (waitError) {
      console.error(`wait failed for ${sessionId}:`, waitError?.message ?? waitError);
      await watchSession(channel, record, since).catch((error) =>
        console.error(`watcher ${sessionId} failed:`, error?.message ?? error),
      );
      return;
    }
    postedCount += await postNewText();

    const pendingForms = await listForms(sessionId);
    if (pendingForms.length) {
      await postForm(channel, record, pendingForms[0]);
      return;
    }

    const messages = await api(`/api/session/${sessionId}/message`);
    const { text, idle, pick } = extractReply(messages.data, since);
    if (text && pick && !posted.has(pick.id)) {
      await sendLong(channel, text, replyOptions());
      posted.add(pick.id);
      record.lastPostedAt = pick.time?.created ?? Date.now();
      saveState();
      postedCount += 1;
    }
    if (postedCount > 0) {
      followBackground(channel, record, sessionId, record.lastPostedAt ?? since).catch(() => {});
      if (Date.now() - turnStarted > 60000) {
        await notifyOwner(channel, "✅ Turn complete.").catch(() => {});
      }
      return;
    }
    const outcome = idle?.outcome ?? pick?.finish ?? "no response";
    const errorAssistant = (messages.data ?? []).find(
      (m) => m.type === "assistant" && m.finish === "error" && (m.time?.created ?? 0) >= since,
    );
    const errorDetail =
      errorAssistant?.error?.message ??
      idle?.error?.message ??
      errorAssistant?.error?.type ??
      null;
    if (errorDetail) {
      await notifyOwner(channel, `⚠️ The model failed: ${String(errorDetail).slice(0, 500)}`);
    } else {
      await notifyOwner(
        channel,
        `The agent finished without text (${outcome}). Check session \`${sessionId}\` or use \`!status\`.`,
      );
    }
  } finally {
    typing.stop();
    activeChannels.delete(channel.id);
  }
}

const EFFORT_ALIASES = { low: "low", medium: "high", high: "high", max: "max" };

async function handleEffortCommand(channel, text) {
  const match = text.match(/^[/!](low|medium|high|max)(?:\s+([\s\S]*))?$/i);
  if (!match) return null;
  const record = state[channel.id];
  if (!record?.sessionId) {
    await channel.send("No session yet for this channel.");
    return "";
  }
  const requested = match[1].toLowerCase();
  const variant = EFFORT_ALIASES[requested];
  const session = await api(`/api/session/${record.sessionId}`).catch(() => null);
  const current = session?.model ?? session?.data?.model ?? null;
  const model = {
    id: current?.id ?? "deepseek-v4.1-flash",
    providerID: current?.providerID ?? "opencode-go",
    variant,
  };
  try {
    await api(`/api/session/${record.sessionId}/model`, { method: "POST", body: { model } });
  } catch (error) {
    await channel.send(`Could not set effort: ${error.message}`);
    return "";
  }
  const note = requested === "medium" ? " (DeepSeek has no medium; using high)" : "";
  await channel.send(`Effort: **${variant}**${note}`);
  return (match[2] ?? "").trim();
}

function helpText(profile) {
  const lines = [
    "**OpenCode bridge**",
    "Plain message → prompt to the channel agent.",
    "`/command args` or `!command args` → runs an OpenCode command.",
    "`/low`, `/high`, `/max` → set session effort; you can append a message (`/max fix the bug`).",
    "`!new` → new session for this channel.",
    "`!stop` → interrupt the current turn.",
    "`!status` → current session.",
    "`!debug [N]` → last N lines (thinking, tools, subagents).",
    "`!cancel` → cancel the pending question.",
    "`!notify` → mention notification test (for your phone).",
    "`!id` → guild/channel/user IDs (for configuration).",
  ];
  lines.push("Commands for this channel: `/factoria apps`, `/factoria next`, `/factoria <feature>`.");
  return lines.join("\n");
}

async function handleText(channel, profile, text) {
  if (text === "!help") {
    await channel.send(helpText(profile));
    return;
  }
  if (text === "!id") {
    await channel.send(
      `guild=${channel.guild.id} channel=${channel.id} user=<your id>`,
    );
    return;
  }
  if (text === "!new") {
    const record = state[channel.id];
    if (record?.pendingForm) await cancelPendingForm(record, "Session reset");
    delete state[channel.id];
    saveState();
    await channel.send("Done: the next message creates a new session.");
    return;
  }
  if (text === "!cancel") {
    const record = state[channel.id];
    if (!record?.pendingForm) {
      await channel.send("No pending question.");
      return;
    }
    await cancelPendingForm(record, "Cancelled from Discord");
    await channel.send("Question cancelled.");
    return;
  }
  if (text === "!status") {
    const record = state[channel.id];
    if (!record) {
      await channel.send("No session yet for this channel.");
      return;
    }
    const session = await api(`/api/session/${record.sessionId}`).catch(() => null);
    const variant = session?.model?.variant ?? session?.data?.model?.variant ?? "default";
    await channel.send(
      `Session: \`${record.sessionId}\`\nDirectory: \`${record.directory}\`\nEffort: \`${variant}\``,
    );
    return;
  }
  if (text === "!stop") {
    const record = state[channel.id];
    if (!record) {
      await channel.send("No active session.");
      return;
    }
    if (record.pendingForm) await cancelPendingForm(record, "Interrupted from Discord");
    await api(`/api/session/${record.sessionId}/interrupt`, { method: "POST" }).catch(
      () => {},
    );
    await channel.send("Interruption sent.");
    return;
  }
  const preApprovedMatch = text.match(/^[/!]approve\s+([\s\S]+)$/i);
  if (preApprovedMatch) {
    text =
      "[PRE-APPROVED by the human: when the approver returns APPROVE, run the approve flow (merge, push, deploy) automatically without asking again; if ESCALATE, stop and ask.]\n" +
      preApprovedMatch[1].trim();
  }
  const effortRest = await handleEffortCommand(channel, text);
  if (effortRest !== null) {
    if (!effortRest) return;
    text = effortRest;
  }
  const record = state[channel.id];
  if (record?.pendingForm) {
    await handleFormAnswer(channel, profile, record, text);
    return;
  }
  if (record?.sessionId) {
    const forms = await listForms(record.sessionId);
    if (forms.length && !record.pendingForm) {
      await postForm(channel, record, forms[0]);
      await channel.send("Answer the question above with the number or the text.");
      return;
    }
  }
  const command = parseCommand(text);
  if (command) {
    await runTurn(channel, profile, { commandName: command.name, prompt: command.args });
  } else {
    await runTurn(channel, profile, { prompt: text });
  }
}

const watchedSessions = new Set();

async function watchSession(channel, record, since) {
  const sessionId = record.sessionId;
  if (watchedSessions.has(sessionId)) return;
  watchedSessions.add(sessionId);
  const deadline = Date.now() + 45 * 60 * 1000;
  const watchStarted = Date.now();
  let warned = false;
  let postedCount = 0;
  const typing = startTyping(channel);
  try {
    while (Date.now() < deadline) {
      try {
        postedCount += await postCompletedText(channel, record, sessionId, since);
        const forms = await listForms(sessionId);
        if (forms.length) {
          if (record.pendingForm?.formId !== forms[0].id) {
            await postForm(channel, record, forms[0]);
          }
          return;
        }
        if (record.pendingForm) {
          delete record.pendingForm;
          saveState();
        }
        const snapshot = await api(`/api/session/${sessionId}/message`).catch(() => null);
        const messages = (snapshot?.data ?? [])
          .slice()
          .sort((a, b) => (a.time?.created ?? 0) - (b.time?.created ?? 0));
        const last = lastRealMessage(messages);
        if (!last || last.type === "idle") {
          followBackground(channel, record, sessionId, record.lastPostedAt ?? since).catch(() => {});
          if (postedCount > 0) {
            await notifyOwner(channel, "✅ Turn complete.").catch(() => {});
          }
          return;
        }
        const health = await inspectTurn(sessionId, since);
        if (health.error) {
          const detail =
            health.error.error?.message ?? health.error.error?.type ?? "model error";
          await notifyOwner(channel, `⚠️ The model failed: ${detail}. Retry the message.`);
          await api(`/api/session/${sessionId}/interrupt`, { method: "POST" }).catch(() => {});
          return;
        }
        if (!health.hasContent) {
          const silence = Date.now() - watchStarted;
          if (!warned && silence > 90000) {
            warned = true;
            await notifyOwner(
              channel,
              "⚠️ The model has not emitted anything yet. If this continues, send `!stop` and try again.",
            );
          }
          if (silence > 300000) {
            await notifyOwner(
              channel,
              "⏱️ 5 minutes without a model response; interrupting the session to release it. Try again.",
            );
            await api(`/api/session/${sessionId}/interrupt`, { method: "POST" }).catch(() => {});
            return;
          }
        }
      } catch (error) {
        console.error(`watcher ${sessionId} iteration failed:`, error?.message ?? error);
      }
      await sleep(2500);
    }
  } finally {
    typing.stop();
    watchedSessions.delete(sessionId);
  }
}

const CATCHUP_MAX_AGE_MS = 6 * 60 * 60 * 1000;

async function resumeOpenSessions() {
  for (const [channelId, record] of Object.entries(state)) {
    if (!record?.sessionId) continue;
    if (!profiles.get(channelId)) continue;
    const channel = await client.channels.fetch(channelId).catch(() => null);
    if (!channel) continue;
    const snapshot = await api(`/api/session/${record.sessionId}/message`).catch(() => null);
    if (!snapshot) continue;
    const messages = (snapshot.data ?? [])
      .slice()
      .sort((a, b) => (a.time?.created ?? 0) - (b.time?.created ?? 0));
    const last = lastRealMessage(messages);
    if (!last) continue;

    // Catch-up: respuestas que quedaron sin postear porque el bot estaba
    // caído/reiniciando cuando el turno terminó (la sesión ya está idle y el
    // watcher anterior no existe más). Solo recupera lo reciente para no
    // volcar historial viejo al reiniciar.
    if (record.lastPostedAt && Date.now() - record.lastPostedAt < CATCHUP_MAX_AGE_MS) {
      const caught = await postCompletedText(
        channel,
        record,
        record.sessionId,
        record.lastPostedAt + 1,
      ).catch(() => 0);
      if (caught > 0) {
        console.log(`caught up ${caught} unposted message(s) for ${record.sessionId}`);
      }
    }

    if (last.type === "idle") {
      // Puede haber quedado un <background-result> de subagentes sin continuar.
      // Solo para actividad reciente: evita reprocesar sesiones viejas al arrancar.
      if (Date.now() - (last.time?.created ?? 0) < CATCHUP_MAX_AGE_MS) {
        const followSince = Math.max(
          (record.lastPostedAt ?? last.time?.created ?? Date.now()) + 1,
          Date.now() - CATCHUP_MAX_AGE_MS,
        );
        followBackground(channel, record, record.sessionId, followSince).catch(() => {});
      }
      continue;
    }
    const since = (record.lastPostedAt ?? last.time?.created ?? Date.now()) + 1;
    console.log(
      `resuming watcher for ${record.sessionId} since ${new Date(since).toISOString()}`,
    );
    watchSession(channel, record, since).catch((error) =>
      console.error(`watcher ${record.sessionId} failed:`, error.message),
    );
  }
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.DirectMessages,
  ],
});

client.on(Events.Error, (error) => {
  console.error("client error:", error?.message ?? error);
});
client.on(Events.ShardError, (error, shardId) => {
  console.error(`shard ${shardId} error:`, error?.message ?? error);
});
client.on(Events.ShardDisconnect, (event, shardId) => {
  console.warn(`shard ${shardId} disconnected (code ${event?.code}); reconnecting`);
});
process.on("unhandledRejection", (error) => {
  console.error("unhandled rejection:", error?.message ?? error);
});
process.on("uncaughtException", (error) => {
  console.error("uncaught exception:", error?.message ?? error);
});

client.once(Events.ClientReady, async (ready) => {
  try {
    if (config.guildId) {
      guild = await ready.guilds.fetch(config.guildId);
    } else if (ready.guilds.cache.size === 1) {
      guild = ready.guilds.cache.first();
    } else {
      throw new Error(
        `Set guildId in config.json (bot is in ${ready.guilds.cache.size} guilds).`,
      );
    }
    const owners = config.ownerIds?.length
      ? config.ownerIds
      : [guild.ownerId].filter(Boolean);
    ownerIds = new Set(owners);
    console.log(`connected as ${ready.user.tag}; guild=${guild.name}; owners=${[...ownerIds].join(",")}`);
    await setupLayout();
    const missing = [];
    for (const [channelId, profile] of profiles) {
      const ch = await guild.channels.fetch(channelId).catch(() => null);
      const perms = ch?.permissionsFor(client.user);
      if (perms && !perms.has(PermissionFlagsBits.ManageWebhooks)) missing.push(`#${profile.channel}`);
    }
    if (missing.length) {
      console.warn(
        `missing Manage Webhooks in ${missing.join(", ")}; those channels will reply as Factoria`,
      );
    }
    await registerSlashCommands();
    await resumeOpenSessions();
  } catch (error) {
    console.error("startup error:", error.message);
    process.exit(1);
  }
});

client.on(Events.ChannelCreate, async (channel) => {
  try {
    if (!guild || !channel.guild || channel.guild.id !== guild.id) return;
    if (!isProjectChannel(channel) || !channel.parentId) return;
    const projectsCategory = await ensureCategory(config.projectsCategory ?? "Projects");
    if (!projectsCategory || channel.parentId !== projectsCategory.id) return;
    await guild.channels.fetch();
    registerProjectChannel(guild.channels.cache.get(channel.id) ?? channel);
  } catch (error) {
    console.error("channelCreate error:", error.message);
  }
});

client.on(Events.ChannelDelete, (channel) => {
  if (profiles.delete(channel.id)) console.log(`unmapped #${channel.name}`);
});

const ARCHIVE_DIR = resolve(factoria, "discord-archive", "channels");
function archiveMessage(message) {
  try {
    if (!message.guild || message.guild.id !== guild?.id) return;
    mkdirSync(ARCHIVE_DIR, { recursive: true });
    const name = message.channel?.name ?? "unknown";
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const rec = {
      id: message.id,
      ts: message.createdAt.toISOString(),
      channel: name,
      channelId: message.channelId,
      author: message.author?.globalName || message.author?.username || "?",
      authorId: message.author?.id || "",
      bot: !!message.author?.bot,
      webhook: !!message.webhookId,
      content: message.content || "",
      attachments: [...message.attachments.values()].map((a) => ({
        name: a.name,
        url: a.url,
        size: a.size,
      })),
      replyTo: message.reference?.messageId ?? null,
    };
    appendFileSync(join(ARCHIVE_DIR, `${slug}.jsonl`), JSON.stringify(rec) + "\n");
  } catch (error) {
    console.error("archive failed:", error?.message ?? error);
  }
}

client.on(Events.MessageCreate, async (message) => {
  archiveMessage(message);
  if (!message.inGuild() || message.author.bot) return;
  const profile = profiles.get(message.channelId);
  if (!profile) return;
  if (!ownerIds.has(message.author.id)) return;
  const text = message.content.trim();
  let prompt = text;
  if (message.attachments.size) {
    const results = await saveAttachments(message, profile);
    const block = attachmentBlock(results);
    prompt = text ? `${text}\n\n${block}` : block;
    if (!results.some((item) => item.path) && !text) {
      message.channel.send("Could not download the attachments.").catch(() => {});
      return;
    }
  }
  if (!prompt) return;

  // These must run immediately, even while a turn is active.
  if (text === "!stop") {
    const record = state[message.channelId];
    if (!record) {
      message.channel.send("No active session.").catch(() => {});
      return;
    }
    if (record.pendingForm) await cancelPendingForm(record, "Interrupted from Discord");
    api(`/api/session/${record.sessionId}/interrupt`, { method: "POST" }).catch(() => {});
    message.channel.send("Interruption sent.").catch(() => {});
    return;
  }
  if (text === "!status") {
    const record = state[message.channelId];
    if (!record) {
      message.channel.send("No session yet for this channel.").catch(() => {});
      return;
    }
    const pending = record.pendingForm ? " (pending question)" : "";
    message.channel
      .send(
        `Session: \`${record.sessionId}\`\nDirectory: \`${record.directory}\`\nAgent: \`${record.agent ?? "default"}\`${pending}`,
      )
      .catch(() => {});
    return;
  }

  if (text === "!notify" || text === "!ping") {
    notifyOwner(
      channel,
      "🔔 Notification test. If you got it on your phone, mentions work.",
    ).catch((error) => {
      channel.send(`Error: ${error.message.slice(0, 1500)}`).catch(() => {});
    });
    return;
  }

  const debugMatch = text.match(/^!debug(?:\s+(\d+))?$/i);
  if (debugMatch) {
    const lines = Number(debugMatch[1] ?? 50);
    debugChannel(message.channel, profile, lines).catch((error) => {
      message.channel.send(`Error: ${error.message.slice(0, 1500)}`).catch(() => {});
    });
    return;
  }

  if (activeChannels.has(message.channelId)) {
    const queued = (queuedAcks.get(message.channelId) ?? 0) + 1;
    if (queued > MAX_QUEUE) {
      message.channel
        .send(`Queue full (${MAX_QUEUE}). Wait for the current turn to finish.`)
        .catch(() => {});
      return;
    }
    queuedAcks.set(message.channelId, queued);
    message.channel
      .send(`📥 Message ${queued}/${MAX_QUEUE} queued; it will run after the current turn finishes.`)
      .catch(() => {});
  }

  enqueue(message.channelId, () => handleText(message.channel, profile, prompt)).catch((error) => {
    console.error("message error:", error);
    message.channel.send(`Error: ${error.message.slice(0, 1500)}`).catch(() => {});
  });
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  const profile = profiles.get(interaction.channelId);
  if (!profile) {
    await interaction.reply({ content: "Channel not configured.", ephemeral: true }).catch(() => {});
    return;
  }
  if (!ownerIds.has(interaction.user.id)) {
    await interaction.reply({ content: "Unauthorized.", ephemeral: true }).catch(() => {});
    return;
  }

  if (interaction.commandName === "debug") {
    const lines = interaction.options.getInteger("lines") ?? 50;
    const sessionOption = interaction.options.getString("session");
    const includeChildren = interaction.options.getBoolean("children") ?? true;
    const sessionId = sessionOption || state[interaction.channelId]?.sessionId;
    if (!sessionId) {
      await interaction
        .reply({ content: "No session yet for this channel.", ephemeral: true })
        .catch(() => {});
      return;
    }
    await interaction.deferReply().catch(() => {});
    try {
      const body = await debugText(sessionId, lines, includeChildren);
      const header = `🔍 Debug \`${sessionId}\` — last ${lines} lines${
        includeChildren ? " + subagents" : ""
      }`;
      const chunks = splitMessage(`${header}\n${body || "(no lines)"}`);
      await interaction.editReply(chunks[0]);
      for (const chunk of chunks.slice(1)) await interaction.followUp(chunk);
    } catch (error) {
      await interaction.editReply(`Error: ${error.message.slice(0, 1500)}`).catch(() => {});
    }
    return;
  }

  const busy = activeChannels.has(interaction.channelId);
  let ack = "⏳ Working…";
  if (busy) {
    const queued = (queuedAcks.get(interaction.channelId) ?? 0) + 1;
    if (queued > MAX_QUEUE) {
      await interaction
        .reply({ content: `Queue full (${MAX_QUEUE}). Wait for the current turn to finish.`, ephemeral: true })
        .catch(() => {});
      return;
    }
    queuedAcks.set(interaction.channelId, queued);
    ack = `📥 Queued ${queued}/${MAX_QUEUE}; it will run after the current turn finishes.`;
  }
  await interaction.reply({ content: ack, ephemeral: true }).catch(() => {});
  const commandName = interaction.commandName;
  if (commandName === "oc") {
    const text = interaction.options.getString("text", true);
    const parsed = parseCommand(text);
    enqueue(interaction.channelId, () =>
      parsed
        ? runTurn(interaction.channel, profile, { commandName: parsed.name, prompt: parsed.args })
        : runTurn(interaction.channel, profile, { prompt: text }),
    ).catch((error) => {
      interaction.channel.send(`Error: ${error.message.slice(0, 1500)}`).catch(() => {});
    });
    return;
  }
  const args = interaction.options.getString("args") ?? "";
  enqueue(interaction.channelId, () =>
    runTurn(interaction.channel, profile, { commandName, prompt: args }),
  ).catch((error) => {
    interaction.channel.send(`Error: ${error.message.slice(0, 1500)}`).catch(() => {});
  });
});

client.login(token);
