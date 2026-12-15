CREATE TABLE IF NOT EXISTS nara_mcp_subscriptions (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  conversation_ref TEXT NOT NULL,
  callback_url TEXT NOT NULL,
  signing_key TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS nara_mcp_subscriptions_lookup
  ON nara_mcp_subscriptions(conversation_ref, expires_at);

CREATE TABLE IF NOT EXISTS nara_mcp_deliveries (
  subscription_id TEXT NOT NULL,
  message_ref TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  next_at INTEGER NOT NULL DEFAULT 0,
  delivered_at INTEGER,
  PRIMARY KEY (subscription_id, message_ref)
);

CREATE TABLE IF NOT EXISTS nara_mcp_processing_recovery (
  message_ref TEXT PRIMARY KEY,
  subscription_id TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  next_at INTEGER NOT NULL DEFAULT 0,
  delivered_at INTEGER
);

CREATE TRIGGER IF NOT EXISTS nara_mcp_enqueue_case
AFTER INSERT ON nara_test_cases
WHEN NEW.status = 'pending'
BEGIN
  INSERT OR IGNORE INTO nara_mcp_deliveries (subscription_id, message_ref)
    SELECT s.id, NEW.message_ref
      FROM nara_mcp_subscriptions s
      JOIN nara_test_authorization a ON a.conversation_ref = s.conversation_ref
      JOIN nara_control control ON control.id = 1 AND control.mode = 'homologacao'
     WHERE s.conversation_ref = NEW.conversation_ref
       AND min(NEW.expires_at, s.expires_at, a.expires_at) > unixepoch();
END;
