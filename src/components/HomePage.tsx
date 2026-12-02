import {
  ArrowRight,
  MapPin,
  LayoutDashboard,
  Flag,
  Building2,
  Truck,
  Factory,
  Radio,
  FileText,
} from 'lucide-react';
import { NavSection, OverviewData } from '../types';

interface HomePageProps {
  overview: OverviewData | null;
  onNavigate: (section: NavSection) => void;
  onOpenReportGarbage: () => void;
}

export function HomePage({ overview, onNavigate, onOpenReportGarbage }: HomePageProps) {
  const kpis = overview?.kpis;

  const workflowSteps = [
    {
      num: '01.',
      title: 'Satellite Data Collection',
      desc: 'Ingests Sentinel-2 multispectral passes, NASA Earth observation tiles, and orbital urban corridors across all 28 States and 8 Union Territories.',
    },
    {
      num: '02.',
      title: 'AI Image Processing',
      desc: 'Normalizes surface reflectance, isolates terrain and water-body boundaries, and prepares overhead patches for vision inference.',
    },
    {
      num: '03.',
      title: 'Waste & Sensor Detection',
      desc: 'Combines Gemini Vision AI with IoT sensor nodes to flag plastic piles, open dumping, construction rubble, and landfill boundary drift.',
    },
    {
      num: '04.',
      title: 'Pan-India Hierarchical Mapping',
      desc: 'Drills seamlessly from India down to State, District, City, Municipal Body, and Ward with live color-coded indicators.',
    },
    {
      num: '05.',
      title: 'Municipal Directory Connection',
      desc: 'Connects every ward directly to verified Municipal Helplines, Sanitation Inspectors, Councillors, and vehicle dispatch queues.',
    },
    {
      num: '06.',
      title: 'Automated Reporting & Dispatch',
      desc: 'Generates PDF, Excel, and CSV briefs while routing garbage collection vehicles directly to critical hotspots.',
    },
  ];

  const panIndiaPillars = [
    {
      icon: MapPin,
      title: 'India National Waste Map',
      metric: `${kpis?.totalStates ?? 36} States & UTs`,
      desc: 'Click any State, District, City, Municipal Corporation, or Ward to inspect hotspots, clean areas, industrial zones, and collection vehicles.',
      action: () => onNavigate('map'),
      actionLabel: 'Explore India Map',
    },
    {
      icon: Building2,
      title: 'Municipal & Sanitation Directory',
      metric: `${kpis?.totalWards ?? 96} Monitored Wards`,
      desc: 'Access ward-wise Municipal Helplines, Councillor/Inspector records, verification sources, and direct Call, Email, and Report actions.',
      action: () => onNavigate('directory'),
      actionLabel: 'Open Directory',
    },
    {
      icon: Truck,
      title: 'All-India Collection Monitor',
      metric: `${kpis?.activeVehicles ?? 24} Active Vehicles`,
      desc: 'Track scheduled vs actual garbage pickups, overdue wards, vehicle GPS routes, and rapid collection dispatches nationwide.',
      action: () => onNavigate('collections'),
      actionLabel: 'Track Collections',
    },
    {
      icon: Factory,
      title: 'Factory & Industrial Waste',
      metric: `${kpis?.factoryCount ?? 8} Industrial Corridors`,
      desc: 'Monitor daily and monthly industrial waste footprints, effluent disposal methods, and state-level industrial comparisons.',
      action: () => onNavigate('factories'),
      actionLabel: 'Inspect Factories',
    },
    {
      icon: Radio,
      title: 'Radar & IoT Sensor Grid',
      metric: 'Live & Demo Telemetry',
      desc: 'Inspect sensor coordinates, fill-level severity, waste categories, and hardware health across urban and peri-urban wards.',
      action: () => onNavigate('sensors'),
      actionLabel: 'Open Sensor Radar',
    },
    {
      icon: FileText,
      title: 'Multi-Scope Auto Reports',
      metric: 'PDF · Excel · CSV',
      desc: 'Compile automated reports for Entire India, any State, District, City, Ward, Factory, or Waste Category from live SQLite records.',
      action: () => onNavigate('reports'),
      actionLabel: 'Generate Report',
    },
  ];

  return (
    <div className="space-y-20 pb-16">
      {/* Hero Section */}
      <section className="relative overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800/90 min-h-[540px] flex items-center">
        <img
          src="/src/assets/images/hero_earth_observation_1796221439376.jpg"
          alt="Orbital satellite view of India river plains and urban sprawl at twilight"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#040914]/95 via-[#060B16]/82 to-[#060B16]/45" />
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-20 pointer-events-none"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(16,185,129,0.18) 1px, transparent 1px), linear-gradient(to bottom, rgba(6,182,212,0.18) 1px, transparent 1px)',
            backgroundSize: '64px 64px',
          }}
        />

        <div className="relative z-10 w-full px-6 py-14 sm:px-12 lg:px-16 max-w-4xl">
          <p className="text-xs font-mono tracking-wider uppercase text-emerald-400 mb-4">
            NEURONEX · ONE INDIA. ONE INTELLIGENT WASTE MONITORING NETWORK.
          </p>
          <h1
            className="font-display font-bold text-white tracking-tight text-balance leading-[1.08]"
            style={{ fontSize: 'clamp(2.15rem, 4.1vw, 3.6rem)' }}
          >
            MONITORING INDIA. DETECTING WASTE. BUILDING A CLEANER FUTURE.
          </h1>
          <p className="mt-5 text-base sm:text-lg text-slate-200/90 max-w-2xl leading-relaxed">
            One Intelligent Platform to Monitor Waste, Connect Municipal Authorities and Transform India&apos;s Environmental Management.
          </p>
          <p className="mt-3 text-sm text-slate-300/80 max-w-2xl leading-relaxed">
            Hierarchical surveillance spanning all 28 States, 8 Union Territories, districts, municipal corporations, municipal councils, nagar panchayats, and wards—uniting satellite AI, IoT sensors, factory monitoring, and verified municipal directories.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3.5">
            <button
              onClick={() => onNavigate('map')}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold px-6 py-3 text-sm transition-colors whitespace-nowrap shrink-0"
            >
              <MapPin className="w-4 h-4" />
              <span>Explore India Map</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => onNavigate('dashboard')}
              className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/50 bg-slate-900/75 hover:bg-slate-800/90 text-cyan-200 font-medium px-5 py-3 text-sm backdrop-blur-md transition-colors whitespace-nowrap shrink-0"
            >
              <LayoutDashboard className="w-4 h-4" />
              <span>Open National Dashboard</span>
            </button>
            <button
              onClick={onOpenReportGarbage}
              className="inline-flex items-center gap-2 rounded-xl border border-rose-400/50 bg-rose-950/60 hover:bg-rose-900/70 text-rose-200 font-medium px-5 py-3 text-sm backdrop-blur-md transition-colors whitespace-nowrap shrink-0"
            >
              <Flag className="w-4 h-4" />
              <span>Report Garbage</span>
            </button>
          </div>
        </div>
      </section>

      {/* Pan-India Live Telemetry KPI Strip */}
      <section className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">National Coverage</div>
          <div className="mt-2 text-2xl sm:text-3xl font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
            {kpis?.totalStates ?? 36} <span className="text-sm font-normal text-slate-400">States &amp; UTs</span>
          </div>
          <div className="mt-1 text-xs text-emerald-600 dark:text-emerald-400">
            {kpis?.totalDistricts ?? 48} Districts · {kpis?.totalCities ?? 48} Cities
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Monitored Wards</div>
          <div className="mt-2 text-2xl sm:text-3xl font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
            {kpis?.totalWards ?? 96}
          </div>
          <div className="mt-1 text-xs text-amber-600 dark:text-amber-400">
            {kpis?.criticalWasteZones ?? 0} Critical Waste Zones
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Active Fleet &amp; Industry</div>
          <div className="mt-2 text-2xl sm:text-3xl font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
            {kpis?.activeVehicles ?? 24} <span className="text-sm font-normal text-slate-400">Vehicles</span>
          </div>
          <div className="mt-1 text-xs text-cyan-600 dark:text-cyan-400">
            {kpis?.factoryCount ?? 8} Factories · {kpis?.totalIndustrialDailyTons ?? 0} t/day
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Mean AI Confidence</div>
          <div className="mt-2 text-2xl sm:text-3xl font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
            {kpis?.aiDetectionAccuracy ?? 92.1}%
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {kpis?.wasteHotspotsDetected ?? 0} Active Waste Detections
          </div>
        </div>
      </section>

      {/* Live Regional Satellite Showcase (Before vs Today Across India) */}
      <section>
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div className="max-w-2xl">
            <p className="text-xs font-mono uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              Multi-Biome Orbital Evidence
            </p>
            <h2 className="mt-1.5 text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white">
              India Satellite Before &amp; Today Visual Feeds
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              Inspect 2024 clean baselines against 2026 detections across coastal estuaries, Gangetic plains, industrial corridors, and mountain valleys.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={() => onNavigate('comparison')}
              className="rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-4 py-2 transition-colors whitespace-nowrap"
            >
              Compare All 48 Cities
            </button>
            <button
              onClick={() => onNavigate('hotspots')}
              className="rounded-lg border border-slate-300 dark:border-slate-700 hover:border-emerald-500 text-slate-700 dark:text-slate-200 text-xs font-semibold px-4 py-2 transition-colors whitespace-nowrap"
            >
              Open City Tracker
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              city: 'Chennai, Tamil Nadu',
              biome: 'Coastal Estuary · Plastic Drift',
              beforeImg: '/src/assets/images/sat_coastal_before_1796229263054.jpg',
              afterImg: '/src/assets/images/sat_coastal_today_1796229263258.jpg',
              delta: '+148% surface shift',
            },
            {
              city: 'Patna, Bihar',
              biome: 'Gangetic Floodplain · Open Dumps',
              beforeImg: '/src/assets/images/sat_patna_before_1796221440315.jpg',
              afterImg: '/src/assets/images/sat_patna_after_1796221440827.jpg',
              delta: '+308% expansion',
            },
            {
              city: 'Kanpur / Ahmedabad Corridor',
              biome: 'Industrial Zone · Sludge & Scrap',
              beforeImg: '/src/assets/images/sat_industrial_before_1796229264963.jpg',
              afterImg: '/src/assets/images/sat_industrial_today_1796229265190.jpg',
              delta: '+112% effluent zone',
            },
            {
              city: 'Dehradun / NE Valleys',
              biome: 'Hill River Terrace · Embankment',
              beforeImg: '/src/assets/images/sat_valley_before_1796229265510.jpg',
              afterImg: '/src/assets/images/sat_valley_today_1796229265705.jpg',
              delta: '+86% slope spillover',
            },
          ].map((card) => (
            <button
              key={card.city}
              type="button"
              onClick={() => onNavigate('comparison')}
              className="group text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] overflow-hidden hover:border-emerald-500/60 transition-colors flex flex-col"
            >
              <div className="grid grid-cols-2 gap-0.5 bg-slate-900 aspect-[16/10] w-full overflow-hidden">
                <div className="relative h-full w-full overflow-hidden">
                  <img
                    src={card.beforeImg}
                    alt={`${card.city} 2024 baseline`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <span className="absolute bottom-1.5 left-1.5 rounded bg-slate-950/85 px-1.5 py-0.5 text-[10px] font-mono text-white">
                    Before
                  </span>
                </div>
                <div className="relative h-full w-full overflow-hidden">
                  <img
                    src={card.afterImg}
                    alt={`${card.city} 2026 today pass`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <span className="absolute bottom-1.5 right-1.5 rounded bg-emerald-950/90 border border-emerald-500/40 px-1.5 py-0.5 text-[10px] font-mono text-emerald-300">
                    Today
                  </span>
                </div>
              </div>
              <div className="p-4 flex-1 flex flex-col justify-between">
                <div>
                  <div className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
                    {card.delta}
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                    {card.city}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{card.biome}</p>
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Pan-India Command Blueprint + Orbital & UAV Drone Fleet */}
      <section className="space-y-6">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 relative bg-slate-950 min-h-[260px] lg:min-h-[340px] overflow-hidden">
            <img
              src="/assets/aistudio/image_d71b0df9.png"
              alt="NEURONEX Pan-India Waste Intelligence Command Blueprint"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-transparent pointer-events-none" />
            <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-xs font-mono text-slate-200">
              <span>Command Architecture Blueprint · 36 States &amp; UTs</span>
              <span className="text-emerald-300">Satellite + AI + Municipal Grid</span>
            </div>
          </div>

          <div className="lg:col-span-5 p-6 sm:p-8 flex flex-col justify-between gap-5">
            <div>
              <p className="text-xs font-mono uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
                Unified Command Vision
              </p>
              <h2 className="mt-1.5 text-2xl font-display font-bold text-slate-900 dark:text-white text-balance">
                Spaceborne Satellites, UAV Drones &amp; Citizen AI in One Console
              </h2>
              <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Combine orbital Sentinel-2 sweeps with low-altitude municipal drone orthophotos, ultrasonic IoT bins, and verified ward helplines to eliminate blind spots from metropolis landfills to riverfront wards.
              </p>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('map')}
                className="rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-4 py-2 transition-colors whitespace-nowrap"
              >
                Launch India Map
              </button>
              <button
                type="button"
                onClick={() => onNavigate('analysis')}
                className="rounded-lg border border-slate-300 dark:border-slate-700 hover:border-cyan-500 text-slate-700 dark:text-slate-200 text-xs font-semibold px-4 py-2 transition-colors whitespace-nowrap"
              >
                Open Drone &amp; Sat AI
              </button>
              <button
                type="button"
                onClick={() => onNavigate('assistant')}
                className="rounded-lg border border-slate-300 dark:border-slate-700 hover:border-emerald-500 text-slate-700 dark:text-slate-200 text-xs font-semibold px-4 py-2 transition-colors whitespace-nowrap"
              >
                Ask AI Assistant
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              title: 'Sentinel-2 Orbital Indian Pass',
              meta: 'Macro Swath · 10m Multispectral',
              desc: 'Tracks large-scale landfill expansion, coastal plastic drift, and state-level hotspots across the peninsula.',
              img: '/src/assets/images/satellite_orbit_india_pass_1796230872135.jpg',
              target: 'analysis' as NavSection,
              cta: 'Scan Satellite Frames',
            },
            {
              title: 'Autonomous UAV Riverbank Survey',
              meta: '40m AGL Drone · Optical + LiDAR',
              desc: 'Captures high-density plastic piles and illegal embankment dumping along urban rivers with ward precision.',
              img: '/src/assets/images/drone_waste_survey_india_1796230871837.jpg',
              target: 'sensors' as NavSection,
              cta: 'Inspect Drone & Sensors',
            },
            {
              title: 'Smart Transfer Hub & Fleet Aerial',
              meta: 'Municipal Ops · Segregated Bays',
              desc: 'Monitors tipper truck loading bays, transfer station throughput, and real-time route dispatch efficiency.',
              img: '/src/assets/images/drone_collection_fleet_india_1796230872962.jpg',
              target: 'collections' as NavSection,
              cta: 'View Collection Fleet',
            },
          ].map((item) => (
            <button
              key={item.title}
              type="button"
              onClick={() => onNavigate(item.target)}
              className="group text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] overflow-hidden hover:border-emerald-500/60 transition-colors flex flex-col"
            >
              <div className="aspect-[16/9] w-full overflow-hidden bg-slate-900 relative">
                <img
                  src={item.img}
                  alt={item.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-transparent" />
                <span className="absolute bottom-2 left-3 text-[11px] font-mono text-emerald-300">
                  {item.meta}
                </span>
              </div>
              <div className="p-4 flex-1 flex flex-col justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{item.title}</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">{item.desc}</p>
                </div>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-cyan-600 dark:text-cyan-400">
                  <span>{item.cta}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* How It Works */}
      <section>
        <div className="max-w-2xl mb-8">
          <p className="text-xs font-mono uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            National Operations Architecture
          </p>
          <h2 className="mt-2 text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white text-balance">
            How the Pan-India Waste Network Works
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Six integrated layers unite spaceborne observation with ward-level municipal execution.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {workflowSteps.map((step) => (
            <div
              key={step.num}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-6 hover:border-emerald-500/50 transition-colors"
            >
              <div className="text-xs font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                {step.num}
              </div>
              <h3 className="mt-2 text-base font-semibold text-slate-900 dark:text-white">
                {step.title}
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {step.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Pan-India Pillars */}
      <section>
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div className="max-w-2xl">
            <p className="text-xs font-mono uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
              Platform Modules
            </p>
            <h2 className="mt-2 text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white">
              National, State &amp; Ward-Level Capabilities
            </h2>
          </div>
          <button
            onClick={() => onNavigate('dashboard')}
            className="text-sm font-medium text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <span>Open Role Dashboards</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {panIndiaPillars.map((cap) => {
            const Icon = cap.icon;
            return (
              <div
                key={cap.title}
                className="flex flex-col justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-6"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <div className="p-2.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {cap.metric}
                    </span>
                  </div>
                  <h3 className="mt-4 text-base font-semibold text-slate-900 dark:text-white">
                    {cap.title}
                  </h3>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {cap.desc}
                  </p>
                </div>
                <button
                  onClick={cap.action}
                  className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-600 dark:text-cyan-400 hover:text-cyan-500 transition-colors"
                >
                  <span>{cap.actionLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Team Neuronex Banner */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-gradient-to-br from-[#0A1628] to-[#0D1F2D] text-white p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="max-w-2xl">
          <p className="text-xs font-mono uppercase tracking-wider text-cyan-400">
            Team Neuronex · &ldquo;Intelligence from Space. Solutions for Earth.&rdquo;
          </p>
          <h2 className="mt-2 text-2xl font-display font-bold">
            NEURONEX – ONE INDIA. ONE INTELLIGENT WASTE MONITORING NETWORK.
          </h2>
          <p className="mt-2 text-sm text-slate-300 leading-relaxed">
            Built to scale seamlessly from SQLite to PostgreSQL/PostGIS, connecting National Administrators, State Nodal Officers, Municipal Corporations, and Environmental Researchers on one transparent platform.
          </p>
        </div>
        <div className="flex flex-wrap gap-3 shrink-0">
          <button
            onClick={() => onNavigate('assistant')}
            className="rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold px-4 py-2.5 text-xs transition-colors whitespace-nowrap"
          >
            Ask Neuronex AI
          </button>
          <button
            onClick={() => onNavigate('analysis')}
            className="rounded-xl border border-slate-600 hover:border-slate-400 text-slate-200 font-medium px-4 py-2.5 text-xs transition-colors whitespace-nowrap"
          >
            AI Satellite Scanner
          </button>
        </div>
      </section>
    </div>
  );
}
