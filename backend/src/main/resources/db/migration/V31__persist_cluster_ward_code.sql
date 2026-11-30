-- Persist ward_code directly on issue_clusters so cross-ward/manual-selected reports never lose their target UBND ward after reload
ALTER TABLE issue_clusters
    ADD COLUMN IF NOT EXISTS ward_code VARCHAR(64);

CREATE INDEX IF NOT EXISTS idx_issue_clusters_ward_code ON issue_clusters(ward_code);

-- Backfill existing clusters whose reports carry photo_keys prefixed with "<WARD_CODE>__..."
UPDATE issue_clusters c
SET ward_code = sub.extracted_ward
FROM (
    SELECT DISTINCT ON (r.cluster_id)
           r.cluster_id,
           split_part(r.photo_keys->>0, '__', 1) AS extracted_ward
    FROM civic_reports r
    WHERE r.cluster_id IS NOT NULL
      AND jsonb_array_length(COALESCE(r.photo_keys, '[]'::jsonb)) > 0
      AND position('__' in (r.photo_keys->>0)) > 1
    ORDER BY r.cluster_id, r.submitted_at DESC
) sub
WHERE c.id = sub.cluster_id
  AND (c.ward_code IS NULL OR btrim(c.ward_code) = '');
