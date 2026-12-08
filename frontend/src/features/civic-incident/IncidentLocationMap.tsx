import React, { useEffect, useRef, useState, useCallback } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Compass, MapPin, AlertCircle } from 'lucide-react';

export interface IncidentLocationMapProps {
  latitude: number;
  longitude: number;
  locationSource: 'GPS' | 'PIN_DRAGGED' | 'WARD_DEFAULT';
  userGpsLocation?: { lat: number; lon: number; accuracy: number } | null;
  gpsAccuracy?: number | null;
  gpsLoading?: boolean;
  onLocationChange: (lat: number, lon: number, source: 'GPS' | 'PIN_DRAGGED', accuracyM?: number) => void;
  onRecenterToGps: () => void;
  wardName: string;
}

export const IncidentLocationMap: React.FC<IncidentLocationMapProps> = ({
  latitude,
  longitude,
  locationSource,
  userGpsLocation,
  gpsAccuracy,
  gpsLoading,
  onLocationChange,
  onRecenterToGps,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [tilesUnavailable, setTilesUnavailable] = useState(false);
  // References for Leaflet instance
  const leafletMapRef = useRef<L.Map | null>(null);
  const leafletMarkerRef = useRef<L.Marker | null>(null);
  const leafletCircleRef = useRef<L.Circle | null>(null);
  const leafletUserDotRef = useRef<L.CircleMarker | null>(null);
  const leafletUserAccuracyCircleRef = useRef<L.Circle | null>(null);

  // Always keep latest callback ref to prevent stale closures in imperative map listeners
  const onLocationChangeRef = useRef(onLocationChange);
  useEffect(() => {
    onLocationChangeRef.current = onLocationChange;
  }, [onLocationChange]);

  const destroyLeaflet = useCallback(() => {
    if (leafletMapRef.current) {
      leafletMapRef.current.remove();
      leafletMapRef.current = null;
      leafletMarkerRef.current = null;
      leafletCircleRef.current = null;
      leafletUserDotRef.current = null;
      leafletUserAccuracyCircleRef.current = null;
    }
  }, []);

  useEffect(() => destroyLeaflet, [destroyLeaflet]);

  useEffect(() => {
    if (!containerRef.current) return;

    if (!leafletMapRef.current) {
      const map = L.map(containerRef.current, {
        zoomControl: false,
        preferCanvas: true,
      }).setView([latitude, longitude], 17);

      L.control.zoom({ position: 'bottomright' }).addTo(map);

      const tileLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
        maxZoom: 19,
        keepBuffer: 4,
      });

      tileLayer.on('tileerror', () => setTilesUnavailable(true));
      tileLayer.on('tileload', () => setTilesUnavailable(false));

      tileLayer.addTo(map);
      leafletMapRef.current = map;

      const pinIcon = L.divIcon({
        className: 'custom-pin-marker',
        html: `
          <div class="relative flex items-center justify-center w-8 h-8 -ml-1 -mt-3 cursor-pointer">
            <div class="w-7 h-7 rounded-full bg-[#BA1A1A] border-2 border-white shadow-lg flex items-center justify-center text-white text-xs font-bold ring-2 ring-red-300">
              !
            </div>
          </div>
        `,
        iconSize: [32, 32],
        iconAnchor: [16, 16],
      });

      const marker = L.marker([latitude, longitude], {
        icon: pinIcon,
        draggable: true,
      }).addTo(map);
      leafletMarkerRef.current = marker;

      const circle = L.circle([latitude, longitude], {
        radius: 25,
        color: '#B90E23',
        weight: 1.5,
        fillColor: '#FECACA',
        fillOpacity: 0.25,
      }).addTo(map);
      leafletCircleRef.current = circle;

      marker.on('dragend', (e) => {
        const pos = e.target.getLatLng();
        circle.setLatLng(pos);
        onLocationChangeRef.current(Number(pos.lat.toFixed(6)), Number(pos.lng.toFixed(6)), 'PIN_DRAGGED', 5);
      });

      map.on('click', (e) => {
        marker.setLatLng(e.latlng);
        circle.setLatLng(e.latlng);
        onLocationChangeRef.current(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)), 'PIN_DRAGGED', 5);
      });
    } else {
      leafletMapRef.current.panTo([latitude, longitude]);
      leafletMarkerRef.current?.setLatLng([latitude, longitude]);
      leafletCircleRef.current?.setLatLng([latitude, longitude]);
    }

    // User GPS Blue Dot + Accuracy Circle in Leaflet
    if (leafletMapRef.current && userGpsLocation) {
      const accRadius = Math.max(5, Math.round(userGpsLocation.accuracy || 15));
      if (!leafletUserAccuracyCircleRef.current) {
        leafletUserAccuracyCircleRef.current = L.circle([userGpsLocation.lat, userGpsLocation.lon], {
          radius: accRadius,
          color: '#2563EB',
          weight: 1,
          opacity: 0.5,
          fillColor: '#3B82F6',
          fillOpacity: 0.14,
          interactive: false,
        }).addTo(leafletMapRef.current);
      } else {
        leafletUserAccuracyCircleRef.current.setLatLng([userGpsLocation.lat, userGpsLocation.lon]);
        leafletUserAccuracyCircleRef.current.setRadius(accRadius);
      }

      if (!leafletUserDotRef.current) {
        leafletUserDotRef.current = L.circleMarker([userGpsLocation.lat, userGpsLocation.lon], {
          radius: 7,
          fillColor: '#2563EB',
          color: '#FFFFFF',
          weight: 2.5,
          opacity: 1,
          fillOpacity: 0.95,
        }).addTo(leafletMapRef.current);
      } else {
        leafletUserDotRef.current.setLatLng([userGpsLocation.lat, userGpsLocation.lon]);
      }
    }
  }, [latitude, longitude, userGpsLocation]);

  return (
    <div className="relative w-full h-64 sm:h-72 lg:h-[340px] rounded-2xl overflow-hidden border border-[#CBD5E1] shadow-inner bg-[#E2E8F0]">
      {/* Map DOM Container */}
      <div ref={containerRef} className="w-full h-full" />

      {/* Engine Badge */}
      <div className="absolute top-2.5 left-2.5 z-[1000] flex flex-col gap-1 pointer-events-none">
        <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold shadow-sm bg-white/95 backdrop-blur text-[#0F172A] border border-[#CBD5E1] flex items-center gap-1.5 pointer-events-auto">
          <MapPin className="w-3 h-3 text-[#B90E23]" />
          <span>Bản đồ vị trí</span>
        </span>
        {tilesUnavailable && (
          <span className="px-2 py-0.5 rounded-md text-[9.5px] bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]">
            Nền bản đồ đang gián đoạn. Bạn vẫn có thể dùng GPS.
          </span>
        )}
      </div>

      {/* Recenter Button */}
      <button
        type="button"
        onClick={onRecenterToGps}
        disabled={gpsLoading}
        title="Về vị trí GPS của tôi"
        className="absolute top-2.5 right-2.5 z-[1000] px-3 py-1.5 rounded-xl bg-white hover:bg-[#F8FAFC] active:scale-95 text-[#0F172A] border border-[#CBD5E1] shadow-md text-xs font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
      >
        <Compass className={`w-3.5 h-3.5 text-[#2563EB] ${gpsLoading ? 'animate-spin' : ''}`} />
        <span className="hidden sm:inline">{gpsLoading ? 'Đang dò GPS...' : 'Về vị trí của tôi'}</span>
      </button>

      {/* Unconfirmed Location Warning Overlay */}
      {locationSource === 'WARD_DEFAULT' && (
        <div className="absolute bottom-2 left-2 right-2 z-[1000] p-2.5 rounded-xl bg-[#FFFBEB] border border-[#F59E0B] shadow-md flex items-start gap-2 text-xs text-[#92400E]">
          <AlertCircle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-extrabold">Chưa chốt vị trí sự cố</p>
            <p className="text-[11px] leading-tight opacity-95">
              Chạm bản đồ hoặc kéo ghim đỏ đến đúng hiện trường.
            </p>
          </div>
        </div>
      )}

      {/* Accuracy Tag */}
      {gpsAccuracy && locationSource === 'GPS' && (
        <div className="absolute bottom-2 right-2 z-[1000] px-2 py-0.5 rounded-md bg-white/90 backdrop-blur text-[10px] font-mono font-bold text-[#065F46] border border-[#86EFAC] shadow-xs">
          GPS sai số: ±{gpsAccuracy}m
        </div>
      )}
    </div>
  );
};
