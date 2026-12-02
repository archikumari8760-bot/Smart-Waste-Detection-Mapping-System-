import { useEffect, useMemo, useState } from 'react';
import { MapPin, Layers, ArrowRight, Search } from 'lucide-react';
import { apiFetch } from '../api';
import { City, StateCategoryBreakdown, StateInfo, WardDirectoryItem } from '../types';
import { ChartCanvas } from './ChartCanvas';

interface WasteCategoriesViewProps {
  cities: City[];
  darkMode: boolean;
  onFilterMapByCategory: (category: string) => void;
}

interface CategoryStat {
  category: string;
  detection_count: number;
  total_sqm: number;
  critical_count: number;
  avg_confidence: number;
}

interface CategoryTopStateItem {
  state_id: number;
  state_name: string;
  state_code: string;
  total_sqm: number;
  detection_count: number;
}

const CANONICAL_CATEGORIES = [
  {
    key: 'Plastic Waste',
    color: '#3b82f6',
    description: 'High-reflectance polymer drift along drainage canals, coastal estuaries, and riverbanks.',
  },
  {
    key: 'Solid Waste',
    color: '#10b981',
    description: 'Daily mixed household & commercial MSW awaiting segregated transfer.',
  },
  {
    key: 'Industrial Waste',
    color: '#a855f7',
    description: 'Chemical sludge, tannery/textile effluent residue, and industrial estate scrap.',
  },
  {
    key: 'Landfill Areas',
    color: '#f59e0b',
    description: 'Active legacy municipal dump mounds monitored for lateral boundary expansion.',
  },
  {
    key: 'Construction Waste',
    color: '#06b6d4',
    description: 'Unpermitted C&D rubble, concrete debris, and roadside excavation piles.',
  },
  {
    key: 'Open Garbage Dumps',
    color: '#ef4444',
    description: 'Uncontained open dumping spots posing immediate fire, leachate, and flood risks.',
  },
];

const CATEGORY_COLOR_MAP: Record<string, string> = {
  'Plastic Waste': 'text-blue-600 dark:text-blue-400',
  'Solid Waste': 'text-emerald-600 dark:text-emerald-400',
  'Industrial Waste': 'text-purple-600 dark:text-purple-400',
  'Landfill Areas': 'text-amber-600 dark:text-amber-400',
  'Construction Waste': 'text-cyan-600 dark:text-cyan-400',
  'Open Garbage Dumps': 'text-rose-600 dark:text-rose-400',
  'Mixed Waste': 'text-slate-600 dark:text-slate-300',
};

export function WasteCategoriesView({ cities, darkMode, onFilterMapByCategory }: WasteCategoriesViewProps) {
  const [states, setStates] = useState<StateInfo[]>([]);
  const [wards, setWards] = useState<WardDirectoryItem[]>([]);
  const [stats, setStats] = useState<CategoryStat[]>([]);
  const [stateBreakdown, setStateBreakdown] = useState<StateCategoryBreakdown[]>([]);
  const [categoryTopStates, setCategoryTopStates] = useState<Record<string, CategoryTopStateItem[]>>({});

  const [stateId, setStateId] = useState('all');
  const [cityId, setCityId] = useState('all');
  const [wardId, setWardId] = useState('all');
  const [stateSearch, setStateSearch] = useState('');

  useEffect(() => {
    apiFetch<{ states: StateInfo[] }>('/api/india/states').then((r) => setStates(r.states)).catch(() => {});
  }, []);

  useEffect(() => {
    if (cityId === 'all') {
      setWards([]);
      setWardId('all');
      return;
    }
    apiFetch<{ wards: WardDirectoryItem[] }>(`/api/wards?cityId=${cityId}`)
      .then((r) => setWards(r.wards))
      .catch(() => {});
  }, [cityId]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (stateId !== 'all') params.set('stateId', stateId);
    if (cityId !== 'all') params.set('cityId', cityId);
    if (wardId !== 'all') params.set('wardId', wardId);
    apiFetch<{
      categories: CategoryStat[];
      stateCategoryBreakdown: StateCategoryBreakdown[];
      categoryTopStates: Record<string, CategoryTopStateItem[]>;
    }>(`/api/waste-categories?${params.toString()}`)
      .then((res) => {
        setStats(res.categories);
        setStateBreakdown(res.stateCategoryBreakdown || []);
        setCategoryTopStates(res.categoryTopStates || {});
      })
      .catch(() => {});
  }, [stateId, cityId, wardId]);

  const filteredCities = useMemo(() => {
    if (stateId === 'all') return cities;
    return cities.filter((c) => String(c.state_id) === stateId);
  }, [cities, stateId]);

  const visibleStateRows = useMemo(() => {
    if (!stateSearch.trim()) return stateBreakdown;
    const q = stateSearch.toLowerCase();
    return stateBreakdown.filter(
      (r) =>
        r.state_name.toLowerCase().includes(q) ||
        r.dominant_category.toLowerCase().includes(q) ||
        r.region.toLowerCase().includes(q)
    );
  }, [stateBreakdown, stateSearch]);

  const chartConfig = useMemo(() => {
    return {
      type: 'bar' as const,
      data: {
        labels: CANONICAL_CATEGORIES.map((c) => c.key),
        datasets: [
          {
            label: 'Mapped Surface Area (Hectares)',
            data: CANONICAL_CATEGORIES.map((c) => {
              const row = stats.find((s) => s.category === c.key);
              return row ? Number((row.total_sqm / 10000).toFixed(2)) : 0;
            }),
            backgroundColor: CANONICAL_CATEGORIES.map((c) => c.color),
            borderRadius: 6,
          },
        ],
      },
      options: {
        plugins: { legend: { display: false } },
      },
    };
  }, [stats]);

  const stateStackedConfig = useMemo(() => {
    const top10 = stateBreakdown.slice(0, 10);
    return {
      type: 'bar' as const,
      data: {
        labels: top10.map((s) => s.state_name),
        datasets: [
          {
            label: 'Plastic Waste (ha)',
            data: top10.map((s) => Number((s.plastic_sqm / 10000).toFixed(2))),
            backgroundColor: '#3b82f6',
          },
          {
            label: 'Open Dumps (ha)',
            data: top10.map((s) => Number((s.open_dumps_sqm / 10000).toFixed(2))),
            backgroundColor: '#ef4444',
          },
          {
            label: 'Industrial Waste (ha)',
            data: top10.map((s) => Number((s.industrial_sqm / 10000).toFixed(2))),
            backgroundColor: '#a855f7',
          },
          {
            label: 'Landfill Areas (ha)',
            data: top10.map((s) => Number((s.landfill_sqm / 10000).toFixed(2))),
            backgroundColor: '#f59e0b',
          },
          {
            label: 'Construction Waste (ha)',
            data: top10.map((s) => Number((s.construction_sqm / 10000).toFixed(2))),
            backgroundColor: '#06b6d4',
          },
        ],
      },
      options: {
        scales: {
          x: { stacked: true },
          y: { stacked: true },
        },
      },
    };
  }, [stateBreakdown]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
          Waste Material &amp; State-Wise Pollution Intelligence
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Identify which waste material dominates each Indian State &amp; UT, inspect top polluting states per stream, and filter the satellite map directly.
        </p>
      </div>

      {/* Hierarchical Drill-Down Filters */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-4">
        <div>
          <label className="block text-[11px] font-mono uppercase text-slate-500 mb-1">1. State / UT</label>
          <select
            value={stateId}
            onChange={(e) => {
              setStateId(e.target.value);
              setCityId('all');
              setWardId('all');
            }}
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

        <div>
          <label className="block text-[11px] font-mono uppercase text-slate-500 mb-1">2. City / Town</label>
          <select
            value={cityId}
            onChange={(e) => {
              setCityId(e.target.value);
              setWardId('all');
            }}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
          >
            <option value="all">All Cities ({filteredCities.length})</option>
            {filteredCities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}, {c.state}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-mono uppercase text-slate-500 mb-1">3. Municipal Ward</label>
          <select
            value={wardId}
            disabled={cityId === 'all'}
            onChange={(e) => setWardId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white disabled:opacity-50"
          >
            <option value="all">All Wards</option>
            {wards.map((w) => (
              <option key={w.id} value={w.id}>
                {w.ward_number} · {w.ward_name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Category Cards Grid with Top Polluting States */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {CANONICAL_CATEGORIES.map((cat) => {
          const row = stats.find((s) => s.category === cat.key);
          const count = row?.detection_count ?? 0;
          const hectares = row ? (row.total_sqm / 10000).toFixed(2) : '0.00';
          const critical = row?.critical_count ?? 0;
          const topStates = categoryTopStates[cat.key] || [];

          return (
            <div
              key={cat.key}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-5 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    <span className="inline-block w-2.5 h-2.5 rounded-sm mr-2 align-middle" style={{ backgroundColor: cat.color }} />
                    {cat.key}
                  </h2>
                  <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {count} zones · {hectares} ha
                  </span>
                </div>
                <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {cat.description}
                </p>

                {/* Top Polluting States for this Material */}
                <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                  <div className="text-[11px] font-mono uppercase text-slate-500 dark:text-slate-400">
                    Highest Polluting States ({critical} Critical)
                  </div>
                  {topStates.length > 0 ? (
                    topStates.slice(0, 3).map((st, idx) => (
                      <div key={st.state_id} className="flex items-center justify-between text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            setStateId(String(st.state_id));
                            setCityId('all');
                            setWardId('all');
                          }}
                          className="text-slate-800 dark:text-slate-200 hover:text-emerald-500 font-medium truncate text-left"
                        >
                          {idx + 1}. {st.state_name}
                        </button>
                        <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                          {(st.total_sqm / 10000).toFixed(2)} ha
                        </span>
                      </div>
                    ))
                  ) : (
                    <div className="text-xs text-slate-500">No hotspots logged in active scope.</div>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => onFilterMapByCategory(cat.key)}
                className="mt-4 w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:border-emerald-500 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors"
              >
                <MapPin className="w-3.5 h-3.5 text-emerald-500" />
                <span>Filter India Map by {cat.key}</span>
              </button>
            </div>
          );
        })}
      </div>

      {/* Dual Charts: State × Waste Material Stacked Breakdown + National Category Surface */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-5">
          <div className="flex items-center gap-2 mb-1">
            <Layers className="w-4 h-4 text-cyan-500" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Top 10 States — Waste Material Composition (Hectares)
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Compare which garbage material dominates each high-load Indian state.
          </p>
          <ChartCanvas config={stateStackedConfig} height={270} darkMode={darkMode} />
        </div>

        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-1">
            Scoped Surface Area by Material (ha)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Aggregated area across the selected State/City/Ward filter.
          </p>
          <ChartCanvas config={chartConfig} height={270} darkMode={darkMode} />
        </div>
      </div>

      {/* Complete State-by-State Dominant Waste Material Matrix */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              State &amp; UT Dominant Waste Material Matrix (All 36 Regions)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Shows the primary polluting waste stream and hectare breakdown per State and Union Territory.
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={stateSearch}
              onChange={(e) => setStateSearch(e.target.value)}
              placeholder="Filter state or waste type..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th className="py-2.5 pr-3 font-medium">State / UT</th>
                <th className="py-2.5 pr-3 font-medium">Primary Pollutant</th>
                <th className="py-2.5 pr-3 font-medium text-right">Share</th>
                <th className="py-2.5 pr-3 font-medium text-right">Plastic (ha)</th>
                <th className="py-2.5 pr-3 font-medium text-right">Open Dumps (ha)</th>
                <th className="py-2.5 pr-3 font-medium text-right">Industrial (ha)</th>
                <th className="py-2.5 pr-3 font-medium text-right">Landfill (ha)</th>
                <th className="py-2.5 pr-3 font-medium text-right">Total (ha)</th>
                <th className="py-2.5 font-medium text-right">Scope</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
              {visibleStateRows.map((row) => (
                <tr key={row.state_id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 pr-3 font-semibold text-slate-900 dark:text-white">
                    {row.state_name} <span className="text-[11px] font-normal text-slate-400">· {row.region}</span>
                  </td>
                  <td className={`py-2.5 pr-3 font-semibold ${CATEGORY_COLOR_MAP[row.dominant_category] || 'text-emerald-500'}`}>
                    {row.dominant_category}
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    {row.dominant_share_pct}%
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {(row.plastic_sqm / 10000).toFixed(2)}
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {(row.open_dumps_sqm / 10000).toFixed(2)}
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {(row.industrial_sqm / 10000).toFixed(2)}
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {(row.landfill_sqm / 10000).toFixed(2)}
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                    {(row.total_sqm / 10000).toFixed(2)}
                  </td>
                  <td className="py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        setStateId(String(row.state_id));
                        setCityId('all');
                        setWardId('all');
                      }}
                      className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 hover:underline font-medium"
                    >
                      <span>Drill</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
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
