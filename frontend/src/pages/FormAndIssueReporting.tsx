import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, ChevronDown, ChevronLeft } from 'lucide-react';
import { PROCEDURES_CATALOG } from '../data/proceduresCatalog';
import {
  getCitizenEmailNotifications,
  getLiveSubmittedDossiers,
  getLiveSubmittedIncidents,
  type EmailNotificationItem,
  type LiveCitizenIncident,
  type LiveFormDossier,
} from '../api/client';
import { useWard } from '../context/WardContext';
import { CccdQrScannerModal } from '../components/CccdQrScannerModal';
import { CivicIncidentTab } from '../features/civic-incident/CivicIncidentTab';
import { DossierTrackingTab } from '../features/dossier-tracking/DossierTrackingTab';
import { useSpeechReader } from '../features/citizen-forms/useSpeechReader';
import { useDossierTrackingHook } from '../features/citizen-forms/useDossierTrackingHook';
import { useIncidentReportingHook } from '../features/citizen-forms/useIncidentReportingHook';
import { useFormPrecheckWizard } from '../features/citizen-forms/useFormPrecheckWizard';
import { FormWizardStepper } from '../features/citizen-forms/FormWizardStepper';
import { FormStep1TemplateAndRules } from '../features/citizen-forms/FormStep1TemplateAndRules';
import { isWebVisionGateBlocked } from '../services/tesseractOcr';
import { FormStep1UploadSection } from '../features/citizen-forms/FormStep1UploadSection';
import { FormStep2FillSection } from '../features/citizen-forms/FormStep2FillSection';
import { FormStep3PrecheckReport } from '../features/citizen-forms/FormStep3PrecheckReport';
import { DossierWardConfirmModal } from '../features/citizen-forms/DossierWardConfirmModal';
import { FormStep3QrPassAndInbox } from '../features/citizen-forms/FormStep3QrPassAndInbox';
import { FormDraftBanner } from '../features/citizen-forms/FormDraftBanner';
import { useFormDraftStorage } from '../features/citizen-forms/useFormDraftStorage';
import { resolveSupportedFormTypeByProcedure } from '../features/citizen-forms/procedureFormMap';
import type { CitizenFormType } from '../features/citizen-forms/useFormOcrUpload';

const A4DocumentModal = React.lazy(() => import('../components/A4DocumentModal'));

/**
 * Citizen Portal Form Precheck Wizard, Field Incident Reporting & Dossier Tracking Shell.
 * Modularized under TASK-019 into focused hooks and step components (<400 lines each).
 */
export const FormAndIssueReporting: React.FC = () => {
  const { currentWard, allWards, setWard } = useWard();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [activeTab, setActiveTab] = useState<'form' | 'incident' | 'tracking'>(
    location.hash === '#incident' ? 'incident' : location.hash === '#tracking' ? 'tracking' : 'form'
  );
  const [showWardConfirmModal, setShowWardConfirmModal] = useState(false);
  const [myDossiers, setMyDossiers] = useState<LiveFormDossier[]>(() => getLiveSubmittedDossiers());
  const [myIncidents, setMyIncidents] = useState<LiveCitizenIncident[]>(() => getLiveSubmittedIncidents());
  const [emailNotifications, setEmailNotifications] = useState<EmailNotificationItem[]>(() => getCitizenEmailNotifications());

  useEffect(() => {
    setActiveTab(
      location.hash === '#incident' ? 'incident' : location.hash === '#tracking' ? 'tracking' : 'form'
    );
    setMyDossiers(getLiveSubmittedDossiers());
    setMyIncidents(getLiveSubmittedIncidents());
    setEmailNotifications(getCitizenEmailNotifications());
  }, [location.hash, location.pathname]);

  const { speakingId, toggleSpeech } = useSpeechReader();
  const tracking = useDossierTrackingHook(setMyDossiers);
  const incident = useIncidentReportingHook(currentWard, activeTab, setMyIncidents);

  const urlCodeParam = searchParams.get('code')?.trim().toUpperCase();
  useEffect(() => {
    if (urlCodeParam) {
      tracking.setTrackingDossierCode(urlCodeParam);
    }
  }, [urlCodeParam]);

  const urlProc = searchParams.get('procedure')?.trim().toUpperCase();
  const mappedFromProc = resolveSupportedFormTypeByProcedure(urlProc);
  const urlType = searchParams.get('type')?.toUpperCase();
  const initialType: CitizenFormType =
    mappedFromProc ||
    (urlType === 'TK-KS' || urlType === 'TK-KH' || urlType === 'TK-BTXH' || urlType === 'CT01'
      ? urlType
      : 'CT01');

  // TASK-052: Validate ?ward= against commune catalog and persist across reloads
  const urlWardParam = searchParams.get('ward')?.trim().toUpperCase();
  useEffect(() => {
    if (!urlWardParam || urlWardParam === 'AG_PROVINCE') return;
    const validMatch = allWards.find((w) => w.code.toUpperCase() === urlWardParam);
    if (validMatch && validMatch.code !== currentWard.code) {
      setWard(validMatch);
    }
  }, [urlWardParam, allWards, currentWard.code, setWard]);

  // TASK-061: Apply emergency handover (?category=ROAD_DAMAGE&fromEmergency=1&lat=...&lon=...)
  const urlIncidentCat = searchParams.get('category')?.trim().toUpperCase();
  const urlLat = searchParams.get('lat');
  const urlLon = searchParams.get('lon');
  const fromEmergency = searchParams.get('fromEmergency') === '1';
  useEffect(() => {
    if (urlIncidentCat && ['ROAD_DAMAGE', 'FLOODING', 'LIGHTING_ELECTRICAL', 'ENVIRONMENT', 'ORDER_SECURITY', 'TRAFFIC_ACCIDENT'].includes(urlIncidentCat)) {
      incident.setCategory(urlIncidentCat);
    }
    const parsedLat = urlLat ? Number(urlLat) : NaN;
    const parsedLon = urlLon ? Number(urlLon) : NaN;
    if (Number.isFinite(parsedLat) && Number.isFinite(parsedLon)) {
      incident.handleLocationChange(parsedLat, parsedLon, 'GPS', 15);
    }
  }, [urlIncidentCat, urlLat, urlLon]);

  const wizard = useFormPrecheckWizard({
    currentWard,
    initialType,
    searchTypeParam: mappedFromProc || searchParams.get('type'),
    procedureCodeParam: urlProc,
    agentDraftState: (location.state as any)?.agentDraft,
    setActiveTab,
    setReporterPhone: incident.setReporterPhone,
    myDossiers,
    setMyDossiers,
    setEmailNotifications,
    setTrackingDossierCode: tracking.setTrackingDossierCode,
    setTrackingLast4Cccd: tracking.setTrackingLast4Cccd,
  });

  const draft = useFormDraftStorage({
    selectedFormType: wizard.selectedFormType,
    canonicalProcedureCode: wizard.canonicalProcedureCode,
    wardCode: currentWard.code,
    wardName: currentWard.name,
    formWizardStep: wizard.formWizardStep,
    parentsMarried: wizard.parentsMarried,
    marriageMode: wizard.marriageMode,
    sessionSnapshot: {
      paper: wizard.paper,
      formType: wizard.selectedFormType,
      fullName: wizard.fullName,
      cccd: wizard.cccd,
      dob: wizard.dob,
      gender: wizard.gender,
      issueDate: wizard.issueDate,
      address: wizard.address,
      phoneNumber: wizard.phoneNumber,
      citizenEmail: wizard.citizenEmail,
      hospitalBirthDate: wizard.hospitalBirthDate,
      motherName: wizard.motherName,
      hospitalMotherName: wizard.hospitalMotherName,
      motherResidence: wizard.motherResidence,
      fatherName: wizard.fatherName,
      fatherResidence: wizard.fatherResidence,
      childBirthPlace: wizard.childBirthPlace,
      birthCertNumber: wizard.birthCertNumber,
      birthCertIssueDate: wizard.birthCertIssueDate,
    },
    submittedDossierCode: wizard.submittedDossier?.dossierCode || null,
    onRestoreDraft: (meta, pii) => {
      const targetWard = allWards.find((w) => w.code.toUpperCase() === meta.wardCode.toUpperCase());
      if (targetWard && targetWard.code !== currentWard.code) {
        setWard(targetWard);
      }
      wizard.restoreDraftState(meta, pii);
    },
    onClearFields: wizard.clearAllFormInputs,
  });

  const switchTab = (tab: 'form' | 'incident' | 'tracking') => {
    setActiveTab(tab);
    navigate({ pathname: location.pathname, search: location.search, hash: tab }, { replace: true });
  };

  const procedure = PROCEDURES_CATALOG.find((item) => item.code === wizard.canonicalProcedureCode);
  const title = activeTab === 'incident' ? 'Gửi phản ánh'
    : activeTab === 'tracking' ? 'Hồ sơ của tôi'
    : procedure?.name.replace(/^Thủ tục /i, '') || 'Chuẩn bị tờ khai';

  return (
    <main className="bg-slate-50 min-h-[calc(100dvh-4rem)] px-4 py-5 sm:px-6 sm:py-8">
      <div className="flex flex-col w-full max-w-5xl mx-auto gap-5">
        <header className="border-b border-slate-200 pb-4">
          {activeTab === 'form' && (
            <Link to="/citizen/procedures" className="inline-flex min-h-9 items-center gap-1 rounded text-sm font-medium text-[#9F0C1E] hover:underline gov-focus-ring">
              <ChevronLeft aria-hidden="true" className="size-4" />
              Tất cả thủ tục
            </Link>
          )}
          <h1 className="text-2xl font-semibold text-slate-900 first-letter:uppercase sm:text-3xl">{title}</h1>
          {activeTab !== 'tracking' && <p className="mt-1 text-sm text-slate-600">{currentWard.name}</p>}
        </header>

        {activeTab === 'form' && (
          <section className="flex flex-col gap-5 animate-fadeIn">
            <FormWizardStepper
              formWizardStep={wizard.formWizardStep}
              hasPrecheckResult={Boolean(wizard.precheckResult?.overallValid && !wizard.isPrecheckDirty)}
              onStepClick={wizard.handleWizardStepClick}
            />

            <FormDraftBanner
              selectedFormType={wizard.selectedFormType}
              currentWardCode={currentWard.code}
              formWizardStep={wizard.formWizardStep}
              savedDraftMeta={draft.savedDraftMeta}
              preparedDocs={draft.preparedDocs}
              draftNotice={draft.draftNotice}
              hasSubmittedDossier={Boolean(wizard.submittedDossier)}
              onTogglePreparedDoc={draft.togglePreparedDoc}
              onSaveForLater={draft.handleSaveForLater}
              onResumeDraft={draft.handleResumeSavedDraft}
              onClearDraft={draft.handleClearDraft}
            />

            {wizard.formWizardStep === 1 && (
              <div className="flex flex-col gap-5">
                {!mappedFromProc && (
                  <FormStep1TemplateAndRules
                    selectedFormType={wizard.selectedFormType}
                    onSelectFormType={wizard.handleSelectFormType}
                    showReferenceTable={wizard.showReferenceTable}
                    onToggleReferenceTable={() => wizard.setShowReferenceTable((prev) => !prev)}
                    speakingId={speakingId}
                    toggleSpeech={toggleSpeech}
                  />
                )}
                <div className="flex justify-start">
                  <button
                    type="button"
                    onClick={() => wizard.handleWizardStepClick(2)}
                    disabled={isWebVisionGateBlocked(wizard.ocr.visionGateResult)}
                    className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#B90E23] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#8F0A1B] disabled:bg-slate-500 sm:w-auto gov-focus-ring"
                  >
                    Bắt đầu điền tờ khai <ArrowRight aria-hidden="true" className="size-4" />
                  </button>
                </div>
                <details open={wizard.ocr.selectedFile ? true : undefined} className="group rounded-xl border border-slate-200 bg-white">
                  <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-4 py-2 text-sm font-medium text-slate-800 gov-focus-ring">
                    Quét CCCD, tải ảnh hoặc xem mẫu in
                    <ChevronDown aria-hidden="true" className="size-4 shrink-0 group-open:rotate-180" />
                  </summary>
                  <FormStep1UploadSection
                    selectedFormType={wizard.selectedFormType}
                    inputMode={wizard.ocr.inputMode}
                    setInputMode={wizard.ocr.setInputMode}
                    selectedFile={wizard.ocr.selectedFile}
                    previewUrl={wizard.ocr.previewUrl}
                    isDragging={wizard.ocr.isDragging}
                    isOcrProcessing={wizard.ocr.isOcrProcessing}
                    ocrSuccess={wizard.ocr.ocrSuccess}
                    ocrError={wizard.ocr.ocrError}
                    ocrDetails={wizard.ocr.ocrDetails}
                    visionGateResult={wizard.ocr.visionGateResult}
                    canvasCheckedLocally={wizard.ocr.canvasCheckedLocally}
                    vaultDocInfo={wizard.ocr.vaultDocInfo}
                    isVaultUploading={wizard.ocr.isVaultUploading}
                    vaultUploadError={wizard.ocr.vaultUploadError}
                    vaultOfflineNote={wizard.ocr.vaultOfflineNote}
                    fileInputRef={wizard.ocr.fileInputRef}
                    fullName={wizard.fullName}
                    cccd={wizard.cccd}
                    dob={wizard.dob}
                    gender={wizard.gender}
                    address={wizard.address}
                    handleFileChange={wizard.ocr.handleFileChange}
                    handleRemoveFile={wizard.ocr.handleRemoveFile}
                    handleDragOver={wizard.ocr.handleDragOver}
                    handleDragLeave={wizard.ocr.handleDragLeave}
                    handleDrop={wizard.ocr.handleDrop}
                    onOpenQrModal={() => wizard.setShowCccdQrModal(true)}
                    onOpenPrintModal={() => wizard.setShowPrintModal(true)}
                  />
                </details>
              </div>
            )}

            {wizard.formWizardStep === 2 && <FormStep2FillSection wizard={wizard} />}

            {wizard.formWizardStep === 3 && (
              <div className="flex flex-col gap-4">
                <FormStep3PrecheckReport
                  currentWard={currentWard}
                  canonicalProcedureCode={wizard.canonicalProcedureCode}
                  precheckResult={wizard.precheckResult}
                  submittedDossier={wizard.submittedDossier}
                  isPrecheckDirty={wizard.isPrecheckDirty}
                  submitLoading={wizard.submitLoading}
                  submitError={wizard.submitError}
                  speakingId={speakingId}
                  toggleSpeech={toggleSpeech}
                  onEditStep2={() => wizard.setFormWizardStep(2)}
                  onSubmitDossier={() => {
                    if (!wizard.submitLoading && !wizard.submittedDossier) {
                      setShowWardConfirmModal(true);
                    }
                  }}
                  onOpenPrintModal={() => wizard.setShowPrintModal(true)}
                  onDownloadReceipt={() => void wizard.handleDownloadQrPassPdf()}
                  isExportingReceipt={wizard.isExportingQrPass}
                  onOpenTrackingTab={() => {
                    switchTab('tracking');
                    void tracking.handleTrackDossier();
                  }}
                />
                {(wizard.submittedDossier || emailNotifications.length > 0) && (
                  <details open={Boolean(wizard.submittedDossier)} className="rounded-xl border border-slate-200 bg-white p-4">
                    <summary className="cursor-pointer rounded text-sm font-medium text-slate-800 gov-focus-ring">
                      Phiếu xác nhận, mã QR và thông báo hồ sơ
                    </summary>
                    <div className="mt-4">
                      <FormStep3QrPassAndInbox
                        currentWard={currentWard}
                        myDossiers={myDossiers}
                        setMyDossiers={setMyDossiers}
                        submittedDossier={wizard.submittedDossier}
                        trackingDossierCode={tracking.trackingDossierCode}
                        trackingLast4Cccd={tracking.trackingLast4Cccd}
                        qrPassRef={wizard.qrPassRef}
                        isExportingQrPass={wizard.isExportingQrPass}
                        onDownloadQrPassPdf={() => void wizard.handleDownloadQrPassPdf()}
                        emailNotifications={emailNotifications}
                      />
                    </div>
                  </details>
                )}
              </div>
            )}
          </section>
        )}

        {activeTab === 'incident' && (
          <CivicIncidentTab
            currentWard={currentWard}
            manualWardCode={incident.manualWardCode}
            setManualWardCode={incident.setManualWardCode}
            handleGetLocation={incident.handleGetLocation}
            gpsLoading={incident.gpsLoading}
            handleSimulateCrossWardGps={incident.handleSimulateCrossWardGps}
            unverifiedSampleWard={incident.unverifiedSampleWard}
            locationSource={incident.locationSource}
            addressText={incident.addressText}
            setAddressText={incident.handleAddressTextChange}
            resolvedJurisdiction={incident.resolvedJurisdiction}
            manualWardSelectRef={incident.manualWardSelectRef}
            setLatitude={incident.setLatitude}
            setLongitude={incident.setLongitude}
            category={incident.category}
            setCategory={incident.setCategory}
            urgency={incident.urgency}
            setUrgency={incident.setUrgency}
            description={incident.description}
            setDescription={incident.setDescription}
            phoneInputRef={incident.phoneInputRef}
            reporterPhone={incident.reporterPhone}
            setReporterPhone={incident.setReporterPhone}
            phoneError={incident.phoneError}
            setPhoneError={incident.setPhoneError}
            isValidPhone={incident.isValidPhone}
            handleReport={incident.handleReport}
            reportLoading={incident.reportLoading}
            gpsScanBanner={incident.gpsScanBanner}
            gpsAccuracy={incident.gpsAccuracy}
            latitude={incident.latitude}
            longitude={incident.longitude}
            incidentMapContainerRef={incident.incidentMapContainerRef}
            reportResult={incident.reportResult}
            myIncidents={myIncidents}
            userGpsLocation={incident.userGpsLocation}
            onLocationChange={(lat, lon, src, acc) => {
              incident.setIncidentErrors((prev) => ({ ...prev, locationSource: '' }));
              incident.handleLocationChange(lat, lon, src, acc);
            }}
            onRecenterToGps={incident.handleRecenterToGps}
            isAddressManuallyEdited={incident.isAddressManuallyEdited}
            isGeocodingAddress={incident.isGeocodingAddress}
            onResetAddressFromPin={incident.handleResetAddressFromPin}
            incidentErrors={incident.incidentErrors}
            onClearIncidentError={(field) => incident.setIncidentErrors((prev) => ({ ...prev, [field]: '' }))}
            incidentPhotos={incident.incidentPhotos}
            onAddIncidentPhotos={incident.handleAddIncidentPhotos}
            onRemoveIncidentPhoto={incident.handleRemoveIncidentPhoto}
            fromEmergency={fromEmergency}
            onOpenEmergencyHelp={() => {
              const params = new URLSearchParams();
              params.set('fromTrafficReport', '1');
              const wardCode = incident.resolvedJurisdiction.ward?.code || currentWard.code;
              if (wardCode) params.set('ward', wardCode);
              if (Number.isFinite(incident.latitude) && Number.isFinite(incident.longitude)) {
                params.set('lat', incident.latitude.toFixed(6));
                params.set('lon', incident.longitude.toFixed(6));
              }
              navigate(`/emergency?${params.toString()}`);
            }}
          />
        )}

        {activeTab === 'tracking' && (
          <DossierTrackingTab
            currentWard={currentWard}
            handleTrackDossier={tracking.handleTrackDossier}
            trackingDossierCode={tracking.trackingDossierCode}
            setTrackingDossierCode={tracking.setTrackingDossierCode}
            trackingLast4Cccd={tracking.trackingLast4Cccd}
            setTrackingLast4Cccd={tracking.setTrackingLast4Cccd}
            trackingError={tracking.trackingError}
            trackingLoading={tracking.trackingLoading}
            myDossiers={myDossiers}
            trackingResult={tracking.trackingResult}
            verifiedLast4Cccd={tracking.verifiedLast4Cccd}
            onOpenRecentDossier={tracking.openRecentDossier}
            onSupplementSubmitted={tracking.acceptSupplementResult}
            trackingFieldErrors={tracking.trackingFieldErrors}
            onClearTrackingError={(field) => tracking.setTrackingFieldErrors((prev) => ({ ...prev, [field]: '' }))}
          />
        )}

        {wizard.showPrintModal && (
          <React.Suspense fallback={null}>
            <A4DocumentModal
              isOpen={wizard.showPrintModal}
              onClose={() => wizard.setShowPrintModal(false)}
              formType={wizard.selectedFormType}
              procedureCode={
                wizard.selectedFormType === 'CT01' ? 'TTHC-CR-01'
                  : wizard.selectedFormType === 'TK-KS' ? 'TTHC-HT-01'
                  : wizard.selectedFormType === 'TK-KH' ? (wizard.marriageMode === 'MARRIAGE_REGISTRATION' ? 'TTHC-HT-02' : 'TTHC-HT-11')
                  : 'TTHC-BT-01'
              }
              marriageMode={wizard.marriageMode}
              procedureTitle={
                wizard.selectedFormType === 'CT01'
                  ? 'Tờ khai thay đổi thông tin cư trú (Mẫu CT01 - TT 66/2023 & TT 53/2025/TT-BCA)'
                  : wizard.selectedFormType === 'TK-KS'
                  ? 'Tờ khai đăng ký khai sinh (Phụ lục 5 - Thông tư 04/2024/TT-BTP & TT 04/2020/TT-BTP)'
                  : wizard.selectedFormType === 'TK-KH'
                  ? (wizard.marriageMode === 'MARRIAGE_REGISTRATION'
                      ? 'Tờ khai đăng ký kết hôn (Phụ lục 5 - Thông tư 04/2024/TT-BTP)'
                      : 'Tờ khai cấp Giấy xác nhận tình trạng hôn nhân (Phụ lục 5 - Thông tư 04/2024/TT-BTP)')
                  : 'Tờ khai thông tin đề nghị trợ cấp xã hội (Nghị định 20/2021/NĐ-CP, NĐ 76/2024 & Luật BHXH 2024)'
              }
              legalBasis={
                wizard.selectedFormType === 'CT01' ? 'Theo Thông tư số 66/2023/TT-BCA & Thông tư số 53/2025/TT-BCA của Bộ Công an'
                  : wizard.selectedFormType === 'TK-KS' ? 'Theo Thông tư số 04/2024/TT-BTP (sửa đổi, bổ sung Thông tư số 04/2020/TT-BTP) của Bộ Tư pháp'
                  : wizard.selectedFormType === 'TK-KH' ? 'Theo Luật Hôn nhân và Gia đình 2014 & Thông tư 04/2024/TT-BTP (sửa đổi TT 04/2020/TT-BTP)'
                  : 'Theo Nghị định số 20/2021/NĐ-CP, Nghị định số 76/2024/NĐ-CP & Luật BHXH 2024'
              }
              initialData={{
                ...wizard.paper.fields, householdMembers: wizard.paper.members,
                applicantName: wizard.paper.fields.declarerName, applicantRelation: wizard.paper.fields.declarerRelation,
                applicantResidence: wizard.address, birthDateInWords: wizard.paper.fields.childDobInWords, hometown: wizard.paper.fields.childHometown,
                fullName: wizard.fullName, gender: wizard.gender, dob: wizard.dob, idNumber: wizard.cccd,
                phone: wizard.phoneNumber, address: wizard.address,
                hostName: wizard.hostName, hostCccd: wizard.hostCccd, hostRelation: wizard.hostRelation, declarationScope: wizard.declarationScope,
                childName: wizard.selectedFormType === 'TK-KS' ? wizard.fullName : undefined,
                birthDate: wizard.selectedFormType === 'TK-KS' ? wizard.dob : undefined,
                birthPlace: wizard.childBirthPlace, childEthnicity: wizard.childEthnicity, childNationality: wizard.childNationality,
                birthCertNumber: wizard.birthCertNumber, birthCertIssueDate: wizard.birthCertIssueDate,
                fatherName: wizard.fatherName, fatherDob: wizard.paper.fields.fatherYear || wizard.fatherDob, fatherResidence: wizard.fatherResidence,
                motherName: wizard.motherName, motherDob: wizard.paper.fields.motherYear || wizard.motherDob, motherResidence: wizard.motherResidence,
                spouseName: wizard.partnerName, spouseDob: wizard.partnerDob, spouseGender: wizard.partnerGender,
                spouseIdNumber: wizard.partnerCccd, spouseAddress: wizard.partnerAddress,
                applicantEthnicity: wizard.applicantEthnicity, spouseEthnicity: wizard.partnerEthnicity,
                applicantNationality: wizard.paper.fields.applicantNationality, spouseNationality: wizard.paper.fields.partnerNationality,
                applicantMarriageCount: wizard.applicantMarriageCount, spouseMarriageCount: wizard.partnerMarriageCount,
                issueDate: wizard.issueDate, maritalCertPurpose: wizard.maritalCertPurpose,
                divorceJudgmentNumber: wizard.divorceJudgmentNumber, divorceJudgmentDate: wizard.divorceJudgmentDate,
                deathCertNumber: wizard.deathCertNumber, deathCertDate: wizard.deathCertDate,
                householdStatus: wizard.householdStatus, poorHouseholdBookNumber: wizard.poorHouseholdBookNumber,
                disabilityLevel: wizard.disabilityLevel, disabilityCertNumber: wizard.disabilityCertNumber,
                disabilityCertIssueDate: wizard.disabilityCertIssueDate, disabilityCertIssuer: wizard.disabilityCertIssuer,
                bankAccount: wizard.bankAccount, guardianName: wizard.guardianName, guardianCccd: wizard.guardianCccd,
                guardianRelation: wizard.guardianRelation, guardianPhone: wizard.guardianPhone,
                socialTargetGroup: wizard.socialTargetGroup, hasBhyt: wizard.hasBhyt, bhytNumber: wizard.bhytNumber, paymentMethod: wizard.paymentMethod,
              }}
            />
          </React.Suspense>
        )}

        <CccdQrScannerModal
          isOpen={wizard.showCccdQrModal}
          onClose={() => wizard.setShowCccdQrModal(false)}
          onScanSuccess={wizard.handleCccdQrSuccess}
          currentFormData={{
            cccd: wizard.cccd, fullName: wizard.selectedFormType === 'TK-KS' ? wizard.paper.fields.declarerName : wizard.fullName,
            dob: wizard.selectedFormType === 'TK-KS' ? undefined : wizard.dob,
            gender: wizard.selectedFormType === 'TK-KS' ? undefined : wizard.gender, address: wizard.address, issueDate: wizard.issueDate,
          }}
        />

        <DossierWardConfirmModal
          open={showWardConfirmModal}
          currentWard={currentWard}
          allWards={allWards}
          procedureCode={wizard.canonicalProcedureCode}
          submitting={wizard.submitLoading}
          onCancel={() => setShowWardConfirmModal(false)}
          onConfirm={(confirmedWard) => {
            setShowWardConfirmModal(false);
            if (confirmedWard.code !== currentWard.code) {
              setWard(confirmedWard);
            }
            void wizard.handleSubmitDossierToWard(confirmedWard);
          }}
        />
      </div>
    </main>
  );
};

export default FormAndIssueReporting;
