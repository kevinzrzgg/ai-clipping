-- 0002: events, contact storage (owner inbox shape), OAuth state rows, contact rate limit.
-- shipsite_events: the site's own event record; Studio reads production's table.
CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT NOT NULL DEFAULT '/',
  props TEXT NOT NULL DEFAULT '{}',
  occurred_at TEXT NOT NULL,
  sid TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_shipsite_events_occurred ON shipsite_events (occurred_at);
CREATE INDEX IF NOT EXISTS idx_shipsite_events_name ON shipsite_events (name, occurred_at);

-- Contact messages in the shape the owner's Studio inbox reads: id msg_ + 16 lowercase hex.
CREATE TABLE IF NOT EXISTS shipsite_contact_messages (
  id TEXT PRIMARY KEY,
  path TEXT NOT NULL DEFAULT '',
  payload TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);

-- OAuth sign-in states: one row per start, bound to a browser proof (nonce cookie),
-- expired after 600 s, consumed atomically before the code exchange.
CREATE TABLE IF NOT EXISTS auth_states (
  state TEXT PRIMARY KEY,
  nonce TEXT NOT NULL,
  return_to TEXT NOT NULL DEFAULT '/',
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_auth_states_expires ON auth_states (expires_at);

-- Contact rate limit: at most 5 messages per IP per rolling hour.
CREATE TABLE IF NOT EXISTS contact_rate (
  ip TEXT NOT NULL,
  at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_contact_rate_ip ON contact_rate (ip, at);
