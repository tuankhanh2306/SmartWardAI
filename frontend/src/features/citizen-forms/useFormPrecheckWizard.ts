import { emptyPaper, paperValues, type PaperDraft, type PaperForm } from './paperForm';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  getCitizenEmailNotifications,
  getLiveSubmittedDossiers,
  precheckForm,
  saveLiveSubmittedDossier,
  submitDossier,
  type DossierSubmissionResponse,
  type EmailNotificationItem,
  type FormPrecheckResponse,
  type LiveFormDossier,
} from '../../api/client';
import { normalizeDateToYMD } from '../../services/geminiClient';
import { exportElementToPdf } from '../../utils/pdfExporter';
import type { DecodedCccdQr, QrFieldDiscrepancy } from '../../utils/cccdQrParser';
import type { WardItem } from '../../data/anGiangWards';
import { PROCEDURES_CATALOG } from '../../data/proceduresCatalog';
import { citizenDossierFormSchema, extractZodFieldErrors } from '../../schemas/formValidation';
import { useFormOcrUpload, type CitizenFormType } from './useFormOcrUpload';
import {
  buildCanonicalSubmissionFormData,
  computeFormSnapshotFingerprint,
  focusFirstInvalidPrecheckField,
  generateSubmissionAttemptUuid,
  resolveCanonicalProcedureCode,
  resolveOfficerDisplayFormLabel,
  type MarriageFormMode,
} from './procedureFormMap';

export function useFormPrecheckWizard(params: {
  currentWard: WardItem;
  initialType: CitizenFormType;
  searchTypeParam: string | null;
  procedureCodeParam?: string;
  agentDraftState: any;
  setActiveTab: (tab: 'form' | 'incident' | 'tracking') => void;
  setReporterPhone: (phone: string) => void;
  myDossiers: LiveFormDossier[];
  setMyDossiers: React.Dispatch<React.SetStateAction<LiveFormDossier[]>>;
  setEmailNotifications: React.Dispatch<React.SetStateAction<EmailNotificationItem[]>>;
  setTrackingDossierCode: (code: string) => void;
  setTrackingLast4Cccd: (last4: string) => void;
}) {
  const {
    currentWard, initialType, searchTypeParam, procedureCodeParam, agentDraftState, setActiveTab,
    setReporterPhone, myDossiers, setMyDossiers, setEmailNotifications,
    setTrackingDossierCode, setTrackingLast4Cccd,
  } = params;

  const [selectedFormType, setSelectedFormType] = useState<CitizenFormType>(initialType);
  const [paperByType, setPaperByType] = useState<Partial<Record<PaperForm, PaperDraft>>>({});
  const paper = paperByType[selectedFormType] ?? emptyPaper;
  const setPaper = (next: PaperDraft) => setPaperByType(prev => ({...prev, [selectedFormType]:next}));

  const [formWizardStep, setFormWizardStep] = useState<1 | 2 | 3>(1);
  const [showReferenceTable, setShowReferenceTable] = useState(false);
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [showCccdQrModal, setShowCccdQrModal] = useState(false);
  const [qrDiscrepancies, setQrDiscrepancies] = useState<QrFieldDiscrepancy[]>([]);

  const adultFullName = useState('');
  const childFullName = useState('');
  const [fullName, setFullName] = selectedFormType === 'TK-KS' ? childFullName : adultFullName; const [cccd, setCccd] = useState('');
  const adultDob = useState('');
  const childDob = useState('');
  const [dob, setDob] = selectedFormType === 'TK-KS' ? childDob : adultDob; const adultGender = useState('Nam');
  const childGender = useState('Nam');
  const [gender, setGender] = selectedFormType === 'TK-KS' ? childGender : adultGender;
  const [issueDate, setIssueDate] = useState(''); const [address, setAddress] = useState('');
  const [citizenEmail, setCitizenEmail] = useState(''); const [phoneNumber, setPhoneNumber] = useState('');
  const [hostName, setHostName] = useState(''); const [hostCccd, setHostCccd] = useState('');
  const [hostRelation, setHostRelation] = useState('Chủ hộ'); const [declarationScope, setDeclarationScope] = useState('Đăng ký thường trú');
  const [hospitalBirthDate, setHospitalBirthDate] = useState(''); const [motherName, setMotherName] = useState('');
  const [hospitalMotherName, setHospitalMotherName] = useState(''); const [fatherName, setFatherName] = useState('');
  const [parentsMarried, setParentsMarried] = useState<'YES' | 'NO'>('YES');
  const [childEthnicity, setChildEthnicity] = useState('Kinh'); const [childNationality, setChildNationality] = useState('Việt Nam');
  const [childBirthPlace, setChildBirthPlace] = useState(''); const [birthCertNumber, setBirthCertNumber] = useState('');
  const [birthCertIssueDate, setBirthCertIssueDate] = useState(''); const [fatherDob] = useState(''); const [motherDob] = useState('');
  const [fatherResidence, setFatherResidence] = useState(''); const [motherResidence, setMotherResidence] = useState('');
  const [marriageMode, setMarriageMode] = useState<MarriageFormMode>(
    procedureCodeParam === 'TTHC-HT-11' ? 'MARITAL_STATUS_CONFIRMATION' : 'MARRIAGE_REGISTRATION'
  );
  const [partnerName, setPartnerName] = useState(''); const [partnerCccd, setPartnerCccd] = useState('');
  const [partnerDob, setPartnerDob] = useState(''); const [partnerGender, setPartnerGender] = useState<'Nam' | 'Nữ'>('Nam');
  const [partnerAddress, setPartnerAddress] = useState(''); const [applicantEthnicity, setApplicantEthnicity] = useState('Kinh');
  const [partnerEthnicity, setPartnerEthnicity] = useState('Kinh'); const [applicantNationality] = useState('Việt Nam');
  const [partnerNationality] = useState('Việt Nam'); const [applicantMarriageCount, setApplicantMarriageCount] = useState('1');
  const [partnerMarriageCount, setPartnerMarriageCount] = useState('1'); const [maritalCertPurpose, setMaritalCertPurpose] = useState('');
  const [previousMaritalStatus, setPreviousMaritalStatus] = useState<'SINGLE' | 'DIVORCED' | 'WIDOWED'>('SINGLE');
  const [divorceJudgmentNumber, setDivorceJudgmentNumber] = useState(''); const [divorceJudgmentDate, setDivorceJudgmentDate] = useState('');
  const [deathCertNumber, setDeathCertNumber] = useState(''); const [deathCertDate, setDeathCertDate] = useState('');
  const [disabilityLevel, setDisabilityLevel] = useState<'NONE' | 'SEVERE' | 'EXTREMELY_SEVERE'>('NONE');
  const [householdStatus, setHouseholdStatus] = useState<'NORMAL' | 'POOR' | 'NEAR_POOR'>('NORMAL');
  const [bankAccount, setBankAccount] = useState(''); const [poorHouseholdBookNumber, setPoorHouseholdBookNumber] = useState('');
  const [disabilityCertNumber, setDisabilityCertNumber] = useState(''); const [disabilityCertIssueDate, setDisabilityCertIssueDate] = useState('');
  const [disabilityCertIssuer, setDisabilityCertIssuer] = useState(''); const [guardianName, setGuardianName] = useState('');
  const [guardianCccd, setGuardianCccd] = useState(''); const [guardianRelation, setGuardianRelation] = useState('Con đẻ');
  const [guardianPhone, setGuardianPhone] = useState(''); const [socialTargetGroup, setSocialTargetGroup] = useState<string>('ELDERLY_PENSION');
  const [hasBhyt, setHasBhyt] = useState<'YES' | 'NO'>('YES'); const [bhytNumber, setBhytNumber] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'BANK' | 'CASH' | 'EWALLET'>('BANK');

  const [formLoading, setFormLoading] = useState(false);
  const [submitLoading, setSubmitLoading] = useState(false);
  const [precheckResult, setPrecheckResult] = useState<FormPrecheckResponse | null>(null);
  const [verifiedSnapshotHash, setVerifiedSnapshotHash] = useState<string | null>(null);
  const [submissionAttemptUuid, setSubmissionAttemptUuid] = useState<string>(() => generateSubmissionAttemptUuid());
  const [submittedDossier, setSubmittedDossier] = useState<DossierSubmissionResponse | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [isExportingQrPass, setIsExportingQrPass] = useState(false);

  const qrPassRef = useRef<HTMLDivElement>(null);
  const dossierFullNameInputRef = useRef<HTMLInputElement>(null);
  const dossierCccdInputRef = useRef<HTMLInputElement>(null);
  const dossierDobInputRef = useRef<HTMLInputElement>(null);
  const dossierAddressInputRef = useRef<HTMLInputElement>(null);
  const dossierEmailInputRef = useRef<HTMLInputElement>(null);
  const dossierPhoneInputRef = useRef<HTMLInputElement>(null);

  const ocr = useFormOcrUpload(selectedFormType, currentWard.name, {
    setDeclarerName: value => setPaper({...paper,fields:{...paper.fields,declarerName:value}}),
    resetBasicFields: () => {
      if (selectedFormType !== 'TK-KS') { setFullName(''); setDob(''); setGender(''); }
      setCccd(''); setIssueDate('');
      setAddress(''); setPhoneNumber(''); setHostName(''); setHostCccd('');
      setHostRelation('Chủ hộ'); setDeclarationScope('Đăng ký thường trú');
    },
    setFullName, setCccd, setDob, setGender, setIssueDate, setAddress,
    setPhoneNumber, setReporterPhone, setHostName, setHostCccd, setHostRelation, setDeclarationScope,
    setHospitalBirthDate, setChildEthnicity, setChildNationality, setChildBirthPlace,
    setBirthCertNumber, setBirthCertIssueDate, setMotherName, setHospitalMotherName,
    setFatherName, setFatherResidence, setMotherResidence,
    setPartnerName, setPartnerCccd, setPartnerDob, setPartnerGender, setPartnerAddress,
    setMaritalCertPurpose, setApplicantEthnicity, setPartnerEthnicity,
    setDisabilityLevel, setHouseholdStatus, setPoorHouseholdBookNumber,
    setDisabilityCertNumber, setDisabilityCertIssueDate, setGuardianName, setGuardianCccd,
    setGuardianRelation, setGuardianPhone, setBankAccount,
  });

  const canonicalProcedureCode = resolveCanonicalProcedureCode(selectedFormType, marriageMode);
  const currentFormDataPayload = useMemo<Record<string, any>>(
    () =>
      ({...buildCanonicalSubmissionFormData({
        selectedFormType, fullName, dob, gender, issueDate, address, phoneNumber, citizenEmail,
        sharpnessScore: ocr.visionGateResult?.sharpnessScore ?? null,
        templateMatched: ocr.visionGateResult?.templateMatched ?? null,
        hostName, hostCccd, hostRelation, declarationScope,
        hospitalBirthDate, motherName, hospitalMotherName, motherResidence,
        fatherName, fatherResidence, parentsMarried, childEthnicity, childNationality,
        childBirthPlace, birthCertNumber, birthCertIssueDate,
        marriageMode, partnerName, partnerCccd, partnerDob, partnerGender,
        partnerAddress, maritalCertPurpose, previousMaritalStatus,
        disabilityLevel, householdStatus, bankAccount, socialTargetGroup,
      }),
      ...(selectedFormType === "TK-KS" ? {declarerCccd: cccd.trim(), childBirthDate: dob.trim(), childGender: gender} : {}),
      ...(selectedFormType === "TK-KH" ? {
        ...(marriageMode === 'MARRIAGE_REGISTRATION' ? {applicantEthnicity, partnerEthnicity, applicantMarriageCount, partnerMarriageCount} : {}),
        ...(previousMaritalStatus === 'DIVORCED' ? {divorceJudgmentNumber, divorceJudgmentDate} : {}),
        ...(previousMaritalStatus === 'WIDOWED' ? {deathCertNumber, deathCertDate} : {}),
      } : {}),
      ...(selectedFormType === "TK-BTXH" ? { poorHouseholdBookNumber, disabilityCertNumber, disabilityCertIssueDate, disabilityCertIssuer, guardianName, guardianCccd, guardianRelation, guardianPhone, hasBhyt, bhytNumber, paymentMethod } : {}),
      ...(selectedFormType !== 'TK-KH' || marriageMode === 'MARRIAGE_REGISTRATION' ? paperValues(selectedFormType, paper, parentsMarried) : {}),
      }),
    [
      cccd, paper, applicantEthnicity, partnerEthnicity, applicantMarriageCount, partnerMarriageCount, divorceJudgmentNumber, divorceJudgmentDate, deathCertNumber, deathCertDate,
      poorHouseholdBookNumber, disabilityCertNumber, disabilityCertIssueDate, disabilityCertIssuer, guardianName, guardianCccd, guardianRelation, guardianPhone, hasBhyt, bhytNumber, paymentMethod,
      selectedFormType, fullName, dob, gender, issueDate, address, phoneNumber, citizenEmail,
      ocr.visionGateResult, hostName, hostCccd, hostRelation, declarationScope,
      hospitalBirthDate, motherName, hospitalMotherName, motherResidence, fatherName, fatherResidence,
      parentsMarried, childEthnicity, childNationality, childBirthPlace, birthCertNumber, birthCertIssueDate,
      marriageMode, partnerName, partnerCccd, partnerDob, partnerGender, partnerAddress,
      maritalCertPurpose, previousMaritalStatus, disabilityLevel, householdStatus, bankAccount, socialTargetGroup,
    ]
  );

  const currentFingerprint = useMemo(
    () => computeFormSnapshotFingerprint(canonicalProcedureCode, currentWard.code, cccd, currentFormDataPayload),
    [canonicalProcedureCode, currentWard.code, cccd, currentFormDataPayload]
  );
  const isPrecheckDirty = Boolean(precheckResult && verifiedSnapshotHash && verifiedSnapshotHash !== currentFingerprint);

  useEffect(() => {
    const type = searchTypeParam?.toUpperCase();
    if (type === 'TK-KS' || type === 'TK-KH' || type === 'TK-BTXH' || type === 'CT01') {
      setSelectedFormType(type);
    }
    if (procedureCodeParam === 'TTHC-HT-11' || procedureCodeParam === 'TTHC-HT-02') {
      setMarriageMode(procedureCodeParam === 'TTHC-HT-11' ? 'MARITAL_STATUS_CONFIRMATION' : 'MARRIAGE_REGISTRATION');
    }
  }, [searchTypeParam, procedureCodeParam]);

  useEffect(() => {
    if (!agentDraftState || typeof agentDraftState !== 'object') return;
    const rawType = String(agentDraftState.formType || '').toUpperCase();
    if (rawType === 'CT01' || rawType === 'TK-KS' || rawType === 'TK-KH' || rawType === 'TK-BTXH') {
      setSelectedFormType(rawType);
    }
    if (rawType !== 'TK-KS' && typeof agentDraftState.fullName === 'string' && agentDraftState.fullName.trim()) adultFullName[1](agentDraftState.fullName.trim());
    if (typeof agentDraftState.citizenCccd === 'string' && agentDraftState.citizenCccd.trim()) setCccd(agentDraftState.citizenCccd.trim());
    if (rawType !== 'TK-KS' && typeof agentDraftState.dateOfBirth === 'string' && agentDraftState.dateOfBirth.trim()) {
      adultDob[1](normalizeDateToYMD(agentDraftState.dateOfBirth.trim()) || agentDraftState.dateOfBirth.trim());
    }
    if (rawType !== 'TK-KS' && typeof agentDraftState.gender === 'string' && agentDraftState.gender.trim()) adultGender[1](agentDraftState.gender.trim());
    if (typeof agentDraftState.address === 'string' && agentDraftState.address.trim()) setAddress(agentDraftState.address.trim());
    if (typeof agentDraftState.phoneNumber === 'string' && agentDraftState.phoneNumber.trim()) setPhoneNumber(agentDraftState.phoneNumber.trim());
    const nestedMother = agentDraftState.formData?.motherName;
    if (typeof nestedMother === 'string' && nestedMother.trim()) setMotherName(nestedMother.trim());
    setActiveTab('form');
    setFormWizardStep(1);
  }, [agentDraftState, setActiveTab]);

  useEffect(() => {
    if (selectedFormType === 'CT01' && hostRelation === 'Chủ hộ') {
      if (fullName && hostName !== fullName) setHostName(fullName);
      if (cccd && hostCccd !== cccd) setHostCccd(cccd);
    }
  }, [selectedFormType, hostRelation, fullName, cccd, hostName, hostCccd]);

  const handleCccdQrSuccess = (decoded: DecodedCccdQr, discrepancies: QrFieldDiscrepancy[]) => {
    setCccd(decoded.cccdNumber);
    if (selectedFormType === 'TK-KS') {
      setPaper({...paper, fields:{...paper.fields, declarerName:decoded.fullName}});
    } else {
      setFullName(decoded.fullName); setDob(decoded.dateOfBirth); setGender(decoded.gender);
    }
    setAddress(decoded.address);
    if (decoded.issueDate) setIssueDate(decoded.issueDate);
    ocr.setOcrSuccess(true); ocr.setOcrConfidence(100);
    setPrecheckResult(null); setVerifiedSnapshotHash(null); setQrDiscrepancies(selectedFormType === 'TK-KS' ? [] : discrepancies);
  };

  const handleSelectFormType = (type: CitizenFormType) => {
    setSelectedFormType(type);
    setPrecheckResult(null);
    setVerifiedSnapshotHash(null);
    setSubmittedDossier(null);
    setSubmissionAttemptUuid(generateSubmissionAttemptUuid());
    setFormErrors({});
    setSubmitError(null);
  };

  const clearAllFormInputs = () => {
    setPaperByType({});
    adultFullName[1](''); childFullName[1](''); adultDob[1](''); childDob[1](''); adultGender[1]('Nam'); childGender[1]('Nam');
    setFullName(''); setCccd(''); setDob(''); setGender('Nam'); setIssueDate('');
    setAddress(''); setCitizenEmail(''); setPhoneNumber('');
    setHostName(''); setHostCccd(''); setHostRelation('Chủ hộ');
    setHospitalBirthDate(''); setMotherName(''); setHospitalMotherName('');
    setMotherResidence(''); setFatherName(''); setFatherResidence('');
    setChildBirthPlace(''); setBirthCertNumber(''); setBirthCertIssueDate('');
    setPartnerName(''); setPartnerCccd(''); setPartnerDob(''); setPartnerAddress('');
    setPrecheckResult(null); setVerifiedSnapshotHash(null); setSubmittedDossier(null);
    setFormErrors({}); setSubmitError(null); setFormWizardStep(1);
  };

  const restoreDraftState = (
    meta: { formType: CitizenFormType; wizardStep: 1 | 2 | 3; parentsMarried?: 'YES' | 'NO'; marriageMode?: MarriageFormMode },
    pii: import('./useFormDraftStorage').SessionFormPiiSnapshot | null
  ) => {
    setSelectedFormType(meta.formType);
    setFormWizardStep(meta.wizardStep === 3 ? 2 : meta.wizardStep);
    if (meta.parentsMarried) setParentsMarried(meta.parentsMarried);
    if (meta.marriageMode) setMarriageMode(meta.marriageMode);
    if (pii) {
      if (pii.paper) setPaperByType(prev => ({...prev,[meta.formType]:pii.paper}));
      if (pii.fullName) setFullName(pii.fullName);
      if (pii.cccd) setCccd(pii.cccd);
      if (pii.dob) setDob(pii.dob);
      if (pii.gender) setGender(pii.gender);
      if (pii.issueDate) setIssueDate(pii.issueDate);
      if (pii.address) setAddress(pii.address);
      if (pii.phoneNumber) setPhoneNumber(pii.phoneNumber);
      if (pii.citizenEmail) setCitizenEmail(pii.citizenEmail);
      if (pii.hospitalBirthDate) setHospitalBirthDate(pii.hospitalBirthDate);
      if (pii.motherName) setMotherName(pii.motherName);
      if (pii.hospitalMotherName) setHospitalMotherName(pii.hospitalMotherName);
      if (pii.motherResidence) setMotherResidence(pii.motherResidence);
      if (pii.fatherName) setFatherName(pii.fatherName);
      if (pii.fatherResidence) setFatherResidence(pii.fatherResidence);
      if (pii.childBirthPlace) setChildBirthPlace(pii.childBirthPlace);
      if (pii.birthCertNumber) setBirthCertNumber(pii.birthCertNumber);
      if (pii.birthCertIssueDate) setBirthCertIssueDate(pii.birthCertIssueDate);
    }
  };

  // STEP 2 ACTION: Precheck ONLY (never submits dossier automatically!)
  const handlePrecheck = async () => {
    if (
      ocr.visionGateResult &&
      (ocr.visionGateResult.isBlurry ||
        ocr.visionGateResult.isTooDark ||
        ocr.visionGateResult.isGlared ||
        ocr.visionGateResult.isUnmeasured ||
        ocr.visionGateResult.qualityStatus === 'NOT_EVALUATED' ||
        !ocr.visionGateResult.templateMatched)
    ) {
      const reason = !ocr.visionGateResult.templateMatched ? ocr.visionGateResult.templateMessage : ocr.visionGateResult.qualityMessage;
      setSubmitError(`CHỐT CHẶN CHẤT LƯỢNG ẢNH: ${reason}. Vui lòng chụp lại ảnh rõ nét hoặc chọn đúng biểu mẫu ở Bước 1.`);
      return;
    }

    const parsed = citizenDossierFormSchema.safeParse({ fullName, cccd, dob, address, phoneNumber, citizenEmail });
    if (!parsed.success) {
      const errs = extractZodFieldErrors(parsed.error);
      setFormErrors(errs);
      setSubmitError('Vui lòng kiểm tra và chỉnh sửa các mục báo đỏ bên dưới.');
      if (errs.fullName) dossierFullNameInputRef.current?.focus();
      else if (errs.cccd) dossierCccdInputRef.current?.focus();
      else if (errs.dob) dossierDobInputRef.current?.focus();
      else if (errs.address) dossierAddressInputRef.current?.focus();
      else if (errs.citizenEmail) dossierEmailInputRef.current?.focus();
      else if (errs.phoneNumber) dossierPhoneInputRef.current?.focus();
      return;
    }

    setFormErrors({});
    const { fullName: cleanFullName, cccd: cleanCccd, phoneNumber: cleanPhone } = parsed.data;
    if (cleanFullName.length < 3 || !/^\d{12}$/.test(cleanCccd) || !/^0\d{9}$/.test(cleanPhone)) {
      setSubmitError('Dữ liệu định danh (Họ tên, CCCD 12 số, SĐT 10 số) chưa đạt chuẩn quy định.');
      return;
    }

    setSubmitError(null);
    setFormLoading(true);
    try {
      const res = await precheckForm({
        procedureCode: canonicalProcedureCode,
        formType: selectedFormType,
        citizenCccd: cleanCccd,
        fullName: cleanFullName,
        dateOfBirth: dob,
        gender,
        cccdIssueDate: issueDate,
        address,
        formData: currentFormDataPayload,
      });
      setPrecheckResult(res);

      if (res.submissionId.startsWith('DRAFT_')) {
        const firstInvalid = res.fieldValidations?.find((v) => !v.valid);
        setVerifiedSnapshotHash(null);
        setSubmitError(
          firstInvalid?.errorMessage
            ? `Phát hiện lỗi tiền kiểm cục bộ: ${firstInvalid.errorMessage}`
            : 'Không thể kết nối hoặc xác thực với máy chủ UBND (chế độ ngoại tuyến / từ chối truy cập). Bản kiểm tra hiện tại chưa được máy chủ xác thực — vui lòng kiểm tra kết nối và thử lại.'
        );
        if (firstInvalid) {
          focusFirstInvalidPrecheckField(res.fieldValidations);
        }
        setFormWizardStep(2);
        return;
      }

      if (!res.overallValid) {
        const firstInvalid = res.fieldValidations?.find((v) => !v.valid);
        setVerifiedSnapshotHash(null);
        setSubmitError(
          firstInvalid?.errorMessage
            ? `Phát hiện lỗi tiền kiểm: ${firstInvalid.errorMessage}`
            : (res.blockingDocumentMessage || 'Vui lòng kiểm tra lại thông tin tờ khai và giấy tờ đối chiếu.')
        );
        focusFirstInvalidPrecheckField(res.fieldValidations);
        setFormWizardStep(2);
        return;
      }

      setVerifiedSnapshotHash(currentFingerprint);
      setSubmissionAttemptUuid(generateSubmissionAttemptUuid());
      setSubmittedDossier(null);
      setFormWizardStep(3);
    } catch {
      setSubmitError('Không thể kết nối hệ thống để kiểm tra tờ khai. Vui lòng thử lại.');
    } finally {
      setFormLoading(false);
    }
  };

  // Reuse the same idempotency key when retrying a precheck submission for the same ward.
  const submitDossierForWard = async (targetWard: WardItem) => {
    if (submitLoading || submittedDossier) return;
    const cleanProc = canonicalProcedureCode.trim().toUpperCase();
    if (
      selectedFormType === 'CT01' ||
      ['TTHC-CR-01', 'TTHC-CR-03', 'TTHC-CR-06', 'TTHC-CR-07', 'TTHC-CR-08'].includes(cleanProc)
    ) {
      setSubmitError(
        'Thủ tục cư trú (Mẫu CT01) được giải quyết tại Công an cấp xã hoặc qua VNeID / Cổng DVC Bộ Công an. Bản nháp SmartWard hỗ trợ kê khai & in mẫu A4, KHÔNG chuyển vào hàng đợi duyệt của UBND.'
      );
      return;
    }
    if (PROCEDURES_CATALOG.find((procedure) => procedure.code === cleanProc)?.submissionMode !== 'PRECHECK_ENABLED') {
      setSubmitError('Thủ tục này chỉ có hướng dẫn chuẩn bị và nơi nộp.');
      return;
    }
    if (!precheckResult || !precheckResult.overallValid || precheckResult.submissionId.startsWith('DRAFT_')) {
      setSubmitError('Vui lòng hoàn tất Kiểm tra tờ khai hợp lệ trước khi gửi hồ sơ.');
      setFormWizardStep(2);
      return;
    }
    if (verifiedSnapshotHash !== currentFingerprint) {
      setSubmitError('Bạn vừa chỉnh sửa nội dung tờ khai sau lần kiểm tra trước. Vui lòng bấm "Kiểm tra tờ khai" lại trước khi gửi.');
      setFormWizardStep(2);
      return;
    }

    const cleanCccd = cccd.trim();
    const cleanFullName = fullName.trim();
    const cleanPhone = phoneNumber.trim();
    const cleanEmail = citizenEmail.trim();
    if (cleanFullName.length < 3 || !/^\d{12}$/.test(cleanCccd) || !/^0\d{9}$/.test(cleanPhone)) {
      setSubmitError('Dữ liệu định danh (Họ tên, CCCD 12 số, SĐT 10 số) chưa đạt chuẩn quy định.');
      return;
    }

    const isWardSwitched = targetWard.code !== currentWard.code;
    const nextAttemptUuid = isWardSwitched ? generateSubmissionAttemptUuid() : submissionAttemptUuid;
    if (isWardSwitched) {
      setSubmissionAttemptUuid(nextAttemptUuid);
    }

    setSubmitError(null);
    setSubmitLoading(true);
    try {
      let submitRes: DossierSubmissionResponse;
      try {
        const baseSubmitPayload = {
          procedureCode: canonicalProcedureCode,
          wardCode: targetWard.code,
          citizenCccd: cleanCccd,
          formData: {...currentFormDataPayload, ...(currentFormDataPayload.householdMembers ? {householdMembers: JSON.parse(currentFormDataPayload.householdMembers)} : {})},
          precheckReport: precheckResult,
          vaultDocIds: ocr.vaultDocInfo?.docId ? [ocr.vaultDocInfo.docId] : [],
        };
        submitRes = await submitDossier(
          isWardSwitched
            ? { ...baseSubmitPayload, idempotencyKey: nextAttemptUuid }
            : { ...baseSubmitPayload, idempotencyKey: submissionAttemptUuid }
        );
      } catch (submitErr: any) {
        console.error('[DossierSubmissionFailed]', submitErr?.message);
        const serverMsg = submitErr?.response?.data?.message;
        const isLostResponseOrNetwork = !submitErr?.response;
        setSubmitError(
          isLostResponseOrNetwork
            ? 'Chưa xác nhận được kết quả gửi do gián đoạn kết nối. Bạn có thể bấm "Thử lại gửi hồ sơ" an toàn — hệ thống giữ cùng khóa chống trùng nên chỉ cấp duy nhất 01 mã hồ sơ.'
            : serverMsg || 'Chưa ghi nhận yêu cầu kiểm tra trước. Vui lòng kiểm tra thông tin và thử lại.'
        );
        return; // Dừng hẳn: không tạo bản ghi giả trên localStorage, không sinh mã hẹn hay QR
      }

      setSubmittedDossier(submitRes);
      setTrackingDossierCode(submitRes.dossierCode);
      if (cleanCccd.length >= 4) setTrackingLast4Cccd(cleanCccd.slice(-4));

      const now = new Date();
      const nowStr = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')} ${now.getDate().toString().padStart(2, '0')}/${(now.getMonth() + 1).toString().padStart(2, '0')}`;
      const issues = precheckResult.fieldValidations ? precheckResult.fieldValidations.filter((v) => !v.valid).map((v) => v.errorMessage || v.fieldName) : [];

      saveLiveSubmittedDossier({
        id: submitRes.dossierCode,
        citizenName: cleanFullName.toUpperCase(),
        procedure: canonicalProcedureCode,
        formType: resolveOfficerDisplayFormLabel(canonicalProcedureCode, selectedFormType),
        submittedAt: `Vừa gửi (${nowStr})`,
        status: 'PENDING',
        cccd: cleanCccd,
        citizenEmail: cleanEmail,
        contactPhone: cleanPhone,
        appointmentCode: undefined,
        errorCount: issues.length,
        wardName: targetWard.name,
        wardCode: targetWard.code,
        vaultToken: ocr.vaultDocInfo?.oneTimeToken,
        vaultDocId: ocr.vaultDocInfo?.docId,
        details: {
          dob: dob || 'Chưa cung cấp',
          gender: gender || 'Chưa xác định',
          address: address || targetWard.name,
          confidence: 99.0,
          sharpnessScore: ocr.visionGateResult?.sharpnessScore ?? undefined,
          templateMatched: ocr.visionGateResult?.templateMatched ?? undefined,
          issues,
          vaultToken: ocr.vaultDocInfo?.oneTimeToken,
        },
      });

      setMyDossiers(getLiveSubmittedDossiers());
      setEmailNotifications(getCitizenEmailNotifications());
    } finally {
      setSubmitLoading(false);
    }
  };

  const handleSubmitDossier = async () => {
    await submitDossierForWard(currentWard);
  };

  const handleWizardStepClick = (targetStep: 1 | 2 | 3) => {
    if (targetStep === 1) { setFormWizardStep(1); return; }
    if (targetStep === 2) {
      if (
        ocr.visionGateResult &&
        (ocr.visionGateResult.isBlurry ||
          ocr.visionGateResult.isTooDark ||
          ocr.visionGateResult.isGlared ||
          ocr.visionGateResult.isUnmeasured ||
          ocr.visionGateResult.qualityStatus === 'NOT_EVALUATED' ||
          !ocr.visionGateResult.templateMatched)
      ) {
        ocr.setOcrError('Ảnh tải lên ở Bước 1 chưa đạt chuẩn chất lượng. Vui lòng chụp lại ảnh rõ nét hoặc chọn chế độ "Nhập tay" trước khi sang Bước 2.');
        setFormWizardStep(1);
        return;
      }
      setFormWizardStep(2);
      return;
    }
    if (precheckResult && precheckResult.overallValid && !isPrecheckDirty) {
      setFormWizardStep(3);
      return;
    }
    void handlePrecheck();
  };

  const handleDownloadQrPassPdf = async () => {
    if (!qrPassRef.current) return;
    try {
      setIsExportingQrPass(true);
      const code = submittedDossier?.dossierCode || myDossiers[0]?.id || 'PHIEU-HEN';
      await exportElementToPdf(qrPassRef.current, `Phieu_Hen_So_Duyet_QR_${code}.pdf`);
    } catch (err) {
      console.error('Lỗi tải Phiếu hẹn PDF:', err);
    } finally {
      setIsExportingQrPass(false);
    }
  };

  return {
    paper, setPaper,
    selectedFormType, canonicalProcedureCode, formWizardStep, setFormWizardStep,
    showReferenceTable, setShowReferenceTable, showPrintModal, setShowPrintModal,
    showCccdQrModal, setShowCccdQrModal, qrDiscrepancies,
    fullName, setFullName, cccd, setCccd, dob, setDob, gender, setGender,
    issueDate, setIssueDate, address, setAddress, citizenEmail, setCitizenEmail, phoneNumber, setPhoneNumber,
    hostName, setHostName, hostCccd, setHostCccd, hostRelation, setHostRelation, declarationScope, setDeclarationScope,
    hospitalBirthDate, setHospitalBirthDate, motherName, setMotherName, hospitalMotherName, setHospitalMotherName,
    fatherName, setFatherName, parentsMarried, setParentsMarried, childEthnicity, setChildEthnicity,
    childNationality, setChildNationality, childBirthPlace, setChildBirthPlace, birthCertNumber, setBirthCertNumber,
    birthCertIssueDate, setBirthCertIssueDate, fatherDob, motherDob, fatherResidence, setFatherResidence, motherResidence, setMotherResidence,
    marriageMode, setMarriageMode, partnerName, setPartnerName, partnerCccd, setPartnerCccd, partnerDob, setPartnerDob,
    partnerGender, setPartnerGender, partnerAddress, setPartnerAddress, applicantEthnicity, setApplicantEthnicity,
    partnerEthnicity, setPartnerEthnicity, applicantNationality, partnerNationality, applicantMarriageCount, setApplicantMarriageCount,
    partnerMarriageCount, setPartnerMarriageCount, maritalCertPurpose, setMaritalCertPurpose, previousMaritalStatus, setPreviousMaritalStatus,
    divorceJudgmentNumber, setDivorceJudgmentNumber, divorceJudgmentDate, setDivorceJudgmentDate, deathCertNumber, setDeathCertNumber,
    deathCertDate, setDeathCertDate,
    disabilityLevel, setDisabilityLevel, householdStatus, setHouseholdStatus, bankAccount, setBankAccount,
    poorHouseholdBookNumber, setPoorHouseholdBookNumber, disabilityCertNumber, setDisabilityCertNumber,
    disabilityCertIssueDate, setDisabilityCertIssueDate, disabilityCertIssuer, setDisabilityCertIssuer,
    guardianName, setGuardianName, guardianCccd, setGuardianCccd, guardianRelation, setGuardianRelation,
    guardianPhone, setGuardianPhone, socialTargetGroup, setSocialTargetGroup, hasBhyt, setHasBhyt,
    bhytNumber, setBhytNumber, paymentMethod, setPaymentMethod,
    formLoading, submitLoading, isPrecheckDirty, submissionAttemptUuid,
    precheckResult, submittedDossier, submitError, formErrors, setFormErrors,
    isExportingQrPass, qrPassRef,
    dossierFullNameInputRef, dossierCccdInputRef, dossierDobInputRef,
    dossierAddressInputRef, dossierEmailInputRef, dossierPhoneInputRef,
    ocr,
    handleCccdQrSuccess, handleSelectFormType, handleWizardStepClick,
    handlePrecheck, handleSubmitDossier, handleSubmitDossierToWard: submitDossierForWard, handleDownloadQrPassPdf,
    clearAllFormInputs, restoreDraftState,
  };
}
