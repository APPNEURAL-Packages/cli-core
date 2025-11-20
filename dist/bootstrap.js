import { Command } from "commander";
import { logger } from "@appneural/cli-shared";
import { loadExtensions, loadPlugins } from "./pluginLoader.js";
import { registerCommands } from "./registerCommands.js";
export async function bootstrap(argv = process.argv) {
    const program = new Command();
    program.name("anx").description("APPNEURAL multi-package CLI").version("0.1.0");
    await registerCommands(program);
    await loadPlugins(program);
    await loadExtensions(program);
    try {
        await program.parseAsync(argv);
    }
    catch (error) {
        logger.error(error instanceof Error ? error.message : String(error));
        process.exitCode = 1;
    }
}
//# sourceMappingURL=bootstrap.js.map