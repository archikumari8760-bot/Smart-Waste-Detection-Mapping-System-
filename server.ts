import express from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import multer from 'multer';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import db, { initDatabase } from './server/db.ts';
import {
  AuthenticatedRequest,
  extractAuthUser,
  getAdminSetupStatus,
  hashPassword,
  isNationalAdminRole,
  requireAuth,
  requireRoles,
  signToken,
  UserRole,
  verifyPassword,
} from './server/auth.ts';
import { analyzeSatelliteImageWithGemini, chatWithNeuronexAssistant } from './server/gemini.ts';
import { analyzeWithYoloServer, getYoloStatus } from './server/yolo.ts';
import { broadcastLiveEvent, getLiveStreamStatus, registerSseClient } from './server/liveStream.ts';

dotenv.config();
initDatabase();

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '15mb' }));

const uploadDir = path.resolve(process.cwd(), 'data', 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}
app.use('/uploads', express.static(uploadDir));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = new Set(['image/jpeg', 'image/png', 'image/webp']);
    if (!allowed.has(file.mimetype)) {
      cb(new Error('Only JPEG, PNG, and WebP satellite imagery files are supported.'));
      return;
    }
    cb(null, true);
  },
});

const assetsImagesDir = path.resolve(process.cwd(), 'src', 'assets', 'images');

function resolveSafeAssetImage(imagePathInput: string): { fullPath: string; mimeType: string } | null {
  const cleaned = imagePathInput.replace(/^\/+/, '');
  const resolved = path.resolve(process.cwd(), cleaned);
  if (!resolved.startsWith(assetsImagesDir + path.sep)) {
    return null;
  }
  if (!fs.existsSync(resolved)) {
    return null;
  }
  const ext = path.extname(resolved).toLowerCase();
  const mimeType = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  return { fullPath: resolved, mimeType };
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'Neuronex Pan-India Geospatial Intelligence API' });
});

// ================= AUTH & ROLE-BASED USER MANAGEMENT =================

app.get('/api/auth/status', (req, res) => {
  const setup = getAdminSetupStatus();
  const currentUser = extractAuthUser(req);
  res.json({ ...setup, user: currentUser });
});

app.post('/api/auth/claim-admin', (req, res) => {
  const { name, email, password } = req.body ?? {};
  const status = getAdminSetupStatus();
  if (!status.requiresClaim) {
    res.status(409).json({ error: 'National Administrator account is already configured.' });
    return;
  }
  if (!name || !email || !password || String(password).length < 6) {
    res.status(400).json({ error: 'Name, valid email, and password (min 6 chars) are required.' });
    return;
  }
  const normalizedEmail = String(email).trim().toLowerCase();
  const existing = db.prepare('SELECT id FROM Users WHERE email = ?').get(normalizedEmail);
  if (existing) {
    res.status(409).json({ error: 'Email is already registered.' });
    return;
  }
  const hash = hashPassword(String(password));
  const result = db
    .prepare(
      `INSERT INTO Users (name, email, password_hash, role, city_scope, state_scope)
       VALUES (?, ?, ?, 'National Administrator', 'All Cities', 'All India')`
    )
    .run(String(name).trim(), normalizedEmail, hash);
  const user = {
    id: Number(result.lastInsertRowid),
    name: String(name).trim(),
    email: normalizedEmail,
    role: 'National Administrator' as UserRole,
    city_scope: 'All Cities',
    state_scope: 'All India',
  };
  res.status(201).json({ token: signToken(user), user });
});

app.post('/api/auth/register', (req, res) => {
  const { name, email, password, role, cityScope, stateScope } = req.body ?? {};
  if (!name || !email || !password || String(password).length < 6) {
    res.status(400).json({ error: 'Name, email, and password (at least 6 characters) are required.' });
    return;
  }
  const allowedPublicRoles: UserRole[] = [
    'State Administrator',
    'Municipal Authority',
    'Environmental Researcher',
  ];
  const assignedRole: UserRole = allowedPublicRoles.includes(role) ? role : 'Environmental Researcher';
  const normalizedEmail = String(email).trim().toLowerCase();
  const existing = db.prepare('SELECT id FROM Users WHERE email = ?').get(normalizedEmail);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }
  const hash = hashPassword(String(password));
  const cScope = cityScope ? String(cityScope).trim() : 'All Cities';
  const sScope = stateScope ? String(stateScope).trim() : 'All India';
  const result = db
    .prepare(`INSERT INTO Users (name, email, password_hash, role, city_scope, state_scope) VALUES (?, ?, ?, ?, ?, ?)`)
    .run(String(name).trim(), normalizedEmail, hash, assignedRole, cScope, sScope);

  const user = {
    id: Number(result.lastInsertRowid),
    name: String(name).trim(),
    email: normalizedEmail,
    role: assignedRole,
    city_scope: cScope,
    state_scope: sScope,
  };
  res.status(201).json({ token: signToken(user), user });
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body ?? {};
  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }
  const normalizedEmail = String(email).trim().toLowerCase();
  const envAdminPasscode = process.env.ADMIN_PASSCODE?.trim();

  const row = db
    .prepare(`SELECT id, name, email, password_hash, role, city_scope, state_scope FROM Users WHERE email = ?`)
    .get(normalizedEmail) as
    | {
        id: number;
        name: string;
        email: string;
        password_hash: string;
        role: UserRole;
        city_scope: string;
        state_scope: string;
      }
    | undefined;

  if (!row) {
    if (envAdminPasscode && String(password) === envAdminPasscode) {
      const hash = hashPassword(envAdminPasscode);
      const inserted = db
        .prepare(
          `INSERT INTO Users (name, email, password_hash, role, city_scope, state_scope)
           VALUES (?, ?, ?, 'National Administrator', 'All Cities', 'All India')`
        )
        .run('National Administrator', normalizedEmail, hash);
      const adminUser = {
        id: Number(inserted.lastInsertRowid),
        name: 'National Administrator',
        email: normalizedEmail,
        role: 'National Administrator' as UserRole,
        city_scope: 'All Cities',
        state_scope: 'All India',
      };
      res.json({ token: signToken(adminUser), user: adminUser });
      return;
    }
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const envOverrideOk =
    isNationalAdminRole(row.role) && envAdminPasscode && String(password) === envAdminPasscode;
  if (!envOverrideOk && !verifyPassword(String(password), row.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const user = {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    city_scope: row.city_scope || 'All Cities',
    state_scope: row.state_scope || 'All India',
  };
  res.json({ token: signToken(user), user });
});

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({ user: req.user });
});

app.get('/api/users', requireRoles('National Administrator'), (_req, res) => {
  const users = db
    .prepare(`SELECT id, name, email, role, city_scope, state_scope, created_at FROM Users ORDER BY created_at DESC`)
    .all();
  res.json({ users });
});

app.post('/api/users', requireRoles('National Administrator'), (req, res) => {
  const { name, email, password, role, cityScope, stateScope } = req.body ?? {};
  const validRoles: UserRole[] = [
    'National Administrator',
    'State Administrator',
    'Municipal Authority',
    'Environmental Researcher',
  ];
  if (!name || !email || !password || !validRoles.includes(role)) {
    res.status(400).json({ error: 'Valid name, email, password, and role are required.' });
    return;
  }
  const normalizedEmail = String(email).trim().toLowerCase();
  const existing = db.prepare('SELECT id FROM Users WHERE email = ?').get(normalizedEmail);
  if (existing) {
    res.status(409).json({ error: 'User with this email already exists.' });
    return;
  }
  const hash = hashPassword(String(password));
  const result = db
    .prepare(`INSERT INTO Users (name, email, password_hash, role, city_scope, state_scope) VALUES (?, ?, ?, ?, ?, ?)`)
    .run(
      String(name).trim(),
      normalizedEmail,
      hash,
      role,
      cityScope ? String(cityScope) : 'All Cities',
      stateScope ? String(stateScope) : 'All India'
    );
  res.status(201).json({
    user: {
      id: Number(result.lastInsertRowid),
      name: String(name).trim(),
      email: normalizedEmail,
      role,
      city_scope: cityScope ? String(cityScope) : 'All Cities',
      state_scope: stateScope ? String(stateScope) : 'All India',
    },
  });
});

app.delete('/api/users/:id', requireRoles('National Administrator'), (req: AuthenticatedRequest, res) => {
  const targetId = Number(req.params.id);
  if (req.user?.id === targetId) {
    res.status(400).json({ error: 'Cannot delete the currently signed-in administrator.' });
    return;
  }
  db.prepare('DELETE FROM Users WHERE id = ?').run(targetId);
  res.json({ deleted: true });
});

// ================= PAN-INDIA HIERARCHY & STATES =================

app.get('/api/india/states', (_req, res) => {
  const states = db
    .prepare(
      `SELECT s.*,
              COUNT(DISTINCT d.id) as district_count,
              COUNT(DISTINCT c.id) as city_count,
              COUNT(DISTINCT w.id) as ward_count,
              COUNT(DISTINCT wd.id) as detection_count,
              SUM(CASE WHEN wd.risk_level = 'Critical' THEN 1 ELSE 0 END) as critical_count,
              ROUND(COALESCE(SUM(wd.affected_area_sqm), 0) / 10000.0, 2) as affected_hectares
       FROM States s
       LEFT JOIN Districts d ON d.state_id = s.id
       LEFT JOIN Cities c ON c.state_id = s.id
       LEFT JOIN Wards w ON w.city_id = c.id
       LEFT JOIN Waste_Detections wd ON wd.city_id = c.id
       GROUP BY s.id
       ORDER BY s.type ASC, s.name ASC`
    )
    .all();
  res.json({ states });
});

app.get('/api/india/hierarchy', (req, res) => {
  const { stateId, districtId, cityId } = req.query;
  const states = db.prepare(`SELECT * FROM States ORDER BY name ASC`).all();

  const districts = stateId
    ? db.prepare(`SELECT * FROM Districts WHERE state_id = ? ORDER BY name ASC`).all(Number(stateId))
    : db.prepare(`SELECT * FROM Districts ORDER BY name ASC`).all();

  let cities: any[] = [];
  if (districtId) {
    cities = db.prepare(`SELECT * FROM Cities WHERE district_id = ? ORDER BY name ASC`).all(Number(districtId));
  } else if (stateId) {
    cities = db.prepare(`SELECT * FROM Cities WHERE state_id = ? ORDER BY name ASC`).all(Number(stateId));
  } else {
    cities = db.prepare(`SELECT * FROM Cities ORDER BY name ASC`).all();
  }

  const wards = cityId
    ? db.prepare(`SELECT * FROM Wards WHERE city_id = ? ORDER BY ward_number ASC`).all(Number(cityId))
    : [];

  res.json({ states, districts, cities, wards });
});

// ================= MUNICIPAL & SANITATION DIRECTORY (WARDS) =================

app.get('/api/wards', (req, res) => {
  const { stateId, districtId, cityId, search } = req.query;
  const conditions: string[] = [];
  const params: any[] = [];

  if (stateId && stateId !== 'all') {
    conditions.push('c.state_id = ?');
    params.push(Number(stateId));
  }
  if (districtId && districtId !== 'all') {
    conditions.push('c.district_id = ?');
    params.push(Number(districtId));
  }
  if (cityId && cityId !== 'all') {
    conditions.push('w.city_id = ?');
    params.push(Number(cityId));
  }
  if (search && String(search).trim()) {
    const q = `%${String(search).trim().toLowerCase()}%`;
    conditions.push(
      '(LOWER(w.ward_name) LIKE ? OR LOWER(w.ward_number) LIKE ? OR LOWER(c.name) LIKE ? OR LOWER(c.state) LIKE ? OR LOWER(c.municipal_body_name) LIKE ? OR LOWER(COALESCE(d.name, \'\')) LIKE ? OR LOWER(w.helpline_number) LIKE ? OR LOWER(w.office_address) LIKE ?)'
    );
    params.push(q, q, q, q, q, q, q, q);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const wards = db
    .prepare(
      `SELECT w.*, c.name as city_name, c.state as state_name, c.state_id, c.district_id,
              c.body_type, c.municipal_body_name, c.official_portal, c.official_helpline,
              d.name as district_name
       FROM Wards w
       JOIN Cities c ON c.id = w.city_id
       LEFT JOIN Districts d ON d.id = c.district_id
       ${where}
       ORDER BY c.state ASC, c.name ASC, w.ward_number ASC
       LIMIT 500`
    )
    .all(...params);

  res.json({ wards, totalCount: wards.length });
});

app.post('/api/wards', requireRoles('National Administrator', 'State Administrator', 'Municipal Authority'), (req, res) => {
  const {
    cityId,
    wardNumber,
    wardName,
    latitude,
    longitude,
    cleanlinessStatus,
    councillorName,
    councillorPhone,
    sanitationInspectorName,
    sanitationInspectorPhone,
    municipalOfficerName,
    departmentPhone,
    collectionSupervisor,
    helplineNumber,
    officeAddress,
    officialEmail,
    contactSource,
  } = req.body ?? {};

  if (!cityId || !wardNumber || !wardName) {
    res.status(400).json({ error: 'City, ward number, and ward name are required.' });
    return;
  }

  const city = db.prepare(`SELECT * FROM Cities WHERE id = ?`).get(Number(cityId)) as any;
  if (!city) {
    res.status(404).json({ error: 'City not found.' });
    return;
  }

  const info = db
    .prepare(
      `INSERT INTO Wards (
        city_id, ward_number, ward_name, latitude, longitude, cleanliness_status,
        councillor_name, councillor_phone, sanitation_inspector_name, sanitation_inspector_phone,
        municipal_officer_name, department_phone, collection_supervisor, helpline_number,
        office_address, official_email, contact_source, last_verified
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, date('now'))`
    )
    .run(
      Number(cityId),
      String(wardNumber).trim(),
      String(wardName).trim(),
      Number(latitude ?? city.latitude),
      Number(longitude ?? city.longitude),
      ['Clean', 'Moderate', 'Critical'].includes(cleanlinessStatus) ? cleanlinessStatus : 'Moderate',
      councillorName?.trim() || 'Not Available',
      councillorPhone?.trim() || 'Not Available',
      sanitationInspectorName?.trim() || 'Not Available',
      sanitationInspectorPhone?.trim() || 'Not Available',
      municipalOfficerName?.trim() || 'Not Available',
      departmentPhone?.trim() || 'Not Available',
      collectionSupervisor?.trim() || 'Not Available',
      helplineNumber?.trim() || city.official_helpline || '1969',
      officeAddress?.trim() || `${city.municipal_body_name}, ${city.name}`,
      officialEmail?.trim() || 'Not Available',
      contactSource?.trim() || 'Verified Municipal Submission'
    );

  const ward = db.prepare(`SELECT * FROM Wards WHERE id = ?`).get(Number(info.lastInsertRowid));
  res.status(201).json({ ward });
});

app.patch('/api/wards/:id', requireRoles('National Administrator', 'State Administrator', 'Municipal Authority'), (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare(`SELECT * FROM Wards WHERE id = ?`).get(id) as any;
  if (!existing) {
    res.status(404).json({ error: 'Ward not found.' });
    return;
  }
  const b = req.body ?? {};
  db.prepare(
    `UPDATE Wards SET
      cleanliness_status = ?,
      councillor_name = ?,
      councillor_phone = ?,
      sanitation_inspector_name = ?,
      sanitation_inspector_phone = ?,
      municipal_officer_name = ?,
      department_phone = ?,
      collection_supervisor = ?,
      helpline_number = ?,
      office_address = ?,
      official_email = ?,
      contact_source = ?,
      last_verified = date('now')
     WHERE id = ?`
  ).run(
    b.cleanliness_status ?? existing.cleanliness_status,
    b.councillor_name ?? existing.councillor_name,
    b.councillor_phone ?? existing.councillor_phone,
    b.sanitation_inspector_name ?? existing.sanitation_inspector_name,
    b.sanitation_inspector_phone ?? existing.sanitation_inspector_phone,
    b.municipal_officer_name ?? existing.municipal_officer_name,
    b.department_phone ?? existing.department_phone,
    b.collection_supervisor ?? existing.collection_supervisor,
    b.helpline_number ?? existing.helpline_number,
    b.office_address ?? existing.office_address,
    b.official_email ?? existing.official_email,
    b.contact_source ?? existing.contact_source,
    id
  );
  const updated = db.prepare(`SELECT * FROM Wards WHERE id = ?`).get(id);
  res.json({ ward: updated });
});

// ================= DASHBOARD & GEOSPATIAL OVERVIEW =================

app.get('/api/overview', (req, res) => {
  const { stateName, cityName } = req.query;
  const cities = db.prepare(`SELECT * FROM Cities ORDER BY name ASC`).all() as any[];

  const detConditions: string[] = [];
  const detParams: any[] = [];
  if (stateName && stateName !== 'All India') {
    detConditions.push('LOWER(c.state) = LOWER(?)');
    detParams.push(String(stateName));
  }
  if (cityName && cityName !== 'All Cities') {
    detConditions.push('LOWER(c.name) = LOWER(?)');
    detParams.push(String(cityName));
  }
  const detWhere = detConditions.length ? `WHERE ${detConditions.join(' AND ')}` : '';

  const detections = db
    .prepare(
      `SELECT d.*, c.name as city_name, c.state as city_state, c.state_id,
              h.id as hotspot_id, h.severity_index, h.priority_rank, h.assigned_authority, h.remediation_status
       FROM Waste_Detections d
       JOIN Cities c ON c.id = d.city_id
       LEFT JOIN Hotspots h ON h.detection_id = d.id
       ${detWhere}
       ORDER BY COALESCE(h.severity_index, 0) DESC, d.id DESC`
    )
    .all(...detParams) as any[];

  const totalStates = (db.prepare(`SELECT COUNT(*) as cnt FROM States`).get() as { cnt: number }).cnt;
  const totalDistricts = (db.prepare(`SELECT COUNT(*) as cnt FROM Districts`).get() as { cnt: number }).cnt;
  const totalCities = cities.length;
  const totalWards = (db.prepare(`SELECT COUNT(*) as cnt FROM Wards`).get() as { cnt: number }).cnt;
  const totalAreasMonitored = totalWards;
  const totalHotspots = detections.filter((d) => d.risk_level !== 'Recyclable').length;
  const criticalZones = detections.filter((d) => d.risk_level === 'Critical').length;
  const recyclableLocations = detections.filter((d) => d.risk_level === 'Recyclable').length;
  const totalAreaCoveredSqKm = cities.reduce((sum, c) => sum + Number(c.area_sq_km || 0), 0);
  const avgConfidence = detections.length
    ? Number((detections.reduce((s, d) => s + Number(d.confidence_score || 0), 0) / detections.length).toFixed(1))
    : 0;

  const monthlyHistory = db
    .prepare(
      `SELECT month_label,
              SUM(total_hotspots) as total_hotspots,
              SUM(critical_zones) as critical_zones,
              ROUND(SUM(affected_area_hectares), 2) as affected_area_hectares,
              SUM(recyclable_points) as recyclable_points,
              ROUND(AVG(landfill_growth_pct), 2) as avg_landfill_growth
       FROM Historical_Records
       GROUP BY month_label, recorded_date
       ORDER BY recorded_date ASC`
    )
    .all();

  const cityComparison = db
    .prepare(
      `SELECT c.id, c.name, c.state, c.area_sq_km,
              COUNT(d.id) as detection_count,
              SUM(CASE WHEN d.risk_level = 'Critical' THEN 1 ELSE 0 END) as critical_count,
              SUM(CASE WHEN d.risk_level = 'Moderate' THEN 1 ELSE 0 END) as moderate_count,
              SUM(CASE WHEN d.risk_level = 'Low' THEN 1 ELSE 0 END) as low_count,
              SUM(CASE WHEN d.risk_level = 'Landfill' THEN 1 ELSE 0 END) as landfill_count,
              SUM(CASE WHEN d.risk_level = 'Recyclable' THEN 1 ELSE 0 END) as recyclable_count,
              ROUND(COALESCE(SUM(d.affected_area_sqm), 0) / 10000.0, 2) as total_hectares
       FROM Cities c
       LEFT JOIN Waste_Detections d ON d.city_id = c.id
       GROUP BY c.id
       ORDER BY critical_count DESC, total_hectares DESC
       LIMIT 12`
    )
    .all();

  const stateComparison = db
    .prepare(
      `SELECT s.id, s.name, s.code, s.type,
              COUNT(DISTINCT c.id) as city_count,
              COUNT(DISTINCT w.id) as ward_count,
              COUNT(DISTINCT d.id) as detection_count,
              SUM(CASE WHEN d.risk_level = 'Critical' THEN 1 ELSE 0 END) as critical_count,
              ROUND(COALESCE(SUM(d.affected_area_sqm), 0) / 10000.0, 2) as affected_hectares
       FROM States s
       LEFT JOIN Cities c ON c.state_id = s.id
       LEFT JOIN Wards w ON w.city_id = c.id
       LEFT JOIN Waste_Detections d ON d.city_id = c.id
       GROUP BY s.id
       ORDER BY critical_count DESC, affected_hectares DESC
       LIMIT 12`
    )
    .all();

  const severityDistribution = db
    .prepare(`SELECT risk_level, COUNT(*) as count FROM Waste_Detections GROUP BY risk_level`)
    .all();

  const categoryDistribution = db
    .prepare(
      `SELECT category, COUNT(*) as count, ROUND(SUM(affected_area_sqm), 0) as total_sqm
       FROM Waste_Detections
       GROUP BY category
       ORDER BY count DESC`
    )
    .all();

  const unackAlertsCount = (
    db.prepare(`SELECT COUNT(*) as cnt FROM Alerts WHERE acknowledged = 0`).get() as { cnt: number }
  ).cnt;

  const activeVehicles = (
    db.prepare(`SELECT COUNT(*) as cnt FROM Vehicles WHERE status IN ('Collecting', 'En Route')`).get() as { cnt: number }
  ).cnt;
  const totalVehicles = (db.prepare(`SELECT COUNT(*) as cnt FROM Vehicles`).get() as { cnt: number }).cnt;
  const totalCleanAreas = detections.filter((d) => d.risk_level === 'Low' || d.status === 'Cleared').length;
  const totalPendingCollections = (
    db.prepare(`SELECT COUNT(*) as cnt FROM Garbage_Collections WHERE status IN ('Pending', 'Overdue')`).get() as { cnt: number }
  ).cnt;
  const totalCompletedCollections = (
    db.prepare(`SELECT COUNT(*) as cnt FROM Garbage_Collections WHERE status = 'Collected'`).get() as { cnt: number }
  ).cnt;

  const factoryCount = (db.prepare(`SELECT COUNT(*) as cnt FROM Factories`).get() as { cnt: number }).cnt;
  const totalIndustrialDailyTons = Number(
    (
      (db.prepare(`SELECT COALESCE(SUM(daily_waste_tons), 0) as total FROM Factories`).get() as { total: number })
        .total || 0
    ).toFixed(1)
  );

  res.json({
    kpis: {
      totalStates,
      totalDistricts,
      totalCities,
      totalWards,
      totalAreasMonitored,
      wasteHotspotsDetected: totalHotspots,
      criticalWasteZones: criticalZones,
      totalCleanAreas,
      recyclableWasteLocations: recyclableLocations,
      totalAreaCoveredSqKm: Number(totalAreaCoveredSqKm.toFixed(1)),
      aiDetectionAccuracy: avgConfidence,
      unacknowledgedAlerts: unackAlertsCount,
      activeVehicles,
      totalVehicles,
      totalPendingCollections,
      totalCompletedCollections,
      factoryCount,
      totalIndustrialDailyTons,
    },
    cities,
    recentDetections: detections.slice(0, 12),
    monthlyHistory,
    cityComparison,
    stateComparison,
    severityDistribution,
    categoryDistribution,
  });
});

// ================= REAL-TIME SSE STREAM & LIVE TELEMETRY =================

app.get('/api/live/stream', (_req, res) => {
  registerSseClient(res);
});

app.get('/api/live/status', (_req, res) => {
  const stream = getLiveStreamStatus();
  const dataSources = db.prepare(`SELECT * FROM Data_Sources ORDER BY id ASC`).all();
  const totalVehicles = (db.prepare(`SELECT COUNT(*) as cnt FROM Vehicles`).get() as { cnt: number }).cnt;
  const gpsConnectedVehicles = (
    db.prepare(`SELECT COUNT(*) as cnt FROM Vehicles WHERE gps_connected = 1`).get() as { cnt: number }
  ).cnt;
  const liveSensors = (db.prepare(`SELECT COUNT(*) as cnt FROM IoT_Sensors WHERE is_demo = 0`).get() as { cnt: number }).cnt;
  const lastReport = db.prepare(`SELECT created_at FROM Garbage_Reports ORDER BY id DESC LIMIT 1`).get() as
    | { created_at: string }
    | undefined;

  res.json({
    ...stream,
    totalVehicles,
    gpsConnectedVehicles,
    liveSensors,
    lastReportAt: lastReport?.created_at ?? null,
    dataSources,
    message:
      stream.liveHardwareFeedActive || gpsConnectedVehicles > 0 || liveSensors > 0
        ? 'Live telemetry active'
        : 'Live data currently unavailable (awaiting hardware GPS/IoT feed; verified database & demo simulation active).',
  });
});

app.get('/api/live/state-stats/:stateId', (req, res) => {
  const stateId = Number(req.params.stateId);
  const state = db.prepare(`SELECT * FROM States WHERE id = ?`).get(stateId) as any;
  if (!state) {
    res.status(404).json({ error: 'State not found.' });
    return;
  }

  const totalDistricts = (db.prepare(`SELECT COUNT(*) as cnt FROM Districts WHERE state_id = ?`).get(stateId) as { cnt: number }).cnt;
  const totalCities = (db.prepare(`SELECT COUNT(*) as cnt FROM Cities WHERE state_id = ?`).get(stateId) as { cnt: number }).cnt;
  const detAgg = db
    .prepare(
      `SELECT COUNT(*) as total_detections,
              SUM(CASE WHEN d.risk_level = 'Critical' THEN 1 ELSE 0 END) as critical_hotspots,
              SUM(CASE WHEN d.risk_level = 'Moderate' THEN 1 ELSE 0 END) as moderate_locations,
              SUM(CASE WHEN d.risk_level = 'Low' OR d.status = 'Cleared' THEN 1 ELSE 0 END) as clean_areas,
              ROUND(COALESCE(SUM(COALESCE(d.estimated_tons, d.affected_area_sqm / 950.0)), 0), 1) as estimated_garbage_tons
       FROM Waste_Detections d
       JOIN Cities c ON c.id = d.city_id
       WHERE c.state_id = ?`
    )
    .get(stateId) as any;

  const totalVehicles = (
    db
      .prepare(`SELECT COUNT(*) as cnt FROM Vehicles v JOIN Cities c ON c.id = v.city_id WHERE c.state_id = ?`)
      .get(stateId) as { cnt: number }
  ).cnt;

  const colAgg = db
    .prepare(
      `SELECT SUM(CASE WHEN gc.status IN ('Pending', 'Overdue') THEN 1 ELSE 0 END) as pending_collections,
              SUM(CASE WHEN gc.status = 'Collected' THEN 1 ELSE 0 END) as completed_collections
       FROM Garbage_Collections gc
       JOIN Cities c ON c.id = gc.city_id
       WHERE c.state_id = ?`
    )
    .get(stateId) as any;

  res.json({
    stats: {
      state_id: state.id,
      state_name: state.name,
      total_districts: totalDistricts,
      total_cities: totalCities,
      total_detections: detAgg?.total_detections ?? 0,
      critical_hotspots: detAgg?.critical_hotspots ?? 0,
      moderate_locations: detAgg?.moderate_locations ?? 0,
      clean_areas: detAgg?.clean_areas ?? 0,
      estimated_garbage_tons: detAgg?.estimated_garbage_tons ?? 0,
      total_vehicles: totalVehicles,
      pending_collections: colAgg?.pending_collections ?? 0,
      completed_collections: colAgg?.completed_collections ?? 0,
    },
  });
});

app.get('/api/live/district-stats/:districtId', (req, res) => {
  const districtId = Number(req.params.districtId);
  const district = db
    .prepare(
      `SELECT d.*, s.name as state_name
       FROM Districts d
       JOIN States s ON s.id = d.state_id
       WHERE d.id = ?`
    )
    .get(districtId) as any;
  if (!district) {
    res.status(404).json({ error: 'District not found.' });
    return;
  }

  const detAgg = db
    .prepare(
      `SELECT COUNT(*) as total_hotspots,
              SUM(CASE WHEN wd.risk_level = 'Critical' THEN 1 ELSE 0 END) as critical_locations,
              SUM(CASE WHEN wd.risk_level = 'Moderate' THEN 1 ELSE 0 END) as moderate_locations,
              SUM(CASE WHEN wd.risk_level = 'Low' OR wd.status = 'Cleared' THEN 1 ELSE 0 END) as clean_locations,
              ROUND(COALESCE(SUM(COALESCE(wd.estimated_tons, wd.affected_area_sqm / 950.0)), 0), 1) as estimated_garbage_tons,
              MAX(COALESCE(NULLIF(wd.last_updated_at, ''), wd.detected_at)) as last_detection_at
       FROM Waste_Detections wd
       JOIN Cities c ON c.id = wd.city_id
       WHERE c.district_id = ?`
    )
    .get(districtId) as any;

  const colAgg = db
    .prepare(
      `SELECT SUM(CASE WHEN gc.status IN ('Pending', 'Overdue') THEN 1 ELSE 0 END) as pending_collections,
              SUM(CASE WHEN gc.status = 'Collected' THEN 1 ELSE 0 END) as completed_collections
       FROM Garbage_Collections gc
       JOIN Cities c ON c.id = gc.city_id
       WHERE c.district_id = ?`
    )
    .get(districtId) as any;

  const categoryBreakdown = db
    .prepare(
      `SELECT wd.category, COUNT(*) as count
       FROM Waste_Detections wd
       JOIN Cities c ON c.id = wd.city_id
       WHERE c.district_id = ?
       GROUP BY wd.category
       ORDER BY count DESC`
    )
    .all(districtId);

  res.json({
    stats: {
      district_id: district.id,
      district_name: district.name,
      state_name: district.state_name,
      total_hotspots: detAgg?.total_hotspots ?? 0,
      critical_locations: detAgg?.critical_locations ?? 0,
      moderate_locations: detAgg?.moderate_locations ?? 0,
      clean_locations: detAgg?.clean_locations ?? 0,
      estimated_garbage_tons: detAgg?.estimated_garbage_tons ?? 0,
      pending_collections: colAgg?.pending_collections ?? 0,
      completed_collections: colAgg?.completed_collections ?? 0,
      last_detection_at: detAgg?.last_detection_at ?? null,
      category_breakdown: categoryBreakdown,
    },
  });
});

app.post(
  '/api/live/ingest/vehicle-gps',
  requireRoles('National Administrator', 'State Administrator', 'Municipal Authority'),
  (req, res) => {
    const { vehicleNumber, latitude, longitude, speedKmh, status, assignedHotspot } = req.body ?? {};
    if (!vehicleNumber || latitude == null || longitude == null) {
      res.status(400).json({ error: 'vehicleNumber, latitude, and longitude are required.' });
      return;
    }
    const vehicle = db
      .prepare(`SELECT * FROM Vehicles WHERE LOWER(vehicle_number) = LOWER(?)`)
      .get(String(vehicleNumber).trim()) as any;
    if (!vehicle) {
      res.status(404).json({ error: 'Vehicle registration number not found.' });
      return;
    }

    const nextStatus = ['Collecting', 'En Route', 'Idle', 'Maintenance'].includes(status) ? status : vehicle.status;
    db.prepare(
      `UPDATE Vehicles
       SET latitude = ?, longitude = ?, status = ?,
           assigned_hotspot = COALESCE(?, assigned_hotspot),
           gps_connected = 1,
           last_gps_at = datetime('now'),
           updated_at = datetime('now')
       WHERE id = ?`
    ).run(Number(latitude), Number(longitude), nextStatus, assignedHotspot || null, vehicle.id);

    db.prepare(
      `INSERT INTO Vehicle_GPS_Records (vehicle_id, latitude, longitude, speed_kmh, gps_source, is_live)
       VALUES (?, ?, ?, ?, 'Hardware GPS Gateway', 1)`
    ).run(vehicle.id, Number(latitude), Number(longitude), Number(speedKmh || 0));

    db.prepare(
      `UPDATE Data_Sources SET status = 'Live Connected', last_sync_at = datetime('now') WHERE source_type = 'Fleet GPS'`
    ).run();

    broadcastLiveEvent(
      {
        type: 'vehicle:gps',
        source: 'Hardware GPS Gateway',
        isSimulated: false,
        payload: {
          vehicleId: vehicle.id,
          vehicleNumber: vehicle.vehicle_number,
          latitude: Number(latitude),
          longitude: Number(longitude),
          status: nextStatus,
        },
      },
      true
    );

    res.json({ updated: true, vehicleNumber: vehicle.vehicle_number });
  }
);

app.post('/api/live/demo-pulse', (_req, res) => {
  const randomCity = db
    .prepare(`SELECT id, name, state, latitude, longitude FROM Cities ORDER BY RANDOM() LIMIT 1`)
    .get() as any;

  broadcastLiveEvent(
    {
      type: 'demo:pulse',
      source: 'Hackathon Demonstration Stream (Simulated)',
      isSimulated: true,
      payload: {
        cityId: randomCity?.id ?? 1,
        cityName: randomCity?.name ?? 'Patna',
        stateName: randomCity?.state ?? 'Bihar',
        latitude: Number(((randomCity?.latitude ?? 25.5941) + (Math.random() - 0.5) * 0.02).toFixed(5)),
        longitude: Number(((randomCity?.longitude ?? 85.1376) + (Math.random() - 0.5) * 0.02).toFixed(5)),
        note: 'Simulated demonstration telemetry pulse for hackathon presentation.',
      },
    },
    false
  );

  res.json({
    ok: true,
    isSimulated: true,
    message: 'Simulated demonstration pulse broadcasted over SSE.',
  });
});

// ================= TOP 10 CRITICAL STATES & CITIES (DYNAMICALLY CALCULATED) =================

app.get('/api/rankings', (_req, res) => {
  const topStates = db
    .prepare(
      `SELECT s.id, s.code, s.name, s.type, s.region,
              COUNT(DISTINCT c.id) as monitored_cities,
              COUNT(DISTINCT d.id) as total_detections,
              SUM(CASE WHEN d.risk_level = 'Critical' THEN 1 ELSE 0 END) as critical_hotspots,
              SUM(CASE WHEN d.risk_level = 'Landfill' THEN 1 ELSE 0 END) as landfill_sites,
              ROUND(COALESCE(SUM(d.affected_area_sqm), 0) / 10000.0, 2) as affected_hectares,
              ROUND(COALESCE((SELECT SUM(f.daily_waste_tons) FROM Factories f WHERE f.state_id = s.id), 0), 1) as industrial_daily_tons,
              ROUND(COALESCE((SELECT AVG(CASE WHEN gc.status = 'Collected' THEN 100.0 ELSE 0.0 END) FROM Garbage_Collections gc JOIN Cities c2 ON c2.id = gc.city_id WHERE c2.state_id = s.id), 50.0), 1) as collection_efficiency_pct,
              ROUND(
                (SUM(CASE WHEN d.risk_level = 'Critical' THEN 25 ELSE 6 END)) +
                (COALESCE(SUM(d.affected_area_sqm), 0) / 10000.0) * 1.8 +
                COALESCE((SELECT SUM(f.daily_waste_tons) FROM Factories f WHERE f.state_id = s.id), 0) * 0.9
              , 1) as risk_index
       FROM States s
       LEFT JOIN Cities c ON c.state_id = s.id
       LEFT JOIN Waste_Detections d ON d.city_id = c.id
       GROUP BY s.id
       ORDER BY risk_index DESC, critical_hotspots DESC
       LIMIT 10`
    )
    .all();

  const topCities = db
    .prepare(
      `SELECT c.id, c.name, c.state, c.state_id, c.body_type, c.municipal_body_name,
              COUNT(DISTINCT w.id) as ward_count,
              COUNT(DISTINCT d.id) as total_detections,
              SUM(CASE WHEN d.risk_level = 'Critical' THEN 1 ELSE 0 END) as critical_hotspots,
              SUM(CASE WHEN d.risk_level = 'Landfill' THEN 1 ELSE 0 END) as landfill_sites,
              ROUND(COALESCE(SUM(d.affected_area_sqm), 0) / 10000.0, 2) as affected_hectares,
              ROUND(COALESCE((SELECT SUM(f.daily_waste_tons) FROM Factories f WHERE f.city_id = c.id), 0), 1) as industrial_daily_tons,
              ROUND(COALESCE((SELECT AVG(CASE WHEN gc.status = 'Collected' THEN 100.0 ELSE 0.0 END) FROM Garbage_Collections gc WHERE gc.city_id = c.id), 50.0), 1) as collection_efficiency_pct,
              ROUND(
                (SUM(CASE WHEN d.risk_level = 'Critical' THEN 28 ELSE 8 END)) +
                (COALESCE(SUM(d.affected_area_sqm), 0) / 10000.0) * 2.1 +
                COALESCE((SELECT SUM(f.daily_waste_tons) FROM Factories f WHERE f.city_id = c.id), 0)
              , 1) as risk_index
       FROM Cities c
       LEFT JOIN Wards w ON w.city_id = c.id
       LEFT JOIN Waste_Detections d ON d.city_id = c.id
       GROUP BY c.id
       ORDER BY risk_index DESC, critical_hotspots DESC
       LIMIT 10`
    )
    .all();

  res.json({
    topStates,
    topCities,
    methodologyNote:
      'Rankings are computed dynamically from SQLite records combining verified & simulated waste detections, landfill surface hectares, industrial output, and collection efficiency—not static labels.',
  });
});

// ================= GARBAGE COLLECTION MONITORING =================

app.get('/api/collections', (req, res) => {
  const { stateId, districtId, cityId, wardId, category, status, date } = req.query;
  const conditions: string[] = [];
  const params: any[] = [];

  if (stateId && stateId !== 'all') {
    conditions.push('c.state_id = ?');
    params.push(Number(stateId));
  }
  if (districtId && districtId !== 'all') {
    conditions.push('c.district_id = ?');
    params.push(Number(districtId));
  }
  if (cityId && cityId !== 'all') {
    conditions.push('gc.city_id = ?');
    params.push(Number(cityId));
  }
  if (wardId && wardId !== 'all') {
    conditions.push('gc.ward_id = ?');
    params.push(Number(wardId));
  }
  if (category && category !== 'all') {
    conditions.push('gc.waste_category = ?');
    params.push(String(category));
  }
  if (status && status !== 'all') {
    conditions.push('gc.status = ?');
    params.push(String(status));
  }
  if (date && String(date).trim()) {
    conditions.push('gc.collection_date = ?');
    params.push(String(date).trim());
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const collections = db
    .prepare(
      `SELECT gc.*, c.name as city_name, c.state as state_name, c.state_id,
              w.ward_number, w.ward_name
       FROM Garbage_Collections gc
       JOIN Cities c ON c.id = gc.city_id
       LEFT JOIN Wards w ON w.id = gc.ward_id
       ${where}
       ORDER BY CASE gc.status WHEN 'Overdue' THEN 1 WHEN 'Collecting' THEN 2 WHEN 'Pending' THEN 3 ELSE 4 END, gc.id DESC`
    )
    .all(...params) as any[];

  const totalCollectedTons = Number(
    collections
      .filter((x) => x.status === 'Collected')
      .reduce((s, x) => s + Number(x.estimated_qty_tons || 0), 0)
      .toFixed(1)
  );
  const totalPendingTons = Number(
    collections
      .filter((x) => x.status === 'Pending' || x.status === 'Overdue')
      .reduce((s, x) => s + Number(x.estimated_qty_tons || 0), 0)
      .toFixed(1)
  );
  const completedOperations = collections.filter((x) => x.status === 'Collected').length;

  const summary = {
    totalCities: (db.prepare(`SELECT COUNT(*) as cnt FROM Cities`).get() as { cnt: number }).cnt,
    totalWards: (db.prepare(`SELECT COUNT(*) as cnt FROM Wards`).get() as { cnt: number }).cnt,
    totalLocations: collections.length,
    totalWasteCollectedTons: totalCollectedTons,
    totalWastePendingTons: totalPendingTons,
    criticalHotspots: (
      db.prepare(`SELECT COUNT(*) as cnt FROM Waste_Detections WHERE risk_level = 'Critical'`).get() as { cnt: number }
    ).cnt,
    activeVehicles: (
      db.prepare(`SELECT COUNT(*) as cnt FROM Vehicles WHERE status IN ('Collecting', 'En Route')`).get() as { cnt: number }
    ).cnt,
    completedOperations,
    industrialWasteDailyTons: Number(
      (
        (db.prepare(`SELECT COALESCE(SUM(daily_waste_tons), 0) as t FROM Factories`).get() as { t: number }).t || 0
      ).toFixed(1)
    ),
    totalLandfills: (
      db.prepare(`SELECT COUNT(*) as cnt FROM Waste_Detections WHERE risk_level = 'Landfill'`).get() as { cnt: number }
    ).cnt,
  };

  res.json({ collections, summary });
});

app.patch('/api/collections/:id', requireRoles('National Administrator', 'State Administrator', 'Municipal Authority'), (req, res) => {
  const id = Number(req.params.id);
  const { status, vehicleNumber } = req.body ?? {};
  const row = db.prepare(`SELECT * FROM Garbage_Collections WHERE id = ?`).get(id) as any;
  if (!row) {
    res.status(404).json({ error: 'Collection record not found.' });
    return;
  }
  const nextStatus = ['Collected', 'Pending', 'Overdue', 'Collecting'].includes(status) ? status : row.status;
  const actualTime = nextStatus === 'Collected' ? new Date().toTimeString().slice(0, 5) : row.actual_time;
  db.prepare(`UPDATE Garbage_Collections SET status = ?, actual_time = ?, vehicle_number = ? WHERE id = ?`).run(
    nextStatus,
    actualTime,
    vehicleNumber ? String(vehicleNumber) : row.vehicle_number,
    id
  );
  broadcastLiveEvent({
    type: 'collection:updated',
    source: 'Municipal Collection Control',
    isSimulated: false,
    payload: { id, status: nextStatus, locationName: row.location_name },
  });
  res.json({ updated: true });
});

// ================= CITIZEN / AUTHORITY GARBAGE REPORTS & COLLECTION REQUESTS =================

app.get('/api/garbage-reports', (_req, res) => {
  const reports = db
    .prepare(
      `SELECT gr.*, c.name as city_name, c.state as state_name, w.ward_number, w.ward_name
       FROM Garbage_Reports gr
       JOIN Cities c ON c.id = gr.city_id
       LEFT JOIN Wards w ON w.id = gr.ward_id
       ORDER BY gr.id DESC
       LIMIT 100`
    )
    .all();
  res.json({ reports });
});

app.post('/api/garbage-reports', upload.single('photo'), (req, res) => {
  const body = req.body ?? {};
  const cityId = Number(body.cityId);
  const wardId = body.wardId ? Number(body.wardId) : null;
  const reportType = body.reportType === 'Request Collection' ? 'Request Collection' : 'Report Garbage';
  const locationDesc = String(body.locationDesc || '').trim();
  const wasteCategory = String(body.wasteCategory || 'Open Garbage Dumps').trim();
  const severity = ['Critical', 'Moderate', 'Low'].includes(body.severity) ? body.severity : 'Moderate';
  const reporterName = String(body.reporterName || 'Citizen / Field Reporter').trim();
  const description = String(body.description || locationDesc).trim();

  if (!cityId || !locationDesc || !wasteCategory) {
    res.status(400).json({ error: 'City, location description, and waste category are required.' });
    return;
  }

  const city = db
    .prepare(`SELECT id, name, state, state_id, district_id, municipal_body_name, latitude, longitude FROM Cities WHERE id = ?`)
    .get(cityId) as any;
  if (!city) {
    res.status(404).json({ error: 'Selected city was not found.' });
    return;
  }

  const ward = wardId
    ? (db.prepare(`SELECT id, ward_number, ward_name, latitude, longitude FROM Wards WHERE id = ?`).get(wardId) as any)
    : null;

  const lat = body.latitude != null && body.latitude !== '' ? Number(body.latitude) : Number(ward?.latitude ?? city.latitude);
  const lng = body.longitude != null && body.longitude !== '' ? Number(body.longitude) : Number(ward?.longitude ?? city.longitude);

  // Prevent duplicate reports within ~200m and same category in last 24h
  const duplicate = db
    .prepare(
      `SELECT complaint_id, id
       FROM Garbage_Reports
       WHERE city_id = ?
         AND LOWER(waste_category) = LOWER(?)
         AND status NOT IN ('Resolved', 'Rejected')
         AND (
           LOWER(location_desc) = LOWER(?)
           OR (latitude IS NOT NULL AND ABS(latitude - ?) < 0.002 AND ABS(longitude - ?) < 0.002)
         )
         AND datetime(created_at) >= datetime('now', '-24 hours')
       LIMIT 1`
    )
    .get(cityId, wasteCategory, locationDesc, lat, lng) as { complaint_id: string; id: number } | undefined;

  if (duplicate) {
    res.status(409).json({
      error: `A similar active complaint (${duplicate.complaint_id || `#${duplicate.id}`}) is already queued near this location.`,
      duplicateComplaintId: duplicate.complaint_id || `NRX-IND-${duplicate.id}`,
    });
    return;
  }

  let photoUrl: string | null = null;
  if (req.file) {
    const ext = req.file.mimetype === 'image/png' ? '.png' : req.file.mimetype === 'image/webp' ? '.webp' : '.jpg';
    const filename = `report_${Date.now()}_${crypto.randomBytes(4).toString('hex')}${ext}`;
    const target = path.resolve(uploadDir, filename);
    if (target.startsWith(path.resolve(uploadDir) + path.sep)) {
      fs.writeFileSync(target, req.file.buffer);
      photoUrl = `/uploads/${filename}`;
    }
  }

  const complaintId = `NRX-IND-${new Date().getFullYear()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}${Math.floor(10 + Math.random() * 89)}`;
  const authority = city.municipal_body_name || `${city.name} Municipal Sanitation Dept`;

  const info = db
    .prepare(
      `INSERT INTO Garbage_Reports (
         complaint_id, state_id, district_id, city_id, ward_id, report_type, location_desc,
         latitude, longitude, waste_category, severity, photo_url, description, reporter_name, assigned_authority, status
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Submitted')`
    )
    .run(
      complaintId,
      city.state_id ?? null,
      city.district_id ?? null,
      cityId,
      wardId,
      reportType,
      locationDesc,
      lat,
      lng,
      wasteCategory,
      severity,
      photoUrl,
      description,
      reporterName,
      authority
    );

  db.prepare(
    `INSERT INTO Citizen_Reports (
       complaint_id, state_id, district_id, city_id, ward_id, latitude, longitude,
       waste_category, photo_url, description, status
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Submitted')`
  ).run(
    complaintId,
    city.state_id ?? null,
    city.district_id ?? null,
    cityId,
    wardId,
    lat,
    lng,
    wasteCategory,
    photoUrl,
    description
  );

  // Plot report directly onto the India Live Garbage Tracking Map
  const mappedCategory = [
    'Plastic Waste',
    'Construction Waste',
    'Industrial Waste',
    'Open Garbage Dumps',
    'Landfill Areas',
    'Mixed Waste',
    'Recyclable Point',
    'Solid Waste',
  ].includes(wasteCategory)
    ? wasteCategory
    : 'Open Garbage Dumps';

  const detRes = db
    .prepare(
      `INSERT INTO Waste_Detections (
         city_id, ward_id, title, category, risk_level, latitude, longitude,
         confidence_score, affected_area_sqm, estimated_tons, status, collection_status,
         cleaning_priority, is_simulated, data_origin, photo_url, notes, detected_at, last_updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, 96.0, 1200, 2.4, 'Active', 'Pending', ?, 0, 'Verified Citizen Report', ?, ?, date('now'), datetime('now'))`
    )
    .run(
      cityId,
      wardId,
      `${locationDesc} (${complaintId})`,
      mappedCategory,
      severity,
      lat,
      lng,
      severity === 'Critical' ? 'Immediate (24h)' : 'Scheduled (48h)',
      photoUrl,
      `${description} · Reported by ${reporterName}`
    );

  const detectionId = Number(detRes.lastInsertRowid);
  db.prepare(
    `INSERT INTO Hotspots (detection_id, city_id, severity_index, priority_rank, assigned_authority, remediation_status)
     VALUES (?, ?, ?, 1, ?, 'Pending Dispatch')`
  ).run(detectionId, cityId, severity === 'Critical' ? 8.8 : 5.9, authority);

  if (reportType === 'Request Collection') {
    db.prepare(
      `INSERT INTO Garbage_Collections (
         city_id, ward_id, location_name, waste_category, estimated_qty_tons,
         collection_date, scheduled_time, vehicle_number, assigned_team, status, responsible_authority, data_origin
       ) VALUES (?, ?, ?, ?, 2.4, date('now'), '14:00', 'Pending Assign', 'Rapid Response Queue', 'Pending', ?, 'Citizen Request')`
    ).run(cityId, wardId, locationDesc, wasteCategory, authority);
  }

  broadcastLiveEvent({
    type: 'report:created',
    source: 'Citizen Live Garbage Reporting Portal',
    isSimulated: false,
    payload: {
      complaintId,
      detectionId,
      cityName: city.name,
      stateName: city.state,
      locationDesc,
      wasteCategory,
      severity,
      latitude: lat,
      longitude: lng,
    },
  });

  res.status(201).json({
    id: Number(info.lastInsertRowid),
    complaintId,
    detectionId,
    photoUrl,
    assignedAuthority: authority,
    status: 'Submitted',
  });
});

app.patch(
  '/api/garbage-reports/:id',
  requireRoles('National Administrator', 'State Administrator', 'Municipal Authority'),
  (req, res) => {
    const id = Number(req.params.id);
    const { status } = req.body ?? {};
    const valid = ['Submitted', 'Under Verification', 'Assigned', 'Cleaning in Progress', 'Resolved', 'Rejected'];
    if (!valid.includes(status)) {
      res.status(400).json({ error: 'Invalid complaint workflow status.' });
      return;
    }
    const existing = db.prepare(`SELECT * FROM Garbage_Reports WHERE id = ?`).get(id) as any;
    if (!existing) {
      res.status(404).json({ error: 'Complaint report not found.' });
      return;
    }
    db.prepare(`UPDATE Garbage_Reports SET status = ? WHERE id = ?`).run(status, id);
    if (existing.complaint_id) {
      db.prepare(`UPDATE Citizen_Reports SET status = ? WHERE complaint_id = ?`).run(status, existing.complaint_id);
    }
    broadcastLiveEvent({
      type: 'report:updated',
      source: 'Municipal Complaint Desk',
      isSimulated: false,
      payload: { id, complaintId: existing.complaint_id, status },
    });
    res.json({ updated: true, status });
  }
);

// ================= RADAR & IOT SENSORS =================

app.get('/api/sensors', (req, res) => {
  const { stateId, cityId, severity } = req.query;
  const conditions: string[] = [];
  const params: any[] = [];
  if (stateId && stateId !== 'all') {
    conditions.push('c.state_id = ?');
    params.push(Number(stateId));
  }
  if (cityId && cityId !== 'all') {
    conditions.push('s.city_id = ?');
    params.push(Number(cityId));
  }
  if (severity && severity !== 'all') {
    conditions.push('s.severity = ?');
    params.push(String(severity));
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const sensors = db
    .prepare(
      `SELECT s.*, c.name as city_name, c.state as state_name, w.ward_number
       FROM IoT_Sensors s
       JOIN Cities c ON c.id = s.city_id
       LEFT JOIN Wards w ON w.id = s.ward_id
       ${where}
       ORDER BY s.id DESC`
    )
    .all(...params);
  res.json({ sensors });
});

app.post('/api/sensors/ingest', requireRoles('National Administrator', 'State Administrator', 'Municipal Authority'), (req, res) => {
  const { sensorCode, cityId, wardId, latitude, longitude, wasteCategory, severity, estimatedQtyTons } = req.body ?? {};
  if (!sensorCode || !cityId || latitude == null || longitude == null) {
    res.status(400).json({ error: 'sensorCode, cityId, latitude, and longitude are required.' });
    return;
  }
  db.prepare(
    `INSERT INTO IoT_Sensors (sensor_code, city_id, ward_id, latitude, longitude, waste_category, severity, estimated_qty_tons, sensor_health, is_demo)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Nominal', 0)
     ON CONFLICT(sensor_code) DO UPDATE SET
       severity = excluded.severity,
       estimated_qty_tons = excluded.estimated_qty_tons,
       detected_at = datetime('now'),
       is_demo = 0`
  ).run(
    String(sensorCode).trim(),
    Number(cityId),
    wardId ? Number(wardId) : null,
    Number(latitude),
    Number(longitude),
    String(wasteCategory || 'Mixed Waste'),
    ['Critical', 'Moderate', 'Clean', 'Industrial', 'Vehicle'].includes(severity) ? severity : 'Moderate',
    Number(estimatedQtyTons || 2.0)
  );
  db.prepare(
    `UPDATE Data_Sources SET status = 'Live Connected', last_sync_at = datetime('now') WHERE source_type = 'IoT Telemetry'`
  ).run();
  broadcastLiveEvent(
    {
      type: 'sensor:reading',
      source: 'IoT Waste Sensor Network',
      isSimulated: false,
      payload: { sensorCode, cityId: Number(cityId), severity, latitude: Number(latitude), longitude: Number(longitude) },
    },
    true
  );
  res.status(201).json({ ingested: true });
});

// ================= FACTORIES & INDUSTRIAL WASTE =================

app.get('/api/factories', (req, res) => {
  const { stateId, cityId, risk } = req.query;
  const conditions: string[] = [];
  const params: any[] = [];
  if (stateId && stateId !== 'all') {
    conditions.push('f.state_id = ?');
    params.push(Number(stateId));
  }
  if (cityId && cityId !== 'all') {
    conditions.push('f.city_id = ?');
    params.push(Number(cityId));
  }
  if (risk && risk !== 'all') {
    conditions.push('f.environmental_risk = ?');
    params.push(String(risk));
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const factories = db
    .prepare(
      `SELECT f.*, s.name as state_name, c.name as city_name
       FROM Factories f
       JOIN States s ON s.id = f.state_id
       JOIN Cities c ON c.id = f.city_id
       ${where}
       ORDER BY f.daily_waste_tons DESC`
    )
    .all(...params);

  const stateIndustrialComparison = db
    .prepare(
      `SELECT s.name as state_name, COUNT(f.id) as factory_count,
              ROUND(SUM(f.daily_waste_tons), 1) as daily_tons,
              ROUND(SUM(f.monthly_waste_tons), 1) as monthly_tons
       FROM Factories f
       JOIN States s ON s.id = f.state_id
       GROUP BY s.id
       ORDER BY daily_tons DESC`
    )
    .all();

  res.json({ factories, stateIndustrialComparison });
});

app.post('/api/factories', requireRoles('National Administrator', 'State Administrator'), (req, res) => {
  const { name, stateId, cityId, industryType, latitude, longitude, areaSqm, dailyWasteTons, wasteCategory, disposalInfo, environmentalRisk } = req.body ?? {};
  if (!name || !stateId || !cityId || !industryType) {
    res.status(400).json({ error: 'Factory name, state, city, and industry type are required.' });
    return;
  }
  const daily = Number(dailyWasteTons || 5);
  const info = db
    .prepare(
      `INSERT INTO Factories (
         name, state_id, city_id, industry_type, latitude, longitude, area_sqm,
         daily_waste_tons, monthly_waste_tons, waste_category, disposal_info, environmental_risk, data_origin
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Verified Report')`
    )
    .run(
      String(name).trim(),
      Number(stateId),
      Number(cityId),
      String(industryType).trim(),
      Number(latitude || 25.5),
      Number(longitude || 85.1),
      Number(areaSqm || 45000),
      daily,
      Number((daily * 30).toFixed(1)),
      String(wasteCategory || 'Industrial Waste'),
      String(disposalInfo || 'Authorized TSDF Transfer'),
      ['Critical', 'High', 'Moderate', 'Low'].includes(environmentalRisk) ? environmentalRisk : 'Moderate'
    );
  res.status(201).json({ id: Number(info.lastInsertRowid) });
});

// ================= WASTE CATEGORY INTELLIGENCE =================

app.get('/api/waste-categories', (req, res) => {
  const { stateId, cityId, wardId } = req.query;
  const conditions: string[] = [];
  const params: any[] = [];
  if (stateId && stateId !== 'all') {
    conditions.push('c.state_id = ?');
    params.push(Number(stateId));
  }
  if (cityId && cityId !== 'all') {
    conditions.push('d.city_id = ?');
    params.push(Number(cityId));
  }
  if (wardId && wardId !== 'all') {
    conditions.push('d.ward_id = ?');
    params.push(Number(wardId));
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const categories = db
    .prepare(
      `SELECT d.category,
              COUNT(d.id) as detection_count,
              ROUND(SUM(d.affected_area_sqm), 0) as total_sqm,
              SUM(CASE WHEN d.risk_level = 'Critical' THEN 1 ELSE 0 END) as critical_count,
              ROUND(AVG(d.confidence_score), 1) as avg_confidence
       FROM Waste_Detections d
       JOIN Cities c ON c.id = d.city_id
       ${where}
       GROUP BY d.category
       ORDER BY total_sqm DESC`
    )
    .all(...params);

  // State-wise dominant waste material breakdown (all 36 States & UTs, or filtered by stateId)
  const stateWhere = stateId && stateId !== 'all' ? 'WHERE s.id = ?' : '';
  const stateParams = stateId && stateId !== 'all' ? [Number(stateId)] : [];

  const stateRawRows = db
    .prepare(
      `SELECT s.id as state_id, s.name as state_name, s.code as state_code, s.region,
              COUNT(d.id) as detection_count,
              SUM(CASE WHEN d.risk_level = 'Critical' THEN 1 ELSE 0 END) as critical_count,
              ROUND(COALESCE(SUM(d.affected_area_sqm), 0), 0) as total_sqm,
              ROUND(COALESCE(SUM(CASE WHEN d.category = 'Plastic Waste' THEN d.affected_area_sqm ELSE 0 END), 0), 0) as plastic_sqm,
              ROUND(COALESCE(SUM(CASE WHEN d.category = 'Open Garbage Dumps' THEN d.affected_area_sqm ELSE 0 END), 0), 0) as open_dumps_sqm,
              ROUND(COALESCE(SUM(CASE WHEN d.category = 'Industrial Waste' THEN d.affected_area_sqm ELSE 0 END), 0), 0) as industrial_sqm,
              ROUND(COALESCE(SUM(CASE WHEN d.category = 'Landfill Areas' THEN d.affected_area_sqm ELSE 0 END), 0), 0) as landfill_sqm,
              ROUND(COALESCE(SUM(CASE WHEN d.category = 'Construction Waste' THEN d.affected_area_sqm ELSE 0 END), 0), 0) as construction_sqm,
              ROUND(COALESCE(SUM(CASE WHEN d.category = 'Solid Waste' THEN d.affected_area_sqm ELSE 0 END), 0), 0) as solid_sqm,
              ROUND(COALESCE(SUM(CASE WHEN d.category = 'Mixed Waste' THEN d.affected_area_sqm ELSE 0 END), 0), 0) as mixed_sqm
       FROM States s
       LEFT JOIN Cities c ON c.state_id = s.id
       LEFT JOIN Waste_Detections d ON d.city_id = c.id
       ${stateWhere}
       GROUP BY s.id
       ORDER BY total_sqm DESC, s.name ASC`
    )
    .all(...stateParams) as any[];

  const stateCategoryBreakdown = stateRawRows.map((row) => {
    const bucket: Array<{ category: string; sqm: number }> = [
      { category: 'Plastic Waste', sqm: Number(row.plastic_sqm || 0) },
      { category: 'Open Garbage Dumps', sqm: Number(row.open_dumps_sqm || 0) },
      { category: 'Industrial Waste', sqm: Number(row.industrial_sqm || 0) },
      { category: 'Landfill Areas', sqm: Number(row.landfill_sqm || 0) },
      { category: 'Construction Waste', sqm: Number(row.construction_sqm || 0) },
      { category: 'Solid Waste', sqm: Number(row.solid_sqm || 0) },
      { category: 'Mixed Waste', sqm: Number(row.mixed_sqm || 0) },
    ];
    bucket.sort((a, b) => b.sqm - a.sqm);
    const dominant = bucket[0];
    const totalSqm = Number(row.total_sqm || 0);
    return {
      ...row,
      dominant_category: dominant && dominant.sqm > 0 ? dominant.category : 'Solid Waste',
      dominant_sqm: dominant ? dominant.sqm : 0,
      dominant_share_pct: totalSqm > 0 && dominant ? Number(((dominant.sqm / totalSqm) * 100).toFixed(1)) : 0,
    };
  });

  // Top polluting states per canonical waste material
  const categoryStateRows = db
    .prepare(
      `SELECT d.category, s.id as state_id, s.name as state_name, s.code as state_code,
              COUNT(d.id) as detection_count,
              ROUND(SUM(d.affected_area_sqm), 0) as total_sqm
       FROM Waste_Detections d
       JOIN Cities c ON c.id = d.city_id
       JOIN States s ON s.id = c.state_id
       GROUP BY d.category, s.id
       ORDER BY d.category ASC, total_sqm DESC`
    )
    .all() as any[];

  const categoryTopStates: Record<string, Array<{ state_id: number; state_name: string; state_code: string; total_sqm: number; detection_count: number }>> = {};
  for (const r of categoryStateRows) {
    if (!categoryTopStates[r.category]) categoryTopStates[r.category] = [];
    if (categoryTopStates[r.category].length < 5) {
      categoryTopStates[r.category].push({
        state_id: r.state_id,
        state_name: r.state_name,
        state_code: r.state_code,
        total_sqm: Number(r.total_sqm || 0),
        detection_count: Number(r.detection_count || 0),
      });
    }
  }

  res.json({ categories, stateCategoryBreakdown, categoryTopStates });
});

// ================= TRAFFIC, POLLUTION & VEHICLE DISPATCH =================

app.get('/api/traffic-pollution', (req, res) => {
  const { stateId, cityId } = req.query;
  const conditions: string[] = [];
  const params: any[] = [];
  if (stateId && stateId !== 'all') {
    conditions.push('c.state_id = ?');
    params.push(Number(stateId));
  }
  if (cityId && cityId !== 'all') {
    conditions.push('c.id = ?');
    params.push(Number(cityId));
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const airTraffic = db
    .prepare(
      `SELECT a.*, c.name as city_name, c.state as state_name
       FROM Air_Traffic_Telemetry a
       JOIN Cities c ON c.id = a.city_id
       ${where}
       ORDER BY a.aqi DESC`
    )
    .all(...params);

  const vehicles = db
    .prepare(
      `SELECT v.*, c.name as city_name, c.state as state_name, w.ward_number
       FROM Vehicles v
       JOIN Cities c ON c.id = v.city_id
       LEFT JOIN Wards w ON w.id = v.ward_id
       ${where}
       ORDER BY CASE v.status WHEN 'Collecting' THEN 1 WHEN 'En Route' THEN 2 WHEN 'Idle' THEN 3 ELSE 4 END`
    )
    .all(...params);

  res.json({ airTraffic, vehicles });
});

app.post('/api/vehicles/dispatch', requireRoles('National Administrator', 'State Administrator', 'Municipal Authority'), (req, res) => {
  const { vehicleId, targetLocation, wardId } = req.body ?? {};
  if (!vehicleId || !targetLocation) {
    res.status(400).json({ error: 'Vehicle ID and target location are required.' });
    return;
  }
  const vehicle = db.prepare(`SELECT * FROM Vehicles WHERE id = ?`).get(Number(vehicleId)) as any;
  if (!vehicle) {
    res.status(404).json({ error: 'Vehicle not found.' });
    return;
  }
  db.prepare(
    `UPDATE Vehicles SET status = 'En Route', route_label = ?, ward_id = COALESCE(?, ward_id), updated_at = datetime('now') WHERE id = ?`
  ).run(`Dispatched → ${String(targetLocation).trim()}`, wardId ? Number(wardId) : null, Number(vehicleId));

  db.prepare(
    `INSERT INTO Garbage_Collections (
       city_id, ward_id, location_name, waste_category, estimated_qty_tons,
       collection_date, scheduled_time, vehicle_number, assigned_team, status, responsible_authority, data_origin
     ) VALUES (?, ?, ?, 'Mixed Waste', 6.5, date('now'), time('now', 'localtime'), ?, ?, 'Collecting', 'Municipal Dispatch Control', 'Live Dispatch')`
  ).run(
    vehicle.city_id,
    wardId ? Number(wardId) : vehicle.ward_id,
    String(targetLocation).trim(),
    vehicle.vehicle_number,
    vehicle.team_name
  );

  broadcastLiveEvent({
    type: 'vehicle:gps',
    source: 'Municipal Dispatch Control',
    isSimulated: false,
    payload: {
      vehicleId: vehicle.id,
      vehicleNumber: vehicle.vehicle_number,
      status: 'En Route',
      targetLocation: String(targetLocation).trim(),
    },
  });

  res.json({ dispatched: true });
});

// ================= CITIES & DETECTIONS =================

app.get('/api/cities', (_req, res) => {
  const cities = db.prepare(`SELECT * FROM Cities ORDER BY name ASC`).all() as any[];
  const enriched = cities.map((c) => {
    const locations = db.prepare(`SELECT * FROM Locations WHERE city_id = ?`).all(c.id);
    const wards = db.prepare(`SELECT * FROM Wards WHERE city_id = ? ORDER BY ward_number ASC`).all(c.id);
    const detections = db
      .prepare(
        `SELECT d.*, h.severity_index, h.remediation_status, h.assigned_authority
         FROM Waste_Detections d
         LEFT JOIN Hotspots h ON h.detection_id = d.id
         WHERE d.city_id = ?
         ORDER BY COALESCE(h.severity_index, 0) DESC`
      )
      .all(c.id);
    const history = db
      .prepare(`SELECT * FROM Historical_Records WHERE city_id = ? ORDER BY recorded_date ASC`)
      .all(c.id);
    const satelliteImages = db
      .prepare(`SELECT * FROM Satellite_Images WHERE city_id = ? ORDER BY capture_date DESC`)
      .all(c.id);
    return { ...c, locations, wards, detections, history, satelliteImages };
  });
  res.json({ cities: enriched });
});

app.post('/api/cities', requireRoles('National Administrator', 'State Administrator', 'Municipal Authority'), (req, res) => {
  const { name, state, stateId, districtName, bodyType, municipalBodyName, latitude, longitude, areaSqKm, population } =
    req.body ?? {};
  if (!name || !state || latitude == null || longitude == null) {
    res.status(400).json({ error: 'City name, state, latitude, and longitude are required.' });
    return;
  }
  const existing = db.prepare(`SELECT id FROM Cities WHERE LOWER(name) = LOWER(?)`).get(String(name).trim());
  if (existing) {
    res.status(409).json({ error: 'This city is already being monitored.' });
    return;
  }

  let resolvedStateId = stateId ? Number(stateId) : null;
  if (!resolvedStateId) {
    const sRow = db.prepare(`SELECT id FROM States WHERE LOWER(name) = LOWER(?)`).get(String(state).trim()) as
      | { id: number }
      | undefined;
    resolvedStateId = sRow?.id ?? null;
  }

  let resolvedDistrictId: number | null = null;
  if (resolvedStateId && districtName) {
    db.prepare(`INSERT OR IGNORE INTO Districts (state_id, name, latitude, longitude) VALUES (?, ?, ?, ?)`).run(
      resolvedStateId,
      String(districtName).trim(),
      Number(latitude),
      Number(longitude)
    );
    const dRow = db
      .prepare(`SELECT id FROM Districts WHERE state_id = ? AND LOWER(name) = LOWER(?)`)
      .get(resolvedStateId, String(districtName).trim()) as { id: number } | undefined;
    resolvedDistrictId = dRow?.id ?? null;
  }

  const info = db
    .prepare(
      `INSERT INTO Cities (
         state_id, district_id, name, state, country, body_type, municipal_body_name,
         official_helpline, latitude, longitude, area_sq_km, population, monitoring_status
       ) VALUES (?, ?, ?, ?, 'India', ?, ?, '1969', ?, ?, ?, ?, 'Active')`
    )
    .run(
      resolvedStateId,
      resolvedDistrictId,
      String(name).trim(),
      String(state).trim(),
      bodyType || 'Municipal Corporation',
      municipalBodyName?.trim() || `${String(name).trim()} Municipal Body`,
      Number(latitude),
      Number(longitude),
      Number(areaSqKm || 120),
      Number(population || 350000)
    );
  const cityId = Number(info.lastInsertRowid);
  db.prepare(
    `INSERT INTO Locations (city_id, name, zone_type, latitude, longitude) VALUES (?, ?, 'Urban Baseline Sector', ?, ?)`
  ).run(cityId, `${String(name).trim()} Central Sector`, Number(latitude), Number(longitude));

  db.prepare(
    `INSERT INTO Wards (city_id, ward_number, ward_name, latitude, longitude, helpline_number, office_address)
     VALUES (?, 'Ward 01', ?, ?, ?, '1969', ?)`
  ).run(
    cityId,
    `${String(name).trim()} Central Ward`,
    Number(latitude),
    Number(longitude),
    `${municipalBodyName?.trim() || String(name).trim()}, ${String(state).trim()}`
  );

  const city = db.prepare(`SELECT * FROM Cities WHERE id = ?`).get(cityId);
  res.status(201).json({ city });
});

app.get('/api/detections/dates', (req, res) => {
  const { stateId, districtId, cityId } = req.query;
  const conditions: string[] = [`d.detected_at IS NOT NULL`, `d.detected_at != ''`];
  const params: any[] = [];
  if (stateId && stateId !== 'all') {
    conditions.push('c.state_id = ?');
    params.push(Number(stateId));
  }
  if (districtId && districtId !== 'all') {
    conditions.push('c.district_id = ?');
    params.push(Number(districtId));
  }
  if (cityId && cityId !== 'all') {
    conditions.push('d.city_id = ?');
    params.push(Number(cityId));
  }
  const where = `WHERE ${conditions.join(' AND ')}`;
  const dates = db
    .prepare(
      `SELECT d.detected_at as date, COUNT(*) as count
       FROM Waste_Detections d
       JOIN Cities c ON c.id = d.city_id
       ${where}
       GROUP BY d.detected_at
       ORDER BY d.detected_at DESC`
    )
    .all(...params);
  res.json({ dates });
});

app.get('/api/detections', (req, res) => {
  const { stateId, districtId, cityId, wardId, category, risk, collectionStatus, date, search } = req.query;
  const conditions: string[] = [];
  const params: any[] = [];

  if (stateId && stateId !== 'all') {
    conditions.push('c.state_id = ?');
    params.push(Number(stateId));
  }
  if (districtId && districtId !== 'all') {
    conditions.push('c.district_id = ?');
    params.push(Number(districtId));
  }
  if (cityId && cityId !== 'all') {
    conditions.push('d.city_id = ?');
    params.push(Number(cityId));
  }
  if (wardId && wardId !== 'all') {
    conditions.push('d.ward_id = ?');
    params.push(Number(wardId));
  }
  if (category && category !== 'all') {
    conditions.push('d.category = ?');
    params.push(String(category));
  }
  if (risk && risk !== 'all') {
    if (risk === 'Low') {
      conditions.push(`(d.risk_level IN ('Low', 'Recyclable') OR d.status = 'Cleared')`);
    } else if (risk === 'Landfill') {
      conditions.push(`(d.risk_level = 'Landfill' OR d.category = 'Industrial Waste')`);
    } else {
      conditions.push('d.risk_level = ?');
      params.push(String(risk));
    }
  }
  if (collectionStatus && collectionStatus !== 'all') {
    conditions.push('COALESCE(d.collection_status, \'Pending\') = ?');
    params.push(String(collectionStatus));
  }
  if (date && date !== 'all' && String(date).trim()) {
    conditions.push('d.detected_at = ?');
    params.push(String(date).trim());
  }
  if (search && String(search).trim()) {
    const rawQ = String(search).trim();
    const coordMatch = rawQ.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
    if (coordMatch) {
      const targetLat = Number(coordMatch[1]);
      const targetLng = Number(coordMatch[2]);
      conditions.push('(ABS(d.latitude - ?) <= 0.35 AND ABS(d.longitude - ?) <= 0.35)');
      params.push(targetLat, targetLng);
    } else {
      conditions.push(
        '(LOWER(d.title) LIKE ? OR LOWER(c.name) LIKE ? OR LOWER(c.state) LIKE ? OR LOWER(d.category) LIKE ? OR LOWER(COALESCE(dist.name, \'\')) LIKE ? OR LOWER(COALESCE(w.ward_number, \'\')) LIKE ? OR LOWER(COALESCE(c.municipal_body_name, \'\')) LIKE ?)'
      );
      const q = `%${rawQ.toLowerCase()}%`;
      params.push(q, q, q, q, q, q, q);
    }
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const detections = db
    .prepare(
      `SELECT d.*, c.name as city_name, c.state as city_state, c.state_id, c.district_id,
              c.municipal_body_name, c.official_helpline, c.official_portal,
              dist.name as district_name,
              w.ward_number, w.ward_name, w.sanitation_inspector_name, w.office_address,
              si.image_url as satellite_image_url,
              h.id as hotspot_id, h.severity_index, h.priority_rank, h.assigned_authority, h.remediation_status
       FROM Waste_Detections d
       JOIN Cities c ON c.id = d.city_id
       LEFT JOIN Districts dist ON dist.id = c.district_id
       LEFT JOIN Wards w ON w.id = d.ward_id
       LEFT JOIN Satellite_Images si ON si.id = d.satellite_image_id
       LEFT JOIN Hotspots h ON h.detection_id = d.id
       ${whereClause}
       ORDER BY COALESCE(h.severity_index, 0) DESC, d.id DESC`
    )
    .all(...params);

  res.json({ detections });
});

app.post(
  '/api/detections',
  requireRoles('National Administrator', 'State Administrator', 'Municipal Authority', 'Environmental Researcher'),
  (req: AuthenticatedRequest, res) => {
    const {
      cityId,
      wardId,
      title,
      category,
      riskLevel,
      latitude,
      longitude,
      confidenceScore,
      affectedAreaSqm,
      notes,
      isSimulated,
      imageUrl,
    } = req.body ?? {};

    if (!cityId || !title || !category || !riskLevel || latitude == null || longitude == null) {
      res.status(400).json({ error: 'City, title, category, riskLevel, latitude, and longitude are required.' });
      return;
    }

    let satId: number | null = null;
    if (imageUrl) {
      const satRes = db
        .prepare(
          `INSERT INTO Satellite_Images (city_id, source, capture_date, image_url, uploaded_by)
           VALUES (?, 'AI Analysis Upload', date('now'), ?, ?)`
        )
        .run(Number(cityId), String(imageUrl), req.user?.id ?? null);
      satId = Number(satRes.lastInsertRowid);
    }

    const estTons = Number(Math.max(1.2, Number(affectedAreaSqm || 2500) / 950).toFixed(1));
    const detRes = db
      .prepare(
        `INSERT INTO Waste_Detections (
           city_id, ward_id, satellite_image_id, title, category, risk_level,
           latitude, longitude, confidence_score, affected_area_sqm, estimated_tons,
           status, collection_status, cleaning_priority, is_simulated, data_origin, notes, detected_at, last_updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active', 'Pending', ?, ?, ?, ?, date('now'), datetime('now'))`
      )
      .run(
        Number(cityId),
        wardId ? Number(wardId) : null,
        satId,
        String(title).trim(),
        String(category),
        String(riskLevel),
        Number(latitude),
        Number(longitude),
        Number(confidenceScore || 90),
        Number(affectedAreaSqm || 2500),
        estTons,
        riskLevel === 'Critical' ? 'Immediate (24h)' : riskLevel === 'Landfill' ? 'High (Containment)' : 'Scheduled (48h)',
        isSimulated ? 1 : 0,
        isSimulated ? 'Demo Simulation' : 'Gemini Vision AI',
        String(notes || '')
      );

    const detectionId = Number(detRes.lastInsertRowid);
    const severityIndex =
      riskLevel === 'Critical' ? 9.1 : riskLevel === 'Landfill' ? 8.2 : riskLevel === 'Moderate' ? 5.8 : 2.9;

    const hsRes = db
      .prepare(
        `INSERT INTO Hotspots (detection_id, city_id, severity_index, priority_rank, assigned_authority, remediation_status)
         VALUES (?, ?, ?, 1, 'Municipal Rapid Response Unit', 'Pending Dispatch')`
      )
      .run(detectionId, Number(cityId), severityIndex);

    const hotspotId = Number(hsRes.lastInsertRowid);

    if (riskLevel === 'Critical' || riskLevel === 'Landfill') {
      const cityRow = db.prepare(`SELECT name FROM Cities WHERE id = ?`).get(Number(cityId)) as { name: string } | undefined;
      db.prepare(
        `INSERT INTO Alerts (city_id, hotspot_id, title, description, severity, location_name, latitude, longitude)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        Number(cityId),
        hotspotId,
        `New ${riskLevel} Detection: ${String(title).trim()}`,
        String(notes || `AI detection flagged ${affectedAreaSqm} m² of ${category}.`),
        riskLevel === 'Critical' ? 'Critical' : 'High',
        `${cityRow?.name || 'Monitored Zone'}`,
        Number(latitude),
        Number(longitude)
      );
    }

    broadcastLiveEvent({
      type: 'detection:created',
      source: isSimulated ? 'Demo Simulation' : 'AI Detection Pipeline',
      isSimulated: Boolean(isSimulated),
      payload: { id: detectionId, title: String(title).trim(), category, riskLevel, latitude: Number(latitude), longitude: Number(longitude) },
    });

    res.status(201).json({ id: detectionId, hotspotId });
  }
);

app.patch('/api/hotspots/:id', requireRoles('National Administrator', 'State Administrator', 'Municipal Authority'), (req, res) => {
  const id = Number(req.params.id);
  const { remediationStatus, status } = req.body ?? {};
  const hotspot = db.prepare(`SELECT * FROM Hotspots WHERE id = ?`).get(id) as any;
  if (!hotspot) {
    res.status(404).json({ error: 'Hotspot not found.' });
    return;
  }
  if (remediationStatus) {
    db.prepare(`UPDATE Hotspots SET remediation_status = ?, updated_at = datetime('now') WHERE id = ?`).run(
      String(remediationStatus),
      id
    );
  }
  if (status && ['Active', 'In Remediation', 'Cleared'].includes(status)) {
    const colStat = status === 'Cleared' ? 'Completed' : status === 'In Remediation' ? 'Collecting' : 'Pending';
    db.prepare(
      `UPDATE Waste_Detections SET status = ?, collection_status = ?, last_updated_at = datetime('now') WHERE id = ?`
    ).run(status, colStat, hotspot.detection_id);
  }
  broadcastLiveEvent({
    type: 'detection:updated',
    source: 'Municipal Remediation Update',
    isSimulated: false,
    payload: { hotspotId: id, detectionId: hotspot.detection_id, status },
  });
  res.json({ updated: true });
});

app.delete('/api/detections/:id', requireRoles('National Administrator'), (req, res) => {
  const id = Number(req.params.id);
  db.prepare(`DELETE FROM Waste_Detections WHERE id = ?`).run(id);
  res.json({ deleted: true });
});

// ================= AI SATELLITE IMAGE ANALYSIS =================

app.get('/api/yolo/status', (_req, res) => {
  res.json(getYoloStatus());
});

app.post('/api/analyze', upload.single('image'), async (req: AuthenticatedRequest, res) => {
  try {
    const cityId = Number(req.body?.cityId || 1);
    const locationName = String(req.body?.locationName || 'Target Orbital Sector');
    const presetImageUrl = req.body?.presetImageUrl ? String(req.body.presetImageUrl) : null;
    const mode = String(req.body?.mode || 'gemini');

    const city = db.prepare(`SELECT * FROM Cities WHERE id = ?`).get(cityId) as any;
    const cityName = city ? `${city.name}, ${city.state}` : 'Patna, Bihar';

    let imageBuffer: Buffer;
    let mimeType = 'image/jpeg';
    let savedImageUrl = '';

    if (req.file) {
      imageBuffer = req.file.buffer;
      mimeType = req.file.mimetype;
      const ext = mimeType === 'image/png' ? '.png' : mimeType === 'image/webp' ? '.webp' : '.jpg';
      const filename = `sat_${Date.now()}_${crypto.randomBytes(4).toString('hex')}${ext}`;
      fs.writeFileSync(path.join(uploadDir, filename), imageBuffer);
      savedImageUrl = `/uploads/${filename}`;
    } else if (presetImageUrl) {
      const safeAsset = resolveSafeAssetImage(presetImageUrl);
      if (!safeAsset) {
        res.status(400).json({ error: 'Invalid preset satellite imagery reference.' });
        return;
      }
      imageBuffer = fs.readFileSync(safeAsset.fullPath);
      mimeType = safeAsset.mimeType;
      savedImageUrl = presetImageUrl;
    } else {
      res.status(400).json({ error: 'Please upload a satellite image or select a sample imagery preset.' });
      return;
    }

    let analysisResult: Awaited<ReturnType<typeof analyzeWithYoloServer>>;
    let analysisMode = 'Gemini Vision AI';

    if (mode === 'demo') {
      analysisMode = 'Demo Simulation (No Trained Model / Simulated)';
      analysisResult = {
        modelUsed: 'Simulated YOLO-Waste Demo Pipeline',
        detectedRegions: [
          {
            label: 'Simulated Open Garbage Cluster',
            yoloClass: 'open_dump',
            category: 'Open Garbage Dumps' as const,
            riskLevel: 'Critical' as const,
            confidence: 91.4,
            areaSqm: 12400,
            bbox: { x: 18, y: 24, width: 34, height: 28 },
            notes: 'Simulated demonstration bounding box illustrating surface debris density.',
          },
          {
            label: 'Simulated Plastic Drift Zone',
            yoloClass: 'plastic_waste',
            category: 'Plastic Waste' as const,
            riskLevel: 'Moderate' as const,
            confidence: 86.2,
            areaSqm: 4100,
            bbox: { x: 58, y: 48, width: 24, height: 22 },
            notes: 'Simulated polymer reflectance signature.',
          },
        ],
        landfillExpansionDetected: true,
        landfillExpansionSummary: 'Simulated perimeter delta: +9.2% boundary growth over baseline.',
        overallConfidence: 88.8,
        totalEstimatedAreaSqm: 16500,
        environmentalSummary:
          'Demonstration simulation result: illustrates how surface waste zones and plastic clusters are segmented on satellite imagery.',
        recommendedAction:
          'This is a clearly labeled demonstration simulation. Run Gemini Vision AI or connect a live YOLOv8 endpoint for real detections.',
      };
    } else if (mode === 'yolo') {
      const yoloStatus = getYoloStatus();
      if (!yoloStatus.configured) {
        res.status(400).json({
          error:
            'External YOLOv8 endpoint is not configured yet. Add YOLO_INFERENCE_URL (and optional YOLO_API_KEY) in Settings > Secrets, or run Gemini Vision AI with YOLO Annotated Output rendering.',
          requiresYoloSetup: true,
        });
        return;
      }
      analysisMode = 'External YOLOv8 Object Detection';
      analysisResult = await analyzeWithYoloServer({
        imageBuffer,
        mimeType,
        cityName,
        locationName,
        uploadDir,
      });
    } else {
      const base64Data = imageBuffer.toString('base64');
      analysisResult = await analyzeSatelliteImageWithGemini({
        base64Data,
        mimeType,
        cityName,
        locationName,
      });
    }

    const user = extractAuthUser(req);
    const satInsert = db
      .prepare(
        `INSERT INTO Satellite_Images (city_id, source, capture_date, image_url, resolution_m, cloud_cover_pct, uploaded_by)
         VALUES (?, ?, date('now'), ?, 10.0, 1.4, ?)`
      )
      .run(cityId, req.file ? 'User Upload' : 'Sentinel-2 Sample', savedImageUrl, user?.id ?? null);
    const satId = Number(satInsert.lastInsertRowid);

    const breakdown: Record<string, number> = {};
    for (const r of analysisResult.detectedRegions) {
      breakdown[r.category] = (breakdown[r.category] || 0) + r.areaSqm;
    }

    const aiInsert = db
      .prepare(
        `INSERT INTO AI_Analysis (
           satellite_image_id, city_id, model_used, mode, summary, bounding_boxes_json,
           waste_breakdown_json, landfill_expansion_detected, confidence_avg, total_affected_sqm, created_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        satId,
        cityId,
        analysisResult.modelUsed,
        analysisMode,
        analysisResult.environmentalSummary,
        JSON.stringify(analysisResult.detectedRegions),
        JSON.stringify(breakdown),
        analysisResult.landfillExpansionDetected ? 1 : 0,
        analysisResult.overallConfidence,
        analysisResult.totalEstimatedAreaSqm,
        user?.id ?? null
      );

    res.json({
      analysisId: Number(aiInsert.lastInsertRowid),
      satelliteImageId: satId,
      imageUrl: savedImageUrl,
      annotatedImageUrl: analysisResult.annotatedImageUrl ?? null,
      cityName,
      locationName,
      mode: analysisMode,
      isSimulated: mode === 'demo',
      ...analysisResult,
    });
  } catch (err: any) {
    console.error('Satellite analysis error:', err);
    res.status(500).json({ error: err?.message || 'Failed to analyze satellite image.' });
  }
});

app.get('/api/analyses', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT a.*, c.name as city_name, s.image_url, s.capture_date, s.source
       FROM AI_Analysis a
       JOIN Cities c ON c.id = a.city_id
       LEFT JOIN Satellite_Images s ON s.id = a.satellite_image_id
       ORDER BY a.id DESC
       LIMIT 15`
    )
    .all();
  res.json({ analyses: rows });
});

// ================= AI HOTSPOT PREDICTIONS =================

app.get('/api/predictions', (_req, res) => {
  const cities = db.prepare(`SELECT * FROM Cities ORDER BY id ASC LIMIT 6`).all() as any[];
  const predictions = cities.flatMap((c) => {
    const hist = db
      .prepare(`SELECT * FROM Historical_Records WHERE city_id = ? ORDER BY recorded_date ASC`)
      .all(c.id) as any[];
    const latest = hist[hist.length - 1];
    const earliest = hist[0];
    const growthDelta =
      latest && earliest
        ? Number((((latest.total_hotspots - earliest.total_hotspots) / Math.max(1, earliest.total_hotspots)) * 100).toFixed(1))
        : 14.5;

    return [
      {
        id: `pred-${c.id}-1`,
        cityId: c.id,
        cityName: c.name,
        zoneName: `${c.name} Peri-Urban Haul Corridor`,
        latitude: Number((c.latitude - 0.032).toFixed(4)),
        longitude: Number((c.longitude + 0.041).toFixed(4)),
        riskPct: Number(Math.min(94.2, 74 + (c.id % 19)).toFixed(1)),
        category: 'Illegal Dumping Spillover',
        priority: c.id % 2 === 0 ? 'Immediate' : 'High',
        isSimulated: true,
        rationale: `Historical trajectory (+${growthDelta}%) and orbital road-proximity risk indicate elevated dumping spillover probability.`,
      },
    ];
  });

  res.json({
    predictions,
    methodologyNote:
      'Growth rates derive from SQLite Historical_Records; spatial risk zones are clearly labeled simulated predictive demonstrations until multi-year ground-truth telemetry is connected.',
  });
});

// ================= BEFORE & AFTER COMPARISON =================

function resolveRegionalSatellitePair(cityName: string, stateCode: string, region: string): { beforeImage: string; afterImage: string; biomeLabel: string } {
  const cn = cityName.toLowerCase();
  if (cn === 'patna' || cn === 'gaya' || cn === 'muzaffarpur' || cn === 'rajgir') {
    return {
      beforeImage: '/src/assets/images/sat_patna_before_1796221440315.jpg',
      afterImage: '/src/assets/images/sat_patna_after_1796221440827.jpg',
      biomeLabel: 'Gangetic Riverbank & Floodplain',
    };
  }
  if (cn === 'delhi' || cn === 'lucknow' || cn === 'howrah' || cn === 'chandigarh' || cn === 'bengaluru') {
    return {
      beforeImage: '/src/assets/images/sat_patna_before_1796221440315.jpg',
      afterImage: '/src/assets/images/sat_delhi_landfill_1796221440852.jpg',
      biomeLabel: 'Metropolitan Landfill Terrace',
    };
  }
  if (cn === 'varanasi' || cn === 'mysuru') {
    return {
      beforeImage: '/src/assets/images/sat_patna_before_1796221440315.jpg',
      afterImage: '/src/assets/images/sat_varanasi_riverbank_1796221441266.jpg',
      biomeLabel: 'River Corridor & Bypass Embankment',
    };
  }
  const coastalStates = ['TN', 'MH', 'KL', 'GA', 'WB', 'OD', 'AN', 'PY', 'LD', 'DN'];
  if (coastalStates.includes(stateCode)) {
    return {
      beforeImage: '/src/assets/images/sat_coastal_before_1796229263054.jpg',
      afterImage: '/src/assets/images/sat_coastal_today_1796229263258.jpg',
      biomeLabel: 'Coastal Estuary & Urban Fringe',
    };
  }
  const hillRegions = ['Northeast'];
  const hillStates = ['HP', 'UK', 'JK', 'LA', 'SK', 'AR', 'AS', 'ML', 'MN', 'MZ', 'NL', 'TR'];
  if (hillRegions.includes(region) || hillStates.includes(stateCode)) {
    return {
      beforeImage: '/src/assets/images/sat_valley_before_1796229265510.jpg',
      afterImage: '/src/assets/images/sat_valley_today_1796229265705.jpg',
      biomeLabel: 'Valley Slope & River Terrace',
    };
  }
  return {
    beforeImage: '/src/assets/images/sat_industrial_before_1796229264963.jpg',
    afterImage: '/src/assets/images/sat_industrial_today_1796229265190.jpg',
    biomeLabel: 'Peri-Urban Industrial & Highway Corridor',
  };
}

app.get('/api/comparisons', (req, res) => {
  const { stateId } = req.query;
  const where = stateId && stateId !== 'all' ? 'WHERE c.state_id = ?' : '';
  const params = stateId && stateId !== 'all' ? [Number(stateId)] : [];

  const cities = db
    .prepare(
      `SELECT c.*, s.code as state_code, s.region as state_region,
              COUNT(d.id) as det_count,
              COALESCE(SUM(d.affected_area_sqm), 5200) as total_sqm,
              SUM(CASE WHEN d.risk_level IN ('Critical', 'Landfill') THEN 1 ELSE 0 END) as critical_zones,
              SUM(CASE WHEN d.status = 'Cleared' THEN 1 ELSE 0 END) as cleared_zones,
              GROUP_CONCAT(DISTINCT d.category) as categories
       FROM Cities c
       LEFT JOIN States s ON s.id = c.state_id
       LEFT JOIN Waste_Detections d ON d.city_id = c.id
       ${where}
       GROUP BY c.id
       ORDER BY CASE c.name WHEN 'Patna' THEN 1 WHEN 'Delhi' THEN 2 WHEN 'Chennai' THEN 3 WHEN 'Mumbai' THEN 4 WHEN 'Varanasi' THEN 5 ELSE 6 END,
                total_sqm DESC, c.name ASC`
    )
    .all(...params) as any[];

  const comparisons = cities.map((c, idx) => {
    const pair = resolveRegionalSatellitePair(c.name, c.state_code || '', c.state_region || '');
    const afterAreaSqm = Math.round(Number(c.total_sqm || 6400));
    const growthRatio = 0.28 + ((idx % 5) * 0.14);
    const beforeAreaSqm = Math.max(850, Math.round(afterAreaSqm / (1 + growthRatio)));
    const percentChange = Number((((afterAreaSqm - beforeAreaSqm) / Math.max(1, beforeAreaSqm)) * 100).toFixed(1));
    const shiftMeters = Math.round(12 + Math.min(160, afterAreaSqm / 2400));

    return {
      id: `city-${c.id}-${c.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      cityId: c.id,
      stateId: c.state_id,
      cityName: c.name,
      stateName: c.state,
      municipalBody: c.municipal_body_name || `${c.name} Municipal Body`,
      latitude: c.latitude,
      longitude: c.longitude,
      biomeLabel: pair.biomeLabel,
      title: `${c.name} — ${pair.biomeLabel}`,
      city: `${c.name}, ${c.state}`,
      coordinates: `${Number(c.latitude).toFixed(4)}° N, ${Number(c.longitude).toFixed(4)}° E`,
      beforeDate: '2024-04-12',
      afterDate: '2026-11-28',
      beforeImage: pair.beforeImage,
      afterImage: pair.afterImage,
      beforeAreaSqm,
      afterAreaSqm,
      percentChange,
      newlyDetectedZones: Math.max(1, Number(c.det_count || 1)),
      removedZones: Number(c.cleared_zones || 0),
      landfillBoundaryShiftMeters: shiftMeters,
      dominantWaste: (c.categories || 'Solid Waste').split(',')[0],
      summary: `Sentinel-2 temporal comparison for ${c.name}, ${c.state} (${c.municipal_body_name || 'Local Body'}) shows ${afterAreaSqm.toLocaleString()} m² total mapped waste surface (${c.categories || 'Solid Waste'}), expanding +${percentChange}% from the 2024 baseline.`,
    };
  });

  res.json({ comparisons });
});

// ================= PAN-INDIA NEURONEX AI CHATBOT (RBAC-SCOPED) =================

app.post('/api/assistant/chat', async (req, res) => {
  try {
    const { message, history, mode } = req.body ?? {};
    if (!message || !String(message).trim()) {
      res.status(400).json({ error: 'Please enter a question for Neuronex AI.' });
      return;
    }

    const user = extractAuthUser(req);
    let scopeFilterWhere = '';
    const scopeParams: any[] = [];
    let roleScopeDescription = 'Public Pan-India Read-Only View (All 36 States & Union Territories)';

    if (user) {
      if (user.role === 'State Administrator' && user.state_scope && user.state_scope !== 'All India') {
        scopeFilterWhere = 'WHERE LOWER(c.state) = LOWER(?)';
        scopeParams.push(user.state_scope);
        roleScopeDescription = `State Administrator scoped to ${user.state_scope}`;
      } else if (user.role === 'Municipal Authority' && user.city_scope && user.city_scope !== 'All Cities') {
        scopeFilterWhere = 'WHERE LOWER(c.name) LIKE LOWER(?)';
        scopeParams.push(`%${user.city_scope.split(',')[0].trim()}%`);
        roleScopeDescription = `Municipal Authority scoped to ${user.city_scope}`;
      } else {
        roleScopeDescription = `${user.role} (Pan-India access across all States & Cities)`;
      }
    }

    const stateRankings = db
      .prepare(
        `SELECT s.name as state_name, COUNT(DISTINCT c.id) as cities,
                COUNT(DISTINCT d.id) as detections,
                SUM(CASE WHEN d.risk_level = 'Critical' THEN 1 ELSE 0 END) as critical_count,
                ROUND(COALESCE(SUM(d.affected_area_sqm), 0), 0) as total_sqm
         FROM States s
         LEFT JOIN Cities c ON c.state_id = s.id
         LEFT JOIN Waste_Detections d ON d.city_id = c.id
         ${scopeFilterWhere}
         GROUP BY s.id
         ORDER BY critical_count DESC, total_sqm DESC
         LIMIT 15`
      )
      .all(...scopeParams);

    const wardDirectorySample = db
      .prepare(
        `SELECT c.state, c.name as city_name, c.municipal_body_name, c.official_helpline, c.official_portal,
                w.ward_number, w.ward_name, w.cleanliness_status, w.councillor_name, w.councillor_phone,
                w.sanitation_inspector_name, w.sanitation_inspector_phone, w.helpline_number, w.contact_source
         FROM Wards w
         JOIN Cities c ON c.id = w.city_id
         ${scopeFilterWhere}
         ORDER BY CASE w.cleanliness_status WHEN 'Critical' THEN 1 WHEN 'Moderate' THEN 2 ELSE 3 END, c.name ASC
         LIMIT 20`
      )
      .all(...scopeParams);

    const factories = db
      .prepare(
        `SELECT f.name, s.name as state_name, c.name as city_name, f.industry_type, f.daily_waste_tons, f.environmental_risk, f.data_origin
         FROM Factories f
         JOIN States s ON s.id = f.state_id
         JOIN Cities c ON c.id = f.city_id
         ${scopeFilterWhere}
         ORDER BY f.daily_waste_tons DESC
         LIMIT 10`
      )
      .all(...scopeParams);

    const collections = db
      .prepare(
        `SELECT c.name as city_name, c.state, gc.location_name, gc.status, gc.estimated_qty_tons, gc.vehicle_number
         FROM Garbage_Collections gc
         JOIN Cities c ON c.id = gc.city_id
         ${scopeFilterWhere}
         ORDER BY CASE gc.status WHEN 'Overdue' THEN 1 WHEN 'Pending' THEN 2 ELSE 3 END
         LIMIT 15`
      )
      .all(...scopeParams);

    if (mode === 'demo') {
      const q = String(message).toLowerCase();
      let reply = '';
      if (q.includes('helpline') || q.includes('inspector') || q.includes('ward')) {
        reply =
          '[DEMO RESPONSE] Official ward-level sanitation inspector personal numbers are marked "Not Available" unless verified by an Administrator. Please use the verified National Swachhata Helpline 1969 or city-specific helplines (Patna: 155304, Delhi MCD: 155305, Mumbai BMC: 1916, Bengaluru BBMP: 1533, Chennai: 1913) available in the Municipal Directory.';
      } else if (q.includes('factory') || q.includes('industrial')) {
        const topF: any = factories[0];
        reply = `[DEMO RESPONSE] Highest reported/estimated industrial waste facility in current scope: ${topF?.name || 'Vatva GIDC'} (${topF?.city_name}, ${topF?.state_name}) at ${topF?.daily_waste_tons} tons/day (${topF?.data_origin}).`;
      } else if (q.includes('state') || q.includes('highest')) {
        const topS: any = stateRankings[0];
        reply = `[DEMO RESPONSE] Based on current SQLite telemetry, ${topS?.state_name || 'Delhi'} has ${topS?.critical_count ?? 2} critical hotspots and ${Number(topS?.total_sqm ?? 0).toLocaleString()} m² of mapped waste surface area.`;
      } else {
        reply = `[DEMO RESPONSE] Neuronex monitors all 28 States and 8 Union Territories (${roleScopeDescription}). Open the India Map or Municipal Directory to inspect wards, helplines, and collection vehicles.`;
      }
      res.json({ reply, modelUsed: 'Demo Predefined Response', isSimulated: true });
      return;
    }

    const systemContext = JSON.stringify({ stateRankings, wardDirectorySample, factories, collections }, null, 2);
    const result = await chatWithNeuronexAssistant({
      message: String(message).trim(),
      history: Array.isArray(history) ? history : [],
      systemContext,
      roleScopeDescription,
    });

    res.json({ reply: result.reply, modelUsed: result.modelUsed, isSimulated: false });
  } catch (err: any) {
    console.error('Assistant chat error:', err);
    res.status(500).json({ error: err?.message || 'Unable to reach Neuronex Gemini Assistant.' });
  }
});

// ================= ALERTS =================

app.get('/api/alerts', (_req, res) => {
  const alerts = db
    .prepare(
      `SELECT a.*, c.name as city_name, c.state as state_name
       FROM Alerts a
       JOIN Cities c ON c.id = a.city_id
       ORDER BY a.acknowledged ASC, a.created_at DESC, a.id DESC`
    )
    .all();
  res.json({ alerts });
});

app.patch('/api/alerts/:id/ack', requireRoles('National Administrator', 'State Administrator', 'Municipal Authority'), (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  db.prepare(`UPDATE Alerts SET acknowledged = 1, acknowledged_by = ? WHERE id = ?`).run(
    req.user?.name || 'Authority Officer',
    id
  );
  res.json({ acknowledged: true });
});

// ================= ANALYTICS =================

app.get('/api/analytics', (_req, res) => {
  const monthlyByCity = db
    .prepare(
      `SELECT h.*, c.name as city_name
       FROM Historical_Records h
       JOIN Cities c ON c.id = h.city_id
       ORDER BY h.recorded_date ASC, c.id ASC`
    )
    .all();

  const categoryDistribution = db
    .prepare(
      `SELECT category, COUNT(*) as count, ROUND(SUM(affected_area_sqm), 0) as total_sqm
       FROM Waste_Detections
       GROUP BY category
       ORDER BY total_sqm DESC`
    )
    .all();

  const citySummary = db
    .prepare(
      `SELECT c.name, c.state, c.area_sq_km,
              COUNT(d.id) as hotspots,
              ROUND(COALESCE(SUM(d.affected_area_sqm), 0) / 10000.0, 2) as affected_hectares,
              SUM(CASE WHEN d.risk_level = 'Critical' THEN 1 ELSE 0 END) as critical_count
       FROM Cities c
       LEFT JOIN Waste_Detections d ON d.city_id = c.id
       GROUP BY c.id
       ORDER BY affected_hectares DESC
       LIMIT 15`
    )
    .all();

  res.json({ monthlyByCity, categoryDistribution, citySummary });
});

// ================= REPORTS & AUTOMATIC MULTI-SCOPE REPORT GENERATION =================

app.get('/api/reports', (_req, res) => {
  const reports = db
    .prepare(
      `SELECT r.*, c.name as city_name, c.state as city_state
       FROM Reports r
       JOIN Cities c ON c.id = r.city_id
       ORDER BY r.created_at DESC, r.id DESC`
    )
    .all();
  res.json({ reports });
});

app.post('/api/reports/auto-generate', requireAuth, (req: AuthenticatedRequest, res) => {
  const { scopeType, stateId, cityId, wasteCategory, factoryId } = req.body ?? {};
  const scope = String(scopeType || 'Entire India');

  let title = `Automated Environmental Report — ${scope}`;
  let targetCityId = Number(cityId || 1);
  let targetStateId: number | null = stateId ? Number(stateId) : null;
  let coords = '22.5937° N, 78.9629° E (India Centroid)';
  let totalSqm = 0;
  let avgConf = 91.5;
  let riskLevel = 'Moderate';
  let category = wasteCategory && wasteCategory !== 'all' ? String(wasteCategory) : 'Multi-Category Solid & Plastic Waste';

  if (scope === 'Factory' && factoryId) {
    const f = db
      .prepare(`SELECT f.*, s.name as state_name, c.name as city_name FROM Factories f JOIN States s ON s.id = f.state_id JOIN Cities c ON c.id = f.city_id WHERE f.id = ?`)
      .get(Number(factoryId)) as any;
    if (f) {
      title = `Industrial Waste Compliance Report — ${f.name}`;
      targetCityId = f.city_id;
      targetStateId = f.state_id;
      coords = `${f.latitude.toFixed(4)}° N, ${f.longitude.toFixed(4)}° E`;
      totalSqm = f.area_sqm;
      riskLevel = f.environmental_risk === 'High' ? 'Critical' : f.environmental_risk;
      category = `${f.waste_category} (${f.daily_waste_tons} t/day · ${f.data_origin})`;
    }
  } else if (scope === 'State' && stateId) {
    const s = db.prepare(`SELECT * FROM States WHERE id = ?`).get(Number(stateId)) as any;
    const stats = db
      .prepare(
        `SELECT COUNT(d.id) as cnt, COALESCE(SUM(d.affected_area_sqm), 0) as sqm,
                SUM(CASE WHEN d.risk_level = 'Critical' THEN 1 ELSE 0 END) as crit,
                AVG(d.confidence_score) as conf, MIN(c.id) as first_city
         FROM Cities c LEFT JOIN Waste_Detections d ON d.city_id = c.id WHERE c.state_id = ?`
      )
      .get(Number(stateId)) as any;
    if (s) {
      title = `State Environmental Intelligence Report — ${s.name}`;
      targetCityId = stats?.first_city || targetCityId;
      targetStateId = s.id;
      coords = `${s.latitude.toFixed(4)}° N, ${s.longitude.toFixed(4)}° E`;
      totalSqm = Number(stats?.sqm || 0);
      avgConf = Number((stats?.conf || 90).toFixed(1));
      riskLevel = (stats?.crit || 0) > 0 ? 'Critical' : 'Moderate';
    }
  } else if (scope === 'City' && cityId) {
    const c = db.prepare(`SELECT * FROM Cities WHERE id = ?`).get(Number(cityId)) as any;
    const stats = db
      .prepare(
        `SELECT COUNT(*) as cnt, COALESCE(SUM(affected_area_sqm), 0) as sqm,
                SUM(CASE WHEN risk_level = 'Critical' THEN 1 ELSE 0 END) as crit,
                AVG(confidence_score) as conf
         FROM Waste_Detections WHERE city_id = ?`
      )
      .get(Number(cityId)) as any;
    if (c) {
      title = `Municipal Environmental Audit — ${c.name}, ${c.state}`;
      targetCityId = c.id;
      targetStateId = c.state_id;
      coords = `${c.latitude.toFixed(4)}° N, ${c.longitude.toFixed(4)}° E`;
      totalSqm = Number(stats?.sqm || 0);
      avgConf = Number((stats?.conf || 91).toFixed(1));
      riskLevel = (stats?.crit || 0) > 0 ? 'Critical' : 'Moderate';
    }
  } else {
    const nat = db
      .prepare(
        `SELECT COUNT(*) as cnt, COALESCE(SUM(affected_area_sqm), 0) as sqm, AVG(confidence_score) as conf
         FROM Waste_Detections`
      )
      .get() as any;
    totalSqm = Number(nat?.sqm || 0);
    avgConf = Number((nat?.conf || 91).toFixed(1));
    riskLevel = 'Critical';
  }

  const colStats = db
    .prepare(
      `SELECT COUNT(*) as total,
              SUM(CASE WHEN status = 'Collected' THEN 1 ELSE 0 END) as collected,
              SUM(CASE WHEN status = 'Overdue' THEN 1 ELSE 0 END) as overdue
       FROM Garbage_Collections`
    )
    .get() as any;

  const suggestedAction = `[Measured & Demo Telemetry Summary] Scope: ${scope}. Total mapped surface area: ${Math.round(
    totalSqm
  ).toLocaleString()} m². Collection operations logged: ${colStats?.collected ?? 0} collected / ${
    colStats?.overdue ?? 0
  } overdue out of ${
    colStats?.total ?? 0
  }. Recommended action: Prioritize vehicle dispatch to overdue critical wards, enforce industrial effluent/sludge TSDF compliance, and verify ward sanitation schedules.`;

  const insert = db
    .prepare(
      `INSERT INTO Reports (
         city_id, state_id, scope_type, title, waste_category, risk_level,
         coordinates, ai_confidence, affected_area_sqm, suggested_action, created_by
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      targetCityId,
      targetStateId,
      scope,
      title,
      category,
      riskLevel,
      coords,
      avgConf,
      totalSqm,
      suggestedAction,
      req.user?.id ?? null
    );

  const report = db
    .prepare(`SELECT r.*, c.name as city_name, c.state as city_state FROM Reports r JOIN Cities c ON c.id = r.city_id WHERE r.id = ?`)
    .get(Number(insert.lastInsertRowid));
  res.status(201).json({ report });
});

app.post('/api/reports', requireAuth, (req: AuthenticatedRequest, res) => {
  const {
    cityId,
    detectionId,
    title,
    wasteCategory,
    riskLevel,
    coordinates,
    aiConfidence,
    affectedAreaSqm,
    suggestedAction,
    evidenceImageUrl,
  } = req.body ?? {};

  if (!cityId || !title || !wasteCategory || !riskLevel || !coordinates || !suggestedAction) {
    res.status(400).json({ error: 'All report metadata fields are required.' });
    return;
  }

  const result = db
    .prepare(
      `INSERT INTO Reports (
         city_id, detection_id, title, waste_category, risk_level,
         coordinates, ai_confidence, affected_area_sqm, suggested_action, evidence_image_url, created_by
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      Number(cityId),
      detectionId ? Number(detectionId) : null,
      String(title).trim(),
      String(wasteCategory),
      String(riskLevel),
      String(coordinates).trim(),
      Number(aiConfidence || 90),
      Number(affectedAreaSqm || 5000),
      String(suggestedAction).trim(),
      evidenceImageUrl ? String(evidenceImageUrl) : null,
      req.user?.id ?? null
    );

  const report = db
    .prepare(
      `SELECT r.*, c.name as city_name, c.state as city_state
       FROM Reports r
       JOIN Cities c ON c.id = r.city_id
       WHERE r.id = ?`
    )
    .get(Number(result.lastInsertRowid));

  res.status(201).json({ report });
});

app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (err) {
    res.status(400).json({ error: err.message || 'Bad request.' });
    return;
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Neuronex Pan-India Platform running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
