import type Database from "better-sqlite3";
import {
  insertMemory,
  recordRejectedMemory,
  findDuplicateMemory,
  mergeMemory,
  detectContradictions,
  markContradiction,
  getMemoryById,
  validateMemory,
  type MemoryCategory,
  type ImportanceLevel,
} from "../db.js";
import { type ProjectContext } from "./project-context.js";
import {
  assertSafeMemory,
  assertSafeText,
  safeRelativePath,
} from "../security/firewall.js";
import { MAX_LESSON_LENGTH } from "../config.js";
import { embed, estimateTokens } from "../embeddings.js";
import {
  evaluateMemoryQuality,
  detectImportanceLevel,
  extractReferencedFiles,
} from "../quality.js";
import { derivePackageScope } from "../scoping.js";
import { getProjectId, normalizeAgentId } from "../provenance.js";

export interface LearnInput {
  lesson: string;
  category?: MemoryCategory;
  filePath?: string | null;
  files?: string[];
  agent?: string;
  confidence?: number;
  importance?: number;
  importanceLevel?: ImportanceLevel;
  supersedesId?: number;
  repositoryWide?: boolean;
}

export function learnMemory(
  db: Database.Database,
  context: ProjectContext,
  input: LearnInput,
) {
  const lesson = input.lesson.trim();
  if (!lesson) throw new Error("lesson is required");
  if (lesson.length > MAX_LESSON_LENGTH)
    throw new Error("lesson exceeds maximum length");
  const category = input.category ?? "manual";
  if (
    !["fix", "architecture", "convention", "bug", "manual"].includes(category)
  )
    throw new Error("Invalid memory category");
  const agent = normalizeAgentId(input.agent);
  assertSafeText(agent);
  const confidence = input.confidence ?? 1.0;
  const importance = input.importance ?? 1.0;
  if (
    !Number.isFinite(confidence) ||
    confidence < 0 ||
    confidence > 1 ||
    !Number.isFinite(importance) ||
    importance < 0.1 ||
    importance > 2
  )
    throw new Error("Invalid confidence or importance");
  const importanceLevel =
    input.importanceLevel ?? detectImportanceLevel(lesson);
  if (!["low", "medium", "high", "critical"].includes(importanceLevel))
    throw new Error("Invalid importance level");
  const files = [
    ...new Set(
      [
        ...(input.filePath ? [input.filePath] : []),
        ...(input.files ??
          (input.filePath ? [] : extractReferencedFiles(lesson))),
      ].map(safeRelativePath),
    ),
  ];
  const filePath = files[0] ?? null;
  try {
    assertSafeMemory(context.root, lesson, files);
  } catch (error) {
    recordRejectedMemory(db, "manual");
    throw error;
  }
  const quality = evaluateMemoryQuality(lesson, category);
  if (!quality.isQuality)
    throw new Error("Memory rejected by quality filter: " + quality.reason);
  if (
    input.supersedesId !== undefined &&
    (!Number.isSafeInteger(input.supersedesId) || input.supersedesId <= 0)
  )
    throw new Error("Invalid supersedes ID");
  if (input.repositoryWide && category !== "convention")
    throw new Error("Repository-wide memories must be explicit conventions");
  const embedding = embed(lesson);
  const projectId = getProjectId(context.root);
  return db
    .transaction(() => {
      if (
        input.supersedesId &&
        getMemoryById(db, input.supersedesId)?.branch !==
          (input.repositoryWide ? "*" : context.branch)
      )
        throw new Error("Superseded memory is not in this branch");
      const fields = {
        category,
        content: lesson,
        summary: lesson.slice(0, 400),
        file_path: filePath,
        files,
        package_scope: derivePackageScope(filePath),
        project_id: projectId,
        branch: input.repositoryWide ? "*" : context.branch,
        git_ref: context.branch,
        commit_hash: input.repositoryWide ? null : context.commit,
        agent,
        importance_level: importanceLevel,
        confidence,
        importance,
        quality_score: quality.score,
        status: "active" as const,
        source: "manual" as const,
        supersedes_id: input.supersedesId ?? null,
        token_count: estimateTokens(lesson),
      };
      const duplicate = findDuplicateMemory(db, embedding, lesson, filePath);
      if (
        duplicate &&
        duplicate.match.branch === fields.branch &&
        !input.supersedesId
      ) {
        mergeMemory(db, duplicate.match.id, fields);
        return {
          id: duplicate.match.id,
          merged: true,
          exact: duplicate.isExact,
          filePath,
          category,
          contradictions: [] as number[],
        };
      }
      const contradictions = detectContradictions(
        db,
        embedding,
        lesson,
        projectId,
      ).contradictedIds.filter(
        (id) => getMemoryById(db, id)?.branch === fields.branch,
      );
      const id = insertMemory(db, fields, embedding);
      for (const other of contradictions) markContradiction(db, id, other);
      return {
        id,
        merged: false,
        exact: false,
        filePath,
        category,
        contradictions,
      };
    })
    .immediate();
}

/** Claims are local and self-reported, not proof of identity or test execution. */
export function attestMemory(
  db: Database.Database,
  id: number,
  agent: string,
  evidence?: string,
): boolean {
  if (!Number.isSafeInteger(id) || id <= 0) return false;
  agent = normalizeAgentId(agent);
  assertSafeText(agent);
  if (evidence) assertSafeText(evidence);
  return db
    .transaction(() => {
      const existing = getMemoryById(db, id);
      if (!existing) return false;
      // Each independent agent can boost a memory once, and only with evidence.
      if (!evidence?.trim() || agent === existing.agent || agent === "unknown")
        return true;
      const prior = db
        .prepare(
          "SELECT 1 FROM memory_validations WHERE memory_id = ? AND agent = ?",
        )
        .get(id, agent);
      if (prior) return true;
      db.prepare("INSERT INTO memory_validations VALUES (?, ?, ?)").run(
        id,
        agent,
        evidence.trim().slice(0, 1000),
      );
      return validateMemory(db, id, agent);
    })
    .immediate();
}
