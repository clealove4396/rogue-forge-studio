CREATE TABLE IF NOT EXISTS rooms (
  code TEXT PRIMARY KEY,
  passcode_hash TEXT,
  project_json TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
