import Database from "better-sqlite3";
import type { ProjectContext } from "../core/project-context.js";
export declare function exportMemories(db: Database.Database, context: ProjectContext): {
    format: string;
    version: number;
    records: {
        lesson: string;
        category: import("../db.js").MemoryCategory;
        filePath: string | null;
        files: string[];
        importanceLevel: "low" | "medium" | "high" | "critical";
    }[];
};
export declare function writeExport(db: Database.Database, context: ProjectContext, destination: string): number;
export declare function importMemories(db: Database.Database, context: ProjectContext, value: unknown): {
    inserted: number;
    merged: number;
};
export declare function readJsonFile(file: string): unknown;
/** Full private snapshot, not a sanitized export. SQLite's own VACUUM INTO includes committed WAL data. */
export declare function backupDatabase(db: Database.Database, destination: string): void;
/** Restore into a NEW path, avoiding live-WAL replacement and lost writes. */
export declare function restoreBackup(context: ProjectContext, source: string, destination: string): void;
export declare function auditDatabase(db: Database.Database): {
    integrity: unknown;
    foreign_key_violations: number;
    status: unknown;
    safe: unknown;
};
export declare function undoDeprecation(db: Database.Database, context: ProjectContext, id: number): boolean;
//# sourceMappingURL=admin.d.ts.map