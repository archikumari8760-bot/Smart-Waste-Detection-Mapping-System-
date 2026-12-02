import { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, MapPin, Shield, Building2, Landmark, Info } from 'lucide-react';
import { apiFetch } from '../api';
import { ChartCanvas } from './ChartCanvas';
import {
  AuthUser,
  NavSection,
  OverviewData,
  RankingCity,
  RankingState,
  StateInfo,
  WardDirectoryItem,
  WasteDetection,
} from '../types';

interface DashboardViewProps {
  overview: OverviewData | null;
  loading: boolean;
  darkMode: boolean;
  user: AuthUser | null;
  onNavigate: (section: NavSection) => void;
  onSelectDetectionOnMap: (det: WasteDetection) => void;
  onOpenStateOnMap: (stateId: number) => void;
  onOpenCityDirectory: (cityId: number) => void;
}

type RoleViewMode = 'national' | 'state' | 'municipal';

export function DashboardView({
  overview,
  loading,
  darkMode,
  user,
  onNavigate,
  onSelectDetectionOnMap,
  onOpenStateOnMap,
  onOpenCityDirectory,
}: DashboardViewProps) {
  const [roleView, setRoleView] = useState<RoleViewMode>('national');
  const [states, setStates] = useState<StateInfo[]>([]);
  const [selectedStateName, setSelectedStateName] = useState<string>('Bihar');
  const [selectedCityName, setSelectedCityName] = useState<string>('Patna');
  const [topStates, setTopStates] = useState<RankingState[]>([]);
  const [topCities, setTopCities] = useState<RankingCity[]>([]);
  const [rankingNote, setRankingNote] = useState<string>('');
  const [scopedDetections, setScopedDetections] = useState<WasteDetection[]>([]);
  const [scopedWards, setScopedWards] = useState<WardDirectoryItem[]>([]);

  useEffect(() => {
    if (user?.role === 'State Administrator' && user.state_scope && user.state_scope !== 'All India') {
      setRoleView('state');
      setSelectedStateName(user.state_scope);
    } else if (user?.role === 'Municipal Authority' && user.city_scope && user.city_scope !== 'All Cities') {
      setRoleView('municipal');
      setSelectedCityName(user.city_scope.split(',')[0].trim());
    }
  }, [user]);

  useEffect(() => {
    apiFetch<{ states: StateInfo[] }>('/api/india/states')
      .then((res) => setStates(res.states))
      .catch(() => {});
    apiFetch<{ topStates: RankingState[]; topCities: RankingCity[]; methodologyNote: string }>('/api/rankings')
      .then((res) => {
        setTopStates(res.topStates);
        setTopCities(res.topCities);
        setRankingNote(res.methodologyNote);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const params = new URLSearchParams();
    if (roleView === 'state' && selectedStateName) params.set('stateName', selectedStateName);
    if (roleView === 'municipal' && selectedCityName) params.set('cityName', selectedCityName);
    apiFetch<OverviewData>(`/api/overview?${params.toString()}`)
      .then((res) => setScopedDetections(res.recentDetections))
      .catch(() => {});

    if (roleView === 'municipal') {
      const cityObj = overview?.cities.find((c) => c.name.toLowerCase() === selectedCityName.toLowerCase());
      if (cityObj) {
        apiFetch<{ wards: WardDirectoryItem[] }>(`/api/wards?cityId=${cityObj.id}`)
          .then((res) => setScopedWards(res.wards))
          .catch(() => {});
      }
    }
  }, [roleView, selectedStateName, selectedCityName, overview?.cities]);

  const kpis = overview?.kpis;

  const stateComparisonConfig = useMemo(() => {
    const list = overview?.stateComparison ?? [];
    return {
      type: 'bar' as const,
      data: {
        labels: list.map((s) => s.code),
        datasets: [
          {
            label: 'Critical Hotspots',
            data: list.map((s) => s.critical_count),
            backgroundColor: '#ef4444',
            borderRadius: 4,
          },
          {
            label: 'Affected Area (ha)',
            data: list.map((s) => s.affected_hectares),
            backgroundColor: '#10b981',
            borderRadius: 4,
          },
        ],
      },
    };
  }, [overview]);

  const monthlyChartConfig = useMemo(() => {
    const history = overview?.monthlyHistory ?? [];
    return {
      type: 'line' as const,
      data: {
        labels: history.map((h) => h.month_label),
        datasets: [
          {
            label: 'Total Hotspots',
            data: history.map((h) => h.total_hotspots),
            borderColor: '#10b981',
            backgroundColor: 'rgba(16, 185, 129, 0.14)',
            fill: true,
            tension: 0.35,
            borderWidth: 2,
          },
          {
            label: 'Critical Zones',
            data: history.map((h) => h.critical_zones),
            borderColor: '#ef4444',
            fill: false,
            tension: 0.35,
            borderWidth: 2,
          },
        ],
      },
    };
  }, [overview]);

  const severityChartConfig = useMemo(() => {
    const dist = overview?.severityDistribution ?? [];
    const colorMap: Record<string, string> = {
      Critical: '#ef4444',
      Moderate: '#f59e0b',
      Low: '#10b981',
      Landfill: '#a855f7',
      Recyclable: '#3b82f6',
    };
    return {
      type: 'doughnut' as const,
      data: {
        labels: dist.map((d) => d.risk_level),
        datasets: [
          {
            data: dist.map((d) => d.count),
            backgroundColor: dist.map((d) => colorMap[d.risk_level] || '#64748b'),
            borderWidth: 0,
          },
        ],
      },
      options: { cutout: '64%' },
    };
  }, [overview]);

  if (loading && !overview) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-28 rounded-xl bg-slate-200 dark:bg-slate-800/60" />
          ))}
        </div>
      </div>
    );
  }

  const statCards = [
    { label: 'States & UTs', value: kpis?.totalStates ?? 36, sub: `${kpis?.totalDistricts ?? 48} Districts`, accent: 'text-slate-900 dark:text-white' },
    { label: 'Cities & Towns', value: kpis?.totalCities ?? 0, sub: `${kpis?.totalWards ?? 0} Monitored Wards`, accent: 'text-cyan-600 dark:text-cyan-400' },
    { label: 'Waste Hotspots', value: kpis?.wasteHotspotsDetected ?? 0, sub: `${kpis?.criticalWasteZones ?? 0} Critical Priority`, accent: 'text-rose-600 dark:text-rose-400' },
    { label: 'Active Vehicles', value: kpis?.activeVehicles ?? 0, sub: 'GPS-tracked collection fleet', accent: 'text-blue-600 dark:text-blue-400' },
    { label: 'Industrial Output', value: `${kpis?.totalIndustrialDailyTons ?? 0} t/d`, sub: `${kpis?.factoryCount ?? 0} Monitored Factories`, accent: 'text-purple-500' },
    { label: 'AI Accuracy', value: `${kpis?.aiDetectionAccuracy ?? 0}%`, sub: 'Mean Vision Confidence', accent: 'text-emerald-600 dark:text-emerald-400' },
  ];

  const displayedDetections = roleView === 'national' ? overview?.recentDetections ?? [] : scopedDetections;

  return (
    <div className="space-y-6">
      {/* Header + Role-Based Dashboard Selector */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
            {roleView === 'national'
              ? 'National Administrator Dashboard — All India'
              : roleView === 'state'
              ? `State Administrator Dashboard — ${selectedStateName}`
              : `Municipal Authority Dashboard — ${selectedCityName}`}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Role-scoped governance across 36 States &amp; UTs, Municipal Bodies, Wards, and Industrial Corridors.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setRoleView('national')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                roleView === 'national' ? 'bg-emerald-600 text-white' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Shield className="w-3.5 h-3.5" />
              <span>National Admin</span>
            </button>
            <button
              type="button"
              onClick={() => setRoleView('state')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                roleView === 'state' ? 'bg-emerald-600 text-white' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Landmark className="w-3.5 h-3.5" />
              <span>State Admin</span>
            </button>
            <button
              type="button"
              onClick={() => setRoleView('municipal')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                roleView === 'municipal' ? 'bg-emerald-600 text-white' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Municipal Authority</span>
            </button>
          </div>

          {roleView === 'state' && (
            <select
              value={selectedStateName}
              onChange={(e) => setSelectedStateName(e.target.value)}
              aria-label="Select state for State Administrator view"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
            >
              {states.map((s) => (
                <option key={s.id} value={s.name}>
                  {s.name}
                </option>
              ))}
            </select>
          )}

          {roleView === 'municipal' && (
            <select
              value={selectedCityName}
              onChange={(e) => setSelectedCityName(e.target.value)}
              aria-label="Select city for Municipal Authority view"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
            >
              {(overview?.cities ?? []).map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}, {c.state}
                </option>
              ))}
            </select>
          )}

          <button
            onClick={() => onNavigate('map')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap"
          >
            <MapPin className="w-3.5 h-3.5" />
            <span>India Map</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-4">
        {statCards.map((card) => (
          <div key={card.label} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-4">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">{card.label}</div>
            <div className={`mt-2 text-2xl font-mono font-bold tabular-nums ${card.accent}`}>{card.value}</div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">{card.sub}</div>
          </div>
        ))}
      </div>

      {/* Municipal Ward Readiness Strip (when in Municipal Authority mode) */}
      {roleView === 'municipal' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Ward Sanitation Status &amp; Officer Dispatch — {selectedCityName}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Wards requiring cleaning, clean zones, and verified municipal helpline coverage
              </p>
            </div>
            <button
              onClick={() => onNavigate('directory')}
              className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline whitespace-nowrap"
            >
              Open Full Directory
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {scopedWards.map((w) => (
              <div
                key={w.id}
                className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3.5 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {w.ward_number} · {w.ward_name}
                  </span>
                  <span
                    className={`font-medium ${
                      w.cleanliness_status === 'Critical'
                        ? 'text-rose-500'
                        : w.cleanliness_status === 'Moderate'
                        ? 'text-amber-500'
                        : 'text-emerald-500'
                    }`}
                  >
                    ● {w.cleanliness_status}
                  </span>
                </div>
                <div className="mt-1.5 text-slate-500 dark:text-slate-400">
                  Inspector: {w.sanitation_inspector_name} · Helpline: <span className="font-mono text-cyan-500">{w.helpline_number}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Top 10 Critical States & Top 10 Critical Cities (§7) */}
      <div className="space-y-3">
        {rankingNote && (
          <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/5 px-4 py-2.5 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2">
            <Info className="w-4 h-4 text-cyan-500 shrink-0" />
            <span>{rankingNote}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Top 10 Critical States */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-5">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  India&apos;s Top 10 Critical States (Computed Index)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Click any state to zoom on the Pan-India Waste Map
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-2 font-medium">#</th>
                    <th className="py-2 pr-3 font-medium">State / UT</th>
                    <th className="py-2 pr-3 font-medium text-right">Critical</th>
                    <th className="py-2 pr-3 font-medium text-right">Area (ha)</th>
                    <th className="py-2 pr-3 font-medium text-right">Ind. (t/d)</th>
                    <th className="py-2 font-medium text-right">Risk Index</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                  {topStates.map((st, idx) => (
                    <tr
                      key={st.id}
                      onClick={() => onOpenStateOnMap(st.id)}
                      className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <td className="py-2 pr-2 font-mono text-slate-400">{idx + 1}</td>
                      <td className="py-2 pr-3 font-medium text-slate-900 dark:text-slate-100">{st.name}</td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums text-rose-500">{st.critical_hotspots}</td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">{st.affected_hectares}</td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums text-purple-400">{st.industrial_daily_tons}</td>
                      <td className="py-2 text-right font-mono tabular-nums font-semibold text-amber-500">{st.risk_index}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Top 10 Critical Cities */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-5">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  India&apos;s Top 10 Critical Cities (Computed Index)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Click any city to inspect its Municipal Directory &amp; Wards
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-2 font-medium">#</th>
                    <th className="py-2 pr-3 font-medium">City · State</th>
                    <th className="py-2 pr-3 font-medium text-right">Critical</th>
                    <th className="py-2 pr-3 font-medium text-right">Area (ha)</th>
                    <th className="py-2 pr-3 font-medium text-right">Coll. Eff.</th>
                    <th className="py-2 font-medium text-right">Risk Index</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                  {topCities.map((ct, idx) => (
                    <tr
                      key={ct.id}
                      onClick={() => onOpenCityDirectory(ct.id)}
                      className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <td className="py-2 pr-2 font-mono text-slate-400">{idx + 1}</td>
                      <td className="py-2 pr-3 font-medium text-slate-900 dark:text-slate-100">
                        {ct.name} <span className="text-slate-400 font-normal">· {ct.state}</span>
                      </td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums text-rose-500">{ct.critical_hotspots}</td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">{ct.affected_hectares}</td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums text-emerald-500">{ct.collection_efficiency_pct}%</td>
                      <td className="py-2 text-right font-mono tabular-nums font-semibold text-amber-500">{ct.risk_index}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-1">
            State-Wise Waste Comparison
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Critical hotspot count &amp; affected hectares by State code
          </p>
          <ChartCanvas config={stateComparisonConfig} height={250} darkMode={darkMode} />
        </div>

        <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-1">
            Monthly Accumulation Trend
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Historical hotspot progression
          </p>
          <ChartCanvas config={monthlyChartConfig} height={250} darkMode={darkMode} />
        </div>

        <div className="lg:col-span-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-1">
            Severity Split
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Pan-India risk tiers
          </p>
          <ChartCanvas config={severityChartConfig} height={250} darkMode={darkMode} />
        </div>
      </div>

      {/* Scoped Waste Detections Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Active Waste Detections ({roleView === 'national' ? 'All India' : roleView === 'state' ? selectedStateName : selectedCityName})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Click any row to inspect coordinates on the India National Waste Intelligence Map
            </p>
          </div>
          <button
            onClick={() => onNavigate('analysis')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline whitespace-nowrap"
          >
            <span>New AI Scan</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th className="py-2.5 pr-3 font-medium">Location / Detection</th>
                <th className="py-2.5 pr-3 font-medium">City · State</th>
                <th className="py-2.5 pr-3 font-medium">Category</th>
                <th className="py-2.5 pr-3 font-medium">Risk</th>
                <th className="py-2.5 pr-3 font-medium text-right">Area (m²)</th>
                <th className="py-2.5 font-medium text-right">Origin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
              {displayedDetections.map((det) => (
                <tr
                  key={det.id}
                  onClick={() => onSelectDetectionOnMap(det)}
                  className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                >
                  <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-slate-100">{det.title}</td>
                  <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {det.city_name} · {det.city_state}
                  </td>
                  <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">{det.category}</td>
                  <td className="py-2.5 pr-3 whitespace-nowrap font-medium">{det.risk_level}</td>
                  <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {Number(det.affected_area_sqm).toLocaleString()}
                  </td>
                  <td className="py-2.5 text-right font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {det.data_origin || (det.is_simulated ? 'Demo Simulation' : 'Gemini AI')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
