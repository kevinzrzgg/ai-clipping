-- Checkout recovery (owner request orq_r1yqgmxglt): a checkout may be reminded
-- once about its own expiry, only when its row proves expired + never paid +
-- explicitly consented. Aggregate click counts are never proof of who
-- abandoned, so every fact lives on the pay_orders row:
-- expires_at: when the provider checkout session stops working (set at start,
--   the same 1800 s expiresInSeconds gives the session). Rows written before
--   this feature keep NULL, so historical totals can never qualify.
-- reminder_consent: 1 only when the buyer checked the consent box before the
--   checkout started (the checkout route's ?remind=1); never inferred from a
--   visit or a buy click.
-- reminder_sent_at: set exactly once when the single reminder was sent.
ALTER TABLE pay_orders ADD COLUMN expires_at TEXT;
ALTER TABLE pay_orders ADD COLUMN reminder_consent INTEGER NOT NULL DEFAULT 0;
ALTER TABLE pay_orders ADD COLUMN reminder_sent_at TEXT;
