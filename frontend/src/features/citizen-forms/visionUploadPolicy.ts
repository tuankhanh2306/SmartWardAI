import {
  normalizeDateToYMD,
  type ExtractedFormFieldsResult,
} from '../../services/geminiClient';
import {
  buildUnmeasuredQualityResult,
  verifyTemplateMatch,
  type ImageQualityMeasurement,
  type VisionQualityGateResult,
} from '../../services/tesseractOcr';
import type { DecodedCccdQr } from '../../utils/cccdQrParser';
import type { CitizenFormType, FormOcrFieldSetters } from './useFormOcrUpload';

export interface WebFormUploadFlowDeps {
  file: File;
  selectedFormType: CitizenFormType;
  wardName: string;
  setters: FormOcrFieldSetters;
  analyzeQuality: (file: File | Blob) => Promise<ImageQualityMeasurement>;
  decodeQr: (file: File) => Promise<DecodedCccdQr | null>;
  extractOcr: (file: File | Blob, expectedFormType: CitizenFormType) => Promise<ExtractedFormFieldsResult>;
  onQualityMeasured?: (quality: ImageQualityMeasurement) => void;
}

export interface WebFormUploadFlowOutcome {
  ok: boolean;
  shouldUploadVault: boolean;
  visionGateResult: VisionQualityGateResult;
  ocrDetails: ExtractedFormFieldsResult | null;
  ocrConfidence: number | null;
  ocrError: string | null;
  mappedCount: number;
}

const FAILED_SERVER_READABILITIES = new Set([
  'GLARE',
  'BLURRY',
  'TOO_DARK',
  'CROPPED',
  'UNREADABLE',
]);

export function isQualityMeasurementBlocked(quality: ImageQualityMeasurement): boolean {
  return Boolean(
    quality.isBlurry ||
      quality.isTooDark ||
      quality.isGlared ||
      quality.isUnmeasured ||
      quality.qualityStatus === 'NOT_EVALUATED'
  );
}

export function buildQualityBlockedGate(quality: ImageQualityMeasurement): VisionQualityGateResult {
  const isUnmeasured = Boolean(quality.isUnmeasured || quality.qualityStatus === 'NOT_EVALUATED');
  return {
    ...quality,
    templateMatched: false,
    detectedFormCode: 'UNKNOWN',
    detectedFormLabel: isUnmeasured
      ? 'Chưa đo được chất lượng ảnh'
      : 'Chưa thể kiểm định mẫu (ảnh chưa đạt chất lượng)',
    templateMessage: isUnmeasured
      ? 'Phép đo chất lượng ảnh chưa thành công — không thể kết luận đúng mẫu hay đề xuất điền dữ liệu.'
      : 'Ảnh bị mờ, tối hoặc lóa sáng — chưa thể đối chiếu hay đề xuất điền dữ liệu.',
  };
}

export async function measureImageQualitySafely(
  file: File | Blob,
  analyzeQuality: (file: File | Blob) => Promise<ImageQualityMeasurement>
): Promise<ImageQualityMeasurement> {
  try {
    return await analyzeQuality(file);
  } catch {
    return buildUnmeasuredQualityResult(
      'Không đo được chất lượng ảnh do lỗi xử lý trên trình duyệt — chưa thể kết luận ảnh đạt chuẩn.'
    );
  }
}

/**
 * Pure, testable Web OCR upload flow (TASK-056):
 * - NEVER calls setters.resetBasicFields() — preserves citizen's typed draft if the uploaded photo is invalid/blurry/wrong.
 * - NEVER fabricates GOOD / 90 / 180 when analyzeImageQuality throws or fails.
 * - NEVER sets templateMatched: true when quality fails, is unmeasured, or document type is unidentified/prose.
 * - ONLY writes extracted fields when quality=GOOD, server readability is clear, not blank, and templateMatched=true.
 */
export async function executeWebFormUploadFlow(
  deps: WebFormUploadFlowDeps
): Promise<WebFormUploadFlowOutcome> {
  const {
    file,
    selectedFormType,
    wardName,
    setters,
    analyzeQuality,
    decodeQr,
    extractOcr,
    onQualityMeasured,
  } = deps;

  const quality = await measureImageQualitySafely(file, analyzeQuality);
  onQualityMeasured?.(quality);

  if (isQualityMeasurementBlocked(quality)) {
    return {
      ok: false,
      shouldUploadVault: false,
      visionGateResult: buildQualityBlockedGate(quality),
      ocrDetails: null,
      ocrConfidence: null,
      ocrError: quality.qualityMessage,
      mappedCount: 0,
    };
  }

  let qrData: DecodedCccdQr | null = null;
  if (file.type.startsWith('image/')) {
    try {
      qrData = await decodeQr(file);
    } catch {
      qrData = null;
    }
  }

  const result = await extractOcr(file, selectedFormType);

  if (
    result.readabilityStatus &&
    FAILED_SERVER_READABILITIES.has(result.readabilityStatus.toUpperCase())
  ) {
    const statusUpper = result.readabilityStatus.toUpperCase();
    const blockedGate: VisionQualityGateResult = {
      ...quality,
      isBlurry:
        statusUpper === 'BLURRY' ||
        statusUpper === 'CROPPED' ||
        statusUpper === 'UNREADABLE',
      isTooDark: statusUpper === 'TOO_DARK',
      isGlared: statusUpper === 'GLARE',
      isUnmeasured: false,
      qualityStatus:
        statusUpper === 'GLARE'
          ? 'GLARED'
          : statusUpper === 'TOO_DARK'
          ? 'TOO_DARK'
          : 'BLURRY',
      qualityMessage: result.message || 'Ảnh chưa đủ rõ nét để đọc chữ.',
      templateMatched: false,
      detectedFormCode: 'UNKNOWN',
      detectedFormLabel: 'Ảnh chưa đủ rõ nét để đề xuất điền dữ liệu',
      templateMessage: result.message || 'Vui lòng chụp lại ảnh rõ chữ, không bị lóa sáng.',
    };
    return {
      ok: false,
      shouldUploadVault: false,
      visionGateResult: blockedGate,
      ocrDetails: result,
      ocrConfidence: null,
      ocrError: result.message || 'Ảnh bị lóa/mờ không đọc rõ chữ.',
      mappedCount: 0,
    };
  }

  if (result.isBlankTemplate) {
    const blankGate: VisionQualityGateResult = {
      ...quality,
      templateMatched: false,
      detectedFormCode: selectedFormType,
      detectedFormLabel: `Biểu mẫu ${selectedFormType} (trống)`,
      templateMessage: result.message || 'Đúng biểu mẫu nhưng tờ khai còn trống thông tin.',
    };
    return {
      ok: false,
      shouldUploadVault: false,
      visionGateResult: blankGate,
      ocrDetails: result,
      ocrConfidence: null,
      ocrError:
        result.message || 'Tờ khai còn trống thông tin — chưa thể đề xuất điền dữ liệu.',
      mappedCount: 0,
    };
  }

  const tplMatch = verifyTemplateMatch(
    `${result.rawText || ''} ${result.detectedDocumentType || ''} ${result.detectedDocType || ''}`,
    '',
    selectedFormType
  );
  const fullGate: VisionQualityGateResult = { ...quality, ...tplMatch };

  if (!tplMatch.templateMatched) {
    return {
      ok: false,
      shouldUploadVault: false,
      visionGateResult: fullGate,
      ocrDetails: result,
      ocrConfidence: null,
      ocrError: tplMatch.templateMessage,
      mappedCount: 0,
    };
  }

  // Verified, clear, matching form -> apply extracted values cleanly
  const sanitizeWardText = (val: string): string => val.replace(/\{WARD_NAME\}/gi, wardName);
  const mappedFullName = (qrData?.fullName || result.fullName || '').trim().toUpperCase();
  const mappedCccd = (qrData?.cccdNumber || result.cccd || '').trim().replace(/[^0-9]/g, '');
  const mappedDob = qrData?.dateOfBirth
    ? normalizeDateToYMD(qrData.dateOfBirth)
    : result.dob
    ? normalizeDateToYMD(result.dob)
    : '';
  const mappedGender = qrData?.gender || result.gender || '';
  const mappedAddress = sanitizeWardText((qrData?.address || result.address || '').trim());
  const mappedIssueDate = qrData?.issueDate
    ? normalizeDateToYMD(qrData.issueDate)
    : result.issueDate
    ? normalizeDateToYMD(result.issueDate)
    : '';

  const mappedPhone = (result.phone || '').trim();
  const mappedHostName = (result.hostName || '').trim().toUpperCase();
  const mappedHostCccd = (result.hostCccd || '').trim().replace(/[^0-9]/g, '');
  const mappedHostRelation = (result.hostRelation || '').trim();
  const mappedDeclarationScope = sanitizeWardText((result.declarationScope || '').trim());

  let mappedCount = 0;
  if (selectedFormType === 'TK-KS' && qrData?.fullName) {
    setters.setDeclarerName(qrData.fullName);
    mappedCount++;
  }
  if (mappedFullName && selectedFormType !== 'TK-KS') {
    setters.setFullName(mappedFullName);
    mappedCount++;
  }
  if (mappedCccd && (selectedFormType !== 'TK-KS' || qrData)) {
    setters.setCccd(mappedCccd);
    mappedCount++;
  }
  if (mappedDob && selectedFormType !== 'TK-KS') {
    setters.setDob(mappedDob);
    mappedCount++;
  }
  if (mappedGender && selectedFormType !== 'TK-KS') {
    setters.setGender(mappedGender);
    mappedCount++;
  }
  if (mappedAddress && (selectedFormType !== 'TK-KS' || qrData)) {
    setters.setAddress(mappedAddress);
    mappedCount++;
  }
  if (mappedPhone) {
    setters.setPhoneNumber(mappedPhone);
    setters.setReporterPhone(mappedPhone);
    mappedCount++;
  }
  if (mappedHostRelation) {
    setters.setHostRelation(mappedHostRelation);
    mappedCount++;
  }
  if (mappedHostName) {
    setters.setHostName(mappedHostName);
    mappedCount++;
  } else if (mappedHostRelation === 'Chủ hộ' && mappedFullName) {
    setters.setHostName(mappedFullName);
  }
  if (mappedHostCccd) {
    setters.setHostCccd(mappedHostCccd);
    mappedCount++;
  } else if (mappedHostRelation === 'Chủ hộ' && mappedCccd) {
    setters.setHostCccd(mappedCccd);
  }
  if (mappedDeclarationScope) {
    setters.setDeclarationScope(mappedDeclarationScope);
    mappedCount++;
  }
  if (mappedIssueDate) {
    setters.setIssueDate(mappedIssueDate);
    mappedCount++;
  }

  if (selectedFormType === 'TK-KS') {
    if (result.childName) {
      setters.setFullName(result.childName);
      mappedCount++;
    }
    if (result.childEthnicity) setters.setChildEthnicity(result.childEthnicity);
    if (result.childNationality) setters.setChildNationality(result.childNationality);
    if (result.birthPlace) {
      setters.setChildBirthPlace(sanitizeWardText(result.birthPlace));
      mappedCount++;
    }
    if (result.birthCertNumber) {
      setters.setBirthCertNumber(result.birthCertNumber);
      mappedCount++;
    }
    if (result.birthCertIssueDate) {
      setters.setBirthCertIssueDate(result.birthCertIssueDate);
      mappedCount++;
    }
    if (result.motherName) {
      setters.setMotherName(result.motherName);
      setters.setHospitalMotherName(result.motherName);
      mappedCount++;
    }
    if (result.fatherName) {
      setters.setFatherName(result.fatherName);
      mappedCount++;
    }
  } else if (selectedFormType === 'TK-KH') {
    if (result.partnerName) {
      setters.setPartnerName(result.partnerName);
      mappedCount++;
    }
    if (result.partnerCccd) {
      setters.setPartnerCccd(result.partnerCccd);
      mappedCount++;
    }
    if (result.partnerDob) {
      setters.setPartnerDob(result.partnerDob);
      mappedCount++;
    }
    if (result.partnerGender === 'Nam' || result.partnerGender === 'Nữ') {
      setters.setPartnerGender(result.partnerGender);
    }
    if (result.partnerAddress) {
      setters.setPartnerAddress(sanitizeWardText(result.partnerAddress));
      mappedCount++;
    }
    if (result.maritalCertPurpose) {
      setters.setMaritalCertPurpose(result.maritalCertPurpose);
      mappedCount++;
    }
    if (result.applicantEthnicity) setters.setApplicantEthnicity(result.applicantEthnicity);
    if (result.partnerEthnicity) setters.setPartnerEthnicity(result.partnerEthnicity);
  } else if (selectedFormType === 'TK-BTXH') {
    if (
      result.disabilityLevel === 'NONE' ||
      result.disabilityLevel === 'SEVERE' ||
      result.disabilityLevel === 'EXTREMELY_SEVERE'
    ) {
      setters.setDisabilityLevel(result.disabilityLevel);
    }
    if (
      result.householdStatus === 'NORMAL' ||
      result.householdStatus === 'POOR' ||
      result.householdStatus === 'NEAR_POOR'
    ) {
      setters.setHouseholdStatus(result.householdStatus);
    }
    if (result.poorHouseholdBookNumber) {
      setters.setPoorHouseholdBookNumber(result.poorHouseholdBookNumber);
      mappedCount++;
    }
    if (result.disabilityCertNumber) {
      setters.setDisabilityCertNumber(result.disabilityCertNumber);
      mappedCount++;
    }
    if (result.disabilityCertIssueDate) {
      setters.setDisabilityCertIssueDate(result.disabilityCertIssueDate);
      mappedCount++;
    }
    if (result.guardianName) {
      setters.setGuardianName(result.guardianName);
      mappedCount++;
    }
    if (result.guardianCccd) {
      setters.setGuardianCccd(result.guardianCccd);
      mappedCount++;
    }
    if (result.guardianRelation) setters.setGuardianRelation(result.guardianRelation);
    if (result.guardianPhone) {
      setters.setGuardianPhone(result.guardianPhone);
      mappedCount++;
    }
    if (result.bankAccount) {
      setters.setBankAccount(result.bankAccount);
      mappedCount++;
    }
  }

  if (mappedCount > 0) {
    return {
      ok: true,
      shouldUploadVault: true,
      visionGateResult: fullGate,
      ocrDetails: result,
      ocrConfidence: qrData ? 100 : Number((result.confidence || 95).toFixed(1)),
      ocrError: null,
      mappedCount,
    };
  }

  return {
    ok: false,
    shouldUploadVault: true,
    visionGateResult: fullGate,
    ocrDetails: result,
    ocrConfidence: null,
    ocrError:
      result.message ||
      'Không tìm thấy các mục thông tin tương ứng trên tệp này. Quý công dân vui lòng nhập trực tiếp vào các ô bên dưới.',
    mappedCount: 0,
  };
}
