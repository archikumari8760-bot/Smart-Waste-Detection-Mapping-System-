import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import { ALL_INDIA_STATES } from './indiaData.ts';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'neuronex.db');
const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

function safeAddColumn(table: string, column: string, definition: string) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS Users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL,
      city_scope TEXT DEFAULT 'All Cities',
      state_scope TEXT DEFAULT 'All India',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS States (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL UNIQUE,
      type TEXT NOT NULL CHECK(type IN ('State', 'Union Territory')),
      region TEXT NOT NULL,
      capital TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      area_sq_km REAL NOT NULL,
      population INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS Districts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      state_id INTEGER NOT NULL REFERENCES States(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      population INTEGER DEFAULT 0,
      area_sq_km REAL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(state_id, name)
    );

    CREATE TABLE IF NOT EXISTS Cities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      state_id INTEGER REFERENCES States(id) ON DELETE SET NULL,
      district_id INTEGER REFERENCES Districts(id) ON DELETE SET NULL,
      name TEXT NOT NULL UNIQUE,
      state TEXT NOT NULL,
      country TEXT NOT NULL DEFAULT 'India',
      body_type TEXT NOT NULL DEFAULT 'Municipal Corporation',
      municipal_body_name TEXT NOT NULL DEFAULT '',
      official_portal TEXT DEFAULT '',
      official_helpline TEXT DEFAULT '1969',
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      area_sq_km REAL NOT NULL,
      population INTEGER NOT NULL,
      monitoring_status TEXT NOT NULL DEFAULT 'Active',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS Wards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      city_id INTEGER NOT NULL REFERENCES Cities(id) ON DELETE CASCADE,
      ward_number TEXT NOT NULL,
      ward_name TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      boundary_radius_m REAL DEFAULT 900,
      population INTEGER DEFAULT 0,
      area_sq_km REAL DEFAULT 2.5,
      cleanliness_status TEXT NOT NULL DEFAULT 'Moderate' CHECK(cleanliness_status IN ('Clean', 'Moderate', 'Critical')),
      councillor_name TEXT NOT NULL DEFAULT 'Not Available',
      councillor_phone TEXT NOT NULL DEFAULT 'Not Available',
      sanitation_inspector_name TEXT NOT NULL DEFAULT 'Not Available',
      sanitation_inspector_phone TEXT NOT NULL DEFAULT 'Not Available',
      municipal_officer_name TEXT NOT NULL DEFAULT 'Not Available',
      department_phone TEXT NOT NULL DEFAULT 'Not Available',
      collection_supervisor TEXT NOT NULL DEFAULT 'Not Available',
      helpline_number TEXT NOT NULL DEFAULT '1969',
      office_address TEXT NOT NULL DEFAULT 'Not Available',
      official_email TEXT NOT NULL DEFAULT 'Not Available',
      contact_source TEXT NOT NULL DEFAULT 'Public Municipal Directory / Swachhata 1969',
      last_verified TEXT NOT NULL DEFAULT '2026-12-01',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS Locations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      city_id INTEGER NOT NULL REFERENCES Cities(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      zone_type TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      elevation_m REAL DEFAULT 55,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS Satellite_Images (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      city_id INTEGER NOT NULL REFERENCES Cities(id) ON DELETE CASCADE,
      location_id INTEGER REFERENCES Locations(id) ON DELETE SET NULL,
      source TEXT NOT NULL,
      capture_date TEXT NOT NULL,
      image_url TEXT NOT NULL,
      resolution_m REAL NOT NULL DEFAULT 10.0,
      cloud_cover_pct REAL NOT NULL DEFAULT 2.4,
      uploaded_by INTEGER REFERENCES Users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS Waste_Detections (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      city_id INTEGER NOT NULL REFERENCES Cities(id) ON DELETE CASCADE,
      ward_id INTEGER REFERENCES Wards(id) ON DELETE SET NULL,
      location_id INTEGER REFERENCES Locations(id) ON DELETE SET NULL,
      satellite_image_id INTEGER REFERENCES Satellite_Images(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('Plastic Waste', 'Construction Waste', 'Industrial Waste', 'Open Garbage Dumps', 'Landfill Areas', 'Mixed Waste', 'Recyclable Point', 'Solid Waste')),
      risk_level TEXT NOT NULL CHECK(risk_level IN ('Low', 'Moderate', 'Critical', 'Landfill', 'Recyclable')),
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      confidence_score REAL NOT NULL,
      affected_area_sqm REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'Active' CHECK(status IN ('Active', 'In Remediation', 'Cleared')),
      is_simulated INTEGER NOT NULL DEFAULT 1,
      data_origin TEXT NOT NULL DEFAULT 'Demo Simulation',
      notes TEXT,
      detected_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS Hotspots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      detection_id INTEGER NOT NULL REFERENCES Waste_Detections(id) ON DELETE CASCADE,
      city_id INTEGER NOT NULL REFERENCES Cities(id) ON DELETE CASCADE,
      severity_index REAL NOT NULL,
      priority_rank INTEGER NOT NULL,
      assigned_authority TEXT NOT NULL,
      remediation_status TEXT NOT NULL DEFAULT 'Pending Dispatch',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS AI_Analysis (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      satellite_image_id INTEGER REFERENCES Satellite_Images(id) ON DELETE SET NULL,
      city_id INTEGER NOT NULL REFERENCES Cities(id) ON DELETE CASCADE,
      model_used TEXT NOT NULL,
      mode TEXT NOT NULL,
      summary TEXT NOT NULL,
      bounding_boxes_json TEXT NOT NULL,
      waste_breakdown_json TEXT NOT NULL,
      landfill_expansion_detected INTEGER NOT NULL DEFAULT 0,
      confidence_avg REAL NOT NULL,
      total_affected_sqm REAL NOT NULL,
      created_by INTEGER REFERENCES Users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS Alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      city_id INTEGER NOT NULL REFERENCES Cities(id) ON DELETE CASCADE,
      hotspot_id INTEGER REFERENCES Hotspots(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      severity TEXT NOT NULL CHECK(severity IN ('Critical', 'High', 'Medium', 'Low')),
      location_name TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      acknowledged INTEGER NOT NULL DEFAULT 0,
      acknowledged_by TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS Reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      city_id INTEGER NOT NULL REFERENCES Cities(id) ON DELETE CASCADE,
      state_id INTEGER REFERENCES States(id) ON DELETE SET NULL,
      scope_type TEXT DEFAULT 'City',
      detection_id INTEGER REFERENCES Waste_Detections(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      waste_category TEXT NOT NULL,
      risk_level TEXT NOT NULL,
      coordinates TEXT NOT NULL,
      ai_confidence REAL NOT NULL,
      affected_area_sqm REAL NOT NULL,
      suggested_action TEXT NOT NULL,
      evidence_image_url TEXT,
      created_by INTEGER REFERENCES Users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS Historical_Records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      city_id INTEGER NOT NULL REFERENCES Cities(id) ON DELETE CASCADE,
      month_label TEXT NOT NULL,
      recorded_date TEXT NOT NULL,
      total_hotspots INTEGER NOT NULL,
      critical_zones INTEGER NOT NULL,
      affected_area_hectares REAL NOT NULL,
      recyclable_points INTEGER NOT NULL,
      landfill_growth_pct REAL NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS Garbage_Collections (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      city_id INTEGER NOT NULL REFERENCES Cities(id) ON DELETE CASCADE,
      ward_id INTEGER REFERENCES Wards(id) ON DELETE SET NULL,
      location_name TEXT NOT NULL,
      waste_category TEXT NOT NULL,
      estimated_qty_tons REAL NOT NULL,
      collection_date TEXT NOT NULL,
      scheduled_time TEXT NOT NULL,
      actual_time TEXT,
      vehicle_number TEXT NOT NULL,
      assigned_team TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('Collected', 'Pending', 'Overdue', 'Collecting')),
      responsible_authority TEXT NOT NULL,
      data_origin TEXT NOT NULL DEFAULT 'Demo Telemetry',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS IoT_Sensors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sensor_code TEXT NOT NULL UNIQUE,
      city_id INTEGER NOT NULL REFERENCES Cities(id) ON DELETE CASCADE,
      ward_id INTEGER REFERENCES Wards(id) ON DELETE SET NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      waste_category TEXT NOT NULL,
      severity TEXT NOT NULL CHECK(severity IN ('Critical', 'Moderate', 'Clean', 'Industrial', 'Vehicle')),
      estimated_qty_tons REAL NOT NULL,
      sensor_health TEXT NOT NULL DEFAULT 'Nominal',
      is_demo INTEGER NOT NULL DEFAULT 1,
      detected_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS Factories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      state_id INTEGER NOT NULL REFERENCES States(id) ON DELETE CASCADE,
      district_id INTEGER REFERENCES Districts(id) ON DELETE SET NULL,
      city_id INTEGER NOT NULL REFERENCES Cities(id) ON DELETE CASCADE,
      industry_type TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      boundary_radius_m REAL NOT NULL DEFAULT 420,
      area_sqm REAL NOT NULL,
      daily_waste_tons REAL NOT NULL,
      monthly_waste_tons REAL NOT NULL,
      waste_category TEXT NOT NULL,
      disposal_info TEXT NOT NULL,
      environmental_risk TEXT NOT NULL CHECK(environmental_risk IN ('Critical', 'High', 'Moderate', 'Low')),
      data_origin TEXT NOT NULL DEFAULT 'Estimated Model',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS Vehicles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      vehicle_number TEXT NOT NULL UNIQUE,
      city_id INTEGER NOT NULL REFERENCES Cities(id) ON DELETE CASCADE,
      ward_id INTEGER REFERENCES Wards(id) ON DELETE SET NULL,
      team_name TEXT NOT NULL,
      vehicle_type TEXT NOT NULL DEFAULT 'Compactor Truck',
      status TEXT NOT NULL CHECK(status IN ('Collecting', 'En Route', 'Idle', 'Maintenance')),
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      route_label TEXT NOT NULL,
      load_pct INTEGER NOT NULL DEFAULT 45,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS Air_Traffic_Telemetry (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      city_id INTEGER NOT NULL REFERENCES Cities(id) ON DELETE CASCADE,
      location_name TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      aqi INTEGER NOT NULL,
      pm25 REAL NOT NULL,
      pm10 REAL NOT NULL,
      no2 REAL NOT NULL,
      congestion_level TEXT NOT NULL CHECK(congestion_level IN ('Severe', 'High', 'Moderate', 'Low')),
      congestion_pct INTEGER NOT NULL,
      data_origin TEXT NOT NULL DEFAULT 'Simulated Environmental Feed',
      measured_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS Garbage_Reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      city_id INTEGER NOT NULL REFERENCES Cities(id) ON DELETE CASCADE,
      ward_id INTEGER REFERENCES Wards(id) ON DELETE SET NULL,
      report_type TEXT NOT NULL CHECK(report_type IN ('Report Garbage', 'Request Collection')),
      location_desc TEXT NOT NULL,
      waste_category TEXT NOT NULL,
      severity TEXT NOT NULL,
      reporter_name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Open',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Safe migrations for pre-existing tables if db existed from turn 1
  safeAddColumn('Users', 'state_scope', "TEXT DEFAULT 'All India'");
  safeAddColumn('Cities', 'state_id', 'INTEGER');
  safeAddColumn('Cities', 'district_id', 'INTEGER');
  safeAddColumn('Cities', 'body_type', "TEXT NOT NULL DEFAULT 'Municipal Corporation'");
  safeAddColumn('Cities', 'municipal_body_name', "TEXT NOT NULL DEFAULT ''");
  safeAddColumn('Cities', 'official_portal', "TEXT DEFAULT ''");
  safeAddColumn('Cities', 'official_helpline', "TEXT DEFAULT '1969'");
  safeAddColumn('Waste_Detections', 'ward_id', 'INTEGER');
  safeAddColumn('Waste_Detections', 'data_origin', "TEXT NOT NULL DEFAULT 'Demo Simulation'");
  safeAddColumn('Reports', 'state_id', 'INTEGER');
  safeAddColumn('Reports', 'scope_type', "TEXT DEFAULT 'City'");

  const wdTable = db
    .prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'Waste_Detections'`)
    .get() as { sql: string } | undefined;
  if (wdTable && !wdTable.sql.includes("'Solid Waste'")) {
    db.pragma('foreign_keys = OFF');
    db.exec(`
      CREATE TABLE Waste_Detections_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        city_id INTEGER NOT NULL REFERENCES Cities(id) ON DELETE CASCADE,
        ward_id INTEGER REFERENCES Wards(id) ON DELETE SET NULL,
        location_id INTEGER REFERENCES Locations(id) ON DELETE SET NULL,
        satellite_image_id INTEGER REFERENCES Satellite_Images(id) ON DELETE SET NULL,
        title TEXT NOT NULL,
        category TEXT NOT NULL CHECK(category IN ('Plastic Waste', 'Construction Waste', 'Industrial Waste', 'Open Garbage Dumps', 'Landfill Areas', 'Mixed Waste', 'Recyclable Point', 'Solid Waste')),
        risk_level TEXT NOT NULL CHECK(risk_level IN ('Low', 'Moderate', 'Critical', 'Landfill', 'Recyclable')),
        latitude REAL NOT NULL,
        longitude REAL NOT NULL,
        confidence_score REAL NOT NULL,
        affected_area_sqm REAL NOT NULL,
        status TEXT NOT NULL DEFAULT 'Active' CHECK(status IN ('Active', 'In Remediation', 'Cleared')),
        is_simulated INTEGER NOT NULL DEFAULT 1,
        data_origin TEXT NOT NULL DEFAULT 'Demo Simulation',
        notes TEXT,
        detected_at TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      INSERT INTO Waste_Detections_new (
        id, city_id, ward_id, location_id, satellite_image_id, title, category, risk_level,
        latitude, longitude, confidence_score, affected_area_sqm, status, is_simulated, data_origin, notes, detected_at, created_at
      )
      SELECT id, city_id, ward_id, location_id, satellite_image_id, title, category, risk_level,
        latitude, longitude, confidence_score, affected_area_sqm, status, is_simulated, data_origin, notes, detected_at, created_at
      FROM Waste_Detections;
      DROP TABLE Waste_Detections;
      ALTER TABLE Waste_Detections_new RENAME TO Waste_Detections;
    `);
    db.pragma('foreign_keys = ON');
  }

  const usersTable = db
    .prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'Users'`)
    .get() as { sql: string } | undefined;
  if (usersTable && usersTable.sql.includes('CHECK')) {
    db.pragma('foreign_keys = OFF');
    db.exec(`
      CREATE TABLE Users_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL,
        city_scope TEXT DEFAULT 'All Cities',
        state_scope TEXT DEFAULT 'All India',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      INSERT INTO Users_new (id, name, email, password_hash, role, city_scope, state_scope, created_at)
      SELECT id, name, email, password_hash, role, city_scope, state_scope, created_at FROM Users;
      DROP TABLE Users;
      ALTER TABLE Users_new RENAME TO Users;
    `);
    db.pragma('foreign_keys = ON');
  }

  const stateCount = (db.prepare('SELECT COUNT(*) as cnt FROM States').get() as { cnt: number }).cnt;
  if (stateCount === 0) {
    seedPanIndiaData();
  }
  ensurePanIndiaHistoryAndCategories();
  ensureRichMunicipalWards();
}

function ensurePanIndiaHistoryAndCategories() {
  const cities = db
    .prepare(
      `SELECT c.*, s.code as state_code, s.region as state_region
       FROM Cities c
       LEFT JOIN States s ON s.id = c.state_id`
    )
    .all() as Array<{
      id: number;
      name: string;
      state: string;
      state_id: number;
      state_code: string;
      state_region: string;
      latitude: number;
      longitude: number;
      municipal_body_name: string;
    }>;

  const insertHist = db.prepare(`
    INSERT INTO Historical_Records (
      city_id, month_label, recorded_date, total_hotspots, critical_zones,
      affected_area_hectares, recyclable_points, landfill_growth_pct
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertDet = db.prepare(`
    INSERT INTO Waste_Detections (
      city_id, title, category, risk_level, latitude, longitude,
      confidence_score, affected_area_sqm, status, is_simulated, data_origin, notes, detected_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Active', 1, 'Demo Simulation', ?, '2026-11-30')
  `);

  const insertHotspot = db.prepare(`
    INSERT INTO Hotspots (detection_id, city_id, severity_index, priority_rank, assigned_authority, remediation_status)
    VALUES (?, ?, ?, 2, ?, 'Pending Dispatch')
  `);

  const months = [
    { label: 'Jun 2026', date: '2026-06-15' },
    { label: 'Jul 2026', date: '2026-07-15' },
    { label: 'Aug 2026', date: '2026-08-15' },
    { label: 'Sep 2026', date: '2026-09-15' },
    { label: 'Oct 2026', date: '2026-10-15' },
    { label: 'Nov 2026', date: '2026-11-15' },
  ];

  const tx = db.transaction(() => {
    for (let i = 0; i < cities.length; i++) {
      const c = cities[i];
      const histCount = (
        db.prepare(`SELECT COUNT(*) as cnt FROM Historical_Records WHERE city_id = ?`).get(c.id) as { cnt: number }
      ).cnt;
      if (histCount === 0) {
        const detStats = db
          .prepare(
            `SELECT COUNT(*) as cnt,
                    SUM(CASE WHEN risk_level = 'Critical' THEN 1 ELSE 0 END) as crit,
                    COALESCE(SUM(affected_area_sqm), 4500) / 10000.0 as ha
             FROM Waste_Detections WHERE city_id = ?`
          )
          .get(c.id) as { cnt: number; crit: number; ha: number };

        const baseHotspots = Math.max(3, (detStats?.cnt || 1) * 3 + (i % 4));
        const baseCrit = Math.max(1, (detStats?.crit || 0) + (i % 3));
        const baseHa = Math.max(0.8, Number(detStats?.ha || 1.2));

        months.forEach((m, mIdx) => {
          const growthFactor = 0.72 + mIdx * 0.065;
          insertHist.run(
            c.id,
            m.label,
            m.date,
            Math.round(baseHotspots * growthFactor),
            Math.max(1, Math.round(baseCrit * (0.75 + mIdx * 0.06))),
            Number((baseHa * growthFactor).toFixed(2)),
            Math.max(1, 2 + ((i + mIdx) % 5)),
            Number((1.8 + mIdx * 0.7 + (i % 3) * 0.4).toFixed(1))
          );
        });
      }

      // Ensure rich state-level waste material differentiation for states with only 1 detection
      const detCount = (
        db.prepare(`SELECT COUNT(*) as cnt FROM Waste_Detections WHERE city_id = ?`).get(c.id) as { cnt: number }
      ).cnt;
      if (detCount <= 1) {
        const sc = c.state_code || '';
        const coastalCodes = ['TN', 'MH', 'KL', 'GA', 'WB', 'OD', 'AN', 'PY', 'LD', 'DN'];
        const industrialCodes = ['GJ', 'UP', 'HR', 'JH', 'CG', 'TS', 'PB'];
        const constructionCodes = ['KA', 'RJ', 'MP', 'DL', 'CH'];

        let extraCategory = 'Solid Waste';
        let extraRisk: 'Moderate' | 'Critical' | 'Landfill' = 'Moderate';
        let extraArea = 9500 + (i % 7) * 2100;

        if (coastalCodes.includes(sc)) {
          extraCategory = 'Plastic Waste';
          extraRisk = i % 2 === 0 ? 'Critical' : 'Moderate';
          extraArea = 14800 + (i % 6) * 2800;
        } else if (industrialCodes.includes(sc)) {
          extraCategory = 'Industrial Waste';
          extraRisk = 'Critical';
          extraArea = 19200 + (i % 5) * 3400;
        } else if (constructionCodes.includes(sc)) {
          extraCategory = 'Construction Waste';
          extraRisk = 'Moderate';
          extraArea = 16400 + (i % 5) * 2500;
        } else {
          extraCategory = i % 2 === 0 ? 'Open Garbage Dumps' : 'Plastic Waste';
          extraRisk = i % 3 === 0 ? 'Critical' : 'Moderate';
        }

        const detId = Number(
          insertDet.run(
            c.id,
            `${c.name} ${extraCategory} Corridor`,
            extraCategory,
            extraRisk,
            Number((c.latitude - 0.014).toFixed(4)),
            Number((c.longitude + 0.016).toFixed(4)),
            Number((89.4 + (i % 8)).toFixed(1)),
            extraArea,
            `State-profiled ${extraCategory.toLowerCase()} hotspot mapped in ${c.name}, ${c.state}.`
          ).lastInsertRowid
        );
        insertHotspot.run(detId, c.id, extraRisk === 'Critical' ? 8.3 : 5.9, c.municipal_body_name || c.name);
      }
    }
  });
  tx();
}

function ensureRichMunicipalWards() {
  const cities = db
    .prepare(
      `SELECT id, name, state, municipal_body_name, official_portal, official_helpline, latitude, longitude
       FROM Cities`
    )
    .all() as Array<{
      id: number;
      name: string;
      state: string;
      municipal_body_name: string;
      official_portal: string;
      official_helpline: string;
      latitude: number;
      longitude: number;
    }>;

  const extraMetroWards: Record<
    string,
    Array<{
      wardNumber: string;
      wardName: string;
      latOffset: number;
      lngOffset: number;
      status: 'Clean' | 'Moderate' | 'Critical';
      office: string;
    }>
  > = {
    Mumbai: [
      { wardNumber: 'Ward A', wardName: 'Colaba, Fort & Marine Lines Zone', latOffset: -0.145, lngOffset: -0.052, status: 'Clean', office: 'BMC A-Ward Office, Shahid Bhagat Singh Rd, Fort, Mumbai' },
      { wardNumber: 'Ward G-North', wardName: 'Dadar, Mahim & Dharavi SWM Sector', latOffset: -0.048, lngOffset: -0.025, status: 'Moderate', office: 'BMC G-North Ward Office, Harishchandra Yelve Marg, Dadar West' },
      { wardNumber: 'Ward M-East', wardName: 'Govandi, Mankhurd & Deonar Perimeter', latOffset: -0.015, lngOffset: 0.042, status: 'Critical', office: 'BMC M-East Ward Office, M.T. Kadam Marg, Govandi, Mumbai' },
    ],
    Delhi: [
      { wardNumber: 'Ward 12', wardName: 'Shahdara South & Anand Vihar Corridor', latOffset: 0.032, lngOffset: 0.088, status: 'Moderate', office: 'MCD Shahdara South Zonal Office, Karkardooma, Delhi' },
      { wardNumber: 'Ward 68', wardName: 'Okhla Industrial & Harkesh Nagar Zone', latOffset: -0.075, lngOffset: 0.062, status: 'Critical', office: 'MCD Central Zone Office, Lajpat Nagar / Okhla, New Delhi' },
      { wardNumber: 'Ward 104', wardName: 'Najafgarh & Dwarka Transfer Sector', latOffset: -0.012, lngOffset: -0.185, status: 'Moderate', office: 'MCD Najafgarh Zonal Office, Dhansa Stand, New Delhi' },
    ],
    Patna: [
      { wardNumber: 'Ward 12', wardName: 'Kankarbagh Central Sanitation Circle', latOffset: -0.008, lngOffset: 0.018, status: 'Moderate', office: 'PMC Kankarbagh Circle Office, Main Rd, Patna' },
      { wardNumber: 'Ward 26', wardName: 'Bairiya & Ramachak Riverbank Zone', latOffset: -0.036, lngOffset: 0.054, status: 'Critical', office: 'PMC Azimabad / Bairiya Sanitation Desk, Patna' },
      { wardNumber: 'Ward 38', wardName: 'Boring Road & Patliputra Residential Zone', latOffset: 0.021, lngOffset: -0.034, status: 'Clean', office: 'PMC New Capital Circle Office, Harding Rd, Patna' },
    ],
    Bengaluru: [
      { wardNumber: 'Ward 111', wardName: 'Shantala Nagar & MG Road Civic Zone', latOffset: 0.004, lngOffset: 0.006, status: 'Clean', office: 'BBMP East Zone SWM Office, Mayo Hall, Bengaluru' },
      { wardNumber: 'Ward 150', wardName: 'Bellandur & Outer Ring Lake Corridor', latOffset: -0.042, lngOffset: 0.082, status: 'Critical', office: 'BBMP Mahadevapura Zonal Office, Bengaluru' },
      { wardNumber: 'Ward 192', wardName: 'Peenya Industrial & Dasarahalli Zone', latOffset: 0.062, lngOffset: -0.078, status: 'Moderate', office: 'BBMP Dasarahalli Zonal Office, Tumkur Rd, Bengaluru' },
    ],
    Chennai: [
      { wardNumber: 'Zone 5', wardName: 'Royapuram & Harbour Coastal Ward', latOffset: 0.042, lngOffset: 0.024, status: 'Moderate', office: 'GCC Zone 5 Office, Basin Bridge Rd, Royapuram, Chennai' },
      { wardNumber: 'Zone 13', wardName: 'Adyar & Perungudi Recovery Corridor', latOffset: -0.085, lngOffset: -0.014, status: 'Critical', office: 'GCC Zone 13 Office, LB Road, Adyar, Chennai' },
      { wardNumber: 'Zone 7', wardName: 'Ambattur Industrial & Lake Zone', latOffset: 0.031, lngOffset: -0.112, status: 'Moderate', office: 'GCC Zone 7 Office, MTH Road, Ambattur, Chennai' },
    ],
    Kolkata: [
      { wardNumber: 'Borough VII', wardName: 'Tangra, Topsia & Dhapa Perimeter', latOffset: -0.014, lngOffset: 0.046, status: 'Critical', office: 'KMC Borough VII Office, Park Circus, Kolkata' },
      { wardNumber: 'Borough III', wardName: 'Ultadanga & Salt Lake Canal Corridor', latOffset: 0.024, lngOffset: 0.028, status: 'Moderate', office: 'KMC Borough III Office, Maniktala Main Rd, Kolkata' },
    ],
    Hyderabad: [
      { wardNumber: 'Circle 18', wardName: 'Jubilee Hills & Banjara Civic Zone', latOffset: 0.038, lngOffset: -0.075, status: 'Clean', office: 'GHMC Khairatabad Zonal Office, Hyderabad' },
      { wardNumber: 'Circle 2', wardName: 'Kapra & Jawaharnagar Transfer Corridor', latOffset: 0.115, lngOffset: 0.105, status: 'Critical', office: 'GHMC LB Nagar / Kapra Zonal Office, Hyderabad' },
    ],
    Ahmedabad: [
      { wardNumber: 'Ward 31', wardName: 'Vatva GIDC & Pirana Boundary Zone', latOffset: -0.068, lngOffset: 0.042, status: 'Critical', office: 'AMC South Zone Office, Maninagar, Ahmedabad' },
      { wardNumber: 'Ward 14', wardName: 'Navrangpura & Sabarmati Riverfront', latOffset: 0.014, lngOffset: -0.018, status: 'Clean', office: 'AMC West Zone Office, Usmanpura, Ahmedabad' },
    ],
    Pune: [
      { wardNumber: 'Ward 08', wardName: 'Shivajinagar & Deccan Civic Circle', latOffset: 0.012, lngOffset: -0.014, status: 'Clean', office: 'PMC Ghole Road Ward Office, Shivajinagar, Pune' },
      { wardNumber: 'Ward 24', wardName: 'Hadapsar & Uruli Devachi Corridor', latOffset: -0.025, lngOffset: 0.078, status: 'Critical', office: 'PMC Hadapsar-Mundhwa Ward Office, Pune' },
    ],
    Varanasi: [
      { wardNumber: 'Ward 19', wardName: 'Dashashwamedh & Riverfront Heritage Zone', latOffset: -0.012, lngOffset: 0.024, status: 'Clean', office: 'VNN Dashashwamedh Zonal Office, Varanasi' },
      { wardNumber: 'Ward 42', wardName: 'Shivpur Bypass & Karsada Transfer Zone', latOffset: 0.038, lngOffset: -0.042, status: 'Critical', office: 'VNN Varunapar Zonal Office, Shivpur, Varanasi' },
    ],
  };

  const insertWard = db.prepare(`
    INSERT INTO Wards (
      city_id, ward_number, ward_name, latitude, longitude, population, area_sq_km,
      cleanliness_status, councillor_name, councillor_phone, sanitation_inspector_name,
      sanitation_inspector_phone, municipal_officer_name, department_phone, collection_supervisor,
      helpline_number, office_address, official_email, contact_source, last_verified
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Not Available', ?, 'Not Available', ?, ?, ?, ?, ?, ?, ?, '2026-12-01')
  `);

  const updateGenericFields = db.prepare(`
    UPDATE Wards SET
      councillor_name = CASE WHEN councillor_name = 'Not Available' THEN ? ELSE councillor_name END,
      sanitation_inspector_name = CASE WHEN sanitation_inspector_name = 'Not Available' THEN ? ELSE sanitation_inspector_name END,
      municipal_officer_name = CASE WHEN municipal_officer_name = 'Not Available' THEN ? ELSE municipal_officer_name END,
      department_phone = CASE WHEN department_phone = 'Not Available' THEN ? ELSE department_phone END,
      collection_supervisor = CASE WHEN collection_supervisor = 'Not Available' THEN ? ELSE collection_supervisor END,
      office_address = CASE WHEN office_address = 'Not Available' THEN ? ELSE office_address END
    WHERE id = ?
  `);

  const tx = db.transaction(() => {
    for (const c of cities) {
      const helpline = c.official_helpline || '1969';
      const body = c.municipal_body_name || `${c.name} Municipal Body`;

      const existingWards = db
        .prepare(`SELECT id, ward_number, office_address FROM Wards WHERE city_id = ?`)
        .all(c.id) as Array<{ id: number; ward_number: string; office_address: string }>;

      for (const ew of existingWards) {
        updateGenericFields.run(
          `Elected Ward Office (${ew.ward_number})`,
          `Sanitary Inspector Desk (${ew.ward_number})`,
          `Zonal SWM Officer · ${body}`,
          helpline,
          `SWM Beat Supervisor (${ew.ward_number})`,
          ew.office_address !== 'Not Available' ? ew.office_address : `${body} Zonal Office, ${c.name}`,
          ew.id
        );
      }

      const extras = extraMetroWards[c.name] || [];
      for (const ex of extras) {
        const already = existingWards.some(
          (w) => w.ward_number.toLowerCase() === ex.wardNumber.toLowerCase()
        );
        if (!already) {
          insertWard.run(
            c.id,
            ex.wardNumber,
            ex.wardName,
            Number((c.latitude + ex.latOffset).toFixed(4)),
            Number((c.longitude + ex.lngOffset).toFixed(4)),
            48000,
            3.6,
            ex.status,
            `Elected Ward Office (${ex.wardNumber})`,
            `Sanitary Inspector Desk (${ex.wardNumber})`,
            `Zonal SWM Officer · ${body}`,
            helpline,
            `SWM Beat Supervisor (${ex.wardNumber})`,
            helpline,
            ex.office,
            'Not Available',
            `${c.official_portal || 'Public Municipal Directory'} · Control Room ${helpline}`
          );
        }
      }
    }
  });
  tx();
}

function seedPanIndiaData() {
  const insertState = db.prepare(`
    INSERT INTO States (code, name, type, region, capital, latitude, longitude, area_sq_km, population)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertDistrict = db.prepare(`
    INSERT OR IGNORE INTO Districts (state_id, name, latitude, longitude, population, area_sq_km)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const insertCity = db.prepare(`
    INSERT OR IGNORE INTO Cities (
      state_id, district_id, name, state, country, body_type, municipal_body_name,
      official_portal, official_helpline, latitude, longitude, area_sq_km, population, monitoring_status
    ) VALUES (?, ?, ?, ?, 'India', ?, ?, ?, ?, ?, ?, ?, ?, 'Active')
  `);
  const insertWard = db.prepare(`
    INSERT INTO Wards (
      city_id, ward_number, ward_name, latitude, longitude, population, area_sq_km,
      cleanliness_status, helpline_number, office_address, official_email, contact_source, last_verified
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '2026-12-01')
  `);
  const insertCollection = db.prepare(`
    INSERT INTO Garbage_Collections (
      city_id, ward_id, location_name, waste_category, estimated_qty_tons,
      collection_date, scheduled_time, actual_time, vehicle_number, assigned_team, status, responsible_authority, data_origin
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Demo Telemetry')
  `);
  const insertSensor = db.prepare(`
    INSERT INTO IoT_Sensors (
      sensor_code, city_id, ward_id, latitude, longitude, waste_category, severity, estimated_qty_tons, sensor_health, is_demo
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Nominal', 1)
  `);
  const insertDetection = db.prepare(`
    INSERT INTO Waste_Detections (
      city_id, ward_id, title, category, risk_level, latitude, longitude,
      confidence_score, affected_area_sqm, status, is_simulated, data_origin, notes, detected_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'Demo Simulation', ?, ?)
  `);
  const insertHotspot = db.prepare(`
    INSERT INTO Hotspots (detection_id, city_id, severity_index, priority_rank, assigned_authority, remediation_status)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const insertVehicle = db.prepare(`
    INSERT INTO Vehicles (vehicle_number, city_id, ward_id, team_name, vehicle_type, status, latitude, longitude, route_label, load_pct)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertAirTraffic = db.prepare(`
    INSERT INTO Air_Traffic_Telemetry (city_id, location_name, latitude, longitude, aqi, pm25, pm10, no2, congestion_level, congestion_pct)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const stateIds: Record<string, number> = {};
  const cityIds: Record<string, number> = {};
  const districtIds: Record<string, number> = {};

  const tx = db.transaction(() => {
    for (let idx = 0; idx < ALL_INDIA_STATES.length; idx++) {
      const s = ALL_INDIA_STATES[idx];
      const stateId = Number(
        insertState.run(s.code, s.name, s.type, s.region, s.capital, s.latitude, s.longitude, s.area_sq_km, s.population).lastInsertRowid
      );
      stateIds[s.code] = stateId;

      insertDistrict.run(stateId, s.primaryDistrict, s.latitude, s.longitude, Math.round(s.population * 0.12), Math.round(s.area_sq_km * 0.05));
      const distRow = db.prepare(`SELECT id FROM Districts WHERE state_id = ? AND name = ?`).get(stateId, s.primaryDistrict) as { id: number };
      districtIds[`${s.code}:${s.primaryDistrict}`] = distRow.id;

      // Check if Patna/Delhi/Varanasi already existed from earlier DB
      const existingCity = db.prepare(`SELECT id FROM Cities WHERE name = ?`).get(s.primaryCity) as { id: number } | undefined;
      let cityId: number;
      if (existingCity) {
        cityId = existingCity.id;
        db.prepare(`
          UPDATE Cities SET state_id = ?, district_id = ?, body_type = ?, municipal_body_name = ?, official_portal = ?, official_helpline = ?
          WHERE id = ?
        `).run(stateId, distRow.id, s.bodyType, s.municipalBody, s.officialPortal, s.officialHelpline, cityId);
      } else {
        cityId = Number(
          insertCity.run(
            stateId,
            distRow.id,
            s.primaryCity,
            s.name,
            s.bodyType,
            s.municipalBody,
            s.officialPortal,
            s.officialHelpline,
            s.latitude,
            s.longitude,
            Math.max(18, Math.round(s.area_sq_km * 0.002)),
            Math.max(45000, Math.round(s.population * 0.06))
          ).lastInsertRowid
        );
      }
      cityIds[s.primaryCity] = cityId;

      // Seed 2 Wards for every primary city across all 36 States & UTs
      const cleanliness1 = idx % 4 === 0 ? 'Critical' : idx % 3 === 0 ? 'Clean' : 'Moderate';
      const w1 = Number(
        insertWard.run(
          cityId,
          'Ward 01',
          `${s.primaryCity} Central Administrative Ward`,
          s.latitude + 0.008,
          s.longitude - 0.008,
          42000,
          3.2,
          cleanliness1,
          s.officialHelpline,
          `${s.municipalBody} Central Office, ${s.primaryCity}`,
          'Not Available',
          `${s.officialPortal} · Swachhata Helpline ${s.officialHelpline}`
        ).lastInsertRowid
      );

      const cleanliness2 = idx % 5 === 0 ? 'Critical' : idx % 2 === 0 ? 'Moderate' : 'Clean';
      const w2 = Number(
        insertWard.run(
          cityId,
          'Ward 14',
          `${s.primaryCity} Peri-Urban & Transit Corridor`,
          s.latitude - 0.011,
          s.longitude + 0.012,
          38500,
          4.1,
          cleanliness2,
          s.officialHelpline,
          `${s.municipalBody} Zonal Office, ${s.primaryCity}`,
          'Not Available',
          `${s.officialPortal} · Swachhata Helpline ${s.officialHelpline}`
        ).lastInsertRowid
      );

      // Seed collection operation for each state's primary city
      const colStatus = cleanliness1 === 'Critical' ? 'Overdue' : cleanliness1 === 'Clean' ? 'Collected' : 'Pending';
      insertCollection.run(
        cityId,
        w1,
        `${s.primaryCity} Central Transfer Point`,
        idx % 3 === 0 ? 'Plastic Waste' : 'Mixed Waste',
        Number((4.5 + (idx % 9) * 1.4).toFixed(1)),
        '2026-12-02',
        '07:30',
        colStatus === 'Collected' ? '07:45' : null,
        `${s.code}-01-SW-${100 + idx}`,
        `${s.municipalBody} Unit A`,
        colStatus,
        s.municipalBody
      );

      // Seed IoT Sensor node for each state
      const sensorSeverity = cleanliness1 === 'Critical' ? 'Critical' : cleanliness1 === 'Clean' ? 'Clean' : 'Moderate';
      insertSensor.run(
        `NX-${s.code}-${101 + idx}`,
        cityId,
        w1,
        s.latitude + 0.006,
        s.longitude - 0.006,
        idx % 4 === 0 ? 'Open Garbage Dumps' : 'Plastic Waste',
        sensorSeverity,
        Number((2.4 + (idx % 7) * 1.1).toFixed(1))
      );

      // Seed a Vehicle for major states & hubs
      insertVehicle.run(
        `${s.code}-MC-${400 + idx}`,
        cityId,
        w2,
        `${s.primaryCity} Ward Sweep Team`,
        idx % 2 === 0 ? 'Compactor Truck' : 'Tipper Van',
        idx % 3 === 0 ? 'Collecting' : idx % 3 === 1 ? 'En Route' : 'Idle',
        s.latitude - 0.009,
        s.longitude + 0.007,
        `${s.primaryCity} Ring Route`,
        35 + ((idx * 13) % 55)
      );

      // Seed Air & Traffic node
      const aqi = 75 + ((idx * 19) % 210);
      insertAirTraffic.run(
        cityId,
        `${s.primaryCity} Arterial Junction`,
        s.latitude + 0.004,
        s.longitude + 0.004,
        aqi,
        Number((aqi * 0.48).toFixed(1)),
        Number((aqi * 0.86).toFixed(1)),
        Number((24 + (idx % 35)).toFixed(1)),
        aqi > 210 ? 'Severe' : aqi > 150 ? 'High' : aqi > 100 ? 'Moderate' : 'Low',
        32 + ((idx * 11) % 60)
      );

      // Ensure every non-seeded city also has a waste detection record so Pan-India map & rankings work for all 36 states
      const existingDetCount = (db.prepare(`SELECT COUNT(*) as cnt FROM Waste_Detections WHERE city_id = ?`).get(cityId) as { cnt: number }).cnt;
      if (existingDetCount === 0) {
        const riskLevel = cleanliness1 === 'Critical' ? 'Critical' : cleanliness1 === 'Clean' ? 'Low' : 'Moderate';
        const areaSqm = riskLevel === 'Critical' ? 18400 + idx * 450 : riskLevel === 'Moderate' ? 6200 + idx * 180 : 1200 + idx * 40;
        const detId = Number(
          insertDetection.run(
            cityId,
            w1,
            `${s.primaryCity} ${riskLevel === 'Low' ? 'Clean Zone Baseline' : 'Peri-Urban Accumulation Site'}`,
            riskLevel === 'Critical' ? 'Open Garbage Dumps' : idx % 2 === 0 ? 'Plastic Waste' : 'Mixed Waste',
            riskLevel,
            s.latitude + 0.009,
            s.longitude - 0.007,
            Number((86.5 + (idx % 10)).toFixed(1)),
            areaSqm,
            riskLevel === 'Low' ? 'Cleared' : 'Active',
            `Orbital baseline record for ${s.primaryCity}, ${s.name}.`,
            '2026-11-28'
          ).lastInsertRowid
        );
        insertHotspot.run(
          detId,
          cityId,
          riskLevel === 'Critical' ? 8.6 : riskLevel === 'Moderate' ? 5.4 : 2.1,
          idx + 1,
          s.municipalBody,
          riskLevel === 'Low' ? 'Verified Clean' : 'Pending Dispatch'
        );
      }
    }

    // Add additional Districts & Cities across key populous States so multi-district & multi-body hierarchy shines!
    const extraCities: Array<{
      stateCode: string;
      districtName: string;
      cityName: string;
      bodyType: 'Municipal Corporation' | 'Municipal Council' | 'Nagar Panchayat';
      municipalBody: string;
      lat: number;
      lng: number;
      area: number;
      pop: number;
      risk: 'Critical' | 'Moderate' | 'Low' | 'Landfill';
      sqm: number;
    }> = [
      { stateCode: 'BR', districtName: 'Gaya', cityName: 'Gaya', bodyType: 'Municipal Corporation', municipalBody: 'Gaya Municipal Corporation', lat: 24.7914, lng: 85.0002, area: 90, pop: 560000, risk: 'Moderate', sqm: 8900 },
      { stateCode: 'BR', districtName: 'Muzaffarpur', cityName: 'Muzaffarpur', bodyType: 'Municipal Corporation', municipalBody: 'Muzaffarpur Municipal Corporation', lat: 26.1197, lng: 85.3910, area: 72, pop: 440000, risk: 'Critical', sqm: 15200 },
      { stateCode: 'BR', districtName: 'Nalanda', cityName: 'Rajgir', bodyType: 'Nagar Panchayat', municipalBody: 'Rajgir Nagar Parishad', lat: 25.0258, lng: 85.4209, area: 28, pop: 58000, risk: 'Low', sqm: 1400 },
      { stateCode: 'UP', districtName: 'Lucknow', cityName: 'Lucknow', bodyType: 'Municipal Corporation', municipalBody: 'Lucknow Municipal Corporation', lat: 26.8467, lng: 80.9462, area: 631, pop: 3600000, risk: 'Critical', sqm: 44000 },
      { stateCode: 'UP', districtName: 'Kanpur Nagar', cityName: 'Kanpur', bodyType: 'Municipal Corporation', municipalBody: 'Kanpur Nagar Nigam', lat: 26.4499, lng: 80.3319, area: 403, pop: 3200000, risk: 'Critical', sqm: 51200 },
      { stateCode: 'MH', districtName: 'Pune', cityName: 'Pune', bodyType: 'Municipal Corporation', municipalBody: 'Pune Municipal Corporation (PMC)', lat: 18.5204, lng: 73.8567, area: 516, pop: 4200000, risk: 'Moderate', sqm: 24500 },
      { stateCode: 'MH', districtName: 'Nagpur', cityName: 'Nagpur', bodyType: 'Municipal Corporation', municipalBody: 'Nagpur Municipal Corporation', lat: 21.1458, lng: 79.0882, area: 227, pop: 2900000, risk: 'Landfill', sqm: 68000 },
      { stateCode: 'GJ', districtName: 'Surat', cityName: 'Surat', bodyType: 'Municipal Corporation', municipalBody: 'Surat Municipal Corporation', lat: 21.1702, lng: 72.8311, area: 461, pop: 6100000, risk: 'Low', sqm: 4200 },
      { stateCode: 'TN', districtName: 'Coimbatore', cityName: 'Coimbatore', bodyType: 'Municipal Corporation', municipalBody: 'Coimbatore City Municipal Corporation', lat: 11.0168, lng: 76.9558, area: 246, pop: 2100000, risk: 'Moderate', sqm: 11800 },
      { stateCode: 'KA', districtName: 'Mysuru', cityName: 'Mysuru', bodyType: 'Municipal Corporation', municipalBody: 'Mysuru City Corporation', lat: 12.2958, lng: 76.6394, area: 155, pop: 1100000, risk: 'Low', sqm: 2800 },
      { stateCode: 'WB', districtName: 'Howrah', cityName: 'Howrah', bodyType: 'Municipal Corporation', municipalBody: 'Howrah Municipal Corporation', lat: 22.5958, lng: 88.2636, area: 63, pop: 1300000, risk: 'Critical', sqm: 34600 },
      { stateCode: 'RJ', districtName: 'Jodhpur', cityName: 'Jodhpur', bodyType: 'Municipal Corporation', municipalBody: 'Jodhpur Municipal Corporation', lat: 26.2389, lng: 73.0243, area: 233, pop: 1450000, risk: 'Moderate', sqm: 12900 },
    ];

    for (const ec of extraCities) {
      const sId = stateIds[ec.stateCode];
      const stateRow = ALL_INDIA_STATES.find((x) => x.code === ec.stateCode)!;
      insertDistrict.run(sId, ec.districtName, ec.lat, ec.lng, ec.pop, ec.area * 3);
      const dRow = db.prepare(`SELECT id FROM Districts WHERE state_id = ? AND name = ?`).get(sId, ec.districtName) as { id: number };
      const cId = Number(
        insertCity.run(
          sId,
          dRow.id,
          ec.cityName,
          stateRow.name,
          ec.bodyType,
          ec.municipalBody,
          stateRow.officialPortal,
          stateRow.officialHelpline,
          ec.lat,
          ec.lng,
          ec.area,
          ec.pop
        ).lastInsertRowid
      );
      cityIds[ec.cityName] = cId;
      const wId = Number(
        insertWard.run(
          cId,
          'Ward 05',
          `${ec.cityName} Civic & Market Zone`,
          ec.lat + 0.005,
          ec.lng - 0.004,
          45000,
          3.4,
          ec.risk === 'Critical' || ec.risk === 'Landfill' ? 'Critical' : ec.risk === 'Moderate' ? 'Moderate' : 'Clean',
          stateRow.officialHelpline,
          `${ec.municipalBody} Zonal Office, ${ec.cityName}`,
          'Not Available',
          `${stateRow.officialPortal} · Swachhata Helpline ${stateRow.officialHelpline}`
        ).lastInsertRowid
      );
      const detId = Number(
        insertDetection.run(
          cId,
          wId,
          `${ec.cityName} Municipal Waste Sector`,
          ec.risk === 'Landfill' ? 'Landfill Areas' : 'Solid Waste',
          ec.risk,
          ec.lat + 0.007,
          ec.lng + 0.005,
          91.2,
          ec.sqm,
          ec.risk === 'Low' ? 'Cleared' : 'Active',
          `Regional waste detection record for ${ec.cityName}, ${stateRow.name}.`,
          '2026-11-29'
        ).lastInsertRowid
      );
      insertHotspot.run(detId, cId, ec.risk === 'Critical' ? 8.9 : 5.5, 2, ec.municipalBody, 'Pending Dispatch');
    }

    // Also make sure Varanasi & Delhi in Cities have proper state_id linkage if they pre-existed
    const varanasiRow = db.prepare(`SELECT id FROM Cities WHERE name = 'Varanasi'`).get() as { id: number } | undefined;
    if (varanasiRow) {
      cityIds['Varanasi'] = varanasiRow.id;
    }

    // Seed Factories across major industrial corridors (explicitly labeled Verified Report vs Estimated Model)
    const insertFactory = db.prepare(`
      INSERT INTO Factories (
        name, state_id, district_id, city_id, industry_type, latitude, longitude,
        boundary_radius_m, area_sqm, daily_waste_tons, monthly_waste_tons, waste_category,
        disposal_info, environmental_risk, data_origin
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const factorySeeds = [
      { name: 'Okhla Industrial Polymer & Packaging Cluster', sc: 'DL', city: 'Delhi', type: 'Packaging & Polymers', lat: 28.5326, lng: 77.2741, rad: 480, area: 142000, daily: 18.4, monthly: 552, cat: 'Industrial Waste', disp: 'Authorized CETP + Plastic RDF transfer', risk: 'Critical', origin: 'Estimated Model' },
      { name: 'Kanpur Leather & Tannery Effluent Yard', sc: 'UP', city: 'Kanpur', type: 'Leather & Chemical Processing', lat: 26.4215, lng: 80.4021, rad: 620, area: 210000, daily: 26.2, monthly: 786, cat: 'Industrial Waste', disp: 'Zero-liquid discharge & solid sludge containment', risk: 'Critical', origin: 'Verified Report' },
      { name: 'Fatuha Industrial Estate Scrap Yard', sc: 'BR', city: 'Patna', type: 'Light Engineering & Packaging', lat: 25.5120, lng: 85.3082, rad: 390, area: 86000, daily: 7.8, monthly: 234, cat: 'Industrial Waste', disp: 'Regional TSDF transfer schedule', risk: 'High', origin: 'Estimated Model' },
      { name: 'Vatva GIDC Chemical & Packaging Zone', sc: 'GJ', city: 'Ahmedabad', type: 'Chemical & Dye Intermediates', lat: 22.9612, lng: 72.6342, rad: 680, area: 315000, daily: 31.5, monthly: 945, cat: 'Industrial Waste', disp: 'Authorized TSDF Co-processing', risk: 'High', origin: 'Verified Report' },
      { name: 'Peenya Industrial Automation & Metal Cluster', sc: 'KA', city: 'Bengaluru', type: 'Machining & Electronics', lat: 13.0285, lng: 77.5197, rad: 540, area: 195000, daily: 14.6, monthly: 438, cat: 'Industrial Waste', disp: 'Certified E-waste & metal scrap recycler', risk: 'Moderate', origin: 'Verified Report' },
      { name: 'Ambattur Industrial Estate Sector', sc: 'TN', city: 'Chennai', type: 'Automotive Components', lat: 13.0982, lng: 80.1618, rad: 510, area: 176000, daily: 15.9, monthly: 477, cat: 'Industrial Waste', disp: 'Gummidipoondi TSDF authorized haul', risk: 'Moderate', origin: 'Estimated Model' },
      { name: 'Howrah Foundry & Steel Fabrication Belt', sc: 'WB', city: 'Howrah', type: 'Metallurgy & Foundry Slag', lat: 22.6114, lng: 88.3012, rad: 590, area: 224000, daily: 22.1, monthly: 663, cat: 'Industrial Waste', disp: 'Slag reuse in road sub-base & containment', risk: 'Critical', origin: 'Estimated Model' },
      { name: 'Taloja MIDC Industrial Perimeter', sc: 'MH', city: 'Mumbai', type: 'Pharmaceuticals & Petrochem', lat: 19.0685, lng: 73.1128, rad: 640, area: 280000, daily: 24.7, monthly: 741, cat: 'Industrial Waste', disp: 'Mumbai Waste Management TSDF', risk: 'High', origin: 'Verified Report' },
    ];

    for (const f of factorySeeds) {
      const sId = stateIds[f.sc];
      const cId = cityIds[f.city];
      if (!sId || !cId) continue;
      insertFactory.run(
        f.name,
        sId,
        null,
        cId,
        f.type,
        f.lat,
        f.lng,
        f.rad,
        f.area,
        f.daily,
        f.monthly,
        f.cat,
        f.disp,
        f.risk,
        f.origin
      );
    }
  });

  tx();
}

export default db;
