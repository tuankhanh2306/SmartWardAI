-- TASK-073 & TASK-074: Individual officer assignment, multi-call external contact log,
-- internal vs citizen feedback, reopen/return-to-queue workflow, and optimistic concurrency version.
ALTER TABLE issue_clusters
    ADD COLUMN IF NOT EXISTS version BIGINT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS assigned_to_officer VARCHAR(160),
    ADD COLUMN IF NOT EXISTS assignment_task TEXT,
    ADD COLUMN IF NOT EXISTS external_contacts JSONB NOT NULL DEFAULT '[]'::jsonb;
