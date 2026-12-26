import type Database from "better-sqlite3";
import { randomUUID } from "node:crypto";
import type { ProjectContext } from "../core/project-context.js";
import {
  assertSafeMemory,
  assertSafeText,
  safeRelativePath,
} from "../security/firewall.js";
import { normalizeAgentId } from "../provenance.js";

export interface CheckpointInput {
  title: string;
  objective: string;
  completed?: string[];
  failed?: string[];
  blockers?: string[];
  next?: string[];
  files?: string[];
  agent?: string;
  session_id?: string;
  expected_revision?: number;
}
interface Payload {
  objective: string;
  completed: string[];
  failed: string[];
  blockers: string[];
  next: string[];
  files: string[];
}
interface CheckpointRow {
  id: string;
  revision: number;
  branch: string;
  commit_hash: string | null;
  title: string;
  agent: string;
  payload: string;
  created_at: string;
}
function text(value: unknown, max: number): string {
  if (typeof value !== "string" || !value.trim() || value.length > max)
    throw new Error("Invalid checkpoint text");
  const clean = value.trim();
  assertSafeText(clean);
  return clean;
}
function list(value: unknown, paths = false): string[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 24)
    throw new Error("Invalid checkpoint list");
  return [
    ...new Set(
      value.map((v) => (paths ? safeRelativePath(text(v, 512)) : text(v, 600))),
    ),
  ];
}
function payloadFor(context: ProjectContext, input: CheckpointInput): Payload {
  const payload = {
    objective: text(input.objective, 1200),
    completed: list(input.completed),
    failed: list(input.failed),
    blockers: list(input.blockers),
    next: list(input.next),
    files: list(input.files, true),
  };
  const serialized = JSON.stringify(payload);
  if (serialized.length > 12000)
    throw new Error("Checkpoint exceeds maximum size");
  assertSafeMemory(context.root, serialized, payload.files);
  return payload;
}
export function saveCheckpoint(
  db: Database.Database,
  context: ProjectContext,
  input: CheckpointInput,
) {
  const title = text(input.title, 160),
    agent = normalizeAgentId(input.agent);
  assertSafeText(agent);
  const payload = payloadFor(context, input);
  return db
    .transaction(() => {
      const id = input.session_id ?? randomUUID();
      if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("Invalid session ID");
      const last = db
        .prepare(
          "SELECT * FROM brain_sessions WHERE id=? ORDER BY revision DESC LIMIT 1",
        )
        .get(id) as CheckpointRow | undefined;
      if (input.session_id && (!last || last.branch !== context.branch))
        throw new Error("Session not found in this branch");
      if (last && input.expected_revision !== last.revision)
        throw new Error("Checkpoint revision conflict");
      const revision = (last?.revision ?? 0) + 1;
      db.prepare(
        "INSERT INTO brain_sessions(id,revision,branch,commit_hash,agent,title,payload) VALUES(?,?,?,?,?,?,?)",
      ).run(
        id,
        revision,
        context.branch,
        context.commit,
        agent,
        title,
        JSON.stringify(payload),
      );
      return { id, revision, branch: context.branch, commit: context.commit };
    })
    .immediate();
}

export function resumeCheckpoint(
  db: Database.Database,
  context: ProjectContext,
  id: string,
) {
  const row = db
    .prepare(
      "SELECT * FROM brain_sessions WHERE id=? AND branch=? ORDER BY revision DESC LIMIT 1",
    )
    .get(id, context.branch) as CheckpointRow | undefined;
  if (!row) throw new Error("Session not found in this branch");
  const payload = payloadFor(
    context,
    JSON.parse(row.payload) as CheckpointInput,
  );
  return {
    id: row.id,
    revision: row.revision,
    title: text(row.title, 160),
    agent: text(row.agent, 64),
    checkpoint_commit: row.commit_hash,
    current_commit: context.commit,
    stale: row.commit_hash !== context.commit,
    created_at: row.created_at,
    ...payload,
  };
}

export function listSessions(db: Database.Database, context: ProjectContext) {
  const rows = db
    .prepare(
      `SELECT s.* FROM brain_sessions s WHERE branch=? AND revision=(SELECT max(revision) FROM brain_sessions WHERE id=s.id) ORDER BY created_at DESC,id LIMIT 100`,
    )
    .all(context.branch) as CheckpointRow[];
  return rows.flatMap((row) => {
    try {
      const { title, agent, stale } = resumeCheckpoint(db, context, row.id);
      return [
        {
          id: row.id,
          title,
          agent,
          revision: row.revision,
          stale,
          created_at: row.created_at,
        },
      ];
    } catch {
      return [];
    }
  });
}
