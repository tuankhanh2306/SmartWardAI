export const incidentMapHtml = `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' https://cdn.jsdelivr.net; style-src 'unsafe-inline' https://cdn.jsdelivr.net; img-src https://tile.openstreetmap.org https://tile.openstreetmap.de data:">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css" integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=" crossorigin="anonymous">
<style>
html,body,#map{margin:0;height:100%;background:#e2e8f0}
.incident-pin{border-radius:50%;background:#b90e23;border:2px solid white;box-shadow:0 1px 4px #334155}
</style>
</head>
<body>
<div id="map" aria-label="Bản đồ vị trí phản ánh"></div>
<script src="https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js" integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=" crossorigin="anonymous"></script>
<script>
const send = (event) => {
  const message = JSON.stringify(event);
  if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(message);
  else if (window.parent !== window) window.parent.postMessage(message, '*');
};
if (window.L) {
  const map = L.map('map', {zoomControl: false});
  L.control.zoom({position: 'topright'}).addTo(map);
  const marker = L.marker([0, 0], {draggable: true, title: 'Vị trí sự cố',
    icon: L.divIcon({className: 'incident-pin', iconSize: [18, 18]})});
  const radius = L.circle([0, 0], {radius: 25, color: '#b90e23', fillOpacity: 0.15, interactive: false});
  const gps = L.circle([0, 0], {color: '#2563eb', fillOpacity: 0.18, interactive: false});
  const gpsDot = L.circleMarker([0, 0], {radius: 5, color: '#fff', fillColor: '#2563eb',
    fillOpacity: 1, interactive: false});
  let hasTiles = false;
  let usingFallback = false;
  const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'
  });
  tiles.on('tileload', () => {
    if (!hasTiles) send({type: 'tiles-loaded'});
    hasTiles = true;
  });
  tiles.on('load', () => {
    if (hasTiles) return;
    if (!usingFallback) {
      usingFallback = true;
      map.attributionControl.addAttribution('<a href="https://tile.openstreetmap.de/" target="_blank" rel="noopener">FOSSGIS</a>');
      tiles.setUrl('https://tile.openstreetmap.de/{z}/{x}/{y}.png');
      return;
    }
    send({type: 'unavailable'});
  });

  window.updateIncidentMap = ({latitude, longitude, userGpsLocation}) => {
    const point = [latitude, longitude];
    if (!map.hasLayer(marker)) {
      map.setView(point, 17);
      tiles.addTo(map);
      marker.setLatLng(point).addTo(map);
      radius.setLatLng(point).addTo(map);
    } else if (!marker.getLatLng().equals(point)) {
      marker.setLatLng(point);
      radius.setLatLng(point);
      map.panTo(point);
    }
    if (userGpsLocation) {
      const user = [userGpsLocation.lat, userGpsLocation.lon];
      gps.setLatLng(user).setRadius(Math.max(5, userGpsLocation.accuracy)).addTo(map);
      gpsDot.setLatLng(user).addTo(map);
    } else {
      gps.remove();
      gpsDot.remove();
    }
  };

  const select = ({lat, lng}) => {
    if (!hasTiles) return;
    const longitude = L.Util.wrapNum(lng, [-180, 180], true);
    const point = [Number(lat.toFixed(6)), Number(longitude.toFixed(6))];
    marker.setLatLng(point);
    radius.setLatLng(point);
    send({type: 'picked', latitude: point[0], longitude: point[1]});
  };
  map.on('click', (event) => select(event.latlng));
  marker.on('dragend', () => select(marker.getLatLng()));
  tiles.on('loading', () => { hasTiles = false; });
  window.addEventListener('message', (event) => {
    if (window.parent !== window && event.source === window.parent && event.data?.type === 'position') {
      window.updateIncidentMap(event.data.position);
    }
  });
  send({type: 'ready'});
} else {
  send({type: 'unavailable'});
}
</script>
</body>
</html>`;
