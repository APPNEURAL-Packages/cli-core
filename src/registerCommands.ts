import { Command } from "commander";
import { logger } from "@appneural/cli-shared";
import { loadCommandPackages } from "./loader.js";

export async function registerCommands(program: Command): Promise<void> {
  await loadCommandPackages(program);

  if (program.commands.length === 0) {
    logger.warn("APPNEURAL did not find any command packages to register");
  }
}
