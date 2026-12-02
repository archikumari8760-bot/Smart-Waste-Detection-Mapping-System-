import { useEffect, useState } from 'react';
import { Check, MapPin } from 'lucide-react';
import { apiFetch } from '../api';
import { AlertItem, AuthUser } from '../types';

interface AlertsViewProps {
  user: AuthUser | null;
  onRequireAuth: () => void;
  onAlertUpdated: () => void;
  onJumpToCoordinates: (lat: number, lng: number) => void;
  notify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function AlertsView({
  user,
  onRequireAuth,
  onAlertUpdated,
  onJumpToCoordinates,
  notify,
}: AlertsViewProps) {
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [severityFilter, setSeverityFilter] = useState<string>('All');
  const [loading, setLoading] = useState(true);

  const loadAlerts = () => {
    setLoading(true);
    apiFetch<{ alerts: AlertItem[] }>('/api/alerts')
      .then((res) => setAlerts(res.alerts))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadAlerts();
  }, []);

  const handleAcknowledge = async (id: number) => {
    if (
      !user ||
      !['National Administrator', 'State Administrator', 'Municipal Authority', 'Administrator'].includes(user.role)
    ) {
      onRequireAuth();
      notify('Sign in as National Admin, State Admin, or Municipal Authority to acknowledge alerts.', 'info');
      return;
    }
    try {
      await apiFetch(`/api/alerts/${id}/ack`, { method: 'PATCH' });
      loadAlerts();
      onAlertUpdated();
      notify('Alert acknowledged and logged.', 'success');
    } catch (err: any) {
      notify(err.message || 'Failed to acknowledge alert.', 'error');
    }
  };

  const filtered = alerts.filter((a) => severityFilter === 'All' || a.severity === severityFilter);

  const severityLabel = (sev: AlertItem['severity']) => {
    if (sev === 'Critical') return <span className="text-rose-500 font-semibold">● Critical</span>;
    if (sev === 'High') return <span className="text-amber-500 font-semibold">▲ High</span>;
    if (sev === 'Medium') return <span className="text-cyan-500 font-semibold">■ Medium</span>;
    return <span className="text-emerald-500 font-semibold">◆ Low</span>;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
            Smart Alert &amp; Notification System
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Real-time notifications for newly detected waste hotspots, landfill perimeter shifts, and critical dumping corridors.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 self-start">
          {['All', 'Critical', 'High', 'Medium', 'Low'].map((sev) => (
            <button
              key={sev}
              type="button"
              onClick={() => setSeverityFilter(sev)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                severityFilter === sev
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {sev}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="space-y-3 animate-pulse">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 rounded-xl bg-slate-200 dark:bg-slate-800/60" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-10 text-center text-sm text-slate-500 dark:text-slate-400">
          No alerts found for severity filter &ldquo;{severityFilter}&rdquo;.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((a) => (
            <div
              key={a.id}
              className={`rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                a.acknowledged ? 'opacity-70' : ''
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {severityLabel(a.severity)}
                  <span className="text-slate-400">·</span>
                  <span className="text-slate-700 dark:text-slate-200 font-medium">{a.location_name}</span>
                  <span className="text-slate-400">·</span>
                  <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {a.created_at}
                  </span>
                </div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  {a.title}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed max-w-3xl">
                  {a.description}
                </p>
                <div className="text-[11px] font-mono tabular-nums text-cyan-600 dark:text-cyan-400">
                  {a.latitude.toFixed(4)}° N, {a.longitude.toFixed(4)}° E
                  {a.acknowledged ? ` · Acknowledged by ${a.acknowledged_by || 'Authority'}` : ''}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onJumpToCoordinates(a.latitude, a.longitude)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>Inspect Map</span>
                </button>
                {!a.acknowledged && (
                  <button
                    type="button"
                    onClick={() => handleAcknowledge(a.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Acknowledge</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
