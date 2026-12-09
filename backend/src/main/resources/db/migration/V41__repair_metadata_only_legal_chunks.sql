-- Repair metadata-only rows written by manual or asynchronous vector reindexing.
UPDATE legal_chunks
SET embedding = NULL,
    embedding_model = 'metadata_only'
WHERE status = 'ACTIVE'
  AND (embedding IS NOT NULL OR embedding_model IS DISTINCT FROM 'metadata_only')
  AND (
      UPPER(TRIM(chunk_type)) = 'LEGAL_BASIS'
      OR procedure_id IN (
          SELECT id FROM admin_procedures
          WHERE procedure_code IN ('TTHC-BT-05', 'TTHC-DC-01', 'TTHC-DC-02', 'TTHC-XD-01', 'TTHC-XD-02')
      )
  );
