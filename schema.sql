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
CREATE TABLE IF NOT EXISTS views (
  share TEXT PRIMARY KEY,
  n INTEGER NOT NULL DEFAULT 0,
  first INTEGER NOT NULL,
  last INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS stock (
  id TEXT PRIMARY KEY,
  s INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS qr_links (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  title TEXT,
  url TEXT NOT NULL,
  off INTEGER NOT NULL DEFAULT 0,
  n INTEGER NOT NULL DEFAULT 0,
  created INTEGER NOT NULL,
  last INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_qr_user ON qr_links(user_id);
CREATE TABLE IF NOT EXISTS qr_days (
  id TEXT NOT NULL,
  day TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (id, day)
);
CREATE TABLE IF NOT EXISTS ai_usage (
  day TEXT NOT NULL,
  user_id TEXT NOT NULL,
  model TEXT NOT NULL,
  big INTEGER NOT NULL DEFAULT 0,
  n INTEGER NOT NULL DEFAULT 0,
  tin INTEGER NOT NULL DEFAULT 0,
  tout INTEGER NOT NULL DEFAULT 0,
  cw INTEGER NOT NULL DEFAULT 0,
  cr INTEGER NOT NULL DEFAULT 0,
  ws INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, user_id, model, big)
);
CREATE TABLE IF NOT EXISTS feedback (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT,
  who TEXT,
  kind TEXT NOT NULL,
  text TEXT NOT NULL,
  contact TEXT,
  page TEXT,
  lang TEXT,
  device TEXT,
  created INTEGER NOT NULL,
  done INTEGER NOT NULL DEFAULT 0,
  ip TEXT
);
CREATE INDEX IF NOT EXISTS idx_feedback_ip ON feedback(ip, created);
CREATE TABLE IF NOT EXISTS replies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  share TEXT NOT NULL,
  answer TEXT NOT NULL,
  name TEXT,
  msg TEXT,
  created INTEGER NOT NULL,
  ip TEXT
);
CREATE INDEX IF NOT EXISTS idx_replies_share ON replies(share, created);
CREATE INDEX IF NOT EXISTS idx_replies_ip ON replies(ip, created);
-- ошибки приложения: одинаковые складываются в одну строку; без IP и идентификаторов
CREATE TABLE IF NOT EXISTS errors (
  id TEXT PRIMARY KEY,
  msg TEXT NOT NULL,
  src TEXT,
  route TEXT,
  ver TEXT,
  dev TEXT,
  n INTEGER NOT NULL DEFAULT 1,
  first INTEGER NOT NULL,
  last INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_errors_last ON errors(last);
