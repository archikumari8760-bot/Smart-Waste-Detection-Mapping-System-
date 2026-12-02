import React, { useEffect, useState } from 'react';
import { Truck, Wind, Navigation, Send } from 'lucide-react';
import { apiFetch } from '../api';
import { AirTrafficRecord, AuthUser, City, StateInfo, VehicleRecord } from '../types';

interface TrafficPollutionViewProps {
  cities: City[];
  user: AuthUser | null;
  onRequireAuth: () => void;
  notify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function TrafficPollutionView({
  cities,
  user,
  onRequireAuth,
  notify,
}: TrafficPollutionViewProps) {
  const [states, setStates] = useState<StateInfo[]>([]);
  const [stateFilter, setStateFilter] = useState('all');
  const [cityFilter, setCityFilter] = useState('all');
  const [airTraffic, setAirTraffic] = useState<AirTrafficRecord[]>([]);
  const [vehicles, setVehicles] = useState<VehicleRecord[]>([]);

  const [selectedVehicleId, setSelectedVehicleId] = useState<number>(0);
  const [targetLocation, setTargetLocation] = useState('');
  const [dispatching, setDispatching] = useState(false);

  useEffect(() => {
    apiFetch<{ states: StateInfo[] }>('/api/india/states').then((r) => setStates(r.states)).catch(() => {});
  }, []);

  const loadTelemetry = () => {
    const params = new URLSearchParams();
    if (stateFilter !== 'all') params.set('stateId', stateFilter);
    if (cityFilter !== 'all') params.set('cityId', cityFilter);
    apiFetch<{ airTraffic: AirTrafficRecord[]; vehicles: VehicleRecord[] }>(`/api/traffic-pollution?${params.toString()}`)
      .then((res) => {
        setAirTraffic(res.airTraffic);
        setVehicles(res.vehicles);
        if (res.vehicles.length && !selectedVehicleId) {
          setSelectedVehicleId(res.vehicles[0].id);
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadTelemetry();
  }, [stateFilter, cityFilter]);

  const handleDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || user.role === 'Environmental Researcher') {
      onRequireAuth();
      notify('Sign in as National Admin, State Admin, or Municipal Authority to dispatch fleet vehicles.', 'info');
      return;
    }
    if (!selectedVehicleId || !targetLocation.trim()) return;
    setDispatching(true);
    try {
      await apiFetch('/api/vehicles/dispatch', {
        method: 'POST',
        body: JSON.stringify({
          vehicleId: selectedVehicleId,
          targetLocation: targetLocation.trim(),
        }),
      });
      notify(`Vehicle dispatched to ${targetLocation.trim()} and added to live collection queue.`, 'success');
      setTargetLocation('');
      loadTelemetry();
    } catch (err: any) {
      notify(err.message || 'Failed to dispatch vehicle.', 'error');
    } finally {
      setDispatching(false);
    }
  };

  const filteredCities = stateFilter === 'all' ? cities : cities.filter((c) => String(c.state_id) === stateFilter);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
          Traffic, Pollution &amp; Vehicle Dispatch Control
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Correlate AQI/PM2.5 hotspots with traffic corridor bottlenecks and dispatch GPS-tracked collection fleets.
        </p>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-4 items-center">
        <div>
          <label className="block text-[11px] font-mono uppercase text-slate-500 mb-1">State / UT</label>
          <select
            value={stateFilter}
            onChange={(e) => {
              setStateFilter(e.target.value);
              setCityFilter('all');
            }}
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

        <div>
          <label className="block text-[11px] font-mono uppercase text-slate-500 mb-1">City</label>
          <select
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
          >
            <option value="all">All Cities</option>
            {filteredCities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}, {c.state}
              </option>
            ))}
          </select>
        </div>

        <div className="text-xs text-slate-500 dark:text-slate-400">
          Showing <span className="font-mono font-semibold text-slate-900 dark:text-white">{airTraffic.length}</span> AQI/traffic corridors and{' '}
          <span className="font-mono font-semibold text-blue-500">{vehicles.length}</span> municipal vehicles.
        </div>
      </div>

      {/* Dispatch Vehicle Form + Route Advisory */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleDispatch}
          className="lg:col-span-5 rounded-xl border border-blue-500/30 bg-white dark:bg-[#0D1526] p-5 space-y-3.5"
        >
          <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Truck className="w-4 h-4 text-blue-500" />
            <span>Dispatch Vehicle to Critical Location</span>
          </h2>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Select Fleet Vehicle (BLUE)
            </label>
            <select
              value={selectedVehicleId}
              onChange={(e) => setSelectedVehicleId(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
            >
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.vehicle_number} · {v.city_name} ({v.status})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Target Hotspot / Ward Location
            </label>
            <input
              required
              value={targetLocation}
              onChange={(e) => setTargetLocation(e.target.value)}
              placeholder="e.g., Bairiya Riverbank Sector, Ward 42 Patna"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
          </div>
          <button
            type="submit"
            disabled={dispatching || vehicles.length === 0}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 py-2.5 text-xs font-semibold text-white transition-colors"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{dispatching ? 'Dispatching...' : 'Dispatch Vehicle & Log Collection'}</span>
          </button>
        </form>

        {/* Air Quality & Traffic Corridor Cards */}
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {airTraffic.slice(0, 4).map((a) => (
            <div
              key={a.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-4 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono text-cyan-600 dark:text-cyan-400">
                    {a.city_name}, {a.state_name}
                  </span>
                  <span
                    className={`text-xs font-mono font-bold ${
                      a.aqi >= 250 ? 'text-rose-500' : a.aqi >= 150 ? 'text-amber-500' : 'text-emerald-500'
                    }`}
                  >
                    AQI {a.aqi}
                  </span>
                </div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white mt-1 flex items-center gap-1.5">
                  <Wind className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="truncate">{a.location_name}</span>
                </h3>
                <div className="mt-3 grid grid-cols-4 gap-2 text-[11px] font-mono tabular-nums">
                  <div>
                    <div className="text-slate-500">PM2.5</div>
                    <div className="font-semibold text-slate-900 dark:text-white">{a.pm25}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">PM10</div>
                    <div className="font-semibold text-slate-900 dark:text-white">{a.pm10}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">NO2</div>
                    <div className="font-semibold text-slate-900 dark:text-white">{a.no2}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Traffic</div>
                    <div className="font-semibold text-amber-500">{a.congestion_pct}%</div>
                  </div>
                </div>
              </div>
              <div className="mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between">
                <span>
                  {a.congestion_level === 'Severe' || a.congestion_level === 'High'
                    ? 'Route Tip: Schedule off-peak haul (22:00–05:30)'
                    : 'Corridor clear for immediate compactor dispatch'}
                </span>
                <span className="font-mono">{a.data_origin}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Live GPS Fleet Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-5 overflow-x-auto">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
          <Navigation className="w-4 h-4 text-blue-500" />
          <span>Active Garbage Collection Fleet Telemetry (BLUE)</span>
        </h2>
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
              <th className="py-2.5 pr-3 font-medium">Vehicle Number</th>
              <th className="py-2.5 pr-3 font-medium">City &amp; State</th>
              <th className="py-2.5 pr-3 font-medium">Team / Type</th>
              <th className="py-2.5 pr-3 font-medium">Current Route</th>
              <th className="py-2.5 pr-3 font-medium text-right">Load (%)</th>
              <th className="py-2.5 pr-3 font-medium">GPS</th>
              <th className="py-2.5 font-medium">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
            {vehicles.map((v) => (
              <tr key={v.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                <td className="py-3 pr-3 font-mono font-semibold text-blue-600 dark:text-blue-400">
                  {v.vehicle_number}
                </td>
                <td className="py-3 pr-3 text-slate-700 dark:text-slate-200">
                  {v.city_name}, {v.state_name}
                </td>
                <td className="py-3 pr-3 text-slate-600 dark:text-slate-300">
                  {v.team_name} · {v.vehicle_type}
                </td>
                <td className="py-3 pr-3 text-slate-700 dark:text-slate-300">{v.route_label}</td>
                <td className="py-3 pr-3 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                  {v.load_pct}%
                </td>
                <td className="py-3 pr-3 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {v.latitude.toFixed(4)}° N, {v.longitude.toFixed(4)}° E
                </td>
                <td
                  className={`py-3 font-semibold ${
                    v.status === 'Collecting' || v.status === 'En Route'
                      ? 'text-blue-500'
                      : v.status === 'Idle'
                      ? 'text-emerald-500'
                      : 'text-amber-500'
                  }`}
                >
                  {v.status}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
