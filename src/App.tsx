import { useEffect, useState } from 'react';
import {
  Home,
  LayoutDashboard,
  ScanSearch,
  MapPin,
  Globe,
  Building2,
  Truck,
  Radar,
  Radio,
  Factory,
  Boxes,
  Wind,
  TrendingUp,
  Layers,
  Bot,
  Bell,
  BarChart3,
  FileText,
  Info,
  Sun,
  Moon,
  Menu,
  X,
  LogOut,
  UserCheck,
  Search,
  Flag,
} from 'lucide-react';
import { apiFetch, setAuthToken } from './api';
import { AuthUser, NavSection, OverviewData, WardDirectoryItem, WasteDetection } from './types';
import { HomePage } from './components/HomePage';
import { DashboardView } from './components/DashboardView';
import { SmartWasteMap } from './components/SmartWasteMap';
import { AdvancedMapViews } from './components/AdvancedMapViews';
import { MunicipalDirectoryView } from './components/MunicipalDirectoryView';
import { CollectionMonitoringView } from './components/CollectionMonitoringView';
import { SatelliteAnalysisView } from './components/SatelliteAnalysisView';
import { HotspotMonitoringView } from './components/HotspotMonitoringView';
import { SensorsRadarView } from './components/SensorsRadarView';
import { FactoriesView } from './components/FactoriesView';
import { WasteCategoriesView } from './components/WasteCategoriesView';
import { TrafficPollutionView } from './components/TrafficPollutionView';
import { PredictionsView } from './components/PredictionsView';
import { ComparisonView } from './components/ComparisonView';
import { AiAssistantView } from './components/AiAssistantView';
import { AlertsView } from './components/AlertsView';
import { AnalyticsView } from './components/AnalyticsView';
import { ReportsView } from './components/ReportsView';
import { AboutAndUsersView } from './components/AboutAndUsersView';
import { AuthModal } from './components/AuthModal';
import { ReportGarbageModal } from './components/ReportGarbageModal';
import { FloatingNeuronexAssistant } from './components/FloatingNeuronexAssistant';

interface ToastMessage {
  id: number;
  text: string;
  type: 'success' | 'error' | 'info';
}

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: any }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'dashboard', label: 'National Dashboard', icon: LayoutDashboard },
  { id: 'map', label: 'Bihar Live Garbage Map', icon: MapPin },
  { id: 'advanced-map', label: 'Advanced Map Views', icon: Globe },
  { id: 'directory', label: 'Municipal Directory', icon: Building2 },
  { id: 'collections', label: 'Garbage Collections', icon: Truck },
  { id: 'analysis', label: 'Satellite AI Analysis', icon: ScanSearch },
  { id: 'hotspots', label: 'City & Hotspot Tracker', icon: Radar },
  { id: 'sensors', label: 'Radar & IoT Sensors', icon: Radio },
  { id: 'factories', label: 'Industrial & Factories', icon: Factory },
  { id: 'categories', label: 'Waste Categories', icon: Boxes },
  { id: 'traffic', label: 'Traffic & Pollution', icon: Wind },
  { id: 'predictions', label: 'AI Predictions', icon: TrendingUp },
  { id: 'comparison', label: 'Before & After', icon: Layers },
  { id: 'assistant', label: 'Pan-India AI Assistant', icon: Bot },
  { id: 'alerts', label: 'Smart Alerts', icon: Bell },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'reports', label: 'Reports & Exports', icon: FileText },
  { id: 'about', label: 'About & RBAC', icon: Info },
];

export default function App() {
  const [section, setSection] = useState<NavSection>('home');
  const [darkMode, setDarkMode] = useState<boolean>(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [loadingOverview, setLoadingOverview] = useState<boolean>(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);

  const [selectedMapDetection, setSelectedMapDetection] = useState<WasteDetection | null>(null);
  const [mapStateId, setMapStateId] = useState<number | null>(null);
  const [mapCategoryFilter, setMapCategoryFilter] = useState<string>('all');
  const [directoryCityId, setDirectoryCityId] = useState<number | null>(null);
  const [prefillReportDetection, setPrefillReportDetection] = useState<WasteDetection | null>(null);

  const [reportModalOpen, setReportModalOpen] = useState<boolean>(false);
  const [reportModalCityId, setReportModalCityId] = useState<number | undefined>(undefined);
  const [reportModalWardId, setReportModalWardId] = useState<number | undefined>(undefined);
  const [reportModalMode, setReportModalMode] = useState<'Report Garbage' | 'Request Collection'>('Report Garbage');

  const [quickSearch, setQuickSearch] = useState<string>('');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = (text: string, type: 'success' | 'error' | 'info' = 'info') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, text, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  };

  const fetchOverview = () => {
    setLoadingOverview(true);
    apiFetch<OverviewData>('/api/overview')
      .then((res) => setOverview(res))
      .catch((err) => notify(err.message || 'Failed to load Pan-India telemetry.', 'error'))
      .finally(() => setLoadingOverview(false));
  };

  useEffect(() => {
    fetchOverview();
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  const navigateTo = (target: NavSection) => {
    setSection(target);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectDetectionOnMap = (det: WasteDetection) => {
    setMapStateId(null);
    setMapCategoryFilter('all');
    setSelectedMapDetection(det);
    navigateTo('map');
  };

  const handleOpenStateOnMap = (stateId: number) => {
    setSelectedMapDetection(null);
    setMapCategoryFilter('all');
    setMapStateId(stateId);
    navigateTo('map');
  };

  const handleOpenCityDirectory = (cityId: number) => {
    setDirectoryCityId(cityId);
    navigateTo('directory');
  };

  const handleFilterMapByCategory = (category: string) => {
    setSelectedMapDetection(null);
    setMapStateId(null);
    setMapCategoryFilter(category);
    navigateTo('map');
  };

  const handleViewWardOnMap = (ward: WardDirectoryItem) => {
    setSelectedMapDetection({
      id: 0,
      city_id: ward.city_id,
      ward_id: ward.id,
      city_name: ward.city_name,
      city_state: ward.state_name,
      location_id: null,
      satellite_image_id: null,
      title: `${ward.ward_number} · ${ward.ward_name}`,
      category: 'Solid Waste',
      risk_level:
        ward.cleanliness_status === 'Critical'
          ? 'Critical'
          : ward.cleanliness_status === 'Moderate'
          ? 'Moderate'
          : 'Low',
      latitude: ward.latitude,
      longitude: ward.longitude,
      confidence_score: 96,
      affected_area_sqm: Math.round((ward.area_sq_km || 2) * 10000),
      status: 'Active',
      is_simulated: 0,
      notes: `Municipal Body: ${ward.municipal_body_name || ward.city_name}. Helpline: ${ward.helpline_number}.`,
      detected_at: ward.last_verified,
    });
    navigateTo('map');
  };

  const handleOpenReportGarbageModal = (opts?: {
    cityId?: number;
    wardId?: number;
    mode?: 'Report Garbage' | 'Request Collection';
  }) => {
    setReportModalCityId(opts?.cityId);
    setReportModalWardId(opts?.wardId);
    setReportModalMode(opts?.mode || 'Report Garbage');
    setReportModalOpen(true);
  };

  const handleJumpToCoords = (lat: number, lng: number) => {
    setSelectedMapDetection({
      id: 0,
      city_id: 1,
      city_name: 'Alert Target',
      location_id: null,
      satellite_image_id: null,
      title: 'Alert Inspection Coordinate',
      category: 'Open Garbage Dumps',
      risk_level: 'Critical',
      latitude: lat,
      longitude: lng,
      confidence_score: 95,
      affected_area_sqm: 10000,
      status: 'Active',
      is_simulated: 0,
      notes: 'Jumped directly from Smart Alert Center.',
      detected_at: new Date().toISOString().slice(0, 10),
    });
    navigateTo('map');
  };

  const handleCreateReportFromDetection = (det: WasteDetection) => {
    setPrefillReportDetection(det);
    navigateTo('reports');
  };

  const handleSignOut = () => {
    setAuthToken(null);
    setUser(null);
    notify('Signed out of Neuronex workspace.', 'info');
  };

  const handleQuickSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickSearch.trim().toLowerCase();
    if (!q) return;
    const matchedCity = overview?.cities.find(
      (c) => c.name.toLowerCase().includes(q) || c.state.toLowerCase().includes(q)
    );
    if (q.includes('directory') || q.includes('ward') || q.includes('helpline') || q.includes('officer')) {
      if (matchedCity) setDirectoryCityId(matchedCity.id);
      navigateTo('directory');
    } else if (q.includes('collect') || q.includes('truck')) {
      navigateTo('collections');
    } else if (q.includes('factory') || q.includes('industrial')) {
      navigateTo('factories');
    } else if (q.includes('sensor') || q.includes('radar')) {
      navigateTo('sensors');
    } else if (q.includes('traffic') || q.includes('aqi') || q.includes('pollution')) {
      navigateTo('traffic');
    } else if (q.includes('categor')) {
      navigateTo('categories');
    } else if (q.includes('3d') || q.includes('terrain') || q.includes('hybrid')) {
      navigateTo('advanced-map');
    } else if (q.includes('report')) {
      navigateTo('reports');
    } else if (q.includes('alert')) {
      navigateTo('alerts');
    } else if (q.includes('predict')) {
      navigateTo('predictions');
    } else if (q.includes('compar') || q.includes('slider')) {
      navigateTo('comparison');
    } else if (q.includes('chat') || q.includes('assistant')) {
      navigateTo('assistant');
    } else if (matchedCity && matchedCity.state_id) {
      handleOpenStateOnMap(matchedCity.state_id);
    } else {
      navigateTo('map');
    }
    setQuickSearch('');
  };

  const currentSectionTitle = NAV_ITEMS.find((n) => n.id === section)?.label || 'Home';
  const unackCount = overview?.kpis.unacknowledgedAlerts ?? 0;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-slate-100 transition-colors">
      {/* HOME LAYOUT */}
      {section === 'home' ? (
        <div className="min-h-screen flex flex-col">
          <header className="sticky top-0 z-40 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/85 dark:bg-[#060B16]/85 backdrop-blur-md">
            <div className="max-w-[1400px] mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-8">
              <button
                type="button"
                onClick={() => navigateTo('home')}
                className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
              >
                NEURONEX INDIA
              </button>

              <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
                <button
                  type="button"
                  onClick={() => navigateTo('dashboard')}
                  className="hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0"
                >
                  National Dashboard
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('map')}
                  className="hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0"
                >
                  India Map
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('directory')}
                  className="hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0"
                >
                  Municipal Directory
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('collections')}
                  className="hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0"
                >
                  Collections
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('analysis')}
                  className="hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0"
                >
                  Satellite AI
                </button>
              </nav>

              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleOpenReportGarbageModal({ mode: 'Report Garbage' })}
                  className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-semibold px-3.5 py-2 transition-colors whitespace-nowrap"
                >
                  <Flag className="w-3.5 h-3.5" />
                  <span>Report Garbage</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('dashboard')}
                  className="rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-4 py-2 transition-colors whitespace-nowrap shrink-0"
                >
                  Open Platform
                </button>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen((v) => !v)}
                  aria-label="Toggle navigation menu"
                  className="md:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
                </button>
              </div>
            </div>

            {mobileMenuOpen && (
              <div className="md:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1220] px-4 py-3 grid grid-cols-2 gap-2 max-h-96 overflow-y-auto">
                {NAV_ITEMS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateTo(item.id)}
                    className="text-left px-3 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </header>

          <main className="flex-1 max-w-[1400px] w-full mx-auto px-4 sm:px-8 pt-6">
            <HomePage
              overview={overview}
              onNavigate={navigateTo}
              onOpenReportGarbage={() => handleOpenReportGarbageModal({ mode: 'Report Garbage' })}
            />
          </main>

          <footer className="border-t border-slate-200 dark:border-slate-800/80 py-8 px-4 sm:px-8">
            <div className="max-w-[1400px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
              <div>
                NEURONEX · &ldquo;ONE INDIA. ONE INTELLIGENT WASTE MONITORING NETWORK.&rdquo;
              </div>
              <div className="flex flex-wrap items-center gap-5">
                <button type="button" onClick={() => navigateTo('dashboard')} className="hover:text-emerald-500">
                  National Dashboard
                </button>
                <button type="button" onClick={() => navigateTo('map')} className="hover:text-emerald-500">
                  India Intelligence Map
                </button>
                <button type="button" onClick={() => navigateTo('directory')} className="hover:text-emerald-500">
                  Municipal Directory
                </button>
                <button type="button" onClick={() => navigateTo('reports')} className="hover:text-emerald-500">
                  Reports
                </button>
                <button type="button" onClick={() => setDarkMode((d) => !d)} className="hover:text-emerald-500">
                  {darkMode ? 'Light Theme' : 'Dark Theme'}
                </button>
              </div>
            </div>
          </footer>
        </div>
      ) : (
        /* WORKSPACE LAYOUT (Sidebar + Top Breadcrumb Bar + Main Viewport) */
        <div className="min-h-screen flex">
          {/* Desktop Sidebar */}
          <aside className="hidden lg:flex w-64 shrink-0 flex-col border-r border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#090F1D]">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800/90">
              <button
                type="button"
                onClick={() => navigateTo('home')}
                className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-white"
              >
                NEURONEX INDIA
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateTo(item.id)}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-colors ${
                      active
                        ? 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/50 border border-transparent'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.id === 'alerts' && unackCount > 0 && (
                      <span className="font-mono tabular-nums text-[11px] text-rose-500 font-semibold">
                        {unackCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="p-4 border-t border-slate-200 dark:border-slate-800/90 text-xs space-y-2">
              <button
                type="button"
                onClick={() => handleOpenReportGarbageModal({ mode: 'Report Garbage' })}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 py-2 text-xs font-semibold text-rose-600 dark:text-rose-400 transition-colors"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>Report Garbage</span>
              </button>

              {user ? (
                <div className="space-y-1.5 pt-1">
                  <div className="font-semibold text-slate-900 dark:text-white truncate">
                    {user.name}
                  </div>
                  <div className="text-[11px] text-emerald-600 dark:text-emerald-400 truncate">
                    {user.role} · {user.state_scope || user.city_scope}
                  </div>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 py-1.5 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(true)}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 py-2 text-xs font-semibold text-white transition-colors"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>Sign In / Role Access</span>
                </button>
              )}
            </div>
          </aside>

          {/* Main Workspace Area */}
          <div className="flex-1 flex flex-col min-w-0">
            <header className="sticky top-0 z-30 h-16 border-b border-slate-200 dark:border-slate-800/90 bg-white/85 dark:bg-[#060B16]/85 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  aria-label="Open sidebar navigation"
                  className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Menu className="w-5 h-5" />
                </button>
                <div className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 truncate">
                  <span>NEURONEX INDIA</span>
                  <span className="mx-2">/</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{currentSectionTitle}</span>
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <form onSubmit={handleQuickSearchSubmit} className="hidden md:block relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={quickSearch}
                    onChange={(e) => setQuickSearch(e.target.value)}
                    placeholder="Search state, city, ward, module..."
                    className="pl-8 pr-3 py-1.5 w-56 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </form>

                <button
                  type="button"
                  onClick={() => setDarkMode((d) => !d)}
                  aria-label="Toggle light or dark mode"
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                </button>

                {!user && (
                  <button
                    type="button"
                    onClick={() => setAuthModalOpen(true)}
                    className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                  >
                    Sign In
                  </button>
                )}
              </div>
            </header>

            {/* Mobile Drawer */}
            {mobileMenuOpen && (
              <div className="fixed inset-0 z-50 lg:hidden flex">
                <div
                  onClick={() => setMobileMenuOpen(false)}
                  className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm"
                />
                <div className="relative z-10 w-64 bg-white dark:bg-[#090F1D] border-r border-slate-200 dark:border-slate-800 flex flex-col h-full">
                  <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
                    <span className="font-display font-bold text-slate-900 dark:text-white">NEURONEX INDIA</span>
                    <button
                      type="button"
                      onClick={() => setMobileMenuOpen(false)}
                      aria-label="Close sidebar"
                      className="p-1.5 rounded-lg text-slate-500"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <nav className="flex-1 overflow-y-auto p-3 space-y-1">
                    {NAV_ITEMS.map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => navigateTo(item.id)}
                          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium ${
                            section === item.id
                              ? 'bg-emerald-600/15 text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </nav>
                </div>
              </div>
            )}

            <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
              {section === 'dashboard' && (
                <DashboardView
                  overview={overview}
                  loading={loadingOverview}
                  darkMode={darkMode}
                  user={user}
                  onNavigate={navigateTo}
                  onSelectDetectionOnMap={handleSelectDetectionOnMap}
                  onOpenStateOnMap={handleOpenStateOnMap}
                  onOpenCityDirectory={handleOpenCityDirectory}
                />
              )}
              {section === 'map' && (
                <SmartWasteMap
                  cities={overview?.cities ?? []}
                  overview={overview}
                  initialSelectedDetection={selectedMapDetection}
                  initialStateId={mapStateId}
                  initialCategoryFilter={mapCategoryFilter}
                  onCreateReportFromDetection={handleCreateReportFromDetection}
                  onOpenWardDirectory={handleOpenCityDirectory}
                  onOpenReportGarbage={(prefill) =>
                    handleOpenReportGarbageModal({
                      cityId: prefill?.cityId,
                      wardId: prefill?.wardId,
                      mode: prefill?.mode || 'Report Garbage',
                    })
                  }
                />
              )}
              {section === 'advanced-map' && <AdvancedMapViews />}
              {section === 'directory' && (
                <MunicipalDirectoryView
                  cities={overview?.cities ?? []}
                  initialCityId={directoryCityId}
                  user={user}
                  onRequireAuth={() => setAuthModalOpen(true)}
                  onViewWardOnMap={handleViewWardOnMap}
                  onOpenReportModal={(opts) => handleOpenReportGarbageModal(opts)}
                  notify={notify}
                />
              )}
              {section === 'collections' && (
                <CollectionMonitoringView
                  cities={overview?.cities ?? []}
                  user={user}
                  onRequireAuth={() => setAuthModalOpen(true)}
                  notify={notify}
                />
              )}
              {section === 'analysis' && (
                <SatelliteAnalysisView
                  cities={overview?.cities ?? []}
                  user={user}
                  onRequireAuth={() => setAuthModalOpen(true)}
                  onSavedDetection={fetchOverview}
                  notify={notify}
                />
              )}
              {section === 'hotspots' && (
                <HotspotMonitoringView
                  darkMode={darkMode}
                  user={user}
                  onRequireAuth={() => setAuthModalOpen(true)}
                  onSelectDetectionOnMap={handleSelectDetectionOnMap}
                  onCityAdded={fetchOverview}
                  notify={notify}
                />
              )}
              {section === 'sensors' && (
                <SensorsRadarView
                  cities={overview?.cities ?? []}
                  user={user}
                  onRequireAuth={() => setAuthModalOpen(true)}
                  notify={notify}
                />
              )}
              {section === 'factories' && (
                <FactoriesView
                  cities={overview?.cities ?? []}
                  darkMode={darkMode}
                  user={user}
                  onRequireAuth={() => setAuthModalOpen(true)}
                  notify={notify}
                />
              )}
              {section === 'categories' && (
                <WasteCategoriesView
                  cities={overview?.cities ?? []}
                  darkMode={darkMode}
                  onFilterMapByCategory={handleFilterMapByCategory}
                />
              )}
              {section === 'traffic' && (
                <TrafficPollutionView
                  cities={overview?.cities ?? []}
                  user={user}
                  onRequireAuth={() => setAuthModalOpen(true)}
                  notify={notify}
                />
              )}
              {section === 'predictions' && <PredictionsView />}
              {section === 'comparison' && <ComparisonView />}
              {section === 'assistant' && <AiAssistantView />}
              {section === 'alerts' && (
                <AlertsView
                  user={user}
                  onRequireAuth={() => setAuthModalOpen(true)}
                  onAlertUpdated={fetchOverview}
                  onJumpToCoordinates={handleJumpToCoords}
                  notify={notify}
                />
              )}
              {section === 'analytics' && <AnalyticsView darkMode={darkMode} />}
              {section === 'reports' && (
                <ReportsView
                  cities={overview?.cities ?? []}
                  user={user}
                  prefillDetection={prefillReportDetection}
                  onRequireAuth={() => setAuthModalOpen(true)}
                  notify={notify}
                />
              )}
              {section === 'about' && (
                <AboutAndUsersView
                  user={user}
                  onRequireAuth={() => setAuthModalOpen(true)}
                  notify={notify}
                />
              )}
            </main>
          </div>
        </div>
      )}

      {/* Auth Modal */}
      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={(u) => setUser(u)}
        notify={notify}
      />

      {/* Citizen / Authority Report Garbage & Request Collection Modal */}
      <ReportGarbageModal
        open={reportModalOpen}
        cities={overview?.cities ?? []}
        initialCityId={reportModalCityId}
        initialWardId={reportModalWardId}
        initialMode={reportModalMode}
        onClose={() => setReportModalOpen(false)}
        notify={notify}
        onSubmitted={fetchOverview}
      />

      {/* Floating NEURONEX AI Quick Assistant */}
      {section !== 'assistant' && <FloatingNeuronexAssistant />}

      {/* Toast Stack */}
      <div className="fixed bottom-4 left-4 z-50 space-y-2 max-w-sm">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`rounded-xl border px-4 py-3 text-xs font-medium shadow-xl backdrop-blur-md ${
              t.type === 'error'
                ? 'bg-rose-950/90 border-rose-500/50 text-rose-100'
                : t.type === 'success'
                ? 'bg-emerald-950/90 border-emerald-500/50 text-emerald-100'
                : 'bg-slate-900/95 border-slate-700 text-slate-100'
            }`}
          >
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}
