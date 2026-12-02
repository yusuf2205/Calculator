CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT,
  username TEXT,
  photo TEXT,
  created INTEGER
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE TABLE IF NOT EXISTS kv (
  user_id TEXT NOT NULL,
  k TEXT NOT NULL,
  v TEXT,
  t INTEGER NOT NULL,
  u INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, k)
);
CREATE INDEX IF NOT EXISTS idx_kv_updated ON kv(user_id, u);
CREATE TABLE IF NOT EXISTS logins (
  token TEXT PRIMARY KEY,
  created INTEGER NOT NULL,
  status TEXT NOT NULL,
  user_id TEXT,
  device TEXT,
  country TEXT
);
CREATE TABLE IF NOT EXISTS shares (
  id TEXT PRIMARY KEY,
  doc TEXT NOT NULL,
  created INTEGER NOT NULL,
  ip TEXT
);
CREATE INDEX IF NOT EXISTS idx_shares_ip ON shares(ip, created);
CREATE TABLE IF NOT EXISTS catalog (
  id TEXT PRIMARY KEY,
  price REAL,
  hidden INTEGER NOT NULL DEFAULT 0,
  custom TEXT,
  updated INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS hits (
  day TEXT NOT NULL,
  k TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, k)
);
CREATE TABLE IF NOT EXISTS meta (
  k TEXT PRIMARY KEY,
  v TEXT
);
CREATE TABLE IF NOT EXISTS leads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  share TEXT NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  msg TEXT,
  created INTEGER NOT NULL,
  done INTEGER NOT NULL DEFAULT 0,
  ip TEXT
);
CREATE INDEX IF NOT EXISTS idx_leads_ip ON leads(ip, created);
