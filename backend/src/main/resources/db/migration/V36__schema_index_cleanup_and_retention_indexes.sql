-- V36: PostgreSQL index hygiene & retention query optimization (Option B Phase 2)
-- 1. Drop redundant btree indexes that duplicate PostgreSQL's implicit UNIQUE constraints.
-- 2. Add missing lookup & retention cleanup indexes for DataRetentionCleanupWorker and status queries.

DROP INDEX IF EXISTS idx_admin_procedures_code;
DROP INDEX IF EXISTS idx_citizen_dossiers_code;
DROP INDEX IF EXISTS idx_vault_documents_token;

CREATE INDEX IF NOT EXISTS idx_civic_reports_status
    ON civic_reports (status);

CREATE INDEX IF NOT EXISTS idx_citizen_dossiers_appointment_code
    ON citizen_dossiers (appointment_code)
    WHERE appointment_code IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_agent_traces_created_at
    ON agent_traces (created_at);

CREATE INDEX IF NOT EXISTS idx_notification_delivery_logs_created_at
    ON notification_delivery_logs (created_at);
