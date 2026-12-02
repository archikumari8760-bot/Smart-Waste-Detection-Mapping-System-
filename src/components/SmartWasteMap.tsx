import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Search,
  Layers,
  FileText,
  X,
  Building2,
  Flag,
  RotateCcw,
  Maximize2,
  Minimize2,
  Navigation,
  Phone,
  Truck,
  Radio,
  Sparkles,
  Crosshair,
} from 'lucide-react';
import { apiFetch } from '../api';
import {
  City,
  DistrictInfo,
  DistrictLiveStats,
  FactoryRecord,
  OverviewData,
  SensorNode,
  StateInfo,
  StateLiveStats,
  VehicleRecord,
  WardDirectoryItem,
  WasteDetection,
} from '../types';

interface SmartWasteMapProps {
  cities: City[];
  overview?: OverviewData | null;
  initialSelectedDetection?: WasteDetection | null;
  initialStateId?: number | null;
  initialCategoryFilter?: string;
  onCreateReportFromDetection: (det: WasteDetection) => void;
  onOpenWardDirectory: (cityId: number) => void;
  onOpenReportGarbage: (prefill?: { cityId?: number; wardId?: number; mode?: 'Report Garbage' | 'Request Collection' }) => void;
}

type MapTileMode = 'satellite' | 'hybrid' | 'terrain' | 'default';

interface LiveFeedMeta {
  connectedClients: number;
  liveHardwareFeedActive: boolean;
  lastSyncTimestamp: string | null;
  totalVehicles: number;
  gpsConnectedVehicles: number;
  liveSensors: number;
  lastReportAt: string | null;
  message: string;
}

function getMarkerColor(det: WasteDetection): string {
  if (det.risk_level === 'Low' || det.status === 'Cleared') return '#10b981'; // GREEN: Clean area
  if (det.category === 'Industrial Waste' || det.risk_level === 'Landfill') return '#a855f7'; // PURPLE: Industrial/Landfill
  if (det.category === 'Open Garbage Dumps') return '#f97316'; // ORANGE: Illegal dumping location
  if (det.risk_level === 'Critical') return '#ef4444'; // RED: Critical garbage accumulation
  if (det.risk_level === 'Moderate') return '#f59e0b'; // YELLOW: Moderate garbage accumulation
  return '#10b981';
}

function makeSafePopup(title: string, subtitle: string, lines: Array<[string, string]>) {
  const el = document.createElement('div');
  el.style.minWidth = '220px';
  el.style.fontSize = '12px';
  el.style.lineHeight = '1.5';

  const t = document.createElement('div');
  t.style.fontWeight = '700';
  t.style.fontSize = '13px';
  t.style.marginBottom = '3px';
  t.textContent = title;
  el.appendChild(t);

  if (subtitle) {
    const sub = document.createElement('div');
    sub.style.opacity = '0.8';
    sub.style.marginBottom = '6px';
    sub.textContent = subtitle;
    el.appendChild(sub);
  }

  for (const [k, v] of lines) {
    const row = document.createElement('div');
    const b = document.createElement('strong');
    b.textContent = `${k} `;
    row.appendChild(b);
    row.appendChild(document.createTextNode(v));
    el.appendChild(row);
  }
  return el;
}

export function SmartWasteMap({
  cities,
  overview,
  initialSelectedDetection,
  initialStateId,
  initialCategoryFilter = 'all',
  onCreateReportFromDetection,
  onOpenWardDirectory,
  onOpenReportGarbage,
}: SmartWasteMapProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapWrapperRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const baseTileRef = useRef<L.TileLayer | null>(null);
  const labelTileRef = useRef<L.TileLayer | null>(null);
  const mainLayerRef = useRef<L.LayerGroup | null>(null);
  const heatLayerRef = useRef<L.LayerGroup | null>(null);
  const boundaryLayerRef = useRef<L.LayerGroup | null>(null);

  const [states, setStates] = useState<StateInfo[]>([]);
  const [districts, setDistricts] = useState<DistrictInfo[]>([]);
  const [hierarchyCities, setHierarchyCities] = useState<City[]>(cities);
  const [wards, setWards] = useState<WardDirectoryItem[]>([]);
  const [availableDates, setAvailableDates] = useState<Array<{ date: string; count: number }>>([]);
  const [detections, setDetections] = useState<WasteDetection[]>([]);
  const [sensors, setSensors] = useState<SensorNode[]>([]);
  const [factories, setFactories] = useState<FactoryRecord[]>([]);
  const [vehicles, setVehicles] = useState<VehicleRecord[]>([]);
  const [stateStats, setStateStats] = useState<StateLiveStats | null>(null);
  const [districtStats, setDistrictStats] = useState<DistrictLiveStats | null>(null);

  const [stateFilter, setStateFilter] = useState<string>(initialStateId ? String(initialStateId) : 'all');
  const [districtFilter, setDistrictFilter] = useState<string>('all');
  const [cityFilter, setCityFilter] = useState<string>('all');
  const [wardFilter, setWardFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>(initialCategoryFilter);
  const [riskFilter, setRiskFilter] = useState<string>('all');
  const [collectionStatusFilter, setCollectionStatusFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [mapMode, setMapMode] = useState<MapTileMode>('satellite');
  const [mapZoom, setMapZoom] = useState<number>(5);

  const [showHeatmap, setShowHeatmap] = useState<boolean>(true);
  const [showBoundaries, setShowBoundaries] = useState<boolean>(true);
  const [clusterMarkers, setClusterMarkers] = useState<boolean>(false);
  const [showSensors, setShowSensors] = useState<boolean>(true);
  const [showVehicles, setShowVehicles] = useState<boolean>(true);
  const [showFactories, setShowFactories] = useState<boolean>(true);
  const [autoRefresh, setAutoRefresh] = useState<boolean>(true);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  const [selectedDetection, setSelectedDetection] = useState<WasteDetection | null>(
    initialSelectedDetection ?? null
  );
  const [selectedWard, setSelectedWard] = useState<WardDirectoryItem | null>(null);
  const [selectedVehicle, setSelectedVehicle] = useState<VehicleRecord | null>(null);

  const [sseConnected, setSseConnected] = useState<boolean>(false);
  const [liveStatus, setLiveStatus] = useState<LiveFeedMeta | null>(null);
  const [lastLiveEventText, setLastLiveEventText] = useState<string | null>(null);
  const [triggeringPulse, setTriggeringPulse] = useState<boolean>(false);
  const autoFocusedBiharRef = useRef<boolean>(false);

  const activeCities = hierarchyCities.length > 0 ? hierarchyCities : cities;

  const loadStaticLayers = () => {
    apiFetch<{ states: StateInfo[] }>('/api/india/states')
      .then((res) => setStates(res.states))
      .catch(() => {});
    apiFetch<{ cities: City[] }>('/api/cities')
      .then((res) => {
        if (res.cities && res.cities.length > 0) setHierarchyCities(res.cities);
      })
      .catch(() => {});
    apiFetch<{ sensors: SensorNode[] }>('/api/sensors')
      .then((res) => setSensors(res.sensors))
      .catch(() => {});
    apiFetch<{ factories: FactoryRecord[] }>('/api/factories')
      .then((res) => setFactories(res.factories))
      .catch(() => {});
    apiFetch<{ vehicles: VehicleRecord[] }>('/api/traffic-pollution')
      .then((res) => setVehicles(res.vehicles))
      .catch(() => {});
    apiFetch<LiveFeedMeta>('/api/live/status')
      .then((st) => setLiveStatus(st))
      .catch(() => {});
  };

  const loadDetections = () => {
    const params = new URLSearchParams();
    if (stateFilter !== 'all') params.set('stateId', stateFilter);
    if (districtFilter !== 'all') params.set('districtId', districtFilter);
    if (cityFilter !== 'all') params.set('cityId', cityFilter);
    if (wardFilter !== 'all') params.set('wardId', wardFilter);
    if (categoryFilter !== 'all') params.set('category', categoryFilter);
    if (riskFilter !== 'all') params.set('risk', riskFilter);
    if (collectionStatusFilter !== 'all') params.set('collectionStatus', collectionStatusFilter);
    if (dateFilter && dateFilter !== 'all') params.set('date', dateFilter);
    if (searchQuery.trim()) params.set('search', searchQuery.trim());
    apiFetch<{ detections: WasteDetection[] }>(`/api/detections?${params.toString()}`)
      .then((res) => setDetections(res.detections))
      .catch(() => {});
  };

  useEffect(() => {
    loadStaticLayers();
  }, []);

  // Subscribe to Real-Time Server-Sent Events (/api/live/stream)
  useEffect(() => {
    if (!autoRefresh) {
      setSseConnected(false);
      return;
    }

    const es = new EventSource('/api/live/stream');
    es.addEventListener('connected', () => {
      setSseConnected(true);
    });

    const handleLiveUpdate = (label: string) => (ev: MessageEvent) => {
      try {
        const parsed = JSON.parse(ev.data);
        setLastLiveEventText(
          `${label} · ${parsed.source} · ${new Date(parsed.timestamp).toLocaleTimeString()}`
        );
      } catch {
        setLastLiveEventText(`${label} · ${new Date().toLocaleTimeString()}`);
      }
      loadDetections();
      loadStaticLayers();
    };

    es.addEventListener('detection:created', handleLiveUpdate('New Detection'));
    es.addEventListener('detection:updated', handleLiveUpdate('Status Updated'));
    es.addEventListener('report:created', handleLiveUpdate('Citizen Report'));
    es.addEventListener('report:updated', handleLiveUpdate('Complaint Updated'));
    es.addEventListener('vehicle:gps', handleLiveUpdate('Vehicle GPS Update'));
    es.addEventListener('sensor:reading', handleLiveUpdate('Sensor Reading'));
    es.addEventListener('collection:updated', handleLiveUpdate('Collection Updated'));
    es.addEventListener('demo:pulse', handleLiveUpdate('Demo Pulse (Simulated)'));

    es.onerror = () => {
      setSseConnected(false);
    };

    return () => {
      es.close();
    };
  }, [autoRefresh, stateFilter, districtFilter, cityFilter, wardFilter, categoryFilter, riskFilter, collectionStatusFilter, dateFilter, searchQuery]);

  // Load Cascading Hierarchy + Available Scan Dates + State/District Live Monitoring Summaries
  useEffect(() => {
    const params = new URLSearchParams();
    if (stateFilter !== 'all') params.set('stateId', stateFilter);
    if (districtFilter !== 'all') params.set('districtId', districtFilter);
    if (cityFilter !== 'all') params.set('cityId', cityFilter);
    apiFetch<{ districts: DistrictInfo[]; cities?: City[]; wards: WardDirectoryItem[] }>(`/api/india/hierarchy?${params.toString()}`)
      .then((res) => {
        setDistricts(res.districts);
        setWards(res.wards);
      })
      .catch(() => {});

    apiFetch<{ dates: Array<{ date: string; count: number }> }>(`/api/detections/dates?${params.toString()}`)
      .then((res) => {
        setAvailableDates(res.dates || []);
        if (dateFilter !== 'all' && !(res.dates || []).some((d) => d.date === dateFilter)) {
          setDateFilter('all');
        }
      })
      .catch(() => {});

    if (stateFilter !== 'all') {
      apiFetch<{ stats: StateLiveStats }>(`/api/live/state-stats/${stateFilter}`)
        .then((res) => setStateStats(res.stats))
        .catch(() => setStateStats(null));
    } else {
      setStateStats(null);
    }

    if (districtFilter !== 'all') {
      apiFetch<{ stats: DistrictLiveStats }>(`/api/live/district-stats/${districtFilter}`)
        .then((res) => setDistrictStats(res.stats))
        .catch(() => setDistrictStats(null));
    } else {
      setDistrictStats(null);
    }
  }, [stateFilter, districtFilter, cityFilter]);

  // Load Detections
  useEffect(() => {
    loadDetections();
  }, [stateFilter, districtFilter, cityFilter, wardFilter, categoryFilter, riskFilter, collectionStatusFilter, dateFilter, searchQuery]);

  // Initialize Map centered on India
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [22.5937, 78.9629],
      zoom: 5,
      zoomControl: true,
    });

    boundaryLayerRef.current = L.layerGroup().addTo(map);
    heatLayerRef.current = L.layerGroup().addTo(map);
    mainLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    map.on('zoomend', () => {
      setMapZoom(map.getZoom());
    });

    if (initialSelectedDetection) {
      map.setView([initialSelectedDetection.latitude, initialSelectedDetection.longitude], 13);
    } else if (initialStateId && states.length) {
      const st = states.find((s) => s.id === initialStateId);
      if (st) map.setView([st.latitude, st.longitude], 7);
    }

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    setTimeout(() => map.invalidateSize(), 220);
  }, [isFullscreen]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (initialSelectedDetection) {
      setSelectedDetection(initialSelectedDetection);
      setSelectedWard(null);
      setSelectedVehicle(null);
      map.flyTo([initialSelectedDetection.latitude, initialSelectedDetection.longitude], 13, { duration: 0.7 });
    }
  }, [initialSelectedDetection]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !states.length) return;
    if (initialStateId) {
      const st = states.find((s) => s.id === initialStateId);
      if (st) {
        setStateFilter(String(initialStateId));
        map.flyTo([st.latitude, st.longitude], 7, { duration: 0.7 });
      }
      return;
    }
    if (!initialSelectedDetection && !autoFocusedBiharRef.current) {
      const bihar = states.find((s) => s.code === 'BR' || s.name.toLowerCase() === 'bihar');
      if (bihar) {
        autoFocusedBiharRef.current = true;
        setStateFilter(String(bihar.id));
        map.flyTo([25.75, 85.75], 7, { duration: 0.7 });
      }
    }
  }, [initialStateId, initialSelectedDetection, states]);

  // Tile Mode Switcher
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (baseTileRef.current) map.removeLayer(baseTileRef.current);
    if (labelTileRef.current) {
      map.removeLayer(labelTileRef.current);
      labelTileRef.current = null;
    }

    if (mapMode === 'satellite' || mapMode === 'hybrid') {
      baseTileRef.current = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        { attribution: 'Imagery © Esri, Sentinel-2', maxZoom: 19 }
      ).addTo(map);
      if (mapMode === 'hybrid') {
        labelTileRef.current = L.tileLayer(
          'https://{s}.basemaps.cartocdn.com/light_only_labels/{z}/{x}/{y}{r}.png',
          { attribution: 'Labels © CARTO', maxZoom: 19 }
        ).addTo(map);
      }
    } else if (mapMode === 'terrain') {
      baseTileRef.current = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
        { attribution: 'Terrain © Esri Topo', maxZoom: 19 }
      ).addTo(map);
    } else {
      baseTileRef.current = L.tileLayer(
        'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png',
        { attribution: '© OpenStreetMap © CARTO', maxZoom: 19 }
      ).addTo(map);
    }
  }, [mapMode]);

  // Render Pan-India Markers + Boundaries + Hierarchy Drill-Down
  useEffect(() => {
    const layer = mainLayerRef.current;
    const heatLayer = heatLayerRef.current;
    const boundaryLayer = boundaryLayerRef.current;
    const map = mapRef.current;
    if (!layer || !heatLayer || !boundaryLayer || !map) return;

    layer.clearLayers();
    heatLayer.clearLayers();
    boundaryLayer.clearLayers();

    // State & District Boundaries when enabled
    if (showBoundaries && stateFilter !== 'all') {
      const activeState = states.find((s) => String(s.id) === stateFilter);
      if (activeState) {
        L.circle([activeState.latitude, activeState.longitude], {
          radius: 135000,
          color: '#10b981',
          weight: 1.5,
          dashArray: '8 6',
          fillOpacity: 0.03,
        }).addTo(boundaryLayer);
      }
      for (const dist of districts) {
        L.circle([dist.latitude, dist.longitude], {
          radius: 26000,
          color: '#06b6d4',
          weight: 1.4,
          dashArray: '4 4',
          fillColor: '#06b6d4',
          fillOpacity: 0.05,
        })
          .bindPopup(
            makeSafePopup(`${dist.name} District`, activeState?.name || '', [
              ['Population:', Number(dist.population || 0).toLocaleString()],
              ['Action:', 'Select District filter to inspect all hotspots'],
            ])
          )
          .on('click', () => handleDistrictSelect(String(dist.id)))
          .addTo(boundaryLayer);
      }
    }

    // All-India Clickable State Hubs
    if (stateFilter === 'all' && cityFilter === 'all' && !searchQuery.trim()) {
      for (const st of states) {
        const isCritical = (st.critical_count ?? 0) > 0;
        const fill = isCritical ? '#ef4444' : '#f59e0b';
        const marker = L.circleMarker([st.latitude, st.longitude], {
          radius: isCritical ? 9 : 7,
          color: '#ffffff',
          weight: 1.5,
          fillColor: fill,
          fillOpacity: 0.85,
        });
        marker.bindPopup(
          makeSafePopup(st.name, `${st.type} · Capital: ${st.capital}`, [
            ['Districts:', String(st.district_count ?? 1)],
            ['Cities:', String(st.city_count ?? 1)],
            ['Wards:', String(st.ward_count ?? 2)],
            ['Critical Hotspots:', String(st.critical_count ?? 0)],
          ])
        );
        marker.on('click', () => {
          handleStateSelect(String(st.id));
        });
        marker.addTo(layer);
      }
    }

    // Marker Clustering when enabled & zoomed out (< 7)
    if (clusterMarkers && mapZoom < 7 && detections.length > 8) {
      const buckets = new Map<string, { items: WasteDetection[]; latSum: number; lngSum: number }>();
      for (const det of detections) {
        const key = `${Math.round(det.latitude * 2) / 2}_${Math.round(det.longitude * 2) / 2}`;
        const existing = buckets.get(key);
        if (existing) {
          existing.items.push(det);
          existing.latSum += det.latitude;
          existing.lngSum += det.longitude;
        } else {
          buckets.set(key, { items: [det], latSum: det.latitude, lngSum: det.longitude });
        }
      }

      for (const bucket of buckets.values()) {
        const avgLat = bucket.latSum / bucket.items.length;
        const avgLng = bucket.lngSum / bucket.items.length;
        const hasCritical = bucket.items.some((i) => i.risk_level === 'Critical');
        const marker = L.circleMarker([avgLat, avgLng], {
          radius: Math.min(20, 10 + bucket.items.length * 1.4),
          color: '#ffffff',
          weight: 2,
          fillColor: hasCritical ? '#ef4444' : '#f59e0b',
          fillOpacity: 0.9,
        });
        marker.bindPopup(
          makeSafePopup(
            `${bucket.items.length} Waste Locations Clustered`,
            bucket.items[0].city_state || 'India Cluster',
            [['Click Action:', 'Zooming into cluster']]
          )
        );
        marker.on('click', () => {
          map.flyTo([avgLat, avgLng], 9, { duration: 0.6 });
        });
        marker.addTo(layer);
      }
    } else {
      // Individual Waste Detection Markers (RED / YELLOW / GREEN / PURPLE / ORANGE)
      for (const det of detections) {
        const color = getMarkerColor(det);
        if (
          showHeatmap &&
          (det.risk_level === 'Critical' || det.risk_level === 'Moderate' || det.risk_level === 'Landfill')
        ) {
          L.circle([det.latitude, det.longitude], {
            radius: det.risk_level === 'Critical' ? 3200 : 2100,
            stroke: false,
            fillColor: color,
            fillOpacity: 0.16,
          }).addTo(heatLayer);
        }

        const marker = L.circleMarker([det.latitude, det.longitude], {
          radius: det.risk_level === 'Critical' ? 10 : 8,
          color: '#ffffff',
          weight: 2,
          fillColor: color,
          fillOpacity: 0.92,
        });

        marker.bindPopup(
          makeSafePopup(det.title, `${det.city_name || ''}, ${det.city_state || ''}`, [
            ['Category:', det.category],
            ['Severity:', det.risk_level],
            ['Est. Quantity:', `${det.estimated_tons ?? Math.round(det.affected_area_sqm / 950)} tons`],
            ['Origin:', det.data_origin || (det.is_simulated ? 'Demo Simulation' : 'Gemini AI')],
            ['Coords:', `${det.latitude.toFixed(4)}° N, ${det.longitude.toFixed(4)}° E`],
          ])
        );
        marker.on('click', () => {
          setSelectedWard(null);
          setSelectedVehicle(null);
          setSelectedDetection(det);
        });
        marker.addTo(layer);
      }
    }

    // Ward Boundaries when a City is selected
    if (cityFilter !== 'all' && showBoundaries) {
      for (const w of wards) {
        const wColor =
          w.cleanliness_status === 'Critical'
            ? '#ef4444'
            : w.cleanliness_status === 'Moderate'
            ? '#f59e0b'
            : '#10b981';
        const circle = L.circle([w.latitude, w.longitude], {
          radius: w.boundary_radius_m || 850,
          color: wColor,
          weight: 2,
          dashArray: '5 4',
          fillColor: wColor,
          fillOpacity: 0.14,
        });
        circle.bindPopup(
          makeSafePopup(`${w.ward_number}: ${w.ward_name}`, w.municipal_body_name || w.city_name || '', [
            ['Cleanliness:', w.cleanliness_status],
            ['Helpline:', w.helpline_number],
            ['Inspector:', w.sanitation_inspector_name],
          ])
        );
        circle.on('click', () => {
          setSelectedDetection(null);
          setSelectedVehicle(null);
          setSelectedWard(w);
        });
        circle.addTo(boundaryLayer);
      }
    }

    const allowedCityIds = new Set(
      activeCities
        .filter(
          (c) =>
            (stateFilter === 'all' || String(c.state_id) === stateFilter) &&
            (districtFilter === 'all' || String(c.district_id) === districtFilter) &&
            (cityFilter === 'all' || String(c.id) === cityFilter)
        )
        .map((c) => c.id)
    );
    const hasGeoScope = stateFilter !== 'all' || districtFilter !== 'all' || cityFilter !== 'all';

    // Industrial Factories (PURPLE)
    if (showFactories) {
      const scopedFactories = factories.filter(
        (f) =>
          (stateFilter === 'all' || String(f.state_id) === stateFilter) &&
          (!hasGeoScope || allowedCityIds.has(f.city_id))
      );
      for (const f of scopedFactories) {
        const fCircle = L.circle([f.latitude, f.longitude], {
          radius: f.boundary_radius_m || 450,
          color: '#a855f7',
          weight: 2,
          fillColor: '#a855f7',
          fillOpacity: 0.22,
        });
        fCircle.bindPopup(
          makeSafePopup(f.name, `${f.city_name}, ${f.state_name}`, [
            ['Industry:', f.industry_type],
            ['Daily Waste:', `${f.daily_waste_tons} tons (${f.data_origin})`],
            ['Risk:', f.environmental_risk],
          ])
        );
        fCircle.addTo(layer);
      }
    }

    // IoT Sensors
    if (showSensors) {
      const scopedSensors = sensors.filter((s) => !hasGeoScope || allowedCityIds.has(s.city_id));
      for (const s of scopedSensors) {
        const sColor =
          s.severity === 'Critical'
            ? '#ef4444'
            : s.severity === 'Moderate'
            ? '#f59e0b'
            : s.severity === 'Industrial'
            ? '#a855f7'
            : '#10b981';
        L.circleMarker([s.latitude, s.longitude], {
          radius: 5.5,
          color: '#0f172a',
          weight: 1.5,
          fillColor: sColor,
          fillOpacity: 0.95,
        })
          .bindPopup(
            makeSafePopup(`Sensor ${s.sensor_code}`, `${s.city_name}, ${s.state_name}`, [
              ['Category:', s.waste_category],
              ['Severity:', s.severity],
              ['Est. Qty:', `${s.estimated_qty_tons} tons`],
              ['Mode:', s.is_demo ? 'Demo Sensor Feed' : 'Live IoT Hardware'],
            ])
          )
          .addTo(layer);
      }
    }

    // Collection Vehicles (BLUE)
    if (showVehicles) {
      const scopedVehicles = vehicles.filter((v) => !hasGeoScope || allowedCityIds.has(v.city_id));
      for (const v of scopedVehicles) {
        const vMarker = L.circleMarker([v.latitude, v.longitude], {
          radius: 7,
          color: '#ffffff',
          weight: 2,
          fillColor: '#3b82f6',
          fillOpacity: 0.95,
        });
        vMarker.bindPopup(
          makeSafePopup(`Vehicle ${v.vehicle_number}`, `${v.city_name}, ${v.state_name}`, [
            ['GPS Status:', v.gps_connected ? 'Live GPS Connected' : 'Static Assignment (GPS Offline)'],
            ['Status:', v.status],
            ['Team:', v.team_name],
            ['Route:', v.route_label],
          ])
        );
        vMarker.on('click', () => {
          setSelectedDetection(null);
          setSelectedWard(null);
          setSelectedVehicle(v);
        });
        vMarker.addTo(layer);
      }
    }
  }, [
    states,
    districts,
    activeCities,
    detections,
    wards,
    factories,
    sensors,
    vehicles,
    stateFilter,
    districtFilter,
    cityFilter,
    searchQuery,
    showHeatmap,
    showBoundaries,
    clusterMarkers,
    mapZoom,
    showFactories,
    showSensors,
    showVehicles,
  ]);

  const handleStateSelect = (val: string) => {
    setStateFilter(val);
    setDistrictFilter('all');
    setCityFilter('all');
    setWardFilter('all');
    setSelectedWard(null);
    setSelectedVehicle(null);
    const map = mapRef.current;
    if (!map) return;
    if (val === 'all') {
      map.flyTo([22.5937, 78.9629], 5, { duration: 0.8 });
      return;
    }
    const st = states.find((s) => String(s.id) === val);
    if (st) {
      map.flyTo([st.latitude, st.longitude], 7, { duration: 0.8 });
    }
  };

  const handleDistrictSelect = (val: string) => {
    setDistrictFilter(val);
    setCityFilter('all');
    setWardFilter('all');
    setSelectedVehicle(null);
    const map = mapRef.current;
    if (!map) return;
    if (val === 'all') {
      const st = states.find((s) => String(s.id) === stateFilter);
      if (st?.code === 'BR') {
        map.flyTo([25.75, 85.75], 7, { duration: 0.7 });
      } else if (st) {
        map.flyTo([st.latitude, st.longitude], 7, { duration: 0.7 });
      }
      return;
    }
    const d = districts.find((x) => String(x.id) === val);
    if (d) map.flyTo([d.latitude, d.longitude], 10, { duration: 0.8 });
  };

  const handleCitySelect = (val: string) => {
    setCityFilter(val);
    setWardFilter('all');
    setSelectedWard(null);
    setSelectedVehicle(null);
    const map = mapRef.current;
    if (val === 'all') {
      if (districtFilter !== 'all') {
        const d = districts.find((x) => String(x.id) === districtFilter);
        if (d && map) map.flyTo([d.latitude, d.longitude], 10, { duration: 0.7 });
      } else if (stateFilter !== 'all') {
        const st = states.find((s) => String(s.id) === stateFilter);
        if (st && map) map.flyTo([st.code === 'BR' ? 25.75 : st.latitude, st.code === 'BR' ? 85.75 : st.longitude], 7, { duration: 0.7 });
      }
      return;
    }
    const c = activeCities.find((x) => String(x.id) === val);
    if (c) {
      if (c.district_id && districtFilter !== String(c.district_id)) {
        setDistrictFilter(String(c.district_id));
      }
      map?.flyTo([c.latitude, c.longitude], 12, { duration: 0.8 });
    }
  };

  const handleWardSelect = (val: string) => {
    setWardFilter(val);
    const map = mapRef.current;
    if (val === 'all') {
      setSelectedWard(null);
      return;
    }
    const w = wards.find((x) => String(x.id) === val);
    if (w) {
      setSelectedWard(w);
      setSelectedDetection(null);
      setSelectedVehicle(null);
      map?.flyTo([w.latitude, w.longitude], 14, { duration: 0.8 });
    }
  };

  const handleSearchCoordinatesOrJump = () => {
    const coordMatch = searchQuery.trim().match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
    if (coordMatch && mapRef.current) {
      mapRef.current.flyTo([Number(coordMatch[1]), Number(coordMatch[2])], 13, { duration: 0.7 });
    }
  };

  const handleTriggerDemoPulse = async () => {
    setTriggeringPulse(true);
    try {
      await apiFetch('/api/live/demo-pulse', { method: 'POST' });
    } finally {
      setTriggeringPulse(false);
    }
  };

  const focusBiharOnly = () => {
    const bihar = states.find((s) => s.code === 'BR' || s.name.toLowerCase() === 'bihar');
    if (!bihar) return;
    setStateFilter(String(bihar.id));
    setDistrictFilter('all');
    setCityFilter('all');
    setWardFilter('all');
    setCategoryFilter('all');
    setRiskFilter('all');
    setCollectionStatusFilter('all');
    setDateFilter('all');
    setSearchQuery('');
    setSelectedDetection(null);
    setSelectedWard(null);
    setSelectedVehicle(null);
    mapRef.current?.flyTo([25.75, 85.75], 7, { duration: 0.8 });
  };

  const resetToIndia = () => {
    setStateFilter('all');
    setDistrictFilter('all');
    setCityFilter('all');
    setWardFilter('all');
    setCategoryFilter('all');
    setRiskFilter('all');
    setCollectionStatusFilter('all');
    setDateFilter('all');
    setSearchQuery('');
    setSelectedDetection(null);
    setSelectedWard(null);
    setSelectedVehicle(null);
    mapRef.current?.flyTo([22.5937, 78.9629], 5, { duration: 0.8 });
  };

  const activeStateObj = states.find((s) => String(s.id) === stateFilter);
  const isBiharMode = activeStateObj?.code === 'BR' || activeStateObj?.name.toLowerCase() === 'bihar';

  const filteredCities = activeCities.filter(
    (c) =>
      (stateFilter === 'all' || String(c.state_id) === stateFilter) &&
      (districtFilter === 'all' || String(c.district_id) === districtFilter)
  );

  const hardwareLive =
    Boolean(liveStatus?.liveHardwareFeedActive) ||
    (liveStatus?.gpsConnectedVehicles ?? 0) > 0 ||
    (liveStatus?.liveSensors ?? 0) > 0;

  return (
    <div ref={mapWrapperRef} className={`space-y-4 ${isFullscreen ? 'fixed inset-0 z-50 bg-slate-50 dark:bg-[#060B16] p-4 overflow-y-auto' : ''}`}>
      {/* Header + Live SSE Telemetry Status */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div>
          <div className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
            {isBiharMode
              ? 'NEURONEX BIHAR · "Track Every Waste Location Across All 38 Districts of Bihar."'
              : 'NEURONEX · "Track Every Waste Location. Build a Cleaner India."'}
          </div>
          <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white mt-0.5">
            {isBiharMode
              ? 'BIHAR LIVE GARBAGE TRACKING MAP (ALL 38 DISTRICTS)'
              : 'INDIA LIVE GARBAGE TRACKING MAP'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            {isBiharMode
              ? 'Monitor all 38 districts, municipal corporations, nagar parishads, wards, garbage markers, and collection fleet across Bihar.'
              : 'Click any State, District, City, Ward, Garbage Marker, or Vehicle across all 28 States & 8 Union Territories.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start">
          <button
            type="button"
            onClick={handleTriggerDemoPulse}
            disabled={triggeringPulse}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 px-3 py-2 text-xs font-medium text-amber-700 dark:text-amber-300 transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{triggeringPulse ? 'Broadcasting...' : 'Demo Live Pulse (Simulated)'}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsFullscreen((f) => !f)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            <span>{isFullscreen ? 'Exit Full Screen' : 'Full Screen Map'}</span>
          </button>

          <button
            type="button"
            onClick={focusBiharOnly}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              isBiharMode
                ? 'border-emerald-500 bg-emerald-500 text-slate-950'
                : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
            }`}
          >
            <Crosshair className="w-3.5 h-3.5" />
            <span>Bihar (All 38 Districts)</span>
          </button>

          {!isBiharMode && (
            <button
              type="button"
              onClick={resetToIndia}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset View</span>
            </button>
          )}
        </div>
      </div>

      {/* Real-Time Data Sync Strip (§6) */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5 font-mono">
            <Radio className={`w-3.5 h-3.5 ${sseConnected ? 'text-emerald-500' : 'text-slate-400'}`} />
            <span className={sseConnected ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-slate-500'}>
              {sseConnected ? 'SSE Stream Connected' : 'SSE Stream Paused'}
            </span>
          </span>

          <span className="text-slate-500 dark:text-slate-400">
            Hardware GPS/IoT:{' '}
            <strong className={hardwareLive ? 'text-emerald-500' : 'text-amber-500'}>
              {hardwareLive
                ? `Connected (${liveStatus?.gpsConnectedVehicles ?? 0} GPS trucks · ${liveStatus?.liveSensors ?? 0} sensors)`
                : 'Live data currently unavailable (awaiting hardware GPS/IoT feed)'}
            </strong>
          </span>

          {lastLiveEventText && (
            <span className="font-mono text-[11px] text-cyan-600 dark:text-cyan-400">
              Last Sync: {lastLiveEventText}
            </span>
          )}
        </div>

        <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            checked={autoRefresh}
            onChange={(e) => setAutoRefresh(e.target.checked)}
            className="accent-emerald-500"
          />
          <span>Auto-Sync Live Map</span>
        </label>
      </div>

      {/* National Live Statistics Bar (§9) when All India selected */}
      {overview && !stateStats && !districtStats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
          {[
            { label: 'States & UTs', value: overview.kpis.totalStates },
            { label: 'Districts', value: overview.kpis.totalDistricts },
            { label: 'Garbage Hotspots', value: overview.kpis.wasteHotspotsDetected },
            { label: 'Critical Zones', value: overview.kpis.criticalWasteZones, cls: 'text-rose-500' },
            { label: 'Clean Areas', value: overview.kpis.totalCleanAreas ?? 0, cls: 'text-emerald-500' },
            { label: 'Collection Vehicles', value: overview.kpis.totalVehicles ?? overview.kpis.activeVehicles, cls: 'text-blue-400' },
            { label: 'Pending Collection', value: overview.kpis.totalPendingCollections ?? 0, cls: 'text-amber-500' },
            { label: 'Completed Collection', value: overview.kpis.totalCompletedCollections ?? 0, cls: 'text-emerald-400' },
          ].map((k) => (
            <div key={k.label} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] px-3 py-2.5">
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{k.label}</div>
              <div className={`text-lg font-mono font-bold tabular-nums mt-0.5 ${k.cls || 'text-slate-900 dark:text-white'}`}>
                {k.value}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* State-Wise Live Monitoring Summary (§3) */}
      {stateStats && !districtStats && (
        <div className="rounded-xl border border-emerald-500/30 bg-white dark:bg-[#0D1526] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
                {isBiharMode ? 'BIHAR STATE LIVE MONITORING · ALL 38 DISTRICTS' : 'STATE-WISE LIVE MONITORING'}
              </div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {stateStats.state_name} — Live Telemetry &amp; District Boundaries
              </h2>
            </div>
            <button
              type="button"
              onClick={() => handleStateSelect('all')}
              className="text-xs text-slate-500 hover:text-emerald-500"
            >
              {isBiharMode ? 'View Pan-India States' : '← Back to All States'}
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-10 gap-2.5 text-xs">
            {[
              { label: 'Districts', value: stateStats.total_districts },
              { label: 'Monitored Cities', value: stateStats.total_cities },
              { label: 'Detected Sites', value: stateStats.total_detections },
              { label: 'Critical', value: stateStats.critical_hotspots, cls: 'text-rose-500' },
              { label: 'Moderate', value: stateStats.moderate_locations, cls: 'text-amber-500' },
              { label: 'Clean Areas', value: stateStats.clean_areas, cls: 'text-emerald-500' },
              { label: 'Est. Quantity', value: `${stateStats.estimated_garbage_tons} t`, cls: 'text-cyan-500' },
              { label: 'Vehicles', value: stateStats.total_vehicles, cls: 'text-blue-400' },
              { label: 'Pending', value: stateStats.pending_collections, cls: 'text-amber-400' },
              { label: 'Completed', value: stateStats.completed_collections, cls: 'text-emerald-400' },
            ].map((m) => (
              <div key={m.label} className="rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 px-2.5 py-2">
                <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{m.label}</div>
                <div className={`text-sm font-mono font-bold tabular-nums mt-0.5 ${m.cls || 'text-slate-900 dark:text-white'}`}>
                  {m.value}
                </div>
              </div>
            ))}
          </div>

          {districts.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                All {districts.length} Districts (Click any district to zoom &amp; view live hotspots):
              </div>
              <div className="flex flex-wrap items-center gap-1.5 max-h-36 overflow-y-auto pr-1">
                {districts.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => handleDistrictSelect(String(d.id))}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] transition-colors ${
                      districtFilter === String(d.id)
                        ? 'border-cyan-500 bg-cyan-500/20 text-cyan-600 dark:text-cyan-300 font-semibold'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-cyan-500'
                    }`}
                  >
                    {d.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* District-Wise Garbage Tracking Summary (§4) */}
      {districtStats && (
        <div className="rounded-xl border border-cyan-500/30 bg-white dark:bg-[#0D1526] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-mono text-cyan-600 dark:text-cyan-400">
                DISTRICT-WISE GARBAGE TRACKING · {districtStats.state_name}
              </div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {districtStats.district_name} District
              </h2>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setDistrictFilter('all');
                  setCityFilter('all');
                  setWardFilter('all');
                  if (stateStats && mapRef.current) {
                    const st = states.find((s) => s.id === stateStats.state_id);
                    if (st) mapRef.current.flyTo([st.latitude, st.longitude], 7, { duration: 0.7 });
                  }
                }}
                className="text-xs text-cyan-600 dark:text-cyan-400 hover:underline"
              >
                ← All {districtStats.state_name} Districts
              </button>
              <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                Last Detection: {districtStats.last_detection_at || 'Baseline Loaded'}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 text-xs">
            {[
              { label: 'Total Hotspots', value: districtStats.total_hotspots },
              { label: 'Critical Sites', value: districtStats.critical_locations, cls: 'text-rose-500' },
              { label: 'Moderate Sites', value: districtStats.moderate_locations, cls: 'text-amber-500' },
              { label: 'Clean Locations', value: districtStats.clean_locations, cls: 'text-emerald-500' },
              { label: 'Est. Waste Qty', value: `${districtStats.estimated_garbage_tons} t`, cls: 'text-cyan-500' },
              { label: 'Pending Pickups', value: districtStats.pending_collections, cls: 'text-amber-400' },
              { label: 'Completed Pickups', value: districtStats.completed_collections, cls: 'text-emerald-400' },
            ].map((m) => (
              <div key={m.label} className="rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 px-2.5 py-2">
                <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{m.label}</div>
                <div className={`text-sm font-mono font-bold tabular-nums mt-0.5 ${m.cls || 'text-slate-900 dark:text-white'}`}>
                  {m.value}
                </div>
              </div>
            ))}
          </div>

          {districtStats.category_breakdown.length > 0 && (
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 dark:text-slate-300">
              <span className="font-semibold">Waste Distribution:</span>
              {districtStats.category_breakdown.map((b) => (
                <span key={b.category} className="font-mono">
                  {b.category}: <strong>{b.count}</strong>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Hierarchical Drill-Down & Combined Filters (§8 & §10) */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div className="relative lg:col-span-2 flex gap-1.5">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSearchCoordinatesOrJump()}
                placeholder="Search state, district, city, ward, location, or lat,lng..."
                className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
            <button
              type="button"
              onClick={handleSearchCoordinatesOrJump}
              title="Jump to GPS coordinates"
              className="px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-emerald-500"
            >
              <Crosshair className="w-3.5 h-3.5" />
            </button>
          </div>

          <select
            value={stateFilter}
            onChange={(e) => handleStateSelect(e.target.value)}
            aria-label="Select State or Union Territory"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
          >
            <option value="all">All 36 States &amp; UTs</option>
            {states.map((s) => (
              <option key={s.id} value={String(s.id)}>
                {s.name} ({s.type === 'Union Territory' ? 'UT' : s.code})
              </option>
            ))}
          </select>

          <select
            value={districtFilter}
            onChange={(e) => handleDistrictSelect(e.target.value)}
            aria-label="Select District"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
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
            onChange={(e) => handleCitySelect(e.target.value)}
            aria-label="Select City or Municipal Body"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
          >
            <option value="all">All Cities / Bodies ({filteredCities.length})</option>
            {filteredCities.map((c) => (
              <option key={c.id} value={String(c.id)}>
                {c.name} ({c.body_type || 'MC'})
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <select
            value={wardFilter}
            onChange={(e) => handleWardSelect(e.target.value)}
            disabled={cityFilter === 'all'}
            aria-label="Select Ward"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-50"
          >
            <option value="all">{cityFilter === 'all' ? 'Select City for Wards' : `All Wards (${wards.length})`}</option>
            {wards.map((w) => (
              <option key={w.id} value={String(w.id)}>
                {w.ward_number} · {w.ward_name}
              </option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by waste category"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
          >
            <option value="all">All Waste Categories</option>
            <option value="Plastic Waste">Plastic Waste</option>
            <option value="Solid Waste">Solid Waste</option>
            <option value="Industrial Waste">Industrial Waste</option>
            <option value="Landfill Areas">Landfill Waste</option>
            <option value="Construction Waste">Construction Waste</option>
            <option value="Open Garbage Dumps">Open Dumping</option>
            <option value="Mixed Waste">Mixed Waste</option>
          </select>

          <select
            value={riskFilter}
            onChange={(e) => setRiskFilter(e.target.value)}
            aria-label="Filter by risk severity"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
          >
            <option value="all">All Risk Levels</option>
            <option value="Critical">Critical (Red)</option>
            <option value="Moderate">Moderate (Yellow)</option>
            <option value="Low">Clean / Low (Green)</option>
            <option value="Landfill">Landfill / Industrial (Purple)</option>
          </select>

          <select
            value={collectionStatusFilter}
            onChange={(e) => setCollectionStatusFilter(e.target.value)}
            aria-label="Filter by collection status"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
          >
            <option value="all">All Collection Statuses</option>
            <option value="Pending">Pending Pickup</option>
            <option value="Collecting">Collecting / In Remediation</option>
            <option value="Completed">Completed / Cleared</option>
          </select>

          <select
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            aria-label="Detection scan date filter"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
          >
            <option value="all">All Scan Dates</option>
            {availableDates.map((d) => (
              <option key={d.date} value={d.date}>
                {d.date} ({d.count} {d.count === 1 ? 'site' : 'sites'})
              </option>
            ))}
          </select>
        </div>

        {/* Map View Mode + Layer Toggles */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            {(['satellite', 'hybrid', 'terrain', 'default'] as MapTileMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setMapMode(mode)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md capitalize transition-colors ${
                  mapMode === mode
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {mode === 'satellite' && <Layers className="w-3 h-3" />}
                <span>{mode}</span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="font-mono text-[11px] px-2.5 py-1 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
              {detections.length} {isBiharMode ? 'Bihar' : ''} Waste {detections.length === 1 ? 'Site' : 'Sites'} Shown
            </span>
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-300">
              <input type="checkbox" checked={showHeatmap} onChange={(e) => setShowHeatmap(e.target.checked)} className="accent-rose-500" />
              <span>Heatmap</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-300">
              <input type="checkbox" checked={showBoundaries} onChange={(e) => setShowBoundaries(e.target.checked)} className="accent-cyan-500" />
              <span>Boundaries</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-300">
              <input type="checkbox" checked={clusterMarkers} onChange={(e) => setClusterMarkers(e.target.checked)} className="accent-amber-500" />
              <span>Cluster Zoom</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-300">
              <input type="checkbox" checked={showSensors} onChange={(e) => setShowSensors(e.target.checked)} className="accent-emerald-500" />
              <span>IoT Sensors</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-300">
              <input type="checkbox" checked={showFactories} onChange={(e) => setShowFactories(e.target.checked)} className="accent-purple-500" />
              <span>Industrial</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-300">
              <input type="checkbox" checked={showVehicles} onChange={(e) => setShowVehicles(e.target.checked)} className="accent-blue-500" />
              <span>Vehicles</span>
            </label>
          </div>
        </div>
      </div>

      {/* Color Indicator Legend (§2 — all 6 marker colors) */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600 dark:text-slate-300 px-1">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-rose-500 inline-block border border-white/60" />
          RED: Critical Garbage
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-amber-400 inline-block border border-white/60" />
          YELLOW: Moderate Waste
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-emerald-500 inline-block border border-white/60" />
          GREEN: Clean Area
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-purple-500 inline-block border border-white/60" />
          PURPLE: Industrial Waste
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-orange-500 inline-block border border-white/60" />
          ORANGE: Illegal Dumping
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-blue-500 inline-block border border-white/60" />
          BLUE: Collection Vehicle
        </span>
      </div>

      {/* Full-Screen Map Viewport + 18-Point Inspection / Ward / Vehicle Drawer */}
      <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950">
        <div ref={mapContainerRef} className={`w-full ${isFullscreen ? 'h-[76vh]' : 'h-[600px] lg:h-[680px]'}`} />

        {detections.length === 0 && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-[400] rounded-xl border border-amber-500/40 bg-[#0B1220]/95 backdrop-blur-md px-4 py-2.5 text-xs text-slate-200 flex items-center gap-3 shadow-xl">
            <span>No waste locations matched the selected filters.</span>
            <button
              type="button"
              onClick={focusBiharOnly}
              className="px-2.5 py-1 rounded-lg bg-emerald-500 text-slate-950 font-semibold hover:bg-emerald-400"
            >
              Reset to Bihar 38 Districts
            </button>
          </div>
        )}

        {/* Vehicle Live GPS Drawer (§7) */}
        {selectedVehicle && (
          <div className="absolute top-4 right-4 z-[400] w-88 max-w-[calc(100%-2rem)] rounded-xl border border-blue-500/40 bg-[#0B1220]/95 backdrop-blur-md text-slate-100 p-4 shadow-2xl space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[11px] font-mono text-blue-400">
                  {selectedVehicle.gps_connected ? 'LIVE GPS CONNECTED' : 'STATIC ASSIGNMENT (GPS NOT CONNECTED)'}
                </div>
                <h3 className="text-sm font-bold text-white mt-0.5 flex items-center gap-1.5">
                  <Truck className="w-4 h-4 text-blue-400" />
                  <span>{selectedVehicle.vehicle_number}</span>
                </h3>
                <p className="text-[11px] text-slate-400">
                  {selectedVehicle.city_name}, {selectedVehicle.state_name}
                </p>
              </div>
              <button onClick={() => setSelectedVehicle(null)} className="p-1 rounded text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="border-y border-slate-800 py-2.5 grid grid-cols-2 gap-2 text-xs">
              <div><span className="text-slate-400 block">Vehicle Type</span>{selectedVehicle.vehicle_type}</div>
              <div><span className="text-slate-400 block">Assigned Ward</span>{selectedVehicle.ward_number || 'Citywide'}</div>
              <div><span className="text-slate-400 block">Driver / Team</span>{selectedVehicle.driver_name || selectedVehicle.team_name}</div>
              <div><span className="text-slate-400 block">Status</span><span className="text-cyan-400 font-semibold">{selectedVehicle.status}</span></div>
              <div className="col-span-2"><span className="text-slate-400 block">GPS Coordinates</span><span className="font-mono">{selectedVehicle.latitude.toFixed(5)}° N, {selectedVehicle.longitude.toFixed(5)}° E</span></div>
              <div className="col-span-2"><span className="text-slate-400 block">Assigned Hotspot</span>{selectedVehicle.assigned_hotspot || selectedVehicle.route_label}</div>
              <div className="col-span-2"><span className="text-slate-400 block">Last GPS Update</span><span className="font-mono text-slate-300">{selectedVehicle.last_gps_at || selectedVehicle.updated_at}</span></div>
            </div>
          </div>
        )}

        {/* Ward Drawer */}
        {selectedWard && !selectedVehicle && (
          <div className="absolute top-4 right-4 z-[400] w-84 max-w-[calc(100%-2rem)] rounded-xl border border-slate-700 bg-[#0B1220]/95 backdrop-blur-md text-slate-100 p-4 shadow-2xl space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-mono text-emerald-400">
                  {selectedWard.ward_number} · {selectedWard.cleanliness_status}
                </div>
                <h3 className="text-sm font-semibold text-white mt-0.5">{selectedWard.ward_name}</h3>
                <p className="text-[11px] text-slate-400">{selectedWard.municipal_body_name}</p>
              </div>
              <button onClick={() => setSelectedWard(null)} className="p-1 rounded text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="border-y border-slate-800 py-2.5 space-y-1.5 text-xs">
              <div><span className="text-slate-400">Sanitation Inspector:</span> {selectedWard.sanitation_inspector_name}</div>
              <div><span className="text-slate-400">Ward Councillor:</span> {selectedWard.councillor_name}</div>
              <div><span className="text-slate-400">Official Helpline:</span> <span className="font-mono text-cyan-400">{selectedWard.helpline_number}</span></div>
              <div><span className="text-slate-400">Office:</span> {selectedWard.office_address}</div>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => onOpenWardDirectory(selectedWard.city_id)}
                className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-2 text-xs font-semibold text-white"
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>Full Ward Directory</span>
              </button>
              <button
                onClick={() => onOpenReportGarbage({ cityId: selectedWard.city_id, wardId: selectedWard.id, mode: 'Report Garbage' })}
                className="inline-flex items-center justify-center gap-1 rounded-lg bg-rose-600 hover:bg-rose-500 px-3 py-2 text-xs font-semibold text-white"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>Report</span>
              </button>
            </div>
          </div>
        )}

        {/* 18-Point Exact Garbage Location Details Drawer (§5 + §11) */}
        {selectedDetection && !selectedWard && !selectedVehicle && (
          <div className="absolute top-3 right-3 bottom-3 z-[400] w-96 max-w-[calc(100%-1.5rem)] rounded-xl border border-slate-700 bg-[#0B1220]/95 backdrop-blur-md text-slate-100 p-4 shadow-2xl overflow-y-auto space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[11px] font-mono text-emerald-400">
                  {selectedDetection.city_state} · {selectedDetection.district_name || 'District Record'} · {selectedDetection.risk_level}
                </div>
                <h3 className="text-sm font-bold text-white mt-0.5 leading-snug">{selectedDetection.title}</h3>
              </div>
              <button onClick={() => setSelectedDetection(null)} className="p-1 rounded text-slate-400 hover:text-white shrink-0">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Satellite + Ground Photo Previews (Items 16 & 17) */}
            {(selectedDetection.satellite_image_url || selectedDetection.photo_url) && (
              <div className="grid grid-cols-2 gap-2">
                {selectedDetection.satellite_image_url && (
                  <div className="rounded-lg overflow-hidden border border-slate-800 bg-slate-900">
                    <img
                      src={selectedDetection.satellite_image_url}
                      alt="Satellite capture"
                      referrerPolicy="no-referrer"
                      className="w-full h-24 object-cover"
                    />
                    <div className="px-2 py-1 text-[10px] font-mono text-slate-400">Satellite Frame</div>
                  </div>
                )}
                {selectedDetection.photo_url && (
                  <div className="rounded-lg overflow-hidden border border-slate-800 bg-slate-900">
                    <img
                      src={selectedDetection.photo_url}
                      alt="Ground-level garbage"
                      referrerPolicy="no-referrer"
                      className="w-full h-24 object-cover"
                    />
                    <div className="px-2 py-1 text-[10px] font-mono text-slate-400">Ground Photograph</div>
                  </div>
                )}
              </div>
            )}

            {/* Complete 18-Field Metadata Grid */}
            <div className="grid grid-cols-2 gap-x-3 gap-y-2 text-[11px] border-y border-slate-800 py-3">
              <div><span className="text-slate-400 block">State</span>{selectedDetection.city_state || 'India'}</div>
              <div><span className="text-slate-400 block">District</span>{selectedDetection.district_name || 'Monitored District'}</div>
              <div><span className="text-slate-400 block">City</span>{selectedDetection.city_name}</div>
              <div><span className="text-slate-400 block">Ward Number</span>{selectedDetection.ward_number || 'General Zone'}</div>
              <div><span className="text-slate-400 block">GPS Latitude</span><span className="font-mono">{selectedDetection.latitude.toFixed(5)}° N</span></div>
              <div><span className="text-slate-400 block">GPS Longitude</span><span className="font-mono">{selectedDetection.longitude.toFixed(5)}° E</span></div>
              <div><span className="text-slate-400 block">Waste Category</span>{selectedDetection.category}</div>
              <div>
                <span className="text-slate-400 block">Est. Waste Qty</span>
                <span className="font-mono">
                  {selectedDetection.estimated_tons ?? Math.max(1.2, Number((selectedDetection.affected_area_sqm / 950).toFixed(1)))} tons ({Number(selectedDetection.affected_area_sqm).toLocaleString()} m²)
                </span>
              </div>
              <div><span className="text-slate-400 block">Severity</span><span className="font-semibold text-rose-400">{selectedDetection.risk_level}</span></div>
              <div><span className="text-slate-400 block">Cleaning Priority</span><span className="text-amber-300 font-semibold">{selectedDetection.cleaning_priority || 'Immediate (24h)'}</span></div>
              <div><span className="text-slate-400 block">First Detection</span><span className="font-mono">{selectedDetection.detected_at}</span></div>
              <div><span className="text-slate-400 block">Last Updated</span><span className="font-mono">{selectedDetection.last_updated_at || selectedDetection.detected_at}</span></div>
              <div><span className="text-slate-400 block">Collection Status</span><span className="text-cyan-400 font-semibold">{selectedDetection.collection_status || selectedDetection.status}</span></div>
              <div><span className="text-slate-400 block">Data Origin</span>{selectedDetection.data_origin || 'Demo Simulation'}</div>
              <div className="col-span-2">
                <span className="text-slate-400 block">Responsible Municipal Dept</span>
                {selectedDetection.municipal_body_name || selectedDetection.assigned_authority || 'Municipal Sanitation Dept'}
              </div>
              <div className="col-span-2">
                <span className="text-slate-400 block">Official Collection Contact / Inspector</span>
                <span className="font-mono text-emerald-400">
                  Helpline: {selectedDetection.official_helpline || '1969'} · Inspector: {selectedDetection.sanitation_inspector_name || 'Not Available'}
                </span>
              </div>
            </div>

            {selectedDetection.notes && (
              <p className="text-[11px] text-slate-300 leading-relaxed">{selectedDetection.notes}</p>
            )}

            {/* 5 Action Buttons (§5) */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => mapRef.current?.flyTo([selectedDetection.latitude, selectedDetection.longitude], 16, { duration: 0.7 })}
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-600 hover:bg-slate-800 px-2.5 py-2 text-[11px] font-medium text-white"
              >
                <Crosshair className="w-3.5 h-3.5 text-cyan-400" />
                <span>View Location</span>
              </button>

              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${selectedDetection.latitude},${selectedDetection.longitude}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-600 hover:bg-slate-800 px-2.5 py-2 text-[11px] font-medium text-white"
              >
                <Navigation className="w-3.5 h-3.5 text-emerald-400" />
                <span>Get Directions</span>
              </a>

              <button
                type="button"
                onClick={() =>
                  onOpenReportGarbage({
                    cityId: selectedDetection.city_id,
                    wardId: selectedDetection.ward_id ?? undefined,
                    mode: 'Report Garbage',
                  })
                }
                className="inline-flex items-center justify-center gap-1 rounded-lg bg-rose-600 hover:bg-rose-500 px-2.5 py-2 text-[11px] font-semibold text-white"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>Report Garbage</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onOpenReportGarbage({
                    cityId: selectedDetection.city_id,
                    wardId: selectedDetection.ward_id ?? undefined,
                    mode: 'Request Collection',
                  })
                }
                className="inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-2.5 py-2 text-[11px] font-semibold text-white"
              >
                <Truck className="w-3.5 h-3.5" />
                <span>Request Cleaning</span>
              </button>

              <a
                href={`tel:${(selectedDetection.official_helpline || '1969').replace(/[^\d+]/g, '') || '1969'}`}
                className="inline-flex items-center justify-center gap-1 rounded-lg bg-cyan-700 hover:bg-cyan-600 px-2.5 py-2 text-[11px] font-semibold text-white"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>Call {selectedDetection.official_helpline || '1969'}</span>
              </a>

              <button
                type="button"
                onClick={() => onOpenWardDirectory(selectedDetection.city_id)}
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-600 hover:bg-slate-800 px-2.5 py-2 text-[11px] font-medium text-white"
              >
                <Building2 className="w-3.5 h-3.5 text-amber-400" />
                <span>Authority Info</span>
              </button>

              <button
                type="button"
                onClick={() => onCreateReportFromDetection(selectedDetection)}
                className="col-span-2 inline-flex items-center justify-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 px-2.5 py-2 text-[11px] font-semibold text-emerald-300"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Open Formal Environmental Report</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
