'use client';

import 'leaflet/dist/leaflet.css';
import type * as Leaflet from 'leaflet';
import { useEffect, useRef } from 'react';

export interface MapMarker {
  id: string;
  lat: number;
  lng: number;
  label: string;
  /** Tooltip text. */
  title: string;
  tone: 'green' | 'grey' | 'brass' | 'red';
}

const TONES = { green: '#1d7a4b', grey: '#5b6672', brass: '#d2a657', red: '#c62f25' };
/** Kuala Lumpur, for an empty map. */
const KL: [number, number] = [3.139, 101.6869];

/**
 * A Leaflet map with OpenStreetMap tiles, for the dashboard and the share-trip
 * page. Markers move in place when the props change (the page refreshes every
 * few seconds); the view is fitted once.
 */
export function LeafletMap({
  markers,
  height = 280,
  zoom = 12,
  fitIds,
  follow,
}: {
  markers: MapMarker[];
  height?: number;
  zoom?: number;
  /** Fit the first view to these markers only (e.g. crew on a job); all markers when empty. */
  fitIds?: string[];
  /** Keep the first marker in view as it moves (one tracked vehicle, as on the share page). */
  follow?: boolean;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<Leaflet.Map | null>(null);
  const layer = useRef<Map<string, Leaflet.Marker>>(new Map());
  const lib = useRef<typeof Leaflet | null>(null);
  const fitted = useRef(false);

  useEffect(() => {
    let cancelled = false;
    void import('leaflet').then((L) => {
      if (cancelled || !el.current || map.current) return;
      lib.current = L;
      map.current = L.map(el.current, { zoomControl: true, scrollWheelZoom: false }).setView(
        KL,
        zoom,
      );
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '© OpenStreetMap',
      }).addTo(map.current);
      draw();
      // The container's final size is known only after layout; without this, tiles stay grey at the edge.
      setTimeout(() => map.current?.invalidateSize(), 150);
    });
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
      layer.current.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function draw() {
    const L = lib.current;
    const m = map.current;
    if (!L || !m) return;
    const seen = new Set<string>();
    for (const mk of markers) {
      seen.add(mk.id);
      const icon = L.divIcon({
        className: '',
        iconSize: [30, 30],
        iconAnchor: [15, 15],
        html: `<div style="width:30px;height:30px;border-radius:50%;background:${TONES[mk.tone]};color:#fff;display:flex;align-items:center;justify-content:center;font:700 11px Inter,system-ui,sans-serif;box-shadow:0 0 0 3px #fff,0 2px 6px rgba(0,0,0,.25)">${mk.label}</div>`,
      });
      const existing = layer.current.get(mk.id);
      if (existing) {
        existing.setLatLng([mk.lat, mk.lng]);
        existing.setIcon(icon);
        existing.setTooltipContent(mk.title);
      } else {
        const marker = L.marker([mk.lat, mk.lng], { icon, title: mk.title })
          .bindTooltip(mk.title)
          .addTo(m);
        layer.current.set(mk.id, marker);
      }
    }
    for (const [id, marker] of layer.current) {
      if (!seen.has(id)) {
        marker.remove();
        layer.current.delete(id);
      }
    }
    const focus = fitIds?.length ? markers.filter((mk) => fitIds.includes(mk.id)) : markers;
    if (!fitted.current && focus.length) {
      m.fitBounds(L.latLngBounds(focus.map((mk) => [mk.lat, mk.lng] as [number, number])), {
        padding: [30, 30],
        maxZoom: 14,
      });
      fitted.current = true;
    } else if (
      follow &&
      markers[0] &&
      !m.getBounds().pad(-0.2).contains([markers[0].lat, markers[0].lng])
    ) {
      m.panTo([markers[0].lat, markers[0].lng]);
    }
  }

  useEffect(draw);

  return <div ref={el} className="leaflet-box" style={{ height }} role="img" aria-label="Map" />;
}
