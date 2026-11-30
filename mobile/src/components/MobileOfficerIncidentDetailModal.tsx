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
import type { IssueClusterDto } from '../types/api.types';

export interface MobileOfficerIncidentDetailModalProps {
  visible: boolean;
  cluster: IssueClusterDto | null;
  loadingDetail?: boolean;
  detailError?: string | null;
  claiming?: boolean;
  onClose: () => void;
  onRefresh: () => void;
  onClaimIncident: (clusterCode: string) => void;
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
  onClose,
  onRefresh,
  onClaimIncident,
}) => {
  const [authHeaders, setAuthHeaders] = useState<Record<string, string>>({});
  const [fullscreenPhoto, setFullscreenPhoto] = useState<FullscreenPhotoState | null>(null);
  const apiBaseUrl = getActiveApiBaseUrl();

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

          {/* Resolution / Handling History Timeline */}
          {Array.isArray(cluster.handlingHistory) && cluster.handlingHistory.length > 0 ? (
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Nhật ký xử lý ({cluster.handlingHistory.length})</Text>
              {cluster.handlingHistory.map((h, idx) => (
                <View key={`${h.timestamp || idx}-${idx}`} style={styles.historyRow}>
                  <Text style={styles.historyHeader}>
                    {h.actorBadge || 'Cán bộ UBND'} • {formatIncidentTimestamp(h.timestamp)}
                  </Text>
                  {h.note ? <Text style={styles.historyNote}>{h.note}</Text> : null}
                </View>
              ))}
            </View>
          ) : null}
        </ScrollView>

        {/* Bottom Primary CTA Bar */}
        <View style={styles.footerBar}>
          {st === 'OPEN' ? (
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
          ) : st === 'IN_PROGRESS' ? (
            <View style={styles.inProgressBanner}>
              <UserCheck size={17} color="#1D4ED8" />
              <Text style={styles.inProgressText}>
                Đang xử lý • Phụ trách: {cluster.assignedUnit || cluster.assignedByBadge || 'Cán bộ UBND'}
              </Text>
            </View>
          ) : (
            <View style={styles.resolvedBanner}>
              <CheckCircle2 size={17} color="#047857" />
              <Text style={styles.resolvedText}>
                Đã hoàn tất{cluster.resolutionNote ? `: ${cluster.resolutionNote}` : ''}
              </Text>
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
});
