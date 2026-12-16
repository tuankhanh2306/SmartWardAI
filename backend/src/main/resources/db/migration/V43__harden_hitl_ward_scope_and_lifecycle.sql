-- Prompt 4 (Mục A): Harden HITL queue with ward isolation, procedure code tracking,
-- authenticated officer audit columns, and optimistic locking version.

ALTER TABLE hitl_gray_zone_queue
    ADD COLUMN IF NOT EXISTS ward_code VARCHAR(64),
    ADD COLUMN IF NOT EXISTS candidate_procedure_code VARCHAR(64),
    ADD COLUMN IF NOT EXISTS resolved_by_badge_id VARCHAR(64),
    ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS version BIGINT NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_hitl_queue_ward_status
    ON hitl_gray_zone_queue(ward_code, status);

-- Backfill ward_code only for exact ward_registry matches; ambiguous/legacy rows remain NULL (fail-closed).
UPDATE hitl_gray_zone_queue h
SET ward_code = w.ward_code
FROM ward_registry w
WHERE h.ward_code IS NULL
  AND (
      LOWER(TRIM(h.ward_name)) = LOWER(TRIM(w.name))
      OR LOWER(TRIM(h.ward_name)) = LOWER('UBND ' || TRIM(w.name) || ', ' || TRIM(w.province))
  );
