import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Search, Layers, FileText, X, Building2, Flag, RotateCcw } from 'lucide-react';
import { apiFetch } from '../api';
import {
  City,
  DistrictInfo,
  FactoryRecord,
  SensorNode,
  StateInfo,
  VehicleRecord,
  WardDirectoryItem,
  WasteDetection,
} from '../types';

interface SmartWasteMapProps {
  cities: City[];
  initialSelectedDetection?: WasteDetection | null;
  initialStateId?: number | null;
  initialCategoryFilter?: string;
  onCreateReportFromDetection: (det: WasteDetection) => void;
  onOpenWardDirectory: (cityId: number) => void;
  onOpenReportGarbage: (prefill?: { cityId?: number; wardId?: number }) => void;
}

type MapTileMode = 'satellite' | 'hybrid' | 'terrain' | 'default';

const RISK_COLORS: Record<string, string> = {
  Low: '#10b981',
  Clean: '#10b981',
  Moderate: '#f59e0b',
  Critical: '#ef4444',
  Landfill: '#a855f7',
  Industrial: '#a855f7',
  Recyclable: '#3b82f6',
  Vehicle: '#3b82f6',
};

function makeSafePopup(title: string, subtitle: string, lines: Array<[string, string]>) {
  const el = document.createElement('div');
  el.style.minWidth = '220px';
  el.style.fontSize = '12px';
  el.style.lineHeight = '1.5';

  const t = document.createElement('div');
  t.style.fontWeight = '700';
  t.style.fontSize = '13px';
  t.style.marginBottom = '3px';
  t.textContent = title;
  el.appendChild(t);

  if (subtitle) {
    const sub = document.createElement('div');
    sub.style.opacity = '0.8';
    sub.style.marginBottom = '6px';
    sub.textContent = subtitle;
    el.appendChild(sub);
  }

  for (const [k, v] of lines) {
    const row = document.createElement('div');
    const b = document.createElement('strong');
    b.textContent = `${k} `;
    row.appendChild(b);
    row.appendChild(document.createTextNode(v));
    el.appendChild(row);
  }
  return el;
}

export function SmartWasteMap({
  cities,
  initialSelectedDetection,
  initialStateId,
  initialCategoryFilter = 'all',
  onCreateReportFromDetection,
  onOpenWardDirectory,
  onOpenReportGarbage,
}: SmartWasteMapProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const baseTileRef = useRef<L.TileLayer | null>(null);
  const labelTileRef = useRef<L.TileLayer | null>(null);
  const mainLayerRef = useRef<L.LayerGroup | null>(null);
  const heatLayerRef = useRef<L.LayerGroup | null>(null);

  const [states, setStates] = useState<StateInfo[]>([]);
  const [districts, setDistricts] = useState<DistrictInfo[]>([]);
  const [wards, setWards] = useState<WardDirectoryItem[]>([]);
  const [detections, setDetections] = useState<WasteDetection[]>([]);
  const [sensors, setSensors] = useState<SensorNode[]>([]);
  const [factories, setFactories] = useState<FactoryRecord[]>([]);
  const [vehicles, setVehicles] = useState<VehicleRecord[]>([]);

  const [stateFilter, setStateFilter] = useState<string>(initialStateId ? String(initialStateId) : 'all');
  const [districtFilter, setDistrictFilter] = useState<string>('all');
  const [cityFilter, setCityFilter] = useState<string>('all');
  const [wardFilter, setWardFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>(initialCategoryFilter);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [mapMode, setMapMode] = useState<MapTileMode>('satellite');

  const [showHeatmap, setShowHeatmap] = useState<boolean>(true);
  const [showSensors, setShowSensors] = useState<boolean>(true);
  const [showVehicles, setShowVehicles] = useState<boolean>(true);
  const [showFactories, setShowFactories] = useState<boolean>(true);

  const [selectedDetection, setSelectedDetection] = useState<WasteDetection | null>(
    initialSelectedDetection ?? null
  );
  const [selectedWard, setSelectedWard] = useState<WardDirectoryItem | null>(null);

  // Load States + Sensors + Factories + Vehicles once
  useEffect(() => {
    apiFetch<{ states: StateInfo[] }>('/api/india/states')
      .then((res) => setStates(res.states))
      .catch(() => {});
    apiFetch<{ sensors: SensorNode[] }>('/api/sensors')
      .then((res) => setSensors(res.sensors))
      .catch(() => {});
    apiFetch<{ factories: FactoryRecord[] }>('/api/factories')
      .then((res) => setFactories(res.factories))
      .catch(() => {});
    apiFetch<{ vehicles: VehicleRecord[] }>('/api/traffic-pollution')
      .then((res) => setVehicles(res.vehicles))
      .catch(() => {});
  }, []);

  // Load Cascading Hierarchy
  useEffect(() => {
    const params = new URLSearchParams();
    if (stateFilter !== 'all') params.set('stateId', stateFilter);
    if (districtFilter !== 'all') params.set('districtId', districtFilter);
    if (cityFilter !== 'all') params.set('cityId', cityFilter);
    apiFetch<{ districts: DistrictInfo[]; wards: WardDirectoryItem[] }>(`/api/india/hierarchy?${params.toString()}`)
      .then((res) => {
        setDistricts(res.districts);
        setWards(res.wards);
      })
      .catch(() => {});
  }, [stateFilter, districtFilter, cityFilter]);

  // Load Detections
  useEffect(() => {
    const params = new URLSearchParams();
    if (stateFilter !== 'all') params.set('stateId', stateFilter);
    if (districtFilter !== 'all') params.set('districtId', districtFilter);
    if (cityFilter !== 'all') params.set('cityId', cityFilter);
    if (wardFilter !== 'all') params.set('wardId', wardFilter);
    if (categoryFilter !== 'all') params.set('category', categoryFilter);
    if (searchQuery.trim()) params.set('search', searchQuery.trim());
    apiFetch<{ detections: WasteDetection[] }>(`/api/detections?${params.toString()}`)
      .then((res) => setDetections(res.detections))
      .catch(() => {});
  }, [stateFilter, districtFilter, cityFilter, wardFilter, categoryFilter, searchQuery]);

  // Initialize Map centered on India
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [22.5937, 78.9629],
      zoom: 5,
      zoomControl: true,
    });

    mainLayerRef.current = L.layerGroup().addTo(map);
    heatLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    if (initialSelectedDetection) {
      map.setView([initialSelectedDetection.latitude, initialSelectedDetection.longitude], 13);
    } else if (initialStateId && states.length) {
      const st = states.find((s) => s.id === initialStateId);
      if (st) map.setView([st.latitude, st.longitude], 7);
    }

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (initialSelectedDetection) {
      setSelectedDetection(initialSelectedDetection);
      setSelectedWard(null);
      map.flyTo([initialSelectedDetection.latitude, initialSelectedDetection.longitude], 13, { duration: 0.7 });
    }
  }, [initialSelectedDetection]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !initialStateId || !states.length) return;
    const st = states.find((s) => s.id === initialStateId);
    if (st) {
      setStateFilter(String(initialStateId));
      map.flyTo([st.latitude, st.longitude], 7, { duration: 0.7 });
    }
  }, [initialStateId, states]);

  // Tile Mode Switcher
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (baseTileRef.current) map.removeLayer(baseTileRef.current);
    if (labelTileRef.current) {
      map.removeLayer(labelTileRef.current);
      labelTileRef.current = null;
    }

    if (mapMode === 'satellite' || mapMode === 'hybrid') {
      baseTileRef.current = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        { attribution: 'Imagery © Esri, Sentinel-2', maxZoom: 19 }
      ).addTo(map);
      if (mapMode === 'hybrid') {
        labelTileRef.current = L.tileLayer(
          'https://{s}.basemaps.cartocdn.com/light_only_labels/{z}/{x}/{y}{r}.png',
          { attribution: 'Labels © CARTO', maxZoom: 19 }
        ).addTo(map);
      }
    } else if (mapMode === 'terrain') {
      baseTileRef.current = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
        { attribution: 'Terrain © Esri Topo', maxZoom: 19 }
      ).addTo(map);
    } else {
      baseTileRef.current = L.tileLayer(
        'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png',
        { attribution: '© OpenStreetMap © CARTO', maxZoom: 19 }
      ).addTo(map);
    }
  }, [mapMode]);

  // Render Pan-India Markers + Hierarchy Drill-Down
  useEffect(() => {
    const layer = mainLayerRef.current;
    const heatLayer = heatLayerRef.current;
    const map = mapRef.current;
    if (!layer || !heatLayer || !map) return;

    layer.clearLayers();
    heatLayer.clearLayers();

    // When viewing All India and no city/search filter active, render clickable State Hubs for all 36 States & UTs
    if (stateFilter === 'all' && cityFilter === 'all' && !searchQuery.trim()) {
      for (const st of states) {
        const isCritical = (st.critical_count ?? 0) > 0;
        const fill = isCritical ? '#ef4444' : '#f59e0b';
        const marker = L.circleMarker([st.latitude, st.longitude], {
          radius: isCritical ? 9 : 7,
          color: '#ffffff',
          weight: 1.5,
          fillColor: fill,
          fillOpacity: 0.85,
        });
        marker.bindPopup(
          makeSafePopup(st.name, `${st.type} · Capital: ${st.capital}`, [
            ['Districts:', String(st.district_count ?? 1)],
            ['Cities:', String(st.city_count ?? 1)],
            ['Wards:', String(st.ward_count ?? 2)],
            ['Critical Hotspots:', String(st.critical_count ?? 0)],
          ])
        );
        marker.on('click', () => {
          handleStateSelect(String(st.id));
        });
        marker.addTo(layer);
      }
    }

    // Render Waste Detections (RED / YELLOW / GREEN / PURPLE / BLUE)
    for (const det of detections) {
      const color = RISK_COLORS[det.risk_level] || '#10b981';
      if (showHeatmap && (det.risk_level === 'Critical' || det.risk_level === 'Moderate' || det.risk_level === 'Landfill')) {
        L.circle([det.latitude, det.longitude], {
          radius: det.risk_level === 'Critical' ? 3200 : 2100,
          stroke: false,
          fillColor: color,
          fillOpacity: 0.16,
        }).addTo(heatLayer);
      }

      const marker = L.circleMarker([det.latitude, det.longitude], {
        radius: det.risk_level === 'Critical' ? 10 : 8,
        color: '#ffffff',
        weight: 2,
        fillColor: color,
        fillOpacity: 0.92,
      });

      marker.bindPopup(
        makeSafePopup(det.title, `${det.city_name || ''}, ${det.city_state || ''}`, [
          ['Category:', det.category],
          ['Severity:', det.risk_level],
          ['Affected Area:', `${Number(det.affected_area_sqm).toLocaleString()} m²`],
          ['Origin:', det.data_origin || (det.is_simulated ? 'Demo Simulation' : 'Gemini AI')],
          ['Coords:', `${det.latitude.toFixed(4)}° N, ${det.longitude.toFixed(4)}° E`],
        ])
      );
      marker.on('click', () => {
        setSelectedWard(null);
        setSelectedDetection(det);
      });
      marker.addTo(layer);
    }

    // Render Wards when a City is selected
    if (cityFilter !== 'all') {
      for (const w of wards) {
        const wColor =
          w.cleanliness_status === 'Critical'
            ? '#ef4444'
            : w.cleanliness_status === 'Moderate'
            ? '#f59e0b'
            : '#10b981';
        const circle = L.circle([w.latitude, w.longitude], {
          radius: w.boundary_radius_m || 850,
          color: wColor,
          weight: 2,
          dashArray: '5 4',
          fillColor: wColor,
          fillOpacity: 0.14,
        });
        circle.bindPopup(
          makeSafePopup(`${w.ward_number}: ${w.ward_name}`, w.municipal_body_name || w.city_name || '', [
            ['Cleanliness:', w.cleanliness_status],
            ['Helpline:', w.helpline_number],
            ['Inspector:', w.sanitation_inspector_name],
          ])
        );
        circle.on('click', () => {
          setSelectedDetection(null);
          setSelectedWard(w);
        });
        circle.addTo(layer);
      }
    }

    // Render Industrial Factories (PURPLE)
    if (showFactories) {
      const scopedFactories = factories.filter(
        (f) =>
          (stateFilter === 'all' || String(f.state_id) === stateFilter) &&
          (cityFilter === 'all' || String(f.city_id) === cityFilter)
      );
      for (const f of scopedFactories) {
        const fCircle = L.circle([f.latitude, f.longitude], {
          radius: f.boundary_radius_m || 450,
          color: '#a855f7',
          weight: 2,
          fillColor: '#a855f7',
          fillOpacity: 0.22,
        });
        fCircle.bindPopup(
          makeSafePopup(f.name, `${f.city_name}, ${f.state_name}`, [
            ['Industry:', f.industry_type],
            ['Daily Waste:', `${f.daily_waste_tons} tons (${f.data_origin})`],
            ['Risk:', f.environmental_risk],
          ])
        );
        fCircle.addTo(layer);
      }
    }

    // Render IoT Sensors
    if (showSensors) {
      const scopedSensors = sensors.filter((s) => cityFilter === 'all' || String(s.city_id) === cityFilter);
      for (const s of scopedSensors) {
        const sColor = RISK_COLORS[s.severity] || '#10b981';
        L.circleMarker([s.latitude, s.longitude], {
          radius: 5.5,
          color: '#0f172a',
          weight: 1.5,
          fillColor: sColor,
          fillOpacity: 0.95,
        })
          .bindPopup(
            makeSafePopup(`Sensor ${s.sensor_code}`, `${s.city_name}, ${s.state_name}`, [
              ['Category:', s.waste_category],
              ['Severity:', s.severity],
              ['Est. Qty:', `${s.estimated_qty_tons} tons`],
              ['Mode:', s.is_demo ? 'Demo Sensor Feed' : 'Live IoT Hardware'],
            ])
          )
          .addTo(layer);
      }
    }

    // Render Active Collection Vehicles (BLUE)
    if (showVehicles) {
      const scopedVehicles = vehicles.filter((v) => cityFilter === 'all' || String(v.city_id) === cityFilter);
      for (const v of scopedVehicles) {
        L.circleMarker([v.latitude, v.longitude], {
          radius: 6,
          color: '#ffffff',
          weight: 1.5,
          fillColor: '#3b82f6',
          fillOpacity: 0.95,
        })
          .bindPopup(
            makeSafePopup(`Vehicle ${v.vehicle_number}`, `${v.city_name}, ${v.state_name}`, [
              ['Status:', v.status],
              ['Team:', v.team_name],
              ['Route:', v.route_label],
              ['Load:', `${v.load_pct}%`],
            ])
          )
          .addTo(layer);
      }
    }
  }, [
    states,
    detections,
    wards,
    factories,
    sensors,
    vehicles,
    stateFilter,
    cityFilter,
    searchQuery,
    showHeatmap,
    showFactories,
    showSensors,
    showVehicles,
  ]);

  const handleStateSelect = (val: string) => {
    setStateFilter(val);
    setDistrictFilter('all');
    setCityFilter('all');
    setWardFilter('all');
    setSelectedWard(null);
    const map = mapRef.current;
    if (!map) return;
    if (val === 'all') {
      map.flyTo([22.5937, 78.9629], 5, { duration: 0.8 });
      return;
    }
    const st = states.find((s) => String(s.id) === val);
    if (st) {
      map.flyTo([st.latitude, st.longitude], 7, { duration: 0.8 });
    }
  };

  const handleDistrictSelect = (val: string) => {
    setDistrictFilter(val);
    setCityFilter('all');
    setWardFilter('all');
    const map = mapRef.current;
    if (!map || val === 'all') return;
    const d = districts.find((x) => String(x.id) === val);
    if (d) map.flyTo([d.latitude, d.longitude], 10, { duration: 0.8 });
  };

  const handleCitySelect = (val: string) => {
    setCityFilter(val);
    setWardFilter('all');
    setSelectedWard(null);
    const map = mapRef.current;
    if (!map || val === 'all') return;
    const c = cities.find((x) => String(x.id) === val);
    if (c) map.flyTo([c.latitude, c.longitude], 12, { duration: 0.8 });
  };

  const handleWardSelect = (val: string) => {
    setWardFilter(val);
    const map = mapRef.current;
    if (val === 'all') {
      setSelectedWard(null);
      return;
    }
    const w = wards.find((x) => String(x.id) === val);
    if (w) {
      setSelectedWard(w);
      setSelectedDetection(null);
      map?.flyTo([w.latitude, w.longitude], 14, { duration: 0.8 });
    }
  };

  const resetToIndia = () => {
    setStateFilter('all');
    setDistrictFilter('all');
    setCityFilter('all');
    setWardFilter('all');
    setCategoryFilter('all');
    setSearchQuery('');
    setSelectedDetection(null);
    setSelectedWard(null);
    mapRef.current?.flyTo([22.5937, 78.9629], 5, { duration: 0.8 });
  };

  const filteredCities = cities.filter(
    (c) =>
      (stateFilter === 'all' || String(c.state_id) === stateFilter) &&
      (districtFilter === 'all' || String(c.district_id) === districtFilter)
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
            INDIA NATIONAL WASTE INTELLIGENCE MAP
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Click any State, District, City, Municipal Body, or Ward to zoom and inspect live waste hotspots, vehicles, factories, and official contacts.
          </p>
        </div>
        <button
          type="button"
          onClick={resetToIndia}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 self-start whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Full India View</span>
        </button>
      </div>

      {/* Hierarchical Drill-Down & Search Bar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search location..."
              className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
            />
          </div>

          <select
            value={stateFilter}
            onChange={(e) => handleStateSelect(e.target.value)}
            aria-label="Select State or Union Territory"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
          >
            <option value="all">All 36 States &amp; UTs</option>
            {states.map((s) => (
              <option key={s.id} value={String(s.id)}>
                {s.name} ({s.type === 'Union Territory' ? 'UT' : s.code})
              </option>
            ))}
          </select>

          <select
            value={districtFilter}
            onChange={(e) => handleDistrictSelect(e.target.value)}
            aria-label="Select District"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
          >
            <option value="all">All Districts ({districts.length})</option>
            {districts.map((d) => (
              <option key={d.id} value={String(d.id)}>
                {d.name}
              </option>
            ))}
          </select>

          <select
            value={cityFilter}
            onChange={(e) => handleCitySelect(e.target.value)}
            aria-label="Select City or Municipal Body"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
          >
            <option value="all">All Cities / Bodies ({filteredCities.length})</option>
            {filteredCities.map((c) => (
              <option key={c.id} value={String(c.id)}>
                {c.name} ({c.body_type || 'MC'})
              </option>
            ))}
          </select>

          <select
            value={wardFilter}
            onChange={(e) => handleWardSelect(e.target.value)}
            disabled={cityFilter === 'all'}
            aria-label="Select Ward"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-50"
          >
            <option value="all">{cityFilter === 'all' ? 'Select City for Wards' : `All Wards (${wards.length})`}</option>
            {wards.map((w) => (
              <option key={w.id} value={String(w.id)}>
                {w.ward_number} · {w.ward_name}
              </option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by waste category"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
          >
            <option value="all">All Waste Categories</option>
            <option value="Plastic Waste">Plastic Waste</option>
            <option value="Solid Waste">Solid Waste</option>
            <option value="Industrial Waste">Industrial Waste</option>
            <option value="Landfill Areas">Landfill Areas</option>
            <option value="Construction Waste">Construction Waste</option>
            <option value="Open Garbage Dumps">Open Garbage Dumps</option>
            <option value="Mixed Waste">Mixed Waste</option>
          </select>
        </div>

        {/* Map View Mode + Layer Toggles */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            {(['satellite', 'hybrid', 'terrain', 'default'] as MapTileMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setMapMode(mode)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md capitalize transition-colors ${
                  mapMode === mode
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {mode === 'satellite' && <Layers className="w-3 h-3" />}
                <span>{mode}</span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-300">
              <input type="checkbox" checked={showHeatmap} onChange={(e) => setShowHeatmap(e.target.checked)} className="accent-rose-500" />
              <span>Hotspot Heatmap</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-300">
              <input type="checkbox" checked={showSensors} onChange={(e) => setShowSensors(e.target.checked)} className="accent-emerald-500" />
              <span>IoT Sensors</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-300">
              <input type="checkbox" checked={showFactories} onChange={(e) => setShowFactories(e.target.checked)} className="accent-purple-500" />
              <span>Factories</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-300">
              <input type="checkbox" checked={showVehicles} onChange={(e) => setShowVehicles(e.target.checked)} className="accent-blue-500" />
              <span>Vehicles</span>
            </label>
          </div>
        </div>
      </div>

      {/* Color Indicator Legend (§2) */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-600 dark:text-slate-300 px-1">
        <span className="inline-flex items-center gap-2">
          <span className="w-3 h-3 rounded-full bg-rose-500 inline-block border border-white/60" />
          RED: Critical Garbage (Immediate Cleaning)
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-3 h-3 rounded-full bg-amber-500 inline-block border border-white/60" />
          YELLOW: Moderate Garbage (Cleaning Soon)
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-3 h-3 rounded-full bg-emerald-500 inline-block border border-white/60" />
          GREEN: Clean Area
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-3 h-3 rounded-full bg-purple-500 inline-block border border-white/60" />
          PURPLE: Industrial Waste / Factories
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-3 h-3 rounded-full bg-blue-500 inline-block border border-white/60" />
          BLUE: Active Collection Vehicles
        </span>
      </div>

      {/* Full-Screen Map Viewport + Ward/Detection Inspection Drawer */}
      <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950">
        <div ref={mapContainerRef} className="w-full h-[600px] lg:h-[680px]" />

        {selectedWard && (
          <div className="absolute top-4 right-4 z-[400] w-84 max-w-[calc(100%-2rem)] rounded-xl border border-slate-700 bg-[#0B1220]/95 backdrop-blur-md text-slate-100 p-4 shadow-2xl space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-mono text-emerald-400">
                  {selectedWard.ward_number} · {selectedWard.cleanliness_status}
                </div>
                <h3 className="text-sm font-semibold text-white mt-0.5">{selectedWard.ward_name}</h3>
                <p className="text-[11px] text-slate-400">{selectedWard.municipal_body_name}</p>
              </div>
              <button onClick={() => setSelectedWard(null)} className="p-1 rounded text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="border-y border-slate-800 py-2.5 space-y-1.5 text-xs">
              <div><span className="text-slate-400">Sanitation Inspector:</span> {selectedWard.sanitation_inspector_name}</div>
              <div><span className="text-slate-400">Ward Councillor:</span> {selectedWard.councillor_name}</div>
              <div><span className="text-slate-400">Official Helpline:</span> <span className="font-mono text-cyan-400">{selectedWard.helpline_number}</span></div>
              <div><span className="text-slate-400">Office:</span> {selectedWard.office_address}</div>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => onOpenWardDirectory(selectedWard.city_id)}
                className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-2 text-xs font-semibold text-white"
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>Full Ward Directory</span>
              </button>
              <button
                onClick={() => onOpenReportGarbage({ cityId: selectedWard.city_id, wardId: selectedWard.id })}
                className="inline-flex items-center justify-center gap-1 rounded-lg bg-rose-600 hover:bg-rose-500 px-3 py-2 text-xs font-semibold text-white"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>Report</span>
              </button>
            </div>
          </div>
        )}

        {selectedDetection && !selectedWard && (
          <div className="absolute top-4 right-4 z-[400] w-80 max-w-[calc(100%-2rem)] rounded-xl border border-slate-700 bg-[#0B1220]/95 backdrop-blur-md text-slate-100 p-4 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-mono text-emerald-400">
                  {selectedDetection.city_name}, {selectedDetection.city_state} · {selectedDetection.risk_level}
                </div>
                <h3 className="text-sm font-semibold text-white mt-0.5 leading-snug">{selectedDetection.title}</h3>
              </div>
              <button onClick={() => setSelectedDetection(null)} className="p-1 rounded text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 text-xs border-y border-slate-800 py-3">
              <div>
                <div className="text-slate-400">Category</div>
                <div className="font-medium text-white mt-0.5">{selectedDetection.category}</div>
              </div>
              <div>
                <div className="text-slate-400">Affected Area</div>
                <div className="font-mono tabular-nums text-white mt-0.5">
                  {Number(selectedDetection.affected_area_sqm).toLocaleString()} m²
                </div>
              </div>
              <div>
                <div className="text-slate-400">Confidence</div>
                <div className="font-mono tabular-nums text-emerald-400 mt-0.5">
                  {selectedDetection.confidence_score.toFixed(1)}%
                </div>
              </div>
              <div>
                <div className="text-slate-400">Origin</div>
                <div className="text-slate-200 mt-0.5">{selectedDetection.data_origin || 'Demo Simulation'}</div>
              </div>
            </div>
            {selectedDetection.notes && (
              <p className="mt-2.5 text-xs text-slate-300 leading-relaxed">{selectedDetection.notes}</p>
            )}
            <div className="mt-3 flex gap-2">
              <button
                onClick={() => onCreateReportFromDetection(selectedDetection)}
                className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-2 text-xs font-semibold text-white"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Report</span>
              </button>
              <button
                onClick={() => onOpenWardDirectory(selectedDetection.city_id)}
                className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-slate-600 hover:bg-slate-800 px-3 py-2 text-xs font-medium text-white"
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>Municipal Contact</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
