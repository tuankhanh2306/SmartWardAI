-- Bind Zero-Trust Vault documents to their owning dossier & administrative ward
-- Enables pre-consumption desk + ward authorization checks in ZeroTrustVaultService

ALTER TABLE vault_documents
    ADD COLUMN IF NOT EXISTS dossier_code VARCHAR(64),
    ADD COLUMN IF NOT EXISTS ward_code VARCHAR(64);

CREATE INDEX IF NOT EXISTS idx_vault_documents_dossier_code
    ON vault_documents(dossier_code);

CREATE INDEX IF NOT EXISTS idx_vault_documents_ward_code
    ON vault_documents(ward_code);

-- Best-effort idempotent backfill for existing linked dossier documents (supports DOC_* and OTT_* refs)
UPDATE vault_documents vd
SET dossier_code = matched.dossier_code,
    ward_code = matched.ward_code
FROM (
    SELECT vd_inner.id AS vault_id,
           MIN(cd.dossier_code) AS dossier_code,
           MIN(cd.ward_code) AS ward_code
    FROM vault_documents vd_inner
    JOIN citizen_dossiers cd
      ON cd.vault_doc_ids IS NOT NULL
     AND jsonb_typeof(cd.vault_doc_ids) = 'array'
     AND EXISTS (
         SELECT 1
         FROM jsonb_array_elements_text(
             CASE WHEN jsonb_typeof(cd.vault_doc_ids) = 'array' THEN cd.vault_doc_ids ELSE '[]'::jsonb END
         ) AS elem(ref)
         WHERE elem.ref = vd_inner.document_code
            OR encode(sha256(convert_to(elem.ref, 'UTF8')), 'hex') = vd_inner.one_time_token
     )
    GROUP BY vd_inner.id
    HAVING COUNT(DISTINCT cd.ward_code) = 1
) matched
WHERE vd.id = matched.vault_id
  AND (vd.ward_code IS NULL OR vd.dossier_code IS NULL);
