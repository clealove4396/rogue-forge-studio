-- RogueForge Studio Collaborative Rooms & Presence Schema (Cloudflare D1)
CREATE TABLE IF NOT EXISTS rooms (
  code TEXT PRIMARY KEY,
  passcode_hash TEXT,
  project_json TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rooms_updated ON rooms(updated_at);

CREATE TABLE IF NOT EXISTS room_presence (
  room_code TEXT NOT NULL,
  client_id TEXT NOT NULL,
  last_seen INTEGER NOT NULL,
  PRIMARY KEY (room_code, client_id)
);

CREATE INDEX IF NOT EXISTS idx_presence_seen ON room_presence(room_code, last_seen);
