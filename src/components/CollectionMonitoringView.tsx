import { useEffect, useState } from 'react';
import { Truck, Radio, MapPin } from 'lucide-react';
import { apiFetch } from '../api';
import { AuthUser, City, CollectionRecord, DistrictInfo, StateInfo, VehicleRecord } from '../types';

interface CollectionMonitoringViewProps {
  cities: City[];
  user: AuthUser | null;
  onRequireAuth: () => void;
  notify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

interface CollectionSummary {
  totalCities: number;
  totalWards: number;
  totalLocations: number;
  totalWasteCollectedTons: number;
  totalWastePendingTons: number;
  criticalHotspots: number;
  activeVehicles: number;
  completedOperations: number;
  industrialWasteDailyTons: number;
  totalLandfills: number;
}

export function CollectionMonitoringView({
  cities,
  user,
  onRequireAuth,
  notify,
}: CollectionMonitoringViewProps) {
  const [states, setStates] = useState<StateInfo[]>([]);
  const [districts, setDistricts] = useState<DistrictInfo[]>([]);
  const [collections, setCollections] = useState<CollectionRecord[]>([]);
  const [vehicles, setVehicles] = useState<VehicleRecord[]>([]);
  const [selectedVehicle, setSelectedVehicle] = useState<VehicleRecord | null>(null);
  const [summary, setSummary] = useState<CollectionSummary | null>(null);
  const [sseActive, setSseActive] = useState<boolean>(false);

  const [stateFilter, setStateFilter] = useState<string>('all');
  const [districtFilter, setDistrictFilter] = useState<string>('all');
  const [cityFilter, setCityFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<string>('');

  useEffect(() => {
    apiFetch<{ states: StateInfo[] }>('/api/india/states')
      .then((res) => setStates(res.states))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const q = stateFilter !== 'all' ? `?stateId=${stateFilter}` : '';
    apiFetch<{ districts: DistrictInfo[] }>(`/api/india/hierarchy${q}`)
      .then((res) => setDistricts(res.districts))
      .catch(() => {});
  }, [stateFilter]);

  const loadCollections = () => {
    const params = new URLSearchParams();
    if (stateFilter !== 'all') params.set('stateId', stateFilter);
    if (districtFilter !== 'all') params.set('districtId', districtFilter);
    if (cityFilter !== 'all') params.set('cityId', cityFilter);
    if (categoryFilter !== 'all') params.set('category', categoryFilter);
    if (statusFilter !== 'all') params.set('status', statusFilter);
    if (dateFilter) params.set('date', dateFilter);

    apiFetch<{ collections: CollectionRecord[]; summary: CollectionSummary }>(
      `/api/collections?${params.toString()}`
    )
      .then((res) => {
        setCollections(res.collections);
        setSummary(res.summary);
      })
      .catch(() => {});

    const vParams = new URLSearchParams();
    if (stateFilter !== 'all') vParams.set('stateId', stateFilter);
    if (cityFilter !== 'all') vParams.set('cityId', cityFilter);
    apiFetch<{ vehicles: VehicleRecord[] }>(`/api/traffic-pollution?${vParams.toString()}`)
      .then((res) => setVehicles(res.vehicles))
      .catch(() => {});
  };

  useEffect(() => {
    loadCollections();
  }, [stateFilter, districtFilter, cityFilter, categoryFilter, statusFilter, dateFilter]);

  useEffect(() => {
    const es = new EventSource('/api/live/stream');
    es.addEventListener('connected', () => setSseActive(true));
    es.addEventListener('collection:updated', loadCollections);
    es.addEventListener('vehicle:gps', loadCollections);
    es.addEventListener('report:created', loadCollections);
    es.onerror = () => setSseActive(false);
    return () => es.close();
  }, [stateFilter, districtFilter, cityFilter, categoryFilter, statusFilter, dateFilter]);

  const handleStatusChange = async (rec: CollectionRecord, nextStatus: CollectionRecord['status']) => {
    if (
      !user ||
      !['National Administrator', 'State Administrator', 'Municipal Authority'].includes(
        user.role
      )
    ) {
      onRequireAuth();
      notify('Sign in as Municipal Authority, State Admin, or National Admin to update collection status.', 'info');
      return;
    }
    try {
      await apiFetch(`/api/collections/${rec.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      loadCollections();
      notify(`Updated ${rec.location_name} to ${nextStatus}.`, 'success');
    } catch (err: any) {
      notify(err.message || 'Failed to update status.', 'error');
    }
  };

  const statusPill = (status: CollectionRecord['status']) => {
    if (status === 'Collected') return <span className="text-emerald-500 font-semibold">● Collected (Green)</span>;
    if (status === 'Pending') return <span className="text-amber-500 font-semibold">▲ Pending (Yellow)</span>;
    if (status === 'Overdue') return <span className="text-rose-500 font-semibold">✖ Overdue (Red)</span>;
    return <span className="text-blue-400 font-semibold">◆ Collecting (Blue)</span>;
  };

  const totalVehicles = vehicles.length;
  const activeDutyVehicles = vehicles.filter((v) => v.status === 'Collecting' || v.status === 'En Route').length;
  const availableIdleVehicles = vehicles.filter((v) => v.status === 'Idle').length;
  const gpsLiveCount = vehicles.filter((v) => v.gps_connected === 1).length;
  const pendingCount = collections.filter((c) => c.status === 'Pending' || c.status === 'Overdue').length;

  const nationalCards = [
    { label: 'Total Vehicles', value: totalVehicles, accent: 'text-blue-400' },
    { label: 'Active On Duty', value: activeDutyVehicles, accent: 'text-cyan-400' },
    { label: 'Available (Idle)', value: availableIdleVehicles, accent: 'text-emerald-400' },
    { label: 'Live GPS Connected', value: gpsLiveCount, accent: gpsLiveCount > 0 ? 'text-emerald-500' : 'text-amber-500' },
    { label: 'Completed Ops', value: summary?.completedOperations ?? 0, accent: 'text-emerald-500' },
    { label: 'Pending Collection', value: pendingCount, accent: 'text-amber-500' },
    { label: 'Critical Awaiting', value: summary?.criticalHotspots ?? 0, accent: 'text-rose-500' },
    { label: 'Cleared Tonnage', value: `${summary?.totalWasteCollectedTons ?? 0} t`, accent: 'text-emerald-500' },
    { label: 'Pending Tonnage', value: `${summary?.totalWastePendingTons ?? 0} t`, accent: 'text-amber-400' },
    { label: 'Monitored Wards', value: summary?.totalWards ?? 0 },
  ];

  const filteredCities = cities.filter(
    (c) => stateFilter === 'all' || String(c.state_id) === stateFilter
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
            INDIA LIVE GARBAGE COLLECTION MONITORING
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            National, state, district, city, and ward-level garbage pickup schedules, GPS vehicle fleet, and overdue alerts.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] px-3 py-1.5 text-xs font-mono self-start">
          <Radio className={`w-3.5 h-3.5 ${sseActive ? 'text-emerald-500' : 'text-slate-400'}`} />
          <span className={sseActive ? 'text-emerald-500' : 'text-slate-400'}>
            {sseActive ? 'SSE Auto-Sync Active' : 'Connecting Stream...'}
          </span>
        </div>
      </div>

      {/* 10 National Fleet & Collection KPI Cards (§7) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        {nationalCards.map((c) => (
          <div key={c.label} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-4">
            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">{c.label}</div>
            <div className={`mt-1.5 text-xl font-mono font-bold tabular-nums ${c.accent || 'text-slate-900 dark:text-white'}`}>
              {c.value}
            </div>
          </div>
        ))}
      </div>

      {/* Live Vehicle GPS Fleet & Assignment Panel (§7) */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Truck className="w-4 h-4 text-blue-500" />
              <span>Garbage Collection Vehicles &amp; GPS Telemetry</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {gpsLiveCount > 0
                ? `${gpsLiveCount} vehicle(s) transmitting live GPS coordinates.`
                : 'Hardware GPS feed currently unconnected — showing municipal route assignments (vehicles are not marked live without real GPS pings).'}
            </p>
          </div>
          <span className="text-[11px] font-mono text-blue-400">
            Click any vehicle to inspect 8 GPS &amp; crew fields
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {vehicles.slice(0, 9).map((v) => {
            const active = selectedVehicle?.id === v.id;
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => setSelectedVehicle(active ? null : v)}
                className={`text-left rounded-xl border p-3.5 transition-colors ${
                  active
                    ? 'border-blue-500 bg-blue-500/10'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 hover:border-blue-500/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                    {v.vehicle_number}
                  </span>
                  <span
                    className={`text-[10px] font-mono font-semibold ${
                      v.gps_connected ? 'text-emerald-500' : 'text-amber-500'
                    }`}
                  >
                    {v.gps_connected ? '● LIVE GPS' : '○ GPS Offline'}
                  </span>
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300 mt-1 truncate">
                  {v.city_name}, {v.state_name} · {v.vehicle_type}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                  {v.status} · {v.assigned_hotspot || v.route_label}
                </div>
              </button>
            );
          })}
        </div>

        {selectedVehicle && (
          <div className="rounded-xl border border-blue-500/40 bg-slate-950/60 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div><span className="text-slate-400 block">Registration No.</span><strong className="font-mono text-white">{selectedVehicle.vehicle_number}</strong></div>
            <div><span className="text-slate-400 block">Vehicle Type</span><strong className="text-slate-200">{selectedVehicle.vehicle_type}</strong></div>
            <div><span className="text-slate-400 block">Assigned Ward</span><strong className="text-slate-200">{selectedVehicle.ward_number || 'Citywide Zone'}</strong></div>
            <div><span className="text-slate-400 block">Driver / Team</span><strong className="text-slate-200">{selectedVehicle.driver_name || selectedVehicle.team_name}</strong></div>
            <div><span className="text-slate-400 block">GPS Location</span><strong className="font-mono text-cyan-400">{selectedVehicle.latitude.toFixed(4)}° N, {selectedVehicle.longitude.toFixed(4)}° E</strong></div>
            <div><span className="text-slate-400 block">Assigned Hotspot</span><strong className="text-slate-200">{selectedVehicle.assigned_hotspot || selectedVehicle.route_label}</strong></div>
            <div><span className="text-slate-400 block">Collection Status</span><strong className="text-emerald-400">{selectedVehicle.status} ({selectedVehicle.load_pct}% load)</strong></div>
            <div>
              <span className="text-slate-400 block">Last GPS Update</span>
              <strong className="font-mono text-slate-300">
                {selectedVehicle.gps_connected ? selectedVehicle.last_gps_at : 'GPS Not Connected'}
              </strong>
            </div>
          </div>
        )}
      </div>

      {/* Aerial Drone Fleet & Transfer Station Feed */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-4 aspect-[16/9] lg:aspect-auto bg-slate-900 overflow-hidden relative">
          <img
            src="/src/assets/images/drone_collection_fleet_india_1796230872962.jpg"
            alt="Aerial drone feed of municipal garbage transfer hub and tipper trucks"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-transparent" />
          <span className="absolute bottom-2.5 left-3 text-[11px] font-mono text-emerald-300">
            UAV Fleet Overflight · Transfer Hub Sync
          </span>
        </div>
        <div className="lg:col-span-8 p-5 flex flex-col justify-between gap-3">
          <div>
            <div className="text-xs font-mono text-cyan-600 dark:text-cyan-400">
              Aerial Logistics Verification
            </div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white mt-0.5">
              Drone-Verified Transfer Stations &amp; Tipper Dispatch Alignment
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed max-w-2xl">
              Scheduled ward pickups are cross-checked against overhead drone hub audits and GPS gateway pings so overdue wards receive immediate rerouted capacity.
            </p>
          </div>
          <div className="flex flex-wrap gap-6 text-xs font-mono tabular-nums pt-1 border-t border-slate-200/80 dark:border-slate-800">
            <div>
              <span className="text-slate-500 dark:text-slate-400">Fleet Dispatched: </span>
              <span className="font-semibold text-blue-500">{summary?.activeVehicles ?? 0} Trucks</span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400">Cleared Tonnage: </span>
              <span className="font-semibold text-emerald-500">{summary?.totalWasteCollectedTons ?? 0} t</span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400">Pending Backlog: </span>
              <span className="font-semibold text-amber-500">{summary?.totalWastePendingTons ?? 0} t</span>
            </div>
          </div>
        </div>
      </div>

      {/* Multi-level Filter Bar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
        <select
          value={stateFilter}
          onChange={(e) => {
            setStateFilter(e.target.value);
            setDistrictFilter('all');
            setCityFilter('all');
          }}
          aria-label="Filter by State"
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
        >
          <option value="all">All India (36 States/UTs)</option>
          {states.map((s) => (
            <option key={s.id} value={String(s.id)}>{s.name}</option>
          ))}
        </select>

        <select
          value={districtFilter}
          onChange={(e) => setDistrictFilter(e.target.value)}
          aria-label="Filter by District"
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
        >
          <option value="all">All Districts</option>
          {districts.map((d) => (
            <option key={d.id} value={String(d.id)}>{d.name}</option>
          ))}
        </select>

        <select
          value={cityFilter}
          onChange={(e) => setCityFilter(e.target.value)}
          aria-label="Filter by City"
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
        >
          <option value="all">All Cities</option>
          {filteredCities.map((c) => (
            <option key={c.id} value={String(c.id)}>{c.name}</option>
          ))}
        </select>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Filter by Waste Category"
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
        >
          <option value="all">All Waste Categories</option>
          <option value="Mixed Waste">Mixed Waste</option>
          <option value="Plastic Waste">Plastic Waste</option>
          <option value="Open Garbage Dumps">Open Garbage Dumps</option>
          <option value="Solid Waste">Solid Waste</option>
          <option value="Construction Waste">Construction Waste</option>
          <option value="Industrial Waste">Industrial Waste</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by Collection Status"
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
        >
          <option value="all">All Statuses</option>
          <option value="Overdue">Overdue (Red)</option>
          <option value="Pending">Pending (Yellow)</option>
          <option value="Collecting">Collecting (Blue)</option>
          <option value="Collected">Collected (Green)</option>
        </select>

        <input
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          aria-label="Filter by collection date"
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
        />
      </div>

      {/* Collection Operations Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-5 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th className="py-2.5 pr-3 font-medium">Location · City</th>
                <th className="py-2.5 pr-3 font-medium">Ward</th>
                <th className="py-2.5 pr-3 font-medium">Category</th>
                <th className="py-2.5 pr-3 font-medium text-right">Qty (t)</th>
                <th className="py-2.5 pr-3 font-medium">Date · Sched / Actual</th>
                <th className="py-2.5 pr-3 font-medium">Vehicle · Team</th>
                <th className="py-2.5 pr-3 font-medium">Authority</th>
                <th className="py-2.5 pr-3 font-medium">Status</th>
                <th className="py-2.5 font-medium text-right">Update</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
              {collections.map((rec) => (
                <tr key={rec.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 pr-3">
                    <div className="font-medium text-slate-900 dark:text-white flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-emerald-500 shrink-0" />
                      <span>{rec.location_name}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {rec.city_name}, {rec.state_name} · {rec.data_origin}
                    </div>
                  </td>
                  <td className="py-2.5 pr-3 font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {rec.ward_number || 'Central'}
                  </td>
                  <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {rec.waste_category}
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                    {rec.estimated_qty_tons}
                  </td>
                  <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {rec.collection_date} · {rec.scheduled_time} / {rec.actual_time || '--:--'}
                  </td>
                  <td className="py-2.5 pr-3 whitespace-nowrap">
                    <div className="font-mono text-cyan-600 dark:text-cyan-400">{rec.vehicle_number}</div>
                    <div className="text-[11px] text-slate-500">{rec.assigned_team}</div>
                  </td>
                  <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-300 max-w-[160px] truncate">
                    {rec.responsible_authority}
                  </td>
                  <td className="py-2.5 pr-3 whitespace-nowrap">{statusPill(rec.status)}</td>
                  <td className="py-2.5 text-right">
                    <select
                      value={rec.status}
                      onChange={(e) => handleStatusChange(rec, e.target.value as CollectionRecord['status'])}
                      aria-label={`Update status for ${rec.location_name}`}
                      className="rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 py-1 text-xs text-slate-900 dark:text-white"
                    >
                      <option value="Overdue">Overdue</option>
                      <option value="Pending">Pending</option>
                      <option value="Collecting">Collecting</option>
                      <option value="Collected">Collected</option>
                    </select>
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
