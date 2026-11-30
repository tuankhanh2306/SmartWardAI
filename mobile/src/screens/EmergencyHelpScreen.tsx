/**
 * SmartWard AI Mobile — Lối vào 3: Cần Trợ Giúp Khẩn Cấp (TASK-061)
 * - Mở trực tiếp TRƯỚC KHI đăng nhập, KHÔNG bắt chụp ảnh hay cấp GPS.
 * - Bấm gọi mở trình gọi trực tiếp (tel:113 / tel:115 / tel:114), KHÔNG tự tạo phiếu.
 * - Trên máy tính (web preview), hiển thị số lớn kèm nút Sao chép số.
 * - Tách riêng luồng "Sau khi an toàn -> Báo ổ gà cho UBND [Tên phường]" (dùng lại vị trí nếu chọn).
 */

import React, { useState } from 'react';
import {
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import {
  AlertTriangle,
  Check,
  Copy,
  MapPin,
  PhoneCall,
  ShieldAlert,
  Wrench,
} from 'lucide-react-native';
import { useAccessibility } from '../context/AccessibilityContext';
import { useWard } from '../context/WardContext';
import type { RootTabParamList } from '../navigation/BottomTabNavigator';
import { useResponsivePhone } from '../theme/responsive';
import { COLORS, MIN_TOUCH_TARGET, RADIUS, SPACING } from '../theme/tokens';

interface EmergencyNumberItem {
  id: string;
  number: string;
  agency: string;
  scope: string;
  accentColor: string;
  bgColor: string;
  borderColor: string;
}

const VERIFIED_NUMBERS: EmergencyNumberItem[] = [
  {
    id: 'police',
    number: '113',
    agency: 'Công an (Cảnh sát phản ứng nhanh)',
    scope: 'Tai nạn giao thông, an ninh trật tự, sự cố khẩn cấp ngoài đường',
    accentColor: '#DC2626',
    bgColor: '#FEF2F2',
    borderColor: '#FCA5A5',
  },
  {
    id: 'ambulance',
    number: '115',
    agency: 'Cấp cứu y tế',
    scope: 'Người bị thương, ngã xe cần sơ cứu và xe cấp cứu ngay',
    accentColor: '#EA580C',
    bgColor: '#FFF7ED',
    borderColor: '#FDBA74',
  },
  {
    id: 'fire',
    number: '114',
    agency: 'PCCC & Cứu nạn cứu hộ',
    scope: 'Cháy nổ, mắc kẹt, tình huống cứu nạn cứu hộ khẩn cấp',
    accentColor: '#B45309',
    bgColor: '#FEFCE8',
    borderColor: '#FDE047',
  },
];

export interface EmergencyHelpScreenProps {
  /** Optional handler when opened inside pre-onboarding Modal before BottomTabNavigator mounts */
  onProceedToReportPothole?: () => void;
}

export const EmergencyHelpScreen: React.FC<EmergencyHelpScreenProps> = ({
  onProceedToReportPothole,
}) => {
  const { currentWard } = useWard();
  const { typography, fontScaleMode } = useAccessibility();
  const responsive = useResponsivePhone(fontScaleMode);
  const [copiedNum, setCopiedNum] = useState<string | null>(null);

  let tabNav: BottomTabNavigationProp<RootTabParamList> | null = null;
  try {
    tabNav = useNavigation<BottomTabNavigationProp<RootTabParamList>>();
  } catch {
    tabNav = null;
  }

  const handleDial = async (num: string) => {
    try {
      await Linking.openURL(`tel:${num}`);
    } catch {
      // On desktop web browsers without tel handler, copy number as fallback
      await handleCopy(num);
    }
  };

  const handleCopy = async (num: string) => {
    try {
      const nav =
        typeof navigator !== 'undefined'
          ? (navigator as unknown as { clipboard?: { writeText?: (text: string) => Promise<void> } })
          : undefined;
      if (Platform.OS === 'web' && nav?.clipboard?.writeText) {
        await nav.clipboard.writeText(num);
      }
      setCopiedNum(num);
      setTimeout(() => {
        setCopiedNum((prev) => (prev === num ? null : prev));
      }, 2500);
    } catch {
      setCopiedNum(num);
    }
  };

  const handleReportPothole = () => {
    if (onProceedToReportPothole) {
      onProceedToReportPothole();
      return;
    }
    tabNav?.navigate('IncidentTab', {
      initialCategory: 'ROAD_DAMAGE',
      fromEmergency: true,
    });
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingHorizontal: responsive.horizontalPadding },
      ]}
    >
      {/* Urgent Header */}
      <View style={styles.heroCard}>
        <View style={styles.badgeRow}>
          <ShieldAlert size={16} color="#991B1B" />
          <Text style={styles.badgeText}>CẦN TRỢ GIÚP KHẨN CẤP · GỌI TRỰC TIẾP</Text>
        </View>
        <Text style={[styles.heroTitle, typography.headingMd]}>
          Gọi ngay — không cần đăng nhập, chụp ảnh hay bật GPS
        </Text>
        <Text style={[styles.heroDesc, typography.captionSm]}>
          Công an và Cấp cứu là đầu mối liên hệ bên ngoài. Bấm gọi sẽ mở trực tiếp trình gọi điện và KHÔNG tự tạo phiếu trên SmartWard.
        </Text>
        <View style={styles.wardPill}>
          <MapPin size={14} color={COLORS.citizenCrimson} />
          <Text style={styles.wardPillText}>
            Địa phương đang chọn: {currentWard.name} (An Giang)
          </Text>
        </View>
      </View>

      {/* 3 Verified Emergency Numbers */}
      {VERIFIED_NUMBERS.map((item) => (
        <View
          key={item.id}
          style={[
            styles.callCard,
            { backgroundColor: item.bgColor, borderColor: item.borderColor },
          ]}
        >
          <View style={styles.callTop}>
            <View style={{ flex: 1 }}>
              <Text style={styles.callNumber}>{item.number}</Text>
              <Text style={[styles.callAgency, typography.bodyBold]}>{item.agency}</Text>
              <Text style={[styles.callScope, typography.captionSm]}>{item.scope}</Text>
            </View>
          </View>

          <View style={styles.callActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Gọi ngay ${item.number} - ${item.agency}`}
              onPress={() => {
                void handleDial(item.number);
              }}
              style={({ pressed }) => [
                styles.callBtn,
                { backgroundColor: item.accentColor },
                pressed && styles.pressed,
              ]}
            >
              <PhoneCall size={17} color="#FFFFFF" />
              <Text style={styles.callBtnText}>Gọi ngay {item.number}</Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Sao chép số ${item.number}`}
              onPress={() => {
                void handleCopy(item.number);
              }}
              style={({ pressed }) => [styles.copyBtn, pressed && styles.pressed]}
            >
              {copiedNum === item.number ? (
                <>
                  <Check size={15} color="#065F46" />
                  <Text style={[styles.copyBtnText, { color: '#065F46' }]}>Đã chép</Text>
                </>
              ) : (
                <>
                  <Copy size={15} color="#0F172A" />
                  <Text style={styles.copyBtnText}>Sao chép</Text>
                </>
              )}
            </Pressable>
          </View>
        </View>
      ))}

      {/* Separate Track: Report Pothole to UBND after safety */}
      <View style={styles.potholeCard}>
        <View style={styles.potholeHeader}>
          <Wrench size={18} color="#92400E" />
          <Text style={[styles.potholeTitle, typography.bodyBold]}>
            Tai nạn do ổ gà / hỏng đường? Báo UBND sau khi an toàn
          </Text>
        </View>
        <Text style={[styles.potholeDesc, typography.captionSm]}>
          Cuộc gọi 113/115 và phiếu báo sửa ổ gà cho UBND {currentWard.name} là hai việc có trạng thái riêng. Sau khi an toàn, bạn có thể gửi phiếu hiện trường để UBND tiếp nhận sửa đường.
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={handleReportPothole}
          style={({ pressed }) => [styles.potholeBtn, pressed && styles.pressed]}
        >
          <AlertTriangle size={16} color="#FDE047" />
          <Text style={styles.potholeBtnText}>
            Báo ổ gà cho UBND {currentWard.name}
          </Text>
        </Pressable>
      </View>

      <Text style={styles.sourceFootnote}>
        Nguồn số điện thoại: 113 · 114 · 115 xác minh theo quy chuẩn đầu số khẩn cấp quốc gia Việt Nam (30/11/2026). SmartWard chỉ vận hành 2 bàn TTPVHCC và UBND.
      </Text>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFFBFB' },
  content: { paddingVertical: SPACING.md, gap: SPACING.md, paddingBottom: 32 },
  heroCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.lg,
    borderWidth: 1.5,
    borderColor: '#FCA5A5',
    padding: SPACING.md,
    gap: 8,
  },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  badgeText: { fontSize: 11, fontWeight: '800', color: '#991B1B' },
  heroTitle: { color: '#991B1B', fontWeight: '800' },
  heroDesc: { color: '#334155', lineHeight: 19 },
  wardPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F8FAFC',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginTop: 4,
  },
  wardPillText: { fontSize: 12, fontWeight: '700', color: '#0F172A', flex: 1 },
  callCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1.5,
    padding: SPACING.md,
    gap: 10,
  },
  callTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  callNumber: { fontSize: 34, fontWeight: '900', color: '#0F172A', letterSpacing: 1 },
  callAgency: { color: '#0F172A', marginTop: 2 },
  callScope: { color: '#334155', marginTop: 2, lineHeight: 18 },
  callActions: { flexDirection: 'row', gap: 8 },
  callBtn: {
    flex: 2,
    minHeight: Math.max(MIN_TOUCH_TARGET, 48),
    borderRadius: RADIUS.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 14,
  },
  callBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  copyBtn: {
    flex: 1,
    minHeight: Math.max(MIN_TOUCH_TARGET, 48),
    borderRadius: RADIUS.md,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 10,
  },
  copyBtnText: { color: '#0F172A', fontWeight: '700', fontSize: 12 },
  potholeCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    padding: SPACING.md,
    gap: 10,
  },
  potholeHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  potholeTitle: { color: '#0F172A', flex: 1 },
  potholeDesc: { color: '#475569', lineHeight: 19 },
  potholeBtn: {
    minHeight: Math.max(MIN_TOUCH_TARGET, 48),
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.citizenCrimson,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 14,
  },
  potholeBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  sourceFootnote: {
    fontSize: 11,
    color: '#64748B',
    lineHeight: 16,
    textAlign: 'center',
    paddingHorizontal: 6,
  },
  pressed: { opacity: 0.85 },
});
