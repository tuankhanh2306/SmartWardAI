CREATE TABLE officer_dossier_review_drafts (
    dossier_id BIGINT NOT NULL REFERENCES citizen_dossiers(id) ON DELETE CASCADE,
    officer_badge_id VARCHAR(128) NOT NULL,
    dossier_version BIGINT NOT NULL,
    revision BIGINT NOT NULL,
    note VARCHAR(2000) NOT NULL,
    attachment_index INTEGER,
    saved_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (dossier_id, officer_badge_id)
);
