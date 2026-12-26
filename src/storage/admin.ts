import Database from "better-sqlite3";
import {
  closeSync,
  openSync,
  readFileSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import type { ProjectContext } from "../core/project-context.js";
import {
  branchFilter,
  safeReadFilter,
  getMemoryById,
  type Memory,
} from "../db.js";
import { learnMemory } from "../core/memory-service.js";
import { assertSafeMemory, assertSafeText } from "../security/firewall.js";

const LIMIT = 10000;
const MAX_FILE_SIZE = 32 * 1024 * 1024;
export function exportMemories(db: Database.Database, context: ProjectContext) {
  const rows = db
    .prepare(
      `SELECT * FROM memories WHERE status='active' ${branchFilter(db)} ${safeReadFilter(db)} ORDER BY id LIMIT ?`,
    )
    .all(LIMIT + 1) as Memory[];
  if (rows.length > LIMIT) throw new Error("Too many memories for one export");
  const records = rows.flatMap((row) => {
    try {
      const files = row.files ? (JSON.parse(row.files) as string[]) : [];
      assertSafeMemory(context.root, row.content, [
        ...files,
        ...(row.file_path ? [row.file_path] : []),
      ]);
      return [
        {
          lesson: row.content,
          category: row.category,
          filePath: row.file_path,
          files,
          importanceLevel: row.importance_level,
        },
      ];
    } catch {
      return [];
    }
  });
  return { format: "local-brain-memory-export", version: 1, records };
}
export function writeExport(
  db: Database.Database,
  context: ProjectContext,
  destination: string,
) {
  const payload = exportMemories(db, context);
  const data = JSON.stringify(payload, null, 2);
  if (Buffer.byteLength(data) > MAX_FILE_SIZE)
    throw new Error("Export exceeds maximum size");
  writeFileSync(destination, data + "\n", { mode: 0o600, flag: "wx" });
  return payload.records.length;
}
export function importMemories(
  db: Database.Database,
  context: ProjectContext,
  value: unknown,
) {
  if (!value || typeof value !== "object")
    throw new Error("Invalid memory export");
  const input = value as {
    format?: unknown;
    version?: unknown;
    records?: unknown;
  };
  if (
    input.format !== "local-brain-memory-export" ||
    input.version !== 1 ||
    !Array.isArray(input.records) ||
    input.records.length > LIMIT
  )
    throw new Error("Invalid memory export");
  const records = input.records as unknown[];
  return db
    .transaction(() => {
      let inserted = 0,
        merged = 0;
      for (const item of records) {
        if (!item || typeof item !== "object")
          throw new Error("Invalid memory record");
        const row = item as Record<string, unknown>;
        if (
          typeof row.lesson !== "string" ||
          (row.filePath != null && typeof row.filePath !== "string") ||
          (row.files !== undefined &&
            (!Array.isArray(row.files) ||
              row.files.some((v) => typeof v !== "string")))
        )
          throw new Error("Invalid memory record");
        // Do not trust imported agent, branch, confidence, validation, IDs or embeddings.
        const result = learnMemory(db, context, {
          lesson: row.lesson,
          category: row.category as Parameters<
            typeof learnMemory
          >[2]["category"],
          filePath: row.filePath as string | null,
          files: row.files as string[] | undefined,
          importanceLevel: row.importanceLevel as Parameters<
            typeof learnMemory
          >[2]["importanceLevel"],
          agent: "import",
          confidence: 0.5,
        });
        if (result.merged) merged++;
        else inserted++;
      }
      return { inserted, merged };
    })
    .immediate();
}
export function readJsonFile(file: string): unknown {
  if (statSync(file).size > MAX_FILE_SIZE)
    throw new Error("Input exceeds maximum size");
  const data = readFileSync(file, "utf8");
  try {
    return JSON.parse(data);
  } catch {
    throw new Error("Invalid JSON input");
  }
}

/** Full private snapshot, not a sanitized export. SQLite's own VACUUM INTO includes committed WAL data. */
export function backupDatabase(
  db: Database.Database,
  destination: string,
): void {
  const out = path.resolve(destination);
  const fd = openSync(out, "wx", 0o600);
  closeSync(fd);
  try {
    db.prepare("VACUUM INTO ?").run(out);
  } catch (error) {
    unlinkSync(out);
    throw error;
  }
}
/** Restore into a NEW path, avoiding live-WAL replacement and lost writes. */
export function restoreBackup(
  context: ProjectContext,
  source: string,
  destination: string,
): void {
  const db = new Database(path.resolve(source), {
    readonly: true,
    fileMustExist: true,
  });
  try {
    const check = db.pragma("quick_check", { simple: true });
    const owner = db
      .prepare("SELECT identity FROM brain_owner WHERE id=1")
      .get() as { identity: string } | undefined;
    const version = db.pragma("user_version", { simple: true }) as number;
    if (
      check !== "ok" ||
      owner?.identity !== context.identity ||
      version < 2 ||
      version > 3
    )
      throw new Error("Invalid or incompatible repository backup");
    backupDatabase(db, destination);
  } finally {
    db.close();
  }
}
export function auditDatabase(db: Database.Database) {
  const integrity = db.pragma("quick_check", { simple: true });
  const foreignKeys = db.pragma("foreign_key_check") as unknown[];
  const status = db
    .prepare(
      `SELECT count(*) AS total, SUM(CASE WHEN status='active' THEN 1 ELSE 0 END) AS active FROM memories WHERE 1=1 ${branchFilter(db)}`,
    )
    .get();
  const safe = db
    .prepare(
      `SELECT count(*) AS readable FROM memories WHERE 1=1 ${branchFilter(db)} ${safeReadFilter(db)}`,
    )
    .get();
  return {
    integrity,
    foreign_key_violations: foreignKeys.length,
    status,
    safe,
  };
}

export function undoDeprecation(
  db: Database.Database,
  context: ProjectContext,
  id: number,
): boolean {
  if (!Number.isSafeInteger(id) || id < 1) throw new Error("Invalid memory ID");
  return db
    .transaction(() => {
      const row = getMemoryById(db, id);
      if (!row || row.status !== "deprecated" || row.superseded_by)
        return false;
      const event = db
        .prepare(
          "SELECT * FROM brain_undo WHERE memory_id=? AND consumed=0 ORDER BY id DESC LIMIT 1",
        )
        .get(id) as
        { id: number; previous_status: string; applied_at: string } | undefined;
      if (
        !event ||
        event.applied_at !== row.updated_at ||
        !["active", "stale"].includes(event.previous_status)
      )
        return false;
      const files = row.files ? (JSON.parse(row.files) as string[]) : [];
      assertSafeMemory(context.root, row.content, [
        ...files,
        ...(row.file_path ? [row.file_path] : []),
      ]);
      assertSafeText(row.summary);
      db.prepare(
        "UPDATE memories SET status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?",
      ).run(event.previous_status, id);
      db.prepare("UPDATE brain_undo SET consumed=1 WHERE memory_id=?").run(id);
      return true;
    })
    .immediate();
}
