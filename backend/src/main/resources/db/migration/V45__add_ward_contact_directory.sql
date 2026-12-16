CREATE TABLE ward_contact_directory (
    ward_code VARCHAR(64) NOT NULL REFERENCES ward_registry(ward_code),
    category VARCHAR(12) NOT NULL CHECK (category IN ('MEDICAL', 'POLICE', 'RESCUE')),
    draft JSONB NOT NULL,
    published JSONB,
    published_at TIMESTAMPTZ,
    revision BIGINT NOT NULL,
    PRIMARY KEY (ward_code, category)
);
CREATE TABLE ward_contact_revisions (
    ward_code VARCHAR(64) NOT NULL,
    category VARCHAR(12) NOT NULL,
    revision BIGINT NOT NULL,
    officer_badge_id VARCHAR(128) NOT NULL,
    action VARCHAR(12) NOT NULL,
    snapshot JSONB NOT NULL,
    changed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (ward_code, category, revision)
);
