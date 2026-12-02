import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Radio, Plus, ShieldCheck } from 'lucide-react';
import { apiFetch } from '../api';
import { AuthUser, City, SensorNode, StateInfo } from '../types';

interface SensorsRadarViewProps {
  cities: City[];
  user: AuthUser | null;
  onRequireAuth: () => void;
  notify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const SEVERITY_COLORS: Record<string, string> = {
  Critical: '#ef4444',
  Moderate: '#f59e0b',
  Clean: '#10b981',
  Industrial: '#a855f7',
  Vehicle: '#3b82f6',
};

function makeSensorPopup(sensor: SensorNode) {
  const wrap = document.createElement('div');
  wrap.style.minWidth = '210px';
  wrap.style.fontSize = '12px';
  wrap.style.lineHeight = '1.5';

  const title = document.createElement('div');
  title.style.fontWeight = '700';
  title.textContent = `${sensor.sensor_code} · ${sensor.severity}`;
  wrap.appendChild(title);

  const sub = document.createElement('div');
  sub.style.opacity = '0.8';
  sub.style.marginBottom = '4px';
  sub.textContent = `${sensor.city_name}, ${sensor.state_name}`;
  wrap.appendChild(sub);

  const rows: Array<[string, string]> = [
    ['Category', sensor.waste_category],
    ['Est. Volume', `${sensor.estimated_qty_tons} tons`],
    ['Health', sensor.sensor_health],
    ['Origin', sensor.is_demo ? 'Demo IoT Telemetry' : 'Live Ingested Ping'],
    ['Updated', sensor.detected_at],
  ];
  for (const [k, v] of rows) {
    const row = document.createElement('div');
    const b = document.createElement('strong');
    b.textContent = `${k}: `;
    row.appendChild(b);
    row.appendChild(document.createTextNode(v));
    wrap.appendChild(row);
  }
  return wrap;
}

export function SensorsRadarView({ cities, user, onRequireAuth, notify }: SensorsRadarViewProps) {
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  const [states, setStates] = useState<StateInfo[]>([]);
  const [sensors, setSensors] = useState<SensorNode[]>([]);
  const [stateFilter, setStateFilter] = useState('all');
  const [severityFilter, setSeverityFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  const [showIngest, setShowIngest] = useState(false);
  const [sensorCode, setSensorCode] = useState('');
  const [ingestCityId, setIngestCityId] = useState<number>(cities[0]?.id || 1);
  const [ingestCategory, setIngestCategory] = useState('Open Garbage Dumps');
  const [ingestSeverity, setIngestSeverity] = useState<'Critical' | 'Moderate' | 'Clean' | 'Industrial' | 'Vehicle'>('Moderate');
  const [ingestTons, setIngestTons] = useState('3.2');
  const [ingesting, setIngesting] = useState(false);

  useEffect(() => {
    apiFetch<{ states: StateInfo[] }>('/api/india/states').then((r) => setStates(r.states)).catch(() => {});
  }, []);

  const loadSensors = () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (stateFilter !== 'all') params.set('stateId', stateFilter);
    if (severityFilter !== 'all') params.set('severity', severityFilter);
    apiFetch<{ sensors: SensorNode[] }>(`/api/sensors?${params.toString()}`)
      .then((res) => setSensors(res.sensors))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadSensors();
  }, [stateFilter, severityFilter]);

  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;
    const map = L.map(mapElRef.current, { center: [22.5937, 78.9629], zoom: 5 });
    L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      { maxZoom: 18, attribution: 'Esri World Imagery' }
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
    if (!layerRef.current || !mapRef.current) return;
    layerRef.current.clearLayers();
    for (const s of sensors) {
      const color = SEVERITY_COLORS[s.severity] || '#f59e0b';
      const marker = L.circleMarker([s.latitude, s.longitude], {
        radius: s.severity === 'Critical' ? 9 : 7,
        color: '#ffffff',
        weight: 1.5,
        fillColor: color,
        fillOpacity: 0.9,
      });
      marker.bindPopup(makeSensorPopup(s));
      marker.addTo(layerRef.current);

      L.circle([s.latitude, s.longitude], {
        radius: 1400,
        color,
        weight: 1,
        opacity: 0.45,
        fillOpacity: 0.1,
      }).addTo(layerRef.current);
    }

    if (sensors.length > 0 && stateFilter !== 'all') {
      mapRef.current.setView([sensors[0].latitude, sensors[0].longitude], 8);
    } else if (stateFilter === 'all') {
      mapRef.current.setView([22.5937, 78.9629], 5);
    }
  }, [sensors, stateFilter]);

  const handleIngest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || user.role === 'Environmental Researcher') {
      onRequireAuth();
      notify('Sign in as National Admin, State Admin, or Municipal Authority to ingest IoT pings.', 'info');
      return;
    }
    const city = cities.find((c) => c.id === ingestCityId);
    if (!city) return;

    setIngesting(true);
    try {
      await apiFetch('/api/sensors/ingest', {
        method: 'POST',
        body: JSON.stringify({
          sensorCode: sensorCode.trim(),
          cityId: ingestCityId,
          latitude: Number((city.latitude + (Math.random() - 0.5) * 0.03).toFixed(5)),
          longitude: Number((city.longitude + (Math.random() - 0.5) * 0.03).toFixed(5)),
          wasteCategory: ingestCategory,
          severity: ingestSeverity,
          estimatedQtyTons: Number(ingestTons),
        }),
      });
      notify(`IoT ping ingested for ${sensorCode.trim()}.`, 'success');
      setSensorCode('');
      setShowIngest(false);
      loadSensors();
    } catch (err: any) {
      notify(err.message || 'Failed to ingest sensor telemetry.', 'error');
    } finally {
      setIngesting(false);
    }
  };

  const criticalCount = sensors.filter((s) => s.severity === 'Critical').length;
  const liveCount = sensors.filter((s) => s.is_demo === 0).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
            National Radar &amp; IoT Sensor Detection
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Live and simulated ultrasonic bin-fill, leachate, and perimeter radar telemetry across Indian wards.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowIngest((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-semibold text-white transition-colors self-start whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Ingest Sensor Ping</span>
        </button>
      </div>

      {/* Filters & KPI Strip */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-4">
        <div className="md:col-span-3">
          <label className="block text-[11px] font-mono uppercase text-slate-500 mb-1">State / UT Scope</label>
          <select
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
          >
            <option value="all">All 36 States &amp; UTs</option>
            {states.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3">
          <label className="block text-[11px] font-mono uppercase text-slate-500 mb-1">Severity Tier</label>
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
          >
            <option value="all">All Severities</option>
            <option value="Critical">Critical (RED)</option>
            <option value="Moderate">Moderate (YELLOW)</option>
            <option value="Clean">Clean (GREEN)</option>
            <option value="Industrial">Industrial (PURPLE)</option>
            <option value="Vehicle">Vehicle Node (BLUE)</option>
          </select>
        </div>

        <div className="md:col-span-6 grid grid-cols-3 gap-3 text-xs">
          <div className="rounded-lg bg-slate-50 dark:bg-slate-900/70 p-3">
            <div className="text-slate-500 dark:text-slate-400">Active Nodes</div>
            <div className="text-lg font-display font-bold tabular-nums text-slate-900 dark:text-white">
              {sensors.length}
            </div>
          </div>
          <div className="rounded-lg bg-slate-50 dark:bg-slate-900/70 p-3">
            <div className="text-slate-500 dark:text-slate-400">Critical Pings</div>
            <div className="text-lg font-display font-bold tabular-nums text-rose-500">
              {criticalCount}
            </div>
          </div>
          <div className="rounded-lg bg-slate-50 dark:bg-slate-900/70 p-3">
            <div className="text-slate-500 dark:text-slate-400">Live Ingested</div>
            <div className="text-lg font-display font-bold tabular-nums text-emerald-500">
              {liveCount}
            </div>
          </div>
        </div>
      </div>

      {showIngest && (
        <form
          onSubmit={handleIngest}
          className="rounded-xl border border-emerald-500/40 bg-white dark:bg-[#0D1526] p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
        >
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Sensor Code</label>
            <input
              required
              value={sensorCode}
              onChange={(e) => setSensorCode(e.target.value)}
              placeholder="IND-IOT-901"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">City</label>
            <select
              value={ingestCityId}
              onChange={(e) => setIngestCityId(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
            >
              {cities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}, {c.state}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Category</label>
            <select
              value={ingestCategory}
              onChange={(e) => setIngestCategory(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
            >
              <option value="Open Garbage Dumps">Open Garbage Dumps</option>
              <option value="Plastic Waste">Plastic Waste</option>
              <option value="Solid Waste">Solid Waste</option>
              <option value="Industrial Waste">Industrial Waste</option>
              <option value="Landfill Areas">Landfill Areas</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Severity</label>
            <select
              value={ingestSeverity}
              onChange={(e) => setIngestSeverity(e.target.value as any)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
            >
              <option value="Critical">Critical</option>
              <option value="Moderate">Moderate</option>
              <option value="Clean">Clean</option>
              <option value="Industrial">Industrial</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Est. Tons</label>
            <input
              type="number"
              step="0.1"
              required
              value={ingestTons}
              onChange={(e) => setIngestTons(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
            />
          </div>
          <button
            type="submit"
            disabled={ingesting}
            className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-semibold text-white transition-colors"
          >
            {ingesting ? 'Sending...' : 'Push Telemetry'}
          </button>
        </form>
      )}

      {/* Radar Visualizer + Geo Sensor Map */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Radio className="w-4 h-4 text-emerald-500" />
                <span>Orbital Radar Sweep</span>
              </h2>
              <span className="text-[11px] font-mono text-emerald-500">PAN-INDIA</span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Synthetic aperture radar &amp; IoT ultrasonic anomaly footprint plot.
            </p>
          </div>

          <div className="my-5 flex items-center justify-center">
            <svg viewBox="0 0 240 240" className="w-56 h-56">
              <circle cx="120" cy="120" r="108" fill="#060B16" stroke="#1e293b" strokeWidth="1.5" />
              <circle cx="120" cy="120" r="76" fill="none" stroke="#1e293b" strokeDasharray="3 3" />
              <circle cx="120" cy="120" r="44" fill="none" stroke="#1e293b" strokeDasharray="3 3" />
              <line x1="12" y1="120" x2="228" y2="120" stroke="#1e293b" strokeWidth="1" />
              <line x1="120" y1="12" x2="120" y2="228" stroke="#1e293b" strokeWidth="1" />
              <path
                d="M120,120 L120,12 A108,108 0 0,1 212,66 Z"
                fill="rgba(16,185,129,0.18)"
              >
                <animateTransform
                  attributeName="transform"
                  type="rotate"
                  from="0 120 120"
                  to="360 120 120"
                  dur="7s"
                  repeatCount="indefinite"
                />
              </path>
              {sensors.slice(0, 18).map((s, idx) => {
                const angle = (idx * 137.5 * Math.PI) / 180;
                const radius = 26 + ((idx * 17) % 72);
                const x = 120 + Math.cos(angle) * radius;
                const y = 120 + Math.sin(angle) * radius;
                return (
                  <circle
                    key={s.id}
                    cx={x}
                    cy={y}
                    r={s.severity === 'Critical' ? 4.2 : 3.2}
                    fill={SEVERITY_COLORS[s.severity] || '#f59e0b'}
                  />
                );
              })}
            </svg>
          </div>

          <div className="flex items-start gap-2 rounded-lg bg-slate-50 dark:bg-slate-900/70 p-3 text-[11px] text-slate-600 dark:text-slate-400">
            <ShieldCheck className="w-4 h-4 text-cyan-500 shrink-0 mt-0.5" />
            <span>
              Nodes seeded at startup are clearly labeled Demo IoT Telemetry; API-ingested sensor pings are marked Live Ingested Ping.
            </span>
          </div>
        </div>

        <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] overflow-hidden flex flex-col">
          <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-900 dark:text-white">
              National Sensor Footprint Map
            </span>
            <span className="font-mono text-slate-500 dark:text-slate-400">
              {loading ? 'Loading telemetry...' : `${sensors.length} stations plotted`}
            </span>
          </div>
          <div ref={mapElRef} className="w-full h-[380px] z-10" />
        </div>
      </div>

      {/* Drone & Orbital Aerial Surveillance Strip */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] overflow-hidden grid grid-cols-1 sm:grid-cols-12 items-stretch">
          <div className="sm:col-span-5 aspect-[16/10] sm:aspect-auto bg-slate-900 overflow-hidden">
            <img
              src="/src/assets/images/drone_waste_survey_india_1796230871837.jpg"
              alt="Autonomous UAV drone scanning urban riverbank waste hotspot"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="sm:col-span-7 p-4 flex flex-col justify-between">
            <div>
              <div className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
                UAV Drone Payload · 40m AGL
              </div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                Low-Altitude Riverbank &amp; Drain Survey
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                Pairs downward optical + LiDAR depth sensors with ultrasonic bin nodes to quantify plastic clusters along dense city embankments.
              </p>
            </div>
            <div className="mt-3 text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              GSD: 2.5 cm/px · Wind Tolerance: 38 km/h
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] overflow-hidden grid grid-cols-1 sm:grid-cols-12 items-stretch">
          <div className="sm:col-span-5 aspect-[16/10] sm:aspect-auto bg-slate-900 overflow-hidden">
            <img
              src="/src/assets/images/drone_thermal_landfill_scan_1796230872168.jpg"
              alt="Top-down UAV orthophoto of municipal landfill perimeter"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="sm:col-span-7 p-4 flex flex-col justify-between">
            <div>
              <div className="text-[11px] font-mono text-cyan-600 dark:text-cyan-400">
                Nadir Orthophoto · Landfill Mapping
              </div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                Dump Mound &amp; Leachate Perimeter Audit
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                High-resolution drone photogrammetry tracks slope expansion, haul road encroachment, and methane sensor calibration points.
              </p>
            </div>
            <div className="mt-3 text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              Volume Accuracy: ±1.8% · Perimeter Check: Daily
            </div>
          </div>
        </div>
      </div>

      {/* Sensor Telemetry Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-5 overflow-x-auto">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-4">
          IoT Sensor Telemetry Feed
        </h2>
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
              <th className="py-2.5 pr-3 font-medium">Sensor ID</th>
              <th className="py-2.5 pr-3 font-medium">City &amp; State</th>
              <th className="py-2.5 pr-3 font-medium">GPS Coordinates</th>
              <th className="py-2.5 pr-3 font-medium">Category</th>
              <th className="py-2.5 pr-3 font-medium">Severity</th>
              <th className="py-2.5 pr-3 font-medium text-right">Est. Qty (t)</th>
              <th className="py-2.5 pr-3 font-medium">Health</th>
              <th className="py-2.5 font-medium">Source Mode</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
            {sensors.map((s) => (
              <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                <td className="py-3 pr-3 font-mono font-semibold text-slate-900 dark:text-white">{s.sensor_code}</td>
                <td className="py-3 pr-3 text-slate-700 dark:text-slate-200">
                  {s.city_name}, {s.state_name}
                </td>
                <td className="py-3 pr-3 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {s.latitude.toFixed(4)}° N, {s.longitude.toFixed(4)}° E
                </td>
                <td className="py-3 pr-3 text-slate-700 dark:text-slate-300">{s.waste_category}</td>
                <td className="py-3 pr-3 font-semibold" style={{ color: SEVERITY_COLORS[s.severity] || '#f59e0b' }}>
                  {s.severity}
                </td>
                <td className="py-3 pr-3 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                  {Number(s.estimated_qty_tons).toFixed(1)}
                </td>
                <td className="py-3 pr-3 text-slate-600 dark:text-slate-300">{s.sensor_health}</td>
                <td className="py-3 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {s.is_demo ? 'Demo Telemetry' : 'Live Ingest'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
