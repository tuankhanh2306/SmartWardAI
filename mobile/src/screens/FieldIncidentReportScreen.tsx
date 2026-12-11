/**
 * SmartWard AI Mobile — Tab 2: Báo Cáo Sự Cố Hiện Trường GPS 25m (Chặng M4: MOB-4.6 -> MOB-4.10)
 * - Định vị GPS chính xác cao (Location.Accuracy.BestForNavigation) + reverseGeocodeAsync
 * - Khung bản đồ hiện trường SVG với tâm sự cố và vòng tròn bán kính gom cụm R = 25m (#00796B)
 * - Tự động định tuyến liên xã/phường (Cross-Ward Jurisdiction Routing) ưu tiên Ô địa chỉ -> GPS
 * - 5 danh mục chuẩn Backend + bắt buộc SĐT khẩn cấp (10 số) + mô tả >= 10 ký tự
 * - Hàng đợi Offline (offline_incident_queue trên expo-sqlite) + Đồng bộ 1 chạm khi có sóng 4G
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { RootTabParamList } from '../navigation/BottomTabNavigator';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import {
  AlertTriangle,
  Building2,
  Camera,
  CheckCircle2,
  CloudUpload,
  ExternalLink,
  Image as ImageIcon,
  MapPin,
  Navigation,
  Phone,
  PhoneCall,
  RotateCcw,
  Send,
  Settings,
  Shield,
  Trash2,
  WifiOff,
} from 'lucide-react-native';
import { MobileIncidentMap } from '../components/MobileIncidentMap';
import { IncidentLookupCard } from '../components/IncidentLookupCard';
import { IncidentSyncHistoryList } from '../components/IncidentSyncHistoryList';
import { trackCitizenIncident } from '../api/client';
import { flushOfflineIncidentQueue } from '../api/offlineSyncManager';
import { useAccessibility } from '../context/AccessibilityContext';
import { useWard } from '../context/WardContext';
import { findNearestWardByGps, resolveWardFromLocationBox } from '../core/angiangWards';
import {
  fetchLiveCitizenIncidentStatuses,
  type LiveIncidentTrackingInfo,
} from '../core/incidentSyncHistory';
import {
  executeIncidentSubmission,
  INCIDENT_CATEGORY_OPTIONS,
  type IncidentSubmissionOutcome,
} from '../core/incidentSubmitter';
import { resizeImageForUpload } from '../core/visionQualityGate';
import {
  deleteIncidentSyncHistory,
  getIncidentSyncHistory,
  getOfflineIncidentQueue,
  removeOfflineIncident,
  type IncidentSyncHistoryRow,
  type OfflineIncidentQueueRow,
} from '../storage/sqliteDb';
import { useResponsivePhone } from '../theme/responsive';
import {
  COLORS,
  DOMAIN_THRESHOLDS,
  MIN_TOUCH_TARGET,
  RADIUS,
  SPACING,
} from '../theme/tokens';
import type { IncidentCategory } from '../types/api.types';

const mobileGeocodeCache = new Map<string, string>();

function getMobileGeocodeCacheKey(lat: number, lon: number): string {
  return `${lat.toFixed(4)},${lon.toFixed(4)}`;
}

export const FieldIncidentReportScreen: React.FC = () => {
  const navigation = useNavigation<BottomTabNavigationProp<RootTabParamList>>();
  const route = useRoute<RouteProp<RootTabParamList, 'IncidentTab'>>();
  const { currentWard } = useWard();
  const { typography, fontScaleMode } = useAccessibility();
  const responsive = useResponsivePhone(fontScaleMode);
  const insets = useSafeAreaInsets();
  const keyboardVerticalOffset = Platform.OS === 'ios' ? insets.top + 52 : 0;
  const [fromEmergencyNotice, setFromEmergencyNotice] = useState<boolean>(false);

  // GPS Coordinates & accuracy (MOB-4.6)
  const [latitude, setLatitude] = useState<number>(currentWard.lat);
  const [longitude, setLongitude] = useState<number>(currentWard.lon);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [userGpsLocation, setUserGpsLocation] = useState<{ lat: number; lon: number; accuracy: number } | null>(null);
  const [locating, setLocating] = useState<boolean>(false);
  const [isGeocoding, setIsGeocoding] = useState<boolean>(false);
  const [permissionDenied, setPermissionDenied] = useState<boolean>(false);
  const [gpsBanner, setGpsBanner] = useState<string | null>(null);
  const [locationSource, setLocationSource] = useState<'GPS' | 'PIN_DRAGGED' | 'WARD_DEFAULT'>('WARD_DEFAULT');
  const [isAddressManuallyEdited, setIsAddressManuallyEdited] = useState<boolean>(false);

  // Watch subscription & timer refs for clean termination without race conditions
  const watchSubRef = useRef<Location.LocationSubscription | null>(null);
  const webWatchIdRef = useRef<number | null>(null);
  const watchTimeoutRef = useRef<any>(null);
  const pinDebounceRef = useRef<any>(null);
  const locationSourceRef = useRef<'GPS' | 'PIN_DRAGGED' | 'WARD_DEFAULT'>(locationSource);
  useEffect(() => {
    locationSourceRef.current = locationSource;
  }, [locationSource]);

  // Form fields (MOB-4.8 & MOB-4.9)
  const [category, setCategory] = useState<IncidentCategory | null>(null);
  const [addressText, setAddressText] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [reporterPhone, setReporterPhone] = useState<string>('');

  // TASK-061: Apply handover params from EmergencyHelpScreen (e.g., "Báo ổ gà cho UBND")
  useEffect(() => {
    const params = route.params;
    if (!params) return;
    if (params.initialCategory) {
      setCategory(params.initialCategory);
    }
    if (params.fromEmergency) {
      setFromEmergencyNotice(true);
    }
    if (typeof params.initialLat === 'number' && typeof params.initialLon === 'number') {
      setLatitude(params.initialLat);
      setLongitude(params.initialLon);
      setLocationSource('GPS');
    }
  }, [route.params]);

  const routedTargetWard = useMemo(
    () => resolveWardFromLocationBox(addressText, latitude, longitude, currentWard.code).ward,
    [addressText, latitude, longitude, currentWard.code]
  );

  // Field Photos (TASK-029: up to 3 compressed photos <= 1920px)
  const [photos, setPhotos] = useState<Array<{ uri: string; warning?: string }>>([]);
  const [cameraPermissionDenied, setCameraPermissionDenied] = useState<boolean>(false);
  const [photoBusy, setPhotoBusy] = useState<boolean>(false);

  // Submission & Offline Queue state (MOB-4.10 & TASK-055)
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [flushing, setFlushing] = useState<boolean>(false);
  const [busyHistoryLocalId, setBusyHistoryLocalId] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<IncidentSubmissionOutcome | null>(null);
  const [offlineQueue, setOfflineQueue] = useState<OfflineIncidentQueueRow[]>([]);
  const [syncHistory, setSyncHistory] = useState<IncidentSyncHistoryRow[]>([]);
  const [liveStatusByLocalId, setLiveStatusByLocalId] = useState<Record<string, LiveIncidentTrackingInfo>>({});
  const [refreshingLiveStatuses, setRefreshingLiveStatuses] = useState<boolean>(false);
  const [flushNotice, setFlushNotice] = useState<string | null>(null);

  const stopAllGpsWatchers = useCallback(() => {
    if (watchSubRef.current) {
      try {
        watchSubRef.current.remove();
      } catch {}
      watchSubRef.current = null;
    }
    if (webWatchIdRef.current !== null && typeof navigator !== 'undefined' && (navigator as any).geolocation) {
      try {
        (navigator as any).geolocation.clearWatch(webWatchIdRef.current);
      } catch {}
      webWatchIdRef.current = null;
    }
    if (watchTimeoutRef.current) {
      clearTimeout(watchTimeoutRef.current);
      watchTimeoutRef.current = null;
    }
  }, []);

  const refreshLiveStatuses = useCallback(async (historyRows: IncidentSyncHistoryRow[]) => {
    const hasAccepted = historyRows.some((r) => r.sync_status === 'ACCEPTED');
    if (!hasAccepted) return;
    setRefreshingLiveStatuses(true);
    try {
      const updates = await fetchLiveCitizenIncidentStatuses(historyRows, trackCitizenIncident, 10);
      if (Object.keys(updates).length > 0) {
        setLiveStatusByLocalId((prev) => ({ ...prev, ...updates }));
      }
    } finally {
      setRefreshingLiveStatuses(false);
    }
  }, []);

  const loadOfflineQueue = useCallback(async () => {
    const [rows, historyRows] = await Promise.all([
      getOfflineIncidentQueue(),
      getIncidentSyncHistory(),
    ]);
    setOfflineQueue(rows);
    setSyncHistory(historyRows);
    void refreshLiveStatuses(historyRows);
  }, [refreshLiveStatuses]);

  useEffect(() => {
    void loadOfflineQueue();
  }, [loadOfflineQueue]);

  // Reset default unconfirmed coordinates when user switches ward in Header
  const prevWardCodeRef = useRef<string>(currentWard.code);
  useEffect(() => {
    if (prevWardCodeRef.current !== currentWard.code) {
      prevWardCodeRef.current = currentWard.code;
      stopAllGpsWatchers();
      setLocating(false);
      setLatitude(currentWard.lat);
      setLongitude(currentWard.lon);
      setGpsAccuracy(null);
      setLocationSource('WARD_DEFAULT');
      setIsAddressManuallyEdited(false);
      setAddressText('');
    }
  }, [currentWard.code, currentWard.lat, currentWard.lon, stopAllGpsWatchers]);

  // MOB-4.8: Live Cross-Ward Jurisdiction Routing
  const routedJurisdiction = useMemo(
    () =>
      resolveWardFromLocationBox(
        addressText,
        latitude,
        longitude,
        currentWard.code
      ),
    [addressText, latitude, longitude, currentWard.code]
  );

  // Cleanup watch subscription and debounce timers on unmount
  useEffect(() => {
    return () => {
      stopAllGpsWatchers();
      if (pinDebounceRef.current) {
        clearTimeout(pinDebounceRef.current);
        pinDebounceRef.current = null;
      }
    };
  }, [stopAllGpsWatchers]);

  const resolveAddressFromCoords = useCallback(
    async (lat: number, lon: number): Promise<string> => {
      const cacheKey = getMobileGeocodeCacheKey(lat, lon);
      if (mobileGeocodeCache.has(cacheKey)) {
        return mobileGeocodeCache.get(cacheKey)!;
      }
      const nearest = findNearestWardByGps(lat, lon);
      try {
        const geos = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lon });
        if (geos && geos[0]) {
          const g = geos[0];
          const raw = [g.streetNumber, g.street, g.district || g.subregion, g.city || g.region]
            .filter(Boolean)
            .join(', ');
          if (raw) {
            const withWard =
              nearest.ward.name && !raw.toLowerCase().includes(nearest.ward.name.toLowerCase())
                ? `${raw} (${nearest.ward.name})`
                : raw;
            mobileGeocodeCache.set(cacheKey, withWard);
            return withWard;
          }
        }
      } catch {
        // Reverse geocoding unavailable or quota reached
      }
      return '';
    },
    []
  );

  const handleLocationChange = (lat: number, lon: number, source: 'PIN_DRAGGED') => {
    // Cancel any ongoing background GPS watcher so it never overwrites the user's dragged pin
    stopAllGpsWatchers();
    setLocating(false);

    setLatitude(lat);
    setLongitude(lon);
    setLocationSource(source);
    setGpsAccuracy(5);
    setGpsBanner('Đang tìm địa chỉ...');

    if (!isAddressManuallyEdited) {
      setIsGeocoding(true);
      if (pinDebounceRef.current) {
        clearTimeout(pinDebounceRef.current);
      }
      pinDebounceRef.current = setTimeout(async () => {
        try {
          const formatted = await resolveAddressFromCoords(lat, lon);
          setAddressText(formatted);
          if (formatted) {
            setGpsBanner(`Đã cập nhật vị trí từ ghim bản đồ: "${formatted}"`);
          } else {
            setGpsBanner('Đã cập nhật tọa độ từ ghim. Không lấy được địa chỉ tự động, bạn vẫn có thể gửi bằng tọa độ.');
          }
        } catch {
          setAddressText('');
          setGpsBanner('Đã cập nhật tọa độ từ ghim bản đồ.');
        } finally {
          setIsGeocoding(false);
        }
      }, 500);
    } else {
      setGpsBanner('Đã cập nhật tọa độ từ ghim bản đồ (giữ nguyên địa chỉ bạn đã nhập tay).');
    }
  };

  // High-accuracy GPS + Reverse Geocode (Location.Accuracy.High, watchPosition up to 15s or <= 30m)
  const handleLocateGps = async () => {
    if (locating) return;
    stopAllGpsWatchers();
    setLocating(true);
    setPermissionDenied(false);
    setGpsBanner('Đang xác định vị trí...');

    // Web Fallback ONLY when running on Web platform (e.g. Safari on iOS / Chrome on Android)
    const nav =
      Platform.OS === 'web' && typeof navigator !== 'undefined'
        ? (navigator as unknown as {
            geolocation?: {
              watchPosition: (
                success: (pos: { coords: { latitude: number; longitude: number; accuracy?: number } }) => void,
                error: (err: any) => void,
                options?: { enableHighAccuracy?: boolean; timeout?: number; maximumAge?: number }
              ) => number;
              clearWatch: (id: number) => void;
            };
          })
        : undefined;

    if (Platform.OS === 'web' && nav?.geolocation) {
      let bestPos: { coords: { latitude: number; longitude: number; accuracy?: number } } | null = null;

      const finishWeb = async (pos: { coords: { latitude: number; longitude: number; accuracy?: number } }) => {
        stopAllGpsWatchers();
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lon = Number(pos.coords.longitude.toFixed(6));
        const acc = Math.max(3, Math.round(pos.coords.accuracy ?? 10));
        setLatitude(lat);
        setLongitude(lon);
        setGpsAccuracy(acc);
        setUserGpsLocation({ lat, lon, accuracy: acc });
        setLocationSource('GPS');
        setGpsBanner(
          acc <= 30
            ? `Độ chính xác ~${acc} m.`
            : `GPS yếu (Độ chính xác ~${acc} m). Bạn có thể kéo ghim để chỉnh lại.`
        );
        setLocating(false);

        if (!isAddressManuallyEdited) {
          setIsGeocoding(true);
          const formatted = await resolveAddressFromCoords(lat, lon);
          setAddressText(formatted);
          setIsGeocoding(false);
        }
      };

      webWatchIdRef.current = nav.geolocation.watchPosition(
        (pos) => {
          if (!bestPos || (pos.coords.accuracy ?? 999) < (bestPos.coords.accuracy ?? 999)) {
            bestPos = pos;
          }
          if (pos.coords.accuracy && pos.coords.accuracy <= 30) {
            void finishWeb(pos);
          }
        },
        (err) => {
          console.warn('Web geolocation error:', err);
          stopAllGpsWatchers();
          if (locationSourceRef.current !== 'PIN_DRAGGED') {
            setLocationSource('WARD_DEFAULT');
          }
          if (err?.code === 1) {
            setPermissionDenied(true);
            setGpsBanner('Chưa cấp quyền vị trí. Vui lòng bật quyền vị trí hoặc chạm/kéo ghim đỏ trên bản đồ để chọn vị trí sự cố.');
          } else {
            setGpsBanner('GPS yếu. Vui lòng bấm vào bản đồ hoặc kéo ghim để chọn vị trí sự cố.');
          }
          setLocating(false);
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
      );

      watchTimeoutRef.current = setTimeout(() => {
        if (bestPos) {
          void finishWeb(bestPos);
        } else {
          stopAllGpsWatchers();
          if (locationSourceRef.current !== 'PIN_DRAGGED') {
            setLocationSource('WARD_DEFAULT');
          }
          setGpsBanner('GPS yếu (hết 15s chờ). Vui lòng chạm bản đồ hoặc kéo ghim để chọn vị trí.');
          setLocating(false);
        }
      }, 15000);
      return;
    }

    // Native App (Expo Location API — iOS & Android)
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') {
        if (locationSourceRef.current !== 'PIN_DRAGGED') {
          setLocationSource('WARD_DEFAULT');
        }
        setPermissionDenied(true);
        setGpsBanner('Chưa cấp quyền vị trí. Vui lòng mở Cài đặt để cấp quyền hoặc chạm/kéo ghim đỏ trên bản đồ.');
        setLocating(false);
        return;
      }

      let bestPos: Location.LocationObject | null = null;

      const finishNative = async (pos: Location.LocationObject) => {
        stopAllGpsWatchers();

        const lat = Number(pos.coords.latitude.toFixed(6));
        const lon = Number(pos.coords.longitude.toFixed(6));
        const acc = Math.max(3, Math.round(pos.coords.accuracy ?? 10));
        setLatitude(lat);
        setLongitude(lon);
        setGpsAccuracy(acc);
        setUserGpsLocation({ lat, lon, accuracy: acc });
        setLocationSource('GPS');
        setGpsBanner(
          acc <= 30
            ? `Độ chính xác ~${acc} m.`
            : `GPS yếu (Độ chính xác ~${acc} m). Bạn có thể kéo ghim đỏ để chỉnh lại.`
        );
        setLocating(false);

        if (!isAddressManuallyEdited) {
          setIsGeocoding(true);
          const formatted = await resolveAddressFromCoords(lat, lon);
          setAddressText(formatted);
          setIsGeocoding(false);
        }
      };

      watchSubRef.current = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.High,
          timeInterval: 1000,
          distanceInterval: 1,
        },
        (pos) => {
          if (!bestPos || (pos.coords.accuracy ?? 999) < (bestPos.coords.accuracy ?? 999)) {
            bestPos = pos;
          }
          if (pos.coords.accuracy !== null && pos.coords.accuracy <= 30) {
            void finishNative(pos);
          }
        }
      );

      watchTimeoutRef.current = setTimeout(() => {
        if (bestPos) {
          void finishNative(bestPos);
        } else {
          stopAllGpsWatchers();
          if (locationSourceRef.current !== 'PIN_DRAGGED') {
            setLocationSource('WARD_DEFAULT');
          }
          setGpsBanner('GPS yếu (không nhận được tín hiệu trong 15s). Vui lòng bấm vào bản đồ hoặc kéo ghim để chọn vị trí sự cố.');
          setLocating(false);
        }
      }, 15000);
    } catch (err) {
      console.warn('Native location watch error:', err);
      stopAllGpsWatchers();
      if (locationSourceRef.current !== 'PIN_DRAGGED') {
        setLocationSource('WARD_DEFAULT');
      }
      setGpsBanner('GPS yếu hoặc không thể kết nối vệ tinh. Vui lòng chạm vào bản đồ để chọn vị trí sự cố.');
      setLocating(false);
    }
  };

  const addCompressedPhotoAsset = async (
    asset: { uri: string; width?: number; height?: number; fileSize?: number },
    replaceIndex?: number
  ) => {
    const resized = await resizeImageForUpload(asset.uri, asset.width, asset.height);
    const minEdge = Math.min(resized.width ?? asset.width ?? 1000, resized.height ?? asset.height ?? 1000);
    const lowDetail = minEdge < 320 || (asset.fileSize !== undefined && asset.fileSize < 15 * 1024);
    const entry = {
      uri: resized.uri,
      warning: lowDetail ? 'Ảnh có độ phân giải thấp hoặc hơi mờ/tối, nên chụp lại rõ nét hơn.' : undefined,
    };
    setPhotos((prev) => {
      if (typeof replaceIndex === 'number' && replaceIndex >= 0 && replaceIndex < prev.length) {
        const copy = [...prev];
        copy[replaceIndex] = entry;
        return copy;
      }
      return [...prev, entry].slice(0, 3);
    });
  };

  const handleCapturePhoto = async (replaceIndex?: number) => {
    if (photoBusy || (replaceIndex === undefined && photos.length >= 3)) return;
    setPhotoBusy(true);
    setCameraPermissionDenied(false);
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (perm.status !== 'granted') {
        setCameraPermissionDenied(true);
        return;
      }
      const res = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 0.85,
        exif: false,
      });
      if (!res.canceled && res.assets?.[0]) {
        await addCompressedPhotoAsset(res.assets[0], replaceIndex);
      }
    } finally {
      setPhotoBusy(false);
    }
  };

  const handlePickPhotoFromLibrary = async () => {
    if (photoBusy || photos.length >= 3) return;
    setPhotoBusy(true);
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (perm.status !== 'granted') return;
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        selectionLimit: Math.max(1, 3 - photos.length),
        quality: 0.85,
      });
      if (!res.canceled && res.assets?.length) {
        for (const asset of res.assets.slice(0, 3 - photos.length)) {
          await addCompressedPhotoAsset(asset);
        }
      }
    } finally {
      setPhotoBusy(false);
    }
  };

  // MOB-4.10: Submit 2-Phase Triage Report or Queue Offline
  const handleSubmitIncident = async () => {
    if (submitting) return;
    if (!category) {
      const message = 'Vui lòng chọn danh mục sự cố.';
      setOutcome({ success: false, mode: 'VALIDATION_FAILED', errors: [message], message });
      return;
    }

    if (locationSource === 'WARD_DEFAULT') {
      setOutcome({
        success: false,
        mode: 'VALIDATION_FAILED',
        errors: ['Vui lòng bấm vào bản đồ hoặc kéo ghim đỏ để xác nhận vị trí sự cố trước khi gửi.'],
        message: 'Vui lòng xác nhận vị trí sự cố bằng cách chạm bản đồ hoặc kéo ghim đỏ trước khi gửi.',
      });
      return;
    }

    setSubmitting(true);
    setOutcome(null);
    setFlushNotice(null);

    try {
      const res = await executeIncidentSubmission({
        category,
        description,
        addressText,
        reporterPhone,
        latitude,
        longitude,
        fallbackWardCode: currentWard.code,
        locationSource,
        locationAccuracyM: gpsAccuracy ?? undefined,
        localPhotoUris: photos.map((p) => p.uri),
      });

      setOutcome(res);
      await loadOfflineQueue();
      if (res.success) {
        setCategory(null);
        setDescription('');
        setPhotos([]);
      }
    } catch (err) {
      setOutcome({
        success: false,
        mode: 'VALIDATION_FAILED',
        errors: ['Không thể gửi phản ánh lúc này. Vui lòng thử lại.'],
        message:
          err instanceof Error && err.message
            ? err.message
            : 'Không thể gửi phản ánh lúc này. Vui lòng thử lại.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleFlushQueue = async (targetLocalId?: string) => {
    if (flushing) return;
    setFlushing(true);
    setBusyHistoryLocalId(targetLocalId ?? null);
    setFlushNotice(null);
    try {
      const res = await flushOfflineIncidentQueue(targetLocalId ? { localId: targetLocalId } : {});
      await loadOfflineQueue();
      setFlushNotice(
        res.syncedCount > 0
          ? `Đã đồng bộ thành công ${res.syncedCount}/${res.totalQueued} báo cáo lên máy chủ.`
          : res.editRequiredCount > 0
          ? 'Có phản ánh cần chỉnh sửa lại vị trí hoặc thông tin trước khi gửi lại.'
          : 'Chưa kết nối được máy chủ. Các báo cáo vẫn được giữ an toàn trong hàng đợi.'
      );
    } catch {
      setFlushNotice('Có lỗi khi đồng bộ hàng đợi phản ánh. Vui lòng thử lại.');
    } finally {
      setBusyHistoryLocalId(null);
      setFlushing(false);
    }
  };

  const handleEditSyncHistoryItem = async (item: IncidentSyncHistoryRow) => {
    setCategory(item.category);
    setDescription(item.description);
    setAddressText(item.address_text);
    setReporterPhone(item.reporter_phone);
    setLatitude(item.latitude);
    setLongitude(item.longitude);
    setLocationSource(item.location_source === 'PIN_DRAGGED' ? 'PIN_DRAGGED' : 'GPS');
    setGpsBanner('Đã nạp lại thông tin phản ánh cần chỉnh sửa. Vui lòng kiểm tra lại vị trí/nội dung rồi bấm gửi.');
    await removeOfflineIncident(item.local_id);
    await deleteIncidentSyncHistory(item.local_id);
    await loadOfflineQueue();
  };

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
    >
      {/* Interactive Google Map with R = 25m Cluster Circle & Draggable Marker */}
      <IncidentLookupCard />

      <MobileIncidentMap
        latitude={latitude}
        longitude={longitude}
        locationSource={locationSource}
        userGpsLocation={userGpsLocation}
        gpsAccuracy={gpsAccuracy}
        locating={locating}
        onLocateGps={() => {
          void handleLocateGps();
        }}
        onLocationChange={(lat, lon, src) => {
          handleLocationChange(lat, lon, src);
        }}
      />

      {/* GPS Banner thông báo trạng thái + Nút mở cài đặt khi bị từ chối quyền */}
      {gpsBanner && (
        <View style={styles.gpsBannerWrap}>
          <Text style={styles.gpsBannerText}>{gpsBanner}</Text>
          {permissionDenied && (
            <Pressable
              onPress={() => {
                void Linking.openSettings();
              }}
              style={{
                marginTop: 4,
                alignSelf: 'flex-start',
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                backgroundColor: '#92400E',
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: 6,
              }}
            >
              <Settings size={12} color="#FFFFFF" />
              <Text style={{ fontSize: 11, fontWeight: '700', color: '#FFFFFF' }}>
                Mở Cài đặt vị trí
              </Text>
            </Pressable>
          )}
        </View>
      )}

      {/* MOB-4.8: Live Cross-Ward Routing Card */}
      <View style={styles.routingCard}>
        <Building2 size={16} color={COLORS.primary} />
        <Text style={styles.routingText} numberOfLines={2}>
          Chuyển về: <Text style={styles.routingBold}>UBND {routedJurisdiction.ward.name}</Text>
          {routedJurisdiction.matchedBy === 'TEXT_BOX' ? ' (theo địa chỉ)' : ' (theo GPS)'}
        </Text>
      </View>

      {/* MOB-4.9: Incident Form Card */}
      <View style={[styles.formCard, { padding: responsive.cardPadding }]}>
        <Text style={[styles.label, typography.bodyBold]}>Chọn danh mục sự cố *</Text>
        <View style={styles.categoryWrap}>
          {INCIDENT_CATEGORY_OPTIONS.map((opt) => {
            const active = category === opt.key;
            return (
              <Pressable
                key={opt.key}
                accessibilityRole="button"
                onPress={() => setCategory(opt.key)}
                style={[styles.catChip, active && styles.catChipActive]}
              >
                <Text style={[styles.catChipText, active && styles.catChipTextActive]}>
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.field}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
            <Text style={[styles.label, typography.captionSm]}>
              {isGeocoding ? 'Địa chỉ hiện trường (Đang tìm địa chỉ...)' : 'Địa chỉ hiện trường'}
            </Text>
            {isAddressManuallyEdited && (
              <Pressable
                onPress={async () => {
                  setIsAddressManuallyEdited(false);
                  setIsGeocoding(true);
                  try {
                    const formatted = await resolveAddressFromCoords(latitude, longitude);
                    setAddressText(formatted);
                  } catch {} finally {
                    setIsGeocoding(false);
                  }
                }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
              >
                <RotateCcw size={11} color={COLORS.citizenCrimson} />
                <Text style={{ fontSize: 11, color: COLORS.citizenCrimson, fontWeight: '700' }}>
                  Lấy lại địa chỉ từ ghim
                </Text>
              </Pressable>
            )}
          </View>
          <TextInput
            value={addressText}
            onChangeText={(t) => {
              setAddressText(t);
              setIsAddressManuallyEdited(true);
            }}
            placeholder={`Số nhà, tên đường, ${currentWard.name}...`}
            placeholderTextColor={COLORS.textMuted}
            style={[styles.input, typography.bodyMd]}
          />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 }}>
            <Shield size={12} color={COLORS.textMuted} />
            <Text style={{ fontSize: 10, color: COLORS.textMuted, fontStyle: 'italic', flex: 1 }}>
              Vị trí chỉ được sử dụng để xử lý sự cố hiện trường và có thể được gửi tới dịch vụ bản đồ để xác định địa chỉ chính xác.
            </Text>
          </View>
        </View>

        <View style={styles.field}>
          <Text style={[styles.label, typography.captionSm]}>
            Mô tả sự cố (tối thiểu 10 ký tự) *
          </Text>
          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder="Mô tả rõ tình trạng để cán bộ xử lý nhanh..."
            placeholderTextColor={COLORS.textMuted}
            multiline
            style={[styles.input, styles.multiline, typography.bodyMd]}
          />
        </View>

        <View style={styles.field}>
          <View style={styles.phoneLabelRow}>
            <Phone size={13} color={COLORS.citizenCrimson} />
            <Text style={[styles.label, typography.captionSm]}>
              Số điện thoại xác minh khẩn cấp (10 số) *
            </Text>
          </View>
          <TextInput
            value={reporterPhone}
            onChangeText={(v) => setReporterPhone(v.replace(/[^0-9]/g, '').slice(0, 10))}
            keyboardType="phone-pad"
            maxLength={10}
            placeholder="0918234567"
            placeholderTextColor={COLORS.textMuted}
            style={[styles.input, typography.bodyMd]}
          />
        </View>

        {/* TASK-029: Field Incident Photos (max 3, >=48dp touch targets, auto-resize <=1920px) */}
        <View style={styles.field}>
          <Text style={[styles.label, typography.captionSm]}>
            Hình ảnh hiện trường ({photos.length}/3 ảnh, cần ít nhất 1 ảnh)
          </Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Pressable
              accessibilityRole="button"
              disabled={photoBusy || photos.length >= 3}
              onPress={() => {
                void handleCapturePhoto();
              }}
              style={({ pressed }) => [
                {
                  flex: 1,
                  minHeight: Math.max(MIN_TOUCH_TARGET, 48),
                  borderRadius: RADIUS.md,
                  backgroundColor: photos.length >= 3 ? COLORS.textMuted : COLORS.citizenCrimson,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  paddingHorizontal: 10,
                },
                pressed && styles.pressed,
              ]}
            >
              <Camera size={16} color="#FFFFFF" />
              <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 13 }}>
                Chụp ảnh ngay
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              disabled={photoBusy || photos.length >= 3}
              onPress={() => {
                void handlePickPhotoFromLibrary();
              }}
              style={({ pressed }) => [
                {
                  flex: 1,
                  minHeight: Math.max(MIN_TOUCH_TARGET, 48),
                  borderRadius: RADIUS.md,
                  backgroundColor: '#FFFFFF',
                  borderWidth: 1.5,
                  borderColor: COLORS.citizenCrimson,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  paddingHorizontal: 10,
                  opacity: photos.length >= 3 ? 0.5 : 1,
                },
                pressed && styles.pressed,
              ]}
            >
              <ImageIcon size={16} color={COLORS.citizenCrimson} />
              <Text style={{ color: COLORS.citizenCrimson, fontWeight: '700', fontSize: 13 }}>
                Chọn từ thư viện
              </Text>
            </Pressable>
          </View>

          {cameraPermissionDenied ? (
            <View style={styles.gpsBannerWrap}>
              <Text style={styles.gpsBannerText}>
                Chưa cấp quyền Camera. Vui lòng mở Cài đặt để cấp quyền chụp ảnh hiện trường.
              </Text>
              <Pressable
                onPress={() => {
                  void Linking.openSettings();
                }}
                style={{
                  marginTop: 6,
                  alignSelf: 'flex-start',
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 5,
                  backgroundColor: '#92400E',
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  borderRadius: 8,
                }}
              >
                <Settings size={13} color="#FFFFFF" />
                <Text style={{ fontSize: 12, fontWeight: '700', color: '#FFFFFF' }}>
                  Mở Cài đặt Camera
                </Text>
              </Pressable>
            </View>
          ) : null}

          {photos.length > 0 ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 8 }}>
              {photos.map((photo, idx) => (
                <View
                  key={`${photo.uri}-${idx}`}
                  style={{
                    width: 104,
                    borderRadius: RADIUS.md,
                    borderWidth: 1,
                    borderColor: photo.warning ? '#F59E0B' : '#CBD5E1',
                    backgroundColor: '#F8FAFC',
                    overflow: 'hidden',
                  }}
                >
                  <Image source={{ uri: photo.uri }} style={{ width: '100%', height: 78 }} resizeMode="cover" />
                  {photo.warning ? (
                    <Text style={{ fontSize: 10, color: '#B45309', padding: 4 }} numberOfLines={2}>
                      {photo.warning}
                    </Text>
                  ) : null}
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', padding: 4, gap: 4 }}>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        void handleCapturePhoto(idx);
                      }}
                      style={{ flex: 1, paddingVertical: 6, alignItems: 'center', backgroundColor: '#E2E8F0', borderRadius: 6 }}
                    >
                      <RotateCcw size={12} color="#0F172A" />
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                      style={{ flex: 1, paddingVertical: 6, alignItems: 'center', backgroundColor: '#FEE2E2', borderRadius: 6 }}
                    >
                      <Trash2 size={12} color="#DC2626" />
                    </Pressable>
                  </View>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      </View>

      {/* Submission Result */}
      {outcome ? (
        <View
          style={[
            styles.resultBox,
            outcome.mode === 'VALIDATION_FAILED'
              ? styles.resultErr
              : outcome.mode === 'QUEUED_OFFLINE'
              ? styles.resultWarn
              : styles.resultOk,
          ]}
        >
          <View style={styles.resultTop}>
            {outcome.mode === 'VALIDATION_FAILED' ? (
              <AlertTriangle size={16} color={COLORS.errorAccent} />
            ) : outcome.mode === 'QUEUED_OFFLINE' ? (
              <WifiOff size={16} color={COLORS.warningText} />
            ) : (
              <CheckCircle2 size={16} color={COLORS.successText} />
            )}
            <View style={styles.resultContent}>
              <Text
                style={[
                  styles.resultText,
                  outcome.mode === 'VALIDATION_FAILED'
                    ? styles.textErr
                    : outcome.mode === 'QUEUED_OFFLINE'
                    ? styles.textWarn
                    : styles.textOk,
                ]}
              >
                {outcome.message}
              </Text>
              {outcome.mode === 'SUBMITTED_ONLINE' && outcome.response?.reportCode && (
                <Text selectable style={styles.resultReportCode}>
                  Mã phản ánh: {outcome.response.reportCode}
                </Text>
              )}
            </View>
          </View>

          {outcome.errors && outcome.errors.length > 1
            ? outcome.errors.slice(1).map((e, i) => (
                <Text key={i} style={styles.subErrText}>
                  • {e}
                </Text>
              ))
            : null}

          {outcome.success && outcome.submittedCategory === 'TRAFFIC_ACCIDENT' && (
            <View style={styles.trafficEmergencyBox}>
              <View style={styles.trafficEmergencyHeader}>
                <AlertTriangle size={16} color="#DC2626" />
                <Text style={styles.trafficEmergencyTitle}>
                  Cảm ơn bạn đã gửi thông tin tai nạn giao thông!
                </Text>
              </View>
              <Text style={styles.trafficEmergencyDesc}>
                Thông tin kèm địa điểm và hình ảnh hiện trường đã được ghi nhận. Nếu bạn thấy tình huống khẩn cấp, hãy gọi ngay cho Cấp cứu và Công an gần nhất.
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  navigation.navigate('EmergencyTab', {
                    initialLat: latitude,
                    initialLon: longitude,
                    fromTrafficReport: true,
                  });
                }}
                style={({ pressed }) => [
                  styles.trafficEmergencyBtn,
                  pressed && styles.pressed,
                ]}
              >
                <PhoneCall size={15} color="#FFFFFF" />
                <Text style={styles.trafficEmergencyBtnText}>
                  Chuyển đến danh sách cuộc gọi khẩn cấp
                </Text>
              </Pressable>
            </View>
          )}

          {outcome.success && (
            <View style={styles.outcomeNavRow}>
              <Pressable
                onPress={() => {
                  const url = `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}&travelmode=driving`;
                  void Linking.openURL(url);
                }}
                style={styles.outcomeNavBtn}
              >
                <Navigation size={13} color="#FFFFFF" />
                <Text style={styles.outcomeNavBtnText}>Chỉ đường Google Maps</Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  const url = `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;
                  void Linking.openURL(url);
                }}
                style={styles.outcomeMapBtn}
              >
                <ExternalLink size={13} color={COLORS.citizenCrimson} />
                <Text style={styles.outcomeMapBtnText}>Xem bản đồ</Text>
              </Pressable>
            </View>
          )}
        </View>
      ) : null}

      {/* Submit CTA */}
      <Pressable
        accessibilityRole="button"
        disabled={submitting || locationSource === 'WARD_DEFAULT'}
        onPress={() => {
          void handleSubmitIncident();
        }}
        style={({ pressed }) => [
          styles.submitBtn,
          locationSource === 'WARD_DEFAULT' && { backgroundColor: COLORS.textMuted },
          pressed && styles.pressed,
        ]}
      >
        {submitting ? (
          <ActivityIndicator size="small" color={COLORS.onPrimary} />
        ) : locationSource === 'WARD_DEFAULT' ? (
          <MapPin size={17} color={COLORS.onPrimary} />
        ) : (
          <Send size={17} color={COLORS.onPrimary} />
        )}
        <Text style={styles.submitBtnText}>
          {submitting
            ? `Đang gửi tới UBND ${routedTargetWard.name}...`
            : locationSource === 'WARD_DEFAULT'
            ? `Chạm bản đồ để gửi tới UBND ${routedTargetWard.name}`
            : `Gửi phản ánh tới UBND ${routedTargetWard.name}`}
        </Text>
      </Pressable>

      {fromEmergencyNotice ? (
        <View style={{ backgroundColor: '#FFFBEB', borderColor: '#FDE68A', borderWidth: 1, borderRadius: RADIUS.md, padding: 10 }}>
          <Text style={{ fontSize: 12, color: '#92400E', lineHeight: 17 }}>
            Lưu ý tách trạng thái: Cuộc gọi 113/115 là hỗ trợ khẩn cấp bên ngoài. Phiếu này chỉ gửi riêng tới UBND {routedTargetWard.name} để tiếp nhận sửa ổ gà / hạ tầng.
          </Text>
        </View>
      ) : null}

      {/* MOB-4.10: Offline Mutation Queue Strip */}
      {offlineQueue.length > 0 ? (
        <View style={styles.offlineBanner}>
          <View style={styles.offlineLeft}>
            <WifiOff size={15} color={COLORS.warningText} />
            <Text style={styles.offlineText}>
              {offlineQueue.length} phản ánh chưa gửi. Bấm đồng bộ khi có mạng.
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            disabled={flushing}
            onPress={() => {
              void handleFlushQueue();
            }}
            style={styles.flushBtn}
          >
            {flushing ? (
              <ActivityIndicator size="small" color={COLORS.onPrimary} />
            ) : (
              <CloudUpload size={14} color={COLORS.onPrimary} />
            )}
            <Text style={styles.flushBtnText}>Gửi lại tất cả</Text>
          </Pressable>
        </View>
      ) : null}

      {flushNotice ? <Text style={styles.flushNotice}>{flushNotice}</Text> : null}

      {/* TASK-055 & Option A: Durable Per-Incident Sync Status & Live UBND Tracking */}
      <IncidentSyncHistoryList
        items={syncHistory}
        busyLocalId={busyHistoryLocalId}
        liveStatusByLocalId={liveStatusByLocalId}
        refreshingStatuses={refreshingLiveStatuses}
        onRefreshStatuses={() => {
          void refreshLiveStatuses(syncHistory);
        }}
        onRetryItem={(localId) => {
          void handleFlushQueue(localId);
        }}
        onEditItem={(item) => {
          void handleEditSyncHistoryItem(item);
        }}
      />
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
  mapCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    overflow: 'hidden',
  },
  mapVisualWrap: {
    position: 'relative',
    width: '100%',
    height: 152,
  },
  gpsBadge: {
    position: 'absolute',
    top: 10,
    left: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    borderRadius: RADIUS.full,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  gpsBadgeText: {
    color: COLORS.primary,
    fontSize: 11.5,
    fontWeight: '800',
  },
  mapFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: SPACING.md,
    gap: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
  },
  coordCol: {
    flex: 1,
    minWidth: 0,
  },
  coordLabel: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  coordValue: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  locateBtn: {
    minHeight: 40,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  locateBtnText: {
    color: COLORS.onPrimary,
    fontSize: 12.5,
    fontWeight: '700',
  },
  gpsBannerWrap: {
    backgroundColor: '#FEF3C7',
    borderColor: '#F59E0B',
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
    gap: 3,
  },
  gpsBannerText: {
    fontSize: 11.5,
    color: '#92400E',
    lineHeight: 16,
    fontWeight: '600',
  },
  routingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.primarySubtle,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
  },
  routingText: {
    color: COLORS.textPrimary,
    fontSize: 13,
    flex: 1,
  },
  routingBold: {
    color: COLORS.primary,
    fontWeight: '800',
  },
  formCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    gap: SPACING.sm,
  },
  categoryWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  catChip: {
    minHeight: 36,
    paddingHorizontal: 11,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.mutedSurface,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    justifyContent: 'center',
  },
  catChipActive: {
    backgroundColor: COLORS.citizenCrimson,
    borderColor: COLORS.citizenCrimson,
  },
  catChipText: {
    color: COLORS.textSecondary,
    fontSize: 12.5,
    fontWeight: '700',
  },
  catChipTextActive: {
    color: COLORS.onPrimary,
  },
  field: {
    gap: 4,
  },
  phoneLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  label: {
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  input: {
    minHeight: MIN_TOUCH_TARGET - 4,
    backgroundColor: COLORS.canvas,
    borderWidth: 1,
    borderColor: COLORS.borderDefault,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
    color: COLORS.textPrimary,
  },
  multiline: {
    minHeight: 78,
    textAlignVertical: 'top',
  },
  resultBox: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
    gap: 4,
  },
  resultOk: { backgroundColor: COLORS.successBg, borderColor: COLORS.successBorder },
  resultWarn: { backgroundColor: COLORS.warningBg, borderColor: COLORS.warningBorder },
  resultErr: { backgroundColor: COLORS.errorBg, borderColor: COLORS.errorBorder },
  resultTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
  },
  resultContent: { flex: 1, minWidth: 0, gap: 4 },
  resultReportCode: { color: COLORS.textPrimary, fontWeight: '700' },
  resultText: {
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 19,
  },
  subErrText: {
    color: COLORS.errorText,
    fontSize: 12,
    marginLeft: 22,
  },
  textOk: { color: COLORS.successText },
  textWarn: { color: COLORS.warningText },
  textErr: { color: COLORS.errorText },
  submitBtn: {
    minHeight: 50,
    borderRadius: RADIUS.lg,
    backgroundColor: COLORS.citizenCrimson,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  submitBtnText: {
    color: COLORS.onPrimary,
    fontSize: 14.5,
    fontWeight: '800',
  },
  offlineBanner: {
    backgroundColor: COLORS.warningBg,
    borderWidth: 1,
    borderColor: COLORS.warningBorder,
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  offlineLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  offlineText: {
    color: COLORS.warningText,
    fontSize: 12.5,
    fontWeight: '700',
    flex: 1,
  },
  flushBtn: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  flushBtnText: {
    color: COLORS.onPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  flushNotice: {
    color: COLORS.textSecondary,
    fontSize: 12,
    textAlign: 'center',
  },
  outcomeNavRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
  },
  outcomeNavBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.officerNavy,
    paddingVertical: 9,
    borderRadius: 8,
  },
  outcomeNavBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  outcomeMapBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 8,
  },
  outcomeMapBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  trafficEmergencyBox: {
    marginTop: 10,
    padding: 12,
    borderRadius: RADIUS.md,
    backgroundColor: '#FEF2F2',
    borderWidth: 1.5,
    borderColor: '#FCA5A5',
    gap: 8,
  },
  trafficEmergencyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  trafficEmergencyTitle: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '800',
    color: '#991B1B',
  },
  trafficEmergencyDesc: {
    fontSize: 12.5,
    lineHeight: 18,
    color: '#7F1D1D',
  },
  trafficEmergencyBtn: {
    minHeight: Math.max(MIN_TOUCH_TARGET, 46),
    borderRadius: RADIUS.md,
    backgroundColor: '#DC2626',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  trafficEmergencyBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  pressed: { opacity: 0.84 },
});
