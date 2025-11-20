import fs from "fs/promises";
import path from "path";
import { pathToFileURL } from "url";
import { Command } from "commander";
import { globby } from "globby";
import { logger } from "@appneural/cli-shared";

const PLUGIN_PREFIXES = ["@appneural/plugin-", "appneural-plugin-", "anx-plugin-"];
const EXTENSIONS_FILE = path.resolve(process.cwd(), ".anx", "extensions.json");

async function exists(target: string): Promise<boolean> {
  try {
    await fs.access(target);
    return true;
  } catch {
    return false;
  }
}

async function resolveEntry(packageDir: string): Promise<string | null> {
  const distIndex = path.join(packageDir, "dist", "index.js");
  if (await exists(distIndex)) {
    return distIndex;
  }

  const srcIndex = path.join(packageDir, "src", "index.ts");
  if (await exists(srcIndex)) {
    return srcIndex;
  }

  return null;
}

async function activateModule(program: Command, packageDir: string, source: string): Promise<void> {
  const entry = await resolveEntry(packageDir);
  if (!entry) {
    logger.warn(`APPNEURAL plugin missing entry point: ${packageDir}`);
    return;
  }

  const mod = await import(pathToFileURL(entry).href);
  const activate = mod.activate ?? mod.default;
  if (typeof activate === "function") {
    activate(program);
    logger.debug(`APPNEURAL loaded plugin ${source}`);
  } else {
    logger.warn(`APPNEURAL plugin at ${source} does not expose activate(program: Command)`);
  }
}

export async function loadPlugins(program: Command): Promise<void> {
  const patterns = PLUGIN_PREFIXES.map((prefix) => `node_modules/${prefix}*/package.json`);
  const pluginPackages = await globby(patterns, { absolute: true });

  for (const pkgJson of pluginPackages) {
    const dir = path.dirname(pkgJson);
    await activateModule(program, dir, path.basename(dir));
  }
}

export async function loadExtensions(program: Command): Promise<void> {
  if (!(await exists(EXTENSIONS_FILE))) {
    return;
  }

  const raw = await fs.readFile(EXTENSIONS_FILE, "utf-8");
  const modules = JSON.parse(raw) as string[];

  for (const modulePath of modules) {
    const resolved = path.isAbsolute(modulePath) ? modulePath : path.resolve(process.cwd(), modulePath);
    const mod = await import(pathToFileURL(resolved).href);
    const activate = mod.activate ?? mod.default;
    if (typeof activate === "function") {
      activate(program);
      logger.debug(`APPNEURAL extension loaded: ${modulePath}`);
    } else {
      logger.warn(`APPNEURAL extension missing activate(): ${modulePath}`);
    }
  }
}
