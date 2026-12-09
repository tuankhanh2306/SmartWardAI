/// <reference lib="dom" />

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Platform, StyleSheet, Text, View, Pressable } from 'react-native';
import { WebView } from 'react-native-webview';
import { AlertTriangle, Crosshair, MapPin } from 'lucide-react-native';
import { COLORS } from '../theme/tokens';
import { incidentMapHtml } from '../core/incidentMapHtml';

const MAP_SOURCE = { html: incidentMapHtml };

export interface MobileIncidentMapProps {
  latitude: number;
  longitude: number;
  locationSource: 'GPS' | 'PIN_DRAGGED' | 'WARD_DEFAULT';
  userGpsLocation?: { lat: number; lon: number; accuracy: number } | null;
  gpsAccuracy: number | null;
  locating: boolean;
  onLocateGps: () => void;
  onLocationChange: (lat: number, lon: number, source: 'PIN_DRAGGED') => void;
}

export const MobileIncidentMap: React.FC<MobileIncidentMapProps> = ({
  latitude,
  longitude,
  locationSource,
  userGpsLocation,
  gpsAccuracy,
  locating,
  onLocateGps,
  onLocationChange,
}) => {
  const mapRef = useRef<WebView<unknown>>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const [tilesStatus, setTilesStatus] = useState<'loading' | 'available' | 'unavailable'>('loading');
  const useNativeMap = Platform.OS !== 'web';

  const onMapMessage = useCallback((message: string) => {
    try {
      const event = JSON.parse(message);
      if (event.type === 'ready') setReady(true);
      if (event.type === 'tiles-loaded') setTilesStatus('available');
      if (event.type === 'unavailable') setTilesStatus('unavailable');
      if (event.type === 'picked' && Number.isFinite(event.latitude) && Number.isFinite(event.longitude)
          && Math.abs(event.latitude) <= 90 && Math.abs(event.longitude) <= 180) {
        onLocationChange(event.latitude, event.longitude, 'PIN_DRAGGED');
      }
    } catch {
      // Ignore messages outside the map event format.
    }
  }, [onLocationChange]);

  useEffect(() => {
    if (useNativeMap) return;
    const onFrameMessage = (event: MessageEvent) => {
      if (event.source === frameRef.current?.contentWindow && typeof event.data === 'string') {
        onMapMessage(event.data);
      }
    };
    window.addEventListener('message', onFrameMessage);
    return () => window.removeEventListener('message', onFrameMessage);
  }, [onMapMessage, useNativeMap]);

  useEffect(() => {
    if (!ready) return;
    const position = { latitude, longitude, userGpsLocation };
    if (useNativeMap) {
      mapRef.current?.injectJavaScript(`window.updateIncidentMap(${JSON.stringify(position)}); true;`);
    } else {
      frameRef.current?.contentWindow?.postMessage({ type: 'position', position }, '*');
    }
  }, [ready, useNativeMap, latitude, longitude, userGpsLocation]);

  useEffect(() => {
    if (tilesStatus !== 'loading') return;
    const timeout = setTimeout(() => setTilesStatus('unavailable'), 8000);
    return () => clearTimeout(timeout);
  }, [tilesStatus]);

  return (
    <View style={styles.mapCard}>
      <View style={styles.mapVisualWrap}>
        {useNativeMap ? (
          <WebView<unknown>
            ref={mapRef}
            source={MAP_SOURCE}
            originWhitelist={['*']}
            applicationNameForUserAgent="SmartWardAI-Mobile"
            javaScriptEnabled
            style={styles.nativeMap}
            onShouldStartLoadWithRequest={({ url }) => {
              if (url === 'about:blank') return true;
              if (url === 'https://www.openstreetmap.org/copyright' || url === 'https://tile.openstreetmap.de/') {
                void Linking.openURL(url);
              }
              return false;
            }}
            onError={() => setTilesStatus('unavailable')}
            onMessage={({ nativeEvent }) => onMapMessage(nativeEvent.data)}
          />
        ) : (
          <iframe
            ref={frameRef}
            title="Bản đồ vị trí phản ánh"
            sandbox="allow-scripts allow-popups"
            srcDoc={incidentMapHtml}
            style={{ width: '100%', height: '100%', border: 0 }}
          />
        )}
        {tilesStatus !== 'available' && (
          <View pointerEvents="none" style={styles.mapNotice}>
            <Text style={styles.unconfirmedText}>
              {tilesStatus === 'loading'
                ? 'Đang tải bản đồ…'
                : 'Nền bản đồ chưa khả dụng. Bạn vẫn có thể dùng GPS để báo vị trí.'}
            </Text>
          </View>
        )}

        {/* Warning banner when location is unconfirmed default ward center */}
        {locationSource === 'WARD_DEFAULT' && tilesStatus === 'available' && (
          <View style={styles.unconfirmedBanner}>
            <AlertTriangle size={13} color="#92400E" />
            <Text style={styles.unconfirmedText}>
              Tọa độ trụ sở xã. Chạm/kéo ghim đỏ để chọn vị trí sự cố.
            </Text>
          </View>
        )}

        {/* Accuracy badge */}
        <View pointerEvents="none" style={styles.gpsBadge}>
          <MapPin size={12} color={COLORS.primary} />
          <Text style={styles.gpsBadgeText}>
            {locationSource === 'PIN_DRAGGED'
              ? 'Ghim kéo thả'
              : gpsAccuracy !== null
              ? `GPS ±${gpsAccuracy}m`
              : `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`}
          </Text>
        </View>
      </View>

      {/* Map footer with coords and Locate button */}
      <View style={styles.mapFooter}>
        <View style={styles.coordCol}>
          <Text style={styles.coordLabel}>Tọa độ hiện trường</Text>
          <Text style={styles.coordValue} numberOfLines={1}>
            {latitude.toFixed(5)}, {longitude.toFixed(5)}
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          disabled={locating}
          onPress={onLocateGps}
          style={({ pressed }) => [styles.locateBtn, pressed && styles.pressed]}
        >
          <Crosshair size={15} color={COLORS.onPrimary} />
          <Text style={styles.locateBtnText}>
            {locating ? 'Đang dò GPS...' : 'Về vị trí của tôi'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  mapCard: {
    backgroundColor: COLORS.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    overflow: 'hidden',
    marginBottom: 12,
  },
  mapVisualWrap: {
    height: 165,
    position: 'relative',
    backgroundColor: '#E2E8F0',
  },
  nativeMap: {
    width: '100%',
    height: '100%',
  },
  mapNotice: {
    position: 'absolute',
    top: 12,
    left: 12,
    right: 46,
    backgroundColor: '#FEF3C7',
    borderRadius: 8,
    padding: 8,
  },
  unconfirmedBanner: {
    position: 'absolute',
    top: 8,
    left: 8,
    right: 8,
    backgroundColor: '#FEF3C7',
    borderColor: '#F59E0B',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    zIndex: 10,
  },
  unconfirmedText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#92400E',
    flex: 1,
  },
  gpsBadge: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    zIndex: 10,
  },
  gpsBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  mapFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: COLORS.card,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
  },
  coordCol: {
    flex: 1,
    marginRight: 10,
  },
  coordLabel: {
    fontSize: 10,
    color: COLORS.textMuted,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  coordValue: {
    fontSize: 12,
    fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }),
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginTop: 1,
  },
  locateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.citizenCrimson,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  locateBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.onPrimary,
  },
  pressed: {
    opacity: 0.8,
  },
});
