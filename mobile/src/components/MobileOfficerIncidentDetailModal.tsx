/**
 * SmartWard AI Mobile — Màn hình Chi Tiết Hiện Trường (Đợt 1: Mở tin → Xem bằng chứng → Nhận xử lý)
 * - Hiển thị loại sự cố, mức độ khẩn, thời gian, địa chỉ đầy đủ và nút Mở bản đồ.
 * - Tách rõ từng báo cáo gốc của người dân: mã tin, thời điểm, mô tả nguyên văn, SĐT thực (chỉ hiện nút Gọi khi hợp lệ)
 *   và bộ ảnh thu nhỏ đi kèm đúng báo cáo. Bấm ảnh để xem toàn màn hình.
 * - Nổi bật cảnh báo khi bất kỳ báo cáo nào có thông tin người bị thương / cần cứu hộ.
 * - Tải ảnh hiện trường qua SEC-09 với header Authorization: Bearer <officer_jwt>.
 * - Cuối màn hình: nút chính "Nhận xử lý" cho sự cố Chờ tiếp nhận (OPEN -> IN_PROGRESS).
 */

import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  Navigation,
  PhoneCall,
  RefreshCw,
  UserCheck,
  X,
} from 'lucide-react-native';
import { getActiveApiBaseUrl, getOfficerPhotoAuthHeaders } from '../api/client';
import {
  formatIncidentTimestamp,
  hasInjuryWarningInReport,
  isUrgentUnclaimedIncident,
  mapIncidentCategoryLabel,
  normalizeCallablePhone,
  resolveOfficerPhotoUrl,
} from '../core/officerIncidentUtils';
import { COLORS, MIN_TOUCH_TARGET, RADIUS, SPACING } from '../theme/tokens';
import type { ClusterHandlingUpdateRequest, IssueClusterDto } from '../types/api.types';

export interface MobileOfficerIncidentDetailModalProps {
  visible: boolean;
  cluster: IssueClusterDto | null;
  loadingDetail?: boolean;
  detailError?: string | null;
  claiming?: boolean;
  wardName?: string;
  onClose: () => void;
  onRefresh: () => void;
  onClaimIncident: (clusterCode: string) => void;
  onSubmitHandling?: (
    clusterCode: string,
    payload: ClusterHandlingUpdateRequest
  ) => Promise<boolean>;
}

interface FullscreenPhotoState {
  uri: string;
  caption: string;
}

export const MobileOfficerIncidentDetailModal: React.FC<MobileOfficerIncidentDetailModalProps> = ({
  visible,
  cluster,
  loadingDetail = false,
  detailError = null,
  claiming = false,
  wardName = '',
  onClose,
  onRefresh,
  onClaimIncident,
  onSubmitHandling,
}) => {
  const [authHeaders, setAuthHeaders] = useState<Record<string, string>>({});
  const [fullscreenPhoto, setFullscreenPhoto] = useState<FullscreenPhotoState | null>(null);
  const [activePanel, setActivePanel] = useState<'NONE' | 'ASSIGN' | 'CONTACT' | 'PROGRESS' | 'REOPEN'>('NONE');
  const [assignedUnitInput, setAssignedUnitInput] = useState('');
  const [assignedOfficerInput, setAssignedOfficerInput] = useState('');
  const [assignmentTaskInput, setAssignmentTaskInput] = useState('');
  const [extAgencyInput, setExtAgencyInput] = useState('');
  const [extPhoneInput, setExtPhoneInput] = useState('');
  const [extPersonInput, setExtPersonInput] = useState('');
  const [extOutcomeInput, setExtOutcomeInput] = useState<'NO_ANSWER' | 'SPOKE' | 'CONFIRMED_RECEIVED'>('CONFIRMED_RECEIVED');
  const [extNoteInput, setExtNoteInput] = useState('');
  const [internalNoteInput, setInternalNoteInput] = useState('');
  const [citizenFeedbackInput, setCitizenFeedbackInput] = useState('');
  const [reopenReasonInput, setReopenReasonInput] = useState('');
  const [confirmResolveOpen, setConfirmResolveOpen] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const apiBaseUrl = getActiveApiBaseUrl();

  useEffect(() => {
    if (!cluster) return;
    setAssignedUnitInput(cluster.assignedUnit || (wardName ? `Tổ Duy tu Hạ tầng – Đô thị ${wardName}` : ''));
    setAssignedOfficerInput(cluster.assignedToOfficer || '');
    setAssignmentTaskInput(cluster.assignmentTask || '');
    setExtAgencyInput(cluster.externalContactAgency || (wardName ? `Công an ${wardName}` : ''));
    setCitizenFeedbackInput(cluster.resolutionNote || '');
    setLocalError(null);
    setConfirmResolveOpen(false);
    setActivePanel('NONE');
  }, [cluster?.clusterCode, wardName]);

  useEffect(() => {
    let mounted = true;
    if (!visible) {
      setFullscreenPhoto(null);
      return;
    }
    void getOfficerPhotoAuthHeaders().then((hdrs) => {
      if (mounted) setAuthHeaders(hdrs);
    });
    return () => {
      mounted = false;
    };
  }, [visible, cluster?.clusterCode]);

  if (!cluster) {
    return null;
  }

  const st = (cluster.status || 'OPEN').toUpperCase();
  const isUrgent =
    isUrgentUnclaimedIncident(cluster) ||
    (cluster.category || '').toUpperCase() === 'TRAFFIC_ACCIDENT';

  const statusMeta =
    st === 'RESOLVED'
      ? { bg: '#ECFDF5', border: '#A7F3D0', text: '#047857', label: 'Đã hoàn tất' }
      : st === 'IN_PROGRESS'
      ? { bg: '#EFF6FF', border: '#BFDBFE', text: '#1D4ED8', label: 'Đang xử lý' }
      : { bg: '#FFFBEB', border: '#FDE68A', text: '#B45309', label: 'Chờ tiếp nhận' };

  const reports = Array.isArray(cluster.reports) ? cluster.reports : [];
  const legacyPhotos = Array.isArray(cluster.photoUrls) ? cluster.photoUrls : [];
  const hasCoords =
    Number.isFinite(cluster.centroidLatitude) && Number.isFinite(cluster.centroidLongitude);

  const openDirectionsMap = () => {
    if (!hasCoords) return;
    const url = `https://www.google.com/maps/dir/?api=1&destination=${cluster.centroidLatitude},${cluster.centroidLongitude}&travelmode=driving`;
    void Linking.openURL(url);
  };

  const openPinMap = () => {
    if (!hasCoords) return;
    const url = `https://www.google.com/maps/search/?api=1&query=${cluster.centroidLatitude},${cluster.centroidLongitude}`;
    void Linking.openURL(url);
  };

  const dialCitizenPhone = (callablePhone: string) => {
    void Linking.openURL(`tel:${callablePhone}`);
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={styles.root}>
        {/* Top Bar */}
        <View style={styles.topBar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Đóng chi tiết sự cố"
            onPress={onClose}
            style={styles.topIconBtn}
          >
            <ArrowLeft size={20} color="#FFFFFF" />
          </Pressable>
          <View style={styles.topTitleWrap}>
            <Text style={styles.topTitle} numberOfLines={1}>
              Chi tiết hiện trường
            </Text>
            <Text style={styles.topSubtitle} numberOfLines={1}>
              {cluster.clusterCode} • {mapIncidentCategoryLabel(cluster.category)}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Tải lại chi tiết sự cố"
            onPress={onRefresh}
            disabled={loadingDetail}
            style={styles.topIconBtn}
          >
            {loadingDetail ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <RefreshCw size={18} color="#FFFFFF" />
            )}
          </Pressable>
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {detailError ? (
            <View style={styles.errorBanner}>
              <AlertTriangle size={16} color="#991B1B" />
              <Text style={styles.errorBannerText}>{detailError}</Text>
            </View>
          ) : null}

          {/* Summary Header Card */}
          <View style={[styles.card, isUrgent && st === 'OPEN' && styles.cardUrgent]}>
            <View style={styles.badgeRow}>
              <View style={[styles.categoryChip, isUrgent && styles.categoryChipUrgent]}>
                {isUrgent ? <AlertTriangle size={12} color="#B91C1C" /> : null}
                <Text style={[styles.categoryChipText, isUrgent && styles.categoryChipTextUrgent]}>
                  {mapIncidentCategoryLabel(cluster.category)}
                  {isUrgent ? ' • KHẨN' : ''}
                </Text>
              </View>
              <View
                style={[
                  styles.statusChip,
                  { backgroundColor: statusMeta.bg, borderColor: statusMeta.border },
                ]}
              >
                <Text style={[styles.statusChipText, { color: statusMeta.text }]}>
                  {statusMeta.label}
                </Text>
              </View>
            </View>

            <Text style={styles.titleText}>{cluster.title}</Text>

            <View style={styles.metaRow}>
              <Clock size={13} color={COLORS.textMuted} />
              <Text style={styles.metaText}>
                Báo gần nhất: {formatIncidentTimestamp(cluster.lastReportAt || cluster.createdAt)} •{' '}
                {cluster.reportCount} người phản ánh • {cluster.photoCount ?? legacyPhotos.length} ảnh
              </Text>
            </View>

            {/* Address & Map Buttons */}
            <View style={styles.addressBox}>
              <View style={styles.addressTop}>
                <MapPin size={15} color={COLORS.citizenCrimson} />
                <Text style={styles.addressText}>
                  {cluster.addressText ||
                    `${cluster.centroidLatitude.toFixed(5)}, ${cluster.centroidLongitude.toFixed(5)}`}
                </Text>
              </View>
              {hasCoords ? (
                <Text style={styles.coordText}>
                  Tọa độ: {cluster.centroidLatitude.toFixed(5)}, {cluster.centroidLongitude.toFixed(5)}
                  {cluster.locationAccuracyM ? ` (±${Math.round(cluster.locationAccuracyM)}m)` : ''}
                </Text>
              ) : null}
              {hasCoords ? (
                <View style={styles.mapActionsRow}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={openDirectionsMap}
                    style={({ pressed }) => [styles.mapPrimaryBtn, pressed && styles.pressed]}
                  >
                    <Navigation size={14} color="#FFFFFF" />
                    <Text style={styles.mapPrimaryBtnText}>Mở bản đồ chỉ đường</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    onPress={openPinMap}
                    style={({ pressed }) => [styles.mapSecondaryBtn, pressed && styles.pressed]}
                  >
                    <ExternalLink size={14} color={COLORS.officerNavy} />
                    <Text style={styles.mapSecondaryBtnText}>Xem vị trí</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>

            {/* Handler Info if already claimed/assigned */}
            {(cluster.assignedUnit || cluster.assignedByBadge) ? (
              <View style={styles.assigneeBox}>
                <UserCheck size={15} color="#1D4ED8" />
                <View style={styles.flex1}>
                  <Text style={styles.assigneeTitle}>
                    Phụ trách: {cluster.assignedUnit || cluster.assignedByBadge}
                  </Text>
                  {cluster.assignedByBadge && cluster.assignedUnit ? (
                    <Text style={styles.assigneeSub}>
                      Tiếp nhận / giao bởi: {cluster.assignedByBadge}
                      {cluster.assignedAt ? ` • ${formatIncidentTimestamp(cluster.assignedAt)}` : ''}
                    </Text>
                  ) : cluster.assignedAt ? (
                    <Text style={styles.assigneeSub}>
                      Nhận lúc: {formatIncidentTimestamp(cluster.assignedAt)}
                    </Text>
                  ) : null}
                </View>
              </View>
            ) : null}
          </View>

          {/* Per-Report Citizen Evidence Section */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>
              Báo cáo của người dân ({reports.length > 0 ? reports.length : cluster.reportCount})
            </Text>
            <Text style={styles.sectionHint}>Ảnh &amp; SĐT đi kèm đúng từng người báo</Text>
          </View>

          {loadingDetail && reports.length === 0 ? (
            <View style={styles.loadingCard}>
              <ActivityIndicator size="small" color={COLORS.officerNavy} />
              <Text style={styles.loadingText}>Đang tải chi tiết từng báo cáo &amp; ảnh hiện trường...</Text>
            </View>
          ) : reports.length > 0 ? (
            reports.map((rep, idx) => {
              const callablePhone = normalizeCallablePhone(rep.reporterPhone);
              const injuryFlag = hasInjuryWarningInReport(rep.description);
              const repPhotos = Array.isArray(rep.photoUrls) ? rep.photoUrls : [];
              return (
                <View
                  key={rep.reportCode || `rep-${idx}`}
                  style={[styles.reportCard, injuryFlag && styles.reportCardInjury]}
                >
                  <View style={styles.reportTopRow}>
                    <Text style={styles.reportCode}>
                      Người báo #{idx + 1} • {rep.reportCode || 'Bản tin hiện trường'}
                    </Text>
                    <Text style={styles.reportTime}>
                      {formatIncidentTimestamp(rep.submittedAt)}
                    </Text>
                  </View>

                  {injuryFlag ? (
                    <View style={styles.injuryBadge}>
                      <AlertTriangle size={13} color="#B91C1C" />
                      <Text style={styles.injuryBadgeText}>
                        Cảnh báo mới: Báo cáo có thông tin người bị thương / cần cứu hộ
                      </Text>
                    </View>
                  ) : null}

                  <Text style={styles.reportDesc}>{rep.description}</Text>

                  {rep.addressText && rep.addressText !== cluster.addressText ? (
                    <Text style={styles.reportSubAddress}>Địa điểm: {rep.addressText}</Text>
                  ) : null}

                  {/* Per-Report Real Contact Row */}
                  <View style={styles.contactRow}>
                    {callablePhone ? (
                      <>
                        <View style={styles.flex1}>
                          <Text style={styles.contactLabel}>SĐT người báo</Text>
                          <Text style={styles.contactPhone}>{rep.reporterPhone}</Text>
                        </View>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => dialCitizenPhone(callablePhone)}
                          style={({ pressed }) => [styles.callBtn, pressed && styles.pressed]}
                        >
                          <PhoneCall size={14} color="#FFFFFF" />
                          <Text style={styles.callBtnText}>Gọi người báo</Text>
                        </Pressable>
                      </>
                    ) : (
                      <Text style={styles.noPhoneText}>Người dân không cung cấp SĐT liên hệ</Text>
                    )}
                  </View>

                  {/* Per-Report Photo Thumbnails */}
                  {repPhotos.length > 0 ? (
                    <View style={styles.photoSection}>
                      <View style={styles.photoLabelRow}>
                        <Camera size={13} color={COLORS.officerNavy} />
                        <Text style={styles.photoLabel}>
                          Ảnh hiện trường của báo cáo này ({repPhotos.length} ảnh — bấm để phóng to)
                        </Text>
                      </View>
                      <View style={styles.photoGrid}>
                        {repPhotos.map((rawUrl, pIdx) => {
                          const fullUri = resolveOfficerPhotoUrl(rawUrl, apiBaseUrl);
                          return (
                            <Pressable
                              key={`${rawUrl}-${pIdx}`}
                              accessibilityRole="button"
                              accessibilityLabel={`Xem toàn màn hình ảnh ${pIdx + 1} của báo cáo ${rep.reportCode}`}
                              onPress={() =>
                                setFullscreenPhoto({
                                  uri: fullUri,
                                  caption: `Người báo #${idx + 1} (${rep.reportCode}) • Ảnh ${pIdx + 1}/${repPhotos.length}`,
                                })
                              }
                              style={styles.photoThumbWrap}
                            >
                              <Image
                                source={{ uri: fullUri, headers: authHeaders }}
                                style={styles.photoThumb}
                                resizeMode="cover"
                              />
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  ) : (
                    <Text style={styles.noPhotoText}>Báo cáo này không đính kèm ảnh.</Text>
                  )}
                </View>
              );
            })
          ) : (
            <View style={styles.reportCard}>
              <Text style={styles.reportDesc}>
                {cluster.descriptionSummary || cluster.title}
              </Text>
              {legacyPhotos.length > 0 ? (
                <View style={styles.photoGrid}>
                  {legacyPhotos.map((rawUrl, pIdx) => {
                    const fullUri = resolveOfficerPhotoUrl(rawUrl, apiBaseUrl);
                    return (
                      <Pressable
                        key={`${rawUrl}-${pIdx}`}
                        onPress={() =>
                          setFullscreenPhoto({
                            uri: fullUri,
                            caption: `${cluster.clusterCode} • Ảnh ${pIdx + 1}/${legacyPhotos.length}`,
                          })
                        }
                        style={styles.photoThumbWrap}
                      >
                        <Image
                          source={{ uri: fullUri, headers: authHeaders }}
                          style={styles.photoThumb}
                          resizeMode="cover"
                        />
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}
            </View>
          )}

          {/* TASK-073 & TASK-074 Quick Action Strip: Giao người xử lý · Ghi liên hệ · Tiến độ & Kết quả */}
          {onSubmitHandling ? (
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Thao tác xử lý của Cán bộ UBND</Text>
              <View style={styles.quickActionRow}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setLocalError(null);
                    setActivePanel((p) => (p === 'ASSIGN' ? 'NONE' : 'ASSIGN'));
                  }}
                  style={[styles.quickChip, activePanel === 'ASSIGN' && styles.quickChipActive]}
                >
                  <Text style={[styles.quickChipText, activePanel === 'ASSIGN' && styles.quickChipTextActive]}>
                    Giao người xử lý
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setLocalError(null);
                    setActivePanel((p) => (p === 'CONTACT' ? 'NONE' : 'CONTACT'));
                  }}
                  style={[styles.quickChip, activePanel === 'CONTACT' && styles.quickChipActive]}
                >
                  <Text style={[styles.quickChipText, activePanel === 'CONTACT' && styles.quickChipTextActive]}>
                    Ghi liên hệ ({cluster.externalContacts?.length ?? 0})
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setLocalError(null);
                    setActivePanel((p) => (p === 'PROGRESS' ? 'NONE' : 'PROGRESS'));
                  }}
                  style={[styles.quickChip, activePanel === 'PROGRESS' && styles.quickChipActive]}
                >
                  <Text style={[styles.quickChipText, activePanel === 'PROGRESS' && styles.quickChipTextActive]}>
                    Tiến độ &amp; Phản hồi
                  </Text>
                </Pressable>
              </View>

              {localError ? (
                <View style={styles.errorBanner}>
                  <AlertTriangle size={14} color="#991B1B" />
                  <Text style={styles.errorBannerText}>{localError}</Text>
                </View>
              ) : null}

              {activePanel === 'ASSIGN' ? (
                <View style={styles.actionFormBox}>
                  <Text style={styles.formLabel}>Đơn vị phụ trách</Text>
                  <TextInput
                    value={assignedUnitInput}
                    onChangeText={setAssignedUnitInput}
                    placeholder="VD: Tổ Duy tu Hạ tầng – Đô thị"
                    style={styles.formInput}
                  />
                  <Text style={styles.formLabel}>Cán bộ được giao (cá nhân)</Text>
                  <TextInput
                    value={assignedOfficerInput}
                    onChangeText={setAssignedOfficerInput}
                    placeholder="VD: Cán bộ Trần Văn B"
                    style={styles.formInput}
                  />
                  <Text style={styles.formLabel}>Việc cần làm</Text>
                  <TextInput
                    value={assignmentTaskInput}
                    onChangeText={setAssignmentTaskInput}
                    placeholder="VD: Xuống xác minh và rào chắn hiện trường"
                    style={styles.formInput}
                  />
                  <Pressable
                    accessibilityRole="button"
                    disabled={claiming}
                    onPress={async () => {
                      if (!assignedUnitInput.trim() && !assignedOfficerInput.trim()) {
                        setLocalError('Vui lòng nhập đơn vị phụ trách hoặc tên cán bộ được giao.');
                        return;
                      }
                      setLocalError(null);
                      const ok = await onSubmitHandling(cluster.clusterCode, {
                        actionType: 'ASSIGN',
                        expectedVersion: cluster.version,
                        assignedUnit: assignedUnitInput.trim() || undefined,
                        assignedToOfficer: assignedOfficerInput.trim() || undefined,
                        assignmentTask: assignmentTaskInput.trim() || undefined,
                      });
                      if (ok) {
                        setActivePanel('NONE');
                      }
                    }}
                    style={[styles.actionSubmitBtn, claiming && styles.disabledBtn]}
                  >
                    <Text style={styles.actionSubmitBtnText}>Lưu phân công xử lý</Text>
                  </Pressable>
                </View>
              ) : null}

              {activePanel === 'CONTACT' ? (
                <View style={styles.actionFormBox}>
                  {Array.isArray(cluster.externalContacts) && cluster.externalContacts.length > 0 ? (
                    <View style={styles.callLogList}>
                      {cluster.externalContacts.map((call, cIdx) => (
                        <View key={call.id || `call-${cIdx}`} style={styles.callLogItem}>
                          <Text style={styles.callLogTitle}>
                            Lần {cIdx + 1}: {call.agency} •{' '}
                            {call.outcome === 'NO_ANSWER'
                              ? 'Chưa bắt máy'
                              : call.outcome === 'SPOKE'
                              ? 'Đã trao đổi'
                              : 'Đầu mối xác nhận tiếp nhận'}
                          </Text>
                          <Text style={styles.callLogMeta}>
                            {call.dialedPhone ? `SĐT: ${call.dialedPhone} • ` : ''}
                            {call.contactPerson ? `Người nghe: ${call.contactPerson} • ` : ''}
                            {formatIncidentTimestamp(call.timestamp)}
                          </Text>
                          {call.note ? <Text style={styles.callLogNote}>{call.note}</Text> : null}
                        </View>
                      ))}
                    </View>
                  ) : null}

                  <Text style={styles.formLabel}>Cơ quan / đầu mối đã gọi *</Text>
                  <TextInput
                    value={extAgencyInput}
                    onChangeText={setExtAgencyInput}
                    placeholder="VD: Công an Phường Long Xuyên"
                    style={styles.formInput}
                  />
                  <Text style={styles.formLabel}>SĐT thực tế đã gọi</Text>
                  <TextInput
                    value={extPhoneInput}
                    onChangeText={setExtPhoneInput}
                    keyboardType="phone-pad"
                    placeholder="VD: 02963843062"
                    style={styles.formInput}
                  />
                  <Text style={styles.formLabel}>Người nghe máy (nếu biết)</Text>
                  <TextInput
                    value={extPersonInput}
                    onChangeText={setExtPersonInput}
                    placeholder="VD: Trực ban Minh"
                    style={styles.formInput}
                  />
                  <Text style={styles.formLabel}>Kết quả cuộc gọi</Text>
                  <View style={styles.quickActionRow}>
                    {(
                      [
                        { key: 'NO_ANSWER', label: 'Chưa bắt máy' },
                        { key: 'SPOKE', label: 'Đã trao đổi' },
                        { key: 'CONFIRMED_RECEIVED', label: 'Đã tiếp nhận' },
                      ] as const
                    ).map((opt) => (
                      <Pressable
                        key={opt.key}
                        onPress={() => setExtOutcomeInput(opt.key)}
                        style={[styles.quickChip, extOutcomeInput === opt.key && styles.quickChipActive]}
                      >
                        <Text
                          style={[
                            styles.quickChipText,
                            extOutcomeInput === opt.key && styles.quickChipTextActive,
                          ]}
                        >
                          {opt.label}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                  <Text style={styles.formLabel}>Nội dung trao đổi</Text>
                  <TextInput
                    value={extNoteInput}
                    onChangeText={setExtNoteInput}
                    placeholder="VD: 08:17 trực ban xác nhận đã nhận vị trí"
                    multiline
                    style={[styles.formInput, styles.formMultiline]}
                  />
                  <Pressable
                    accessibilityRole="button"
                    disabled={claiming}
                    onPress={async () => {
                      if (!extAgencyInput.trim()) {
                        setLocalError('Vui lòng nhập tên cơ quan / đầu mối đã liên hệ.');
                        return;
                      }
                      setLocalError(null);
                      const ok = await onSubmitHandling(cluster.clusterCode, {
                        actionType: 'LOG_EXTERNAL_CONTACT',
                        expectedVersion: cluster.version,
                        confirmExternalContact: true,
                        externalContactAgency: extAgencyInput.trim(),
                        externalContactPhone: extPhoneInput.trim() || undefined,
                        externalContactPerson: extPersonInput.trim() || undefined,
                        externalContactOutcome: extOutcomeInput,
                        externalContactNote: extNoteInput.trim() || undefined,
                      });
                      if (ok) {
                        setExtNoteInput('');
                      }
                    }}
                    style={[styles.actionSubmitBtnWarn, claiming && styles.disabledBtn]}
                  >
                    <Text style={styles.actionSubmitBtnText}>+ Lưu nhật ký cuộc gọi</Text>
                  </Pressable>
                </View>
              ) : null}

              {activePanel === 'PROGRESS' ? (
                <View style={styles.actionFormBox}>
                  <Text style={styles.formLabel}>Đã xử lý như thế nào? (Nhật ký nội bộ)</Text>
                  <TextInput
                    value={internalNoteInput}
                    onChangeText={setInternalNoteInput}
                    placeholder="Diễn biến nội bộ (người dân không thấy)..."
                    multiline
                    style={[styles.formInput, styles.formMultiline]}
                  />
                  <Text style={styles.formLabel}>Nội dung phản hồi gửi người dân / Kết quả</Text>
                  <TextInput
                    value={citizenFeedbackInput}
                    onChangeText={setCitizenFeedbackInput}
                    placeholder="Nội dung hiển thị cho người dân khi tra cứu..."
                    multiline
                    style={[styles.formInput, styles.formMultiline]}
                  />
                  <Pressable
                    accessibilityRole="button"
                    disabled={claiming}
                    onPress={async () => {
                      if (!internalNoteInput.trim() && !citizenFeedbackInput.trim()) {
                        setLocalError('Vui lòng nhập tiến độ nội bộ hoặc phản hồi gửi người dân.');
                        return;
                      }
                      setLocalError(null);
                      const ok = await onSubmitHandling(cluster.clusterCode, {
                        actionType: 'PROGRESS_UPDATE',
                        expectedVersion: cluster.version,
                        internalProgressNote: internalNoteInput.trim() || undefined,
                        resolutionNote: citizenFeedbackInput.trim() || undefined,
                      });
                      if (ok) {
                        setInternalNoteInput('');
                        setActivePanel('NONE');
                      }
                    }}
                    style={[styles.actionSubmitBtn, claiming && styles.disabledBtn]}
                  >
                    <Text style={styles.actionSubmitBtnText}>Lưu cập nhật tiến độ</Text>
                  </Pressable>
                </View>
              ) : null}

              {st === 'RESOLVED' && activePanel === 'REOPEN' ? (
                <View style={styles.actionFormBox}>
                  <Text style={styles.formLabel}>Lý do mở lại vụ việc *</Text>
                  <TextInput
                    value={reopenReasonInput}
                    onChangeText={setReopenReasonInput}
                    placeholder="VD: Hiện trường vẫn còn mảnh vỡ / nguy hiểm cần xử lý tiếp"
                    multiline
                    style={[styles.formInput, styles.formMultiline]}
                  />
                  <Pressable
                    accessibilityRole="button"
                    disabled={claiming}
                    onPress={async () => {
                      if (!reopenReasonInput.trim()) {
                        setLocalError('Bắt buộc nhập lý do mở lại vụ việc.');
                        return;
                      }
                      setLocalError(null);
                      const ok = await onSubmitHandling(cluster.clusterCode, {
                        actionType: 'REOPEN',
                        expectedVersion: cluster.version,
                        reason: reopenReasonInput.trim(),
                      });
                      if (ok) {
                        setReopenReasonInput('');
                        setActivePanel('NONE');
                      }
                    }}
                    style={[styles.actionSubmitBtnWarn, claiming && styles.disabledBtn]}
                  >
                    <Text style={styles.actionSubmitBtnText}>Xác nhận mở lại vụ việc</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          ) : null}

          {/* Resolution / Handling History Timeline */}
          {Array.isArray(cluster.handlingHistory) && cluster.handlingHistory.length > 0 ? (
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Nhật ký xử lý ({cluster.handlingHistory.length})</Text>
              {cluster.handlingHistory.map((h, idx) => (
                <View key={`${h.timestamp || idx}-${idx}`} style={styles.historyRow}>
                  <Text style={styles.historyHeader}>
                    {h.actorBadge || 'Cán bộ UBND'} • {formatIncidentTimestamp(h.timestamp)}
                    {h.visibility === 'INTERNAL' ? ' • Nội bộ' : ''}
                  </Text>
                  {h.note ? <Text style={styles.historyNote}>{h.note}</Text> : null}
                </View>
              ))}
            </View>
          ) : null}
        </ScrollView>

        {/* Bottom Primary CTA Bar (TASK-073 & TASK-074) */}
        <View style={styles.footerBar}>
          {confirmResolveOpen && st !== 'RESOLVED' && onSubmitHandling ? (
            <View style={styles.confirmResolveCard}>
              <Text style={styles.confirmResolveTitle}>
                Xác nhận hoàn tất vụ {cluster.clusterCode}?
              </Text>
              <Text style={styles.confirmResolvePreview}>
                Người dân sẽ thấy: &ldquo;{citizenFeedbackInput.trim()}&rdquo;
              </Text>
              <View style={styles.footerRow}>
                <Pressable
                  accessibilityRole="button"
                  disabled={claiming}
                  onPress={async () => {
                    const ok = await onSubmitHandling(cluster.clusterCode, {
                      actionType: 'RESOLVE',
                      expectedVersion: cluster.version,
                      resolutionNote: citizenFeedbackInput.trim(),
                    });
                    if (ok) {
                      setConfirmResolveOpen(false);
                    }
                  }}
                  style={[styles.resolveConfirmBtn, claiming && styles.disabledBtn]}
                >
                  <Text style={styles.claimPrimaryBtnText}>Xác nhận đóng vụ</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setConfirmResolveOpen(false)}
                  style={styles.cancelSmallBtn}
                >
                  <Text style={styles.cancelSmallBtnText}>Hủy</Text>
                </Pressable>
              </View>
            </View>
          ) : st === 'OPEN' ? (
            <Pressable
              accessibilityRole="button"
              disabled={claiming}
              onPress={() => onClaimIncident(cluster.clusterCode)}
              style={({ pressed }) => [
                styles.claimPrimaryBtn,
                claiming && styles.disabledBtn,
                pressed && styles.pressed,
              ]}
            >
              {claiming ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <CheckCircle2 size={18} color="#FFFFFF" />
              )}
              <Text style={styles.claimPrimaryBtnText}>
                {claiming ? 'Đang ghi nhận tiếp nhận...' : 'Nhận xử lý'}
              </Text>
            </Pressable>
          ) : st === 'IN_PROGRESS' && onSubmitHandling ? (
            <View style={styles.footerRow}>
              <Pressable
                accessibilityRole="button"
                disabled={claiming}
                onPress={async () => {
                  await onSubmitHandling(cluster.clusterCode, {
                    actionType: 'RETURN_TO_QUEUE',
                    expectedVersion: cluster.version,
                    reason: 'Trả sự cố về hàng chờ tiếp nhận từ Mobile.',
                  });
                }}
                style={styles.returnQueueBtn}
              >
                <Text style={styles.returnQueueBtnText}>Trả hàng chờ</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={claiming}
                onPress={() => {
                  if (!citizenFeedbackInput.trim()) {
                    setActivePanel('PROGRESS');
                    setLocalError('Bắt buộc nhập kết quả xử lý / phản hồi người dân trước khi hoàn tất.');
                    return;
                  }
                  setLocalError(null);
                  setConfirmResolveOpen(true);
                }}
                style={({ pressed }) => [
                  styles.resolvePrimaryBtn,
                  claiming && styles.disabledBtn,
                  pressed && styles.pressed,
                ]}
              >
                <CheckCircle2 size={16} color="#FFFFFF" />
                <Text style={styles.claimPrimaryBtnText}>Hoàn tất</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.footerRow}>
              <View style={[styles.resolvedBanner, styles.flex1]}>
                <CheckCircle2 size={16} color="#047857" />
                <Text style={styles.resolvedText} numberOfLines={2}>
                  Đã hoàn tất{cluster.resolutionNote ? `: ${cluster.resolutionNote}` : ''}
                </Text>
              </View>
              {onSubmitHandling ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setLocalError(null);
                    setActivePanel('REOPEN');
                  }}
                  style={styles.returnQueueBtn}
                >
                  <Text style={styles.returnQueueBtnText}>Mở lại</Text>
                </Pressable>
              ) : null}
            </View>
          )}
        </View>
      </View>

      {/* Fullscreen Photo Viewer Modal */}
      <Modal
        visible={Boolean(fullscreenPhoto)}
        transparent
        animationType="fade"
        onRequestClose={() => setFullscreenPhoto(null)}
      >
        <View style={styles.lightboxBackdrop}>
          <View style={styles.lightboxTopBar}>
            <Text style={styles.lightboxCaption} numberOfLines={2}>
              {fullscreenPhoto?.caption || 'Ảnh hiện trường'}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Đóng ảnh toàn màn hình"
              onPress={() => setFullscreenPhoto(null)}
              style={styles.lightboxCloseBtn}
            >
              <X size={20} color="#FFFFFF" />
            </Pressable>
          </View>
          {fullscreenPhoto ? (
            <Image
              source={{ uri: fullscreenPhoto.uri, headers: authHeaders }}
              style={styles.lightboxImage}
              resizeMode="contain"
            />
          ) : null}
        </View>
      </Modal>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.canvas,
  },
  topBar: {
    backgroundColor: COLORS.officerNavy,
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  topIconBtn: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.md,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitleWrap: {
    flex: 1,
  },
  topTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  topSubtitle: {
    color: '#CBD5E1',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 1,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: SPACING.md,
    gap: SPACING.md,
    paddingBottom: SPACING.xxl,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: SPACING.sm,
    borderRadius: RADIUS.md,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  errorBannerText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '700',
    color: '#991B1B',
  },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: SPACING.md,
    gap: 10,
  },
  cardUrgent: {
    borderColor: '#FCA5A5',
    borderWidth: 1.5,
    backgroundColor: '#FFFDFD',
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#F1F5F9',
    borderRadius: RADIUS.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  categoryChipUrgent: {
    backgroundColor: '#FEE2E2',
  },
  categoryChipText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: COLORS.officerNavy,
  },
  categoryChipTextUrgent: {
    color: '#B91C1C',
  },
  statusChip: {
    borderRadius: RADIUS.full,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  statusChipText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  titleText: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.textPrimary,
    lineHeight: 22,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metaText: {
    flex: 1,
    fontSize: 12,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  addressBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 10,
    gap: 6,
  },
  addressTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  addressText: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
    lineHeight: 19,
  },
  coordText: {
    fontSize: 11.5,
    color: COLORS.primary,
    fontWeight: '600',
  },
  mapActionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  mapPrimaryBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.officerNavy,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
  },
  mapPrimaryBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
  mapSecondaryBtn: {
    minHeight: 42,
    borderRadius: RADIUS.md,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 12,
  },
  mapSecondaryBtnText: {
    color: COLORS.officerNavy,
    fontSize: 12.5,
    fontWeight: '700',
  },
  assigneeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: RADIUS.md,
    padding: 10,
  },
  assigneeTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#1E40AF',
  },
  assigneeSub: {
    fontSize: 11.5,
    color: '#3B82F6',
    marginTop: 1,
  },
  flex1: {
    flex: 1,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 2,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.officerNavy,
  },
  sectionHint: {
    fontSize: 11,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  loadingCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  loadingText: {
    fontSize: 12.5,
    color: COLORS.textSecondary,
    flex: 1,
  },
  reportCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: SPACING.md,
    gap: 9,
  },
  reportCardInjury: {
    borderColor: '#F87171',
    borderWidth: 1.5,
    backgroundColor: '#FFF5F5',
  },
  reportTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  reportCode: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.officerNavy,
    flex: 1,
  },
  reportTime: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  injuryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEE2E2',
    borderRadius: RADIUS.sm,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  injuryBadgeText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '800',
    color: '#991B1B',
  },
  reportDesc: {
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.textPrimary,
  },
  reportSubAddress: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  contactLabel: {
    fontSize: 11,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  contactPhone: {
    fontSize: 14,
    fontWeight: '800',
    color: '#B91C1C',
  },
  callBtn: {
    minHeight: 40,
    borderRadius: RADIUS.md,
    backgroundColor: '#DC2626',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
  },
  callBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
  noPhoneText: {
    fontSize: 12,
    color: COLORS.textMuted,
    fontStyle: 'italic',
  },
  photoSection: {
    gap: 8,
    paddingTop: 4,
  },
  photoLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  photoLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.officerNavy,
    flex: 1,
  },
  photoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  photoThumbWrap: {
    width: 96,
    height: 96,
    borderRadius: RADIUS.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#E2E8F0',
  },
  photoThumb: {
    width: '100%',
    height: '100%',
  },
  noPhotoText: {
    fontSize: 11.5,
    color: COLORS.textMuted,
  },
  historyRow: {
    borderLeftWidth: 2,
    borderLeftColor: COLORS.primaryBorder,
    paddingLeft: 10,
    paddingVertical: 3,
    gap: 2,
  },
  historyHeader: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.officerNavy,
  },
  historyNote: {
    fontSize: 12.5,
    color: COLORS.textSecondary,
    lineHeight: 18,
  },
  footerBar: {
    backgroundColor: COLORS.card,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
    padding: SPACING.md,
  },
  claimPrimaryBtn: {
    minHeight: Math.max(MIN_TOUCH_TARGET, 50),
    borderRadius: RADIUS.lg,
    backgroundColor: COLORS.citizenCrimson,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  claimPrimaryBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  disabledBtn: {
    opacity: 0.65,
  },
  inProgressBanner: {
    minHeight: 46,
    borderRadius: RADIUS.md,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 12,
  },
  inProgressText: {
    color: '#1E40AF',
    fontSize: 13,
    fontWeight: '800',
    flex: 1,
  },
  resolvedBanner: {
    minHeight: 46,
    borderRadius: RADIUS.md,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 12,
  },
  resolvedText: {
    color: '#047857',
    fontSize: 13,
    fontWeight: '700',
    flex: 1,
  },
  lightboxBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.94)',
    justifyContent: 'space-between',
    paddingVertical: SPACING.xl,
  },
  lightboxTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    gap: 10,
  },
  lightboxCaption: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  lightboxCloseBtn: {
    width: 42,
    height: 42,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lightboxImage: {
    flex: 1,
    width: '100%',
  },
  pressed: {
    opacity: 0.84,
  },
  quickActionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  quickChip: {
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  quickChipActive: {
    backgroundColor: COLORS.officerNavy,
    borderColor: COLORS.officerNavy,
  },
  quickChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.officerNavy,
  },
  quickChipTextActive: {
    color: '#FFFFFF',
  },
  actionFormBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: RADIUS.md,
    padding: 10,
    gap: 6,
  },
  formLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  formInput: {
    minHeight: 40,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 13,
    color: COLORS.textPrimary,
  },
  formMultiline: {
    minHeight: 64,
    textAlignVertical: 'top',
  },
  actionSubmitBtn: {
    minHeight: 42,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.officerNavy,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  actionSubmitBtnWarn: {
    minHeight: 42,
    borderRadius: RADIUS.md,
    backgroundColor: '#B45309',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  actionSubmitBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  callLogList: {
    gap: 6,
    marginBottom: 4,
  },
  callLogItem: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FCD34D',
    borderRadius: RADIUS.sm,
    padding: 8,
    gap: 2,
  },
  callLogTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#92400E',
  },
  callLogMeta: {
    fontSize: 11,
    color: '#78350F',
  },
  callLogNote: {
    fontSize: 12,
    color: COLORS.textPrimary,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  returnQueueBtn: {
    minHeight: 46,
    paddingHorizontal: 14,
    borderRadius: RADIUS.md,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  returnQueueBtnText: {
    color: '#92400E',
    fontSize: 13,
    fontWeight: '800',
  },
  resolvePrimaryBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: RADIUS.md,
    backgroundColor: '#0F766E',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  confirmResolveCard: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1.5,
    borderColor: '#10B981',
    borderRadius: RADIUS.md,
    padding: 10,
    gap: 6,
  },
  confirmResolveTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#065F46',
  },
  confirmResolvePreview: {
    fontSize: 12,
    color: '#047857',
    fontStyle: 'italic',
  },
  resolveConfirmBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: RADIUS.md,
    backgroundColor: '#047857',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelSmallBtn: {
    minHeight: 42,
    paddingHorizontal: 14,
    borderRadius: RADIUS.md,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelSmallBtnText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '700',
  },
});
