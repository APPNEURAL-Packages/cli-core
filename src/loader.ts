import fs from "fs/promises";
import path from "path";
import { fileURLToPath, pathToFileURL } from "url";
import { Command } from "commander";
import { globby } from "globby";
import { logger } from "@appneural/cli-shared";

const CLI_PREFIXES = ["@appneural/cli-", "appneural-cli-", "anx-cli-"];
const SKIP_PACKAGES = new Set(["cli", "cli-core", "cli-shared"]);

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

async function loadRegister(program: Command, pkgPath: string, source: string): Promise<void> {
  const entry = await resolveEntry(pkgPath);
  if (!entry) {
    logger.debug(`APPNEURAL skipped command package without entry: ${pkgPath}`);
    return;
  }

  const moduleUrl = pathToFileURL(entry).href;
  const mod = await import(moduleUrl);
  const register = mod.default ?? mod.register;

  if (typeof register === "function") {
    register(program);
    logger.debug(`APPNEURAL loaded commands from ${source}`);
  } else {
    logger.warn(`APPNEURAL package at ${pkgPath} has no default export`);
  }
}

async function discoverLocalPackages(): Promise<string[]> {
  const workspaceDir = path.resolve(process.cwd(), "packages");
  try {
    const entries = await fs.readdir(workspaceDir, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .filter((name) => name.startsWith("cli-") && !SKIP_PACKAGES.has(name))
      .map((name) => path.join(workspaceDir, name));
  } catch {
    return [];
  }
}

async function discoverInstalledPackages(): Promise<string[]> {
  const patterns = CLI_PREFIXES.flatMap((prefix) => [
    `node_modules/${prefix}*/package.json`,
    `node_modules/@appneural/${prefix.replace("@appneural/", "")}*/package.json`
  ]);
  const matches = await globby(patterns, { absolute: true });

  return matches.map((pkgJsonPath: string) => path.dirname(pkgJsonPath));
}

export async function loadCommandPackages(program: Command): Promise<void> {
  const loaded = new Set<string>();

  const localPackages = await discoverLocalPackages();
  for (const pkg of localPackages) {
    const name = path.basename(pkg);
    await loadRegister(program, pkg, `workspace:${name}`);
    loaded.add(name);
  }

  const installed = await discoverInstalledPackages();
  for (const pkg of installed) {
    const name = path.basename(pkg);
    if (loaded.has(name)) continue;
    await loadRegister(program, pkg, `node_modules:${name}`);
    loaded.add(name);
  }
}
