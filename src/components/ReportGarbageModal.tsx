import React, { useEffect, useState } from 'react';
import { X, Flag, Truck, Crosshair, Upload, CheckCircle2 } from 'lucide-react';
import { apiFetch } from '../api';
import { City, DistrictInfo, StateInfo, WardDirectoryItem } from '../types';

interface ReportGarbageModalProps {
  open: boolean;
  cities: City[];
  initialCityId?: number;
  initialWardId?: number;
  initialMode?: 'Report Garbage' | 'Request Collection';
  onClose: () => void;
  notify: (msg: string, type?: 'success' | 'error' | 'info') => void;
  onSubmitted: () => void;
}

export function ReportGarbageModal({
  open,
  cities,
  initialCityId,
  initialWardId,
  initialMode = 'Report Garbage',
  onClose,
  notify,
  onSubmitted,
}: ReportGarbageModalProps) {
  const [states, setStates] = useState<StateInfo[]>([]);
  const [districts, setDistricts] = useState<DistrictInfo[]>([]);
  const [stateId, setStateId] = useState<string>('all');
  const [districtId, setDistrictId] = useState<string>('all');
  const [cityId, setCityId] = useState<number>(initialCityId || cities[0]?.id || 1);
  const [wardId, setWardId] = useState<string>(initialWardId ? String(initialWardId) : '');
  const [wards, setWards] = useState<WardDirectoryItem[]>([]);
  const [reportType, setReportType] = useState<'Report Garbage' | 'Request Collection'>(initialMode);
  const [locationDesc, setLocationDesc] = useState('');
  const [description, setDescription] = useState('');
  const [wasteCategory, setWasteCategory] = useState('Open Garbage Dumps');
  const [severity, setSeverity] = useState('Critical');
  const [reporterName, setReporterName] = useState('');
  const [latitude, setLatitude] = useState<string>('');
  const [longitude, setLongitude] = useState<string>('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedTicket, setSubmittedTicket] = useState<{ complaintId: string; authority: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    setSubmittedTicket(null);
    apiFetch<{ states: StateInfo[] }>('/api/india/states')
      .then((res) => setStates(res.states))
      .catch(() => {});
  }, [open]);

  useEffect(() => {
    if (initialCityId) {
      setCityId(initialCityId);
      const matched = cities.find((c) => c.id === initialCityId);
      if (matched?.state_id) setStateId(String(matched.state_id));
      if (matched?.district_id) setDistrictId(String(matched.district_id));
    }
    if (initialWardId) setWardId(String(initialWardId));
    setReportType(initialMode);
  }, [initialCityId, initialWardId, initialMode, open, cities]);

  useEffect(() => {
    if (!open) return;
    const q = stateId !== 'all' ? `?stateId=${stateId}` : '';
    apiFetch<{ districts: DistrictInfo[] }>(`/api/india/hierarchy${q}`)
      .then((res) => setDistricts(res.districts))
      .catch(() => {});
  }, [stateId, open]);

  useEffect(() => {
    if (!open || !cityId) return;
    const c = cities.find((x) => x.id === cityId);
    if (c && !latitude && !longitude) {
      setLatitude(String(c.latitude.toFixed(5)));
      setLongitude(String(c.longitude.toFixed(5)));
    }
    apiFetch<{ wards: WardDirectoryItem[] }>(`/api/wards?cityId=${cityId}`)
      .then((res) => {
        setWards(res.wards);
        if (res.wards.length && !initialWardId) {
          setWardId(String(res.wards[0].id));
        }
      })
      .catch(() => {});
  }, [cityId, open]);

  if (!open) return null;

  const filteredCities = cities.filter(
    (c) =>
      (stateId === 'all' || String(c.state_id) === stateId) &&
      (districtId === 'all' || String(c.district_id) === districtId)
  );

  const handleUseMyGps = () => {
    if (!navigator.geolocation) {
      notify('Browser geolocation unavailable; using selected city/ward GPS coordinates.', 'info');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude.toFixed(5));
        setLongitude(pos.coords.longitude.toFixed(5));
        notify('Captured live device GPS coordinates.', 'success');
      },
      () => {
        notify('Location permission denied; keeping selected municipal coordinates.', 'info');
      },
      { timeout: 6000 }
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('cityId', String(cityId));
      if (wardId) formData.append('wardId', wardId);
      formData.append('reportType', reportType);
      formData.append('locationDesc', locationDesc.trim());
      formData.append('description', (description || locationDesc).trim());
      formData.append('wasteCategory', wasteCategory);
      formData.append('severity', severity);
      formData.append('reporterName', reporterName.trim() || 'Citizen / Municipal Reporter');
      if (latitude.trim()) formData.append('latitude', latitude.trim());
      if (longitude.trim()) formData.append('longitude', longitude.trim());
      if (photoFile) formData.append('photo', photoFile);

      const res = await apiFetch<{ complaintId: string; assignedAuthority: string }>('/api/garbage-reports', {
        method: 'POST',
        body: formData,
      });
      setSubmittedTicket({
        complaintId: res.complaintId,
        authority: res.assignedAuthority,
      });
      notify(`Complaint ${res.complaintId} registered & plotted on Live Map.`, 'success');
      setLocationDesc('');
      setDescription('');
      setPhotoFile(null);
      onSubmitted();
    } catch (err: any) {
      notify(err.message || 'Failed to submit report.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-6 shadow-2xl my-auto">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            {reportType === 'Request Collection' ? 'Request Ward Garbage Collection' : 'Report Uncollected Garbage Location'}
          </h2>
          <button onClick={onClose} aria-label="Close modal" className="p-1.5 rounded-lg text-slate-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        {submittedTicket ? (
          <div className="mt-5 space-y-4 text-xs">
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 space-y-2">
              <div className="flex items-center gap-2 text-emerald-500 font-semibold text-sm">
                <CheckCircle2 className="w-4 h-4" />
                <span>Report Registered &amp; Broadcasted to Live India Map</span>
              </div>
              <div className="text-slate-700 dark:text-slate-200">
                Unique Complaint ID:{' '}
                <strong className="font-mono text-emerald-600 dark:text-emerald-400">{submittedTicket.complaintId}</strong>
              </div>
              <div className="text-slate-600 dark:text-slate-300">
                Notified Authority: <strong>{submittedTicket.authority}</strong>
              </div>
              <div className="text-slate-500 dark:text-slate-400">
                Initial Status: <strong>Submitted</strong> (Track workflow in Reports / Live Map).
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-500 py-2.5 text-sm font-semibold text-white"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-3 text-xs">
            <div className="flex gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setReportType('Report Garbage')}
                className={`flex-1 py-1.5 rounded-lg font-medium ${
                  reportType === 'Report Garbage' ? 'bg-rose-600 text-white' : 'text-slate-500'
                }`}
              >
                Report Garbage
              </button>
              <button
                type="button"
                onClick={() => setReportType('Request Collection')}
                className={`flex-1 py-1.5 rounded-lg font-medium ${
                  reportType === 'Request Collection' ? 'bg-emerald-600 text-white' : 'text-slate-500'
                }`}
              >
                Request Collection
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">State / UT</label>
                <select
                  value={stateId}
                  onChange={(e) => {
                    const sVal = e.target.value;
                    setStateId(sVal);
                    setDistrictId('all');
                    const firstCity = cities.find((c) => sVal === 'all' || String(c.state_id) === sVal);
                    if (firstCity) {
                      setCityId(firstCity.id);
                      setLatitude(firstCity.latitude.toFixed(5));
                      setLongitude(firstCity.longitude.toFixed(5));
                    }
                  }}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-2 text-slate-900 dark:text-white"
                >
                  <option value="all">All 36 States &amp; UTs</option>
                  {states.map((s) => (
                    <option key={s.id} value={String(s.id)}>{s.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">District</label>
                <select
                  value={districtId}
                  onChange={(e) => setDistrictId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-2 text-slate-900 dark:text-white"
                >
                  <option value="all">All Districts ({districts.length})</option>
                  {districts.map((d) => (
                    <option key={d.id} value={String(d.id)}>{d.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">City / Body</label>
                <select
                  value={cityId}
                  onChange={(e) => {
                    const nextId = Number(e.target.value);
                    setCityId(nextId);
                    const c = cities.find((x) => x.id === nextId);
                    if (c) {
                      setLatitude(c.latitude.toFixed(5));
                      setLongitude(c.longitude.toFixed(5));
                    }
                  }}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-2 text-slate-900 dark:text-white"
                >
                  {(filteredCities.length ? filteredCities : cities).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}, {c.state}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Ward</label>
                <select
                  value={wardId}
                  onChange={(e) => {
                    setWardId(e.target.value);
                    const w = wards.find((x) => String(x.id) === e.target.value);
                    if (w) {
                      setLatitude(w.latitude.toFixed(5));
                      setLongitude(w.longitude.toFixed(5));
                    }
                  }}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-2 text-slate-900 dark:text-white"
                >
                  <option value="">General City Area</option>
                  {wards.map((w) => (
                    <option key={w.id} value={String(w.id)}>
                      {w.ward_number} · {w.ward_name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Exact Landmark / Street</label>
              <input
                required
                value={locationDesc}
                onChange={(e) => setLocationDesc(e.target.value)}
                placeholder="Near Main Market Culvert / Bus Stand"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-5 gap-2 items-end">
              <div className="col-span-2">
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">GPS Latitude</label>
                <input
                  value={latitude}
                  onChange={(e) => setLatitude(e.target.value)}
                  placeholder="25.5941"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-2 font-mono text-slate-900 dark:text-white"
                />
              </div>
              <div className="col-span-2">
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">GPS Longitude</label>
                <input
                  value={longitude}
                  onChange={(e) => setLongitude(e.target.value)}
                  placeholder="85.1376"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-2 font-mono text-slate-900 dark:text-white"
                />
              </div>
              <button
                type="button"
                onClick={handleUseMyGps}
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/10 py-2 px-2 text-cyan-600 dark:text-cyan-300 font-medium"
                title="Capture device GPS"
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span>GPS</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Waste Category</label>
                <select
                  value={wasteCategory}
                  onChange={(e) => setWasteCategory(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-2 text-slate-900 dark:text-white"
                >
                  <option value="Open Garbage Dumps">Open Garbage Dumps</option>
                  <option value="Plastic Waste">Plastic Waste</option>
                  <option value="Solid Waste">Solid Waste</option>
                  <option value="Construction Waste">Construction Waste</option>
                  <option value="Industrial Waste">Industrial Waste</option>
                  <option value="Landfill Areas">Landfill Waste</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Severity</label>
                <select
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-2 text-slate-900 dark:text-white"
                >
                  <option value="Critical">Critical (Red)</option>
                  <option value="Moderate">Moderate (Yellow)</option>
                  <option value="Low">Low</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Garbage Photograph (Optional JPEG/PNG)
              </label>
              <label className="flex items-center gap-2 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 cursor-pointer hover:border-emerald-500">
                <Upload className="w-4 h-4 text-emerald-500 shrink-0" />
                <span className="truncate text-slate-600 dark:text-slate-300">
                  {photoFile ? photoFile.name : 'Attach ground-level garbage photo'}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setPhotoFile(e.target.files?.[0] || null)}
                  className="hidden"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Reporter Name</label>
                <input
                  value={reporterName}
                  onChange={(e) => setReporterName(e.target.value)}
                  placeholder="Citizen / Ward Volunteer"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Description</label>
                <input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Overflowing bin / illegal pile"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 py-2.5 text-sm font-semibold text-white"
            >
              {reportType === 'Request Collection' ? <Truck className="w-4 h-4" /> : <Flag className="w-4 h-4" />}
              <span>{submitting ? 'Submitting & Plotting...' : `Submit ${reportType}`}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
