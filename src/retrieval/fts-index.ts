import type Database from "better-sqlite3";

const prepared = new WeakSet<Database.Database>();

/** External content index; SQLite triggers keep it transactionally synchronized. */
export function ensureFtsIndex(db: Database.Database): void {
  if (prepared.has(db)) return;
  db.transaction(() => {
    const exists = db
      .prepare("SELECT 1 FROM sqlite_master WHERE name = 'memory_fts'")
      .get();
    db.exec(`
      CREATE VIRTUAL TABLE IF NOT EXISTS memory_fts USING fts5(
        content, summary, file_path, files, content='memories', content_rowid='id',
        tokenize='unicode61'
      );
      CREATE TRIGGER IF NOT EXISTS brain_fts_insert AFTER INSERT ON memories BEGIN
        INSERT INTO memory_fts(rowid, content, summary, file_path, files)
        VALUES (new.id, new.content, new.summary, new.file_path, new.files);
      END;
      CREATE TRIGGER IF NOT EXISTS brain_fts_delete AFTER DELETE ON memories BEGIN
        INSERT INTO memory_fts(memory_fts,rowid,content,summary,file_path,files)
        VALUES ('delete',old.id,old.content,old.summary,old.file_path,old.files);
      END;
      CREATE TRIGGER IF NOT EXISTS brain_fts_update AFTER UPDATE OF content,summary,file_path,files ON memories BEGIN
        INSERT INTO memory_fts(memory_fts,rowid,content,summary,file_path,files)
        VALUES ('delete',old.id,old.content,old.summary,old.file_path,old.files);
        INSERT INTO memory_fts(rowid,content,summary,file_path,files)
        VALUES (new.id,new.content,new.summary,new.file_path,new.files);
      END;
    `);
    if (!exists)
      db.exec("INSERT INTO memory_fts(memory_fts) VALUES ('rebuild')");
  }).immediate();
  prepared.add(db);
}

/** Build a literal OR expression; user text never becomes FTS query syntax. */
export function lexicalExpression(query: string): string {
  const tokens = [
    ...new Set(query.toLowerCase().match(/[\p{L}\p{N}_]+/gu) ?? []),
  ]
    .filter((t) => t.length > 1)
    .slice(0, 32);
  return tokens.map((token) => '"' + token + '"').join(" OR ");
}

export function lexicalRanks(
  db: Database.Database,
  query: string,
  eligible: Set<number>,
): Map<number, number> {
  const expression = lexicalExpression(query);
  const ranks = new Map<number, number>();
  if (!expression || !eligible.size) return ranks;
  ensureFtsIndex(db);
  const matches = db
    .prepare(
      "SELECT rowid AS id, bm25(memory_fts, 2.0, 1.0, 3.0, 1.5) AS score FROM memory_fts WHERE memory_fts MATCH ? ORDER BY score, rowid",
    )
    .iterate(expression) as Iterable<{ id: number; score: number }>;
  for (const row of matches) {
    if (eligible.has(row.id)) ranks.set(row.id, ranks.size + 1);
    if (ranks.size >= 100) break;
  }
  return ranks;
}
