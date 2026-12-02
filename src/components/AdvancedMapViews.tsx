import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Info } from 'lucide-react';
import { apiFetch } from '../api';
import {
  AirTrafficRecord,
  City,
  FactoryRecord,
  StateInfo,
  VehicleRecord,
  WasteDetection,
} from '../types';

type AdvancedMode = 'default' | 'satellite' | 'hybrid' | 'terrain' | '3d' | 'street';

export function AdvancedMapViews() {
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const overlayTileRef = useRef<L.TileLayer | null>(null);
  const dataLayerRef = useRef<L.LayerGroup | null>(null);

  const [viewMode, setViewMode] = useState<AdvancedMode>('satellite');
  const [selectedCityId, setSelectedCityId] = useState<string>('all');
  const [states, setStates] = useState<StateInfo[]>([]);
  const [cities, setCities] = useState<City[]>([]);
  const [detections, setDetections] = useState<WasteDetection[]>([]);
  const [factories, setFactories] = useState<FactoryRecord[]>([]);
  const [vehicles, setVehicles] = useState<VehicleRecord[]>([]);
  const [traffic, setTraffic] = useState<AirTrafficRecord[]>([]);

  const [layers, setLayers] = useState({
    states: true,
    cities: true,
    hotspots: true,
    factories: true,
    vehicles: true,
    traffic: true,
  });

  useEffect(() => {
    apiFetch<{ states: StateInfo[] }>('/api/india/states').then((r) => setStates(r.states)).catch(() => {});
    apiFetch<{ cities: City[] }>('/api/cities').then((r) => setCities(r.cities)).catch(() => {});
    apiFetch<{ detections: WasteDetection[] }>('/api/detections').then((r) => setDetections(r.detections)).catch(() => {});
    apiFetch<{ factories: FactoryRecord[] }>('/api/factories').then((r) => setFactories(r.factories)).catch(() => {});
    apiFetch<{ vehicles: VehicleRecord[]; airTraffic: AirTrafficRecord[] }>('/api/traffic-pollution')
      .then((r) => {
        setVehicles(r.vehicles);
        setTraffic(r.airTraffic);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;
    const map = L.map(mapElRef.current, { center: [22.5937, 78.9629], zoom: 5 });
    dataLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileRef.current) map.removeLayer(tileRef.current);
    if (overlayTileRef.current) {
      map.removeLayer(overlayTileRef.current);
      overlayTileRef.current = null;
    }

    if (viewMode === 'satellite' || viewMode === 'hybrid' || viewMode === '3d') {
      tileRef.current = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        { attribution: 'Imagery © Esri', maxZoom: 19 }
      ).addTo(map);
      if (viewMode === 'hybrid') {
        overlayTileRef.current = L.tileLayer(
          'https://{s}.basemaps.cartocdn.com/light_only_labels/{z}/{x}/{y}{r}.png',
          { attribution: '© CARTO', maxZoom: 19 }
        ).addTo(map);
      }
    } else if (viewMode === 'terrain') {
      tileRef.current = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
        { attribution: 'Topo © Esri', maxZoom: 19 }
      ).addTo(map);
    } else {
      tileRef.current = L.tileLayer(
        'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png',
        { attribution: '© OpenStreetMap © CARTO', maxZoom: 19 }
      ).addTo(map);
    }
  }, [viewMode]);

  useEffect(() => {
    const group = dataLayerRef.current;
    if (!group) return;
    group.clearLayers();

    if (layers.states) {
      for (const s of states) {
        L.circle([s.latitude, s.longitude], {
          radius: 55000,
          color: '#06b6d4',
          weight: 1,
          dashArray: '4 4',
          fillOpacity: 0.04,
        }).addTo(group);
      }
    }

    if (layers.cities) {
      for (const c of cities) {
        L.circle([c.latitude, c.longitude], {
          radius: 7500,
          color: '#10b981',
          weight: 1.5,
          fillOpacity: 0.07,
        }).addTo(group);
      }
    }

    if (layers.hotspots) {
      for (const d of detections) {
        const col = d.risk_level === 'Critical' ? '#ef4444' : d.risk_level === 'Moderate' ? '#f59e0b' : '#10b981';
        L.circleMarker([d.latitude, d.longitude], {
          radius: 7,
          color: '#fff',
          weight: 1.5,
          fillColor: col,
          fillOpacity: 0.9,
        }).addTo(group);
      }
    }

    if (layers.factories) {
      for (const f of factories) {
        L.circle([f.latitude, f.longitude], {
          radius: f.boundary_radius_m || 500,
          color: '#a855f7',
          weight: 2,
          fillColor: '#a855f7',
          fillOpacity: 0.25,
        }).addTo(group);
      }
    }

    if (layers.vehicles) {
      for (const v of vehicles) {
        L.circleMarker([v.latitude, v.longitude], {
          radius: 5.5,
          color: '#fff',
          weight: 1.5,
          fillColor: '#3b82f6',
          fillOpacity: 0.95,
        }).addTo(group);
      }
    }

    if (layers.traffic) {
      for (const t of traffic) {
        if (t.congestion_level === 'Severe' || t.congestion_level === 'High') {
          L.circle([t.latitude, t.longitude], {
            radius: 1400,
            color: '#f97316',
            weight: 1.5,
            fillColor: '#f97316',
            fillOpacity: 0.18,
          }).addTo(group);
        }
      }
    }
  }, [layers, states, cities, detections, factories, vehicles, traffic]);

  const handleCityFocus = (idStr: string) => {
    setSelectedCityId(idStr);
    const map = mapRef.current;
    if (!map) return;
    if (idStr === 'all') {
      map.flyTo([22.5937, 78.9629], 5, { duration: 0.8 });
      return;
    }
    const c = cities.find((x) => String(x.id) === idStr);
    if (c) map.flyTo([c.latitude, c.longitude], 12, { duration: 0.8 });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
            Advanced Map Views
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Switch between Default, Satellite, Hybrid, Terrain, 3D Tilt Perspective, and Street inspection modes across India.
          </p>
        </div>

        <select
          value={selectedCityId}
          onChange={(e) => handleCityFocus(e.target.value)}
          aria-label="Jump to supported city"
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white self-start"
        >
          <option value="all">All India Overview</option>
          {cities.map((c) => (
            <option key={c.id} value={String(c.id)}>
              {c.name}, {c.state}
            </option>
          ))}
        </select>
      </div>

      {/* 6 View Modes + Layer Controls */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          {(
            [
              ['default', '1. Default View'],
              ['satellite', '2. Satellite View'],
              ['hybrid', '3. Hybrid View'],
              ['terrain', '4. Terrain View'],
              ['3d', '5. 3D Tilt View'],
              ['street', '6. Street View'],
            ] as Array<[AdvancedMode, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setViewMode(id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                viewMode === id
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          {(
            [
              ['states', 'State Boundaries'],
              ['cities', 'City Boundaries'],
              ['hotspots', 'Hotspots'],
              ['factories', 'Factories'],
              ['vehicles', 'Vehicles'],
              ['traffic', 'Traffic/AQI Zones'],
            ] as Array<[keyof typeof layers, string]>
          ).map(([key, label]) => (
            <label key={key} className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={layers[key]}
                onChange={(e) => setLayers((prev) => ({ ...prev, [key]: e.target.checked }))}
                className="accent-emerald-500"
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </div>

      {viewMode === 'street' && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2.5">
          <Info className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <strong>Street View Provider Notice:</strong> Interactive 360° panoramic Street View requires a configured Google Maps API key. Showing high-detail OpenStreetMap / CARTO street-level vector map for the selected Indian coordinates.
          </div>
        </div>
      )}

      {viewMode === '3d' && (
        <div className="rounded-xl border border-cyan-500/40 bg-cyan-500/10 p-4 text-xs text-cyan-800 dark:text-cyan-200 flex items-start gap-2.5">
          <Info className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <strong>3D Perspective View:</strong> Tilted orbital satellite perspective enabled via viewport transform. Full 3D building extrusion requires WebGL vector tileset credentials.
          </div>
        </div>
      )}

      <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950" style={{ perspective: '1200px' }}>
        <div
          style={
            viewMode === '3d'
              ? { transform: 'rotateX(26deg) scale(1.06)', transformOrigin: 'center bottom', transition: 'transform 300ms ease' }
              : { transition: 'transform 300ms ease' }
          }
        >
          <div ref={mapElRef} className="w-full h-[600px]" />
        </div>
      </div>
    </div>
  );
}
