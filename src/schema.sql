-- ============================================================
-- local-brain-mcp: Pure SQLite schema with BLOB vector storage
-- Phase 3: multi-agent provenance, validation, contradiction
-- ============================================================

-- Enable WAL mode for fast concurrent reads
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

-- ------------------------------------------------------------
-- Core memories table
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS memories (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  category           TEXT NOT NULL CHECK(category IN ('fix', 'architecture', 'convention', 'bug', 'manual')),
  content            TEXT NOT NULL,          -- full lesson / explanation
  summary            TEXT NOT NULL,          -- compact 1-2 sentence summary
  file_path          TEXT,                   -- primary relative file path (e.g. src/auth/jwt.ts)
  files              TEXT,                   -- JSON array of all associated files (e.g. ["src/auth.ts"])
  package_scope      TEXT,                   -- monorepo package prefix (e.g. packages/auth)
  commit_hash        TEXT,                   -- git commit hash when memory was stored
  git_ref            TEXT,                   -- git branch / tag at storage time
  author             TEXT,                   -- author of commit or manual entry
  branch             TEXT,                   -- active git branch
  project            TEXT,                   -- project or repository identifier
  project_id         TEXT,                   -- normalized 8-char hash of git remote / path
  agent              TEXT NOT NULL DEFAULT 'unknown', -- AI agent that stored this memory
  validated_by       TEXT,                   -- agent that last validated this memory
  validation_count   INTEGER NOT NULL DEFAULT 0, -- number of times validated/confirmed
  contradiction_flag INTEGER NOT NULL DEFAULT 0, -- 1 = active contradiction with another memory
  contradiction_ids  TEXT,                   -- JSON array of conflicting memory IDs
  importance_level   TEXT NOT NULL DEFAULT 'medium'
                         CHECK(importance_level IN ('low', 'medium', 'high', 'critical')),
  confidence         REAL NOT NULL DEFAULT 1.0, -- confidence score (0.0 to 1.0)
  importance         REAL NOT NULL DEFAULT 1.0, -- importance multiplier (0.1 to 2.0)
  quality_score      REAL NOT NULL DEFAULT 1.0, -- computed heuristic quality score
  status             TEXT NOT NULL DEFAULT 'active'
                         CHECK(status IN ('active', 'stale', 'deprecated')),
  source             TEXT DEFAULT 'git-ingest'
                         CHECK(source IN ('git-ingest', 'manual', 'session')),
  superseded_by      INTEGER REFERENCES memories(id) ON DELETE SET NULL,
  supersedes_id      INTEGER REFERENCES memories(id) ON DELETE SET NULL,
  last_validated     DATETIME DEFAULT CURRENT_TIMESTAMP,
  token_count        INTEGER DEFAULT 0,      -- pre-computed token count of summary
  embedding          BLOB,                   -- Float32Array stored as raw binary BLOB (384 floats)
  created_at         DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at         DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Indexing for fast queries
CREATE INDEX IF NOT EXISTS idx_memories_status        ON memories(status);
CREATE INDEX IF NOT EXISTS idx_memories_file_path     ON memories(file_path);
CREATE INDEX IF NOT EXISTS idx_memories_package       ON memories(package_scope);
CREATE INDEX IF NOT EXISTS idx_memories_category      ON memories(category);
CREATE INDEX IF NOT EXISTS idx_memories_commit        ON memories(commit_hash);
CREATE INDEX IF NOT EXISTS idx_memories_superseded_by ON memories(superseded_by);
CREATE INDEX IF NOT EXISTS idx_memories_branch        ON memories(branch);
CREATE INDEX IF NOT EXISTS idx_memories_project       ON memories(project);
CREATE INDEX IF NOT EXISTS idx_memories_project_id    ON memories(project_id);
CREATE INDEX IF NOT EXISTS idx_memories_agent         ON memories(agent);
CREATE INDEX IF NOT EXISTS idx_memories_contradiction ON memories(contradiction_flag);

-- Trigger to auto-update updated_at
CREATE TRIGGER IF NOT EXISTS memories_updated_at
  AFTER UPDATE ON memories
  BEGIN
    UPDATE memories SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
  END;

-- ------------------------------------------------------------
-- Stale file tracking
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS file_snapshots (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  file_path     TEXT NOT NULL UNIQUE,
  commit_hash   TEXT NOT NULL,
  line_count    INTEGER DEFAULT 0,
  updated_at    DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_snapshots_file ON file_snapshots(file_path);

-- ------------------------------------------------------------
-- Ingestion log
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ingested_commits (
  commit_hash   TEXT PRIMARY KEY,
  ingested_at   DATETIME DEFAULT CURRENT_TIMESTAMP,
  memory_count  INTEGER DEFAULT 0
);

-- v2 foundation: branch-scoped ingestion, database ownership, evidence and metadata-only events.
CREATE TABLE IF NOT EXISTS brain_owner (
  id INTEGER PRIMARY KEY CHECK(id = 1),
  identity TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS branch_ingested_commits (
  branch TEXT NOT NULL,
  commit_hash TEXT NOT NULL,
  memory_count INTEGER NOT NULL,
  PRIMARY KEY(branch, commit_hash)
);
CREATE TABLE IF NOT EXISTS memory_validations (
  memory_id INTEGER NOT NULL REFERENCES memories(id) ON DELETE CASCADE,
  agent TEXT NOT NULL,
  evidence TEXT NOT NULL,
  PRIMARY KEY(memory_id, agent, evidence)
);
CREATE TABLE IF NOT EXISTS memory_security_events (
  id INTEGER PRIMARY KEY,
  source TEXT NOT NULL,
  event TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- v3: versioned session checkpoints and reversible soft-deprecation journal.
CREATE TABLE IF NOT EXISTS brain_sessions (
  id TEXT NOT NULL, revision INTEGER NOT NULL, branch TEXT NOT NULL, commit_hash TEXT,
  agent TEXT NOT NULL, title TEXT NOT NULL, payload TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(id, revision)
);
CREATE INDEX IF NOT EXISTS idx_brain_sessions_branch ON brain_sessions(branch,id,revision);
CREATE TABLE IF NOT EXISTS brain_undo (
  id INTEGER PRIMARY KEY, memory_id INTEGER NOT NULL REFERENCES memories(id) ON DELETE CASCADE,
  previous_status TEXT NOT NULL, applied_at TEXT NOT NULL, consumed INTEGER NOT NULL DEFAULT 0
);
-- The FTS5 index and synchronization triggers are created by src/retrieval/fts-index.ts.
