import { useRef, useState } from 'react';
import { uploadVaultDocument } from '../../api/client';
import { extractFormWithVision, type ExtractedFormFieldsResult } from '../../services/geminiClient';
import { analyzeImageQuality, type VisionQualityGateResult } from '../../services/tesseractOcr';
import { decodeQrFromImageFile } from '../../utils/qrImageDecoder';
import { executeWebFormUploadFlow } from './visionUploadPolicy';

export type CitizenFormType = 'CT01' | 'TK-KS' | 'TK-KH' | 'TK-BTXH';

export interface VaultDocInfo {
  docId: string;
  oneTimeToken: string;
  viewUrl: string;
  expiresAt?: string;
}

export interface FormOcrFieldSetters {
  setDeclarerName: (value: string) => void;
  resetBasicFields: () => void;
  setFullName: (v: string) => void;
  setCccd: (v: string) => void;
  setDob: (v: string) => void;
  setGender: (v: string) => void;
  setIssueDate: (v: string) => void;
  setAddress: (v: string) => void;
  setPhoneNumber: (v: string) => void;
  setReporterPhone: (v: string) => void;
  setHostName: (v: string) => void;
  setHostCccd: (v: string) => void;
  setHostRelation: (v: string) => void;
  setDeclarationScope: (v: string) => void;
  setHospitalBirthDate: (v: string) => void;
  setChildEthnicity: (v: string) => void;
  setChildNationality: (v: string) => void;
  setChildBirthPlace: (v: string) => void;
  setBirthCertNumber: (v: string) => void;
  setBirthCertIssueDate: (v: string) => void;
  setMotherName: (v: string) => void;
  setHospitalMotherName: (v: string) => void;
  setFatherName: (v: string) => void;
  setFatherResidence: (v: string) => void;
  setMotherResidence: (v: string) => void;
  setPartnerName: (v: string) => void;
  setPartnerCccd: (v: string) => void;
  setPartnerDob: (v: string) => void;
  setPartnerGender: (v: 'Nam' | 'Nữ') => void;
  setPartnerAddress: (v: string) => void;
  setMaritalCertPurpose: (v: string) => void;
  setApplicantEthnicity: (v: string) => void;
  setPartnerEthnicity: (v: string) => void;
  setDisabilityLevel: (v: 'NONE' | 'SEVERE' | 'EXTREMELY_SEVERE') => void;
  setHouseholdStatus: (v: 'NORMAL' | 'POOR' | 'NEAR_POOR') => void;
  setPoorHouseholdBookNumber: (v: string) => void;
  setDisabilityCertNumber: (v: string) => void;
  setDisabilityCertIssueDate: (v: string) => void;
  setGuardianName: (v: string) => void;
  setGuardianCccd: (v: string) => void;
  setGuardianRelation: (v: string) => void;
  setGuardianPhone: (v: string) => void;
  setBankAccount: (v: string) => void;
}

export function useFormOcrUpload(
  selectedFormType: CitizenFormType,
  wardName: string,
  setters: FormOcrFieldSetters
) {
  const [inputMode, setInputMode] = useState<'upload' | 'camera' | 'manual'>('upload');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isOcrProcessing, setIsOcrProcessing] = useState(false);
  const [ocrSuccess, setOcrSuccess] = useState(false);
  const [, setOcrConfidence] = useState<number | null>(null);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [ocrDetails, setOcrDetails] = useState<ExtractedFormFieldsResult | null>(null);
  const [visionGateResult, setVisionGateResult] = useState<VisionQualityGateResult | null>(null);
  const [canvasCheckedLocally, setCanvasCheckedLocally] = useState(false);
  const [vaultDocInfo, setVaultDocInfo] = useState<VaultDocInfo | null>(null);
  const [isVaultUploading, setIsVaultUploading] = useState(false);
  const [vaultUploadError, setVaultUploadError] = useState<string | null>(null);
  const [vaultOfflineNote, setVaultOfflineNote] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (file: File) => {
    if (!file) return;
    const lowerName = file.name.toLowerCase();
    const isSupported =
      file.type.startsWith('image/') ||
      file.type === 'application/pdf' ||
      file.type.includes('wordprocessingml') ||
      lowerName.endsWith('.docx') ||
      lowerName.endsWith('.pdf');
    if (!isSupported) {
      setOcrSuccess(false);
      setOcrError('Định dạng tệp chưa được hỗ trợ. Vui lòng chọn ảnh (PNG, JPG, JPEG, WEBP), tệp PDF hoặc tệp Word (.docx).');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setOcrSuccess(false);
      setOcrError('Tệp vượt quá giới hạn 5MB. Vui lòng nén nhỏ tệp hoặc chụp lại ảnh rồi tải lên lại.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setOcrSuccess(false);
    setOcrConfidence(null);
    setOcrError(null);
    setOcrDetails(null);
    setVisionGateResult(null);
    setVaultDocInfo(null);
    setVaultUploadError(null);
    setVaultOfflineNote(null);
    setCanvasCheckedLocally(false);
    setIsOcrProcessing(true);

    // TASK-056: NEVER call setters.resetBasicFields() here so citizen's typed draft is preserved
    // if the newly selected photo is blurry, glared, unmeasured, or the wrong document.
    let shouldUploadVault = false;
    try {
      const outcome = await executeWebFormUploadFlow({
        file,
        selectedFormType,
        wardName,
        setters,
        analyzeQuality: analyzeImageQuality,
        decodeQr: decodeQrFromImageFile,
        extractOcr: extractFormWithVision,
        onQualityMeasured: () => setCanvasCheckedLocally(true),
      });

      setVisionGateResult(outcome.visionGateResult);
      setOcrDetails(outcome.ocrDetails);
      setOcrSuccess(outcome.ok);
      setOcrConfidence(outcome.ocrConfidence);
      setOcrError(outcome.ocrError);
      shouldUploadVault = outcome.shouldUploadVault;
    } catch (err: any) {
      setOcrSuccess(false);
      setOcrConfidence(null);
      setOcrError('Không thể đọc nội dung ảnh: ' + (err?.message || 'Vui lòng nhập tay.'));
      shouldUploadVault = false;
    } finally {
      setIsOcrProcessing(false);
    }

    if (!shouldUploadVault) return;

    setIsVaultUploading(true);
    setVaultUploadError(null);
    setVaultOfflineNote(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const docType =
        selectedFormType === 'TK-KS'
          ? 'GIAY_CHUNG_SINH'
          : selectedFormType === 'TK-KH'
          ? 'GIAY_XAC_NHAN_DOC_THAN'
          : selectedFormType === 'TK-BTXH'
          ? 'SO_HO_NGHEO_KHUYET_TAT'
          : 'CT01_RESIDENCE_ATTACHMENT';
      formData.append('documentType', docType);

      const vaultRes = await uploadVaultDocument(formData);
      setVaultDocInfo({
        docId: vaultRes.documentId,
        oneTimeToken: vaultRes.oneTimeToken,
        viewUrl: vaultRes.viewUrl,
        expiresAt: vaultRes.expiresAt,
      });
    } catch (err: any) {
      const status = err?.response?.status;
      const hasBackendPayload = Boolean(err?.response?.data?.message || err?.response?.data?.error);
      const isNetworkOrOffline = !err?.response || err?.code === 'ERR_NETWORK' || (!hasBackendPayload && [500, 502, 504].includes(status));
      if (isNetworkOrOffline) {
        setVaultOfflineNote('Hệ thống lưu trữ đang bận — tệp vẫn được kiểm tra tạm trên máy.');
      } else {
        setVaultUploadError('Chưa thể lưu tệp tạm thời. Bạn vẫn có thể kiểm tra tờ khai.');
      }
    } finally {
      setIsVaultUploading(false);
    }
  };

  const handleRemoveFile = () => {
    setSelectedFile(null);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
    setOcrSuccess(false);
    setOcrConfidence(null);
    setOcrError(null);
    setOcrDetails(null);
    setVisionGateResult(null);
    setVaultDocInfo(null);
    setVaultUploadError(null);
    setVaultOfflineNote(null);
    setCanvasCheckedLocally(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleDragOver = (e: React.DragEvent) => { e.preventDefault(); setIsDragging(true); };
  const handleDragLeave = (e: React.DragEvent) => { e.preventDefault(); setIsDragging(false); };
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void handleFileChange(e.dataTransfer.files[0]);
    }
  };

  return {
    inputMode, setInputMode,
    selectedFile, previewUrl, isDragging,
    isOcrProcessing, ocrSuccess, setOcrSuccess, setOcrConfidence, ocrError, setOcrError, ocrDetails,
    visionGateResult, canvasCheckedLocally,
    vaultDocInfo, isVaultUploading, vaultUploadError, vaultOfflineNote,
    fileInputRef,
    handleFileChange, handleRemoveFile, handleDragOver, handleDragLeave, handleDrop,
  };
}
