-- Pack minutes never expire: one column for the allowance bought, one for what
-- is spent from it. The monthly plan window (minutes_used) keeps resetting;
-- pack columns are never reset.
ALTER TABLE accounts ADD COLUMN pack_minutes INTEGER NOT NULL DEFAULT 0;
ALTER TABLE accounts ADD COLUMN pack_minutes_used INTEGER NOT NULL DEFAULT 0;
