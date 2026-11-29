-- TASK-062: Same-ward desk-level authorization scope (TTPVHCC_DOSSIER vs UBND_INCIDENT vs ALL_DESKS)
ALTER TABLE officers
    ADD COLUMN IF NOT EXISTS desk_scope VARCHAR(32) NOT NULL DEFAULT 'ALL_DESKS';

UPDATE officers
SET desk_scope = 'TTPVHCC_DOSSIER'
WHERE UPPER(badge_id) = 'CC-AG-8942';

UPDATE officers
SET desk_scope = 'UBND_INCIDENT'
WHERE UPPER(badge_id) = 'CC-AG-1001';

UPDATE officers
SET desk_scope = 'ADMIN_READONLY'
WHERE UPPER(role) = 'ADMIN';
