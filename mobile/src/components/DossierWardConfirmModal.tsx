import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Check, Info, MapPin, Navigation, Search, Send, X } from 'lucide-react-native';
import type { WardItem } from '../core/angiangWards';
import {
  filterCommuneWardsForConfirm,
  formatDistanceVi,
} from '../core/wardConfirmHelper';
import { COLORS, MIN_TOUCH_TARGET, RADIUS, SPACING } from '../theme/tokens';

export interface DossierWardConfirmModalProps {
  visible: boolean;
  currentWard: WardItem;
  allWards: WardItem[];
  isDetectingGps: boolean;
  gpsError: string | null;
  onDetectNearestGps: () => Promise<{ ward: WardItem; distanceMeters: number } | null>;
  onCancel: () => void;
  onConfirm: (targetWard: WardItem) => void;
}

export const DossierWardConfirmModal: React.FC<DossierWardConfirmModalProps> = ({
  visible,
  currentWard,
  allWards,
  isDetectingGps,
  gpsError,
  onDetectNearestGps,
  onCancel,
  onConfirm,
}) => {
  const [selectedWard, setSelectedWard] = useState<WardItem>(currentWard);
  const [keyword, setKeyword] = useState('');
  const [gpsSuccessText, setGpsSuccessText] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setSelectedWard(currentWard);
    setKeyword('');
    setGpsSuccessText(null);
  }, [visible, currentWard]);

  const filteredWards = useMemo(
    () => filterCommuneWardsForConfirm(allWards, keyword),
    [allWards, keyword]
  );

  const handleUseCurrentGps = async () => {
    setGpsSuccessText(null);
    const nearest = await onDetectNearestGps();
    if (nearest?.ward) {
      const matched = allWards.find((w) => w.code === nearest.ward.code) || nearest.ward;
      setSelectedWard(matched);
      setGpsSuccessText(
        `Đã chọn cơ quan gần nhất theo vị trí hiện tại: ${matched.name} (${formatDistanceVi(nearest.distanceMeters)}).`
      );
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onCancel}
    >
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <View style={styles.headerTextWrap}>
            <Text style={styles.title}>Xác nhận xã/phường tiếp nhận</Text>
            <Text style={styles.subtitle}>
              Kiểm tra đúng đơn vị tiếp nhận trước khi gửi hồ sơ lên hệ thống.
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Đóng"
            onPress={onCancel}
            style={styles.closeBtn}
          >
            <X size={20} color={COLORS.textPrimary} />
          </Pressable>
        </View>

        <View style={styles.body}>
          <View style={styles.selectedCard}>
            <Text style={styles.selectedKicker}>CƠ QUAN TIẾP NHẬN ĐANG CHỌN</Text>
            <Text style={styles.selectedTitle}>UBND / TTPVHCC {selectedWard.name}</Text>
            <View style={styles.selectedAddressRow}>
              <MapPin size={14} color={COLORS.primary} />
              <Text style={styles.selectedAddress}>{selectedWard.officeAddress}</Text>
            </View>
          </View>

          <Pressable
            accessibilityRole="button"
            disabled={isDetectingGps}
            onPress={() => {
              void handleUseCurrentGps();
            }}
            style={({ pressed }) => [styles.gpsButton, pressed && styles.pressed]}
          >
            {isDetectingGps ? (
              <ActivityIndicator size="small" color={COLORS.onPrimary} />
            ) : (
              <Navigation size={16} color={COLORS.onPrimary} />
            )}
            <Text style={styles.gpsButtonText}>
              {isDetectingGps
                ? 'Đang xác định vị trí GPS...'
                : 'Dùng vị trí hiện tại (cơ quan gần nhất)'}
            </Text>
          </Pressable>

          {gpsSuccessText ? (
            <View style={styles.gpsOkBox}>
              <Text style={styles.gpsOkText}>{gpsSuccessText}</Text>
            </View>
          ) : null}

          {gpsError ? (
            <View style={styles.gpsErrBox}>
              <Text style={styles.gpsErrText}>{gpsError}</Text>
            </View>
          ) : null}

          <View style={styles.searchBox}>
            <Search size={16} color={COLORS.textMuted} />
            <TextInput
              value={keyword}
              onChangeText={setKeyword}
              placeholder="Tìm nhanh tên xã, phường, đặc khu..."
              placeholderTextColor={COLORS.textMuted}
              style={styles.searchInput}
              returnKeyType="search"
            />
            {keyword.length > 0 ? (
              <Pressable onPress={() => setKeyword('')} hitSlop={10}>
                <X size={16} color={COLORS.textMuted} />
              </Pressable>
            ) : null}
          </View>

          <ScrollView style={styles.wardList} keyboardShouldPersistTaps="handled">
            {filteredWards.length === 0 ? (
              <Text style={styles.emptyText}>Không tìm thấy xã/phường phù hợp.</Text>
            ) : (
              filteredWards.map((ward) => {
                const isSelected = ward.code === selectedWard.code;
                return (
                  <Pressable
                    key={ward.code}
                    accessibilityRole="button"
                    onPress={() => setSelectedWard(ward)}
                    style={[styles.wardRow, isSelected && styles.wardRowActive]}
                  >
                    <View style={styles.wardInfo}>
                      <Text style={[styles.wardName, isSelected && styles.wardNameActive]}>
                        {ward.name}
                      </Text>
                      <Text style={styles.wardArea} numberOfLines={1}>
                        {ward.area}
                      </Text>
                    </View>
                    {isSelected ? <Check size={18} color={COLORS.successText} /> : null}
                  </Pressable>
                );
              })
            )}
          </ScrollView>

          <View style={styles.limitNotice}>
            <Info size={15} color="#92400E" />
            <Text style={styles.limitNoticeText}>
              Mỗi công dân (theo số CCCD) được gửi tối đa 5 hồ sơ/ngày trên toàn hệ thống.
            </Text>
          </View>
        </View>

        <View style={styles.footer}>
          <Pressable
            accessibilityRole="button"
            onPress={onCancel}
            style={({ pressed }) => [styles.cancelBtn, pressed && styles.pressed]}
          >
            <Text style={styles.cancelBtnText}>Hủy</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => onConfirm(selectedWard)}
            style={({ pressed }) => [styles.confirmBtn, pressed && styles.pressed]}
          >
            <Send size={15} color={COLORS.onPrimary} />
            <Text style={styles.confirmBtnText} numberOfLines={1}>
              Xác nhận gửi hồ sơ
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.citizenSurface,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
    backgroundColor: COLORS.card,
  },
  headerTextWrap: {
    flex: 1,
    paddingRight: SPACING.sm,
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  subtitle: {
    marginTop: 2,
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  closeBtn: {
    width: MIN_TOUCH_TARGET,
    height: MIN_TOUCH_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  selectedCard: {
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#99F6E4',
    gap: 4,
  },
  selectedKicker: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0F766E',
  },
  selectedTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  selectedAddressRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  selectedAddress: {
    flex: 1,
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  gpsButton: {
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: SPACING.md,
  },
  gpsButtonText: {
    color: COLORS.onPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  gpsOkBox: {
    padding: SPACING.sm,
    borderRadius: RADIUS.sm,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  gpsOkText: {
    fontSize: 12,
    color: '#065F46',
    fontWeight: '600',
  },
  gpsErrBox: {
    padding: SPACING.sm,
    borderRadius: RADIUS.sm,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  gpsErrText: {
    fontSize: 12,
    color: '#991B1B',
  },
  searchBox: {
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    backgroundColor: COLORS.card,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: COLORS.textPrimary,
    paddingVertical: 8,
  },
  wardList: {
    flex: 1,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    backgroundColor: COLORS.card,
  },
  emptyText: {
    padding: SPACING.md,
    textAlign: 'center',
    fontSize: 12,
    color: COLORS.textMuted,
  },
  wardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  wardRowActive: {
    backgroundColor: '#ECFDF5',
  },
  wardInfo: {
    flex: 1,
    paddingRight: SPACING.sm,
  },
  wardName: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  wardNameActive: {
    fontWeight: '800',
    color: '#065F46',
  },
  wardArea: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  limitNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: SPACING.sm,
    borderRadius: RADIUS.sm,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  limitNoticeText: {
    flex: 1,
    fontSize: 11,
    color: '#92400E',
    lineHeight: 16,
  },
  footer: {
    flexDirection: 'row',
    gap: SPACING.sm,
    padding: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
    backgroundColor: COLORS.card,
  },
  cancelBtn: {
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    backgroundColor: COLORS.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  confirmBtn: {
    flex: 1,
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: RADIUS.md,
    backgroundColor: '#0F766E',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: SPACING.md,
  },
  confirmBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.onPrimary,
  },
  pressed: {
    opacity: 0.85,
  },
});
