/**
 * SmartWard AI Mobile — Lối vào 3: Cần Trợ Giúp Khẩn Cấp theo GPS (TASK-061 + 102 Xã/Phường)
 * - Mở trực tiếp TRƯỚC KHI đăng nhập, KHÔNG bắt chụp ảnh hay bắt buộc bật GPS mới gọi được 112/113/114/115.
 * - Tự động lấy GPS (nếu đã cấp quyền) hoặc bấm 1 chạm "Định vị GPS gần nhất" để tìm
 *   Bệnh viện/TTYT, Trực ban Công an và PCCC & Cứu hộ gần vị trí nhất (tính khoảng cách km).
 * - Chỉ hiển thị các số có verificationStatus === 'VERIFIED'; bấm gọi KHÔNG tự tạo phiếu.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { loadWardContacts, type WardContactEntry } from '../api/wardContacts';
import {
  ActivityIndicator,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Location from 'expo-location';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import {
  AlertTriangle,
  Building2,
  Check,
  Copy,
  Flame,
  HeartPulse,
  MapPin,
  Navigation,
  PhoneCall,
  Shield,
  ShieldAlert,
  Wrench,
} from 'lucide-react-native';
import { useAccessibility } from '../context/AccessibilityContext';
import { useWard } from '../context/WardContext';
import {
  EMERGENCY_DIRECTORY_VERIFIED_DATE,
  NATIONAL_EMERGENCY_HOTLINES,
  resolveNearestEmergencyContacts,
} from '../core/emergencyDirectoryCatalog';
import type { RootTabParamList } from '../navigation/BottomTabNavigator';
import { useResponsivePhone } from '../theme/responsive';
import { COLORS, MIN_TOUCH_TARGET, RADIUS, SPACING } from '../theme/tokens';

const HOTLINE_COLORS: Record<string, { accent: string; bg: string; border: string }> = {
  POLICE: { accent: '#DC2626', bg: '#FEF2F2', border: '#FCA5A5' },
  MEDICAL: { accent: '#EA580C', bg: '#FFF7ED', border: '#FDBA74' },
  RESCUE: { accent: '#B45309', bg: '#FEFCE8', border: '#FDE047' },
};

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
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [locatingGps, setLocatingGps] = useState(false);
  const [gpsNotice, setGpsNotice] = useState<string | null>(null);

  let tabNav: BottomTabNavigationProp<RootTabParamList> | null = null;
  try {
    tabNav = useNavigation<BottomTabNavigationProp<RootTabParamList>>();
  } catch {
    tabNav = null;
  }

  let routeParams: RootTabParamList['EmergencyTab'] = undefined;
  try {
    const r = useRoute<RouteProp<RootTabParamList, 'EmergencyTab'>>();
    routeParams = r.params;
  } catch {
    routeParams = undefined;
  }

  useEffect(() => {
    if (
      routeParams &&
      typeof routeParams.initialLat === 'number' &&
      typeof routeParams.initialLon === 'number'
    ) {
      const coords = { lat: routeParams.initialLat, lon: routeParams.initialLon };
      setGpsCoords(coords);
      if (routeParams.fromTrafficReport) {
        const resolved = resolveNearestEmergencyContacts({
          gpsCoords: coords,
          wardCode: currentWard.code,
        });
        setGpsNotice(
          `Đã tự động lấy vị trí từ báo cáo tai nạn gần ${resolved.detectedWard.wardName} — hiển thị Cấp cứu & Công an gần nhất.`
        );
      }
    }
  }, [routeParams?.initialLat, routeParams?.initialLon, routeParams?.fromTrafficReport, currentWard.code]);

  // Passive non-blocking GPS lookup if permission was ALREADY granted (never prompts or blocks 113/115)
  useEffect(() => {
    let active = true;
    (async () => {
      if (Platform.OS === 'web') return;
      try {
        const perm = await Location.getForegroundPermissionsAsync();
        if (!active || perm.status !== 'granted') return;
        const last = await Location.getLastKnownPositionAsync();
        if (active && last?.coords) {
          setGpsCoords({ lat: last.coords.latitude, lon: last.coords.longitude });
          return;
        }
        const current = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        if (active && current?.coords) {
          setGpsCoords({ lat: current.coords.latitude, lon: current.coords.longitude });
        }
      } catch {
        // Silent fallback to selected ward
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const nearest = useMemo(
    () =>
      resolveNearestEmergencyContacts({
        gpsCoords,
        wardCode: currentWard.code,
      }),
    [gpsCoords, currentWard.code]
  );

  const activeWardName = nearest.detectedWard.wardName || currentWard.name;
  const contactWard = nearest.detectedWard.wardCode;
  const [wardContacts, setWardContacts] = useState<{ ward: string; entries: WardContactEntry[] } | null>(null);
  useEffect(() => {
    if (contactWard !== 'AG_P_RACHGIA') return;
    const request = new AbortController();
    loadWardContacts(contactWard, request.signal).then((entries) => {
      if (!request.signal.aborted) setWardContacts({ ward: contactWard, entries });
    }).catch(() => {
      if (!request.signal.aborted) setWardContacts(null);
    });
    return () => { request.abort(); setWardContacts(null); };
  }, [contactWard]);

  const handleRequestGpsNearest = async () => {
    setLocatingGps(true);
    setGpsNotice(null);
    try {
      if (Platform.OS === 'web') {
        const nav =
          typeof navigator !== 'undefined'
            ? (navigator as unknown as {
                geolocation?: {
                  getCurrentPosition: (
                    ok: (pos: { coords: { latitude: number; longitude: number } }) => void,
                    err: () => void,
                    opts?: { timeout?: number }
                  ) => void;
                };
              })
            : undefined;
        if (!nav?.geolocation) {
          setGpsNotice('Trình duyệt không hỗ trợ GPS — đang hiển thị cơ sở gần xã đã chọn.');
          setLocatingGps(false);
          return;
        }
        nav.geolocation.getCurrentPosition(
          (pos) => {
            setGpsCoords({ lat: pos.coords.latitude, lon: pos.coords.longitude });
            setGpsNotice('Đã cập nhật cơ sở Y tế, Công an, Cứu hộ gần vị trí GPS của bạn.');
            setLocatingGps(false);
          },
          () => {
            setGpsNotice('Chưa lấy được GPS — đang dùng vị trí xã đã chọn.');
            setLocatingGps(false);
          },
          { timeout: 5000 }
        );
        return;
      }

      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') {
        setGpsNotice('Chưa cấp quyền GPS — đang hiển thị cơ sở gần nhất theo xã bạn đã chọn.');
        setLocatingGps(false);
        return;
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      setGpsCoords({ lat: pos.coords.latitude, lon: pos.coords.longitude });
      setGpsNotice('Đã cập nhật cơ sở Y tế, Công an, Cứu hộ gần vị trí GPS hiện tại.');
    } catch {
      setGpsNotice('Không lấy được tín hiệu GPS — bạn vẫn có thể gọi 112/113/114/115 ngay.');
    } finally {
      if (Platform.OS !== 'web') {
        setLocatingGps(false);
      }
    }
  };

  const handleDial = async (num: string) => {
    try {
      await Linking.openURL(`tel:${num}`);
    } catch {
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
      initialLat: gpsCoords?.lat,
      initialLon: gpsCoords?.lon,
    });
  };

  const activePolicePhone = nearest.verifiedCommunePolice?.phone || nearest.nearestPoliceHub.phone;
  const activePoliceDisplay =
    nearest.verifiedCommunePolice?.displayPhone || nearest.nearestPoliceHub.displayPhone;

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingHorizontal: responsive.horizontalPadding },
      ]}
    >
      {/* Urgent Header + GPS Location Pill */}
      <View style={styles.heroCard}>
        <View style={styles.badgeRow}>
          <ShieldAlert size={16} color="#991B1B" />
          <Text style={styles.badgeText}>TRỢ GIÚP KHẨN CẤP THEO VỊ TRÍ GPS</Text>
        </View>
        <Text style={[styles.heroTitle, typography.headingMd]}>
          Gọi ngay — không cần đăng nhập hay chụp ảnh
        </Text>
        <Text style={[styles.heroDesc, typography.captionSm]}>
          Công an, Cấp cứu và PCCC là đầu mối bên ngoài. Bấm gọi mở thẳng điện thoại và KHÔNG tự tạo phiếu SmartWard.
        </Text>

        <View style={styles.wardPill}>
          <MapPin size={15} color={COLORS.citizenCrimson} />
          <View style={{ flex: 1 }}>
            <Text style={styles.wardPillText}>
              Khu vực: {activeWardName} (An Giang)
            </Text>
            <Text style={styles.wardSubText}>
              {nearest.locationSource === 'GPS'
                ? `GPS thực tế · cách tâm xã ~${nearest.detectedWardDistanceKm} km`
                : 'Theo xã đang chọn · bấm nút dưới để tìm theo GPS'}
            </Text>
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={() => {
            void handleRequestGpsNearest();
          }}
          disabled={locatingGps}
          style={({ pressed }) => [styles.gpsLocateBtn, pressed && styles.pressed]}
        >
          {locatingGps ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Navigation size={15} color="#FFFFFF" />
          )}
          <Text style={styles.gpsLocateBtnText}>
            {locatingGps ? 'Đang định vị GPS...' : 'Định vị GPS tìm cơ sở gần tôi nhất'}
          </Text>
        </Pressable>

        {gpsNotice ? <Text style={styles.gpsNoticeText}>{gpsNotice}</Text> : null}
      </View>

      {/* TIER 1: 3 National Verified Numbers (113 · 115 · 114) */}
      <View style={styles.quickStripRow}>
        {NATIONAL_EMERGENCY_HOTLINES.map((item) => {
          const c = HOTLINE_COLORS[item.category] || HOTLINE_COLORS.POLICE;
          return (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityLabel={`Gọi ngay ${item.displayNumber} - ${item.title}`}
              onPress={() => {
                void handleDial(item.number);
              }}
              style={({ pressed }) => [
                styles.quickTile,
                { backgroundColor: c.bg, borderColor: c.border },
                pressed && styles.pressed,
              ]}
            >
              <Text style={[styles.quickNumber, { color: c.accent }]}>{item.displayNumber}</Text>
              <Text style={styles.quickLabel} numberOfLines={2}>
                {item.number === '112' ? item.title : item.category === 'POLICE'
                  ? 'Công an'
                  : item.category === 'MEDICAL'
                  ? 'Cấp cứu'
                  : 'PCCC · Cứu hộ'}
              </Text>
              <View style={[styles.quickDialPill, { backgroundColor: c.accent }]}>
                <PhoneCall size={12} color="#FFFFFF" />
                <Text style={styles.quickDialText}>Gọi</Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      {contactWard === 'AG_P_RACHGIA' ? (
        <View style={styles.heroCard}>
          <Text style={styles.heroTitle}>Liên hệ tại {activeWardName}</Text>
          {wardContacts?.ward === contactWard && wardContacts.entries.length > 0
            ? wardContacts.entries.map(({ category, contact, updatedBy, updatedAt }) => (
              <View key={category} style={{ paddingVertical: 8 }}>
                <Text>{contact.unit}</Text>
                {contact.address ? <Text>{contact.address}</Text> : null}
                <Pressable accessibilityRole="button" onPress={() => void handleDial(contact.phone)}>
                  <Text style={{ color: COLORS.citizenCrimson, fontWeight: '700' }}>{contact.phone}</Text>
                </Pressable>
                <Text style={styles.cardSourceText} accessibilityRole="link"
                  onPress={() => { void Linking.openURL(contact.sourceUrl).catch(() => undefined); }}>
                  Nguồn {contact.source}
                </Text>
                <Text style={styles.cardSourceText}>Cập nhật bởi {updatedBy} · {new Date(updatedAt).toLocaleDateString('vi-VN')}</Text>
              </View>
            ))
            : <Text>Chưa có danh bạ địa phương khả dụng. Dùng đầu số toàn quốc ở trên khi cần.</Text>}
        </View>
      ) : (
      <>
      <View style={styles.sectionHeader}>
        <Building2 size={16} color={COLORS.citizenCrimson} />
        <Text style={[styles.sectionTitle, typography.bodyBold]}>
          Cơ quan gần {activeWardName} nhất (Đã xác minh)
        </Text>
      </View>

      {/* 1. Nearest Medical Facilities (Top 2 Hospitals / TTYT) */}
      {nearest.nearestMedical.map((med, idx) => (
        <View key={med.id} style={[styles.localCard, styles.medicalCard]}>
          <View style={styles.localTopRow}>
            <View style={styles.localTagRow}>
              <HeartPulse size={15} color="#C2410C" />
              <Text style={[styles.localTagText, { color: '#9A3412' }]}>
                {idx === 0 ? 'Y TẾ CẤP CỨU GẦN NHẤT' : 'Y TẾ DỰ PHÒNG GẦN NHẤT'}
              </Text>
            </View>
            <Text style={styles.distanceBadge}>~{med.distanceKm} km</Text>
          </View>

          <Text style={[styles.localUnitName, typography.bodyBold]}>{med.name}</Text>
          <Text style={[styles.localAddress, typography.captionSm]}>{med.address}</Text>
          <Text style={[styles.localPhoneNumber, { color: '#9A3412' }]}>
            {med.displayPhone}
            {med.secondaryDisplayPhone ? `  (Phụ: ${med.secondaryDisplayPhone})` : ''}
          </Text>

          <View style={styles.callActions}>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                void handleDial(med.phone);
              }}
              style={({ pressed }) => [
                styles.callBtn,
                { backgroundColor: '#EA580C' },
                pressed && styles.pressed,
              ]}
            >
              <PhoneCall size={16} color="#FFFFFF" />
              <Text style={styles.callBtnText}>Gọi {med.displayPhone}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                void handleCopy(med.phone);
              }}
              style={({ pressed }) => [styles.copyBtn, pressed && styles.pressed]}
            >
              {copiedNum === med.phone ? (
                <>
                  <Check size={14} color="#065F46" />
                  <Text style={[styles.copyBtnText, { color: '#065F46' }]}>Đã chép</Text>
                </>
              ) : (
                <>
                  <Copy size={14} color="#0F172A" />
                  <Text style={styles.copyBtnText}>Chép</Text>
                </>
              )}
            </Pressable>
          </View>
          <Text style={styles.cardSourceText}>Nguồn đối chiếu: {med.source}</Text>
        </View>
      ))}

      {/* 2. Nearest Police Card */}
      <View style={[styles.localCard, styles.policeCard]}>
        <View style={styles.localTopRow}>
          <View style={styles.localTagRow}>
            <Shield size={15} color="#991B1B" />
            <Text style={[styles.localTagText, { color: '#991B1B' }]}>CÔNG AN GẦN NHẤT</Text>
          </View>
          <Text style={styles.distanceBadge}>~{nearest.nearestPoliceHub.distanceKm} km</Text>
        </View>

        <Text style={[styles.localUnitName, typography.bodyBold]}>
          {nearest.verifiedCommunePolice
            ? nearest.verifiedCommunePolice.unitName
            : nearest.nearestPoliceHub.name}
        </Text>
        <Text style={[styles.localAddress, typography.captionSm]}>
          {nearest.nearestPoliceHub.address}
        </Text>
        <Text style={[styles.localPhoneNumber, { color: '#991B1B' }]}>
          {activePoliceDisplay}
          {!nearest.verifiedCommunePolice && nearest.nearestPoliceHub.secondaryDisplayPhone
            ? `  (Phụ: ${nearest.nearestPoliceHub.secondaryDisplayPhone})`
            : ''}
        </Text>
        {nearest.communePolicePendingNote ? (
          <Text style={styles.pendingNoteText}>{nearest.communePolicePendingNote}</Text>
        ) : null}

        <View style={styles.callActions}>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              void handleDial(activePolicePhone);
            }}
            style={({ pressed }) => [
              styles.callBtn,
              { backgroundColor: '#DC2626' },
              pressed && styles.pressed,
            ]}
          >
            <PhoneCall size={16} color="#FFFFFF" />
            <Text style={styles.callBtnText}>Gọi {activePoliceDisplay}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              void handleCopy(activePolicePhone);
            }}
            style={({ pressed }) => [styles.copyBtn, pressed && styles.pressed]}
          >
            {copiedNum === activePolicePhone ? (
              <>
                <Check size={14} color="#065F46" />
                <Text style={[styles.copyBtnText, { color: '#065F46' }]}>Đã chép</Text>
              </>
            ) : (
              <>
                <Copy size={14} color="#0F172A" />
                <Text style={styles.copyBtnText}>Chép</Text>
              </>
            )}
          </Pressable>
        </View>
        <Text style={styles.cardSourceText}>
          Nguồn đối chiếu: {nearest.verifiedCommunePolice?.source || nearest.nearestPoliceHub.source}
        </Text>
      </View>

      {/* 3. Nearest Rescue / PCCC Card */}
      <View style={[styles.localCard, styles.rescueCard]}>
        <View style={styles.localTopRow}>
          <View style={styles.localTagRow}>
            <Flame size={15} color="#92400E" />
            <Text style={[styles.localTagText, { color: '#92400E' }]}>PCCC &amp; CỨU HỘ GẦN NHẤT</Text>
          </View>
          <Text style={styles.distanceBadge}>~{nearest.nearestRescueHub.distanceKm} km</Text>
        </View>

        <Text style={[styles.localUnitName, typography.bodyBold]}>
          {nearest.nearestRescueHub.name}
        </Text>
        <Text style={[styles.localAddress, typography.captionSm]}>
          {nearest.nearestRescueHub.address}
        </Text>
        <Text style={[styles.localPhoneNumber, { color: '#92400E' }]}>
          114 · Trực ban: {nearest.nearestRescueHub.displayPhone}
        </Text>

        <View style={styles.callActions}>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              void handleDial(nearest.nearestRescueHub.phone);
            }}
            style={({ pressed }) => [
              styles.callBtn,
              { backgroundColor: '#B45309' },
              pressed && styles.pressed,
            ]}
          >
            <PhoneCall size={16} color="#FFFFFF" />
            <Text style={styles.callBtnText}>Gọi {nearest.nearestRescueHub.displayPhone}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              void handleCopy(nearest.nearestRescueHub.phone);
            }}
            style={({ pressed }) => [styles.copyBtn, pressed && styles.pressed]}
          >
            {copiedNum === nearest.nearestRescueHub.phone ? (
              <>
                <Check size={14} color="#065F46" />
                <Text style={[styles.copyBtnText, { color: '#065F46' }]}>Đã chép</Text>
              </>
            ) : (
              <>
                <Copy size={14} color="#0F172A" />
                <Text style={styles.copyBtnText}>Chép</Text>
              </>
            )}
          </Pressable>
        </View>
        <Text style={styles.cardSourceText}>
          Nguồn đối chiếu: {nearest.nearestRescueHub.source}
        </Text>
      </View>

      </>
      )}
      {/* Separate Track: Report Pothole to UBND after safety */}
      <View style={styles.potholeCard}>
        <View style={styles.potholeHeader}>
          <Wrench size={18} color="#92400E" />
          <Text style={[styles.potholeTitle, typography.bodyBold]}>
            Tai nạn do ổ gà / hỏng đường? Báo UBND sau khi an toàn
          </Text>
        </View>
        <Text style={[styles.potholeDesc, typography.captionSm]}>
          Cuộc gọi 113/115 và phiếu báo sửa ổ gà cho UBND {activeWardName} là hai việc có trạng thái riêng. Sau khi an toàn, bạn có thể gửi phiếu hiện trường để UBND tiếp nhận sửa đường.
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={handleReportPothole}
          style={({ pressed }) => [styles.potholeBtn, pressed && styles.pressed]}
        >
          <AlertTriangle size={16} color="#FDE047" />
          <Text style={styles.potholeBtnText}>
            Báo ổ gà cho UBND {activeWardName}
          </Text>
        </Pressable>
      </View>

      <Text style={styles.sourceFootnote}>
        Danh bạ 29 Bệnh viện/TTYT, trực ban Công an, PCCC &amp; đầu số 112 · 113 · 114 · 115 phủ GPS 102/102 xã, phường An Giang (đối chiếu {EMERGENCY_DIRECTORY_VERIFIED_DATE}). Không hiển thị số cấp xã chưa xác minh.
      </Text>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFFBFB' },
  content: { paddingVertical: SPACING.md, gap: SPACING.md, paddingBottom: 36 },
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
    gap: 8,
    backgroundColor: '#F8FAFC',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginTop: 2,
  },
  wardPillText: { fontSize: 12.5, fontWeight: '800', color: '#0F172A' },
  wardSubText: { fontSize: 11, color: '#475569', marginTop: 1 },
  gpsLocateBtn: {
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: RADIUS.md,
    backgroundColor: '#0F766E',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 12,
  },
  gpsLocateBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  gpsNoticeText: {
    fontSize: 11.5,
    color: '#0F766E',
    backgroundColor: '#F0FDFA',
    borderColor: '#99F6E4',
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontWeight: '600',
  },
  quickStripRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  quickTile: {
    flexGrow: 1,
    flexBasis: '45%',
    borderRadius: RADIUS.lg,
    borderWidth: 1.5,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  quickNumber: { fontSize: 28, fontWeight: '900', letterSpacing: 0.5 },
  quickLabel: { fontSize: 11.5, fontWeight: '800', color: '#0F172A', textAlign: 'center' },
  quickDialPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  quickDialText: { color: '#FFFFFF', fontWeight: '800', fontSize: 12 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  sectionTitle: { color: '#0F172A', flex: 1 },
  localCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1.5,
    padding: SPACING.md,
    gap: 6,
  },
  medicalCard: { backgroundColor: '#FFF7ED', borderColor: '#FDBA74' },
  policeCard: { backgroundColor: '#FEF2F2', borderColor: '#FCA5A5' },
  rescueCard: { backgroundColor: '#FEFCE8', borderColor: '#FDE047' },
  localTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  localTagRow: { flexDirection: 'row', alignItems: 'center', gap: 5, flex: 1 },
  localTagText: { fontSize: 10.5, fontWeight: '800' },
  distanceBadge: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0F172A',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: RADIUS.sm,
    paddingHorizontal: 7,
    paddingVertical: 2,
    overflow: 'hidden',
  },
  localUnitName: { color: '#0F172A', marginTop: 2 },
  localAddress: { color: '#475569', lineHeight: 17 },
  localPhoneNumber: { fontSize: 17, fontWeight: '900', marginTop: 2 },
  pendingNoteText: {
    fontSize: 11,
    color: '#7F1D1D',
    backgroundColor: '#FFFFFF',
    borderColor: '#FECACA',
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 8,
    paddingVertical: 6,
    lineHeight: 16,
  },
  cardSourceText: { fontSize: 10.5, color: '#64748B', marginTop: 2 },
  callActions: { flexDirection: 'row', gap: 8, marginTop: 4 },
  callBtn: {
    flex: 2,
    minHeight: Math.max(MIN_TOUCH_TARGET, 46),
    borderRadius: RADIUS.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 12,
  },
  callBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13.5 },
  copyBtn: {
    flex: 1,
    minHeight: Math.max(MIN_TOUCH_TARGET, 46),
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
