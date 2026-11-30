#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const CHECK_MODE = process.argv.includes('--check');

const PATHS = {
  wardsSource: path.join(ROOT, 'backend/src/main/resources/geo/wards.geo.json'),
  wardsDataMirror: path.join(ROOT, 'data/wards.geo.json'),
  frontendWardsCatalog: path.join(ROOT, 'frontend/src/data/wards/anGiangWardsCatalog.ts'),
  mobileWardsCatalog: path.join(ROOT, 'mobile/src/core/angiangWardsCatalog.ts'),
  proceduresSeedDir: path.join(ROOT, 'backend/src/main/resources/db/seed/procedures'),
  frontendProceduresCatalog: path.join(ROOT, 'frontend/src/data/proceduresCatalog.ts'),
  mobileProceduresRoutingCatalog: path.join(ROOT, 'mobile/src/core/proceduresRoutingCatalog.ts'),
  mobileKnowledgeBase: path.join(ROOT, 'mobile/src/core/legalKnowledgeBase.ts'),
  emergencyDirectorySource: path.join(ROOT, 'shared/emergencyDirectory.json'),
  frontendEmergencyCatalog: path.join(ROOT, 'frontend/src/data/emergencyDirectoryCatalog.ts'),
  mobileEmergencyCatalog: path.join(ROOT, 'mobile/src/core/emergencyDirectoryCatalog.ts'),
};

const DEFAULT_WORKING_HOURS =
  'Sáng: 07:00 – 11:00 | Chiều: 13:00 – 17:00 (Thứ 2 – Thứ 6)';

function normalizeNewlines(text) {
  return text.replace(/\r\n/g, '\n');
}

function getWardTypeDefaults(type) {
  if (type === 'Đặc khu') {
    return {
      totalOpenIncidents: 3,
      solvedRate: 98.2,
      onlineServices: [
        'Đăng ký khai sinh',
        'Đăng ký kết hôn',
        'Mẫu CT01 Cư trú',
        'Chứng thực bản sao',
        'Thủ tục hàng hải & du lịch',
        'Bảo trợ xã hội hải đảo',
      ],
    };
  }
  if (type === 'Phường') {
    return {
      totalOpenIncidents: 4,
      solvedRate: 98.2,
      onlineServices: [
        'Đăng ký khai sinh',
        'Đăng ký kết hôn',
        'Mẫu CT01 Cư trú',
        'Chứng thực bản sao',
        'Xác nhận độc thân',
        'Trợ cấp bảo trợ XH',
      ],
    };
  }
  return {
    totalOpenIncidents: 4,
    solvedRate: 98.2,
    onlineServices: [
      'Đăng ký khai sinh',
      'Đăng ký kết hôn',
      'Mẫu CT01 Cư trú',
      'Chứng thực bản sao',
      'Đăng ký biến động đất đai',
      'Hỗ trợ nông nghiệp số',
    ],
  };
}

function generateWardsCatalogTs(geoJson) {
  const features = Array.isArray(geoJson.features) ? geoJson.features : [];
  const counts = { Phường: 0, Xã: 0, 'Đặc khu': 0, other: 0 };

  const items = features.map((feature) => {
    const props = feature.properties || {};
    const type = props.type || 'Xã';
    if (type in counts) counts[type] += 1;
    else counts.other += 1;

    const defaults = getWardTypeDefaults(type);
    const ring =
      feature.geometry &&
      Array.isArray(feature.geometry.coordinates) &&
      Array.isArray(feature.geometry.coordinates[0])
        ? feature.geometry.coordinates[0]
        : undefined;

    const item = {
      code: props.ward_code,
      name: props.name,
      type,
      area: props.area ?? '',
      province: props.province ?? 'Tỉnh An Giang',
      officeAddress: props.officeAddress ?? '',
      phoneNumber: props.phoneNumber ?? '',
      lat: props.lat,
      lon: props.lng,
      workingHours: props.workingHours ?? DEFAULT_WORKING_HOURS,
      onlineServices: defaults.onlineServices,
      totalOpenIncidents: defaults.totalOpenIncidents,
      solvedRate: defaults.solvedRate,
    };

    if (props.coord_source) {
      item.coordSource = props.coord_source;
    }
    if (props.accuracy_note) {
      item.accuracyNote = props.accuracy_note;
    }
    if (ring && ring.length > 0) {
      item.boundary = ring;
    }

    return item;
  });

  const summaryParts = [];
  if (counts.Phường > 0) summaryParts.push(`${counts.Phường} Phường`);
  if (counts.Xã > 0) summaryParts.push(`${counts.Xã} Xã`);
  if (counts['Đặc khu'] > 0) summaryParts.push(`${counts['Đặc khu']} Đặc khu`);
  if (counts.other > 0) summaryParts.push(`${counts.other} Khác`);

  const formattedItems = items
    .map((item) => {
      const lines = [
        `  {`,
        `    code: ${JSON.stringify(item.code)},`,
        `    name: ${JSON.stringify(item.name)},`,
        `    type: ${JSON.stringify(item.type)},`,
        `    area: ${JSON.stringify(item.area)},`,
        `    province: ${JSON.stringify(item.province)},`,
        `    officeAddress: ${JSON.stringify(item.officeAddress)},`,
        `    phoneNumber: ${JSON.stringify(item.phoneNumber)},`,
        `    lat: ${JSON.stringify(item.lat)},`,
        `    lon: ${JSON.stringify(item.lon)},`,
        `    workingHours: ${JSON.stringify(item.workingHours)},`,
        `    onlineServices: ${JSON.stringify(item.onlineServices)},`,
        `    totalOpenIncidents: ${item.totalOpenIncidents},`,
        `    solvedRate: ${item.solvedRate},`,
      ];
      if (item.coordSource) lines.push(`    coordSource: ${JSON.stringify(item.coordSource)},`);
      if (item.accuracyNote) lines.push(`    accuracyNote: ${JSON.stringify(item.accuracyNote)},`);
      if (item.boundary) lines.push(`    boundary: ${JSON.stringify(item.boundary)},`);
      lines.push(`  }`);
      return lines.join('\n');
    })
    .join(',\n');

  return (
    `/**\n` +
    ` * AUTO-GENERATED by scripts/sync-shared-catalogs.mjs — DO NOT EDIT MANUALLY.\n` +
    ` * Single Source of Truth: backend/src/main/resources/geo/wards.geo.json\n` +
    ` * Tổng cộng: ${items.length} Đơn vị Hành chính trực thuộc (${summaryParts.join(', ')})\n` +
    ` */\n\n` +
    `export interface WardItem {\n` +
    `  code: string;\n` +
    `  name: string;\n` +
    `  type: 'Phường' | 'Xã' | 'Thị trấn' | 'Đặc khu';\n` +
    `  area: string;\n` +
    `  province: string;\n` +
    `  officeAddress: string;\n` +
    `  phoneNumber: string;\n` +
    `  lat: number;\n` +
    `  lon: number;\n` +
    `  workingHours: string;\n` +
    `  onlineServices: string[];\n` +
    `  totalOpenIncidents: number;\n` +
    `  solvedRate: number;\n` +
    `  boundary?: [number, number][]; // Polygon ring in [lng, lat] GeoJSON format\n` +
    `  coordSource?: 'official_gis' | 'osm' | 'manual_verified' | 'unverified';\n` +
    `  accuracyNote?: string;\n` +
    `}\n\n` +
    `export const AN_GIANG_WARDS: WardItem[] = [\n${formattedItems}\n];\n`
  );
}

function loadBackendProcedureSeeds() {
  const files = fs
    .readdirSync(PATHS.proceduresSeedDir)
    .filter((f) => f.endsWith('.json'))
    .sort((a, b) => a.localeCompare(b, 'en'));

  const seeds = files.map((file) => {
    const raw = fs.readFileSync(path.join(PATHS.proceduresSeedDir, file), 'utf8');
    return JSON.parse(raw);
  });

  seeds.sort((a, b) => String(a.procedureCode).localeCompare(String(b.procedureCode), 'en'));
  return seeds;
}

function generateProceduresCatalogTs(seeds) {
  const catalog = seeds.map((seed) => {
    const item = {
      code: seed.procedureCode,
      name: seed.procedureName,
      category: seed.category,
      portalCode: seed.officialPortalCode || '',
      chunksCount:
        typeof seed.chunksCount === 'number'
          ? seed.chunksCount
          : Array.isArray(seed.chunks)
            ? seed.chunks.length
            : 0,
      workflowGroup: seed.workflowGroup || 'W3',
      submissionMode: seed.submissionMode || 'PRECHECK_ENABLED',
      catalogStatus: seed.catalogStatus || 'VERIFIED_AN_GIANG',
      receivingAgency: seed.receivingAgency || 'Trung tâm Phục vụ hành chính công cấp xã',
      appraisalUnit: seed.appraisalUnit || 'Công chức chuyên môn cấp xã',
      signingAuthority: seed.signingAuthority || 'Chủ tịch / Phó Chủ tịch UBND cấp xã',
      requiresDelegationToSignAtCenter: Boolean(seed.requiresDelegationToSignAtCenter),
    };
    if (seed.verificationNote) {
      item.verificationNote = seed.verificationNote;
    }
    return item;
  });

  return (
    `/**\n` +
    ` * AUTO-GENERATED by scripts/sync-shared-catalogs.mjs — DO NOT EDIT MANUALLY.\n` +
    ` * Single Source of Truth: backend/src/main/resources/db/seed/procedures/*.json\n` +
    ` */\n\n` +
    `export type ProcedureWorkflowGroup = 'W1' | 'W2' | 'W3' | 'W4' | 'W5' | 'W6';\n` +
    `export type ProcedureSubmissionMode = 'PRECHECK_ENABLED' | 'EXTERNAL_CHANNEL_ONLY' | 'REFERENCE_ONLY';\n` +
    `export type ProcedureCatalogStatus = 'VERIFIED_AN_GIANG' | 'PENDING_VERIFICATION' | 'OUT_OF_WARD_SCOPE';\n\n` +
    `export interface ProcedureCatalogItem {\n` +
    `  code: string;\n` +
    `  name: string;\n` +
    `  category: string;\n` +
    `  portalCode: string;\n` +
    `  chunksCount: number;\n` +
    `  fee?: string;\n` +
    `  workflowGroup: ProcedureWorkflowGroup;\n` +
    `  submissionMode: ProcedureSubmissionMode;\n` +
    `  catalogStatus: ProcedureCatalogStatus;\n` +
    `  receivingAgency: string;\n` +
    `  appraisalUnit: string;\n` +
    `  signingAuthority: string;\n` +
    `  requiresDelegationToSignAtCenter: boolean;\n` +
    `  verificationNote?: string;\n` +
    `}\n\n` +
    `export const PROCEDURES_CATALOG: ProcedureCatalogItem[] = ${JSON.stringify(catalog, null, 2)};\n`
  );
}

function generateMobileProceduresRoutingTs(seeds) {
  const catalog = seeds.map((seed) => {
    const item = {
      code: seed.procedureCode,
      name: seed.procedureName,
      category: seed.category,
      portalCode: seed.officialPortalCode || '',
      workflowGroup: seed.workflowGroup || 'W3',
      submissionMode: seed.submissionMode || 'PRECHECK_ENABLED',
      catalogStatus: seed.catalogStatus || 'VERIFIED_AN_GIANG',
      receivingAgency: seed.receivingAgency || 'Trung tâm Phục vụ hành chính công cấp xã',
      appraisalUnit: seed.appraisalUnit || 'Công chức chuyên môn cấp xã',
      signingAuthority: seed.signingAuthority || 'Chủ tịch / Phó Chủ tịch UBND cấp xã',
      requiresDelegationToSignAtCenter: Boolean(seed.requiresDelegationToSignAtCenter),
    };
    if (seed.verificationNote) {
      item.verificationNote = seed.verificationNote;
    }
    return item;
  });

  return (
    `/**\n` +
    ` * AUTO-GENERATED by scripts/sync-shared-catalogs.mjs — DO NOT EDIT MANUALLY.\n` +
    ` * Single Source of Truth: backend/src/main/resources/db/seed/procedures/*.json\n` +
    ` */\n\n` +
    `export type ProcedureWorkflowGroup = 'W1' | 'W2' | 'W3' | 'W4' | 'W5' | 'W6';\n` +
    `export type ProcedureSubmissionMode = 'PRECHECK_ENABLED' | 'EXTERNAL_CHANNEL_ONLY' | 'REFERENCE_ONLY';\n` +
    `export type ProcedureCatalogStatus = 'VERIFIED_AN_GIANG' | 'PENDING_VERIFICATION' | 'OUT_OF_WARD_SCOPE';\n\n` +
    `export interface ProcedureRoutingMetadata {\n` +
    `  code: string;\n` +
    `  name: string;\n` +
    `  category: string;\n` +
    `  portalCode: string;\n` +
    `  workflowGroup: ProcedureWorkflowGroup;\n` +
    `  submissionMode: ProcedureSubmissionMode;\n` +
    `  catalogStatus: ProcedureCatalogStatus;\n` +
    `  receivingAgency: string;\n` +
    `  appraisalUnit: string;\n` +
    `  signingAuthority: string;\n` +
    `  requiresDelegationToSignAtCenter: boolean;\n` +
    `  verificationNote?: string;\n` +
    `}\n\n` +
    `export const PROCEDURES_ROUTING_CATALOG: ProcedureRoutingMetadata[] = ${JSON.stringify(catalog, null, 2)};\n\n` +
    `export function getProcedureRouting(procedureCode?: string | null): ProcedureRoutingMetadata | undefined {\n` +
    `  const norm = String(procedureCode || '').trim().toUpperCase();\n` +
    `  return PROCEDURES_ROUTING_CATALOG.find((item) => item.code.toUpperCase() === norm);\n` +
    `}\n`
  );
}

function checkMobileKnowledgeBaseParity(seeds) {
  const src = fs.readFileSync(PATHS.mobileKnowledgeBase, 'utf8');
  const blocks = src.split(/\{\r?\n\s*procedureCode:\s*'/).slice(1);
  const errors = [];

  const mobileByCode = new Map();
  for (const block of blocks) {
    const code = block.split("'")[0];
    const portalMatch = block.match(/officialPortalCode:\s*'([^']*)'/);
    const chunksMatch = block.match(/chunksCount:\s*(\d+)/);

    if (mobileByCode.has(code)) {
      errors.push(`Duplicate procedureCode in mobile legalKnowledgeBase.ts: ${code}`);
    }
    mobileByCode.set(code, {
      officialPortalCode: portalMatch ? portalMatch[1] : '',
      chunksCount: chunksMatch ? Number(chunksMatch[1]) : -1,
    });
  }

  const seedByCode = new Map();
  for (const seed of seeds) {
    const expectedChunks =
      typeof seed.chunksCount === 'number'
        ? seed.chunksCount
        : Array.isArray(seed.chunks)
          ? seed.chunks.length
          : 0;
    seedByCode.set(seed.procedureCode, {
      officialPortalCode: seed.officialPortalCode || '',
      chunksCount: expectedChunks,
    });
  }

  for (const [code, seedInfo] of seedByCode.entries()) {
    if (!mobileByCode.has(code)) {
      errors.push(`Missing procedureCode in mobile legalKnowledgeBase.ts: ${code}`);
      continue;
    }
    const mobInfo = mobileByCode.get(code);
    if (mobInfo.officialPortalCode !== seedInfo.officialPortalCode) {
      errors.push(
        `officialPortalCode mismatch for ${code}: mobile='${mobInfo.officialPortalCode}' vs seed='${seedInfo.officialPortalCode}'`
      );
    }
    if (mobInfo.chunksCount !== seedInfo.chunksCount) {
      errors.push(
        `chunksCount mismatch for ${code}: mobile=${mobInfo.chunksCount} vs seed=${seedInfo.chunksCount}`
      );
    }
  }

  for (const code of mobileByCode.keys()) {
    if (!seedByCode.has(code)) {
      errors.push(`Extra procedureCode in mobile legalKnowledgeBase.ts not found in seeds: ${code}`);
    }
  }

  return { count: mobileByCode.size, errors };
}

function syncOrCheckTarget(filePath, expectedContent) {
  const relPath = path.relative(ROOT, filePath).replace(/\\/g, '/');
  const exists = fs.existsSync(filePath);
  const currentContent = exists ? fs.readFileSync(filePath, 'utf8') : '';
  const isEqual = exists && normalizeNewlines(currentContent) === normalizeNewlines(expectedContent);

  if (CHECK_MODE) {
    if (!isEqual) {
      return { relPath, ok: false, status: exists ? 'DRIFT_DETECTED' : 'MISSING' };
    }
    return { relPath, ok: true, status: 'IN_SYNC' };
  }

  if (!isEqual) {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, expectedContent, 'utf8');
    return { relPath, ok: true, status: 'UPDATED' };
  }
  return { relPath, ok: true, status: 'UNCHANGED' };
}

function generateEmergencyDirectoryCatalogTs(dir) {
  return `// AUTO-GENERATED FILE — DO NOT EDIT DIRECTLY.
// Source of Truth: shared/emergencyDirectory.json (built from backend/src/main/resources/geo/wards.geo.json)
// Policy: ${dir.policy} | Verified: ${dir.verifiedDate} | Total Wards: ${dir.totalWards}
// Run: node scripts/sync-shared-catalogs.mjs

export type EmergencyVerificationStatus = 'VERIFIED' | 'PENDING_VERIFICATION';

export interface NationalEmergencyHotline {
  id: string;
  category: 'POLICE' | 'MEDICAL' | 'RESCUE';
  number: string;
  displayNumber: string;
  title: string;
  agency: string;
  description: string;
  verificationStatus: EmergencyVerificationStatus;
  source: string;
  verifiedDate: string;
}

export interface EmergencyMedicalFacility {
  id: string;
  name: string;
  level: 'HOSPITAL' | 'REGIONAL_CENTER';
  phone: string;
  displayPhone: string;
  secondaryPhone?: string;
  secondaryDisplayPhone?: string;
  address: string;
  wardCode: string;
  lat: number;
  lon: number;
  verificationStatus: EmergencyVerificationStatus;
  source: string;
  verifiedDate: string;
}

export interface EmergencyPoliceHub {
  id: string;
  name: string;
  phone: string;
  displayPhone: string;
  secondaryPhone?: string;
  secondaryDisplayPhone?: string;
  address: string;
  wardCode: string;
  lat: number;
  lon: number;
  verificationStatus: EmergencyVerificationStatus;
  source: string;
  verifiedDate: string;
}

export interface EmergencyRescueHub {
  id: string;
  name: string;
  phone: string;
  displayPhone: string;
  primaryShortCode: string;
  address: string;
  wardCode: string;
  lat: number;
  lon: number;
  verificationStatus: EmergencyVerificationStatus;
  source: string;
  verifiedDate: string;
}

export interface CommuneLocalEmergencyUnit {
  unitName: string;
  phone: string | null;
  displayPhone: string | null;
  verificationStatus: EmergencyVerificationStatus;
  source: string | null;
  verifiedDate: string | null;
}

export interface WardEmergencyEntry {
  wardCode: string;
  wardName: string;
  wardType: string;
  area: string;
  lat: number;
  lon: number;
  primaryMedicalId: string;
  primaryMedicalDistanceKm: number;
  fallbackPoliceHubId: string;
  fallbackRescueHubId: string;
  communePolice: CommuneLocalEmergencyUnit;
  communeHealthStation: CommuneLocalEmergencyUnit;
}

export const EMERGENCY_DIRECTORY_VERSION = ${JSON.stringify(dir.version)};
export const EMERGENCY_DIRECTORY_VERIFIED_DATE = ${JSON.stringify(dir.verifiedDate)};

export const NATIONAL_EMERGENCY_HOTLINES: NationalEmergencyHotline[] = ${JSON.stringify(dir.nationalHotlines, null, 2)};

export const VERIFIED_MEDICAL_FACILITIES: EmergencyMedicalFacility[] = ${JSON.stringify(dir.medicalFacilities, null, 2)};

export const VERIFIED_POLICE_HUBS: EmergencyPoliceHub[] = ${JSON.stringify(dir.policeHubs, null, 2)};

export const VERIFIED_RESCUE_HUBS: EmergencyRescueHub[] = ${JSON.stringify(dir.rescueHubs, null, 2)};

export const WARD_EMERGENCY_DIRECTORY: WardEmergencyEntry[] = ${JSON.stringify(dir.wardDirectory, null, 2)};

export function calculateEmergencyDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
}

export interface ResolvedNearestEmergencyResult {
  locationSource: 'GPS' | 'WARD_FALLBACK';
  referenceCoords: { lat: number; lon: number };
  detectedWard: WardEmergencyEntry;
  detectedWardDistanceKm: number;
  nearestMedical: Array<EmergencyMedicalFacility & { distanceKm: number }>;
  verifiedCommunePolice: CommuneLocalEmergencyUnit | null;
  nearestPoliceHub: EmergencyPoliceHub & { distanceKm: number };
  nearestRescueHub: EmergencyRescueHub & { distanceKm: number };
  communePolicePendingNote: string | null;
  communeHealthPendingNote: string | null;
}

/**
 * Resolves the geographically nearest VERIFIED medical, police, and rescue emergency contacts
 * from live GPS coordinates (preferred) or a selected ward from the 102-ward An Giang directory.
 * SAFETY INVARIANT: Never returns any dialable phone number with verificationStatus !== 'VERIFIED'.
 */
export function resolveNearestEmergencyContacts(params: {
  gpsCoords?: { lat: number; lon: number } | null;
  wardCode?: string | null;
}): ResolvedNearestEmergencyResult {
  const fallbackWard =
    WARD_EMERGENCY_DIRECTORY.find(
      (w) => params.wardCode && w.wardCode.toUpperCase() === params.wardCode.trim().toUpperCase()
    ) ||
    WARD_EMERGENCY_DIRECTORY.find((w) => w.wardCode === 'AG_P_LONGXUYEN') ||
    WARD_EMERGENCY_DIRECTORY[0];

  const hasValidGps =
    Boolean(params.gpsCoords) &&
    Number.isFinite(params.gpsCoords?.lat) &&
    Number.isFinite(params.gpsCoords?.lon);

  const refLat = hasValidGps ? params.gpsCoords!.lat : fallbackWard.lat;
  const refLon = hasValidGps ? params.gpsCoords!.lon : fallbackWard.lon;

  let detectedWard = fallbackWard;
  let detectedWardDistanceKm = 0;

  if (hasValidGps) {
    let bestDist = Infinity;
    for (const w of WARD_EMERGENCY_DIRECTORY) {
      const dist = calculateEmergencyDistanceKm(refLat, refLon, w.lat, w.lon);
      if (dist < bestDist) {
        bestDist = dist;
        detectedWard = w;
      }
    }
    detectedWardDistanceKm = bestDist;
  }

  const nearestMedical = VERIFIED_MEDICAL_FACILITIES
    .filter((m) => m.verificationStatus === 'VERIFIED' && Boolean(m.phone))
    .map((m) => ({
      ...m,
      distanceKm: calculateEmergencyDistanceKm(refLat, refLon, m.lat, m.lon),
    }))
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, 2);

  const nearestPoliceHub = VERIFIED_POLICE_HUBS
    .filter((p) => p.verificationStatus === 'VERIFIED' && Boolean(p.phone))
    .map((p) => ({
      ...p,
      distanceKm: calculateEmergencyDistanceKm(refLat, refLon, p.lat, p.lon),
    }))
    .sort((a, b) => a.distanceKm - b.distanceKm)[0];

  const nearestRescueHub = VERIFIED_RESCUE_HUBS
    .filter((r) => r.verificationStatus === 'VERIFIED' && Boolean(r.phone))
    .map((r) => ({
      ...r,
      distanceKm: calculateEmergencyDistanceKm(refLat, refLon, r.lat, r.lon),
    }))
    .sort((a, b) => a.distanceKm - b.distanceKm)[0];

  const verifiedCommunePolice =
    detectedWard.communePolice.verificationStatus === 'VERIFIED' && detectedWard.communePolice.phone
      ? detectedWard.communePolice
      : null;

  const communePolicePendingNote = verifiedCommunePolice
    ? null
    : \`Số máy bàn trực ban riêng của \${detectedWard.communePolice.unitName} chưa công khai chuẩn hóa trên cổng tỉnh. Hãy gọi 113 hoặc trực ban Công an khu vực gần nhất bên dưới.\`;

  const communeHealthPendingNote =
    detectedWard.communeHealthStation.verificationStatus === 'VERIFIED' && detectedWard.communeHealthStation.phone
      ? null
      : \`Cấp cứu 24/7 tại \${detectedWard.wardName} ưu tiên gọi 115 hoặc Bệnh viện / Trung tâm Y tế khu vực gần nhất bên dưới.\`;

  return {
    locationSource: hasValidGps ? 'GPS' : 'WARD_FALLBACK',
    referenceCoords: { lat: refLat, lon: refLon },
    detectedWard,
    detectedWardDistanceKm,
    nearestMedical,
    verifiedCommunePolice,
    nearestPoliceHub,
    nearestRescueHub,
    communePolicePendingNote,
    communeHealthPendingNote,
  };
}
`;
}

function main() {
  const rawGeoJson = fs.readFileSync(PATHS.wardsSource, 'utf8');
  const geoJson = JSON.parse(rawGeoJson);
  const wardsTs = generateWardsCatalogTs(geoJson);

  const seeds = loadBackendProcedureSeeds();
  const proceduresTs = generateProceduresCatalogTs(seeds);
  const mobileProceduresRoutingTs = generateMobileProceduresRoutingTs(seeds);

  const emergencyDir = JSON.parse(fs.readFileSync(PATHS.emergencyDirectorySource, 'utf8'));
  const emergencyTs = generateEmergencyDirectoryCatalogTs(emergencyDir);

  const results = [
    syncOrCheckTarget(path.join(ROOT, "frontend/src/features/citizen-forms/paperForm.ts"), fs.readFileSync(path.join(ROOT, "mobile/src/core/paperForm.ts"), "utf8")),
    syncOrCheckTarget(PATHS.wardsDataMirror, rawGeoJson),
    syncOrCheckTarget(PATHS.frontendWardsCatalog, wardsTs),
    syncOrCheckTarget(PATHS.mobileWardsCatalog, wardsTs),
    syncOrCheckTarget(PATHS.frontendProceduresCatalog, proceduresTs),
    syncOrCheckTarget(PATHS.mobileProceduresRoutingCatalog, mobileProceduresRoutingTs),
    syncOrCheckTarget(PATHS.frontendEmergencyCatalog, emergencyTs),
    syncOrCheckTarget(PATHS.mobileEmergencyCatalog, emergencyTs),
  ];

  const parity = checkMobileKnowledgeBaseParity(seeds);

  for (const r of results) {
    console.log(`[${r.status}] ${r.relPath}`);
  }
  console.log(
    `[${parity.errors.length === 0 ? 'IN_SYNC' : 'DRIFT_DETECTED'}] mobile/src/core/legalKnowledgeBase.ts (${parity.count}/${seeds.length} procedures parity checked)`
  );

  const hasTargetFailure = results.some((r) => !r.ok);
  if (parity.errors.length > 0) {
    console.error('\nMobile legalKnowledgeBase parity errors:');
    for (const err of parity.errors) {
      console.error(`  - ${err}`);
    }
  }

  if (hasTargetFailure || parity.errors.length > 0) {
    if (CHECK_MODE && hasTargetFailure) {
      console.error('\nCatalog drift detected! Run: node scripts/sync-shared-catalogs.mjs');
    }
    process.exit(1);
  }
}

main();
