import { chromium } from "playwright";
import { spawn } from "node:child_process";
import {
  DEFAULT_PROFILE_DIR,
  extensionArgs,
  extensionDirs,
  prepareProfile,
  stateDirs,
} from "./profile.mjs";

export const DEFAULT_CDP_PORT = Number(process.env.PW_CDP_PORT ?? 9222);

async function alive(port) {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/json/version`);
    return response.ok;
  } catch {
    return false;
  }
}

async function waitForPort(port, attempts = 60) {
  for (let i = 0; i < attempts; i += 1) {
    if (await alive(port)) return true;
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  return false;
}

export async function ensureBrowser({
  root = process.cwd(),
  url = "about:blank",
  port = DEFAULT_CDP_PORT,
  profileDir = DEFAULT_PROFILE_DIR,
} = {}) {
  stateDirs(root);
  const profile = prepareProfile(profileDir);
  if (!(await alive(port))) {
    const executable = chromium.executablePath();
    const dirs = extensionDirs();
    const child = spawn(
      executable,
      [
        `--user-data-dir=${profile}`,
        `--remote-debugging-port=${port}`,
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-blink-features=AutomationControlled",
        "--start-maximized",
        ...extensionArgs(dirs),
        url,
      ],
      { detached: true, stdio: "ignore" },
    );
    child.unref();
    await waitForPort(port);
  }
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  const ctx = browser.contexts()[0] ?? (await browser.newContext());
  const page = ctx.pages()[0] ?? (await ctx.newPage());
  if (url !== "about:blank" && !page.url().startsWith("http")) {
    await page.goto(url, { waitUntil: "domcontentloaded" });
  }
  return { browser, ctx, page, port };
}
