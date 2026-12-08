-- Assign each Rạch Giá desk to a separate account without changing existing PINs.
UPDATE officers
SET desk_scope = 'TTPVHCC_DOSSIER',
    full_name = CASE
        WHEN full_name = 'Cán bộ Một Cửa — Phường Rạch Giá' THEN 'Cán bộ TTPVHCC — Phường Rạch Giá'
        ELSE full_name
    END,
    updated_at = CURRENT_TIMESTAMP
WHERE badge_id = 'CB-AG_P_RACHGIA'
  AND ward_code = 'AG_P_RACHGIA'
  AND role = 'OFFICER'
  AND desk_scope = 'ALL_DESKS';

-- The incident account cannot authenticate until an administrator issues its one-time PIN.
INSERT INTO officers (badge_id, full_name, ward_code, role, desk_scope, password_hash, must_change_pin, active)
VALUES (
    'UB-AG_P_RACHGIA',
    'Cán bộ phản ánh UBND — Phường Rạch Giá',
    'AG_P_RACHGIA',
    'OFFICER',
    'UBND_INCIDENT',
    'REVOKED_COMPROMISED_SEED',
    TRUE,
    TRUE
)
ON CONFLICT (badge_id) DO NOTHING;
