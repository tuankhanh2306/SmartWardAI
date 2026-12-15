-- Fix structural paste error in TTHC-CR-03 (Đăng ký tạm trú):
-- V27 accidentally pasted the fee schedule into processing_time / "Thời hạn giải quyết:".
-- Keep admin_procedures.fee untouched; repair processing_time and the duration section only.

UPDATE admin_procedures
SET processing_time = '03 ngày làm việc kể từ ngày nhận được hồ sơ đầy đủ và hợp lệ (Điều 28 Luật Cư trú 68/2020/QH14; Cổng DVCQG mã 1.116789)',
    updated_at = CURRENT_TIMESTAMP
WHERE procedure_code = 'TTHC-CR-03'
  AND (processing_time LIKE '%15.000%' OR processing_time LIKE '%7.000%');

UPDATE procedure_versions pv
SET content = jsonb_set(
        pv.content,
        '{thoi_han_le_phi}',
        to_jsonb(
            'Thời hạn giải quyết: 03 ngày làm việc kể từ ngày nhận được hồ sơ đầy đủ và hợp lệ (Điều 28 Luật Cư trú 68/2020/QH14; Cổng DVCQG mã 1.116789). Mức phí/lệ phí: '
            || COALESCE(ap.fee, '')
        ),
        true
    )
FROM admin_procedures ap
WHERE pv.procedure_id = ap.id
  AND ap.procedure_code = 'TTHC-CR-03'
  AND (
      pv.content->>'thoi_han_le_phi' LIKE '%15.000%'
      OR pv.content->>'thoi_han_le_phi' LIKE '%Không thu lệ phí.. Mức phí/lệ phí:%'
  );

UPDATE legal_chunks lc
SET content = regexp_replace(
        lc.content,
        'Thời hạn giải quyết:.*?Mức phí/lệ phí:',
        'Thời hạn giải quyết: 03 ngày làm việc kể từ ngày nhận được hồ sơ đầy đủ và hợp lệ (Điều 28 Luật Cư trú 68/2020/QH14; Cổng DVCQG mã 1.116789). Mức phí/lệ phí:',
        's'
    )
FROM admin_procedures ap
WHERE lc.procedure_id = ap.id
  AND ap.procedure_code = 'TTHC-CR-03'
  AND UPPER(TRIM(lc.chunk_type)) = 'OVERVIEW'
  AND lc.content LIKE '%Thời hạn giải quyết:%'
  AND lc.content LIKE '%15.000%';
