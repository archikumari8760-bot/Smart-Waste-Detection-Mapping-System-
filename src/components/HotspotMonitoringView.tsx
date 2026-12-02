import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, MapPin, CheckCircle2, MoveHorizontal, Columns2, Satellite, Eye } from 'lucide-react';
import { apiFetch } from '../api';
import { INDIA_STATES_UTS } from '../types_helpers';
import { getCitySatellitePair } from '../cityImagery';
import { AuthUser, City, WasteDetection } from '../types';
import { ChartCanvas } from './ChartCanvas';
import { CitySatelliteLiveTwin } from './CitySatelliteLiveTwin';

interface HotspotMonitoringViewProps {
  darkMode: boolean;
  user: AuthUser | null;
  onRequireAuth: () => void;
  onSelectDetectionOnMap: (det: WasteDetection) => void;
  onCityAdded: () => void;
  notify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

type CityMediaMode = 'slider' | 'side-by-side' | 'live-gps';

export function HotspotMonitoringView({
  darkMode,
  user,
  onRequireAuth,
  onSelectDetectionOnMap,
  onCityAdded,
  notify,
}: HotspotMonitoringViewProps) {
  const [cities, setCities] = useState<City[]>([]);
  const [stateFilter, setStateFilter] = useState<string>('all');
  const [selectedCityId, setSelectedCityId] = useState<number | null>(null);
  const [showAddCity, setShowAddCity] = useState(false);

  const [mediaMode, setMediaMode] = useState<CityMediaMode>('slider');
  const [sliderPct, setSliderPct] = useState<number>(50);
  const [showOverlayBoxes, setShowOverlayBoxes] = useState<boolean>(true);
  const [dragging, setDragging] = useState<boolean>(false);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const [newCityName, setNewCityName] = useState('');
  const [newCityState, setNewCityState] = useState('Uttar Pradesh');
  const [newDistrictName, setNewDistrictName] = useState('');
  const [newBodyType, setNewBodyType] = useState('Municipal Corporation');
  const [newMunicipalBody, setNewMunicipalBody] = useState('');
  const [newCityLat, setNewCityLat] = useState('');
  const [newCityLng, setNewCityLng] = useState('');
  const [newCityArea, setNewCityArea] = useState('180');
  const [submitting, setSubmitting] = useState(false);

  const loadCities = () => {
    apiFetch<{ cities: City[] }>('/api/cities')
      .then((res) => {
        setCities(res.cities);
        if (res.cities.length && !selectedCityId) {
          setSelectedCityId(res.cities[0].id);
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadCities();
  }, []);

  const visibleCities = useMemo(() => {
    if (stateFilter === 'all') return cities;
    return cities.filter((c) => c.state.toLowerCase() === stateFilter.toLowerCase());
  }, [cities, stateFilter]);

  const activeCity =
    visibleCities.find((c) => c.id === selectedCityId) || visibleCities[0] || cities[0] || null;

  const satPair = useMemo(() => {
    if (!activeCity) return null;
    return getCitySatellitePair(activeCity.name, activeCity.state);
  }, [activeCity]);

  const historyChartConfig = useMemo(() => {
    const hist = activeCity?.history ?? [];
    return {
      type: 'bar' as const,
      data: {
        labels: hist.map((h) => h.month_label),
        datasets: [
          {
            label: 'Total Hotspots',
            data: hist.map((h) => h.total_hotspots),
            backgroundColor: '#10b981',
            borderRadius: 4,
          },
          {
            label: 'Critical Zones',
            data: hist.map((h) => h.critical_zones),
            backgroundColor: '#ef4444',
            borderRadius: 4,
          },
        ],
      },
    };
  }, [activeCity]);

  const canModifyCity =
    !!user &&
    ['National Administrator', 'State Administrator', 'Municipal Authority', 'Administrator'].includes(user.role);

  const handleAddCity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canModifyCity) {
      onRequireAuth();
      notify('Sign in as National Admin, State Admin, or Municipal Authority to register a new city.', 'info');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{ city: City }>('/api/cities', {
        method: 'POST',
        body: JSON.stringify({
          name: newCityName,
          state: newCityState,
          districtName: newDistrictName || newCityName,
          bodyType: newBodyType,
          municipalBodyName: newMunicipalBody || `${newCityName} ${newBodyType}`,
          latitude: Number(newCityLat),
          longitude: Number(newCityLng),
          areaSqKm: Number(newCityArea),
        }),
      });
      notify(`${res.city.name} added to Pan-India satellite monitoring.`, 'success');
      setShowAddCity(false);
      setNewCityName('');
      setNewDistrictName('');
      setNewMunicipalBody('');
      setNewCityLat('');
      setNewCityLng('');
      loadCities();
      setStateFilter('all');
      setSelectedCityId(res.city.id);
      onCityAdded();
    } catch (err: any) {
      notify(err.message || 'Failed to add city.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateStatus = async (det: WasteDetection, nextStatus: 'Active' | 'In Remediation' | 'Cleared') => {
    if (!det.hotspot_id) return;
    if (!canModifyCity) {
      onRequireAuth();
      notify('Sign in as National Admin, State Admin, or Municipal Authority to update cleanup status.', 'info');
      return;
    }
    try {
      await apiFetch(`/api/hotspots/${det.hotspot_id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: nextStatus,
          remediationStatus:
            nextStatus === 'Cleared'
              ? 'Site Cleared & Verified'
              : nextStatus === 'In Remediation'
              ? 'Crew Deployed'
              : 'Pending Dispatch',
        }),
      });
      loadCities();
      notify(`Updated "${det.title}" status to ${nextStatus}.`, 'success');
    } catch (err: any) {
      notify(err.message || 'Failed to update status.', 'error');
    }
  };

  const updateSliderFromX = (clientX: number) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSliderPct(Math.min(96, Math.max(4, pct)));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
            Pan-India City &amp; Hotspot Tracker
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Inspect Before (2024) vs Today (2026) orbital imagery, live GPS satellite passes, and 6-month trajectories across all 48+ Indian cities.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddCity((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-semibold text-white transition-colors self-start whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Onboard Indian City / Town</span>
        </button>
      </div>

      {showAddCity && (
        <form
          onSubmit={handleAddCity}
          className="rounded-xl border border-emerald-500/40 bg-white dark:bg-[#0D1526] p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end"
        >
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">City / Town Name</label>
            <input
              required
              value={newCityName}
              onChange={(e) => setNewCityName(e.target.value)}
              placeholder="e.g., Kanpur"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">State / UT</label>
            <select
              value={newCityState}
              onChange={(e) => setNewCityState(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
            >
              {INDIA_STATES_UTS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">District</label>
            <input
              value={newDistrictName}
              onChange={(e) => setNewDistrictName(e.target.value)}
              placeholder="District name"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Municipal Body Type</label>
            <select
              value={newBodyType}
              onChange={(e) => setNewBodyType(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
            >
              <option value="Municipal Corporation">Municipal Corporation</option>
              <option value="Municipal Council">Municipal Council</option>
              <option value="Nagar Panchayat">Nagar Panchayat</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Municipal Body Name</label>
            <input
              value={newMunicipalBody}
              onChange={(e) => setNewMunicipalBody(e.target.value)}
              placeholder="Kanpur Nagar Nigam"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Latitude</label>
            <input
              required
              type="number"
              step="0.0001"
              value={newCityLat}
              onChange={(e) => setNewCityLat(e.target.value)}
              placeholder="26.4499"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Longitude</label>
            <input
              required
              type="number"
              step="0.0001"
              value={newCityLng}
              onChange={(e) => setNewCityLng(e.target.value)}
              placeholder="80.3319"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white font-mono"
            />
          </div>
          <div className="flex gap-2">
            <div className="flex-1">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Area (km²)</label>
              <input
                required
                type="number"
                value={newCityArea}
                onChange={(e) => setNewCityArea(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white font-mono"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="self-end rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-semibold text-white transition-colors"
            >
              {submitting ? 'Saving...' : 'Save'}
            </button>
          </div>
        </form>
      )}

      {/* State Filter + City Selector */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-4 flex flex-col md:flex-row md:items-center gap-3">
        <div className="md:w-64 shrink-0">
          <select
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value)}
            aria-label="Filter cities by State or UT"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
          >
            <option value="all">All 36 States &amp; UTs ({cities.length} Cities)</option>
            {INDIA_STATES_UTS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 max-h-28 overflow-y-auto">
          {visibleCities.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                setSelectedCityId(c.id);
                setSliderPct(50);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                activeCity?.id === c.id
                  ? 'bg-emerald-600 border-emerald-500 text-white'
                  : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-emerald-500/50'
              }`}
            >
              {c.name}, {c.state}
            </button>
          ))}
        </div>
      </div>

      {activeCity && satPair && (
        <>
          {/* City Visual Command Stage (Before & Today Imagery + Historical Trajectory) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] overflow-hidden flex flex-col">
              {/* Visual Mode Toolbar */}
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-900 p-1 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setMediaMode('slider')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                      mediaMode === 'slider'
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <MoveHorizontal className="w-3 h-3" />
                    <span>Before / Today Slider</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMediaMode('side-by-side')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                      mediaMode === 'side-by-side'
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Columns2 className="w-3 h-3" />
                    <span>Dual Split</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMediaMode('live-gps')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                      mediaMode === 'live-gps'
                        ? 'bg-cyan-600 text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Satellite className="w-3 h-3" />
                    <span>Live GPS Satellite</span>
                  </button>
                </div>

                {mediaMode !== 'live-gps' && (
                  <button
                    type="button"
                    onClick={() => setShowOverlayBoxes((v) => !v)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors ${
                      showOverlayBoxes
                        ? 'border-rose-500/50 bg-rose-500/10 text-rose-500'
                        : 'border-slate-300 dark:border-slate-700 text-slate-500'
                    }`}
                  >
                    <Eye className="w-3 h-3" />
                    <span>AI Detection Zones</span>
                  </button>
                )}
              </div>

              {/* Media Viewport */}
              <div className="p-4 pb-0">
                {mediaMode === 'slider' && (
                  <div
                    ref={stageRef}
                    onPointerDown={(e) => {
                      setDragging(true);
                      updateSliderFromX(e.clientX);
                    }}
                    onPointerMove={(e) => {
                      if (dragging) updateSliderFromX(e.clientX);
                    }}
                    onPointerUp={() => setDragging(false)}
                    onPointerLeave={() => setDragging(false)}
                    className="relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-slate-800 bg-slate-950 select-none cursor-ew-resize touch-none"
                  >
                    <img
                      src={satPair.afterImage}
                      alt={`${activeCity.name} today satellite observation`}
                      referrerPolicy="no-referrer"
                      draggable={false}
                      className="absolute inset-0 w-full h-full object-cover"
                    />

                    {/* Optional AI Hotspot Overlay Boxes on Today side */}
                    {showOverlayBoxes && (
                      <svg
                        viewBox="0 0 100 62"
                        preserveAspectRatio="none"
                        className="absolute inset-0 w-full h-full pointer-events-none"
                      >
                        <rect
                          x="26"
                          y="16"
                          width="28"
                          height="22"
                          fill="rgba(239,68,68,0.16)"
                          stroke="#ef4444"
                          strokeWidth="0.7"
                        />
                        <rect
                          x="58"
                          y="28"
                          width="22"
                          height="19"
                          fill="rgba(245,158,11,0.16)"
                          stroke="#f59e0b"
                          strokeWidth="0.7"
                        />
                      </svg>
                    )}

                    <div
                      style={{ clipPath: `inset(0 ${100 - sliderPct}% 0 0)` }}
                      className="absolute inset-0"
                    >
                      <img
                        src={satPair.beforeImage}
                        alt={`${activeCity.name} 2024 clean baseline`}
                        referrerPolicy="no-referrer"
                        draggable={false}
                        className="w-full h-full object-cover"
                      />
                    </div>

                    <div className="absolute top-2.5 left-2.5 z-10 rounded-md bg-slate-950/85 px-2 py-0.5 text-[10px] font-mono text-white pointer-events-none">
                      Before · {satPair.beforeDate}
                    </div>
                    <div className="absolute top-2.5 right-2.5 z-10 rounded-md bg-emerald-950/90 border border-emerald-500/40 px-2 py-0.5 text-[10px] font-mono text-emerald-300 pointer-events-none">
                      Today · {satPair.afterDate}
                    </div>

                    <div
                      style={{ left: `${sliderPct}%` }}
                      className="absolute inset-y-0 w-0.5 bg-emerald-400 shadow-[0_0_10px_rgba(16,185,129,0.9)] z-20 pointer-events-none"
                    >
                      <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-emerald-500 border-2 border-white flex items-center justify-center text-slate-950 shadow-lg">
                        <MoveHorizontal className="w-3.5 h-3.5" />
                      </div>
                    </div>
                  </div>
                )}

                {mediaMode === 'side-by-side' && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
                      <img
                        src={satPair.beforeImage}
                        alt={`${activeCity.name} 2024 baseline`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute bottom-2 left-2 rounded bg-slate-950/85 px-2 py-0.5 text-[10px] font-mono text-white">
                        Before · {satPair.beforeDate}
                      </div>
                    </div>
                    <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-emerald-500/40 bg-slate-950">
                      <img
                        src={satPair.afterImage}
                        alt={`${activeCity.name} 2026 today pass`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      {showOverlayBoxes && (
                        <svg viewBox="0 0 100 75" preserveAspectRatio="none" className="absolute inset-0 w-full h-full pointer-events-none">
                          <rect x="24" y="20" width="32" height="26" fill="rgba(239,68,68,0.16)" stroke="#ef4444" strokeWidth="0.9" />
                          <rect x="59" y="34" width="24" height="22" fill="rgba(245,158,11,0.16)" stroke="#f59e0b" strokeWidth="0.9" />
                        </svg>
                      )}
                      <div className="absolute bottom-2 left-2 rounded bg-emerald-950/90 border border-emerald-500/40 px-2 py-0.5 text-[10px] font-mono text-emerald-300">
                        Today · {satPair.afterDate}
                      </div>
                    </div>
                  </div>
                )}

                {mediaMode === 'live-gps' && (
                  <CitySatelliteLiveTwin
                    cityName={activeCity.name}
                    latitude={activeCity.latitude}
                    longitude={activeCity.longitude}
                    detections={activeCity.detections}
                    heightClass="h-[250px]"
                  />
                )}
              </div>

              <div className="p-5 flex-1 flex flex-col justify-between">
                <div>
                  <div className="text-xs font-mono text-emerald-600 dark:text-emerald-400">
                    {activeCity.latitude.toFixed(4)}° N, {activeCity.longitude.toFixed(4)}° E · {satPair.biomeLabel}
                  </div>
                  <h2 className="text-xl font-display font-bold text-slate-900 dark:text-white mt-1">
                    {activeCity.name}, {activeCity.state}
                  </h2>
                  {activeCity.municipal_body_name && (
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {activeCity.municipal_body_name}
                    </div>
                  )}
                </div>
                <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-3 gap-3 text-xs">
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">Area</div>
                    <div className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white mt-0.5">
                      {activeCity.area_sq_km} km²
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">Hotspots</div>
                    <div className="font-mono font-semibold tabular-nums text-rose-500 mt-0.5">
                      {activeCity.detections?.length ?? 0}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">Wards</div>
                    <div className="font-mono font-semibold tabular-nums text-cyan-500 mt-0.5">
                      {activeCity.wards?.length ?? 0}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-5 flex flex-col justify-between">
              <div>
                <div className="mb-3">
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    Historical Monitoring Trajectory — {activeCity.name}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    6-month Sentinel-2 waste hotspot progression (Jun – Nov 2026)
                  </p>
                </div>
                {activeCity.history && activeCity.history.length > 0 ? (
                  <ChartCanvas config={historyChartConfig} height={260} darkMode={darkMode} />
                ) : (
                  <div className="h-60 flex items-center justify-center text-xs text-slate-500 dark:text-slate-400">
                    Baseline monitoring initialized for {activeCity.name}.
                  </div>
                )}
              </div>

              {activeCity.history && activeCity.history.length > 0 && (
                <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-3 gap-3 text-xs">
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">Nov Affected Area</div>
                    <div className="font-mono font-semibold tabular-nums text-amber-500 mt-0.5">
                      {activeCity.history[activeCity.history.length - 1].affected_area_hectares} ha
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">Landfill Growth</div>
                    <div className="font-mono font-semibold tabular-nums text-rose-500 mt-0.5">
                      +{activeCity.history[activeCity.history.length - 1].landfill_growth_pct}%
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">Recyclable Hubs</div>
                    <div className="font-mono font-semibold tabular-nums text-emerald-500 mt-0.5">
                      {activeCity.history[activeCity.history.length - 1].recyclable_points}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Detected Hotspots & Remediation Table */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-5">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white mb-4">
              Detected Waste Hotspots &amp; High-Risk Locations ({activeCity.name})
            </h3>
            {activeCity.detections && activeCity.detections.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 pr-3 font-medium">Hotspot Title</th>
                      <th className="py-2.5 pr-3 font-medium">Category</th>
                      <th className="py-2.5 pr-3 font-medium">Risk Tier</th>
                      <th className="py-2.5 pr-3 font-medium">Coordinates</th>
                      <th className="py-2.5 pr-3 font-medium text-right">Area (m²)</th>
                      <th className="py-2.5 pr-3 font-medium">Remediation</th>
                      <th className="py-2.5 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                    {activeCity.detections.map((det) => (
                      <tr key={det.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-3 pr-3 font-medium text-slate-900 dark:text-slate-100">
                          {det.title}
                        </td>
                        <td className="py-3 pr-3 text-slate-600 dark:text-slate-300">{det.category}</td>
                        <td className="py-3 pr-3 font-medium text-slate-800 dark:text-slate-200">{det.risk_level}</td>
                        <td className="py-3 pr-3 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {det.latitude.toFixed(4)}° N, {det.longitude.toFixed(4)}° E
                        </td>
                        <td className="py-3 pr-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {Number(det.affected_area_sqm).toLocaleString()}
                        </td>
                        <td className="py-3 pr-3">
                          <select
                            value={det.status}
                            onChange={(e) => handleUpdateStatus(det, e.target.value as any)}
                            aria-label={`Update status for ${det.title}`}
                            className="rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 py-1 text-xs text-slate-800 dark:text-slate-200"
                          >
                            <option value="Active">Active</option>
                            <option value="In Remediation">In Remediation</option>
                            <option value="Cleared">Cleared</option>
                          </select>
                        </td>
                        <td className="py-3 text-right">
                          <button
                            type="button"
                            onClick={() => onSelectDetectionOnMap(det)}
                            className="inline-flex items-center gap-1 text-cyan-600 dark:text-cyan-400 hover:underline font-medium whitespace-nowrap"
                          >
                            <MapPin className="w-3.5 h-3.5" />
                            <span>Locate</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400 flex flex-col items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                <span>No waste hotspots logged yet for {activeCity.name}. Run an AI Satellite Scan to populate detections.</span>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
