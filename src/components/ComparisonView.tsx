import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MoveHorizontal, Columns2, Satellite, Eye, Search } from 'lucide-react';
import { apiFetch } from '../api';
import { ComparisonPair, StateInfo } from '../types';
import { CitySatelliteLiveTwin } from './CitySatelliteLiveTwin';

type ViewMode = 'slider' | 'side-by-side' | 'live-gps';
type SpectralMode = 'rgb' | 'ndvi' | 'thermal';

export function ComparisonView() {
  const [states, setStates] = useState<StateInfo[]>([]);
  const [stateFilter, setStateFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [comparisons, setComparisons] = useState<ComparisonPair[]>([]);
  const [activeId, setActiveId] = useState<string>('');
  const [sliderPct, setSliderPct] = useState<number>(50);
  const [dragging, setDragging] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<ViewMode>('slider');
  const [spectralMode, setSpectralMode] = useState<SpectralMode>('rgb');
  const [showOverlay, setShowOverlay] = useState<boolean>(true);
  const stageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    apiFetch<{ states: StateInfo[] }>('/api/india/states')
      .then((res) => setStates(res.states))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const q = stateFilter !== 'all' ? `?stateId=${stateFilter}` : '';
    apiFetch<{ comparisons: ComparisonPair[] }>(`/api/comparisons${q}`)
      .then((res) => {
        setComparisons(res.comparisons);
        if (res.comparisons.length) {
          setActiveId(res.comparisons[0].id);
        }
      })
      .catch(() => {});
  }, [stateFilter]);

  const filteredComparisons = useMemo(() => {
    if (!searchTerm.trim()) return comparisons;
    const q = searchTerm.toLowerCase();
    return comparisons.filter(
      (c) =>
        c.city.toLowerCase().includes(q) ||
        (c.biomeLabel || '').toLowerCase().includes(q) ||
        (c.dominantWaste || '').toLowerCase().includes(q)
    );
  }, [comparisons, searchTerm]);

  const current =
    filteredComparisons.find((c) => c.id === activeId) || filteredComparisons[0] || comparisons[0];

  const updatePositionFromClientX = (clientX: number) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSliderPct(Math.min(98, Math.max(2, pct)));
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    updatePositionFromClientX(e.clientX);
  };

  const todayFilterClass =
    spectralMode === 'ndvi'
      ? 'hue-rotate-60 saturate-150 contrast-110'
      : spectralMode === 'thermal'
      ? 'sepia saturate-200 hue-rotate-[-25deg] contrast-125'
      : '';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
            Pan-India Before &amp; After Satellite Comparison
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Compare 2024 baseline vs 2026 today satellite imagery across all {comparisons.length} monitored Indian cities, with AI waste detection overlays and live GPS tiles.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 self-start">
          <button
            type="button"
            onClick={() => setViewMode('slider')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              viewMode === 'slider' ? 'bg-emerald-600 text-white' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <MoveHorizontal className="w-3.5 h-3.5" />
            <span>Optical Divider</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('side-by-side')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              viewMode === 'side-by-side' ? 'bg-emerald-600 text-white' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Columns2 className="w-3.5 h-3.5" />
            <span>Side-by-Side</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('live-gps')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              viewMode === 'live-gps' ? 'bg-cyan-600 text-white' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Satellite className="w-3.5 h-3.5" />
            <span>Live GPS Satellite</span>
          </button>
        </div>
      </div>

      {/* State & City Filter Bar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className="md:col-span-4">
            <select
              value={stateFilter}
              onChange={(e) => setStateFilter(e.target.value)}
              aria-label="Filter Before and After comparisons by State or UT"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
            >
              <option value="all">All 36 States &amp; UTs ({comparisons.length} Cities)</option>
              {states.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-4 relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search city or waste type..."
              className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
            />
          </div>
          <div className="md:col-span-4 flex flex-wrap items-center justify-end gap-2">
            {viewMode !== 'live-gps' && (
              <>
                <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-900 p-0.5 rounded-lg text-[11px]">
                  {(['rgb', 'ndvi', 'thermal'] as SpectralMode[]).map((sm) => (
                    <button
                      key={sm}
                      type="button"
                      onClick={() => setSpectralMode(sm)}
                      className={`px-2 py-1 rounded-md font-mono uppercase transition-colors ${
                        spectralMode === sm ? 'bg-slate-900 dark:bg-slate-700 text-white' : 'text-slate-500'
                      }`}
                    >
                      {sm}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setShowOverlay((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition-colors ${
                    showOverlay
                      ? 'border-rose-500/50 bg-rose-500/10 text-rose-500'
                      : 'border-slate-300 dark:border-slate-700 text-slate-500'
                  }`}
                >
                  <Eye className="w-3 h-3" />
                  <span>AI Zones</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Scrollable City Pills */}
        <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pt-1">
          {filteredComparisons.map((pair) => (
            <button
              key={pair.id}
              type="button"
              onClick={() => {
                setActiveId(pair.id);
                setSliderPct(50);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                current?.id === pair.id
                  ? 'bg-emerald-600 border-emerald-500 text-white'
                  : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-emerald-500/50'
              }`}
            >
              {pair.city}
            </button>
          ))}
        </div>
      </div>

      {current && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Interactive Visual Stage */}
          <div className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-3">
              <span className="font-mono text-slate-500 dark:text-slate-400">
                Before: <strong className="text-slate-900 dark:text-white">{current.beforeDate}</strong>
              </span>
              <span className="font-mono text-cyan-600 dark:text-cyan-400">{current.coordinates}</span>
              <span className="font-mono text-slate-500 dark:text-slate-400">
                Today: <strong className="text-emerald-600 dark:text-emerald-400">{current.afterDate}</strong>
              </span>
            </div>

            {viewMode === 'slider' && (
              <>
                <div
                  ref={stageRef}
                  onPointerDown={(e) => {
                    setDragging(true);
                    updatePositionFromClientX(e.clientX);
                  }}
                  onPointerMove={handlePointerMove}
                  onPointerUp={() => setDragging(false)}
                  onPointerLeave={() => setDragging(false)}
                  className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-slate-800 select-none cursor-ew-resize touch-none bg-slate-950"
                >
                  <img
                    src={current.afterImage}
                    alt={`Today satellite imagery of ${current.city} on ${current.afterDate}`}
                    referrerPolicy="no-referrer"
                    draggable={false}
                    className={`absolute inset-0 w-full h-full object-cover transition-all ${todayFilterClass}`}
                  />

                  {showOverlay && (
                    <svg viewBox="0 0 100 75" preserveAspectRatio="none" className="absolute inset-0 w-full h-full pointer-events-none">
                      <rect x="25" y="18" width="30" height="24" fill="rgba(239,68,68,0.16)" stroke="#ef4444" strokeWidth="0.6" />
                      <rect x="57" y="34" width="24" height="22" fill="rgba(245,158,11,0.16)" stroke="#f59e0b" strokeWidth="0.6" />
                    </svg>
                  )}

                  <div
                    style={{ clipPath: `inset(0 ${100 - sliderPct}% 0 0)` }}
                    className="absolute inset-0"
                  >
                    <img
                      src={current.beforeImage}
                      alt={`Before satellite imagery of ${current.city} on ${current.beforeDate}`}
                      referrerPolicy="no-referrer"
                      draggable={false}
                      className="w-full h-full object-cover"
                    />
                  </div>

                  <div className="absolute top-3 left-3 z-10 rounded-md bg-slate-950/85 px-2.5 py-1 text-[11px] font-mono text-white pointer-events-none">
                    Before · {current.beforeDate}
                  </div>
                  <div className="absolute top-3 right-3 z-10 rounded-md bg-emerald-950/90 border border-emerald-500/40 px-2.5 py-1 text-[11px] font-mono text-emerald-300 pointer-events-none">
                    Today · {current.afterDate} ({spectralMode.toUpperCase()})
                  </div>

                  <div
                    style={{ left: `${sliderPct}%` }}
                    className="absolute inset-y-0 w-0.5 bg-emerald-400 shadow-[0_0_12px_rgba(16,185,129,0.9)] z-20 pointer-events-none"
                  >
                    <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-emerald-500 border-2 border-white flex items-center justify-center text-slate-950 shadow-lg">
                      <MoveHorizontal className="w-4 h-4" />
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex items-center gap-3">
                  <span className="text-xs font-mono text-slate-500 dark:text-slate-400">Slider</span>
                  <input
                    type="range"
                    min={2}
                    max={98}
                    value={sliderPct}
                    onChange={(e) => setSliderPct(Number(e.target.value))}
                    aria-label="Comparison slider position"
                    className="flex-1 accent-emerald-500"
                  />
                  <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 w-10 text-right">
                    {Math.round(sliderPct)}%
                  </span>
                </div>
              </>
            )}

            {viewMode === 'side-by-side' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
                  <img
                    src={current.beforeImage}
                    alt={`${current.city} before baseline`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute bottom-3 left-3 rounded-md bg-slate-950/85 px-2.5 py-1 text-[11px] font-mono text-white">
                    Before · {current.beforeDate}
                  </div>
                </div>
                <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-emerald-500/40 bg-slate-950">
                  <img
                    src={current.afterImage}
                    alt={`${current.city} today pass`}
                    referrerPolicy="no-referrer"
                    className={`w-full h-full object-cover ${todayFilterClass}`}
                  />
                  {showOverlay && (
                    <svg viewBox="0 0 100 75" preserveAspectRatio="none" className="absolute inset-0 w-full h-full pointer-events-none">
                      <rect x="25" y="18" width="30" height="24" fill="rgba(239,68,68,0.16)" stroke="#ef4444" strokeWidth="0.7" />
                      <rect x="57" y="34" width="24" height="22" fill="rgba(245,158,11,0.16)" stroke="#f59e0b" strokeWidth="0.7" />
                    </svg>
                  )}
                  <div className="absolute bottom-3 left-3 rounded-md bg-emerald-950/90 border border-emerald-500/40 px-2.5 py-1 text-[11px] font-mono text-emerald-300">
                    Today · {current.afterDate}
                  </div>
                </div>
              </div>
            )}

            {viewMode === 'live-gps' && (
              <CitySatelliteLiveTwin
                cityName={current.city}
                latitude={current.latitude ?? 22.5937}
                longitude={current.longitude ?? 78.9629}
                heightClass="h-[430px]"
              />
            )}
          </div>

          {/* Change Metrics Sidebar */}
          <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-6 space-y-5">
            <div>
              <div className="text-xs font-mono text-emerald-600 dark:text-emerald-400">
                Change Detection Audit · {current.dominantWaste || 'Solid Waste'}
              </div>
              <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white mt-1">
                {current.title}
              </h2>
              {current.municipalBody && (
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {current.municipalBody}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4 border-y border-slate-200 dark:border-slate-800 py-4">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Before Area (2024)</div>
                <div className="text-lg font-mono font-semibold tabular-nums text-slate-900 dark:text-white mt-0.5">
                  {current.beforeAreaSqm.toLocaleString()} m²
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Today Area (2026)</div>
                <div className="text-lg font-mono font-semibold tabular-nums text-rose-500 mt-0.5">
                  {current.afterAreaSqm.toLocaleString()} m²
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Area Change</div>
                <div className="text-lg font-mono font-bold tabular-nums text-amber-500 mt-0.5">
                  +{current.percentChange.toFixed(1)}%
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Boundary Shift</div>
                <div className="text-lg font-mono font-semibold tabular-nums text-cyan-500 mt-0.5">
                  {current.landfillBoundaryShiftMeters} m
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Mapped Zones</div>
                <div className="text-base font-mono font-semibold tabular-nums text-rose-500 mt-0.5">
                  {current.newlyDetectedZones}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Cleared Zones</div>
                <div className="text-base font-mono font-semibold tabular-nums text-emerald-500 mt-0.5">
                  {current.removedZones}
                </div>
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {current.summary}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
