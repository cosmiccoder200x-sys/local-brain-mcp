import type Database from "better-sqlite3";
import { type MemoryCategory, type ImportanceLevel } from "../db.js";
import { type ProjectContext } from "./project-context.js";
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
export declare function learnMemory(db: Database.Database, context: ProjectContext, input: LearnInput): {
    id: number;
    merged: boolean;
    exact: boolean;
    filePath: string;
    category: MemoryCategory;
    contradictions: number[];
};
/** Claims are local and self-reported, not proof of identity or test execution. */
export declare function attestMemory(db: Database.Database, id: number, agent: string, evidence?: string): boolean;
//# sourceMappingURL=memory-service.d.ts.map