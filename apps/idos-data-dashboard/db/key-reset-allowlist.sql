-- Profiles that may set up a new encryption key once, through the dashboard.
-- The dashboard removes a row once the profile holds its new key. Rows are added by hand.
CREATE TABLE IF NOT EXISTS key_reset_allowlist (
    user_id UUID PRIMARY KEY,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
