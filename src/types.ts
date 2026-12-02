export type NavSection =
  | 'home'
  | 'dashboard'
  | 'map'
  | 'advanced-map'
  | 'directory'
  | 'collections'
  | 'analysis'
  | 'hotspots'
  | 'sensors'
  | 'factories'
  | 'categories'
  | 'traffic'
  | 'predictions'
  | 'comparison'
  | 'assistant'
  | 'alerts'
  | 'analytics'
  | 'reports'
  | 'about';

export type UserRole =
  | 'National Administrator'
  | 'State Administrator'
  | 'Municipal Authority'
  | 'Environmental Researcher'
  | 'Administrator';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  city_scope: string;
  state_scope: string;
}

export interface StateInfo {
  id: number;
  code: string;
  name: string;
  type: 'State' | 'Union Territory';
  region: string;
  capital: string;
  latitude: number;
  longitude: number;
  area_sq_km: number;
  population: number;
  district_count?: number;
  city_count?: number;
  ward_count?: number;
  detection_count?: number;
  critical_count?: number;
  affected_hectares?: number;
}

export interface DistrictInfo {
  id: number;
  state_id: number;
  name: string;
  latitude: number;
  longitude: number;
  population: number;
  area_sq_km: number;
}

export interface City {
  id: number;
  state_id?: number;
  district_id?: number;
  name: string;
  state: string;
  country: string;
  body_type?: string;
  municipal_body_name?: string;
  official_portal?: string;
  official_helpline?: string;
  latitude: number;
  longitude: number;
  area_sq_km: number;
  population: number;
  monitoring_status: string;
  locations?: CityLocation[];
  wards?: WardDirectoryItem[];
  detections?: WasteDetection[];
  history?: HistoricalRecord[];
  satelliteImages?: SatelliteImageRecord[];
}

export interface WardDirectoryItem {
  id: number;
  city_id: number;
  city_name?: string;
  state_name?: string;
  state_id?: number;
  district_id?: number;
  district_name?: string;
  body_type?: string;
  municipal_body_name?: string;
  official_portal?: string;
  official_helpline?: string;
  ward_number: string;
  ward_name: string;
  latitude: number;
  longitude: number;
  boundary_radius_m: number;
  population: number;
  area_sq_km: number;
  cleanliness_status: 'Clean' | 'Moderate' | 'Critical';
  councillor_name: string;
  councillor_phone: string;
  sanitation_inspector_name: string;
  sanitation_inspector_phone: string;
  municipal_officer_name: string;
  department_phone: string;
  collection_supervisor: string;
  helpline_number: string;
  office_address: string;
  official_email: string;
  contact_source: string;
  last_verified: string;
}

export interface CityLocation {
  id: number;
  city_id: number;
  name: string;
  zone_type: string;
  latitude: number;
  longitude: number;
  elevation_m: number;
}

export interface SatelliteImageRecord {
  id: number;
  city_id: number;
  location_id: number | null;
  source: string;
  capture_date: string;
  image_url: string;
  resolution_m: number;
  cloud_cover_pct: number;
}

export interface WasteDetection {
  id: number;
  city_id: number;
  ward_id?: number | null;
  city_name?: string;
  city_state?: string;
  state_id?: number;
  district_id?: number;
  district_name?: string;
  ward_number?: string;
  ward_name?: string;
  municipal_body_name?: string;
  official_helpline?: string;
  official_portal?: string;
  sanitation_inspector_name?: string;
  office_address?: string;
  location_id: number | null;
  satellite_image_id: number | null;
  satellite_image_url?: string | null;
  photo_url?: string | null;
  hotspot_id?: number;
  title: string;
  category:
    | 'Plastic Waste'
    | 'Construction Waste'
    | 'Industrial Waste'
    | 'Open Garbage Dumps'
    | 'Landfill Areas'
    | 'Mixed Waste'
    | 'Recyclable Point'
    | 'Solid Waste';
  risk_level: 'Low' | 'Moderate' | 'Critical' | 'Landfill' | 'Recyclable';
  latitude: number;
  longitude: number;
  confidence_score: number;
  affected_area_sqm: number;
  estimated_tons?: number;
  status: 'Active' | 'In Remediation' | 'Cleared';
  collection_status?: string;
  cleaning_priority?: string;
  is_simulated: number;
  data_origin?: string;
  notes: string | null;
  detected_at: string;
  last_updated_at?: string;
  severity_index?: number;
  priority_rank?: number;
  assigned_authority?: string;
  remediation_status?: string;
}

export interface CollectionRecord {
  id: number;
  city_id: number;
  ward_id: number | null;
  city_name: string;
  state_name: string;
  state_id: number;
  ward_number?: string;
  ward_name?: string;
  location_name: string;
  waste_category: string;
  estimated_qty_tons: number;
  collection_date: string;
  scheduled_time: string;
  actual_time: string | null;
  vehicle_number: string;
  assigned_team: string;
  status: 'Collected' | 'Pending' | 'Overdue' | 'Collecting';
  responsible_authority: string;
  data_origin: string;
}

export interface SensorNode {
  id: number;
  sensor_code: string;
  city_id: number;
  ward_id: number | null;
  city_name: string;
  state_name: string;
  ward_number?: string;
  latitude: number;
  longitude: number;
  waste_category: string;
  severity: 'Critical' | 'Moderate' | 'Clean' | 'Industrial' | 'Vehicle';
  estimated_qty_tons: number;
  sensor_health: string;
  is_demo: number;
  detected_at: string;
}

export interface FactoryRecord {
  id: number;
  name: string;
  state_id: number;
  state_name: string;
  district_id: number | null;
  city_id: number;
  city_name: string;
  industry_type: string;
  latitude: number;
  longitude: number;
  boundary_radius_m: number;
  area_sqm: number;
  daily_waste_tons: number;
  monthly_waste_tons: number;
  waste_category: string;
  disposal_info: string;
  environmental_risk: 'Critical' | 'High' | 'Moderate' | 'Low';
  data_origin: string;
}

export interface VehicleRecord {
  id: number;
  vehicle_number: string;
  city_id: number;
  city_name: string;
  state_name: string;
  ward_id: number | null;
  ward_number?: string;
  team_name: string;
  driver_name?: string;
  vehicle_type: string;
  status: 'Collecting' | 'En Route' | 'Idle' | 'Maintenance';
  latitude: number;
  longitude: number;
  route_label: string;
  assigned_hotspot?: string;
  gps_connected?: number;
  last_gps_at?: string;
  load_pct: number;
  updated_at: string;
}

export interface StateLiveStats {
  state_id: number;
  state_name: string;
  total_districts: number;
  total_cities: number;
  total_detections: number;
  critical_hotspots: number;
  moderate_locations: number;
  clean_areas: number;
  estimated_garbage_tons: number;
  total_vehicles: number;
  pending_collections: number;
  completed_collections: number;
}

export interface DistrictLiveStats {
  district_id: number;
  district_name: string;
  state_name: string;
  total_hotspots: number;
  critical_locations: number;
  moderate_locations: number;
  clean_locations: number;
  estimated_garbage_tons: number;
  pending_collections: number;
  completed_collections: number;
  last_detection_at: string | null;
  category_breakdown: Array<{ category: string; count: number }>;
}

export interface CitizenGarbageReport {
  id: number;
  complaint_id: string;
  state_id?: number | null;
  district_id?: number | null;
  city_id: number;
  city_name?: string;
  state_name?: string;
  ward_id?: number | null;
  ward_number?: string;
  ward_name?: string;
  report_type: 'Report Garbage' | 'Request Collection';
  location_desc: string;
  latitude?: number | null;
  longitude?: number | null;
  waste_category: string;
  severity: string;
  photo_url?: string | null;
  description?: string;
  reporter_name: string;
  assigned_authority?: string;
  status: 'Submitted' | 'Under Verification' | 'Assigned' | 'Cleaning in Progress' | 'Resolved' | 'Rejected' | 'Open';
  created_at: string;
}

export interface AirTrafficRecord {
  id: number;
  city_id: number;
  city_name: string;
  state_name: string;
  location_name: string;
  latitude: number;
  longitude: number;
  aqi: number;
  pm25: number;
  pm10: number;
  no2: number;
  congestion_level: 'Severe' | 'High' | 'Moderate' | 'Low';
  congestion_pct: number;
  data_origin: string;
  measured_at: string;
}

export interface RankingState {
  id: number;
  code: string;
  name: string;
  type: string;
  region: string;
  monitored_cities: number;
  total_detections: number;
  critical_hotspots: number;
  landfill_sites: number;
  affected_hectares: number;
  industrial_daily_tons: number;
  collection_efficiency_pct: number;
  risk_index: number;
}

export interface RankingCity {
  id: number;
  name: string;
  state: string;
  state_id: number;
  body_type: string;
  municipal_body_name: string;
  ward_count: number;
  total_detections: number;
  critical_hotspots: number;
  landfill_sites: number;
  affected_hectares: number;
  industrial_daily_tons: number;
  collection_efficiency_pct: number;
  risk_index: number;
}

export interface HistoricalRecord {
  id: number;
  city_id: number;
  city_name?: string;
  month_label: string;
  recorded_date: string;
  total_hotspots: number;
  critical_zones: number;
  affected_area_hectares: number;
  recyclable_points: number;
  landfill_growth_pct: number;
}

export interface AlertItem {
  id: number;
  city_id: number;
  city_name: string;
  state_name?: string;
  hotspot_id: number | null;
  title: string;
  description: string;
  severity: 'Critical' | 'High' | 'Medium' | 'Low';
  location_name: string;
  latitude: number;
  longitude: number;
  acknowledged: number;
  acknowledged_by: string | null;
  created_at: string;
}

export interface ReportItem {
  id: number;
  city_id: number;
  city_name: string;
  city_state: string;
  scope_type?: string;
  detection_id: number | null;
  title: string;
  waste_category: string;
  risk_level: string;
  coordinates: string;
  ai_confidence: number;
  affected_area_sqm: number;
  suggested_action: string;
  evidence_image_url: string | null;
  created_at: string;
}

export interface DetectedWasteRegion {
  label: string;
  yoloClass?: string;
  category: string;
  riskLevel: 'Low' | 'Moderate' | 'Critical' | 'Landfill';
  confidence: number;
  areaSqm: number;
  bbox: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  notes: string;
}

export interface AnalysisResponse {
  analysisId: number;
  satelliteImageId: number;
  imageUrl: string;
  annotatedImageUrl?: string | null;
  cityName: string;
  locationName: string;
  mode: string;
  isSimulated: boolean;
  modelUsed: string;
  detectedRegions: DetectedWasteRegion[];
  landfillExpansionDetected: boolean;
  landfillExpansionSummary: string;
  overallConfidence: number;
  totalEstimatedAreaSqm: number;
  environmentalSummary: string;
  recommendedAction: string;
}

export interface PredictionZone {
  id: string;
  cityId: number;
  cityName: string;
  zoneName: string;
  latitude: number;
  longitude: number;
  riskPct: number;
  category: string;
  priority: 'Immediate' | 'High' | 'Moderate';
  isSimulated: boolean;
  rationale: string;
}

export interface ComparisonPair {
  id: string;
  cityId?: number;
  stateId?: number;
  cityName?: string;
  stateName?: string;
  municipalBody?: string;
  latitude?: number;
  longitude?: number;
  biomeLabel?: string;
  dominantWaste?: string;
  title: string;
  city: string;
  coordinates: string;
  beforeDate: string;
  afterDate: string;
  beforeImage: string;
  afterImage: string;
  beforeAreaSqm: number;
  afterAreaSqm: number;
  percentChange: number;
  newlyDetectedZones: number;
  removedZones: number;
  landfillBoundaryShiftMeters: number;
  summary: string;
}

export interface StateCategoryBreakdown {
  state_id: number;
  state_name: string;
  state_code: string;
  region: string;
  detection_count: number;
  critical_count: number;
  total_sqm: number;
  plastic_sqm: number;
  open_dumps_sqm: number;
  industrial_sqm: number;
  landfill_sqm: number;
  construction_sqm: number;
  solid_sqm: number;
  mixed_sqm: number;
  dominant_category: string;
  dominant_sqm: number;
  dominant_share_pct: number;
}

export interface OverviewData {
  kpis: {
    totalStates: number;
    totalDistricts: number;
    totalCities: number;
    totalWards: number;
    totalAreasMonitored: number;
    wasteHotspotsDetected: number;
    criticalWasteZones: number;
    totalCleanAreas?: number;
    recyclableWasteLocations: number;
    totalAreaCoveredSqKm: number;
    aiDetectionAccuracy: number;
    unacknowledgedAlerts: number;
    activeVehicles: number;
    totalVehicles?: number;
    totalPendingCollections?: number;
    totalCompletedCollections?: number;
    factoryCount: number;
    totalIndustrialDailyTons: number;
  };
  cities: City[];
  recentDetections: WasteDetection[];
  monthlyHistory: Array<{
    month_label: string;
    total_hotspots: number;
    critical_zones: number;
    affected_area_hectares: number;
    recyclable_points: number;
    avg_landfill_growth: number;
  }>;
  cityComparison: Array<{
    id: number;
    name: string;
    state: string;
    area_sq_km: number;
    detection_count: number;
    critical_count: number;
    moderate_count: number;
    low_count: number;
    landfill_count: number;
    recyclable_count: number;
    total_hectares: number;
  }>;
  stateComparison: Array<{
    id: number;
    name: string;
    code: string;
    type: string;
    city_count: number;
    ward_count: number;
    detection_count: number;
    critical_count: number;
    affected_hectares: number;
  }>;
  severityDistribution: Array<{ risk_level: string; count: number }>;
  categoryDistribution: Array<{ category: string; count: number; total_sqm: number }>;
}
