/**
 * SmartWard AI Mobile — Modal Camera Quét QR CCCD 60fps (MOB-3.2)
 * - Ưu tiên Camera quét mã gốc của hệ điều hành (CameraView.launchScanner):
 *   + iOS 16+: Apple VisionKit DataScannerViewController (tự động lấy nét cận cảnh / macro, pinch-to-zoom, highlight khung QR)
 *   + Android: Google ML Kit Code Scanner (tự động zoom vào mã QR nhỏ trên thẻ CCCD)
 * - Tự động fallback về CameraView tích hợp (Zoom 1x/1.5x/2x + Đèn Flash + khung ngắm laser) khi chạy Web / thiết bị cũ / người dùng chọn thủ công
 * - Nút "Dùng QR CCCD mẫu (Demo)" cho máy ảo / Expo Web không có thẻ vật lý
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  Platform,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Camera, Flashlight, QrCode, ScanLine, Sparkles, X, ZoomIn } from 'lucide-react-native';
import { parseCccdQrString, type DecodedCccdQr } from '../core/cccdQrParser';
import { COLORS, MIN_TOUCH_TARGET, RADIUS, SPACING } from '../theme/tokens';

export const DEMO_CCCD_QR_STRING =
  '089205023490|352123456|NGUYỄN MINH TUẤN KHANH|23062005|Nam|Số 18 Trần Hưng Đạo, Phường Long Xuyên, Tỉnh An Giang|15082022';

export interface CccdQrScannerModalProps {
  visible: boolean;
  onClose: () => void;
  onDecoded: (decoded: DecodedCccdQr) => void;
}

export const CccdQrScannerModal: React.FC<CccdQrScannerModalProps> = ({
  visible,
  onClose,
  onDecoded,
}) => {
  const [permission, requestPermission] = useCameraPermissions();
  const [scanError, setScanError] = useState<string | null>(null);
  const [torchEnabled, setTorchEnabled] = useState(false);
  const [zoomLevel, setZoomLevel] = useState<number>(0.12);
  const [useFallbackCamera, setUseFallbackCamera] = useState(false);
  const [isLaunchingNative, setIsLaunchingNative] = useState(false);
  const hasScannedRef = useRef(false);
  const nativeLaunchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const laserAnim = useRef(new Animated.Value(0)).current;

  const supportsModernScanner =
    Platform.OS !== 'web' &&
    Boolean(CameraView.isModernBarcodeScannerAvailable) &&
    typeof CameraView.launchScanner === 'function' &&
    typeof CameraView.onModernBarcodeScanned === 'function';

  const canLaunchNativeNow =
    supportsModernScanner &&
    !useFallbackCamera &&
    (Platform.OS === 'android' || Boolean(permission?.granted));

  const dismissNativeScannerSilently = useCallback(() => {
    if (Platform.OS !== 'web' && typeof CameraView.dismissScanner === 'function') {
      void CameraView.dismissScanner().catch(() => {});
    }
  }, []);

  const handleRawQr = useCallback(
    (rawData: string) => {
      if (hasScannedRef.current) return;
      const parsed = parseCccdQrString(rawData);
      if (!parsed.valid || !parsed.data) {
        setScanError(parsed.error || 'Mã QR không đúng chuẩn CCCD Bộ Công An.');
        return;
      }
      hasScannedRef.current = true;
      setScanError(null);
      dismissNativeScannerSilently();
      onDecoded(parsed.data);
      onClose();
    },
    [dismissNativeScannerSilently, onClose, onDecoded],
  );

  const launchNativeScanner = useCallback(async () => {
    if (!supportsModernScanner || isLaunchingNative) return;
    setScanError(null);
    setIsLaunchingNative(true);
    try {
      await CameraView.launchScanner({
        barcodeTypes: ['qr'],
        isHighlightingEnabled: true,
        isPinchToZoomEnabled: true,
        isGuidanceEnabled: true,
      });
    } catch {
      // Simulator / thiết bị không hỗ trợ VisionKit hoặc Google Code Scanner -> chuyển mượt sang CameraView thủ công
      setUseFallbackCamera(true);
    } finally {
      setIsLaunchingNative(false);
    }
  }, [isLaunchingNative, supportsModernScanner]);

  useEffect(() => {
    if (!visible) {
      hasScannedRef.current = false;
      setScanError(null);
      setTorchEnabled(false);
      setUseFallbackCamera(false);
      setIsLaunchingNative(false);
      if (nativeLaunchTimerRef.current) {
        clearTimeout(nativeLaunchTimerRef.current);
        nativeLaunchTimerRef.current = null;
      }
      dismissNativeScannerSilently();
      return;
    }

    if (Platform.OS !== 'web' && permission && !permission.granted && permission.canAskAgain) {
      void requestPermission();
    }

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(laserAnim, {
          toValue: 1,
          duration: 1400,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(laserAnim, {
          toValue: 0,
          duration: 1400,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [dismissNativeScannerSilently, laserAnim, permission, requestPermission, visible]);

  // Đăng ký listener + tự mở Native Auto-Zoom Scanner (VisionKit iOS / Google ML Kit Android)
  useEffect(() => {
    if (!visible || !canLaunchNativeNow) {
      return;
    }

    const subscription = CameraView.onModernBarcodeScanned((event) => {
      if (event?.data) {
        handleRawQr(event.data);
      }
    });

    // Chờ RN Modal hoàn tất animation trình chiếu trên iOS trước khi present DataScannerViewController
    const delayMs = Platform.OS === 'ios' ? 280 : 120;
    nativeLaunchTimerRef.current = setTimeout(() => {
      void launchNativeScanner();
    }, delayMs);

    return () => {
      if (nativeLaunchTimerRef.current) {
        clearTimeout(nativeLaunchTimerRef.current);
        nativeLaunchTimerRef.current = null;
      }
      subscription.remove();
      dismissNativeScannerSilently();
    };
  }, [canLaunchNativeNow, dismissNativeScannerSilently, handleRawQr, launchNativeScanner, visible]);

  const handleUseDemoQr = () => {
    hasScannedRef.current = false;
    handleRawQr(DEMO_CCCD_QR_STRING);
  };

  const laserTranslateY = laserAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [8, 196],
  });

  const insets = useSafeAreaInsets();
  const topInset = Math.max(
    insets.top,
    Platform.OS === 'ios' ? 54 : Platform.OS === 'android' ? StatusBar.currentHeight ?? 24 : 0,
  );
  const bottomInset = Math.max(
    insets.bottom,
    Platform.OS === 'ios' ? 24 : Platform.OS === 'android' ? 12 : 0,
  );
  const canUseLiveCamera = Platform.OS !== 'web' && permission?.granted && !canLaunchNativeNow;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={[styles.safeArea, { paddingTop: topInset, paddingBottom: bottomInset }]}>
        <StatusBar barStyle="light-content" />
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <QrCode size={18} color={COLORS.scannerLaser} />
            <Text style={styles.headerTitle}>Quét QR trên thẻ CCCD</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Đóng camera quét QR"
            onPress={onClose}
            style={styles.closeBtn}
          >
            <X size={20} color={COLORS.onPrimary} />
          </Pressable>
        </View>

        <View style={styles.viewportWrap}>
          {canLaunchNativeNow ? (
            <View style={styles.fallbackStage}>
              <View style={styles.nativeBadge}>
                <ScanLine size={28} color={COLORS.scannerLaser} />
              </View>
              <Text style={styles.nativeTitle}>
                Camera Tự động Zoom ({Platform.OS === 'ios' ? 'Apple VisionKit' : 'Google ML Kit'})
              </Text>
              <Text style={styles.fallbackText}>
                Hệ thống tự lấy nét cận cảnh và phóng to mã QR góc phải trên thẻ CCCD gắn chip. Nếu bạn vừa vuốt đóng khung quét, bấm nút bên dưới để mở lại.
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  void launchNativeScanner();
                }}
                style={({ pressed }) => [styles.permissionBtn, pressed && styles.pressed]}
              >
                <ScanLine size={16} color={COLORS.onPrimary} />
                <Text style={styles.permissionBtnText}>
                  {isLaunchingNative ? 'Đang mở Camera thông minh...' : 'Mở lại Camera Tự động Zoom'}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => setUseFallbackCamera(true)}
                style={({ pressed }) => [styles.secondaryModeBtn, pressed && styles.pressed]}
              >
                <Camera size={15} color="#CBD5E1" />
                <Text style={styles.secondaryModeBtnText}>Chuyển sang Camera thủ công (Flash & Zoom)</Text>
              </Pressable>
            </View>
          ) : canUseLiveCamera ? (
            <CameraView
              style={StyleSheet.absoluteFill}
              facing="back"
              autofocus="on"
              enableTorch={torchEnabled}
              zoom={zoomLevel}
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={({ data }) => {
                if (data) handleRawQr(data);
              }}
            />
          ) : (
            <View style={styles.fallbackStage}>
              <Text style={styles.fallbackText}>
                {Platform.OS === 'web'
                  ? 'Đang ở chế độ xem thử Web — bấm nút bên dưới để quét dữ liệu CCCD mẫu.'
                  : 'Cấp quyền Camera để quét trực tiếp mã QR góc trên bên phải thẻ CCCD gắn chip.'}
              </Text>
              {Platform.OS !== 'web' && !permission?.granted ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    void requestPermission();
                  }}
                  style={styles.permissionBtn}
                >
                  <Text style={styles.permissionBtnText}>Cho phép mở Camera</Text>
                </Pressable>
              ) : null}
            </View>
          )}

          {/* Viewfinder Frame with #2DD4BF Animated Laser (chỉ hiện ở chế độ CameraView thủ công) */}
          {!canLaunchNativeNow ? (
            <View pointerEvents="none" style={styles.frameOverlay}>
              <View style={styles.viewfinderBox}>
                <View style={[styles.corner, styles.cornerTL]} />
                <View style={[styles.corner, styles.cornerTR]} />
                <View style={[styles.corner, styles.cornerBL]} />
                <View style={[styles.corner, styles.cornerBR]} />
                <Animated.View
                  style={[
                    styles.laserLine,
                    { transform: [{ translateY: laserTranslateY }] },
                  ]}
                />
              </View>
              <Text style={styles.hintText}>
                Giữ thẻ cách camera 15–20cm, đưa mã QR góc phải vào khung ngắm
              </Text>
            </View>
          ) : null}
        </View>

        <View style={styles.footer}>
          {canUseLiveCamera ? (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable
                accessibilityRole="button"
                onPress={() => setTorchEnabled((v) => !v)}
                style={({ pressed }) => [
                  {
                    flex: 1,
                    minHeight: 40,
                    borderRadius: RADIUS.md,
                    borderWidth: 1,
                    borderColor: torchEnabled ? '#FDE047' : 'rgba(255,255,255,0.28)',
                    backgroundColor: torchEnabled ? 'rgba(253,224,71,0.18)' : 'rgba(255,255,255,0.08)',
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                  },
                  pressed && styles.pressed,
                ]}
              >
                <Flashlight size={15} color={torchEnabled ? '#FDE047' : COLORS.onPrimary} />
                <Text style={{ color: COLORS.onPrimary, fontSize: 12.5, fontWeight: '700' }}>
                  {torchEnabled ? 'Tắt đèn Flash' : 'Bật đèn Flash'}
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                onPress={() => setZoomLevel((z) => (z < 0.08 ? 0.12 : z < 0.2 ? 0.24 : 0))}
                style={({ pressed }) => [
                  {
                    flex: 1,
                    minHeight: 40,
                    borderRadius: RADIUS.md,
                    borderWidth: 1,
                    borderColor: 'rgba(255,255,255,0.28)',
                    backgroundColor: 'rgba(255,255,255,0.08)',
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                  },
                  pressed && styles.pressed,
                ]}
              >
                <ZoomIn size={15} color={COLORS.onPrimary} />
                <Text style={{ color: COLORS.onPrimary, fontSize: 12.5, fontWeight: '700' }}>
                  {zoomLevel < 0.08 ? 'Zoom 1x' : zoomLevel < 0.2 ? 'Zoom 1.5x' : 'Zoom 2x'}
                </Text>
              </Pressable>
            </View>
          ) : null}
          {canUseLiveCamera && supportsModernScanner ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setUseFallbackCamera(false)}
              style={({ pressed }) => [styles.secondaryModeBtn, pressed && styles.pressed]}
            >
              <ScanLine size={15} color={COLORS.scannerLaser} />
              <Text style={[styles.secondaryModeBtnText, { color: COLORS.scannerLaser }]}>
                Dùng lại Camera Tự động Zoom ({Platform.OS === 'ios' ? 'VisionKit' : 'ML Kit'})
              </Text>
            </Pressable>
          ) : null}
          {scanError ? <Text style={styles.errorText}>{scanError}</Text> : null}
          <Pressable
            accessibilityRole="button"
            onPress={handleUseDemoQr}
            style={({ pressed }) => [styles.demoBtn, pressed && styles.pressed]}
          >
            <Sparkles size={16} color={COLORS.onPrimary} />
            <Text style={styles.demoBtnText}>Dùng dữ liệu QR CCCD mẫu (Demo)</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.cameraOverlay,
  },
  header: {
    height: 54,
    paddingHorizontal: SPACING.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  headerTitle: {
    color: COLORS.onPrimary,
    fontSize: 15,
    fontWeight: '800',
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewportWrap: {
    flex: 1,
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  fallbackStage: {
    paddingHorizontal: SPACING.xl,
    alignItems: 'center',
    gap: SPACING.md,
  },
  fallbackText: {
    color: '#CBD5E1',
    fontSize: 13.5,
    textAlign: 'center',
    lineHeight: 20,
  },
  permissionBtn: {
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: SPACING.xl,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  permissionBtnText: {
    color: COLORS.onPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  nativeBadge: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(45, 212, 191, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(45, 212, 191, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nativeTitle: {
    color: COLORS.onPrimary,
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'center',
  },
  secondaryModeBtn: {
    minHeight: 40,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    backgroundColor: 'rgba(255,255,255,0.06)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  secondaryModeBtnText: {
    color: '#CBD5E1',
    fontSize: 12.5,
    fontWeight: '700',
  },
  frameOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.lg,
  },
  viewfinderBox: {
    width: 224,
    height: 214,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: 'rgba(45, 212, 191, 0.35)',
    backgroundColor: 'rgba(15, 23, 42, 0.2)',
    overflow: 'hidden',
  },
  corner: {
    position: 'absolute',
    width: 24,
    height: 24,
    borderColor: COLORS.scannerLaser,
    borderWidth: 3,
  },
  cornerTL: { top: 0, left: 0, borderRightWidth: 0, borderBottomWidth: 0, borderTopLeftRadius: 12 },
  cornerTR: { top: 0, right: 0, borderLeftWidth: 0, borderBottomWidth: 0, borderTopRightRadius: 12 },
  cornerBL: { bottom: 0, left: 0, borderRightWidth: 0, borderTopWidth: 0, borderBottomLeftRadius: 12 },
  cornerBR: { bottom: 0, right: 0, borderLeftWidth: 0, borderTopWidth: 0, borderBottomRightRadius: 12 },
  laserLine: {
    height: 2.5,
    marginHorizontal: 10,
    backgroundColor: COLORS.scannerLaser,
    borderRadius: 2,
  },
  hintText: {
    color: '#E2E8F0',
    fontSize: 12.5,
    fontWeight: '600',
    textAlign: 'center',
  },
  footer: {
    padding: SPACING.lg,
    gap: SPACING.sm,
    backgroundColor: '#020617',
  },
  errorText: {
    color: '#FCA5A5',
    fontSize: 12.5,
    textAlign: 'center',
  },
  demoBtn: {
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.md,
  },
  demoBtnText: {
    color: COLORS.onPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.84,
  },
});
