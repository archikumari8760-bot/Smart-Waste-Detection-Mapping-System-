import React, { useEffect, useState } from 'react';
import { X, Flag, Truck } from 'lucide-react';
import { apiFetch } from '../api';
import { City, WardDirectoryItem } from '../types';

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
  const [cityId, setCityId] = useState<number>(initialCityId || cities[0]?.id || 1);
  const [wardId, setWardId] = useState<string>(initialWardId ? String(initialWardId) : '');
  const [wards, setWards] = useState<WardDirectoryItem[]>([]);
  const [reportType, setReportType] = useState<'Report Garbage' | 'Request Collection'>(initialMode);
  const [locationDesc, setLocationDesc] = useState('');
  const [wasteCategory, setWasteCategory] = useState('Open Garbage Dumps');
  const [severity, setSeverity] = useState('Critical');
  const [reporterName, setReporterName] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (initialCityId) setCityId(initialCityId);
    if (initialWardId) setWardId(String(initialWardId));
    setReportType(initialMode);
  }, [initialCityId, initialWardId, initialMode, open]);

  useEffect(() => {
    if (!open || !cityId) return;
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch('/api/garbage-reports', {
        method: 'POST',
        body: JSON.stringify({
          cityId,
          wardId: wardId ? Number(wardId) : null,
          reportType,
          locationDesc,
          wasteCategory,
          severity,
          reporterName: reporterName || 'Citizen / Municipal Reporter',
        }),
      });
      notify(
        reportType === 'Request Collection'
          ? 'Collection request queued into All-India Garbage Collection Monitor.'
          : 'Garbage report submitted to municipal queue.',
        'success'
      );
      setLocationDesc('');
      onSubmitted();
      onClose();
    } catch (err: any) {
      notify(err.message || 'Failed to submit report.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            {reportType === 'Request Collection' ? 'Request Ward Garbage Collection' : 'Report Uncollected Garbage'}
          </h2>
          <button onClick={onClose} aria-label="Close modal" className="p-1.5 rounded-lg text-slate-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5 text-xs">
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
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">City</label>
              <select
                value={cityId}
                onChange={(e) => setCityId(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-2 text-slate-900 dark:text-white"
              >
                {cities.map((c) => (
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
                onChange={(e) => setWardId(e.target.value)}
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
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Severity</label>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-2 text-slate-900 dark:text-white"
              >
                <option value="Critical">Critical</option>
                <option value="Moderate">Moderate</option>
                <option value="Low">Low</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Reporter Name (Optional)</label>
            <input
              value={reporterName}
              onChange={(e) => setReporterName(e.target.value)}
              placeholder="Citizen / Ward Volunteer"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 py-2.5 text-sm font-semibold text-white"
          >
            {reportType === 'Request Collection' ? <Truck className="w-4 h-4" /> : <Flag className="w-4 h-4" />}
            <span>{submitting ? 'Submitting...' : `Submit ${reportType}`}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
