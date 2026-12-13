-- Online-office style append-only delta operations log (Cloudflare D1)
CREATE TABLE IF NOT EXISTS room_ops (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  room_code TEXT NOT NULL,
  op_id TEXT NOT NULL,
  client_id TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  payload_json TEXT,
  ts INTEGER NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_room_ops_unique ON room_ops(room_code, op_id);
CREATE INDEX IF NOT EXISTS idx_room_ops_room_seq ON room_ops(room_code, seq);
