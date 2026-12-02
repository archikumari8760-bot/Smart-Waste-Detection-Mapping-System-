import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Factory, Plus } from 'lucide-react';
import { apiFetch } from '../api';
import { AuthUser, City, FactoryRecord, StateInfo } from '../types';
import { ChartCanvas } from './ChartCanvas';

interface FactoriesViewProps {
  cities: City[];
  darkMode: boolean;
  user: AuthUser | null;
  onRequireAuth: () => void;
  notify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

function makeFactoryPopup(f: FactoryRecord) {
  const wrap = document.createElement('div');
  wrap.style.minWidth = '230px';
  wrap.style.fontSize = '12px';
  wrap.style.lineHeight = '1.5';

  const title = document.createElement('div');
  title.style.fontWeight = '700';
  title.textContent = f.name;
  wrap.appendChild(title);

  const sub = document.createElement('div');
  sub.style.opacity = '0.8';
  sub.style.marginBottom = '4px';
  sub.textContent = `${f.city_name}, ${f.state_name} · ${f.industry_type}`;
  wrap.appendChild(sub);

  const rows: Array<[string, string]> = [
    ['Daily Output', `${f.daily_waste_tons} tons/day`],
    ['Monthly Output', `${f.monthly_waste_tons} tons/mo`],
    ['Category', f.waste_category],
    ['Disposal', f.disposal_info],
    ['Risk', f.environmental_risk],
    ['Data Origin', f.data_origin],
  ];
  for (const [k, v] of rows) {
    const r = document.createElement('div');
    const b = document.createElement('strong');
    b.textContent = `${k}: `;
    r.appendChild(b);
    r.appendChild(document.createTextNode(v));
    wrap.appendChild(r);
  }
  return wrap;
}

export function FactoriesView({ cities, darkMode, user, onRequireAuth, notify }: FactoriesViewProps) {
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  const [states, setStates] = useState<StateInfo[]>([]);
  const [factories, setFactories] = useState<FactoryRecord[]>([]);
  const [stateComp, setStateComp] = useState<
    Array<{ state_name: string; factory_count: number; daily_tons: number; monthly_tons: number }>
  >([]);
  const [stateFilter, setStateFilter] = useState('all');
  const [riskFilter, setRiskFilter] = useState('all');

  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [cityId, setCityId] = useState<number>(cities[0]?.id || 1);
  const [industryType, setIndustryType] = useState('Chemical & Dyeing');
  const [areaSqm, setAreaSqm] = useState('65000');
  const [dailyTons, setDailyTons] = useState('14.5');
  const [disposalInfo, setDisposalInfo] = useState('Authorized TSDF Co-Processing');
  const [risk, setRisk] = useState<'Critical' | 'High' | 'Moderate' | 'Low'>('High');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiFetch<{ states: StateInfo[] }>('/api/india/states').then((r) => setStates(r.states)).catch(() => {});
  }, []);

  const loadFactories = () => {
    const params = new URLSearchParams();
    if (stateFilter !== 'all') params.set('stateId', stateFilter);
    if (riskFilter !== 'all') params.set('risk', riskFilter);
    apiFetch<{ factories: FactoryRecord[]; stateIndustrialComparison: any[] }>(`/api/factories?${params.toString()}`)
      .then((res) => {
        setFactories(res.factories);
        setStateComp(res.stateIndustrialComparison);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadFactories();
  }, [stateFilter, riskFilter]);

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

    for (const f of factories) {
      L.circle([f.latitude, f.longitude], {
        radius: Math.max(800, Number(f.boundary_radius_m || 1200)),
        color: '#a855f7',
        weight: 2,
        fillColor: '#a855f7',
        fillOpacity: 0.2,
      })
        .bindPopup(makeFactoryPopup(f))
        .addTo(layerRef.current);

      L.circleMarker([f.latitude, f.longitude], {
        radius: 6.5,
        color: '#ffffff',
        weight: 1.5,
        fillColor: f.environmental_risk === 'Critical' ? '#ef4444' : '#a855f7',
        fillOpacity: 0.95,
      })
        .bindPopup(makeFactoryPopup(f))
        .addTo(layerRef.current);
    }

    if (factories.length > 0 && stateFilter !== 'all') {
      mapRef.current.setView([factories[0].latitude, factories[0].longitude], 8);
    } else if (stateFilter === 'all') {
      mapRef.current.setView([22.5937, 78.9629], 5);
    }
  }, [factories, stateFilter]);

  const chartConfig = useMemo(() => {
    return {
      type: 'bar' as const,
      data: {
        labels: stateComp.map((s) => s.state_name),
        datasets: [
          {
            label: 'Daily Industrial Waste (tons/day)',
            data: stateComp.map((s) => s.daily_tons),
            backgroundColor: '#a855f7',
            borderRadius: 5,
          },
        ],
      },
      options: {
        plugins: { legend: { display: false } },
      },
    };
  }, [stateComp]);

  const handleAddFactory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || (user.role !== 'National Administrator' && user.role !== 'State Administrator' && user.role !== 'Administrator')) {
      onRequireAuth();
      notify('National or State Administrator authorization required to register industrial units.', 'info');
      return;
    }
    const city = cities.find((c) => c.id === cityId);
    if (!city) return;
    setSaving(true);
    try {
      await apiFetch('/api/factories', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          stateId: city.state_id,
          cityId: city.id,
          industryType,
          latitude: Number((city.latitude + 0.025).toFixed(4)),
          longitude: Number((city.longitude - 0.025).toFixed(4)),
          areaSqm: Number(areaSqm),
          dailyWasteTons: Number(dailyTons),
          wasteCategory: 'Industrial Waste',
          disposalInfo,
          environmentalRisk: risk,
        }),
      });
      notify(`Registered industrial monitoring zone: ${name.trim()}.`, 'success');
      setName('');
      setShowAdd(false);
      loadFactories();
    } catch (err: any) {
      notify(err.message || 'Failed to register industrial zone.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const totalDaily = factories.reduce((s, f) => s + Number(f.daily_waste_tons || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
            Factory &amp; Industrial Waste Monitoring
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Track industrial estates, effluent treatment clusters, daily/monthly tonnage, and TSDF disposal pathways across India.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 px-4 py-2 text-xs font-semibold text-white transition-colors self-start whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Add Industrial Facility</span>
        </button>
      </div>

      {/* Filters & KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-4">
        <div className="md:col-span-3">
          <label className="block text-[11px] font-mono uppercase text-slate-500 mb-1">State / UT</label>
          <select
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
          >
            <option value="all">All India</option>
            {states.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-3">
          <label className="block text-[11px] font-mono uppercase text-slate-500 mb-1">Environmental Risk</label>
          <select
            value={riskFilter}
            onChange={(e) => setRiskFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
          >
            <option value="all">All Risk Tiers</option>
            <option value="Critical">Critical</option>
            <option value="High">High</option>
            <option value="Moderate">Moderate</option>
            <option value="Low">Low</option>
          </select>
        </div>
        <div className="md:col-span-6 grid grid-cols-3 gap-3 text-xs">
          <div className="rounded-lg bg-slate-50 dark:bg-slate-900/70 p-3">
            <div className="text-slate-500 dark:text-slate-400">Facilities Monitored</div>
            <div className="text-lg font-display font-bold tabular-nums text-slate-900 dark:text-white">
              {factories.length}
            </div>
          </div>
          <div className="rounded-lg bg-slate-50 dark:bg-slate-900/70 p-3">
            <div className="text-slate-500 dark:text-slate-400">Daily Waste Output</div>
            <div className="text-lg font-display font-bold tabular-nums text-purple-500">
              {totalDaily.toFixed(1)} t/d
            </div>
          </div>
          <div className="rounded-lg bg-slate-50 dark:bg-slate-900/70 p-3">
            <div className="text-slate-500 dark:text-slate-400">Monthly Projection</div>
            <div className="text-lg font-display font-bold tabular-nums text-cyan-500">
              {(totalDaily * 30).toFixed(0)} t/m
            </div>
          </div>
        </div>
      </div>

      {showAdd && (
        <form
          onSubmit={handleAddFactory}
          className="rounded-xl border border-purple-500/40 bg-white dark:bg-[#0D1526] p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
        >
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Factory / Estate Name</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Ankleshwar Chemical Cluster Unit 4"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">City</label>
            <select
              value={cityId}
              onChange={(e) => setCityId(Number(e.target.value))}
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
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Industry Type</label>
            <input
              required
              value={industryType}
              onChange={(e) => setIndustryType(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Daily Tons</label>
            <input
              type="number"
              step="0.1"
              required
              value={dailyTons}
              onChange={(e) => setDailyTons(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-purple-600 hover:bg-purple-500 px-4 py-2 text-xs font-semibold text-white transition-colors"
          >
            {saving ? 'Saving...' : 'Save Facility'}
          </button>
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Area (m²)</label>
            <input
              type="number"
              value={areaSqm}
              onChange={(e) => setAreaSqm(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
            />
          </div>
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Disposal Method</label>
            <input
              value={disposalInfo}
              onChange={(e) => setDisposalInfo(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Risk Level</label>
            <select
              value={risk}
              onChange={(e) => setRisk(e.target.value as any)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
            >
              <option value="Critical">Critical</option>
              <option value="High">High</option>
              <option value="Moderate">Moderate</option>
              <option value="Low">Low</option>
            </select>
          </div>
        </form>
      )}

      {/* Map & State Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] overflow-hidden flex flex-col">
          <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Factory className="w-4 h-4 text-purple-500" />
              <span>Industrial Boundary &amp; Risk Map (PURPLE)</span>
            </span>
            <span className="font-mono text-slate-500">Click polygon/marker for disposal telemetry</span>
          </div>
          <div ref={mapElRef} className="w-full h-[350px] z-10" />
        </div>

        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            State-Wise Industrial Waste Output
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Daily reported &amp; estimated industrial sludge/effluent tonnage by state.
          </p>
          <ChartCanvas config={chartConfig} height={275} darkMode={darkMode} />
        </div>
      </div>

      {/* Industrial Registry Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-5 overflow-x-auto">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-4">
          Industrial Facility Waste &amp; Compliance Registry
        </h2>
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
              <th className="py-2.5 pr-3 font-medium">Factory / Cluster</th>
              <th className="py-2.5 pr-3 font-medium">City &amp; State</th>
              <th className="py-2.5 pr-3 font-medium">Industry Type</th>
              <th className="py-2.5 pr-3 font-medium text-right">Area (m²)</th>
              <th className="py-2.5 pr-3 font-medium text-right">Daily (t)</th>
              <th className="py-2.5 pr-3 font-medium text-right">Monthly (t)</th>
              <th className="py-2.5 pr-3 font-medium">Disposal Info</th>
              <th className="py-2.5 pr-3 font-medium">Risk</th>
              <th className="py-2.5 font-medium">Origin Label</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
            {factories.map((f) => (
              <tr key={f.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                <td className="py-3 pr-3 font-semibold text-slate-900 dark:text-white">{f.name}</td>
                <td className="py-3 pr-3 text-slate-600 dark:text-slate-300">
                  {f.city_name}, {f.state_name}
                </td>
                <td className="py-3 pr-3 text-slate-700 dark:text-slate-300">{f.industry_type}</td>
                <td className="py-3 pr-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                  {Number(f.area_sqm).toLocaleString()}
                </td>
                <td className="py-3 pr-3 text-right font-mono tabular-nums font-semibold text-purple-600 dark:text-purple-400">
                  {Number(f.daily_waste_tons).toFixed(1)}
                </td>
                <td className="py-3 pr-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                  {Number(f.monthly_waste_tons).toFixed(0)}
                </td>
                <td className="py-3 pr-3 text-slate-600 dark:text-slate-300">{f.disposal_info}</td>
                <td
                  className={`py-3 pr-3 font-semibold ${
                    f.environmental_risk === 'Critical'
                      ? 'text-rose-500'
                      : f.environmental_risk === 'High'
                      ? 'text-amber-500'
                      : 'text-emerald-500'
                  }`}
                >
                  {f.environmental_risk}
                </td>
                <td className="py-3 font-mono text-[11px] text-slate-500 dark:text-slate-400">{f.data_origin}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
