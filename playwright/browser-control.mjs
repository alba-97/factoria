import { chromium } from "playwright";
import http from "node:http";
import path from "node:path";
import {
  DEFAULT_PROFILE_DIR,
  extensionArgs,
  extensionDirs,
  prepareProfile,
  stateDirs,
} from "./lib/profile.mjs";

const root = process.cwd();
const profileDir = process.env.PW_PROFILE_DIR || DEFAULT_PROFILE_DIR;
const controlPort = Number(process.env.PW_CTL_PORT ?? 9223);
const startUrl = process.env.START_URL || "about:blank";
const { shots } = stateDirs(root);
const profile = prepareProfile(profileDir);
const dirs = extensionDirs();

const ctx = await chromium.launchPersistentContext(profile, {
  headless: false,
  viewport: null,
  ignoreDefaultArgs: ["--disable-extensions"],
  args: [
    "--start-maximized",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-blink-features=AutomationControlled",
    ...extensionArgs(dirs),
  ],
});

let page = ctx.pages()[0] ?? (await ctx.newPage());
if (startUrl !== "about:blank") {
  try {
    await page.goto(startUrl, { waitUntil: "commit", timeout: 60000 });
  } catch (error) {
    console.error("goto:", error.message.split("\n")[0]);
  }
}
console.log("READY", page.url(), "| extensions:", dirs.length);

function pickPage() {
  const httpPages = ctx.pages().filter((candidate) => candidate.url().startsWith("http"));
  page = httpPages[httpPages.length - 1] || ctx.pages()[ctx.pages().length - 1] || page;
  return page;
}

async function handle(cmd) {
  pickPage();
  switch (cmd.op) {
    case "status":
      return {
        url: page.url(),
        title: await page.title(),
        pages: ctx.pages().map((candidate) => candidate.url()),
        extensions: dirs.length,
      };
    case "pages":
      return ctx.pages().map((candidate) => candidate.url());
    case "goto":
      await page.goto(cmd.url, { waitUntil: cmd.waitUntil || "commit", timeout: 60000 });
      return { url: page.url() };
    case "shot": {
      const out = cmd.path || path.join(shots, "ctl.png");
      await page.screenshot({ path: out, fullPage: Boolean(cmd.full) });
      return { path: out, url: page.url() };
    }
    case "fill":
      await page.fill(cmd.selector, cmd.value, { timeout: 15000 });
      return { ok: true };
    case "click":
      await page.click(cmd.selector, { timeout: 15000 });
      return { ok: true };
    case "press":
      await page.press(cmd.selector || "body", cmd.key || "Enter");
      return { ok: true };
    case "text": {
      const selector = cmd.selector || "body";
      return (await page.textContent(selector))?.slice(0, cmd.max || 4000) ?? "";
    }
    case "probe": {
      const inputs = await page.$$eval("input", (elements) =>
        elements
          .map((element) => ({
            type: element.type,
            name: element.name,
            id: element.id,
            placeholder: element.placeholder,
            visible: Boolean(element.offsetWidth || element.offsetHeight),
          }))
          .filter((item) => item.visible),
      );
      const buttons = await page.$$eval("button, a[role=button], input[type=submit]", (elements) =>
        elements
          .map((element) => ({
            text: (element.innerText || element.value || "").trim().slice(0, 50),
            id: element.id,
            visible: Boolean(element.offsetWidth || element.offsetHeight),
          }))
          .filter((item) => item.visible && item.text),
      );
      return { url: page.url(), inputs, buttons };
    }
    case "eval":
      return page.evaluate(cmd.script);
    default:
      throw new Error(`unknown op: ${cmd.op}`);
  }
}

const server = http.createServer(async (request, response) => {
  let raw = "";
  for await (const chunk of request) raw += chunk;
  let cmd = {};
  try {
    cmd = raw ? JSON.parse(raw) : {};
  } catch {
    response.writeHead(400, { "content-type": "application/json" });
    response.end(JSON.stringify({ ok: false, error: "invalid JSON" }));
    return;
  }
  try {
    const result = await handle(cmd);
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ ok: true, result }));
  } catch (error) {
    response.writeHead(500, { "content-type": "application/json" });
    response.end(JSON.stringify({ ok: false, error: error.message.split("\n")[0] }));
  }
});

server.listen(controlPort, "127.0.0.1", () => {
  console.log(`CTL http://127.0.0.1:${controlPort}`);
});
