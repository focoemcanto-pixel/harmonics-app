CREATE TABLE IF NOT EXISTS nara_contract_changes (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  intake_ref TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK (revision > 0),
  status TEXT NOT NULL CHECK (status IN ('pending','approved','rejected','executing','completed','review_required')),
  expires_at INTEGER NOT NULL,
  record_json TEXT NOT NULL CHECK (json_valid(record_json)),
  UNIQUE (workspace_id, intake_ref)
);
CREATE INDEX IF NOT EXISTS nara_contract_changes_dashboard
  ON nara_contract_changes (workspace_id, status, expires_at);
