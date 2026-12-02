import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { WasteDetection } from '../types';

interface CitySatelliteLiveTwinProps {
  cityName: string;
  latitude: number;
  longitude: number;
  detections?: WasteDetection[];
  heightClass?: string;
  showHotspots?: boolean;
}

export function CitySatelliteLiveTwin({
  cityName,
  latitude,
  longitude,
  detections = [],
  heightClass = 'h-72',
  showHotspots = true,
}: CitySatelliteLiveTwinProps) {
  const elRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!elRef.current || mapRef.current) return;
    const map = L.map(elRef.current, {
      center: [latitude, longitude],
      zoom: 12,
      zoomControl: true,
      attributionControl: false,
    });
    L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      { maxZoom: 18 }
    ).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!mapRef.current || !layerRef.current) return;
    mapRef.current.setView([latitude, longitude], 12, { animate: true });
    layerRef.current.clearLayers();

    L.circle([latitude, longitude], {
      radius: 2600,
      color: '#10b981',
      weight: 1.5,
      dashArray: '5 4',
      fillOpacity: 0.04,
    }).addTo(layerRef.current);

    if (showHotspots) {
      for (const d of detections) {
        const color =
          d.risk_level === 'Critical'
            ? '#ef4444'
            : d.risk_level === 'Landfill'
            ? '#a855f7'
            : d.risk_level === 'Moderate'
            ? '#f59e0b'
            : '#10b981';
        L.circle([d.latitude, d.longitude], {
          radius: Math.max(450, Math.sqrt(Number(d.affected_area_sqm || 4000)) * 4),
          color,
          weight: 2,
          fillColor: color,
          fillOpacity: 0.25,
        })
          .bindTooltip(`${d.title} (${d.category})`)
          .addTo(layerRef.current);
      }
    }
  }, [cityName, latitude, longitude, detections, showHotspots]);

  return (
    <div className="relative w-full overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950">
      <div ref={elRef} className={`w-full ${heightClass} z-10`} />
      <div className="pointer-events-none absolute top-2.5 left-2.5 z-20 rounded-md bg-slate-950/80 border border-slate-700/80 px-2.5 py-1 text-[11px] font-mono text-emerald-300">
        Live GPS Pass · {cityName} ({latitude.toFixed(4)}° N, {longitude.toFixed(4)}° E)
      </div>
    </div>
  );
}
