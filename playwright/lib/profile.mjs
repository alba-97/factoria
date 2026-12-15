import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";

export const DEFAULT_PROFILE_DIR =
  process.env.PW_PROFILE_DIR || "C:/Users/Basilio/AppData/Local/Temp/pw-li-chrome";

export const DEFAULT_EXTENSIONS_DIR =
  process.env.PW_EXTENSIONS_DIR ||
  "C:/Users/Basilio/projects/resumixed/.opencode/playwright-mcp/extensions";

const EXTENSION_FOLDERS = ["ublock-origin-lite", "bitwarden"];

export function prepareProfile(profileDir = DEFAULT_PROFILE_DIR) {
  mkdirSync(profileDir, { recursive: true });
  return profileDir;
}

export function extensionDirs(extensionsDir = DEFAULT_EXTENSIONS_DIR) {
  return EXTENSION_FOLDERS.map((name) => path.join(extensionsDir, name)).filter((dir) =>
    existsSync(path.join(dir, "manifest.json")),
  );
}

export function extensionArgs(dirs) {
  if (!dirs.length) return [];
  const joined = dirs.join(",");
  return [`--disable-extensions-except=${joined}`, `--load-extension=${joined}`];
}

export function stateDirs(root = process.cwd()) {
  const shots = path.join(root, "state", "shots");
  mkdirSync(shots, { recursive: true });
  return { shots, control: path.join(root, "state", "control") };
}
