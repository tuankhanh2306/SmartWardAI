import L from 'leaflet';

const osmUrl = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const fallbackUrl = 'https://tile.openstreetmap.de/{z}/{x}/{y}.png';
const attribution = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
const fallbackAttribution = '<a href="https://tile.openstreetmap.de/">FOSSGIS</a>';

export function addOpenStreetMapBasemap(map: L.Map, onUnavailable: (unavailable: boolean) => void) {
  const tiles = L.tileLayer(osmUrl, { attribution, maxZoom: 19 });
  let loadedTiles = 0;
  let usingFallback = false;

  tiles.on('loading', () => {
    loadedTiles = 0;
  });
  tiles.on('tileload', () => {
    loadedTiles += 1;
    onUnavailable(false);
  });
  tiles.on('load', () => {
    if (loadedTiles > 0) return;
    if (!usingFallback) {
      usingFallback = true;
      map.attributionControl.addAttribution(fallbackAttribution);
      tiles.setUrl(fallbackUrl);
      return;
    }
    onUnavailable(true);
  });

  tiles.addTo(map);
}
