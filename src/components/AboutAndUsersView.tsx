import React, { useEffect, useState } from 'react';
import { Shield, Trash2, UserPlus } from 'lucide-react';
import { apiFetch } from '../api';
import { INDIA_STATES_UTS } from '../types_helpers';
import { AuthUser, UserRole } from '../types';

interface AboutAndUsersViewProps {
  user: AuthUser | null;
  onRequireAuth: () => void;
  notify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function AboutAndUsersView({ user, onRequireAuth, notify }: AboutAndUsersViewProps) {
  const [usersList, setUsersList] = useState<Array<AuthUser & { created_at: string }>>([]);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('State Administrator');
  const [stateScope, setStateScope] = useState('All India');
  const [cityScope, setCityScope] = useState('Patna, Bihar');

  const isNationalAdmin = user?.role === 'National Administrator' || user?.role === 'Administrator';

  const loadUsers = () => {
    if (!isNationalAdmin) return;
    apiFetch<{ users: any[] }>('/api/users')
      .then((res) => setUsersList(res.users))
      .catch(() => {});
  };

  useEffect(() => {
    loadUsers();
  }, [user]);

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/users', {
        method: 'POST',
        body: JSON.stringify({ name, email, password, role, stateScope, cityScope }),
      });
      setName('');
      setEmail('');
      setPassword('');
      loadUsers();
      notify('New RBAC account created.', 'success');
    } catch (err: any) {
      notify(err.message || 'Failed to create user.', 'error');
    }
  };

  const handleDeleteUser = async (id: number) => {
    try {
      await apiFetch(`/api/users/${id}`, { method: 'DELETE' });
      loadUsers();
      notify('User account removed.', 'success');
    } catch (err: any) {
      notify(err.message || 'Failed to remove user.', 'error');
    }
  };

  return (
    <div className="space-y-10">
      <div>
        <p className="text-xs font-mono uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
          Team Neuronex · &ldquo;Intelligence from Space. Solutions for Earth.&rdquo;
        </p>
        <h1 className="mt-1 text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white">
          About NEURONEX Pan-India &amp; RBAC Governance
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-3xl leading-relaxed">
          NEURONEX — One India. One Intelligent Waste Monitoring Network. Built to unify Sentinel-2 satellite imagery, multimodal Gemini Vision AI, hierarchical India GIS mapping (36 States &amp; Union Territories), verified municipal ward directories, and real-time fleet/industrial compliance monitoring.
        </p>
      </div>

      {/* Visual Architecture Showcase */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] overflow-hidden flex flex-col">
          <div className="aspect-[16/9] w-full bg-slate-950 overflow-hidden">
            <img
              src="/assets/aistudio/image_d71b0df9.png"
              alt="NEURONEX Pan-India Intelligence Platform Blueprint"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="p-4">
            <div className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
              Platform Vision Blueprint · Pan-India Command Concept
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
              Full-nation waste hotspot heatmaps, live fleet coordination, industrial auditing, and AI assistant integration across all 28 States and 8 UTs.
            </p>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] overflow-hidden flex flex-col">
          <div className="aspect-[16/9] w-full bg-slate-950 overflow-hidden">
            <img
              src="/src/assets/images/satellite_orbit_india_pass_1796230872135.jpg"
              alt="Earth observation satellite orbiting over India"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="p-4 flex-1 flex flex-col justify-between">
            <div>
              <div className="text-[11px] font-mono text-cyan-600 dark:text-cyan-400">
                Orbital Observation Layer · Sentinel-2 + UAV Grid
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                Multi-resolution coverage pairs orbital revisit cycles with municipal drone orthophotos for rapid hotspot triage.
              </p>
            </div>
            <div className="mt-3 text-[11px] font-mono text-slate-500 dark:text-slate-400">
              Coverage: 3.287M km² · Hierarchical GIS Sync
            </div>
          </div>
        </div>
      </div>

      {/* Role Architecture Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-5">
          <div className="text-xs font-mono text-emerald-600 dark:text-emerald-400">Role 01</div>
          <h2 className="mt-1 text-base font-semibold text-slate-900 dark:text-white">National Administrator</h2>
          <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Governs Pan-India RBAC accounts, views cross-state rankings across all 36 States &amp; UTs, approves new cities, and audits AI detections.
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-5">
          <div className="text-xs font-mono text-cyan-600 dark:text-cyan-400">Role 02</div>
          <h2 className="mt-1 text-base font-semibold text-slate-900 dark:text-white">State Administrator</h2>
          <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Monitors state-wide districts, municipal bodies, industrial factories, and dispatches regional sanitation fleets within assigned State scope.
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-5">
          <div className="text-xs font-mono text-blue-500">Role 03</div>
          <h2 className="mt-1 text-base font-semibold text-slate-900 dark:text-white">Municipal Authority</h2>
          <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Manages city wards, verifies officer helplines, tracks door-to-door &amp; bulk garbage collection schedules, and updates hotspot cleanup status.
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-5">
          <div className="text-xs font-mono text-purple-500">Role 04</div>
          <h2 className="mt-1 text-base font-semibold text-slate-900 dark:text-white">Environmental Researcher</h2>
          <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Runs Sentinel-2 Gemini Vision scans, studies temporal boundary shifts, queries the Pan-India AI assistant, and exports Excel/PDF/CSV briefs.
          </p>
        </div>
      </div>

      {/* Database & Scalability Architecture */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-6">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white mb-3">
            19-Table Pan-India Relational Schema
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs font-mono text-slate-600 dark:text-slate-300">
            <div>· States (36)</div>
            <div>· Districts</div>
            <div>· Cities</div>
            <div>· Wards</div>
            <div>· Locations</div>
            <div>· Satellite_Images</div>
            <div>· Waste_Detections</div>
            <div>· Hotspots</div>
            <div>· AI_Analysis</div>
            <div>· Alerts</div>
            <div>· Reports</div>
            <div>· Historical_Records</div>
            <div>· Garbage_Collections</div>
            <div>· IoT_Sensors</div>
            <div>· Factories</div>
            <div>· Vehicles</div>
            <div>· Air_Traffic_Telemetry</div>
            <div>· Garbage_Reports</div>
            <div>· Users (RBAC)</div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-6 space-y-2.5">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            Scalable GIS &amp; Runtime Architecture
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Runs on Node.js + Express + TypeScript, Vite, Tailwind CSS v4, SQLite (better-sqlite3), Leaflet Satellite Maps, Chart.js analytics, SheetJS (.xlsx), jsPDF, and server-side Google Gemini Vision &amp; Chat AI.
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Hierarchical foreign keys (State → District → City → Ward → Hotspot) are structured for seamless horizontal migration to PostgreSQL + PostGIS spatial indexing and nationwide GeoJSON municipal ward polygons.
          </p>
        </div>
      </div>

      {/* User Management Console */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4 mb-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Shield className="w-4 h-4 text-emerald-500" />
              <span>National User &amp; Role Management</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {user
                ? `Signed in as ${user.name} (${user.role} · ${user.state_scope || user.city_scope})`
                : 'Sign in or claim National Administrator access to manage accounts.'}
            </p>
          </div>
          {!user && (
            <button
              type="button"
              onClick={onRequireAuth}
              className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-semibold text-white transition-colors self-start"
            >
              Sign In / Claim National Admin
            </button>
          )}
        </div>

        {isNationalAdmin ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form onSubmit={handleAddUser} className="lg:col-span-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Provision New RBAC Account</h3>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Full Name"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Official Email"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <input
                required
                type="password"
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Temporary Password (min 6 chars)"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                >
                  <option value="State Administrator">State Administrator</option>
                  <option value="Municipal Authority">Municipal Authority</option>
                  <option value="Environmental Researcher">Environmental Researcher</option>
                  <option value="National Administrator">National Administrator</option>
                </select>
                <select
                  value={stateScope}
                  onChange={(e) => setStateScope(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                >
                  <option value="All India">All India</option>
                  {INDIA_STATES_UTS.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
                <input
                  value={cityScope}
                  onChange={(e) => setCityScope(e.target.value)}
                  placeholder="City Scope"
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-semibold text-white transition-colors"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Provision Account</span>
              </button>
            </form>

            <div className="lg:col-span-7 overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-3 font-medium">Name</th>
                    <th className="py-2 pr-3 font-medium">Email</th>
                    <th className="py-2 pr-3 font-medium">Role</th>
                    <th className="py-2 pr-3 font-medium">State / City Scope</th>
                    <th className="py-2 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                  {usersList.map((u) => (
                    <tr key={u.id}>
                      <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-slate-100">{u.name}</td>
                      <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-300">{u.email}</td>
                      <td className="py-2.5 pr-3 text-emerald-600 dark:text-emerald-400 font-medium">{u.role}</td>
                      <td className="py-2.5 pr-3 text-slate-500 dark:text-slate-400">
                        {u.state_scope || 'All India'} · {u.city_scope}
                      </td>
                      <td className="py-2.5 text-right">
                        {u.id !== user?.id && (
                          <button
                            type="button"
                            onClick={() => handleDeleteUser(u.id)}
                            aria-label={`Remove ${u.name}`}
                            className="p-1.5 rounded text-rose-500 hover:bg-rose-500/10"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            User provisioning and account deletion are restricted to signed-in National Administrators. State Administrators, Municipal Authorities, and Environmental Researchers can sign in or register using the account modal.
          </p>
        )}
      </div>
    </div>
  );
}
