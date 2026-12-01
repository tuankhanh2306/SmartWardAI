-- TASK-080: Bind Expo push tokens to on-duty UBND incident desk officers by ward & desk_scope.
ALTER TABLE notification_device_tokens
    ADD COLUMN IF NOT EXISTS officer_badge_id VARCHAR(64),
    ADD COLUMN IF NOT EXISTS desk_scope VARCHAR(32),
    ADD COLUMN IF NOT EXISTS on_duty BOOLEAN NOT NULL DEFAULT TRUE;

CREATE INDEX IF NOT EXISTS idx_push_tokens_officer_urgent
    ON notification_device_tokens (ward_code, desk_scope, on_duty, active)
    WHERE officer_badge_id IS NOT NULL;
