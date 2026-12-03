/**
 * SmartWard AI Mobile — Danh sách trạng thái & lịch sử từng phản ánh hiện trường (TASK-055)
 * Hiển thị rõ: Chờ mạng | Đang gửi | Cần thử lại | Cần chỉnh sửa | Đã tiếp nhận,
 * kèm mã phản ánh, UBND thụ lý và nút Thử gửi lại / Sửa vị trí theo từng mục.
 */

import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Building2, CheckCircle2, Clock, Edit3, RefreshCw } from 'lucide-react-native';
import {
  getIncidentSyncStatusMeta,
  getLiveIncidentStatusMeta,
  type LiveIncidentTrackingInfo,
} from '../core/incidentSyncHistory';
import type { IncidentSyncHistoryRow } from '../storage/sqliteDb';
import { COLORS, MIN_TOUCH_TARGET, RADIUS, SPACING } from '../theme/tokens';

interface IncidentSyncHistoryListProps {
  items: IncidentSyncHistoryRow[];
  busyLocalId?: string | null;
  liveStatusByLocalId?: Record<string, LiveIncidentTrackingInfo>;
  refreshingStatuses?: boolean;
  onRefreshStatuses?: () => void;
  onRetryItem: (localId: string) => void;
  onEditItem: (item: IncidentSyncHistoryRow) => void;
}

export const IncidentSyncHistoryList: React.FC<IncidentSyncHistoryListProps> = ({
  items,
  busyLocalId,
  liveStatusByLocalId,
  refreshingStatuses,
  onRefreshStatuses,
  onRetryItem,
  onEditItem,
}) => {
  if (!items || items.length === 0) {
    return null;
  }

  const hasAcceptedItems = items.some((i) => i.sync_status === 'ACCEPTED');

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.headerTitle}>Lịch sử gửi & đồng bộ từng phản ánh ({items.length})</Text>
        {hasAcceptedItems && onRefreshStatuses ? (
          <Pressable
            accessibilityRole="button"
            disabled={Boolean(refreshingStatuses)}
            onPress={onRefreshStatuses}
            style={styles.refreshBtn}
          >
            <RefreshCw size={12} color={COLORS.primary} />
            <Text style={styles.refreshBtnText}>
              {refreshingStatuses ? 'Đang tải...' : 'Cập nhật tiến độ'}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {items.map((item) => {
        const meta = getIncidentSyncStatusMeta(item.sync_status);
        const isBusy = busyLocalId === item.local_id || item.sync_status === 'SENDING';

        return (
          <View key={item.local_id} style={styles.card}>
            <View style={styles.topRow}>
              <Text style={styles.itemTitle} numberOfLines={1}>
                {item.title}
              </Text>
              <View
                style={[
                  styles.statusBadge,
                  { backgroundColor: meta.bgColor, borderColor: meta.borderColor },
                ]}
              >
                <Text style={[styles.statusText, { color: meta.textColor }]}>{meta.label}</Text>
              </View>
            </View>

            <Text style={styles.descText} numberOfLines={2}>
              {item.description}
            </Text>

            <View style={styles.metaRow}>
              <Building2 size={13} color={COLORS.primary} />
              <Text style={styles.metaText} numberOfLines={1}>
                UBND {item.target_ward_name || item.target_ward_code}
              </Text>
            </View>

            {item.sync_status === 'ACCEPTED' && (item.report_code || item.cluster_code) ? (
              <View style={styles.receiptBox}>
                <CheckCircle2 size={13} color="#166534" />
                <Text style={styles.receiptText}>
                  Mã phản ánh: {item.report_code || item.cluster_code}
                  {item.cluster_code && item.report_code ? ` (Cụm ${item.cluster_code})` : ''}
                </Text>
              </View>
            ) : null}

            {item.sync_status === 'ACCEPTED' && liveStatusByLocalId?.[item.local_id] ? (() => {
              const live = liveStatusByLocalId[item.local_id];
              const liveMeta = getLiveIncidentStatusMeta(live.status);
              return (
                <View style={styles.liveBox}>
                  <View style={styles.liveHeaderRow}>
                    <Text style={styles.liveLabel}>Tiến độ UBND:</Text>
                    <View
                      style={[
                        styles.liveBadge,
                        { backgroundColor: liveMeta.bgColor, borderColor: liveMeta.borderColor },
                      ]}
                    >
                      <Text style={[styles.liveBadgeText, { color: liveMeta.textColor }]}>
                        {liveMeta.label}
                      </Text>
                    </View>
                  </View>
                  {live.assignedUnit ? (
                    <Text style={styles.liveDetailText}>Đơn vị phụ trách: {live.assignedUnit}</Text>
                  ) : null}
                  {live.resolutionNote ? (
                    <Text style={styles.liveDetailText}>Kết quả: {live.resolutionNote}</Text>
                  ) : null}
                  {live.externalContactAgency ? (
                    <Text style={styles.liveDetailText}>
                      Đã liên hệ phối hợp: {live.externalContactAgency}
                    </Text>
                  ) : null}
                  {live.publicHistory.length > 0 ? (
                    <View style={styles.liveHistoryList}>
                      {live.publicHistory.map((h, idx) => (
                        <Text key={`${item.local_id}_h_${idx}`} style={styles.liveHistoryItem}>
                          • {h.note}
                        </Text>
                      ))}
                    </View>
                  ) : null}
                </View>
              );
            })() : null}

            {item.last_error && item.sync_status !== 'ACCEPTED' ? (
              <Text style={styles.errorText}>
                {item.error_category === 'LOCATION_OR_VALIDATION'
                  ? `Cần chỉnh sửa vị trí/nội dung: ${item.last_error}`
                  : `Lỗi mạng (lần ${item.retry_count}): ${item.last_error}`}
              </Text>
            ) : null}

            <View style={styles.bottomRow}>
              <View style={styles.timeRow}>
                <Clock size={11} color={COLORS.textMuted} />
                <Text style={styles.timeText}>
                  {new Date(item.updated_at || item.created_at).toLocaleString('vi-VN')}
                </Text>
              </View>

              {(item.sync_status === 'WAITING_NETWORK' || item.sync_status === 'RETRY_NEEDED') && (
                <Pressable
                  accessibilityRole="button"
                  disabled={isBusy}
                  onPress={() => onRetryItem(item.local_id)}
                  style={styles.retryBtn}
                >
                  <RefreshCw size={12} color="#FFFFFF" />
                  <Text style={styles.retryBtnText}>{isBusy ? 'Đang gửi...' : 'Thử gửi lại'}</Text>
                </Pressable>
              )}

              {item.sync_status === 'EDIT_REQUIRED' && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => onEditItem(item)}
                  style={styles.editBtn}
                >
                  <Edit3 size={12} color="#FFFFFF" />
                  <Text style={styles.retryBtnText}>Sửa vị trí / nội dung</Text>
                </Pressable>
              )}
            </View>
          </View>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  headerTitle: {
    flex: 1,
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.primary,
  },
  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  refreshBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primary,
  },
  liveBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 8,
    gap: 4,
  },
  liveHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  liveLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  liveBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
  },
  liveBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  liveDetailText: {
    fontSize: 11.5,
    color: COLORS.textPrimary,
    lineHeight: 16,
  },
  liveHistoryList: {
    marginTop: 2,
    gap: 2,
  },
  liveHistoryItem: {
    fontSize: 11,
    color: COLORS.textSecondary,
    lineHeight: 15,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    padding: SPACING.md,
    gap: 6,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  itemTitle: {
    flex: 1,
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '800',
  },
  descText: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  metaText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  receiptBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F0FDF4',
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  receiptText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#166534',
  },
  errorText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#991B1B',
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 2,
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  timeText: {
    fontSize: 10,
    color: COLORS.textMuted,
  },
  retryBtn: {
    minHeight: Math.max(32, MIN_TOUCH_TARGET - 12),
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.md,
  },
  editBtn: {
    minHeight: Math.max(32, MIN_TOUCH_TARGET - 12),
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#B91C1C',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.md,
  },
  retryBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
