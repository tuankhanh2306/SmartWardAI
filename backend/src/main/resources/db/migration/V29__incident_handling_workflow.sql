-- UBND Incident Handling Workflow & External Contact Confirmation (Pothole/Accident Demo Milestone)
ALTER TABLE issue_clusters
    ADD COLUMN IF NOT EXISTS assigned_unit VARCHAR(200),
    ADD COLUMN IF NOT EXISTS assigned_by_badge VARCHAR(64),
    ADD COLUMN IF NOT EXISTS assigned_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS resolution_note TEXT,
    ADD COLUMN IF NOT EXISTS external_contact_agency VARCHAR(200),
    ADD COLUMN IF NOT EXISTS external_contact_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS external_contact_note TEXT,
    ADD COLUMN IF NOT EXISTS handling_history JSONB NOT NULL DEFAULT '[]'::jsonb;
