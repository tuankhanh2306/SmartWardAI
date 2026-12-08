-- SmartWard AI - Database Migration V39 (Step 2 / OFC-07):
-- Seed dedicated authorized fixture officer PGD-AG_DK_KIENHAI for Đặc khu Kiên Hải
-- holding verified job_title matching QĐ 989/QĐ-UBND ('Phó Giám đốc Trung tâm Phục vụ hành chính công'),
-- while keeping CB-AG_DK_KIENHAI (job_title = NULL) intact as the negative control without delegation title.
-- Password hash matches dev fixture PIN in V20/V22 (SmartWardDev2026!).

INSERT INTO officers (
    badge_id,
    full_name,
    ward_code,
    role,
    desk_scope,
    job_title,
    password_hash,
    must_change_pin,
    failed_attempts,
    locked_until,
    pin_expires_at,
    active
)
VALUES (
    'PGD-AG_DK_KIENHAI',
    'Phó Giám đốc TTPVHCC — Đặc khu Kiên Hải (QĐ 989/QĐ-UBND)',
    'AG_DK_KIENHAI',
    'OFFICER',
    'TTPVHCC_DOSSIER',
    'Phó Giám đốc Trung tâm Phục vụ hành chính công',
    '$2a$12$fjueEMUz8LUaz.GvpWzB8eUq3DNhk.C1QScHkKuoouQAJvbx4uy1O',
    FALSE,
    0,
    NULL,
    NULL,
    TRUE
)
ON CONFLICT (badge_id) DO NOTHING;
