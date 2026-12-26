import type { Command } from "commander";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveProjectContext } from "./project-context.js";
import { startStudio } from "../studio/server.js";
import { projectAgentConfig, inspectAgentConfig } from "./agent-config.js";

export function registerSession3Commands(program: Command) {
  const serverPath = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "..",
    "mcp-server.js",
  );
  program
    .command("studio")
    .description("Open the private localhost memory dashboard")
    .option("--repo <path>", "Repository root", process.cwd())
    .option("--port <number>", "Local port (0 chooses a free port)", "0")
    .action(async (opts) => {
      const { server, url } = await startStudio(opts.repo, Number(opts.port));
      console.log(
        "Local Brain Studio (private link; do not share):\n" +
          url +
          "\nPress Ctrl+C to stop.",
      );
      const stop = () => server.close();
      process.once("SIGINT", stop);
      process.once("SIGTERM", stop);
    });
  program
    .command("agent-config <agent>")
    .description(
      "Preview repository-scoped editor configuration; writes only with --write",
    )
    .option("--repo <path>", "Repository root", process.cwd())
    .option(
      "--write",
      "Update project editor config (local paths; do not commit)",
    )
    .action((agent, opts) =>
      console.log(
        JSON.stringify(
          projectAgentConfig(
            resolveProjectContext(opts.repo),
            agent,
            serverPath,
            !!opts.write,
          ),
          null,
          2,
        ),
      ),
    );
  program
    .command("agent-check")
    .description(
      "Check project editor configuration without reading or printing unrelated settings",
    )
    .option("--repo <path>", "Repository root", process.cwd())
    .action((opts) =>
      console.log(
        JSON.stringify(
          inspectAgentConfig(resolveProjectContext(opts.repo), serverPath),
          null,
          2,
        ),
      ),
    );
}
