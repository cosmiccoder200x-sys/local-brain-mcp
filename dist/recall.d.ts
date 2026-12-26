/**
 * recall.ts — Multi-factor deterministic semantic recall and ranking engine.
 *
 * Solves token bloat and relevance precision:
 *  ✅ Multi-factor ranking: semantic similarity (45%), scope precision (20%),
 *     recency (10%), confidence (10%), importance (5%), validation (5%), quality (5%)
 *  ✅ Status & Supersession penalties (active: 1.0, stale: 0.25, deprecated: 0.05)
 *  ✅ Contradiction penalty (0.60× for flagged contradicting memories)
 *  ✅ Multi-agent provenance attribution and agent filtering
 *  ✅ Hard token budget cap (MAX_RESPONSE_TOKENS = 250)
 *  ✅ Monorepo package scoping and file provenance
 *  ✅ Fast fallback to structured keyword search if vector matches are sparse
 */
import type Database from "better-sqlite3";
import { type Memory, type MemoryCategory } from "./db.js";
export { MAX_RESPONSE_TOKENS } from "./config.js";
export interface RecallOptions {
    query: string;
    file_path?: string;
    max_items?: number;
    category?: MemoryCategory;
    include_deprecated?: boolean;
    min_confidence?: number;
    agent_filter?: string;
    project_id?: string;
    mode?: "hybrid" | "vector";
}
export interface RecallResult {
    memories: FormattedMemory[];
    total_tokens: number;
    truncated: boolean;
    query: string;
    agent_breakdown: Record<string, number>;
    contradictions: number;
}
export interface FormattedMemory {
    id: number;
    category: string;
    summary: string;
    file_path: string | null;
    files: string[];
    commit_hash: string | null;
    author: string | null;
    agent: string;
    confidence: number;
    importance: number;
    status: string;
    similarity: number;
    rank_score: number;
    explanation?: {
        vector_rank: number;
        lexical_rank: number | null;
        scope_score: number;
        freshness: number;
        raw_rank_score: number;
    };
    superseded_by: number | null;
    validation_count: number;
    contradiction_flag: number;
    importance_level: string;
}
export interface ScoredMemory extends Memory {
    similarity: number;
    scopeScore: number;
    recencyScore: number;
    rankScore: number;
    explanation?: FormattedMemory["explanation"];
}
/**
 * Calculates recency score [0.0 - 1.0] from a timestamp string.
 */
export declare function calculateFreshness(dateString: string): number;
/**
 * Simplified scoring function for external callers and tests.
 * The active recall path uses computeRankScore instead.
 */
export declare function computeFinalScore(similarity: number, category: string, createdAt: string, importance?: number, confidence?: number): {
    finalScore: number;
};
export declare function recallMemories(db: Database.Database, options: RecallOptions): Promise<RecallResult>;
export declare function formatRecallMarkdown(result: RecallResult, query: string): string;
export declare function traceFile(db: Database.Database, filePath: string): Memory[];
//# sourceMappingURL=recall.d.ts.map