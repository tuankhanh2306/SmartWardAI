/**
 * SmartWard AI Mobile — Màn hình Cổng Chọn Vai Trò / Đăng Nhập Trước Khi Vào Ứng Dụng
 * - Phân tách rạch ròi giữa Người dân (Công dân) và Cán bộ / Công chức (Đăng nhập Mã cán bộ + PIN).
 * - Giữ lối vào "Cần trợ giúp khẩn cấp (113 · 115 · 114)" truy cập tức thì 1 chạm không cần đăng nhập.
 */

import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ChevronRight,
  Landmark,
  PhoneCall,
  ShieldCheck,
  UserRound,
  X,
} from 'lucide-react-native';
import { EmergencyHelpScreen } from './EmergencyHelpScreen';
import { useAccessibility } from '../context/AccessibilityContext';
import { useResponsivePhone } from '../theme/responsive';
import { COLORS, MIN_TOUCH_TARGET, RADIUS, SPACING } from '../theme/tokens';

export interface MobileRoleGatewayScreenProps {
  onSelectCitizen: () => void;
  onSelectOfficer: () => void;
}

export const MobileRoleGatewayScreen: React.FC<MobileRoleGatewayScreenProps> = ({
  onSelectCitizen,
  onSelectOfficer,
}) => {
  const { typography, fontScaleMode } = useAccessibility();
  const responsive = useResponsivePhone(fontScaleMode);
  const [emergencyModalVisible, setEmergencyModalVisible] = useState(false);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom', 'left', 'right']}>
      {/* Crimson Header */}
      <View style={[styles.header, { paddingHorizontal: responsive.horizontalPadding }]}>
        <View style={styles.emblem}>
          <Landmark size={22} color={COLORS.citizenGoldLight} />
        </View>
        <View style={styles.headerTextCol}>
          <Text style={[styles.appName, typography.headingMd]} numberOfLines={1}>
            SmartWard AI • An Giang
          </Text>
          <Text style={[styles.appSubtitle, typography.captionSm]} numberOfLines={2}>
            Cổng dịch vụ công &amp; điều hành địa bàn cấp xã/phường
          </Text>
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          { paddingHorizontal: responsive.horizontalPadding },
        ]}
      >
        <View style={styles.introBox}>
          <Text style={[styles.introTitle, typography.headingMd]}>
            Chọn vai trò để bắt đầu
          </Text>
          <Text style={[styles.introDesc, typography.captionSm]}>
            Tài khoản Cán bộ chỉ làm việc trên bàn TTPVHCC / UBND và cần đăng xuất nếu muốn chuyển sang vai trò Người dân.
          </Text>
        </View>

        {/* Instant Pre-Login Emergency Help Entry (TASK-061) */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cần trợ giúp khẩn cấp — Gọi 113, 115, 114 ngay"
          onPress={() => setEmergencyModalVisible(true)}
          style={({ pressed }) => [styles.emergencyCard, pressed && styles.pressed]}
        >
          <View style={styles.emergencyIconWrap}>
            <PhoneCall size={20} color="#DC2626" />
          </View>
          <View style={styles.flex1}>
            <Text style={styles.emergencyTitle}>
              Cần trợ giúp khẩn cấp (113 · 115 · 114)
            </Text>
            <Text style={styles.emergencySub}>
              Gọi trực tiếp Y tế, Công an, Cứu hộ gần nhất — không cần đăng nhập
            </Text>
          </View>
          <ChevronRight size={18} color="#DC2626" />
        </Pressable>

        {/* Role 1: Citizen */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Vào Cổng Người Dân"
          onPress={onSelectCitizen}
          style={({ pressed }) => [styles.roleCardCitizen, pressed && styles.pressed]}
        >
          <View style={styles.roleTopRow}>
            <View style={styles.citizenIconBadge}>
              <UserRound size={24} color="#FFFFFF" />
            </View>
            <View style={styles.flex1}>
              <Text style={styles.roleBadgeCitizen}>CÔNG DÂN</Text>
              <Text style={[styles.roleTitle, typography.headingMd]}>
                Tôi là Người dân
              </Text>
            </View>
            <ChevronRight size={20} color={COLORS.citizenCrimson} />
          </View>
          <Text style={styles.roleDesc}>
            • Tra cứu 40 TTHC cấp xã &amp; kiểm tra trước tờ khai{'\n'}
            • Phản ánh sự cố địa phương (ổ gà, ngập nước, tai nạn...) kèm GPS &amp; ảnh{'\n'}
            • Theo dõi kết quả giải quyết từ UBND &amp; TTPVHCC
          </Text>
          <View style={styles.citizenCta}>
            <Text style={styles.citizenCtaText}>Vào Cổng Người Dân →</Text>
          </View>
        </Pressable>

        {/* Role 2: Officer Login */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Đăng nhập Cán bộ Công chức"
          onPress={onSelectOfficer}
          style={({ pressed }) => [styles.roleCardOfficer, pressed && styles.pressed]}
        >
          <View style={styles.roleTopRow}>
            <View style={styles.officerIconBadge}>
              <ShieldCheck size={24} color={COLORS.citizenGoldLight} />
            </View>
            <View style={styles.flex1}>
              <Text style={styles.roleBadgeOfficer}>CÁN BỘ / CÔNG CHỨC</Text>
              <Text style={[styles.roleTitle, typography.headingMd]}>
                Đăng nhập Bàn Cán Bộ
              </Text>
            </View>
            <ChevronRight size={20} color={COLORS.officerNavy} />
          </View>
          <Text style={styles.roleDesc}>
            • Bàn TTPVHCC: tiếp nhận, quét QR &amp; thẩm định hồ sơ{'\n'}
            • Bàn UBND: mở chi tiết sự cố, xem ảnh hiện trường, gọi người báo &amp; nhận xử lý{'\n'}
            • Tách biệt hoàn toàn phiên Cán bộ khỏi giao diện báo cáo của Người dân
          </Text>
          <View style={styles.officerCta}>
            <Text style={styles.officerCtaText}>Đăng nhập bằng Mã cán bộ &amp; PIN →</Text>
          </View>
        </Pressable>
      </ScrollView>

      {/* Pre-login Emergency Modal */}
      <Modal
        visible={emergencyModalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setEmergencyModalVisible(false)}
      >
        <SafeAreaView style={styles.modalSafe} edges={['top', 'bottom', 'left', 'right']}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalHeaderTitle}>Trợ giúp khẩn cấp</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Đóng màn hình khẩn cấp"
              onPress={() => setEmergencyModalVisible(false)}
              style={styles.modalCloseBtn}
            >
              <X size={20} color="#FFFFFF" />
            </Pressable>
          </View>
          <EmergencyHelpScreen
            onProceedToReportPothole={() => {
              setEmergencyModalVisible(false);
              onSelectCitizen();
            }}
          />
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.citizenCrimson,
  },
  header: {
    paddingVertical: SPACING.md,
    backgroundColor: COLORS.citizenCrimson,
    borderBottomWidth: 2,
    borderBottomColor: COLORS.citizenGoldBorder,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  emblem: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.citizenEmblemBg,
    borderWidth: 1.5,
    borderColor: COLORS.citizenGoldBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTextCol: {
    flex: 1,
  },
  appName: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  appSubtitle: {
    color: COLORS.citizenGoldSoft,
    marginTop: 2,
  },
  scroll: {
    flex: 1,
    backgroundColor: COLORS.citizenSurface,
  },
  content: {
    paddingVertical: SPACING.lg,
    gap: SPACING.md,
    paddingBottom: SPACING.xxxl,
  },
  introBox: {
    gap: 4,
  },
  introTitle: {
    color: COLORS.textPrimary,
    fontWeight: '800',
  },
  introDesc: {
    color: COLORS.textSecondary,
    lineHeight: 18,
  },
  emergencyCard: {
    minHeight: MIN_TOUCH_TARGET + 10,
    backgroundColor: '#FEF2F2',
    borderWidth: 1.5,
    borderColor: '#FCA5A5',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  emergencyIconWrap: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.full,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emergencyTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#991B1B',
  },
  emergencySub: {
    fontSize: 11.5,
    color: '#7F1D1D',
    marginTop: 2,
    lineHeight: 16,
  },
  roleCardCitizen: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.xl,
    borderWidth: 1.5,
    borderColor: '#FECACA',
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  roleCardOfficer: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.xl,
    borderWidth: 1.5,
    borderColor: '#BFDBFE',
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  roleTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  citizenIconBadge: {
    width: 46,
    height: 46,
    borderRadius: RADIUS.lg,
    backgroundColor: COLORS.citizenCrimson,
    alignItems: 'center',
    justifyContent: 'center',
  },
  officerIconBadge: {
    width: 46,
    height: 46,
    borderRadius: RADIUS.lg,
    backgroundColor: COLORS.officerNavy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleBadgeCitizen: {
    fontSize: 10.5,
    fontWeight: '800',
    color: COLORS.citizenCrimson,
    letterSpacing: 0.6,
  },
  roleBadgeOfficer: {
    fontSize: 10.5,
    fontWeight: '800',
    color: COLORS.officerNavy,
    letterSpacing: 0.6,
  },
  roleTitle: {
    color: COLORS.textPrimary,
    fontWeight: '800',
  },
  roleDesc: {
    fontSize: 12.5,
    color: COLORS.textSecondary,
    lineHeight: 19,
  },
  citizenCta: {
    minHeight: 44,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.citizenCrimson,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  citizenCtaText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  officerCta: {
    minHeight: 44,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.officerNavy,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  officerCtaText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  flex1: {
    flex: 1,
  },
  modalSafe: {
    flex: 1,
    backgroundColor: '#FFFBFB',
  },
  modalHeader: {
    backgroundColor: '#9F0C1E',
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalHeaderTitle: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 15,
  },
  modalCloseBtn: {
    padding: 6,
  },
  pressed: {
    opacity: 0.85,
  },
});
