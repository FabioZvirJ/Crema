import { useEffect, useRef, useState } from 'react';
import type { Map as LeafletMap, Marker } from 'leaflet';
import { CURITIBA_UNITS } from '@/domain/locations';
import { useNearViewport, usePrefersReducedMotion } from './hooks';

export type UnitId = (typeof CURITIBA_UNITS)[number]['id'];

const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>';

/**
 * The three houses on a real map of Curitiba (OpenStreetMap tiles, warmed to the page's cream in
 * CSS). Leaflet only loads when the map is a screen away; until then, and if it never loads, the
 * frame stays a quiet cream panel and the cards beside it carry every address and route.
 */
export function HorariosMap({
  active,
  onSelect,
}: {
  readonly active: UnitId | null;
  readonly onSelect: (id: UnitId | null) => void;
}) {
  const frameRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const markersRef = useRef(new Map<UnitId, Marker>());
  const homeRef = useRef<(animate: boolean) => void>(() => undefined);
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;
  const near = useNearViewport(frameRef, '80% 0px');
  const reduced = usePrefersReducedMotion();
  const reducedRef = useRef(reduced);
  reducedRef.current = reduced;
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!near) return;
    let cancelled = false;
    const markers = markersRef.current;

    void import('leaflet')
      .then((L) => {
        const canvas = canvasRef.current;
        if (cancelled || !canvas || mapRef.current) return;
        const map = L.map(canvas, {
          zoomControl: false,
          scrollWheelZoom: false,
          attributionControl: true,
          // one finger scrolls the page on a phone; two move the map
          dragging: !L.Browser.mobile,
        });
        map.attributionControl.setPrefix(false);
        L.control.zoom({ position: 'bottomright' }).addTo(map);
        L.tileLayer(TILE_URL, { attribution: TILE_ATTRIBUTION, maxZoom: 19 }).addTo(map);

        const bounds = L.latLngBounds(CURITIBA_UNITS.map((u) => [u.coords.lat, u.coords.lng] as [number, number]));
        // the names of the houses sit to the right of their pins: leave them room on that side (a phone
        // shows only the letters, see the CSS)
        const narrow = canvas.clientWidth < 600;
        // on wide screens the list of houses rests on the left of the map: frame the pins beside it
        const side = frameRef.current?.parentElement?.querySelector<HTMLElement>('.horarios-side');
        const covered = side && getComputedStyle(side).position === 'absolute' ? side.offsetWidth + 40 : 0;
        const frame = {
          paddingTopLeft: (narrow ? [40, 70] : [60 + covered, 70]) as [number, number],
          paddingBottomRight: (narrow ? [40, 40] : [200, 50]) as [number, number],
          maxZoom: 14,
        };
        const home = (animate: boolean) => {
          if (animate && !reducedRef.current) map.flyToBounds(bounds, { ...frame, duration: 1.1 });
          else map.fitBounds(bounds, { ...frame, animate: false });
        };
        home(false);
        homeRef.current = home;
        if (frameRef.current) frameRef.current.dataset.covered = String(covered);

        for (const unit of CURITIBA_UNITS) {
          const pin = document.createElement('span');
          pin.className = 'map-pin';
          const letter = document.createElement('span');
          letter.className = 'map-pin-letter';
          letter.textContent = unit.mapPinCode;
          const label = document.createElement('span');
          label.className = 'map-pin-label';
          label.textContent = unit.name.replace('Unidade ', '');
          pin.append(letter, label);

          const marker = L.marker([unit.coords.lat, unit.coords.lng], {
            icon: L.divIcon({ className: 'map-pin-wrap', html: pin, iconSize: [36, 36], iconAnchor: [18, 18] }),
            title: unit.name,
            alt: unit.name,
            keyboard: true,
            riseOnHover: true,
          }).addTo(map);
          marker.on('click', () => selectRef.current(unit.id));
          markers.set(unit.id, marker);
        }
        mapRef.current = map;
        setReady(true);
      })
      .catch(() => {
        /* progressive enhancement: the cards hold the same information */
      });

    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      markers.clear();
      setReady(false);
    };
  }, [near]);

  // the chosen house lights up and the map glides to it; with none chosen, all three are framed
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    markersRef.current.forEach((marker, id) => {
      marker.getElement()?.classList.toggle('is-active', id === active);
      marker.setZIndexOffset(id === active ? 1000 : 0);
    });
    const unit = CURITIBA_UNITS.find((u) => u.id === active);
    if (!unit) return;
    const target: [number, number] = [unit.coords.lat, unit.coords.lng];
    // the house is centred in the part of the map that the list does not cover
    const covered = Number(frameRef.current?.dataset.covered ?? 0);
    const options = { paddingTopLeft: [covered, 0] as [number, number], maxZoom: 15 };
    const bounds: [[number, number], [number, number]] = [target, target];
    if (reduced) map.fitBounds(bounds, { ...options, animate: false });
    else map.flyToBounds(bounds, { ...options, duration: 1.1, easeLinearity: 0.35 });
  }, [active, ready, reduced]);

  return (
    <div ref={frameRef} className={`horarios-map ${ready ? 'is-ready' : ''}`}>
      <div
        ref={canvasRef}
        className="horarios-map-canvas"
        role="region"
        aria-label="Mapa das três casas da Crema Lab em Curitiba: Batel, ParkShoppingBarigui e Shopping Mueller"
      />
      <p className="horarios-map-tag" aria-hidden="true">
        Curitiba <span>·</span> PR
      </p>
      {active ? (
        <button
          type="button"
          className="horarios-map-reset"
          onClick={() => {
            selectRef.current(null);
            homeRef.current(true);
          }}
        >
          Ver as três
        </button>
      ) : null}
    </div>
  );
}
