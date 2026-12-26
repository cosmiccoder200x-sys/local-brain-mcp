import type Database from "better-sqlite3";
/** External content index; SQLite triggers keep it transactionally synchronized. */
export declare function ensureFtsIndex(db: Database.Database): void;
/** Build a literal OR expression; user text never becomes FTS query syntax. */
export declare function lexicalExpression(query: string): string;
export declare function lexicalRanks(db: Database.Database, query: string, eligible: Set<number>): Map<number, number>;
//# sourceMappingURL=fts-index.d.ts.map