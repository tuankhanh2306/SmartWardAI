/**
 * Shared OCR field extraction types & date normalization utility.
 * Leaf module (zero imports) to prevent circular dependencies between geminiClient and tesseractOcr.
 */

export function normalizeDateToYMD(dateStr?: string | null): string {
  if (!dateStr) return '';
  const clean = dateStr.trim();
  if (!clean) return '';

  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;

  const dmy = clean.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})$/);
  if (dmy) {
    const day = dmy[1].padStart(2, '0');
    const month = dmy[2].padStart(2, '0');
    const year = dmy[3];
    return `${year}-${month}-${day}`;
  }

  const ymd = clean.match(/^(\d{4})[\/\.](\d{1,2})[\/\.](\d{1,2})$/);
  if (ymd) {
    const year = ymd[1];
    const month = ymd[2].padStart(2, '0');
    const day = ymd[3].padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  const mdy = clean.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (mdy && Number(mdy[1]) <= 12 && Number(mdy[2]) <= 31) {
    const month = mdy[1].padStart(2, '0');
    const day = mdy[2].padStart(2, '0');
    const year = mdy[3];
    return `${year}-${month}-${day}`;
  }

  if (/^\d{4}$/.test(clean)) {
    return `${clean}-01-01`;
  }

  return clean;
}

export interface ExtractedFormFieldsResult {
  success: boolean;
  fullName: string;
  cccd: string;
  dob: string;
  gender?: string;
  issueDate: string;
  address: string;
  phone?: string;
  hostName?: string;
  hostCccd?: string;
  hostRelation?: string;
  declarationScope?: string;
  childName?: string;
  motherName?: string;
  fatherName?: string;
  birthPlace?: string;
  birthCertNumber?: string;
  birthCertIssueDate?: string;
  childEthnicity?: string;
  childNationality?: string;
  partnerName?: string;
  partnerCccd?: string;
  partnerDob?: string;
  partnerGender?: string;
  partnerAddress?: string;
  applicantEthnicity?: string;
  partnerEthnicity?: string;
  maritalCertPurpose?: string;
  disabilityLevel?: string;
  poorHouseholdBookNumber?: string;
  householdStatus?: string;
  disabilityCertNumber?: string;
  disabilityCertIssueDate?: string;
  guardianName?: string;
  guardianCccd?: string;
  guardianRelation?: string;
  guardianPhone?: string;
  bankAccount?: string;
  confidence: number;
  detectedDocType: string;
  rawText?: string;
  readabilityStatus?: string;
  detectedDocumentType?: string;
  isBlankTemplate?: boolean;
  message: string;
  extractedFieldsCount: number;
}
