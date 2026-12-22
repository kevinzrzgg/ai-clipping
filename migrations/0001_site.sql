-- AI Clipping's tables. contact_messages: what visitors write from /contact/
-- pay_orders: each checkout this project started, before the buyer is sent away
-- pay_events: webhook events already applied, so a retry grants nothing twice
-- accounts / sessions: Google sign-in
CREATE TABLE IF NOT EXISTS contact_messages (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  email TEXT NOT NULL,
  name TEXT,
  subject TEXT,
  message TEXT NOT NULL,
  page TEXT,
  status TEXT NOT NULL DEFAULT 'new'
);
CREATE TABLE IF NOT EXISTS pay_orders (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  project_id TEXT NOT NULL,
  mode TEXT NOT NULL,
  store_id TEXT,
  provider TEXT NOT NULL,
  checkout_id TEXT,
  order_id TEXT,
  account_id TEXT,
  session_id TEXT,
  tier_id TEXT NOT NULL,
  period TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'usd',
  status TEXT NOT NULL DEFAULT 'pending'
);
CREATE UNIQUE INDEX IF NOT EXISTS pay_orders_checkout ON pay_orders (provider, mode, checkout_id);
CREATE TABLE IF NOT EXISTS pay_events (
  id TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  email TEXT NOT NULL,
  name TEXT,
  picture TEXT,
  plan TEXT NOT NULL DEFAULT 'free',
  subscription INTEGER NOT NULL DEFAULT 0,
  period TEXT NOT NULL DEFAULT 'monthly',
  plan_paid_at TEXT,
  plan_renews_at TEXT,
  minutes_used_window_start TEXT,
  minutes_used INTEGER NOT NULL DEFAULT 0,
  provider_customer_id TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS accounts_email ON accounts (email);
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_account ON sessions (account_id);
