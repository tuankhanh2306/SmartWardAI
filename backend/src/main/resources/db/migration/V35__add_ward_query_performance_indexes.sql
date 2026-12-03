-- V35: Composite indexes for ward-scoped officer dashboards (Option A Production Hardening)
-- Eliminates full-table scans across 102 wards for issue_clusters and citizen_dossiers.

CREATE INDEX IF NOT EXISTS idx_issue_clusters_ward_status_reported
    ON issue_clusters (ward_code, status, last_reported_at DESC);

CREATE INDEX IF NOT EXISTS idx_citizen_dossiers_ward_status_created
    ON citizen_dossiers (ward_code, status, created_at DESC);
