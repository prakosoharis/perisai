'use dom';

import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { useEffect, useRef } from 'react';

/**
 * The live trip map: Leaflet with OpenStreetMap tiles. An Expo DOM component,
 * so the same code runs in a WebView in the apps and as a page element on the
 * web. Props must be plain data.
 */
export interface TripMapProps {
  stops: { lat: number; lng: number; label: string }[];
  position: { lat: number; lng: number; heading: number | null; initials: string } | null;
  /** Index of the stop the crew is heading to. */
  nextIndex: number | null;
  dom?: import('expo/dom').DOMProps;
}

const BRASS = '#D2A657';
const NAVY = '#0E1620';
const TEXT = '#F2EFE8';

function stopIcon(n: number, next: boolean) {
  const size = next ? 26 : 20;
  return L.divIcon({
    className: '',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div style="width:${size}px;height:${size}px;border-radius:50%;background:${next ? BRASS : TEXT};color:${NAVY};display:flex;align-items:center;justify-content:center;font:600 ${next ? 12 : 11}px Inter,system-ui,sans-serif;box-shadow:0 0 0 3px rgba(14,22,32,.75)">${n}</div>`,
  });
}

function crewIcon(initials: string, heading: number | null) {
  const arrow =
    heading === null
      ? ''
      : `<div style="position:absolute;left:50%;top:-9px;width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-bottom:9px solid ${BRASS};transform-origin:50% 29px;transform:translateX(-50%) rotate(${heading}deg)"></div>`;
  return L.divIcon({
    className: '',
    iconSize: [40, 40],
    iconAnchor: [20, 20],
    html: `<div style="position:relative;width:40px;height:40px"><div style="position:absolute;inset:-8px;border-radius:50%;background:rgba(210,166,87,.22)"></div>${arrow}<div style="position:relative;width:40px;height:40px;border-radius:50%;background:${BRASS};color:${NAVY};display:flex;align-items:center;justify-content:center;font:700 14px 'Space Grotesk',Inter,system-ui,sans-serif;box-shadow:0 0 0 3px ${NAVY}">${initials}</div></div>`,
  });
}

export default function TripMap({ stops, position, nextIndex }: TripMapProps) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layers = useRef<L.LayerGroup | null>(null);
  const crew = useRef<L.Marker | null>(null);
  const fitted = useRef(false);

  useEffect(() => {
    if (!el.current || map.current) return;
    map.current = L.map(el.current, { zoomControl: false, attributionControl: true });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© OpenStreetMap',
    }).addTo(map.current);
    layers.current = L.layerGroup().addTo(map.current);
    return () => {
      map.current?.remove();
      map.current = null;
    };
  }, []);

  // Route and stops.
  useEffect(() => {
    const m = map.current;
    const group = layers.current;
    if (!m || !group) return;
    group.clearLayers();
    const points = stops.map((s) => L.latLng(s.lat, s.lng));
    if (points.length > 1)
      L.polyline(points, { color: BRASS, weight: 4, opacity: 0.85 }).addTo(group);
    stops.forEach((s, i) =>
      L.marker([s.lat, s.lng], { icon: stopIcon(i + 1, i === nextIndex), title: s.label }).addTo(
        group,
      ),
    );
    if (!fitted.current && points.length) {
      const all = position ? [...points, L.latLng(position.lat, position.lng)] : points;
      m.fitBounds(L.latLngBounds(all), { padding: [36, 36], maxZoom: 15 });
      fitted.current = true;
    }
  }, [stops, nextIndex, position]);

  // The crew marker moves without redrawing the route.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (!position) {
      crew.current?.remove();
      crew.current = null;
      return;
    }
    const icon = crewIcon(position.initials, position.heading);
    if (crew.current) {
      crew.current.setLatLng([position.lat, position.lng]);
      crew.current.setIcon(icon);
    } else {
      crew.current = L.marker([position.lat, position.lng], { icon, zIndexOffset: 1000 }).addTo(m);
    }
  }, [position]);

  return (
    <div style={{ width: '100%', height: '100%', background: NAVY }}>
      {/* Dark map to match the app: invert the light tiles, keep the markers as they are. */}
      <style>{`.leaflet-tile-pane{filter:invert(1) hue-rotate(180deg) brightness(.85) contrast(.9)}.leaflet-container{background:${NAVY};font-family:Inter,system-ui,sans-serif}.leaflet-control-attribution{background:rgba(14,22,32,.7)!important;color:#A9B3BF!important}.leaflet-control-attribution a{color:#A9B3BF!important}`}</style>
      <div ref={el} style={{ width: '100%', height: '100%' }} />
    </div>
  );
}
