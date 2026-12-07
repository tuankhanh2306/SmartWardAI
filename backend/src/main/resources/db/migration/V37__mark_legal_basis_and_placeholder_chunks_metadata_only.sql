-- Normalize all ACTIVE LEGAL_BASIS chunks and 5 reference-only placeholder procedures
-- so they carry embedding = NULL and embedding_model = 'metadata_only' uniformly.
UPDATE legal_chunks
SET embedding = NULL,
    embedding_model = 'metadata_only'
WHERE status = 'ACTIVE'
  AND (
      chunk_type = 'LEGAL_BASIS'
      OR procedure_id IN (
          SELECT id FROM admin_procedures
          WHERE procedure_code IN ('TTHC-BT-05', 'TTHC-DC-01', 'TTHC-DC-02', 'TTHC-XD-01', 'TTHC-XD-02')
      )
  );
