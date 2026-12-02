import React, { useEffect, useMemo, useState } from 'react';
import {
  Phone,
  Mail,
  MapPin,
  Flag,
  Truck,
  Edit3,
  Plus,
  Search,
  ShieldCheck,
  ExternalLink,
  Copy,
  RotateCcw,
  AlertTriangle,
} from 'lucide-react';
import { apiFetch } from '../api';
import { AuthUser, City, DistrictInfo, StateInfo, WardDirectoryItem } from '../types';

interface MunicipalDirectoryViewProps {
  cities: City[];
  initialCityId?: number | null;
  user: AuthUser | null;
  onRequireAuth: () => void;
  onViewWardOnMap: (ward: WardDirectoryItem) => void;
  onOpenReportModal: (opts: { cityId: number; wardId: number; mode: 'Report Garbage' | 'Request Collection' }) => void;
  notify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function MunicipalDirectoryView({
  cities,
  initialCityId,
  user,
  onRequireAuth,
  onViewWardOnMap,
  onOpenReportModal,
  notify,
}: MunicipalDirectoryViewProps) {
  const [states, setStates] = useState<StateInfo[]>([]);
  const [districts, setDistricts] = useState<DistrictInfo[]>([]);
  const [directoryCities, setDirectoryCities] = useState<City[]>(cities);

  const [stateFilter, setStateFilter] = useState<string>('all');
  const [districtFilter, setDistrictFilter] = useState<string>('all');
  const [cityFilter, setCityFilter] = useState<string>(initialCityId ? String(initialCityId) : 'all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'Critical' | 'Moderate' | 'Clean'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [wards, setWards] = useState<WardDirectoryItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editingWard, setEditingWard] = useState<WardDirectoryItem | null>(null);
  const [showAddWard, setShowAddWard] = useState<boolean>(false);

  const [newWardCityId, setNewWardCityId] = useState<number>(initialCityId || cities[0]?.id || 1);
  const [newWardNum, setNewWardNum] = useState('');
  const [newWardName, setNewWardName] = useState('');
  const [newWardStatus, setNewWardStatus] = useState<'Clean' | 'Moderate' | 'Critical'>('Moderate');
  const [newWardHelpline, setNewWardHelpline] = useState('1969');
  const [newWardOfficer, setNewWardOfficer] = useState('');
  const [newWardInspector, setNewWardInspector] = useState('');
  const [newWardAddress, setNewWardAddress] = useState('');
  const [newWardEmail, setNewWardEmail] = useState('');
  const [submittingWard, setSubmittingWard] = useState(false);

  // Sync directory cities with parent prop or load directly if parent list is empty
  useEffect(() => {
    if (cities.length > 0) {
      setDirectoryCities(cities);
    }
  }, [cities]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (stateFilter !== 'all') params.set('stateId', stateFilter);
    apiFetch<{ states: StateInfo[]; districts: DistrictInfo[]; cities: City[] }>(
      `/api/india/hierarchy?${params.toString()}`
    )
      .then((res) => {
        setStates(res.states);
        setDistricts(res.districts);
        if (stateFilter === 'all' && res.cities.length > 0) {
          setDirectoryCities(res.cities);
        }
      })
      .catch(() => {});
  }, [stateFilter]);

  useEffect(() => {
    if (!initialCityId) return;
    setCityFilter(String(initialCityId));
    const matched = directoryCities.find((c) => c.id === initialCityId);
    if (matched?.state_id) {
      setStateFilter(String(matched.state_id));
    }
    setDistrictFilter('all');
  }, [initialCityId, directoryCities]);

  useEffect(() => {
    if (directoryCities.length > 0 && !directoryCities.some((c) => c.id === newWardCityId)) {
      setNewWardCityId(directoryCities[0].id);
    }
  }, [directoryCities, newWardCityId]);

  const loadWards = () => {
    setLoading(true);
    setLoadError(null);
    const params = new URLSearchParams();
    if (stateFilter !== 'all') params.set('stateId', stateFilter);
    if (districtFilter !== 'all') params.set('districtId', districtFilter);
    if (cityFilter !== 'all') params.set('cityId', cityFilter);
    if (searchQuery.trim()) params.set('search', searchQuery.trim());

    apiFetch<{ wards: WardDirectoryItem[] }>(`/api/wards?${params.toString()}`)
      .then((res) => {
        setWards(Array.isArray(res.wards) ? res.wards : []);
      })
      .catch((err: any) => {
        setLoadError(err?.message || 'Unable to fetch Municipal Ward Directory.');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadWards();
  }, [stateFilter, districtFilter, cityFilter, searchQuery]);

  const canEditDirectory = Boolean(
    user &&
      ['National Administrator', 'Administrator', 'State Administrator', 'Municipal Authority'].includes(
        user.role
      )
  );

  const handleSaveWardEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingWard) return;
    try {
      await apiFetch(`/api/wards/${editingWard.id}`, {
        method: 'PATCH',
        body: JSON.stringify(editingWard),
      });
      notify(`Updated verified directory record for ${editingWard.ward_number}.`, 'success');
      setEditingWard(null);
      loadWards();
    } catch (err: any) {
      notify(err.message || 'Failed to update ward.', 'error');
    }
  };

  const handleQuickStatusUpdate = async (
    ward: WardDirectoryItem,
    nextStatus: 'Clean' | 'Moderate' | 'Critical'
  ) => {
    if (!canEditDirectory) {
      onRequireAuth();
      notify('Sign in as Administrator or Municipal Authority to update ward status.', 'info');
      return;
    }
    try {
      await apiFetch(`/api/wards/${ward.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ cleanliness_status: nextStatus }),
      });
      notify(`${ward.ward_number} status updated to ${nextStatus}.`, 'success');
      loadWards();
    } catch (err: any) {
      notify(err.message || 'Failed to update ward status.', 'error');
    }
  };

  const handleAddWard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditDirectory) {
      onRequireAuth();
      notify('Sign in as Administrator or Municipal Authority to add wards.', 'info');
      return;
    }
    setSubmittingWard(true);
    try {
      await apiFetch('/api/wards', {
        method: 'POST',
        body: JSON.stringify({
          cityId: newWardCityId,
          wardNumber: newWardNum,
          wardName: newWardName,
          cleanlinessStatus: newWardStatus,
          helplineNumber: newWardHelpline || '1969',
          municipalOfficerName: newWardOfficer.trim() || undefined,
          sanitationInspectorName: newWardInspector.trim() || undefined,
          officeAddress: newWardAddress.trim() || undefined,
          officialEmail: newWardEmail.trim() || undefined,
        }),
      });
      notify(`Added ${newWardNum} to Municipal Directory.`, 'success');
      setShowAddWard(false);
      setNewWardNum('');
      setNewWardName('');
      setNewWardOfficer('');
      setNewWardInspector('');
      setNewWardAddress('');
      setNewWardEmail('');
      loadWards();
    } catch (err: any) {
      notify(err.message || 'Failed to add ward.', 'error');
    } finally {
      setSubmittingWard(false);
    }
  };

  const getDialNumber = (w: WardDirectoryItem): string | null => {
    const candidates = [
      w.helpline_number,
      w.department_phone,
      w.sanitation_inspector_phone,
      w.councillor_phone,
    ];
    for (const c of candidates) {
      if (c && c !== 'Not Available') {
        const cleaned = c.replace(/[^0-9+]/g, '');
        if (cleaned.length >= 3) return cleaned;
      }
    }
    return null;
  };

  const handleCopyText = (val: string, label: string) => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(val).catch(() => {});
    }
    notify(`${label} copied: ${val}`, 'info');
  };

  const resetAllFilters = () => {
    setStateFilter('all');
    setDistrictFilter('all');
    setCityFilter('all');
    setStatusFilter('all');
    setSearchQuery('');
  };

  const filteredCities = useMemo(() => {
    return directoryCities.filter(
      (c) =>
        (stateFilter === 'all' || String(c.state_id) === stateFilter) &&
        (districtFilter === 'all' || String(c.district_id) === districtFilter)
    );
  }, [directoryCities, stateFilter, districtFilter]);

  const visibleWards = useMemo(() => {
    if (statusFilter === 'all') return wards;
    return wards.filter((w) => w.cleanliness_status === statusFilter);
  }, [wards, statusFilter]);

  const summary = useMemo(() => {
    const citySet = new Set(visibleWards.map((w) => w.city_id));
    const critical = visibleWards.filter((w) => w.cleanliness_status === 'Critical').length;
    const clean = visibleWards.filter((w) => w.cleanliness_status === 'Clean').length;
    return {
      total: visibleWards.length,
      citiesCovered: citySet.size,
      critical,
      clean,
    };
  }, [visibleWards]);

  const hasActiveFilters =
    stateFilter !== 'all' ||
    districtFilter !== 'all' ||
    cityFilter !== 'all' ||
    statusFilter !== 'all' ||
    searchQuery.trim().length > 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
            INDIA MUNICIPAL &amp; SANITATION DIRECTORY
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Official municipal helplines, zonal SWM desks, portals, and ward sanitation records across all 36 States &amp; Union Territories. Personal mobile numbers not publicly verified remain marked &ldquo;Not Available&rdquo;.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start">
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-emerald-500 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Filters</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowAddWard((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{showAddWard ? 'Close Form' : 'Add Ward Record'}</span>
          </button>
        </div>
      </div>

      {/* Summary Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Matching Ward Records</div>
          <div className="mt-1 text-2xl font-mono font-bold tabular-nums text-slate-900 dark:text-white">
            {summary.total}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Municipal Bodies Shown</div>
          <div className="mt-1 text-2xl font-mono font-bold tabular-nums text-cyan-600 dark:text-cyan-400">
            {summary.citiesCovered}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Critical Attention Wards</div>
          <div className="mt-1 text-2xl font-mono font-bold tabular-nums text-rose-500">
            {summary.critical}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Clean Verified Wards</div>
          <div className="mt-1 text-2xl font-mono font-bold tabular-nums text-emerald-500">
            {summary.clean}
          </div>
        </div>
      </div>

      {/* Add Ward Record Form */}
      {showAddWard && (
        <form
          onSubmit={handleAddWard}
          className="rounded-xl border border-emerald-500/40 bg-white dark:bg-[#0D1526] p-5 space-y-4 text-xs"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Add Municipal Ward &amp; Control Room Record
              </h2>
              <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                Persists directly into SQLite and updates the Pan-India Smart Waste Map.
              </p>
            </div>
            {!canEditDirectory && (
              <button
                type="button"
                onClick={onRequireAuth}
                className="rounded-lg bg-amber-600 hover:bg-amber-500 px-3 py-1.5 font-semibold text-white self-start whitespace-nowrap"
              >
                Sign In as Admin / Authority to Save
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">City / Municipal Body</label>
              <select
                value={newWardCityId}
                onChange={(e) => setNewWardCityId(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
              >
                {directoryCities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}, {c.state}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">Ward Number</label>
              <input
                required
                value={newWardNum}
                onChange={(e) => setNewWardNum(e.target.value)}
                placeholder="Ward 22 / Zone IV"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">Ward Name</label>
              <input
                required
                value={newWardName}
                onChange={(e) => setNewWardName(e.target.value)}
                placeholder="Andheri West / Market Sector"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">Cleanliness Status</label>
              <select
                value={newWardStatus}
                onChange={(e) => setNewWardStatus(e.target.value as 'Clean' | 'Moderate' | 'Critical')}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
              >
                <option value="Clean">Clean</option>
                <option value="Moderate">Moderate</option>
                <option value="Critical">Critical</option>
              </select>
            </div>

            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">Official Helpline</label>
              <input
                required
                value={newWardHelpline}
                onChange={(e) => setNewWardHelpline(e.target.value)}
                placeholder="1916 / 1969"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 font-mono text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">Municipal Officer / Desk</label>
              <input
                value={newWardOfficer}
                onChange={(e) => setNewWardOfficer(e.target.value)}
                placeholder="Zonal SWM Officer"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">Sanitation Inspector</label>
              <input
                value={newWardInspector}
                onChange={(e) => setNewWardInspector(e.target.value)}
                placeholder="Ward Sanitary Inspector Desk"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">Official Email (Optional)</label>
              <input
                value={newWardEmail}
                onChange={(e) => setNewWardEmail(e.target.value)}
                placeholder="Not Available"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">Ward Office Address</label>
              <input
                value={newWardAddress}
                onChange={(e) => setNewWardAddress(e.target.value)}
                placeholder="Zonal Municipal Office Address"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                disabled={submittingWard}
                className="w-full rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-4 py-2 font-semibold text-white transition-colors"
              >
                {submittingWard ? 'Saving...' : 'Save Ward Record'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Multi-Tier Filter & Search Bar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search ward, city, helpline, address..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
            />
          </div>

          <select
            value={stateFilter}
            onChange={(e) => {
              setStateFilter(e.target.value);
              setDistrictFilter('all');
              setCityFilter('all');
            }}
            aria-label="Filter directory by state"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
          >
            <option value="all">All 36 States &amp; UTs</option>
            {states.map((s) => (
              <option key={s.id} value={String(s.id)}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            value={districtFilter}
            onChange={(e) => {
              setDistrictFilter(e.target.value);
              setCityFilter('all');
            }}
            aria-label="Filter directory by district"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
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
            onChange={(e) => setCityFilter(e.target.value)}
            aria-label="Filter directory by city"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
          >
            <option value="all">All Cities / Municipal Bodies ({filteredCities.length})</option>
            {filteredCities.map((c) => (
              <option key={c.id} value={String(c.id)}>
                {c.name} — {c.municipal_body_name || c.body_type}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200/80 dark:border-slate-800">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            {(['all', 'Critical', 'Moderate', 'Clean'] as const).map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => setStatusFilter(tier)}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  statusFilter === tier
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tier === 'all' ? 'All Statuses' : tier}
              </button>
            ))}
          </div>

          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            Showing {visibleWards.length} ward record(s)
          </span>
        </div>
      </div>

      {/* API Error Recovery State */}
      {loadError && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 text-rose-600 dark:text-rose-300">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{loadError}</span>
          </div>
          <button
            type="button"
            onClick={loadWards}
            className="rounded-lg bg-rose-600 hover:bg-rose-500 px-3.5 py-1.5 font-semibold text-white self-start whitespace-nowrap"
          >
            Retry Directory Load
          </button>
        </div>
      )}

      {/* Ward Directory Cards */}
      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 animate-pulse">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-64 rounded-xl bg-slate-200 dark:bg-slate-800/60" />
          ))}
        </div>
      ) : visibleWards.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-10 text-center space-y-3">
          <div className="text-sm text-slate-600 dark:text-slate-300">
            No ward records matched the active filter criteria.
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-semibold text-white transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Show All 36 States &amp; Wards</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {visibleWards.map((w) => {
            const dial = getDialNumber(w);
            const hasEmail = Boolean(w.official_email && w.official_email !== 'Not Available');
            return (
              <div
                key={w.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-5 flex flex-col justify-between space-y-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                    <div>
                      <div className="text-xs font-mono text-emerald-600 dark:text-emerald-400">
                        {w.state_name} · {w.district_name || w.city_name} · {w.ward_number}
                      </div>
                      <h2 className="text-base font-semibold text-slate-900 dark:text-white mt-0.5">
                        {w.ward_name}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {w.municipal_body_name || `${w.city_name} ${w.body_type || 'Municipal Body'}`}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {canEditDirectory ? (
                        <select
                          value={w.cleanliness_status}
                          onChange={(e) =>
                            handleQuickStatusUpdate(
                              w,
                              e.target.value as 'Clean' | 'Moderate' | 'Critical'
                            )
                          }
                          aria-label={`Change cleanliness status for ${w.ward_number}`}
                          className={`rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 py-1 text-xs font-medium ${
                            w.cleanliness_status === 'Critical'
                              ? 'text-rose-500'
                              : w.cleanliness_status === 'Moderate'
                              ? 'text-amber-500'
                              : 'text-emerald-500'
                          }`}
                        >
                          <option value="Clean">● Clean</option>
                          <option value="Moderate">▲ Moderate</option>
                          <option value="Critical">✖ Critical</option>
                        </select>
                      ) : (
                        <span
                          className={`text-xs font-medium ${
                            w.cleanliness_status === 'Critical'
                              ? 'text-rose-500'
                              : w.cleanliness_status === 'Moderate'
                              ? 'text-amber-500'
                              : 'text-emerald-500'
                          }`}
                        >
                          {w.cleanliness_status === 'Critical'
                            ? '✖ Critical'
                            : w.cleanliness_status === 'Moderate'
                            ? '▲ Moderate'
                            : '● Clean'}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          if (!canEditDirectory) {
                            onRequireAuth();
                            notify('Sign in as Administrator or Municipal Authority to edit officer contacts.', 'info');
                            return;
                          }
                          setEditingWard({ ...w });
                        }}
                        title="Update verified officer contact"
                        aria-label={`Edit ${w.ward_number}`}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-emerald-500"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Ward Officer & Control Room Fields */}
                  <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-xs">
                    <div>
                      <span className="text-slate-400">Ward Office / Councillor:</span>{' '}
                      <span className="text-slate-800 dark:text-slate-200 font-medium">{w.councillor_name}</span>
                    </div>
                    <div>
                      <span className="text-slate-400">Councillor Phone:</span>{' '}
                      <span className="font-mono text-slate-700 dark:text-slate-300">{w.councillor_phone}</span>
                    </div>
                    <div>
                      <span className="text-slate-400">Sanitation Inspector:</span>{' '}
                      <span className="text-slate-800 dark:text-slate-200 font-medium">{w.sanitation_inspector_name}</span>
                    </div>
                    <div>
                      <span className="text-slate-400">Inspector Phone:</span>{' '}
                      <span className="font-mono text-slate-700 dark:text-slate-300">{w.sanitation_inspector_phone}</span>
                    </div>
                    <div>
                      <span className="text-slate-400">Municipal Officer:</span>{' '}
                      <span className="text-slate-800 dark:text-slate-200 font-medium">{w.municipal_officer_name}</span>
                    </div>
                    <div>
                      <span className="text-slate-400">Control Desk:</span>{' '}
                      <span className="font-mono text-slate-700 dark:text-slate-300">{w.department_phone}</span>
                    </div>
                    <div>
                      <span className="text-slate-400">Collection Supervisor:</span>{' '}
                      <span className="text-slate-800 dark:text-slate-200 font-medium">{w.collection_supervisor}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-slate-400">Official Helpline:</span>
                      <span className="font-mono font-semibold text-cyan-600 dark:text-cyan-400 tabular-nums">
                        {w.helpline_number}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyText(w.helpline_number, 'Official helpline')}
                        aria-label={`Copy helpline ${w.helpline_number}`}
                        className="p-0.5 text-slate-400 hover:text-cyan-400"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="sm:col-span-2">
                      <span className="text-slate-400">Ward Office Address:</span>{' '}
                      <span className="text-slate-700 dark:text-slate-300">{w.office_address}</span>
                    </div>
                    <div className="sm:col-span-2">
                      <span className="text-slate-400">Official Email:</span>{' '}
                      <span className="font-mono text-slate-700 dark:text-slate-300">{w.official_email}</span>
                    </div>
                  </div>

                  {/* Verification Source & Date */}
                  <div className="mt-3 pt-2.5 border-t border-slate-200/70 dark:border-slate-800/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                      Source: {w.contact_source}
                    </span>
                    <span className="font-mono tabular-nums">Verified: {w.last_verified}</span>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {dial ? (
                    <a
                      href={`tel:${dial}`}
                      onClick={() => handleCopyText(dial, 'Municipal helpline')}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>Call ({dial})</span>
                    </a>
                  ) : (
                    <span className="text-xs text-slate-400 px-2">Phone Not Available</span>
                  )}

                  {hasEmail ? (
                    <a
                      href={`mailto:${w.official_email}`}
                      onClick={() => handleCopyText(w.official_email, 'Official email')}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>Email Officer</span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        notify(
                          `No direct ward email listed. Use helpline ${w.helpline_number} or the official municipal portal.`,
                          'info'
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>Email (N/A)</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onViewWardOnMap(w)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span>View Ward Map</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenReportModal({ cityId: w.city_id, wardId: w.id, mode: 'Report Garbage' })}
                    className="inline-flex items-center gap-1 rounded-lg bg-rose-600/90 hover:bg-rose-500 px-3 py-1.5 text-xs font-medium text-white whitespace-nowrap"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    <span>Report Garbage</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenReportModal({ cityId: w.city_id, wardId: w.id, mode: 'Request Collection' })}
                    className="inline-flex items-center gap-1 rounded-lg bg-cyan-600 hover:bg-cyan-500 px-3 py-1.5 text-xs font-medium text-white whitespace-nowrap"
                  >
                    <Truck className="w-3.5 h-3.5" />
                    <span>Request Collection</span>
                  </button>

                  {w.official_portal && (
                    <a
                      href={w.official_portal}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-cyan-600 dark:text-cyan-400 hover:underline ml-auto whitespace-nowrap"
                    >
                      <span>Portal</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Admin Verification Edit Modal */}
      {editingWard && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
          <form
            onSubmit={handleSaveWardEdit}
            className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-6 space-y-3 text-xs max-h-[90vh] overflow-y-auto"
          >
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Verify &amp; Update Directory — {editingWard.ward_number} ({editingWard.city_name})
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-500 mb-1">Ward Office / Councillor</label>
                <input
                  value={editingWard.councillor_name}
                  onChange={(e) => setEditingWard({ ...editingWard, councillor_name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Councillor Official Contact</label>
                <input
                  value={editingWard.councillor_phone}
                  onChange={(e) => setEditingWard({ ...editingWard, councillor_phone: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Sanitation Inspector</label>
                <input
                  value={editingWard.sanitation_inspector_name}
                  onChange={(e) => setEditingWard({ ...editingWard, sanitation_inspector_name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Inspector Official Contact</label>
                <input
                  value={editingWard.sanitation_inspector_phone}
                  onChange={(e) => setEditingWard({ ...editingWard, sanitation_inspector_phone: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Municipal Officer</label>
                <input
                  value={editingWard.municipal_officer_name}
                  onChange={(e) => setEditingWard({ ...editingWard, municipal_officer_name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Official Helpline</label>
                <input
                  value={editingWard.helpline_number}
                  onChange={(e) => setEditingWard({ ...editingWard, helpline_number: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-slate-500 mb-1">Ward Office Address</label>
                <input
                  value={editingWard.office_address}
                  onChange={(e) => setEditingWard({ ...editingWard, office_address: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-slate-500 mb-1">Official Email Address</label>
                <input
                  value={editingWard.official_email}
                  onChange={(e) => setEditingWard({ ...editingWard, official_email: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-slate-500 mb-1">Verification Source</label>
                <input
                  value={editingWard.contact_source}
                  onChange={(e) => setEditingWard({ ...editingWard, contact_source: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3">
              <button
                type="button"
                onClick={() => setEditingWard(null)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-slate-600 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 font-semibold text-white"
              >
                Save Verified Directory
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
