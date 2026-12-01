-- Persist citizen optional/emergency reporter phone per civic report so authorized UBND_INCIDENT officers
-- can view and dial the real contact number per individual report (never exposed on public endpoints).
ALTER TABLE civic_reports
    ADD COLUMN IF NOT EXISTS reporter_phone VARCHAR(32);
