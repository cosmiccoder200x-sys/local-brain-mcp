import type { Command } from "commander";
import { resolveProjectContext } from "./project-context.js";
import { getProjectDb, closeDb } from "../db.js";
import { detectAgent } from "../provenance.js";
import {
  saveCheckpoint,
  resumeCheckpoint,
  listSessions,
  type CheckpointInput,
} from "../sessions/session-service.js";
import {
  writeExport,
  readJsonFile,
  importMemories,
  backupDatabase,
  restoreBackup,
  auditDatabase,
  undoDeprecation,
} from "../storage/admin.js";
import { recallMemories } from "../recall.js";
import { assertSafeText } from "../security/firewall.js";

const output = (data: unknown) => console.log(JSON.stringify(data, null, 2));

export function registerSession2Commands(program: Command) {
  const command = (name: string, description: string) =>
    program
      .command(name)
      .description(description)
      .option("--repo <path>", "Repository root", process.cwd());
  async function withDb(
    repo: string,
    action: (
      db: ReturnType<typeof getProjectDb>,
      context: ReturnType<typeof resolveProjectContext>,
    ) => unknown,
  ) {
    const context = resolveProjectContext(repo),
      db = getProjectDb(context);
    try {
      output(await action(db, context));
    } finally {
      closeDb(db);
    }
  }
  command(
    "checkpoint <file>",
    "Save a structured JSON session checkpoint",
  ).action((file, opts) =>
    withDb(opts.repo, (db, context) => {
      const payload = readJsonFile(file) as CheckpointInput;
      return saveCheckpoint(db, context, {
        ...payload,
        agent: payload.agent ?? detectAgent(),
      });
    }),
  );
  command("resume <id>", "Recover the latest checkpoint in this branch").action(
    (id, opts) =>
      withDb(opts.repo, (db, context) => resumeCheckpoint(db, context, id)),
  );
  command("sessions", "List branch-local session checkpoints").action((opts) =>
    withDb(opts.repo, listSessions),
  );
  command(
    "export <file>",
    "Export sanitized active lessons in the current branch",
  ).action((file, opts) =>
    withDb(opts.repo, (db, context) => ({
      exported: writeExport(db, context, file),
    })),
  );
  command(
    "import <file>",
    "Validate and import portable lessons into this branch",
  ).action((file, opts) =>
    withDb(opts.repo, (db, context) =>
      importMemories(db, context, readJsonFile(file)),
    ),
  );
  command(
    "backup <file>",
    "Create a private full SQLite snapshot (may contain sensitive historic data)",
  ).action((file, opts) =>
    withDb(opts.repo, (db) => {
      backupDatabase(db, file);
      return { saved: true };
    }),
  );
  command(
    "restore <source> <destination>",
    "Restore a repository backup to a new unused file",
  )
    .option("--confirm", "Confirm restoring full private database")
    .action((source, destination, opts) => {
      if (!opts.confirm)
        throw new Error("Restore requires --confirm and an unused destination");
      restoreBackup(resolveProjectContext(opts.repo), source, destination);
      output({ restored: true, destination });
    });
  command(
    "audit",
    "Check SQLite integrity, foreign keys and readable memory counts",
  ).action((opts) => withDb(opts.repo, auditDatabase));
  command(
    "explain <query>",
    "Explain hybrid recall ranks for matching memories",
  ).action((query, opts) =>
    withDb(opts.repo, async (db) => {
      assertSafeText(query);
      const result = await recallMemories(db, { query });
      return result.memories.map((m) => ({
        id: m.id,
        score: m.rank_score,
        similarity: m.similarity,
        ...m.explanation,
      }));
    }),
  );
  command(
    "undo <id>",
    "Undo a supported soft deprecation (not permanent deletion)",
  ).action((id, opts) =>
    withDb(opts.repo, (db, context) => ({
      restored: undoDeprecation(db, context, Number(id)),
    })),
  );
}
