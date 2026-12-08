/**
 * SmartWard AI Mobile — Hồ sơ của tôi: Tra cứu / Bổ sung hồ sơ, Ví Phiếu Hẹn Mã QR & Hộp thư (MOB-4.1 -> MOB-4.5)
 * - Tra cứu & bổ sung hồ sơ xuyên thiết bị (Web <-> Mobile) qua POST /api/v1/dossiers/track và /supplement
 * - Tự động đồng bộ trạng thái & Pull-to-Refresh vào expo-sqlite (wallet_qr_passes)
 * - Xuất trình Phiếu Hẹn Mã QR 100% Offline & Tải .PDF trực tiếp (tuyệt đối 0 nút In trực tiếp)
 * - Hộp thư Thông báo Email từ Cán bộ (Miễn phí 100% • 0 SMS/Zalo)
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRoute } from '@react-navigation/native';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  FilePlus2,
  FileUp,
  Mail,
  QrCode,
  RefreshCw,
  Search,
  Send,
  Trash2,
} from 'lucide-react-native';
import {
  submitCitizenDossierSupplement,
  trackCitizenDossier,
  uploadVaultDocument,
} from '../api/client';
import { syncWalletQrPassesFromServer } from '../api/offlineSyncManager';
import { ElectronicQrPassCard } from '../components/ElectronicQrPassCard';
import { useAccessibility } from '../context/AccessibilityContext';
import { useWard } from '../context/WardContext';
import { getWardByCode } from '../core/angiangWards';
import { maskCccdNumber } from '../core/cccdQrParser';
import {
  formatMobileSlaDeadline,
  getDossierStatusVietnamese,
} from '../core/qrPassPdfExporter';
import { resizeImageForUpload } from '../core/visionQualityGate';
import { registerDossierPushSubscription } from '../services/pushNotifications';
import {
  getAllWalletQrPasses,
  upsertWalletQrPass,
  walletQrForTracking,
  type WalletQrPassRow,
} from '../storage/sqliteDb';
import { useResponsivePhone } from '../theme/responsive';
import { COLORS, MIN_TOUCH_TARGET, RADIUS, SPACING } from '../theme/tokens';
import type { DossierTrackingResponse } from '../types/api.types';

export interface DossierAndQrPassScreenProps {
  prefillDossierCode?: string;
  prefillLast4Cccd?: string;
  autoTrack?: boolean;
}

interface SupplementPendingFile {
  id: string;
  uri: string;
  fileName: string;
  mimeType: string;
  webFile?: unknown;
  token?: string;
  uploadError?: string;
}

function createSupplementIdempotencyKey(dossierCode: string): string {
  return `MOB-SUP-${dossierCode.trim().toUpperCase()}-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

function formatIsoVi(iso?: string | null): string {
  if (!iso) return 'Vừa cập nhật';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString('vi-VN');
}

export const DossierAndQrPassScreen: React.FC<DossierAndQrPassScreenProps> = (props) => {
  const route = useRoute();
  const routeParams = (route?.params || {}) as DossierAndQrPassScreenProps;
  const { currentWard } = useWard();
  const { typography, fontScaleMode } = useAccessibility();
  const responsive = useResponsivePhone(fontScaleMode);
  const insets = useSafeAreaInsets();
  const keyboardVerticalOffset = Platform.OS === 'ios' ? insets.top + 104 : 0;

  const [passes, setPasses] = useState<WalletQrPassRow[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  // Cross-device tracking inputs (MOB-4.1)
  const [dossierCodeInput, setDossierCodeInput] = useState(
    props.prefillDossierCode || routeParams.prefillDossierCode || ''
  );
  const [last4Input, setLast4Input] = useState(
    props.prefillLast4Cccd || routeParams.prefillLast4Cccd || ''
  );
  const [activeLookupLast4, setActiveLookupLast4] = useState('');
  const [isTracking, setIsTracking] = useState(false);
  const [trackNotice, setTrackNotice] = useState<{
    type: 'ok' | 'err' | 'warn';
    text: string;
  } | null>(null);

  // Active tracked dossier state from backend (always authoritative over offline cache)
  const [activeTrackedDossier, setActiveTrackedDossier] =
    useState<DossierTrackingResponse | null>(null);

  // Supplement submission state
  const [citizenNote, setCitizenNote] = useState('');
  const [birthCertNumber, setBirthCertNumber] = useState('');
  const [supplementFiles, setSupplementFiles] = useState<SupplementPendingFile[]>([]);
  const [isSubmittingSupplement, setIsSubmittingSupplement] = useState(false);
  const [supplementNotice, setSupplementNotice] = useState<{
    type: 'ok' | 'err' | 'warn';
    text: string;
  } | null>(null);

  const supplementIdempotencyKeyRef = useRef<string | null>(null);
  const supplementInFlightRef = useRef(false);
  const lastAutoTrackSignatureRef = useRef<string>('');

  const loadLocalPasses = useCallback(async () => {
    const rows = await getAllWalletQrPasses();
    setPasses(rows);
  }, []);

  const persistTrackingResultToWallet = useCallback(
    async (tracked: DossierTrackingResponse, cleanLast4: string) => {
      const existing = passes.find((p) => p.dossier_code === tracked.dossierCode);
      const resolvedWard = getWardByCode(tracked.wardCode);
      const requestedItemsJson = Array.isArray(tracked.requestedSupplementItems)
        ? JSON.stringify(tracked.requestedSupplementItems)
        : null;

      const row: WalletQrPassRow = {
        dossier_code: tracked.dossierCode,
        appointment_code: tracked.appointmentCode || null,
        procedure_code: tracked.procedureCode,
        procedure_name: tracked.procedureName || tracked.procedureCode,
        ward_code: tracked.wardCode || currentWard.code,
        ward_name: resolvedWard?.name || existing?.ward_name || currentWard.name,
        citizen_name: existing?.citizen_name || 'Công dân tra cứu',
        citizen_cccd_mask:
          tracked.citizenCccd ||
          existing?.citizen_cccd_mask ||
          maskCccdNumber(`00000000${cleanLast4}`),
        citizen_last4: cleanLast4,
        citizen_email: existing?.citizen_email || null,
        status: tracked.status || 'PENDING',
        officer_feedback: tracked.officerFeedback || null,
        sla_deadline: tracked.slaDeadline || null,
        qr_payload: walletQrForTracking(
          tracked,
          tracked.appointmentCode,
          tracked.wardCode || currentWard.code
        ),
        synced_at: Date.now(),
        requested_supplement_items_json: requestedItemsJson,
        supplement_count: tracked.supplementCount ?? 0,
        supplemented_at: tracked.supplementedAt ?? null,
        official_receipt_no: tracked.officialReceiptNo ?? null,
        receiving_agency: tracked.receivingAgency ?? null,
        receipt_verified: tracked.receiptVerified ? 1 : 0,
      };

      await upsertWalletQrPass(row);
      await loadLocalPasses();
    },
    [currentWard.code, currentWard.name, loadLocalPasses, passes]
  );

  const performTrackDossier = useCallback(
    async (rawCode: string, rawLast4: string, clearInputsAfterSuccess = false) => {
      const cleanCode = rawCode.trim().toUpperCase();
      const cleanLast4 = rawLast4.trim().slice(-4);

      if (!cleanCode) {
        setTrackNotice({
          type: 'err',
          text: 'Vui lòng nhập Mã hồ sơ (VD: HS-20261208-0001).',
        });
        return;
      }
      if (!/^\d{4}$/.test(cleanLast4)) {
        setTrackNotice({
          type: 'err',
          text: 'Vui lòng nhập đúng 4 số cuối CCCD.',
        });
        return;
      }

      setIsTracking(true);
      setTrackNotice(null);
      try {
        const tracked = await trackCitizenDossier({
          dossierCode: cleanCode,
          last4Cccd: cleanLast4,
        });

        setActiveTrackedDossier(tracked);
        setActiveLookupLast4(cleanLast4);
        supplementIdempotencyKeyRef.current = null;
        setSupplementNotice(null);
        await persistTrackingResultToWallet(tracked, cleanLast4);

        void registerDossierPushSubscription({
          dossierCode: tracked.dossierCode,
          wardCode: tracked.wardCode || currentWard.code,
        }).catch(() => undefined);

        if (clearInputsAfterSuccess) {
          setDossierCodeInput(tracked.dossierCode);
          setLast4Input(cleanLast4);
        }

        const statusUpper = (tracked.status || 'PENDING').toUpperCase();
        setTrackNotice({
          type: statusUpper === 'SUPPLEMENT_REQUIRED' ? 'warn' : 'ok',
          text:
            statusUpper === 'SUPPLEMENT_REQUIRED'
              ? `Hồ sơ ${tracked.dossierCode} đang Cần bổ sung. Vui lòng xem yêu cầu và gửi bổ sung bên dưới.`
              : `Đã đồng bộ trạng thái mới nhất của hồ sơ ${tracked.dossierCode} từ máy chủ.`,
        });
      } catch (err: unknown) {
        const errStatus = (err as { response?: { status?: number } })?.response?.status;
        if (errStatus === 401 || errStatus === 403 || errStatus === 404) {
          setTrackNotice({
            type: 'err',
            text: 'Mã hồ sơ hoặc 4 số cuối CCCD không khớp. Không thể mở hồ sơ.',
          });
        } else {
          setTrackNotice({
            type: 'err',
            text: 'Không tìm thấy hồ sơ hoặc máy chủ đang ngoại tuyến. Vui lòng kiểm tra lại Mã hồ sơ & 4 số cuối CCCD.',
          });
        }
      } finally {
        setIsTracking(false);
      }
    },
    [currentWard.code, persistTrackingResultToWallet]
  );

  const handleSyncAll = useCallback(async () => {
    setRefreshing(true);
    try {
      await syncWalletQrPassesFromServer();
      if (activeTrackedDossier?.dossierCode && /^\d{4}$/.test(activeLookupLast4)) {
        try {
          const latest = await trackCitizenDossier({
            dossierCode: activeTrackedDossier.dossierCode,
            last4Cccd: activeLookupLast4,
          });
          setActiveTrackedDossier(latest);
        } catch {
          // Keep current active card if offline
        }
      }
    } finally {
      await loadLocalPasses();
      setRefreshing(false);
    }
  }, [activeLookupLast4, activeTrackedDossier?.dossierCode, loadLocalPasses]);

  useEffect(() => {
    void loadLocalPasses();
    void syncWalletQrPassesFromServer().then(() => loadLocalPasses());
  }, [loadLocalPasses]);

  // Handle route params or props prefill from submission confirmation
  useEffect(() => {
    const preCode = (props.prefillDossierCode || routeParams.prefillDossierCode || '')
      .trim()
      .toUpperCase();
    const preLast4 = (props.prefillLast4Cccd || routeParams.prefillLast4Cccd || '').trim();
    const shouldAuto = Boolean(props.autoTrack || routeParams.autoTrack);
    if (!preCode && !preLast4) return;

    if (preCode) setDossierCodeInput(preCode);
    if (preLast4) setLast4Input(preLast4);

    const sig = `${preCode}|${preLast4}|${shouldAuto}`;
    if (shouldAuto && preCode && /^\d{4}$/.test(preLast4) && lastAutoTrackSignatureRef.current !== sig) {
      lastAutoTrackSignatureRef.current = sig;
      void performTrackDossier(preCode, preLast4, true);
    }
  }, [
    performTrackDossier,
    props.autoTrack,
    props.prefillDossierCode,
    props.prefillLast4Cccd,
    routeParams.autoTrack,
    routeParams.prefillDossierCode,
    routeParams.prefillLast4Cccd,
  ]);

  const appendSupplementFiles = (incoming: SupplementPendingFile[]) => {
    if (!incoming.length) return;
    setSupplementNotice(null);
    setSupplementFiles((prev) => [...prev, ...incoming]);
  };

  const handleCaptureSupplementPhoto = async () => {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        setSupplementNotice({
          type: 'err',
          text: 'Cần cấp quyền máy ảnh để chụp ảnh giấy tờ bổ sung.',
        });
        return;
      }
      const captured = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 0.85,
      });
      if (captured.canceled || !captured.assets?.length) return;

      const asset = captured.assets[0];
      const resized = await resizeImageForUpload(
        asset.uri,
        asset.width || 1280,
        asset.height || 960
      );
      appendSupplementFiles([
        {
          id: `cam-${Date.now()}`,
          uri: resized.uri,
          fileName: asset.fileName || `bo_sung_${Date.now()}.jpg`,
          mimeType: asset.mimeType || 'image/jpeg',
        },
      ]);
    } catch {
      setSupplementNotice({
        type: 'err',
        text: 'Không thể chụp ảnh bổ sung trên thiết bị này. Hãy thử chọn tệp hoặc ảnh từ thư viện.',
      });
    }
  };

  const handlePickSupplementImage = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setSupplementNotice({
          type: 'err',
          text: 'Cần cấp quyền thư viện ảnh để chọn ảnh bổ sung.',
        });
        return;
      }
      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.85,
        allowsMultipleSelection: true,
      });
      if (picked.canceled || !picked.assets?.length) return;

      const added: SupplementPendingFile[] = [];
      for (let i = 0; i < picked.assets.length; i += 1) {
        const asset = picked.assets[i];
        const resized = await resizeImageForUpload(
          asset.uri,
          asset.width || 1280,
          asset.height || 960
        );
        added.push({
          id: `img-${Date.now()}-${i}`,
          uri: resized.uri,
          fileName: asset.fileName || `bo_sung_${Date.now()}_${i + 1}.jpg`,
          mimeType: asset.mimeType || 'image/jpeg',
        });
      }
      appendSupplementFiles(added);
    } catch {
      setSupplementNotice({
        type: 'err',
        text: 'Không thể chọn ảnh từ thư viện lúc này.',
      });
    }
  };

  const handlePickSupplementDocument = async () => {
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'image/png', 'image/jpeg'],
        copyToCacheDirectory: true,
        multiple: true,
      });
      if (picked.canceled || !picked.assets?.length) return;

      const added: SupplementPendingFile[] = picked.assets.map((asset, idx) => ({
        id: `doc-${Date.now()}-${idx}`,
        uri: asset.uri,
        fileName: asset.name || `bo_sung_${Date.now()}_${idx + 1}.pdf`,
        mimeType: asset.mimeType || 'application/pdf',
        webFile: (asset as { file?: unknown }).file,
      }));
      appendSupplementFiles(added);
    } catch {
      setSupplementNotice({
        type: 'err',
        text: 'Không thể chọn tệp PDF/Ảnh lúc này.',
      });
    }
  };

  const handleRemoveSupplementFile = (fileId: string) => {
    if (isSubmittingSupplement) return;
    setSupplementFiles((prev) => prev.filter((f) => f.id !== fileId));
  };

  const handleSubmitSupplement = async () => {
    if (!activeTrackedDossier || supplementInFlightRef.current) return;

    const cleanLast4 = (activeLookupLast4 || last4Input).trim().slice(-4);
    if (!/^\d{4}$/.test(cleanLast4)) {
      setSupplementNotice({
        type: 'err',
        text: 'Vui lòng tra cứu bằng Mã hồ sơ và 4 số cuối CCCD trước khi gửi bổ sung.',
      });
      return;
    }

    const cleanNote = citizenNote.trim();
    const cleanBirthCert = birthCertNumber.trim();
    if (cleanNote.length < 5 && !cleanBirthCert && supplementFiles.length === 0) {
      setSupplementNotice({
        type: 'err',
        text: 'Vui lòng nhập ít nhất 5 ký tự giải trình, cập nhật số Giấy chứng sinh hoặc chọn tệp bổ sung.',
      });
      return;
    }

    if (!supplementIdempotencyKeyRef.current) {
      supplementIdempotencyKeyRef.current = createSupplementIdempotencyKey(
        activeTrackedDossier.dossierCode
      );
    }

    supplementInFlightRef.current = true;
    setIsSubmittingSupplement(true);
    setSupplementNotice(null);

    const additionalVaultDocIds: string[] = [];
    const workingFiles = [...supplementFiles];

    try {
      // Upload each pending file to Vault (reusing tokens already uploaded on prior retry)
      for (let i = 0; i < workingFiles.length; i += 1) {
        const item = workingFiles[i];
        if (item.token) {
          additionalVaultDocIds.push(item.token);
          continue;
        }

        const formData = new FormData();
        if (Platform.OS === 'web' && item.webFile) {
          formData.append('file', item.webFile as Blob);
        } else {
          formData.append('file', {
            uri: item.uri,
            name: item.fileName,
            type: item.mimeType || 'image/jpeg',
          } as unknown as Blob);
        }
        formData.append('documentType', 'SUPPLEMENT_DOC');

        try {
          const uploaded = await uploadVaultDocument(formData);
          const token = (uploaded.oneTimeToken || '').trim();
          if (!token) {
            throw new Error('Máy chủ chưa xác nhận tệp tải lên.');
          }
          additionalVaultDocIds.push(token);
          workingFiles[i] = { ...item, token, uploadError: undefined };
          setSupplementFiles([...workingFiles]);
        } catch {
          workingFiles[i] = {
            ...item,
            uploadError: 'Chưa tải được lên máy chủ. Vui lòng thử lại.',
          };
          setSupplementFiles([...workingFiles]);
          setSupplementNotice({
            type: 'err',
            text: `Lỗi tải tệp "${item.fileName}". Hồ sơ chưa gửi bổ sung; tệp và nội dung vẫn được giữ nguyên để bạn thử lại.`,
          });
          return;
        }
      }

      const updated = await submitCitizenDossierSupplement(activeTrackedDossier.dossierCode, {
        last4Cccd: cleanLast4,
        citizenNote: cleanNote || undefined,
        updatedFields: cleanBirthCert ? { birthCertNumber: cleanBirthCert } : undefined,
        additionalVaultDocIds: additionalVaultDocIds.length ? additionalVaultDocIds : undefined,
        idempotencyKey: supplementIdempotencyKeyRef.current,
      });

      // Only mark success AFTER backend confirmation
      setActiveTrackedDossier(updated);
      await persistTrackingResultToWallet(updated, cleanLast4);
      setCitizenNote('');
      setBirthCertNumber('');
      setSupplementFiles([]);
      supplementIdempotencyKeyRef.current = null;
      setSupplementNotice({
        type: 'ok',
        text: `Đã gửi bổ sung cho hồ sơ ${updated.dossierCode}. Cán bộ sẽ xem lại tại mục Vừa bổ sung.`,
      });
    } catch (err: unknown) {
      const resp = (err as { response?: { status?: number; data?: { message?: string } } })
        ?.response;
      if (resp?.status === 409) {
        // Officer changed dossier state while citizen had screen open -> reload authoritative state
        setSupplementNotice({
          type: 'warn',
          text:
            resp?.data?.message ||
            'Cán bộ vừa cập nhật trạng thái hồ sơ. Hệ thống đang tải lại trạng thái mới nhất...',
        });
        try {
          const latest = await trackCitizenDossier({
            dossierCode: activeTrackedDossier.dossierCode,
            last4Cccd: cleanLast4,
          });
          setActiveTrackedDossier(latest);
          await persistTrackingResultToWallet(latest, cleanLast4);
          supplementIdempotencyKeyRef.current = null;
        } catch {
          // Keep current notice if follow-up refresh failed offline
        }
      } else {
        setSupplementNotice({
          type: 'err',
          text:
            resp?.data?.message ||
            'Chưa nhận được phản hồi xác nhận từ máy chủ. Danh sách tệp và nội dung vẫn được giữ nguyên — hãy bấm Gửi bổ sung lại (hệ thống tự chống trùng).',
        });
      }
    } finally {
      supplementInFlightRef.current = false;
      setIsSubmittingSupplement(false);
    }
  };

  // MOB-4.5: Free Email Notification Inbox items from Officer reviews
  const emailNotifications = useMemo(
    () =>
      passes.filter(
        (p) =>
          Boolean(p.officer_feedback) ||
          ['APPROVED', 'OFFICIALLY_ACCEPTED', 'SUPPLEMENT_REQUIRED', 'SUPPLEMENTED', 'REJECTED'].includes(
            p.status.toUpperCase()
          )
      ),
    [passes]
  );

  const activeStatus = (activeTrackedDossier?.status || '').toUpperCase();
  const requestedItems = Array.isArray(activeTrackedDossier?.requestedSupplementItems)
    ? activeTrackedDossier!.requestedSupplementItems!.filter(Boolean)
    : [];

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={keyboardVerticalOffset}
    >
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingHorizontal: responsive.horizontalPadding },
      ]}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      automaticallyAdjustKeyboardInsets
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            void handleSyncAll();
          }}
          tintColor={COLORS.primary}
        />
      }
    >
      {/* Top Priority Lookup & Supplement Card (MOB-4.1 + Bidirectional E2E) */}
      <View style={[styles.card, { padding: responsive.cardPadding }]}>
        <View style={styles.sectionHeader}>
          <Search size={16} color={COLORS.primary} />
          <Text style={[styles.sectionTitle, typography.bodyBold]}>
            Tra cứu / Bổ sung hồ sơ
          </Text>
        </View>
        <Text style={styles.sectionSubtitle}>
          Nhập Mã hồ sơ và 4 số cuối CCCD (hồ sơ nộp từ Web hay Mobile đều tra cứu và bổ sung được tại đây).
        </Text>

        <View style={styles.trackRow}>
          <TextInput
            value={dossierCodeInput}
            onChangeText={setDossierCodeInput}
            autoCapitalize="characters"
            placeholder="Mã hồ sơ (HS-...)"
            placeholderTextColor={COLORS.textMuted}
            style={[styles.inputCode, typography.bodyMd]}
          />
          <TextInput
            value={last4Input}
            onChangeText={(v) => setLast4Input(v.replace(/[^0-9]/g, '').slice(0, 4))}
            keyboardType="number-pad"
            maxLength={4}
            placeholder="4 số cuối CCCD"
            placeholderTextColor={COLORS.textMuted}
            style={[styles.inputLast4, typography.bodyMd]}
          />
        </View>

        <View style={styles.trackActions}>
          <Pressable
            accessibilityRole="button"
            disabled={isTracking}
            onPress={() => {
              void performTrackDossier(dossierCodeInput, last4Input, true);
            }}
            style={({ pressed }) => [styles.trackBtn, pressed && styles.pressed]}
          >
            {isTracking ? (
              <ActivityIndicator size="small" color={COLORS.onPrimary} />
            ) : (
              <Search size={15} color={COLORS.onPrimary} />
            )}
            <Text style={styles.trackBtnText}>Tra cứu hồ sơ</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            disabled={refreshing}
            onPress={() => {
              void handleSyncAll();
            }}
            style={({ pressed }) => [styles.syncBtn, pressed && styles.pressed]}
          >
            <RefreshCw size={15} color={COLORS.primary} />
          </Pressable>
        </View>

        {trackNotice ? (
          <Text
            style={[
              styles.noticeText,
              trackNotice.type === 'ok'
                ? styles.textOk
                : trackNotice.type === 'warn'
                ? styles.textWarn
                : styles.textErr,
            ]}
          >
            {trackNotice.text}
          </Text>
        ) : null}
      </View>

      {/* Active Tracked Dossier Card & Inline Supplement Form */}
      {activeTrackedDossier ? (
        <View
          style={[
            styles.card,
            activeStatus === 'SUPPLEMENT_REQUIRED'
              ? styles.activeCardSupplementRequired
              : activeStatus === 'SUPPLEMENTED'
              ? styles.activeCardSupplemented
              : styles.activeCardDefault,
            { padding: responsive.cardPadding },
          ]}
        >
          <View style={styles.activeHeaderRow}>
            <View style={styles.sectionHeader}>
              {activeStatus === 'SUPPLEMENT_REQUIRED' ? (
                <AlertTriangle size={18} color="#DC2626" />
              ) : (
                <CheckCircle2 size={18} color={COLORS.primary} />
              )}
              <Text style={styles.activeStatusHeading}>
                {activeStatus === 'SUPPLEMENT_REQUIRED'
                  ? 'Cần bổ sung'
                  : activeStatus === 'SUPPLEMENTED'
                  ? 'Đã gửi bổ sung'
                  : activeStatus === 'PENDING'
                  ? 'Đã gửi yêu cầu sơ duyệt'
                  : getDossierStatusVietnamese(activeTrackedDossier.status)}
              </Text>
            </View>
            <Text style={styles.activeUpdatedAt}>
              {formatIsoVi(activeTrackedDossier.updatedAt || activeTrackedDossier.createdAt)}
            </Text>
          </View>

          <View style={styles.activeMetaBox}>
            <Text style={styles.activeCodeText}>
              Mã hồ sơ: {activeTrackedDossier.dossierCode}
            </Text>
            <Text style={styles.activeMetaText}>
              Thủ tục: {activeTrackedDossier.procedureName || activeTrackedDossier.procedureCode}
            </Text>
            <Text style={styles.activeMetaText}>
              Đơn vị: {getWardByCode(activeTrackedDossier.wardCode)?.name || activeTrackedDossier.wardCode}
            </Text>
            <Text style={styles.activeMetaText}>
              Hạn giải quyết: {formatMobileSlaDeadline(activeTrackedDossier.slaDeadline)}
            </Text>
            {activeTrackedDossier.officialReceiptNo ? (
              <Text style={styles.activeReceiptText}>
                Số biên nhận chính thức: {activeTrackedDossier.officialReceiptNo}
              </Text>
            ) : null}
            {activeTrackedDossier.appointmentCode ? (
              <Text style={styles.activeReceiptText}>
                Mã phiếu hẹn: {activeTrackedDossier.appointmentCode}
              </Text>
            ) : null}
          </View>

          {activeTrackedDossier.officerFeedback || requestedItems.length > 0 ? (
            <View style={styles.feedbackDetailBox}>
              <Text style={styles.feedbackHeading}>Cán bộ yêu cầu / phản hồi</Text>
              <Text style={styles.feedbackBody}>
                {activeTrackedDossier.officerFeedback ||
                  'Vui lòng bổ sung giấy tờ hoặc thông tin theo yêu cầu xử lý.'}
              </Text>
              {requestedItems.length > 0 ? (
                <View style={styles.requestedItemsWrap}>
                  <Text style={styles.requestedItemsTitle}>
                    Giấy tờ hoặc thông tin cần bổ sung:
                  </Text>
                  {requestedItems.map((item, idx) => (
                    <Text key={`${item}-${idx}`} style={styles.requestedItemBullet}>
                      • {item}
                    </Text>
                  ))}
                </View>
              ) : null}
            </View>
          ) : null}

          {activeStatus === 'SUPPLEMENT_REQUIRED' ? (
            <View style={styles.supplementFormBox}>
              <View style={styles.sectionHeader}>
                <FilePlus2 size={16} color={COLORS.citizenCrimson} />
                <Text style={styles.supplementFormTitle}>
                  Gửi bổ sung vào mã hồ sơ {activeTrackedDossier.dossierCode}
                </Text>
              </View>

              {activeTrackedDossier.procedureCode === 'TTHC-HT-01' ? (
                <View style={styles.formField}>
                  <Text style={styles.fieldLabel}>
                    Số Giấy chứng sinh cập nhật (nếu cần sửa):
                  </Text>
                  <TextInput
                    value={birthCertNumber}
                    onChangeText={setBirthCertNumber}
                    editable={!isSubmittingSupplement}
                    placeholder="VD: GCS-2026-0089"
                    placeholderTextColor={COLORS.textMuted}
                    style={[styles.inputFull, typography.bodyMd]}
                  />
                </View>
              ) : null}

              <View style={styles.formField}>
                <Text style={styles.fieldLabel}>Nội dung giải trình / thông tin bổ sung:</Text>
                <TextInput
                  value={citizenNote}
                  onChangeText={setCitizenNote}
                  editable={!isSubmittingSupplement}
                  multiline
                  numberOfLines={3}
                  placeholder="Ghi rõ thông tin hoặc giấy tờ bạn vừa bổ sung..."
                  placeholderTextColor={COLORS.textMuted}
                  style={[styles.inputMultiline, typography.bodyMd]}
                />
              </View>

              <Text style={styles.fieldLabel}>Đính kèm ảnh hoặc tệp PDF bổ sung:</Text>
              <View style={styles.attachActionRow}>
                <Pressable
                  accessibilityRole="button"
                  disabled={isSubmittingSupplement}
                  onPress={() => {
                    void handleCaptureSupplementPhoto();
                  }}
                  style={({ pressed }) => [styles.attachBtn, pressed && styles.pressed]}
                >
                  <Camera size={14} color={COLORS.primary} />
                  <Text style={styles.attachBtnText}>Chụp ảnh</Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  disabled={isSubmittingSupplement}
                  onPress={() => {
                    void handlePickSupplementImage();
                  }}
                  style={({ pressed }) => [styles.attachBtn, pressed && styles.pressed]}
                >
                  <FileUp size={14} color={COLORS.primary} />
                  <Text style={styles.attachBtnText}>Chọn ảnh</Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  disabled={isSubmittingSupplement}
                  onPress={() => {
                    void handlePickSupplementDocument();
                  }}
                  style={({ pressed }) => [styles.attachBtn, pressed && styles.pressed]}
                >
                  <FileUp size={14} color={COLORS.primary} />
                  <Text style={styles.attachBtnText}>Chọn tệp PDF</Text>
                </Pressable>
              </View>

              {supplementFiles.length > 0 ? (
                <View style={styles.pendingFileList}>
                  {supplementFiles.map((file) => (
                    <View key={file.id} style={styles.pendingFileRow}>
                      <View style={styles.pendingFileInfo}>
                        <Text style={styles.pendingFileName} numberOfLines={1}>
                          {file.fileName}
                        </Text>
                        <Text
                          style={[
                            styles.pendingFileState,
                            file.uploadError
                              ? styles.textErr
                              : file.token
                              ? styles.textOk
                              : styles.pendingWait,
                          ]}
                        >
                          {file.uploadError
                            ? file.uploadError
                            : file.token
                            ? 'Đã tải lên kho tài liệu bảo mật'
                            : 'Sẵn sàng tải khi bấm Gửi bổ sung'}
                        </Text>
                      </View>
                      <Pressable
                        accessibilityRole="button"
                        disabled={isSubmittingSupplement}
                        onPress={() => handleRemoveSupplementFile(file.id)}
                        style={styles.removeFileBtn}
                      >
                        <Trash2 size={14} color="#DC2626" />
                      </Pressable>
                    </View>
                  ))}
                </View>
              ) : null}

              {supplementNotice ? (
                <Text
                  style={[
                    styles.noticeText,
                    supplementNotice.type === 'ok'
                      ? styles.textOk
                      : supplementNotice.type === 'warn'
                      ? styles.textWarn
                      : styles.textErr,
                  ]}
                >
                  {supplementNotice.text}
                </Text>
              ) : null}

              <Pressable
                accessibilityRole="button"
                disabled={isSubmittingSupplement}
                onPress={() => {
                  void handleSubmitSupplement();
                }}
                style={({ pressed }) => [
                  styles.submitSupplementBtn,
                  isSubmittingSupplement && styles.disabledBtn,
                  pressed && !isSubmittingSupplement && styles.pressed,
                ]}
              >
                {isSubmittingSupplement ? (
                  <ActivityIndicator size="small" color={COLORS.onPrimary} />
                ) : (
                  <Send size={15} color={COLORS.onPrimary} />
                )}
                <Text style={styles.submitSupplementBtnText}>
                  {isSubmittingSupplement ? 'Đang gửi bổ sung...' : 'Gửi bổ sung'}
                </Text>
              </Pressable>
            </View>
          ) : null}

          {activeStatus === 'SUPPLEMENTED' ? (
            <View style={styles.supplementedDoneBox}>
              <Text style={styles.supplementedDoneTitle}>
                Đã gửi bổ sung (lần {activeTrackedDossier.supplementCount || 1})
              </Text>
              <Text style={styles.supplementedDoneBody}>
                Hồ sơ đã chuyển về bàn xử lý của cán bộ trong danh sách Vừa bổ sung.
                {activeTrackedDossier.supplementedAt
                  ? ` Thời gian: ${formatIsoVi(activeTrackedDossier.supplementedAt)}.`
                  : ''}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {/* MOB-4.3: Offline QR Passes List (Ví Mã QR giữ làm nơi mở phiếu hẹn đã cấp) */}
      <View style={styles.walletSectionHeader}>
        <QrCode size={16} color={COLORS.primary} />
        <Text style={[styles.sectionTitle, typography.bodyBold]}>
          Ví Mã QR &amp; Hồ sơ đã lưu ({passes.length})
        </Text>
      </View>

      {passes.length === 0 ? (
        <View style={styles.emptyCard}>
          <QrCode size={32} color={COLORS.textDisabled} />
          <Text style={[styles.emptyTitle, typography.bodyBold]}>
            Chưa có Phiếu hẹn QR nào trong Ví
          </Text>
          <Text style={[styles.emptySub, typography.captionSm]}>
            Nộp tờ khai ở mục “Tờ khai” hoặc nhập Mã hồ sơ từ Web ở trên để lưu và theo dõi khi không có 4G.
          </Text>
        </View>
      ) : (
        <View style={styles.passList}>
          {passes.map((pass) => {
            const isNeedSupp = (pass.status || '').toUpperCase() === 'SUPPLEMENT_REQUIRED';
            return (
              <View key={pass.dossier_code} style={styles.passWrapper}>
                <ElectronicQrPassCard pass={pass} />
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setDossierCodeInput(pass.dossier_code);
                    setLast4Input(pass.citizen_last4);
                    void performTrackDossier(pass.dossier_code, pass.citizen_last4, true);
                  }}
                  style={({ pressed }) => [
                    isNeedSupp ? styles.passActionSupplementBtn : styles.passActionTrackBtn,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text
                    style={
                      isNeedSupp
                        ? styles.passActionSupplementText
                        : styles.passActionTrackText
                    }
                  >
                    {isNeedSupp
                      ? 'Mở yêu cầu & Gửi bổ sung hồ sơ này →'
                      : 'Cập nhật trạng thái mới nhất từ máy chủ'}
                  </Text>
                </Pressable>
              </View>
            );
          })}
        </View>
      )}

      {/* MOB-4.5: Free Officer Email Notification Inbox (Zero SMS/Zalo Cost) */}
      <View style={[styles.card, { padding: responsive.cardPadding }]}>
        <View style={styles.inboxHeader}>
          <View style={styles.sectionHeader}>
            <Mail size={16} color={COLORS.primary} />
            <Text style={[styles.sectionTitle, typography.bodyBold]}>
              Hộp thư Email từ Cán bộ
            </Text>
          </View>
          <View style={styles.freePill}>
            <Text style={styles.freePillText}>0đ • Không SMS</Text>
          </View>
        </View>

        {emailNotifications.length === 0 ? (
          <Text style={[styles.emptyInboxText, typography.captionSm]}>
            Chưa có phản hồi mới từ Bộ phận Một cửa. Khi cán bộ duyệt hoặc yêu cầu bổ sung, thông báo sẽ cập nhật tự động tại đây.
          </Text>
        ) : (
          <View style={styles.inboxList}>
            {emailNotifications.map((item) => (
              <View key={`mail-${item.dossier_code}`} style={styles.mailItem}>
                <View style={styles.mailTop}>
                  <Text style={styles.mailCode}>{item.dossier_code}</Text>
                  <Text style={styles.mailStatus}>
                    {getDossierStatusVietnamese(item.status)}
                  </Text>
                </View>
                {item.citizen_email ? (
                  <Text style={styles.mailRecipient}>Tới: {item.citizen_email}</Text>
                ) : null}
                <Text style={[styles.mailBody, typography.bodyMd]}>
                  {item.officer_feedback ||
                    (item.appointment_code
                      ? `Hồ sơ đã được kiểm tra. Mã hẹn: ${item.appointment_code}.`
                      : 'Hồ sơ đã có cập nhật trạng thái từ Bộ phận Một cửa.')}
                </Text>
              </View>
            ))}
          </View>
        )}
      </View>
    </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.citizenSurface,
  },
  content: {
    paddingVertical: SPACING.md,
    paddingBottom: 140,
    gap: SPACING.md,
  },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    gap: SPACING.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sectionTitle: {
    color: COLORS.textPrimary,
  },
  sectionSubtitle: {
    color: COLORS.textSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
  trackRow: {
    flexDirection: 'row',
    gap: SPACING.xs,
  },
  inputCode: {
    flex: 1.4,
    minHeight: 44,
    backgroundColor: COLORS.canvas,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    color: COLORS.textPrimary,
  },
  inputLast4: {
    flex: 1,
    minHeight: 44,
    backgroundColor: COLORS.canvas,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.sm,
    color: COLORS.textPrimary,
  },
  trackActions: {
    flexDirection: 'row',
    gap: SPACING.xs,
  },
  trackBtn: {
    flex: 1,
    minHeight: MIN_TOUCH_TARGET - 4,
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  trackBtnText: {
    color: COLORS.onPrimary,
    fontSize: 13.5,
    fontWeight: '700',
  },
  syncBtn: {
    width: MIN_TOUCH_TARGET - 4,
    height: MIN_TOUCH_TARGET - 4,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primarySubtle,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noticeText: {
    fontSize: 12.5,
    fontWeight: '600',
    lineHeight: 17,
  },
  textOk: { color: COLORS.successText },
  textErr: { color: COLORS.errorAccent },
  textWarn: { color: '#B45309' },
  activeCardDefault: {
    borderColor: COLORS.primaryBorder,
    borderWidth: 1.5,
  },
  activeCardSupplementRequired: {
    backgroundColor: '#FFFBEB',
    borderColor: '#F59E0B',
    borderWidth: 1.5,
  },
  activeCardSupplemented: {
    backgroundColor: '#EFF6FF',
    borderColor: '#60A5FA',
    borderWidth: 1.5,
  },
  activeHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },
  activeStatusHeading: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  activeUpdatedAt: {
    fontSize: 11,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  activeMetaBox: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: SPACING.sm,
    gap: 3,
  },
  activeCodeText: {
    color: COLORS.primary,
    fontWeight: '800',
    fontSize: 13,
  },
  activeMetaText: {
    color: COLORS.textSecondary,
    fontSize: 12,
  },
  activeReceiptText: {
    color: COLORS.successText,
    fontWeight: '700',
    fontSize: 12,
  },
  feedbackDetailBox: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#FECACA',
    padding: SPACING.sm,
    gap: 4,
  },
  feedbackHeading: {
    color: '#991B1B',
    fontWeight: '800',
    fontSize: 12,
  },
  feedbackBody: {
    color: COLORS.textPrimary,
    fontSize: 12.5,
    lineHeight: 18,
  },
  requestedItemsWrap: {
    marginTop: 4,
    paddingTop: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#FECACA',
    gap: 2,
  },
  requestedItemsTitle: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#991B1B',
  },
  requestedItemBullet: {
    fontSize: 12,
    color: COLORS.textPrimary,
    lineHeight: 17,
  },
  supplementFormBox: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#FECACA',
    padding: SPACING.sm,
    gap: SPACING.xs,
  },
  supplementFormTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#881320',
  },
  formField: {
    gap: 4,
  },
  fieldLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  inputFull: {
    minHeight: 40,
    backgroundColor: COLORS.canvas,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.sm,
    color: COLORS.textPrimary,
  },
  inputMultiline: {
    minHeight: 72,
    backgroundColor: COLORS.canvas,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 8,
    textAlignVertical: 'top',
    color: COLORS.textPrimary,
  },
  attachActionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  attachBtn: {
    flex: 1,
    minWidth: 96,
    minHeight: 38,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    backgroundColor: COLORS.primarySubtle,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 8,
  },
  attachBtnText: {
    color: COLORS.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  pendingFileList: {
    gap: 6,
    marginTop: 4,
  },
  pendingFileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: COLORS.canvas,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    borderRadius: RADIUS.md,
    padding: 8,
  },
  pendingFileInfo: {
    flex: 1,
    gap: 2,
  },
  pendingFileName: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  pendingFileState: {
    fontSize: 11,
  },
  pendingWait: {
    color: COLORS.textMuted,
  },
  removeFileBtn: {
    padding: 6,
  },
  submitSupplementBtn: {
    marginTop: 4,
    minHeight: 44,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.citizenCrimson,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  submitSupplementBtnText: {
    color: COLORS.onPrimary,
    fontSize: 13.5,
    fontWeight: '800',
  },
  disabledBtn: {
    opacity: 0.65,
  },
  supplementedDoneBox: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#93C5FD',
    padding: SPACING.sm,
    gap: 3,
  },
  supplementedDoneTitle: {
    color: '#1D4ED8',
    fontSize: 13,
    fontWeight: '800',
  },
  supplementedDoneBody: {
    color: '#1E3A8A',
    fontSize: 12,
    lineHeight: 17,
  },
  walletSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 2,
  },
  emptyCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: SPACING.xl,
    alignItems: 'center',
    gap: SPACING.xs,
  },
  emptyTitle: {
    color: COLORS.textPrimary,
    textAlign: 'center',
  },
  emptySub: {
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  passList: {
    gap: SPACING.md,
  },
  passWrapper: {
    gap: 6,
  },
  passActionSupplementBtn: {
    minHeight: 38,
    borderRadius: RADIUS.md,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  passActionSupplementText: {
    color: '#92400E',
    fontSize: 12.5,
    fontWeight: '800',
  },
  passActionTrackBtn: {
    minHeight: 34,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primarySubtle,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  passActionTrackText: {
    color: COLORS.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  inboxHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  freePill: {
    backgroundColor: COLORS.successBg,
    borderWidth: 1,
    borderColor: COLORS.successBorder,
    borderRadius: RADIUS.full,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  freePillText: {
    color: COLORS.successText,
    fontSize: 11,
    fontWeight: '700',
  },
  emptyInboxText: {
    color: COLORS.textMuted,
  },
  inboxList: {
    gap: SPACING.sm,
  },
  mailItem: {
    backgroundColor: COLORS.canvas,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: SPACING.sm,
    gap: 4,
  },
  mailTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  mailCode: {
    color: COLORS.primary,
    fontSize: 12.5,
    fontWeight: '800',
  },
  mailStatus: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '700',
  },
  mailRecipient: {
    color: COLORS.textMuted,
    fontSize: 11.5,
  },
  mailBody: {
    color: COLORS.textPrimary,
  },
  pressed: { opacity: 0.84 },
});
