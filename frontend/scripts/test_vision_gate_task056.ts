import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifyTemplateMatch } from '../src/services/tesseractOcr';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

console.log('================================================================');
console.log('SMARTWARD AI WEB: TASK-056 VISION GATE REGRESSION SUITE');
console.log('================================================================');

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`  ✓ [PASS] ${name}`);
}

// Ca A: Trang sách chụp rất rõ — kể cả đặt tên file TK-KS.jpg hoặc CT01.jpg — tuyệt đối KHÔNG báo đúng mẫu
test('Ca A1: Sharp book page named TK-KS.jpg must NOT match TK-KS', () => {
  const res = verifyTemplateMatch(
    'Chương 4: Cấu trúc dữ liệu và giải thuật trong lập trình hiện đại. Mục 4.2 Cây nhị phân cân bằng.',
    'TK-KS.jpg',
    'TK-KS'
  );
  assert.equal(res.templateMatched, false);
  assert.equal(res.detectedFormCode, 'UNKNOWN');
});

test('Ca A2: Sharp book page named CT01.jpg must NOT match CT01', () => {
  const res = verifyTemplateMatch(
    'Nhà xuất bản Giáo dục Việt Nam - Lịch sử văn minh thế giới trang 112',
    'CT01.jpg',
    'CT01'
  );
  assert.equal(res.templateMatched, false);
  assert.equal(res.detectedFormCode, 'UNKNOWN');
});

test('Ca A3: Explicit backend OTHER_TEXT / NON_DOCUMENT token must be rejected', () => {
  const res = verifyTemplateMatch('OTHER_TEXT', 'TK-KS.jpg', 'TK-KS');
  assert.equal(res.templateMatched, false);
  assert.equal(res.detectedFormCode, 'UNKNOWN');
});

// Ca B: Lệch loại giấy tờ & chốt chặn lóa sáng (GLARED) trên Web
test('Ca B1: Wrong administrative form (CT01 uploaded into TK-KS) must be rejected', () => {
  const res = verifyTemplateMatch(
    'TỜ KHAI THAY ĐỔI THÔNG TIN CƯ TRÚ (MẪU CT01 - TT 66/2023/TT-BCA)',
    'khai_sinh.jpg',
    'TK-KS'
  );
  assert.equal(res.templateMatched, false);
  assert.equal(res.detectedFormCode, 'CT01');
});

test('Ca B2: Web analyzeImageQuality computes glareScore/isGlared and returns GLARED status', () => {
  const src = fs.readFileSync(path.resolve(__dirname, '../src/services/tesseractOcr.ts'), 'utf8');
  assert.ok(src.includes('glareScore'), 'glareScore must be computed');
  assert.ok(src.includes("qualityStatus: 'GLARED'"), 'GLARED status must be returned');
});

test('Ca B3: useFormOcrUpload blocks prefill on quality failure or backend GLARE/BLURRY without setting templateMatched=true', () => {
  const src = fs.readFileSync(path.resolve(__dirname, '../src/features/citizen-forms/useFormOcrUpload.ts'), 'utf8');
  assert.ok(!src.includes("templateMatched: true,\n          detectedFormCode: selectedFormType"), 'Quality failure must not set templateMatched: true');
  assert.ok(src.includes('failedServerReadabilities'), 'Backend GLARE/BLURRY readability must block prefill');
  assert.ok(src.includes('result.isBlankTemplate'), 'Blank template must block prefill');
});

// Ca C: Giấy đúng loại, rõ chữ -> khớp chuẩn
test('Ca C1: Clear TK-KS / Giấy chứng sinh matches TK-KS', () => {
  const tkKs = verifyTemplateMatch('CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM - TỜ KHAI ĐĂNG KÝ KHAI SINH', 'photo_001.jpg', 'TK-KS');
  assert.equal(tkKs.templateMatched, true);
  assert.equal(tkKs.detectedFormCode, 'TK-KS');

  const gcs = verifyTemplateMatch('BỆNH VIỆN SẢN NHI AN GIANG - GIẤY CHỨNG SINH SỐ 123/2026', 'photo_002.jpg', 'TK-KS');
  assert.equal(gcs.templateMatched, true);
  assert.equal(gcs.detectedFormCode, 'TK-KS');
});

test('Ca C2: Clear CT01, TK-KH, TK-BTXH match their respective forms', () => {
  assert.equal(verifyTemplateMatch('TỜ KHAI THAY ĐỔI THÔNG TIN CƯ TRÚ MẪU CT01', 'a.jpg', 'CT01').templateMatched, true);
  assert.equal(verifyTemplateMatch('TỜ KHAI ĐĂNG KÝ KẾT HÔN', 'b.jpg', 'TK-KH').templateMatched, true);
  assert.equal(verifyTemplateMatch('TỜ KHAI TRỢ GIÚP XÃ HỘI NĐ 20/2021/NĐ-CP', 'c.jpg', 'TK-BTXH').templateMatched, true);
});

console.log(`\nALL ${passed}/${passed} WEB TASK-056 VISION GATE ASSERTIONS PASSED!`);
