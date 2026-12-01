import assert from 'node:assert/strict';
import {
  isWebVisionGateBlocked,
  verifyTemplateMatch,
  type ImageQualityMeasurement,
} from '../src/services/tesseractOcr';
import type { ExtractedFormFieldsResult } from '../src/services/geminiClient';
import type { FormOcrFieldSetters } from '../src/features/citizen-forms/useFormOcrUpload';
import { executeWebFormUploadFlow } from '../src/features/citizen-forms/visionUploadPolicy';

console.log('================================================================');
console.log('SMARTWARD AI WEB: TASK-056 BEHAVIORAL VISION GATE SUITE');
console.log('================================================================');

let passed = 0;
async function test(name: string, fn: () => void | Promise<void>) {
  await fn();
  passed++;
  console.log(`  ✓ [PASS] ${name}`);
}

function createFakeFile(name: string, type = 'image/jpeg'): File {
  return new File([new Uint8Array([1, 2, 3, 4])], name, { type });
}

function createDraftSpy() {
  const draft: Record<string, string> = {
    fullName: 'NGUYỄN MINH AN',
    cccd: '089095001234',
    dob: '2026-10-15',
    address: 'Phường Long Xuyên, An Giang',
    motherName: 'TRẦN THỊ HOA',
  };
  const calls: string[] = [];

  const record = (key: string) => (v: string) => {
    calls.push(`${key}=${v}`);
    draft[key] = v;
  };

  const setters: FormOcrFieldSetters = {
    resetBasicFields: () => {
      calls.push('resetBasicFields');
      draft.fullName = '';
      draft.cccd = '';
      draft.dob = '';
      draft.address = '';
    },
    setDeclarerName: record('declarerName'),
    setFullName: record('fullName'),
    setCccd: record('cccd'),
    setDob: record('dob'),
    setGender: record('gender'),
    setIssueDate: record('issueDate'),
    setAddress: record('address'),
    setPhoneNumber: record('phoneNumber'),
    setReporterPhone: record('reporterPhone'),
    setHostName: record('hostName'),
    setHostCccd: record('hostCccd'),
    setHostRelation: record('hostRelation'),
    setDeclarationScope: record('declarationScope'),
    setHospitalBirthDate: record('hospitalBirthDate'),
    setChildEthnicity: record('childEthnicity'),
    setChildNationality: record('childNationality'),
    setChildBirthPlace: record('childBirthPlace'),
    setBirthCertNumber: record('birthCertNumber'),
    setBirthCertIssueDate: record('birthCertIssueDate'),
    setMotherName: record('motherName'),
    setHospitalMotherName: record('hospitalMotherName'),
    setFatherName: record('fatherName'),
    setFatherResidence: record('fatherResidence'),
    setMotherResidence: record('motherResidence'),
    setPartnerName: record('partnerName'),
    setPartnerCccd: record('partnerCccd'),
    setPartnerDob: record('partnerDob'),
    setPartnerGender: (v) => record('partnerGender')(v),
    setPartnerAddress: record('partnerAddress'),
    setMaritalCertPurpose: record('maritalCertPurpose'),
    setApplicantEthnicity: record('applicantEthnicity'),
    setPartnerEthnicity: record('partnerEthnicity'),
    setDisabilityLevel: (v) => record('disabilityLevel')(v),
    setHouseholdStatus: (v) => record('householdStatus')(v),
    setPoorHouseholdBookNumber: record('poorHouseholdBookNumber'),
    setDisabilityCertNumber: record('disabilityCertNumber'),
    setDisabilityCertIssueDate: record('disabilityCertIssueDate'),
    setGuardianName: record('guardianName'),
    setGuardianCccd: record('guardianCccd'),
    setGuardianRelation: record('guardianRelation'),
    setGuardianPhone: record('guardianPhone'),
    setBankAccount: record('bankAccount'),
  };

  return { draft, calls, setters };
}

const GOOD_QUALITY: ImageQualityMeasurement = {
  sharpnessScore: 86,
  brightnessScore: 185,
  glareScore: 4,
  isBlurry: false,
  isTooDark: false,
  isGlared: false,
  isUnmeasured: false,
  qualityStatus: 'GOOD',
  qualityMessage: 'Ảnh rõ nét (86/100), ánh sáng tốt.',
};

function createOcrStub(overrides: Partial<ExtractedFormFieldsResult>): ExtractedFormFieldsResult {
  return {
    success: false,
    fullName: '',
    cccd: '',
    dob: '',
    issueDate: '',
    address: '',
    confidence: 0,
    detectedDocType: 'UNKNOWN',
    rawText: '',
    message: '',
    extractedFieldsCount: 0,
    ...overrides,
  };
}

// 1. Ca A1: Trang sách thông thường đặt tên TK-KS.jpg -> bị chặn, không mất dữ liệu nhập tay
await test('Ca A1: Sharp book page named TK-KS.jpg rejected & preserves manual draft', async () => {
  const { draft, calls, setters } = createDraftSpy();
  const outcome = await executeWebFormUploadFlow({
    file: createFakeFile('TK-KS.jpg'),
    selectedFormType: 'TK-KS',
    wardName: 'Phường Long Xuyên',
    setters,
    analyzeQuality: async () => GOOD_QUALITY,
    decodeQr: async () => null,
    extractOcr: async () =>
      createOcrStub({
        rawText: 'Chương 4: Cấu trúc dữ liệu và giải thuật trong lập trình hiện đại.',
        detectedDocType: 'UNKNOWN',
        readabilityStatus: 'CLEAR',
      }),
  });
  assert.equal(outcome.ok, false);
  assert.equal(outcome.shouldUploadVault, false);
  assert.equal(outcome.visionGateResult.templateMatched, false);
  assert.equal(outcome.visionGateResult.detectedFormCode, 'UNKNOWN');
  assert.equal(isWebVisionGateBlocked(outcome.visionGateResult), true);
  assert.deepEqual(calls, []);
  assert.equal(draft.fullName, 'NGUYỄN MINH AN');
  assert.equal(draft.cccd, '089095001234');
});

// 2. Ca A2: Bài báo/văn bản thường có nhắc cụm từ "đăng ký khai sinh" -> bị chặn tuyệt đối
await test('Ca A2: Prose article mentioning "đăng ký khai sinh" rejected by verifyTemplateMatch & upload flow', async () => {
  const direct1 = verifyTemplateMatch(
    'Một bài báo giới thiệu về đăng ký khai sinh tại phường.',
    'TK-KS.jpg',
    'TK-KS'
  );
  assert.equal(direct1.templateMatched, false);
  assert.equal(direct1.detectedFormCode, 'UNKNOWN');

  const direct2 = verifyTemplateMatch(
    'Bài viết giới thiệu về tờ khai đăng ký khai sinh mới nhất năm 2026.',
    'TK-KS.jpg',
    'TK-KS'
  );
  assert.equal(direct2.templateMatched, false);
  assert.equal(direct2.detectedFormCode, 'UNKNOWN');

  const direct3 = verifyTemplateMatch(
    'Khi đi làm thủ tục cho bé, phụ huynh cần chuẩn bị tờ khai đăng ký khai sinh và giấy chứng sinh.',
    'TK-KS.jpg',
    'TK-KS'
  );
  assert.equal(direct3.templateMatched, false);
  assert.equal(direct3.detectedFormCode, 'UNKNOWN');

  const direct4 = verifyTemplateMatch(
    'Hướng dẫn điền mẫu CT01 theo Thông tư 66/2023/TT-BCA tại Công an phường.',
    'CT01.jpg',
    'CT01'
  );
  assert.equal(direct4.templateMatched, false);
  assert.equal(direct4.detectedFormCode, 'UNKNOWN');

  const direct5 = verifyTemplateMatch(
    'Thông tư 04/2020/TT-BTP hướng dẫn thi hành Luật Hộ tịch năm 2014.',
    'TK-KS.jpg',
    'TK-KS'
  );
  assert.equal(direct5.templateMatched, false);
  assert.equal(direct5.detectedFormCode, 'UNKNOWN');

  const { draft, calls, setters } = createDraftSpy();
  const outcome = await executeWebFormUploadFlow({
    file: createFakeFile('article_khai_sinh.jpg'),
    selectedFormType: 'TK-KS',
    wardName: 'Phường Long Xuyên',
    setters,
    analyzeQuality: async () => GOOD_QUALITY,
    decodeQr: async () => null,
    extractOcr: async () =>
      createOcrStub({
        rawText: 'Một bài báo giới thiệu về đăng ký khai sinh tại phường.',
        detectedDocType: 'UNKNOWN',
        readabilityStatus: 'CLEAR',
      }),
  });
  assert.equal(outcome.ok, false);
  assert.equal(outcome.visionGateResult.templateMatched, false);
  assert.equal(outcome.visionGateResult.detectedFormCode, 'UNKNOWN');
  assert.deepEqual(calls, []);
  assert.equal(draft.fullName, 'NGUYỄN MINH AN');
});

// 3. Ca B1: Lỗi đo chất lượng (analyzeImageQuality throws) -> NOT_EVALUATED, không báo GOOD/90/180, giữ nguyên dữ liệu tay
await test('Ca B1: Quality measurement error returns NOT_EVALUATED (never GOOD/90/180) & preserves manual draft', async () => {
  const { draft, calls, setters } = createDraftSpy();
  let ocrCalled = false;
  const outcome = await executeWebFormUploadFlow({
    file: createFakeFile('corrupted_photo.jpg'),
    selectedFormType: 'TK-KS',
    wardName: 'Phường Long Xuyên',
    setters,
    analyzeQuality: async () => {
      throw new Error('Canvas decode failure');
    },
    decodeQr: async () => null,
    extractOcr: async () => {
      ocrCalled = true;
      return createOcrStub({});
    },
  });
  assert.equal(outcome.ok, false);
  assert.equal(outcome.shouldUploadVault, false);
  assert.equal(ocrCalled, false);
  assert.equal(outcome.visionGateResult.qualityStatus, 'NOT_EVALUATED');
  assert.equal(outcome.visionGateResult.sharpnessScore, null);
  assert.equal(outcome.visionGateResult.brightnessScore, null);
  assert.equal(outcome.visionGateResult.isUnmeasured, true);
  assert.equal(outcome.visionGateResult.templateMatched, false);
  assert.equal(outcome.visionGateResult.detectedFormCode, 'UNKNOWN');
  assert.equal(isWebVisionGateBlocked(outcome.visionGateResult), true);
  assert.deepEqual(calls, []);
  assert.equal(draft.fullName, 'NGUYỄN MINH AN');
});

// 4. Ca B2: Ảnh bị mờ hoặc lóa ở chốt chất lượng cục bộ -> templateMatched=false, detectedFormCode=UNKNOWN, giữ nguyên dữ liệu tay
await test('Ca B2: Blurry or glared photo sets templateMatched=false & detectedFormCode=UNKNOWN & preserves manual draft', async () => {
  const { draft, calls, setters } = createDraftSpy();
  const outcome = await executeWebFormUploadFlow({
    file: createFakeFile('tkks_glared.jpg'),
    selectedFormType: 'TK-KS',
    wardName: 'Phường Long Xuyên',
    setters,
    analyzeQuality: async () => ({
      sharpnessScore: 22,
      brightnessScore: 245,
      glareScore: 68,
      isBlurry: false,
      isTooDark: false,
      isGlared: true,
      isUnmeasured: false,
      qualityStatus: 'GLARED',
      qualityMessage: 'Ảnh bị lóa đèn / chói sáng mất chữ (Vùng lóa 68%).',
    }),
    decodeQr: async () => null,
    extractOcr: async () => {
      throw new Error('Should not invoke OCR on glared local image');
    },
  });
  assert.equal(outcome.ok, false);
  assert.equal(outcome.shouldUploadVault, false);
  assert.equal(outcome.visionGateResult.qualityStatus, 'GLARED');
  assert.equal(outcome.visionGateResult.templateMatched, false);
  assert.equal(outcome.visionGateResult.detectedFormCode, 'UNKNOWN');
  assert.deepEqual(calls, []);
  assert.equal(draft.fullName, 'NGUYỄN MINH AN');
});

// 5. Ca B3: Backend báo ảnh đúng loại nhưng bị lóa (GLARE) -> chặn đề xuất điền và giữ nguyên dữ liệu tay
await test('Ca B3: Backend GLARE readability blocks prefill & preserves manual draft', async () => {
  const { draft, calls, setters } = createDraftSpy();
  const outcome = await executeWebFormUploadFlow({
    file: createFakeFile('tkks_backend_glare.jpg'),
    selectedFormType: 'TK-KS',
    wardName: 'Phường Long Xuyên',
    setters,
    analyzeQuality: async () => GOOD_QUALITY,
    decodeQr: async () => null,
    extractOcr: async () =>
      createOcrStub({
        readabilityStatus: 'GLARE',
        detectedDocumentType: 'TK_KS',
        detectedDocType: 'TK_KS',
        childName: 'TÊN BỊ LÓA',
        message: 'Ảnh bị lóa sáng phần họ tên trẻ.',
      }),
  });
  assert.equal(outcome.ok, false);
  assert.equal(outcome.shouldUploadVault, false);
  assert.equal(outcome.visionGateResult.qualityStatus, 'GLARED');
  assert.equal(outcome.visionGateResult.templateMatched, false);
  assert.equal(outcome.visionGateResult.detectedFormCode, 'UNKNOWN');
  assert.deepEqual(calls, []);
  assert.equal(draft.fullName, 'NGUYỄN MINH AN');
});

// 6. Ca B4: Lệch mẫu hành chính (CT01 tải vào ô TK-KS) -> bị chặn, giữ nguyên dữ liệu tay
await test('Ca B4: Wrong form type (CT01 in TK-KS slot) rejected & preserves manual draft', async () => {
  const { draft, calls, setters } = createDraftSpy();
  const outcome = await executeWebFormUploadFlow({
    file: createFakeFile('ct01_photo.jpg'),
    selectedFormType: 'TK-KS',
    wardName: 'Phường Long Xuyên',
    setters,
    analyzeQuality: async () => GOOD_QUALITY,
    decodeQr: async () => null,
    extractOcr: async () =>
      createOcrStub({
        success: true,
        rawText: 'TỜ KHAI THAY ĐỔI THÔNG TIN CƯ TRÚ (MẪU CT01 - TT 66/2023/TT-BCA)',
        detectedDocType: 'CT01',
        fullName: 'TRẦN VĂN B',
        readabilityStatus: 'CLEAR',
        extractedFieldsCount: 3,
      }),
  });
  assert.equal(outcome.ok, false);
  assert.equal(outcome.visionGateResult.templateMatched, false);
  assert.equal(outcome.visionGateResult.detectedFormCode, 'CT01');
  assert.deepEqual(calls, []);
  assert.equal(draft.fullName, 'NGUYỄN MINH AN');
});

// 7. Ca C1: Giấy đúng TK-KS / Giấy chứng sinh rõ chữ -> khớp chuẩn & điền dữ liệu
await test('Ca C1: Clear valid TK-KS / Giấy chứng sinh passes and fills extracted fields without resetting unrelated manual fields', async () => {
  const { draft, calls, setters } = createDraftSpy();
  const outcome = await executeWebFormUploadFlow({
    file: createFakeFile('photo_001.jpg'),
    selectedFormType: 'TK-KS',
    wardName: 'Phường Long Xuyên',
    setters,
    analyzeQuality: async () => GOOD_QUALITY,
    decodeQr: async () => null,
    extractOcr: async () =>
      createOcrStub({
        success: true,
        rawText: 'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM - TỜ KHAI ĐĂNG KÝ KHAI SINH',
        detectedDocType: 'TK-KS',
        readabilityStatus: 'CLEAR',
        childName: 'NGUYỄN BẢO AN',
        motherName: 'LÊ THỊ MAI',
        birthCertNumber: 'GCS-2026-0099',
        confidence: 96,
        extractedFieldsCount: 3,
      }),
  });
  assert.equal(outcome.ok, true);
  assert.equal(outcome.shouldUploadVault, true);
  assert.equal(outcome.visionGateResult.templateMatched, true);
  assert.equal(outcome.visionGateResult.detectedFormCode, 'TK-KS');
  assert.ok(!calls.includes('resetBasicFields'), 'resetBasicFields must NEVER be called');
  assert.equal(draft.fullName, 'NGUYỄN BẢO AN');
  assert.equal(draft.motherName, 'LÊ THỊ MAI');
  assert.equal(draft.birthCertNumber, 'GCS-2026-0099');
  assert.equal(draft.cccd, '089095001234', 'Unrelated manual CCCD preserved');
});

// 8. Ca C2: Đủ 4 biểu mẫu chuẩn (CT01, TK-KS/Giấy chứng sinh, TK-KH, TK-BTXH) khớp đúng
await test('Ca C2: All 4 official forms match strictly when official headers/codes are present', () => {
  assert.equal(
    verifyTemplateMatch('TỜ KHAI THAY ĐỔI THÔNG TIN CƯ TRÚ MẪU CT01', '', 'CT01').templateMatched,
    true
  );
  assert.equal(
    verifyTemplateMatch('BỆNH VIỆN SẢN NHI AN GIANG - GIẤY CHỨNG SINH SỐ 123/2026', '', 'TK-KS')
      .templateMatched,
    true
  );
  assert.equal(
    verifyTemplateMatch('TỜ KHAI ĐĂNG KÝ KẾT HÔN', '', 'TK-KH').templateMatched,
    true
  );
  assert.equal(
    verifyTemplateMatch('TỜ KHAI TRỢ GIÚP XÃ HỘI NĐ 20/2021/NĐ-CP', '', 'TK-BTXH').templateMatched,
    true
  );
});

console.log(`\nALL ${passed}/${passed} WEB TASK-056 BEHAVIORAL VISION GATE TESTS PASSED!`);
