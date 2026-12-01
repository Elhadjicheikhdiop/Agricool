import * as XLSX from 'xlsx';
import {
  KoboChoiceItem,
  KoboCsvAttachment,
  KoboExportOptions,
  KoboFieldType,
  KoboFormNode,
  KoboFormStats,
  KoboFormValues,
  KoboGeoPointValue,
  KoboGeoShapeValue,
  KoboGeoTraceValue,
  KoboGroupNode,
  KoboImportDiagnostic,
  KoboImportedForm,
  KoboImportedSurveyRow,
  KoboMediaFileValue,
  KoboMetaKind,
  KoboParseResult,
  KoboPhotoValue,
  KoboQuestionMedia,
  KoboQuestionNode,
  KoboRangeParams,
  KoboRepeatNode,
  KoboSubmissionRecord,
  KoboValidationIssue,
} from '../types/kobo';
import { DataSettings, DatabaseState } from '../types/database';

function uid(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export function generateUuidV4(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function nowIsoStamp(): string {
  const d = new Date();
  return `${d.toISOString().slice(0, 10)} ${String(d.getHours()).padStart(
    2,
    '0'
  )}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function nowTimeHm(): string {
  return new Date().toTimeString().slice(0, 5);
}

function normalizeColKey(key: string): string {
  return key.trim().toLowerCase().replace(/\s+/g, '_');
}

function truthyFlag(val: unknown): boolean {
  if (typeof val === 'boolean') return val;
  const s = String(val ?? '').trim().toLowerCase();
  return s === 'yes' || s === 'true' || s === 'oui' || s === '1' || s === 'vrai';
}

function strVal(val: unknown): string {
  if (val === undefined || val === null) return '';
  return String(val).trim();
}

export function stripXlsMarkdown(text: string | undefined): string {
  if (!text) return '';
  return text
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/\s*\n+\s*/g, ' ')
    .trim();
}

// ============================================================================
// SYNCHRONOUS PURE-JS SHA-256 (for XPath digest() without async)
// ============================================================================
function sha256HexSync(message: string): string {
  const utf8 = new TextEncoder().encode(message);
  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
    0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
    0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
    0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
    0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
    0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
    0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
    0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
    0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  const H = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c,
    0x1f83d9ab, 0x5be0cd19,
  ];
  const bitLen = utf8.length * 8;
  const padLen = ((utf8.length + 9 + 63) >> 6) << 6;
  const buf = new Uint8Array(padLen);
  buf.set(utf8);
  buf[utf8.length] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(padLen - 4, bitLen >>> 0, false);
  view.setUint32(padLen - 8, Math.floor(bitLen / 0x100000000), false);

  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  const W = new Uint32Array(64);
  for (let offset = 0; offset < padLen; offset += 64) {
    for (let i = 0; i < 16; i++) W[i] = view.getUint32(offset + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3);
      const s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + t1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }
  return H.map((x) => x.toString(16).padStart(8, '0')).join('');
}

// ============================================================================
// GEOMETRY HELPERS (Haversine distance & Spherical Polygon Area)
// ============================================================================
const EARTH_RADIUS_M = 6371008.8;

export function computeGeoTraceMeters(points: KoboGeoPointValue[]): number {
  if (!points || points.length < 2) return 0;
  let total = 0;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  for (let i = 1; i < points.length; i++) {
    const p1 = points[i - 1];
    const p2 = points[i];
    const dLat = toRad(p2.lat - p1.lat);
    const dLng = toRad(p2.lng - p1.lng);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(p1.lat)) *
        Math.cos(toRad(p2.lat)) *
        Math.sin(dLng / 2) ** 2;
    total += 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }
  return Math.round(total * 10) / 10;
}

export function computeGeoShapeAreaSqMeters(points: KoboGeoPointValue[]): number {
  if (!points || points.length < 3) return 0;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  let area = 0;
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    area +=
      toRad(p2.lng - p1.lng) *
      (2 + Math.sin(toRad(p1.lat)) + Math.sin(toRad(p2.lat)));
  }
  return Math.abs((area * EARTH_RADIUS_M * EARTH_RADIUS_M) / 2);
}

export function computeGeoShapeAreaHa(points: KoboGeoPointValue[]): number {
  return Math.round((computeGeoShapeAreaSqMeters(points) / 10000) * 1000) / 1000;
}

// ============================================================================
// MULTILINGUAL EXTRACTION & LOOKUP
// ============================================================================
function extractLocalizedMapFromRow(
  row: Record<string, unknown>,
  baseKey: string,
  langSet: Set<string>
): { primary: string; map?: Record<string, string> } {
  const map: Record<string, string> = {};
  let exactVal = '';
  let frVal = '';
  let anyVal = '';

  for (const [rawKey, v] of Object.entries(row)) {
    const val = pickLocalizedObject(v);
    if (!val) continue;
    const k = rawKey.trim().toLowerCase();
    if (k === baseKey) {
      exactVal = val;
    } else if (k.startsWith(`${baseKey}::`)) {
      const langLabel = rawKey.trim().slice(baseKey.length + 2).trim();
      if (langLabel) {
        map[langLabel] = val;
        langSet.add(langLabel);
        const lk = langLabel.toLowerCase();
        if (
          !frVal &&
          (lk === 'fr' ||
            lk.includes('français') ||
            lk.includes('francais') ||
            lk.includes('french'))
        ) {
          frVal = val;
        }
      }
      if (!anyVal) anyVal = val;
    }
  }

  return {
    primary: frVal || exactVal || anyVal || '',
    map: Object.keys(map).length > 0 ? map : undefined,
  };
}

function extractLocalizedMapFromObj(
  val: unknown,
  defaultLang: string | undefined,
  langSet: Set<string>
): { primary: string; map?: Record<string, string> } {
  if (val === undefined || val === null) return { primary: '' };
  if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
    return { primary: String(val).trim() };
  }
  if (Array.isArray(val)) {
    return extractLocalizedMapFromObj(val[0], defaultLang, langSet);
  }
  if (typeof val === 'object') {
    const map: Record<string, string> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      const s = strVal(v);
      if (s) {
        map[k.trim()] = s;
        langSet.add(k.trim());
      }
    }
    const primary = pickLocalizedObject(val, defaultLang);
    return { primary, map: Object.keys(map).length > 0 ? map : undefined };
  }
  return { primary: '' };
}

function pickLocalizedObject(val: unknown, defaultLang?: string): string {
  if (val === undefined || val === null) return '';
  if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
    return String(val).trim();
  }
  if (Array.isArray(val)) {
    return pickLocalizedObject(val[0], defaultLang);
  }
  if (typeof val === 'object') {
    const entries = Object.entries(val as Record<string, unknown>);
    if (defaultLang) {
      const exactDefault = entries.find(
        ([k, v]) =>
          k.trim().toLowerCase() === defaultLang.trim().toLowerCase() && strVal(v)
      );
      if (exactDefault) return strVal(exactDefault[1]);
    }
    const frEntry = entries.find(([k, v]) => {
      if (!strVal(v)) return false;
      const lk = k.trim().toLowerCase();
      return (
        lk === 'fr' ||
        lk.includes('français') ||
        lk.includes('francais') ||
        lk.includes('french')
      );
    });
    if (frEntry) return strVal(frEntry[1]);
    const first = entries.find(([, v]) => strVal(v));
    if (first) return strVal(first[1]);
  }
  return '';
}

export function getLocalizedText(
  fallback: string | undefined,
  localizedMap: Record<string, string> | undefined,
  activeLanguage?: string
): string {
  if (activeLanguage && localizedMap) {
    if (localizedMap[activeLanguage]) return localizedMap[activeLanguage];
    const match = Object.entries(localizedMap).find(
      ([k]) => k.toLowerCase() === activeLanguage.toLowerCase()
    );
    if (match) return match[1];
  }
  return fallback ?? '';
}

// ============================================================================
// PARAMETER PARSERS (range, max-pixels, randomize, seed, accuracy, audit)
// ============================================================================
function parseRangeParameters(params?: string): KoboRangeParams {
  const out: KoboRangeParams = { start: 0, end: 10, step: 1 };
  if (!params) return out;
  const startM = params.match(/start\s*=\s*(-?\d+(?:\.\d+)?)/i);
  const endM = params.match(/end\s*=\s*(-?\d+(?:\.\d+)?)/i);
  const stepM = params.match(/step\s*=\s*(-?\d+(?:\.\d+)?)/i);
  if (startM) out.start = Number(startM[1]);
  if (endM) out.end = Number(endM[1]);
  if (stepM && Number(stepM[1]) > 0) out.step = Number(stepM[1]);
  return out;
}

function parseFieldParameters(params?: string): {
  maxPixels?: number;
  randomize?: boolean;
  randomizeSeed?: number;
  captureAccuracy?: number;
  warningAccuracy?: number;
  trackChanges?: boolean;
} {
  if (!params) return {};
  const maxPx = params.match(/max-pixels\s*=\s*(\d+)/i);
  const rand = params.match(/randomize\s*=\s*(true|yes|1)/i);
  const seed = params.match(/seed\s*=\s*(-?\d+)/i);
  const capAcc = params.match(/capture-accuracy\s*=\s*(\d+(?:\.\d+)?)/i);
  const warnAcc = params.match(/warning-accuracy\s*=\s*(\d+(?:\.\d+)?)/i);
  const track = params.match(/track-changes\s*=\s*(true|yes|1)/i);
  return {
    maxPixels: maxPx ? Number(maxPx[1]) : undefined,
    randomize: Boolean(rand),
    randomizeSeed: seed ? Number(seed[1]) : undefined,
    captureAccuracy: capAcc ? Number(capAcc[1]) : undefined,
    warningAccuracy: warnAcc ? Number(warnAcc[1]) : undefined,
    trackChanges: Boolean(track),
  };
}

function seededShuffle<T>(items: T[], seedInput: number): T[] {
  const arr = [...items];
  let s = Math.abs(Math.floor(seedInput)) || 1337;
  for (let i = arr.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) % 4294967296;
    const j = s % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// ============================================================================
// CSV ATTACHMENT PARSER (for pulldata() & select_one_from_file)
// ============================================================================
function splitCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

export async function parseCsvAttachmentFile(
  file: File
): Promise<KoboCsvAttachment> {
  const raw = (await file.text()).replace(/^\uFEFF/, '');
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) {
    return {
      id: uid('csv'),
      fileName: file.name,
      uploadedAt: nowIsoStamp(),
      headers: [],
      rows: [],
    };
  }
  const firstLine = lines[0];
  const semiCount = (firstLine.match(/;/g) ?? []).length;
  const commaCount = (firstLine.match(/,/g) ?? []).length;
  const delimiter = semiCount > commaCount ? ';' : ',';
  const headers = splitCsvLine(firstLine, delimiter).map((h) => h.trim());
  const rows: Record<string, string>[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cells = splitCsvLine(lines[i], delimiter);
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      if (h) obj[h] = cells[idx] ?? '';
    });
    rows.push(obj);
  }
  return {
    id: uid('csv'),
    fileName: file.name,
    uploadedAt: nowIsoStamp(),
    headers,
    rows,
  };
}

export function buildAgriStockAutoCsvAttachments(
  db?: DatabaseState,
  settings?: DataSettings
): KoboCsvAttachment[] {
  if (!db) return [];
  const stamp = nowIsoStamp();
  const list: KoboCsvAttachment[] = [];

  if (db.sites && db.sites.length > 0) {
    list.push({
      id: 'auto-agristock-sites',
      fileName: 'sites.csv',
      uploadedAt: stamp,
      autoLinked: true,
      sourceLabel: `Base AgriStock — Sites (${db.sites.length})`,
      headers: [
        'name',
        'label',
        'code',
        'nom',
        'id',
        'region',
        'departement',
        'commune',
        'chambre_froide',
        'capacite_froid_t',
        'coordinateur',
        'gps_lat',
        'gps_lng',
      ],
      rows: db.sites.map((s) => ({
        name: s.code || s.id,
        label: s.region ? `${s.nom} (${s.region})` : s.nom,
        code: s.code || s.id,
        nom: s.nom,
        id: s.id,
        region: s.region || '',
        departement: s.departement || '',
        commune: s.commune || '',
        chambre_froide: s.chambre_froide || '',
        capacite_froid_t:
          s.capacite_froid_t !== undefined ? String(s.capacite_froid_t) : '',
        coordinateur: s.coordinateur || '',
        gps_lat: s.gps_lat !== undefined ? String(s.gps_lat) : '',
        gps_lng: s.gps_lng !== undefined ? String(s.gps_lng) : '',
      })),
    });
  }

  if (db.organisations && db.organisations.length > 0) {
    list.push({
      id: 'auto-agristock-organisations',
      fileName: 'organisations.csv',
      uploadedAt: stamp,
      autoLinked: true,
      sourceLabel: `Base AgriStock — Organisations (${db.organisations.length})`,
      headers: [
        'name',
        'label',
        'code',
        'nom',
        'type',
        'site_id',
        'site_nom',
        'responsable',
        'contact',
        'membres',
      ],
      rows: db.organisations.map((o) => ({
        name: o.code || o.id,
        label: o.site_nom ? `${o.nom} — ${o.site_nom}` : o.nom,
        code: o.code || o.id,
        nom: o.nom,
        type: o.type || '',
        site_id: o.site_id || '',
        site_nom: o.site_nom || '',
        responsable: o.responsable || '',
        contact: o.contact || '',
        membres: o.membres !== undefined ? String(o.membres) : '',
      })),
    });
  }

  const cultureSet = new Set<string>(settings?.lists?.cultures ?? []);
  for (const p of db.productions ?? []) if (p.culture) cultureSet.add(p.culture);
  for (const pr of db.prix ?? []) if (pr.culture) cultureSet.add(pr.culture);
  for (const pe of db.pertes ?? []) if (pe.culture) cultureSet.add(pe.culture);
  if (cultureSet.size > 0) {
    const cultures = Array.from(cultureSet).sort((a, b) => a.localeCompare(b, 'fr'));
    list.push({
      id: 'auto-agristock-cultures',
      fileName: 'cultures.csv',
      uploadedAt: stamp,
      autoLinked: true,
      sourceLabel: `Base AgriStock — Cultures (${cultures.length})`,
      headers: ['name', 'label', 'culture'],
      rows: cultures.map((c) => ({
        name: c
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9]+/g, '_')
          .replace(/^_|_$/g, ''),
        label: c,
        culture: c,
      })),
    });
  }

  const regionSet = new Set<string>();
  for (const s of db.sites ?? []) if (s.region) regionSet.add(s.region);
  if (regionSet.size > 0) {
    const regions = Array.from(regionSet).sort((a, b) => a.localeCompare(b, 'fr'));
    list.push({
      id: 'auto-agristock-regions',
      fileName: 'regions.csv',
      uploadedAt: stamp,
      autoLinked: true,
      sourceLabel: `Base AgriStock — Régions (${regions.length})`,
      headers: ['name', 'label', 'region'],
      rows: regions.map((r) => ({
        name: r
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9]+/g, '_')
          .replace(/^_|_$/g, ''),
        label: r,
        region: r,
      })),
    });
  }

  return list;
}

export function mergeFormCsvAttachments(
  form: KoboImportedForm,
  autoCsvs: KoboCsvAttachment[]
): KoboImportedForm {
  if (!autoCsvs.length) return form;
  const manual = form.csvAttachments ?? [];
  const manualNames = new Set(
    manual.map((c) => c.fileName.trim().toLowerCase().replace(/\.csv$/i, ''))
  );
  const additions = autoCsvs.filter(
    (c) => !manualNames.has(c.fileName.trim().toLowerCase().replace(/\.csv$/i, ''))
  );
  if (additions.length === 0) return form;
  return {
    ...form,
    csvAttachments: [...manual, ...additions],
  };
}

export function findCsvAttachment(
  form: KoboImportedForm | undefined,
  fileRef: string
): KoboCsvAttachment | undefined {
  if (!form?.csvAttachments || !fileRef) return undefined;
  const norm = fileRef.trim().toLowerCase().replace(/\.csv$/i, '');
  const exact = form.csvAttachments.find(
    (a) => a.fileName.trim().toLowerCase().replace(/\.csv$/i, '') === norm
  );
  if (exact) return exact;

  // Smart fallback for common AgriStock external list aliases
  if (norm.includes('site')) {
    return form.csvAttachments.find(
      (a) => a.fileName.trim().toLowerCase().replace(/\.csv$/i, '') === 'sites'
    );
  }
  if (norm.includes('org') || norm.includes('coop') || norm.includes('gie')) {
    return form.csvAttachments.find(
      (a) =>
        a.fileName.trim().toLowerCase().replace(/\.csv$/i, '') ===
        'organisations'
    );
  }
  if (norm.includes('cult') || norm.includes('produit') || norm.includes('filiere')) {
    return form.csvAttachments.find(
      (a) =>
        a.fileName.trim().toLowerCase().replace(/\.csv$/i, '') === 'cultures'
    );
  }
  if (norm.includes('region')) {
    return form.csvAttachments.find(
      (a) =>
        a.fileName.trim().toLowerCase().replace(/\.csv$/i, '') === 'regions'
    );
  }
  return undefined;
}

// ============================================================================
// SAFE XPATH / XLSFORM EXPRESSION ENGINE (Zero eval / Zero Function)
// ============================================================================

type ExprToken =
  | { kind: 'num'; value: number }
  | { kind: 'str'; value: string }
  | { kind: 'var'; name: string }
  | { kind: 'dot' }
  | { kind: 'dotdot' }
  | { kind: 'ident'; value: string }
  | { kind: 'op'; value: string }
  | { kind: 'lparen' }
  | { kind: 'rparen' }
  | { kind: 'lbrack' }
  | { kind: 'rbrack' }
  | { kind: 'comma' };

const KNOWN_XPATH_HYPHEN_FNS = [
  'count-selected',
  'string-length',
  'starts-with',
  'ends-with',
  'selected-at',
  'normalize-space',
  'indexed-repeat',
  'format-date-time',
  'format-date',
  'decimal-date-time',
  'date-time',
  'jr:choice-name',
  'boolean-from-string',
];

function tokenizeXlsExpr(expr: string): ExprToken[] {
  const tokens: ExprToken[] = [];
  let i = 0;

  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    if (ch === '$' && expr[i + 1] === '{') {
      const endIdx = expr.indexOf('}', i + 2);
      if (endIdx !== -1) {
        const varName = expr.slice(i + 2, endIdx).trim();
        tokens.push({ kind: 'var', name: varName });
        i = endIdx + 1;
        continue;
      }
    }

    if (ch === "'" || ch === '"') {
      const quote = ch;
      i++;
      let s = '';
      while (i < expr.length && expr[i] !== quote) {
        if (expr[i] === '\\' && i + 1 < expr.length) {
          if (expr[i + 1] === quote || expr[i + 1] === '\\') {
            s += expr[i + 1];
            i += 2;
          } else {
            s += expr[i++];
          }
        } else {
          s += expr[i++];
        }
      }
      if (expr[i] === quote) i++;
      tokens.push({ kind: 'str', value: s });
      continue;
    }

    if (ch === '.' && expr[i + 1] === '.') {
      tokens.push({ kind: 'dotdot' });
      i += 2;
      continue;
    }

    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(expr[i + 1] ?? ''))) {
      let numStr = '';
      while (i < expr.length && /[0-9.]/.test(expr[i])) {
        numStr += expr[i++];
      }
      tokens.push({ kind: 'num', value: Number(numStr) });
      continue;
    }

    if (ch === '.') {
      tokens.push({ kind: 'dot' });
      i++;
      continue;
    }

    const two = expr.slice(i, i + 2);
    if (
      two === '!=' ||
      two === '<=' ||
      two === '>=' ||
      two === '==' ||
      two === '&&' ||
      two === '||'
    ) {
      const normalized =
        two === '==' ? '=' : two === '&&' ? 'and' : two === '||' ? 'or' : two;
      tokens.push({ kind: 'op', value: normalized });
      i += 2;
      continue;
    }

    if ('=<>+-*/'.includes(ch)) {
      tokens.push({ kind: 'op', value: ch });
      i++;
      continue;
    }

    if (ch === '(') {
      tokens.push({ kind: 'lparen' });
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ kind: 'rparen' });
      i++;
      continue;
    }
    if (ch === '[') {
      tokens.push({ kind: 'lbrack' });
      i++;
      continue;
    }
    if (ch === ']') {
      tokens.push({ kind: 'rbrack' });
      i++;
      continue;
    }
    if (ch === ',') {
      tokens.push({ kind: 'comma' });
      i++;
      continue;
    }

    if (/[a-zA-Z_]/.test(ch)) {
      const sliceLower = expr.slice(i).toLowerCase();
      const matchedFn = KNOWN_XPATH_HYPHEN_FNS.find((fn) => {
        if (!sliceLower.startsWith(fn)) return false;
        const nextCh = sliceLower[fn.length];
        return !nextCh || !/[a-z0-9_-]/.test(nextCh);
      });
      if (matchedFn) {
        tokens.push({ kind: 'ident', value: expr.slice(i, i + matchedFn.length) });
        i += matchedFn.length;
        continue;
      }

      let ident = '';
      while (i < expr.length && /[a-zA-Z0-9_:]/.test(expr[i])) {
        ident += expr[i++];
      }
      const lower = ident.toLowerCase();
      if (lower === 'and' || lower === 'or' || lower === 'div' || lower === 'mod') {
        tokens.push({ kind: 'op', value: lower });
      } else {
        tokens.push({ kind: 'ident', value: ident });
      }
      continue;
    }

    i++;
  }

  return tokens;
}

export interface XlsEvalContext {
  values: KoboFormValues;
  rowValues?: KoboFormValues;
  currentValue?: unknown;
  outerCurrentValue?: unknown;
  existingFieldValue?: unknown;
  choiceAttrs?: Record<string, string>;
  repeatIndex?: number;
  form?: KoboImportedForm;
  activeLanguage?: string;
}

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseIsoDateDays(val: unknown): number | null {
  if (typeof val !== 'string') return null;
  const m = val.trim().match(ISO_DATE_RE);
  if (!m) return null;
  const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Math.floor(ms / 86400000);
}

function daysToIsoDate(days: number): string {
  const d = new Date(Math.round(days) * 86400000);
  return d.toISOString().slice(0, 10);
}

function toNum(val: unknown): number {
  if (typeof val === 'number') return val;
  if (typeof val === 'boolean') return val ? 1 : 0;
  if (val === undefined || val === null) return NaN;
  const s = String(val).trim().replace(/\s+/g, '').replace(',', '.');
  if (s === '') return NaN;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

function toBool(val: unknown): boolean {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') return !Number.isNaN(val) && val !== 0;
  if (Array.isArray(val)) return val.length > 0;
  const s = String(val ?? '').trim().toLowerCase();
  if (!s || s === 'false' || s === '0') return false;
  return true;
}

function toStr(val: unknown): string {
  if (val === undefined || val === null) return '';
  if (Array.isArray(val)) return val.map(String).join(' ');
  if (typeof val === 'boolean') return val ? 'true' : 'false';
  if (typeof val === 'object') {
    const o = val as Record<string, unknown>;
    if ('lat' in o && 'lng' in o) {
      const lat = Number(o.lat);
      const lng = Number(o.lng);
      const alt = Number(o.alt ?? 0);
      const acc =
        o.accuracy !== undefined && Number.isFinite(Number(o.accuracy))
          ? Number(o.accuracy)
          : 5;
      return `${lat} ${lng} ${alt} ${acc}`;
    }
    if ('points' in o && Array.isArray(o.points)) {
      return (o.points as KoboGeoPointValue[])
        .map((p) => `${p.lat} ${p.lng} ${p.alt ?? 0} ${p.accuracy ?? 5}`)
        .join('; ');
    }
    if ('name' in o) return String(o.name);
  }
  return String(val);
}

function findFieldNode(
  nodes: KoboFormNode[],
  targetFieldName: string
): KoboQuestionNode | undefined {
  for (const n of nodes) {
    if (n.kind === 'group' || n.kind === 'repeat') {
      const found = findFieldNode(n.children, targetFieldName);
      if (found) return found;
    } else if (n.name === targetFieldName) {
      return n;
    }
  }
  return undefined;
}

function resolveChoiceLabel(
  code: string,
  refExpr: string,
  form?: KoboImportedForm,
  activeLanguage?: string
): string {
  if (!code || !form) return code;
  const varMatch = refExpr.match(/\$\{([^}]+)\}/);
  const targetName = varMatch ? varMatch[1].trim() : refExpr.trim();

  if (form.choices[targetName]) {
    const found = form.choices[targetName].find((c) => c.name === code);
    if (found) return getLocalizedText(found.label, found.labels, activeLanguage);
  }

  const field = findFieldNode(form.nodes, targetName);
  if (field?.listName && form.choices[field.listName]) {
    const found = form.choices[field.listName].find((c) => c.name === code);
    if (found) return getLocalizedText(found.label, found.labels, activeLanguage);
  }
  if (field?.fileSource) {
    const csv = findCsvAttachment(form, field.fileSource);
    const row = csv?.rows.find((r) => (r.name ?? r.id ?? r.code) === code);
    if (row) return row.label ?? row.nom ?? row.name ?? code;
  }

  for (const list of Object.values(form.choices)) {
    const found = list.find((c) => c.name === code);
    if (found) return getLocalizedText(found.label, found.labels, activeLanguage);
  }
  return code;
}

function resolveVar(name: string, ctx: XlsEvalContext): unknown {
  if (ctx.rowValues && name in ctx.rowValues) {
    return ctx.rowValues[name];
  }
  if (name in ctx.values) {
    return ctx.values[name];
  }
  const collected: unknown[] = [];
  for (const v of Object.values(ctx.values)) {
    if (Array.isArray(v) && v.length > 0 && typeof v[0] === 'object' && v[0] !== null) {
      for (const row of v as KoboFormValues[]) {
        if (name in row) collected.push(row[name]);
      }
    }
  }
  if (collected.length > 0) return collected;
  return '';
}

function evalTokenSlice(tokens: ExprToken[], ctx: XlsEvalContext): unknown {
  if (tokens.length === 0) return true;
  let pos = 0;

  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  const parseOr = (): unknown => {
    let left = parseAnd();
    while (peek()?.kind === 'op' && (peek() as { kind: 'op'; value: string }).value === 'or') {
      consume();
      const right = parseAnd();
      left = toBool(left) || toBool(right);
    }
    return left;
  };

  const parseAnd = (): unknown => {
    let left = parseComparison();
    while (peek()?.kind === 'op' && (peek() as { kind: 'op'; value: string }).value === 'and') {
      consume();
      const right = parseComparison();
      left = toBool(left) && toBool(right);
    }
    return left;
  };

  const parseComparison = (): unknown => {
    let left = parseAdditive();
    while (
      peek()?.kind === 'op' &&
      ['=', '!=', '<', '<=', '>', '>='].includes(
        (peek() as { kind: 'op'; value: string }).value
      )
    ) {
      const op = (consume() as { kind: 'op'; value: string }).value;
      const right = parseAdditive();

      const dateL = parseIsoDateDays(left);
      const dateR = parseIsoDateDays(right);
      if (dateL !== null && dateR !== null) {
        if (op === '=') left = dateL === dateR;
        else if (op === '!=') left = dateL !== dateR;
        else if (op === '<') left = dateL < dateR;
        else if (op === '<=') left = dateL <= dateR;
        else if (op === '>') left = dateL > dateR;
        else if (op === '>=') left = dateL >= dateR;
        continue;
      }

      const numL = toNum(left);
      const numR = toNum(right);
      const bothNum = !Number.isNaN(numL) && !Number.isNaN(numR);

      if (op === '=') {
        left = bothNum
          ? numL === numR
          : toStr(left).trim() === toStr(right).trim();
      } else if (op === '!=') {
        left = bothNum
          ? numL !== numR
          : toStr(left).trim() !== toStr(right).trim();
      } else if (op === '<') {
        left = bothNum ? numL < numR : false;
      } else if (op === '<=') {
        left = bothNum ? numL <= numR : false;
      } else if (op === '>') {
        left = bothNum ? numL > numR : false;
      } else if (op === '>=') {
        left = bothNum ? numL >= numR : false;
      }
    }
    return left;
  };

  const parseAdditive = (): unknown => {
    let left = parseMultiplicative();
    while (
      peek()?.kind === 'op' &&
      ['+', '-'].includes((peek() as { kind: 'op'; value: string }).value)
    ) {
      const op = (consume() as { kind: 'op'; value: string }).value;
      const right = parseMultiplicative();

      const dateL = parseIsoDateDays(left);
      const numR = toNum(right);
      if (dateL !== null && !Number.isNaN(numR)) {
        left = daysToIsoDate(op === '+' ? dateL + numR : dateL - numR);
        continue;
      }

      const nL = toNum(left);
      const nR = toNum(right);
      if (Number.isNaN(nL) || Number.isNaN(nR)) {
        left = NaN;
      } else {
        left = op === '+' ? nL + nR : nL - nR;
      }
    }
    return left;
  };

  const parseMultiplicative = (): unknown => {
    let left = parseUnary();
    while (
      peek()?.kind === 'op' &&
      ['*', '/', 'div', 'mod'].includes(
        (peek() as { kind: 'op'; value: string }).value
      )
    ) {
      const op = (consume() as { kind: 'op'; value: string }).value;
      const right = parseUnary();
      const nL = toNum(left);
      const nR = toNum(right);
      if (op === '*') left = nL * nR;
      else if (op === '/' || op === 'div') left = nR === 0 ? NaN : nL / nR;
      else left = nR === 0 ? NaN : nL % nR;
    }
    return left;
  };

  const parseUnary = (): unknown => {
    const tok = peek();
    if (tok?.kind === 'op' && tok.value === '-') {
      consume();
      return -toNum(parseUnary());
    }
    if (tok?.kind === 'op' && tok.value === '+') {
      consume();
      return toNum(parseUnary());
    }
    return parsePrimary();
  };

  const callFunction = (
    name: string,
    args: unknown[],
    rawArgVarNames: (string | null)[]
  ): unknown => {
    const fn = name.toLowerCase();
    if (fn === 'true') return true;
    if (fn === 'false') return false;
    if (fn === 'not') return !toBool(args[0]);
    if (fn === 'boolean-from-string') return truthyFlag(args[0]);
    if (fn === 'if') return toBool(args[0]) ? args[1] : args[2];
    if (fn === 'once') {
      const ex = ctx.existingFieldValue;
      if (ex !== undefined && ex !== null && String(ex).trim() !== '') {
        return ex;
      }
      return args[0];
    }
    if (fn === 'current') {
      return ctx.outerCurrentValue !== undefined
        ? ctx.outerCurrentValue
        : ctx.currentValue ?? '';
    }
    if (fn === 'position') return (ctx.repeatIndex ?? 0) + 1;
    if (fn === 'uuid') return generateUuidV4();
    if (fn === 'random') return Math.random();
    if (fn === 'pow') {
      const b = toNum(args[0]);
      const e = toNum(args[1]);
      return Number.isNaN(b) || Number.isNaN(e) ? NaN : Math.pow(b, e);
    }
    if (fn === 'sqrt') {
      const v = toNum(args[0]);
      return Number.isNaN(v) || v < 0 ? NaN : Math.sqrt(v);
    }
    if (fn === 'log') {
      const v = toNum(args[0]);
      return Number.isNaN(v) || v <= 0 ? NaN : Math.log(v);
    }
    if (fn === 'log10') {
      const v = toNum(args[0]);
      return Number.isNaN(v) || v <= 0 ? NaN : Math.log10(v);
    }
    if (fn === 'normalize-space') {
      return toStr(args[0]).trim().replace(/\s+/g, ' ');
    }
    if (fn === 'translate') {
      const src = toStr(args[0]);
      const from = toStr(args[1]);
      const to = toStr(args[2]);
      let out = '';
      for (const ch of src) {
        const idx = from.indexOf(ch);
        if (idx === -1) out += ch;
        else if (idx < to.length) out += to[idx];
      }
      return out;
    }
    if (fn === 'digest') {
      return sha256HexSync(toStr(args[0]));
    }
    if (fn === 'pulldata') {
      const csvName = toStr(args[0]);
      const returnCol = toStr(args[1]);
      const lookupCol = toStr(args[2]);
      const lookupVal = toStr(args[3]).trim();
      const csv = findCsvAttachment(ctx.form, csvName);
      if (!csv || !lookupVal) return '';
      const row = csv.rows.find(
        (r) => (r[lookupCol] ?? '').trim().toLowerCase() === lookupVal.toLowerCase()
      );
      return row?.[returnCol] ?? '';
    }
    if (fn === 'area') {
      const arg = args[0];
      if (arg && typeof arg === 'object' && 'points' in (arg as Record<string, unknown>)) {
        return computeGeoShapeAreaSqMeters((arg as KoboGeoShapeValue).points);
      }
      return 0;
    }
    if (fn === 'distance') {
      const arg = args[0];
      if (arg && typeof arg === 'object' && 'points' in (arg as Record<string, unknown>)) {
        return computeGeoTraceMeters((arg as KoboGeoTraceValue).points);
      }
      return 0;
    }
    if (fn === 'jr:choice-name') {
      return resolveChoiceLabel(
        toStr(args[0]),
        toStr(args[1]),
        ctx.form,
        ctx.activeLanguage
      );
    }
    if (fn === 'indexed-repeat') {
      const idx = Math.floor(toNum(args[2]));
      if (Number.isNaN(idx) || idx < 1) return '';
      const fieldVar = rawArgVarNames[0];
      const repeatRows = args[1];
      if (fieldVar && Array.isArray(repeatRows)) {
        const targetRow = repeatRows[idx - 1];
        if (targetRow && typeof targetRow === 'object') {
          return (targetRow as KoboFormValues)[fieldVar] ?? '';
        }
      }
      if (Array.isArray(args[0])) return args[0][idx - 1] ?? '';
      return args[0] ?? '';
    }
    if (fn === 'date') {
      const raw = args[0];
      if (typeof raw === 'number' && Number.isFinite(raw)) {
        return daysToIsoDate(raw);
      }
      const s = toStr(raw).trim();
      if (!s) return '';
      if (ISO_DATE_RE.test(s)) return s;
      const ms = Date.parse(s);
      return Number.isNaN(ms) ? '' : new Date(ms).toISOString().slice(0, 10);
    }
    if (fn === 'date-time') {
      const s = toStr(args[0]).trim();
      if (!s) return '';
      const ms = Date.parse(s);
      return Number.isNaN(ms) ? '' : new Date(ms).toISOString();
    }
    if (fn === 'format-date' || fn === 'format-date-time') {
      const raw = toStr(args[0]);
      const fmt = toStr(args[1]) || '%Y-%m-%d';
      const d = raw ? new Date(raw) : new Date();
      if (Number.isNaN(d.getTime())) return '';
      return fmt
        .replace(/%Y/g, String(d.getUTCFullYear()))
        .replace(/%m/g, String(d.getUTCMonth() + 1).padStart(2, '0'))
        .replace(/%d/g, String(d.getUTCDate()).padStart(2, '0'))
        .replace(/%H/g, String(d.getUTCHours()).padStart(2, '0'))
        .replace(/%M/g, String(d.getUTCMinutes()).padStart(2, '0'))
        .replace(/%S/g, String(d.getUTCSeconds()).padStart(2, '0'));
    }
    if (fn === 'decimal-date-time') {
      const raw = toStr(args[0]);
      if (!raw) return NaN;
      const ms = Date.parse(raw);
      return Number.isNaN(ms) ? NaN : ms / 86400000;
    }
    if (fn === 'coalesce') {
      for (const a of args) {
        if (a !== undefined && a !== null && String(a).trim() !== '' && !Number.isNaN(a)) {
          return a;
        }
      }
      return '';
    }
    if (fn === 'selected') {
      const hay = args[0];
      const needle = toStr(args[1]).trim();
      if (!needle) return false;
      if (Array.isArray(hay)) {
        return hay.map((x) => String(x).trim()).includes(needle);
      }
      return toStr(hay).split(/\s+/).filter(Boolean).includes(needle);
    }
    if (fn === 'count-selected') {
      const hay = args[0];
      if (Array.isArray(hay)) return hay.filter(Boolean).length;
      return toStr(hay).split(/\s+/).filter(Boolean).length;
    }
    if (fn === 'selected-at') {
      const hay = args[0];
      const idx = Math.floor(toNum(args[1]));
      const arr = Array.isArray(hay)
        ? hay.map(String)
        : toStr(hay).split(/\s+/).filter(Boolean);
      return arr[idx] ?? '';
    }
    if (fn === 'count') {
      const arg = args[0];
      if (Array.isArray(arg)) return arg.length;
      return arg ? 1 : 0;
    }
    if (fn === 'sum') {
      let total = 0;
      for (const a of args) {
        if (Array.isArray(a)) {
          for (const item of a) {
            const n = toNum(item);
            if (!Number.isNaN(n)) total += n;
          }
        } else {
          const n = toNum(a);
          if (!Number.isNaN(n)) total += n;
        }
      }
      return total;
    }
    if (fn === 'round') {
      const v = toNum(args[0]);
      const digits = args.length > 1 ? toNum(args[1]) : 0;
      if (Number.isNaN(v)) return NaN;
      const f = Math.pow(10, Number.isNaN(digits) ? 0 : digits);
      return Math.round(v * f) / f;
    }
    if (fn === 'int' || fn === 'floor') {
      const v = toNum(args[0]);
      return Number.isNaN(v) ? NaN : Math.floor(v);
    }
    if (fn === 'ceil') {
      const v = toNum(args[0]);
      return Number.isNaN(v) ? NaN : Math.ceil(v);
    }
    if (fn === 'abs') {
      const v = toNum(args[0]);
      return Number.isNaN(v) ? NaN : Math.abs(v);
    }
    if (fn === 'min') {
      const nums = args.flat().map(toNum).filter((n) => !Number.isNaN(n));
      return nums.length > 0 ? Math.min(...nums) : NaN;
    }
    if (fn === 'max') {
      const nums = args.flat().map(toNum).filter((n) => !Number.isNaN(n));
      return nums.length > 0 ? Math.max(...nums) : NaN;
    }
    if (fn === 'number') return toNum(args[0]);
    if (fn === 'string') return toStr(args[0]);
    if (fn === 'string-length') return toStr(args[0]).length;
    if (fn === 'contains') {
      return toStr(args[0]).toLowerCase().includes(toStr(args[1]).toLowerCase());
    }
    if (fn === 'starts-with') return toStr(args[0]).startsWith(toStr(args[1]));
    if (fn === 'ends-with') return toStr(args[0]).endsWith(toStr(args[1]));
    if (fn === 'concat') return args.map(toStr).join('');
    if (fn === 'substr') {
      const s = toStr(args[0]);
      const start = Math.max(0, Math.floor(toNum(args[1]) || 0));
      if (args.length > 2) {
        const end = Math.floor(toNum(args[2]));
        return s.slice(start, end);
      }
      return s.slice(start);
    }
    if (fn === 'regex') {
      const text = toStr(args[0]);
      const pat = toStr(args[1]);
      if (!pat) return true;
      try {
        return new RegExp(pat).test(text);
      } catch {
        return true;
      }
    }
    if (fn === 'today') return todayIso();
    if (fn === 'now') return new Date().toISOString();
    return '';
  };

  const parsePrimary = (): unknown => {
    const tok = peek();
    if (!tok) return '';
    if (tok.kind === 'num') {
      consume();
      return tok.value;
    }
    if (tok.kind === 'str') {
      consume();
      return tok.value;
    }
    if (tok.kind === 'dot') {
      consume();
      return ctx.currentValue ?? '';
    }
    if (tok.kind === 'dotdot') {
      consume();
      return '..';
    }
    if (tok.kind === 'var') {
      consume();
      if (peek()?.kind === 'lbrack') {
        consume();
        const predTokens: ExprToken[] = [];
        let depth = 1;
        while (peek() && depth > 0) {
          const t = consume();
          if (t.kind === 'lbrack') depth++;
          else if (t.kind === 'rbrack') {
            depth--;
            if (depth === 0) break;
          }
          predTokens.push(t);
        }
        const allVals: unknown[] = [];
        for (const v of Object.values(ctx.values)) {
          if (Array.isArray(v) && v.length > 0 && typeof v[0] === 'object' && v[0] !== null) {
            for (const row of v as KoboFormValues[]) {
              if (tok.name in row) allVals.push(row[tok.name]);
            }
          }
        }
        const candidates =
          allVals.length > 0 ? allVals : [resolveVar(tok.name, ctx)];
        return candidates.filter((item) =>
          toBool(
            evalTokenSlice(predTokens, {
              ...ctx,
              currentValue: item,
              outerCurrentValue: ctx.currentValue,
            })
          )
        );
      }
      return resolveVar(tok.name, ctx);
    }
    if (tok.kind === 'lparen') {
      consume();
      const val = parseOr();
      if (peek()?.kind === 'rparen') consume();
      return val;
    }
    if (tok.kind === 'ident') {
      consume();
      if (peek()?.kind === 'lparen') {
        consume();
        const args: unknown[] = [];
        const rawVarNames: (string | null)[] = [];
        if (peek()?.kind !== 'rparen') {
          const firstTok = peek();
          rawVarNames.push(firstTok?.kind === 'var' ? firstTok.name : null);
          args.push(parseOr());
          while (peek()?.kind === 'comma') {
            consume();
            const nextTok = peek();
            rawVarNames.push(nextTok?.kind === 'var' ? nextTok.name : null);
            args.push(parseOr());
          }
        }
        if (peek()?.kind === 'rparen') consume();
        return callFunction(tok.value, args, rawVarNames);
      }
      const lower = tok.value.toLowerCase();
      if (lower === 'true') return true;
      if (lower === 'false') return false;
      if (ctx.choiceAttrs && tok.value in ctx.choiceAttrs) {
        return ctx.choiceAttrs[tok.value];
      }
      if (ctx.choiceAttrs && lower in ctx.choiceAttrs) {
        return ctx.choiceAttrs[lower];
      }
      return resolveVar(tok.value, ctx);
    }
    consume();
    return '';
  };

  return parseOr();
}

export function evaluateXlsExpression(
  expression: string | undefined,
  ctx: XlsEvalContext
): unknown {
  if (!expression || !expression.trim()) return true;
  try {
    const tokens = tokenizeXlsExpr(expression);
    return evalTokenSlice(tokens, ctx);
  } catch {
    return true;
  }
}

export function isNodeRelevant(
  relevant: string | undefined,
  values: KoboFormValues,
  rowValues?: KoboFormValues,
  form?: KoboImportedForm,
  repeatIndex?: number
): boolean {
  if (!relevant || !relevant.trim()) return true;
  return toBool(
    evaluateXlsExpression(relevant, { values, rowValues, form, repeatIndex })
  );
}

export function filterChoicesForField(
  field: KoboQuestionNode,
  choicesMap: Record<string, KoboChoiceItem[]>,
  values: KoboFormValues,
  rowValues?: KoboFormValues,
  form?: KoboImportedForm,
  repeatIndex?: number,
  activeLanguage?: string
): KoboChoiceItem[] {
  let list: KoboChoiceItem[] = [];

  if (
    (field.type === 'select_one_from_file' ||
      field.type === 'select_multiple_from_file') &&
    field.fileSource
  ) {
    const csv = findCsvAttachment(form, field.fileSource);
    if (csv) {
      list = csv.rows
        .map((r) => {
          const name = r.name ?? r.id ?? r.code ?? Object.values(r)[0] ?? '';
          const label =
            r.label ?? r.nom ?? r.libelle ?? r.name ?? Object.values(r)[1] ?? name;
          const filters: Record<string, string> = {};
          for (const [k, v] of Object.entries(r)) {
            if (k !== 'name' && k !== 'label' && v) filters[k] = v;
          }
          return { name, label, filters };
        })
        .filter((c) => c.name);
    }
  } else {
    const raw = field.listName ? choicesMap[field.listName] ?? [] : [];
    list = raw.map((item) => ({
      ...item,
      label: getLocalizedText(item.label, item.labels, activeLanguage),
    }));
  }

  if (field.choiceFilter && field.choiceFilter.trim()) {
    list = list.filter((item) => {
      const choiceAttrs: Record<string, string> = {
        name: item.name,
        label: item.label,
        ...(item.filters ?? {}),
      };
      return toBool(
        evaluateXlsExpression(field.choiceFilter, {
          values,
          rowValues,
          choiceAttrs,
          form,
          repeatIndex,
          activeLanguage,
        })
      );
    });
  }

  if (field.randomize && list.length > 1) {
    const seed =
      field.randomizeSeed ??
      Array.from(field.name).reduce((acc, ch) => acc + ch.charCodeAt(0), 17);
    list = seededShuffle(list, seed);
  }

  return list;
}

export function interpolateXlsText(
  text: string | undefined,
  values: KoboFormValues,
  rowValues?: KoboFormValues,
  form?: KoboImportedForm,
  activeLanguage?: string
): string {
  if (!text) return '';
  return text.replace(/\$\{([^}]+)\}/g, (_, rawVarName: string) => {
    const varName = rawVarName.trim();
    const v = resolveVar(varName, { values, rowValues, form, activeLanguage });
    if (v === undefined || v === null || v === '') return '—';
    if (Array.isArray(v)) {
      if (form) {
        const fld = findFieldNode(form.nodes, varName);
        if (fld?.listName && form.choices[fld.listName]) {
          const map = new Map(
            form.choices[fld.listName].map((c) => [
              c.name,
              getLocalizedText(c.label, c.labels, activeLanguage),
            ])
          );
          return v.map((x) => map.get(String(x)) ?? String(x)).join(', ');
        }
      }
      return v.join(', ');
    }
    if (typeof v === 'object') {
      const o = v as Record<string, unknown>;
      if ('lat' in o && 'lng' in o) return `${o.lat}, ${o.lng}`;
      if ('areaHa' in o) return `${o.areaHa} ha`;
      if ('lengthMeters' in o) return `${o.lengthMeters} m`;
      if ('name' in o) return String(o.name);
    }
    if (form) {
      const fld = findFieldNode(form.nodes, varName);
      if (fld?.listName && form.choices[fld.listName]) {
        const found = form.choices[fld.listName].find((c) => c.name === String(v));
        if (found) return getLocalizedText(found.label, found.labels, activeLanguage);
      }
    }
    return String(v);
  });
}

// ============================================================================
// BUILD FORM TREE FROM STANDARD XLSFORM ROWS (survey + choices + settings)
// ============================================================================

function parseSurveyType(
  rawType: string,
  appearance: string
): {
  kind: 'begin_group' | 'end_group' | 'begin_repeat' | 'end_repeat' | 'field';
  fieldType?: KoboFieldType;
  listName?: string;
  fileSource?: string;
  orOther?: boolean;
  metaKind?: KoboMetaKind;
} {
  const cleaned = rawType.trim().replace(/\s+/g, ' ');
  const lower = cleaned.toLowerCase();

  if (lower === 'begin_group' || lower === 'begin group') return { kind: 'begin_group' };
  if (lower === 'end_group' || lower === 'end group') return { kind: 'end_group' };
  if (lower === 'begin_repeat' || lower === 'begin repeat') return { kind: 'begin_repeat' };
  if (lower === 'end_repeat' || lower === 'end repeat') return { kind: 'end_repeat' };

  const selOneFile = cleaned.match(/^select_one_from_file\s+([^\s]+)$/i);
  if (selOneFile) {
    return {
      kind: 'field',
      fieldType: 'select_one_from_file',
      fileSource: selOneFile[1],
    };
  }
  const selMulFile = cleaned.match(/^select_multiple_from_file\s+([^\s]+)$/i);
  if (selMulFile) {
    return {
      kind: 'field',
      fieldType: 'select_multiple_from_file',
      fileSource: selMulFile[1],
    };
  }

  const rankMatch = cleaned.match(/^rank\s+([^\s]+)$/i);
  if (rankMatch) {
    return { kind: 'field', fieldType: 'rank', listName: rankMatch[1] };
  }

  const selOne = cleaned.match(/^select_one\s+([^\s]+)(?:\s+(or_other))?$/i);
  if (selOne) {
    return {
      kind: 'field',
      fieldType: 'select_one',
      listName: selOne[1],
      orOther: Boolean(selOne[2]),
    };
  }

  const selMul = cleaned.match(/^select_multiple\s+([^\s]+)(?:\s+(or_other))?$/i);
  if (selMul) {
    return {
      kind: 'field',
      fieldType: 'select_multiple',
      listName: selMul[1],
      orOther: Boolean(selMul[2]),
    };
  }

  const metaKinds: KoboMetaKind[] = [
    'start',
    'end',
    'today',
    'deviceid',
    'username',
    'email',
    'phonenumber',
    'subscriberid',
    'simserial',
    'audit',
    'start-geopoint',
  ];
  if (metaKinds.includes(lower as KoboMetaKind)) {
    return { kind: 'field', fieldType: 'meta', metaKind: lower as KoboMetaKind };
  }
  if (lower === 'start_geopoint') {
    return { kind: 'field', fieldType: 'meta', metaKind: 'start-geopoint' };
  }

  const appLower = appearance.toLowerCase();
  if (lower === 'image' || lower === 'photo') {
    return {
      kind: 'field',
      fieldType: appLower.includes('signature') ? 'signature' : 'image',
    };
  }
  if (lower === 'signature') return { kind: 'field', fieldType: 'signature' };
  if (lower === 'audio' || lower === 'background-audio') {
    return { kind: 'field', fieldType: 'audio' };
  }
  if (lower === 'video') return { kind: 'field', fieldType: 'video' };
  if (lower === 'file') return { kind: 'field', fieldType: 'file' };
  if (lower === 'hidden') return { kind: 'field', fieldType: 'hidden' };
  if (lower === 'integer' || lower === 'int') return { kind: 'field', fieldType: 'integer' };
  if (lower === 'decimal' || lower === 'float' || lower === 'number') {
    return { kind: 'field', fieldType: 'decimal' };
  }
  if (lower === 'range') return { kind: 'field', fieldType: 'range' };
  if (lower === 'date') return { kind: 'field', fieldType: 'date' };
  if (lower === 'time') return { kind: 'field', fieldType: 'time' };
  if (lower === 'datetime') return { kind: 'field', fieldType: 'datetime' };
  if (lower === 'geopoint') return { kind: 'field', fieldType: 'geopoint' };
  if (lower === 'geotrace') return { kind: 'field', fieldType: 'geotrace' };
  if (lower === 'geoshape') return { kind: 'field', fieldType: 'geoshape' };
  if (lower === 'note') return { kind: 'field', fieldType: 'note' };
  if (lower === 'calculate') return { kind: 'field', fieldType: 'calculate' };
  if (lower === 'acknowledge') return { kind: 'field', fieldType: 'acknowledge' };
  if (lower === 'boolean' || lower === 'yes_no') return { kind: 'field', fieldType: 'boolean' };
  if (lower === 'rating') return { kind: 'field', fieldType: 'rating' };
  if (lower === 'text' || lower === 'string' || lower === 'barcode') {
    return { kind: 'field', fieldType: 'text' };
  }

  return { kind: 'field', fieldType: 'text' };
}

export function computeFormStats(
  nodes: KoboFormNode[],
  choices: Record<string, KoboChoiceItem[]>
): KoboFormStats {
  const stats: KoboFormStats = {
    totalQuestions: 0,
    requiredCount: 0,
    groupsCount: 0,
    repeatsCount: 0,
    choiceListsCount: Object.keys(choices).length,
    relevantRulesCount: 0,
    constraintRulesCount: 0,
    calculationsCount: 0,
    choiceFiltersCount: 0,
  };

  const walk = (list: KoboFormNode[]) => {
    for (const node of list) {
      if (node.kind === 'group') {
        if (node.bodyless || node.name.toLowerCase() === 'meta') continue;
        stats.groupsCount += 1;
        if (node.relevant) stats.relevantRulesCount += 1;
        walk(node.children);
      } else if (node.kind === 'repeat') {
        stats.repeatsCount += 1;
        if (node.relevant) stats.relevantRulesCount += 1;
        walk(node.children);
      } else {
        if (node.type === 'meta' || node.type === 'hidden') continue;
        if (node.type === 'calculate') {
          stats.calculationsCount += 1;
          continue;
        }
        stats.totalQuestions += 1;
        if (node.required) stats.requiredCount += 1;
        if (node.relevant) stats.relevantRulesCount += 1;
        if (node.constraint) stats.constraintRulesCount += 1;
        if (node.choiceFilter) stats.choiceFiltersCount += 1;
      }
    }
  };
  walk(nodes);
  return stats;
}

function extractMediaFromRow(row: Record<string, unknown>): KoboQuestionMedia | undefined {
  const image = strVal(
    row['media::image'] ?? row['image'] ?? Object.entries(row).find(([k]) => k.toLowerCase().startsWith('media::image'))?.[1]
  );
  const audio = strVal(
    row['media::audio'] ?? Object.entries(row).find(([k]) => k.toLowerCase().startsWith('media::audio'))?.[1]
  );
  const video = strVal(
    row['media::video'] ?? Object.entries(row).find(([k]) => k.toLowerCase().startsWith('media::video'))?.[1]
  );
  if (!image && !audio && !video) return undefined;
  return {
    ...(image ? { image } : {}),
    ...(audio ? { audio } : {}),
    ...(video ? { video } : {}),
  };
}

function buildFromXlsFormTables(params: {
  surveyRows: Record<string, unknown>[];
  choiceRows: Record<string, unknown>[];
  settingsRow?: Record<string, unknown>;
  sourceFormat: 'xlsform' | 'json';
  sourceFileName: string;
}): KoboParseResult {
  const diagnostics: KoboImportDiagnostic[] = [];
  const { surveyRows, choiceRows, settingsRow, sourceFormat, sourceFileName } = params;
  const langSet = new Set<string>();

  if (!surveyRows || surveyRows.length === 0) {
    diagnostics.push({
      severity: 'error',
      sheet: 'survey',
      message:
        'La feuille ou clé « survey » est vide ou introuvable. Vérifiez que votre fichier respecte le standard XLSForm.',
    });
    return { form: null, diagnostics };
  }

  // 1. Parse choices sheet
  const choices: Record<string, KoboChoiceItem[]> = {};
  choiceRows.forEach((row, idx) => {
    const norm: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(row)) norm[normalizeColKey(k)] = v;

    const listName = strVal(norm.list_name ?? norm.listname);
    const name = strVal(norm.name ?? norm.value);
    if (!listName && !name) return;
    if (!listName || !name) {
      diagnostics.push({
        severity: 'warning',
        sheet: 'choices',
        row: idx + 2,
        message: `Ligne ${idx + 2} ignorée dans choices : « list_name » ou « name » manquant.`,
      });
      return;
    }
    const labelLoc = extractLocalizedMapFromRow(row, 'label', langSet);
    const filters: Record<string, string> = {};
    for (const [rawK, rawV] of Object.entries(row)) {
      const lk = rawK.trim().toLowerCase();
      if (
        lk === 'list_name' ||
        lk === 'list name' ||
        lk === 'listname' ||
        lk === 'name' ||
        lk === 'value' ||
        lk === 'label' ||
        lk.startsWith('label::')
      ) {
        continue;
      }
      const fv = strVal(rawV);
      if (fv) filters[rawK.trim()] = fv;
    }
    if (!choices[listName]) choices[listName] = [];
    choices[listName].push({
      name,
      label: labelLoc.primary || name,
      ...(labelLoc.map ? { labels: labelLoc.map } : {}),
      ...(Object.keys(filters).length > 0 ? { filters } : {}),
    });
  });

  // 2. Parse survey sheet into hierarchical tree
  const rootNodes: KoboFormNode[] = [];
  const rawSurveyRows: KoboImportedSurveyRow[] = [];
  const containerStack: (KoboGroupNode | KoboRepeatNode)[] = [];
  const seenNames = new Set<string>();

  const pushNode = (node: KoboFormNode) => {
    if (containerStack.length > 0) {
      containerStack[containerStack.length - 1].children.push(node);
    } else {
      rootNodes.push(node);
    }
  };

  surveyRows.forEach((row, idx) => {
    const norm: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(row)) norm[normalizeColKey(k)] = v;

    const rawType = strVal(norm.type);
    const name = strVal(norm.name);
    const labelLoc = extractLocalizedMapFromRow(row, 'label', langSet);
    const hintLoc = extractLocalizedMapFromRow(row, 'hint', langSet);
    const guidanceLoc = extractLocalizedMapFromRow(row, 'guidance_hint', langSet);
    const required = truthyFlag(norm.required);
    const reqMsgLoc = extractLocalizedMapFromRow(row, 'required_message', langSet);
    const relevant = strVal(norm.relevant);
    const constraint = strVal(norm.constraint);
    const conMsgLoc = extractLocalizedMapFromRow(row, 'constraint_message', langSet);
    const calculation = strVal(norm.calculation);
    const trigger = strVal(norm.trigger);
    const defaultValue = strVal(norm.default);
    const appearance = strVal(norm.appearance);
    const choiceFilter = strVal(norm.choice_filter);
    const readOnly = truthyFlag(norm.read_only);
    const repeatCount = strVal(norm.repeat_count);
    const parameters = strVal(norm.parameters);
    const parsedParams = parseFieldParameters(parameters);
    const media = extractMediaFromRow(row);

    if (!rawType && !name && !labelLoc.primary) return;

    const effectiveRawType = rawType || (labelLoc.primary ? 'note' : '');
    if (!effectiveRawType) {
      diagnostics.push({
        severity: 'warning',
        sheet: 'survey',
        row: idx + 2,
        fieldName: name || undefined,
        message: `Ligne ${idx + 2} ignorée : colonne « type » non renseignée.`,
      });
      return;
    }

    rawSurveyRows.push({
      type: effectiveRawType,
      name,
      label: labelLoc.primary,
      hint: hintLoc.primary || undefined,
      guidance_hint: guidanceLoc.primary || undefined,
      required: required ? 'yes' : undefined,
      relevant: relevant || undefined,
      constraint: constraint || undefined,
      constraint_message: conMsgLoc.primary || undefined,
      calculation: calculation || undefined,
      trigger: trigger || undefined,
      default: defaultValue || undefined,
      appearance: appearance || undefined,
      choice_filter: choiceFilter || undefined,
      read_only: readOnly ? 'yes' : undefined,
      repeat_count: repeatCount || undefined,
      parameters: parameters || undefined,
    });

    const parsedType = parseSurveyType(effectiveRawType, appearance);

    if (parsedType.kind === 'begin_group') {
      const grp: KoboGroupNode = {
        kind: 'group',
        id: uid('grp'),
        name: name || `groupe_${idx + 1}`,
        label: labelLoc.primary || name || `Section ${idx + 1}`,
        labels: labelLoc.map,
        hint: hintLoc.primary || undefined,
        hints: hintLoc.map,
        relevant: relevant || undefined,
        appearance: appearance || undefined,
        bodyless: name.toLowerCase() === 'meta',
        children: [],
      };
      pushNode(grp);
      containerStack.push(grp);
      return;
    }

    if (parsedType.kind === 'end_group') {
      const top = containerStack[containerStack.length - 1];
      if (top && top.kind === 'group') {
        containerStack.pop();
      } else {
        diagnostics.push({
          severity: 'warning',
          sheet: 'survey',
          row: idx + 2,
          message: `Ligne ${idx + 2} : « end_group » sans « begin_group » correspondant.`,
        });
      }
      return;
    }

    if (parsedType.kind === 'begin_repeat') {
      const rep: KoboRepeatNode = {
        kind: 'repeat',
        id: uid('rep'),
        name: name || `repeat_${idx + 1}`,
        label: labelLoc.primary || name || `Bloc répétable ${idx + 1}`,
        labels: labelLoc.map,
        hint: hintLoc.primary || undefined,
        hints: hintLoc.map,
        relevant: relevant || undefined,
        repeatCount: repeatCount || undefined,
        children: [],
      };
      pushNode(rep);
      containerStack.push(rep);
      return;
    }

    if (parsedType.kind === 'end_repeat') {
      const top = containerStack[containerStack.length - 1];
      if (top && top.kind === 'repeat') {
        containerStack.pop();
      } else {
        diagnostics.push({
          severity: 'warning',
          sheet: 'survey',
          row: idx + 2,
          message: `Ligne ${idx + 2} : « end_repeat » sans « begin_repeat » correspondant.`,
        });
      }
      return;
    }

    const fieldType = parsedType.fieldType ?? 'text';
    let fieldName = name || `q_${idx + 1}`;
    if (!name && fieldType !== 'note' && fieldType !== 'meta') {
      diagnostics.push({
        severity: 'warning',
        sheet: 'survey',
        row: idx + 2,
        message: `Ligne ${idx + 2} (${effectiveRawType}) : « name » manquant, attribué en « ${fieldName} ».`,
      });
    }

    if (fieldType !== 'meta' && seenNames.has(fieldName)) {
      const disambiguated = `${fieldName}_${idx + 1}`;
      diagnostics.push({
        severity: 'warning',
        sheet: 'survey',
        row: idx + 2,
        fieldName: disambiguated,
        message: `Identifiant en doublon « ${fieldName} » renommé automatiquement en « ${disambiguated} ».`,
      });
      fieldName = disambiguated;
    }
    seenNames.add(fieldName);

    let resolvedListName = parsedType.listName;
    if (
      (fieldType === 'select_one' || fieldType === 'select_multiple' || fieldType === 'rank') &&
      resolvedListName
    ) {
      if (!choices[resolvedListName] || choices[resolvedListName].length === 0) {
        const caseInsensitiveKey = Object.keys(choices).find(
          (k) => k.toLowerCase() === resolvedListName!.toLowerCase()
        );
        if (caseInsensitiveKey && choices[caseInsensitiveKey]?.length > 0) {
          resolvedListName = caseInsensitiveKey;
        } else {
          choices[resolvedListName] = [
            { name: 'oui', label: 'Oui' },
            { name: 'non', label: 'Non' },
            { name: 'autre', label: 'Autre' },
          ];
          diagnostics.push({
            severity: 'warning',
            sheet: 'choices',
            row: idx + 2,
            fieldName,
            message: `La liste de choix « ${resolvedListName} » référencée par « ${fieldName} » était absente : options par défaut générées automatiquement.`,
          });
        }
      }
    }

    const qNode: KoboQuestionNode = {
      kind: 'field',
      id: uid('fld'),
      name: fieldName,
      rawType: effectiveRawType,
      type: fieldType,
      label: labelLoc.primary || fieldName,
      labels: labelLoc.map,
      hint: hintLoc.primary || undefined,
      hints: hintLoc.map,
      guidanceHint: guidanceLoc.primary || undefined,
      guidanceHints: guidanceLoc.map,
      required,
      requiredMessage: reqMsgLoc.primary || undefined,
      requiredMessages: reqMsgLoc.map,
      relevant: relevant || undefined,
      constraint: constraint || undefined,
      constraintMessage: conMsgLoc.primary || undefined,
      constraintMessages: conMsgLoc.map,
      calculation: calculation || undefined,
      trigger: trigger || undefined,
      defaultValue: defaultValue || undefined,
      appearance: appearance || undefined,
      readOnly,
      listName: resolvedListName,
      fileSource: parsedType.fileSource,
      orOther: parsedType.orOther,
      choiceFilter: choiceFilter || undefined,
      rangeParams: fieldType === 'range' ? parseRangeParameters(parameters) : undefined,
      ...parsedParams,
      media,
      metaKind: parsedType.metaKind,
    };

    pushNode(qNode);
  });

  if (containerStack.length > 0) {
    diagnostics.push({
      severity: 'warning',
      sheet: 'survey',
      message: `${containerStack.length} groupe(s) ou répétition(s) ont été fermés automatiquement.`,
    });
  }

  // 3. Parse settings sheet
  const normSet: Record<string, unknown> = {};
  if (settingsRow) {
    for (const [k, v] of Object.entries(settingsRow)) normSet[normalizeColKey(k)] = v;
  }

  const baseFileName = sourceFileName.replace(/\.(xlsx|xls|json|csv)$/i, '');
  const title =
    strVal(normSet.form_title ?? normSet.title) || baseFileName || 'Formulaire importé';
  const formId =
    strVal(normSet.form_id ?? normSet.id_string ?? normSet.code) ||
    baseFileName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '') ||
    `form_${Date.now()}`;
  const version = strVal(normSet.version) || '1.0';
  const defaultLanguage = strVal(normSet.default_language) || 'Français (fr)';
  if (langSet.size > 0 && defaultLanguage) langSet.add(defaultLanguage);
  const languages = Array.from(langSet);

  const style = strVal(normSet.style) || undefined;
  const instanceName = strVal(normSet.instance_name) || undefined;
  const allowChoiceDuplicates = truthyFlag(normSet.allow_choice_duplicates);
  const submissionUrl = strVal(normSet.submission_url) || undefined;
  const publicKey = strVal(normSet.public_key) || undefined;
  const description = strVal(normSet.description) || undefined;

  const stats = computeFormStats(rootNodes, choices);
  if (stats.totalQuestions === 0 && stats.calculationsCount === 0) {
    diagnostics.push({
      severity: 'error',
      sheet: 'survey',
      message: 'Aucune question exploitable trouvée dans la feuille « survey ».',
    });
  }

  const hasBlockingErrors = diagnostics.some((d) => d.severity === 'error');
  const stamp = nowIsoStamp();

  const form: KoboImportedForm | null = hasBlockingErrors
    ? null
    : {
        id: uid('kobo'),
        formId,
        title,
        description,
        version,
        defaultLanguage,
        languages: languages.length > 0 ? languages : undefined,
        style,
        instanceName,
        allowChoiceDuplicates: allowChoiceDuplicates || undefined,
        submissionUrl,
        publicKey,
        sourceFormat,
        sourceFileName,
        importedAt: stamp,
        updatedAt: stamp,
        nodes: rootNodes,
        choices,
        rawSurveyRows,
        csvAttachments: [],
        drafts: [],
        stats,
        submissions: [],
      };

  return { form, diagnostics };
}

function buildFormFromFlatTabularSheet(
  rows: Record<string, unknown>[],
  sourceFileName: string
): KoboParseResult {
  const baseFileName = sourceFileName.replace(/\.(xlsx|xls|csv|json)$/i, '');
  const headers = Array.from(
    rows.reduce((acc, r) => {
      Object.keys(r).forEach((k) => {
        if (k && !k.startsWith('__EMPTY')) acc.add(k.trim());
      });
      return acc;
    }, new Set<string>())
  );

  if (headers.length === 0) {
    return {
      form: null,
      diagnostics: [
        {
          severity: 'error',
          sheet: 'survey',
          message: 'Aucune colonne exploitable trouvée dans ce fichier.',
        },
      ],
    };
  }

  const nodes: KoboFormNode[] = [];
  const rawSurveyRows: KoboImportedSurveyRow[] = [];
  const headerToFieldName: Record<string, string> = {};
  const usedNames = new Set<string>();

  headers.forEach((header, idx) => {
    let cleanName = header
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
    if (!cleanName || /^\d/.test(cleanName)) cleanName = `col_${idx + 1}`;
    if (usedNames.has(cleanName)) cleanName = `${cleanName}_${idx + 1}`;
    usedNames.add(cleanName);
    headerToFieldName[header] = cleanName;

    // Infer field type from non-empty column values
    const sampleVals = rows
      .map((r) => r[header])
      .filter((v) => v !== undefined && v !== null && String(v).trim() !== '')
      .slice(0, 25);

    let inferredType: KoboFieldType = 'text';
    if (
      sampleVals.length > 0 &&
      sampleVals.every((v) => typeof v === 'number' || /^-?\d+([.,]\d+)?$/.test(String(v).trim()))
    ) {
      const hasDecimals = sampleVals.some((v) => /[.,]/.test(String(v)));
      inferredType = hasDecimals ? 'decimal' : 'integer';
    } else if (
      sampleVals.length > 0 &&
      sampleVals.every((v) => /^\d{4}-\d{2}-\d{2}/.test(String(v).trim()))
    ) {
      inferredType = 'date';
    }

    rawSurveyRows.push({
      type: inferredType,
      name: cleanName,
      label: header,
    });

    nodes.push({
      kind: 'field',
      id: uid('fld'),
      name: cleanName,
      rawType: inferredType,
      type: inferredType,
      label: header,
      required: false,
    });
  });

  const stamp = nowIsoStamp();
  const submissions: KoboSubmissionRecord[] = rows
    .filter((r) =>
      Object.values(r).some((v) => v !== undefined && v !== null && String(v).trim() !== '')
    )
    .map((r, rIdx) => {
      const values: KoboFormValues = {};
      const flatCells: Record<string, string> = {};
      for (const h of headers) {
        const fn = headerToFieldName[h];
        const raw = r[h];
        values[fn] = raw === undefined || raw === null ? '' : raw;
        flatCells[fn] = raw === undefined || raw === null ? '' : String(raw);
      }
      return {
        id: uid('sub'),
        uuid: generateUuidV4(),
        code: `SUB-${String(rIdx + 1).padStart(3, '0')}`,
        formVersion: '1.0',
        submittedAt: stamp,
        submittedBy: 'Import fichier',
        status: 'valide' as const,
        values,
        flatCells,
      };
    });

  const stats = computeFormStats(nodes, {});
  const formId =
    baseFileName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '') || `form_${Date.now()}`;

  return {
    form: {
      id: uid('kobo'),
      formId,
      title: baseFileName || 'Formulaire importé',
      description: `Formulaire généré automatiquement depuis ${sourceFileName} (${submissions.length} réponse(s) importée(s)).`,
      version: '1.0',
      defaultLanguage: 'Français (fr)',
      sourceFormat: 'xlsform',
      sourceFileName,
      importedAt: stamp,
      updatedAt: stamp,
      nodes,
      choices: {},
      rawSurveyRows,
      csvAttachments: [],
      drafts: [],
      stats,
      submissions,
    },
    diagnostics:
      submissions.length > 0
        ? [
            {
              severity: 'warning',
              sheet: 'survey',
              message: `Tableur de données détecté : ${headers.length} question(s) générée(s) et ${submissions.length} réponse(s) pré-chargée(s).`,
            },
          ]
        : [],
  };
}

// ============================================================================
// PUBLIC IMPORT PARSERS (.xlsx / .xls / .csv XLSForm AND .json)
// ============================================================================

export async function parseXlsFormFile(file: File): Promise<KoboParseResult> {
  try {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array' });

    const findSheet = (targets: string[]): XLSX.WorkSheet | undefined => {
      const match = workbook.SheetNames.find((n) =>
        targets.includes(n.trim().toLowerCase())
      );
      return match ? workbook.Sheets[match] : undefined;
    };

    let surveySheet = findSheet(['survey', 'questionnaire', 'questions']);
    if (!surveySheet) {
      // Search for any sheet that has a 'type' and ('name' or 'label') column
      for (const sheetName of workbook.SheetNames) {
        const candidate = workbook.Sheets[sheetName];
        const sampleRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(candidate, {
          defval: '',
        });
        if (sampleRows.length > 0) {
          const keys = Object.keys(sampleRows[0]).map((k) => normalizeColKey(k));
          if (keys.includes('type') && (keys.includes('name') || keys.some((k) => k.startsWith('label')))) {
            surveySheet = candidate;
            break;
          }
        }
      }
    }

    const fallbackFirstSheet = workbook.Sheets[workbook.SheetNames[0]];
    const targetSheet = surveySheet ?? fallbackFirstSheet;

    if (!targetSheet) {
      return {
        form: null,
        diagnostics: [
          {
            severity: 'error',
            sheet: 'survey',
            message: 'Impossible de lire une feuille dans ce classeur Excel.',
          },
        ],
      };
    }

    const surveyRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(targetSheet, {
      defval: '',
    });

    // Check if targetSheet is actually a flat data table rather than an XLSForm survey sheet
    const firstRowKeys =
      surveyRows.length > 0
        ? Object.keys(surveyRows[0]).map((k) => normalizeColKey(k))
        : [];
    const hasXlsFormTypeCol = firstRowKeys.includes('type');

    if (!hasXlsFormTypeCol && surveyRows.length > 0) {
      return buildFormFromFlatTabularSheet(surveyRows, file.name);
    }

    const choicesSheet = findSheet(['choices', 'choix', 'listes']);
    const settingsSheet = findSheet(['settings', 'parametres', 'paramètres']);

    const choiceRows = choicesSheet
      ? XLSX.utils.sheet_to_json<Record<string, unknown>>(choicesSheet, { defval: '' })
      : [];
    const settingsRows = settingsSheet
      ? XLSX.utils.sheet_to_json<Record<string, unknown>>(settingsSheet, { defval: '' })
      : [];

    return buildFromXlsFormTables({
      surveyRows,
      choiceRows,
      settingsRow: settingsRows[0],
      sourceFormat: 'xlsform',
      sourceFileName: file.name,
    });
  } catch (err) {
    return {
      form: null,
      diagnostics: [
        {
          severity: 'error',
          sheet: 'survey',
          message: `Erreur de lecture du fichier : ${
            err instanceof Error ? err.message : 'fichier corrompu ou format non reconnu'
          }.`,
        },
      ],
    };
  }
}

export async function parseJsonFormFile(file: File): Promise<KoboParseResult> {
  try {
    const rawText = await file.text();
    const parsed = JSON.parse(rawText) as Record<string, unknown>;

    // Format A: KoboToolbox API Asset JSON ({ name, uid, content: { survey, choices, settings } })
    if (
      parsed.content &&
      typeof parsed.content === 'object' &&
      Array.isArray((parsed.content as Record<string, unknown>).survey)
    ) {
      const content = parsed.content as Record<string, unknown>;
      const surveyRows = (content.survey as Record<string, unknown>[]).map((r) => ({
        ...r,
        label: Array.isArray(r.label) ? r.label[0] : r.label,
        hint: Array.isArray(r.hint) ? r.hint[0] : r.hint,
        constraint_message: Array.isArray(r.constraint_message)
          ? r.constraint_message[0]
          : r.constraint_message,
      }));
      const choiceRows = Array.isArray(content.choices)
        ? (content.choices as Record<string, unknown>[]).map((c) => ({
            ...c,
            label: Array.isArray(c.label) ? c.label[0] : c.label,
          }))
        : [];
      const setArr = Array.isArray(content.settings)
        ? (content.settings as Record<string, unknown>[])
        : [];
      const settingsRow: Record<string, unknown> = {
        ...(setArr[0] ?? {}),
        form_title: strVal(parsed.name) || strVal(setArr[0]?.form_title),
        form_id: strVal(parsed.uid) || strVal(setArr[0]?.form_id),
      };
      return buildFromXlsFormTables({
        surveyRows,
        choiceRows,
        settingsRow,
        sourceFormat: 'json',
        sourceFileName: file.name,
      });
    }

    // Format B: Standard XLSForm-JSON ({ settings, survey: [...], choices: [...] })
    if (Array.isArray(parsed.survey)) {
      const settingsRow = Array.isArray(parsed.settings)
        ? (parsed.settings[0] as Record<string, unknown>)
        : ((parsed.settings as Record<string, unknown>) ?? {
            form_title: parsed.title ?? parsed.form_title,
            form_id: parsed.form_id ?? parsed.code ?? parsed.id,
            version: parsed.version,
            description: parsed.description,
            style: parsed.style,
            instance_name: parsed.instance_name,
          });
      const choiceRows = Array.isArray(parsed.choices)
        ? (parsed.choices as Record<string, unknown>[])
        : [];
      return buildFromXlsFormTables({
        surveyRows: parsed.survey as Record<string, unknown>[],
        choiceRows,
        settingsRow,
        sourceFormat: 'json',
        sourceFileName: file.name,
      });
    }

    // Format C: Already exported KoboImportedForm JSON ({ nodes, choices, title, formId })
    if (Array.isArray(parsed.nodes) && typeof parsed.title === 'string') {
      const nodes = parsed.nodes as KoboFormNode[];
      const choices = (parsed.choices as Record<string, KoboChoiceItem[]>) ?? {};
      const stats = computeFormStats(nodes, choices);
      const stamp = nowIsoStamp();
      return {
        form: {
          id: uid('kobo'),
          formId: strVal(parsed.formId) || `json_${Date.now()}`,
          title: strVal(parsed.title),
          description: strVal(parsed.description) || undefined,
          version: strVal(parsed.version) || '1.0',
          defaultLanguage: strVal(parsed.defaultLanguage) || 'Français (fr)',
          languages: Array.isArray(parsed.languages)
            ? (parsed.languages as string[])
            : undefined,
          style: strVal(parsed.style) || undefined,
          instanceName: strVal(parsed.instanceName) || undefined,
          sourceFormat: 'json',
          sourceFileName: file.name,
          importedAt: stamp,
          updatedAt: stamp,
          nodes,
          choices,
          rawSurveyRows: Array.isArray(parsed.rawSurveyRows)
            ? (parsed.rawSurveyRows as KoboImportedSurveyRow[])
            : [],
          csvAttachments: [],
          drafts: [],
          stats,
          submissions: [],
        },
        diagnostics: [],
      };
    }

    // Format D: Legacy structured JSON ({ title, sections: [{ title, fields: [...] }] })
    if (Array.isArray(parsed.sections)) {
      const surveyRows: Record<string, unknown>[] = [];
      const choiceRows: Record<string, unknown>[] = [];
      const sections = parsed.sections as Record<string, unknown>[];

      sections.forEach((sec, sIdx) => {
        const grpName = `section_${sIdx + 1}`;
        surveyRows.push({
          type: 'begin_group',
          name: grpName,
          label: strVal(sec.title) || `Section ${sIdx + 1}`,
          hint: strVal(sec.description),
        });
        const fields = Array.isArray(sec.fields)
          ? (sec.fields as Record<string, unknown>[])
          : [];
        fields.forEach((f) => {
          const fName = strVal(f.name) || `q_${Math.random().toString(36).slice(2, 6)}`;
          const fType = strVal(f.type) || 'text';
          let xlsType = fType;
          if (
            (fType === 'select_one' || fType === 'select_multiple') &&
            Array.isArray(f.options)
          ) {
            const listName = `list_${fName}`;
            xlsType = `${fType} ${listName}`;
            (f.options as Record<string, unknown>[]).forEach((o) => {
              choiceRows.push({
                list_name: listName,
                name: strVal(o.value ?? o.name),
                label: strVal(o.label ?? o.value ?? o.name),
              });
            });
          } else if (fType === 'textarea') {
            xlsType = 'text';
          } else if (fType === 'percentage') {
            xlsType = 'decimal';
          } else if (fType === 'photo') {
            xlsType = 'image';
          }
          surveyRows.push({
            type: xlsType,
            name: fName,
            label: strVal(f.label) || fName,
            hint: strVal(f.hint),
            required: f.required ? 'yes' : '',
            relevant: strVal(f.relevant),
            constraint: strVal(f.constraint),
            constraint_message: strVal(f.constraint_message),
            calculation: strVal(f.calculation ?? f.formula),
            default: strVal(f.default ?? f.defaultValue),
            appearance: fType === 'textarea' ? 'multiline' : strVal(f.appearance),
          });
        });
        surveyRows.push({ type: 'end_group', name: grpName });
      });

      return buildFromXlsFormTables({
        surveyRows,
        choiceRows,
        settingsRow: {
          form_title: strVal(parsed.title) || file.name.replace(/\.json$/i, ''),
          form_id: strVal(parsed.code ?? parsed.id),
          version: strVal(parsed.version) || '1.0',
          description: strVal(parsed.description),
        },
        sourceFormat: 'json',
        sourceFileName: file.name,
      });
    }

    // Format E: Official pyxform / ODK XForm JSON ({ type: "survey", children: [...], choices?: { ... } })
    if (Array.isArray(parsed.children)) {
      const diagnostics: KoboImportDiagnostic[] = [];
      const defaultLanguage = strVal(parsed.default_language) || 'Français (fr)';
      const langSet = new Set<string>();
      const choices: Record<string, KoboChoiceItem[]> = {};
      const rawSurveyRows: KoboImportedSurveyRow[] = [];

      const registerChoiceList = (
        listName: string,
        rawItems: Record<string, unknown>[]
      ) => {
        if (!listName || !Array.isArray(rawItems) || rawItems.length === 0) return;
        const parsedItems: KoboChoiceItem[] = [];
        for (const item of rawItems) {
          const cName = strVal(item.name ?? item.value);
          if (!cName) continue;
          const labelLoc = extractLocalizedMapFromObj(
            item.label,
            defaultLanguage,
            langSet
          );
          const filters: Record<string, string> = {};
          for (const [k, v] of Object.entries(item)) {
            if (k === 'name' || k === 'value' || k === 'label') continue;
            const fv = strVal(v);
            if (fv) filters[k] = fv;
          }
          parsedItems.push({
            name: cName,
            label: labelLoc.primary || cName,
            ...(labelLoc.map ? { labels: labelLoc.map } : {}),
            ...(Object.keys(filters).length > 0 ? { filters } : {}),
          });
        }
        if (parsedItems.length > 0 && !choices[listName]) {
          choices[listName] = parsedItems;
        }
      };

      if (
        parsed.choices &&
        typeof parsed.choices === 'object' &&
        !Array.isArray(parsed.choices)
      ) {
        for (const [listName, items] of Object.entries(
          parsed.choices as Record<string, unknown>
        )) {
          if (Array.isArray(items)) {
            registerChoiceList(listName, items as Record<string, unknown>[]);
          }
        }
      }

      const convertPyxChildren = (
        rawChildren: Record<string, unknown>[]
      ): KoboFormNode[] => {
        const nodes: KoboFormNode[] = [];
        for (let idx = 0; idx < rawChildren.length; idx++) {
          const ch = rawChildren[idx];
          const rawType = strVal(ch.type);
          const lowerType = rawType.toLowerCase();
          const name = strVal(ch.name) || `q_${idx + 1}`;
          const bind = (ch.bind && typeof ch.bind === 'object'
            ? ch.bind
            : {}) as Record<string, unknown>;
          const control = (ch.control && typeof ch.control === 'object'
            ? ch.control
            : {}) as Record<string, unknown>;

          const labelLoc = extractLocalizedMapFromObj(ch.label, defaultLanguage, langSet);
          const hintLoc = extractLocalizedMapFromObj(ch.hint, defaultLanguage, langSet);
          const guidanceLoc = extractLocalizedMapFromObj(
            ch.guidance_hint ?? control.guidance_hint,
            defaultLanguage,
            langSet
          );
          const required = truthyFlag(bind.required ?? ch.required);
          const reqMsgLoc = extractLocalizedMapFromObj(
            bind['jr:requiredMsg'] ?? ch.required_message,
            defaultLanguage,
            langSet
          );
          const relevant = strVal(bind.relevant ?? ch.relevant);
          const constraint = strVal(bind.constraint ?? ch.constraint);
          const conMsgLoc = extractLocalizedMapFromObj(
            bind['jr:constraintMsg'] ?? ch.constraint_message,
            defaultLanguage,
            langSet
          );
          const calculation = strVal(bind.calculate ?? ch.calculation);
          const trigger = strVal(ch.trigger);
          const defaultValue = strVal(ch.default);
          const appearance = strVal(control.appearance ?? ch.appearance);
          const choiceFilter = strVal(ch.choice_filter);
          const readOnly = truthyFlag(bind.readonly ?? ch.read_only);
          const repeatCount = strVal(control['jr:count'] ?? ch.repeat_count);
          const paramsStr = typeof ch.parameters === 'string' ? ch.parameters : '';
          const parsedParams = parseFieldParameters(paramsStr);
          if (!parsedParams.maxPixels && bind['orx:max-pixels']) {
            parsedParams.maxPixels = Number(bind['orx:max-pixels']);
          }
          if (!parsedParams.trackChanges && truthyFlag(bind['odk:track-changes'])) {
            parsedParams.trackChanges = true;
          }

          let media: KoboQuestionMedia | undefined;
          if (ch.media && typeof ch.media === 'object') {
            const m = ch.media as Record<string, unknown>;
            const img = pickLocalizedObject(m.image, defaultLanguage);
            const aud = pickLocalizedObject(m.audio, defaultLanguage);
            const vid = pickLocalizedObject(m.video, defaultLanguage);
            if (img || aud || vid) {
              media = {
                ...(img ? { image: img } : {}),
                ...(aud ? { audio: aud } : {}),
                ...(vid ? { video: vid } : {}),
              };
            }
          }

          if (lowerType === 'group') {
            const isBodyless =
              truthyFlag(control.bodyless) || name.toLowerCase() === 'meta';
            if (isBodyless) continue;

            rawSurveyRows.push({
              type: 'begin_group',
              name,
              label: labelLoc.primary || name,
              hint: hintLoc.primary || undefined,
              relevant: relevant || undefined,
              appearance: appearance || undefined,
            });
            const subChildren = Array.isArray(ch.children)
              ? convertPyxChildren(ch.children as Record<string, unknown>[])
              : [];
            rawSurveyRows.push({ type: 'end_group', name, label: '' });

            nodes.push({
              kind: 'group',
              id: uid('grp'),
              name,
              label: labelLoc.primary || name,
              labels: labelLoc.map,
              hint: hintLoc.primary || undefined,
              hints: hintLoc.map,
              relevant: relevant || undefined,
              appearance: appearance || undefined,
              children: subChildren,
            });
            continue;
          }

          if (lowerType === 'repeat') {
            rawSurveyRows.push({
              type: 'begin_repeat',
              name,
              label: labelLoc.primary || name,
              hint: hintLoc.primary || undefined,
              relevant: relevant || undefined,
              repeat_count: repeatCount || undefined,
            });
            const subChildren = Array.isArray(ch.children)
              ? convertPyxChildren(ch.children as Record<string, unknown>[])
              : [];
            rawSurveyRows.push({ type: 'end_repeat', name, label: '' });

            nodes.push({
              kind: 'repeat',
              id: uid('rep'),
              name,
              label: labelLoc.primary || name,
              labels: labelLoc.map,
              hint: hintLoc.primary || undefined,
              hints: hintLoc.map,
              relevant: relevant || undefined,
              repeatCount: repeatCount || undefined,
              children: subChildren,
            });
            continue;
          }

          let normalizedXlsType = rawType;
          const listName = strVal(ch.list_name ?? ch.itemset);
          if (
            lowerType === 'select one' ||
            lowerType === 'select_one' ||
            lowerType.startsWith('select one ')
          ) {
            const ln = listName || `list_${name}`;
            if (Array.isArray(ch.choices)) {
              registerChoiceList(ln, ch.choices as Record<string, unknown>[]);
            }
            normalizedXlsType = `select_one ${ln}`;
          } else if (
            lowerType === 'select all that apply' ||
            lowerType === 'select_multiple' ||
            lowerType.startsWith('select multiple')
          ) {
            const ln = listName || `list_${name}`;
            if (Array.isArray(ch.choices)) {
              registerChoiceList(ln, ch.choices as Record<string, unknown>[]);
            }
            normalizedXlsType = `select_multiple ${ln}`;
          } else if (lowerType === 'rank' && listName) {
            if (Array.isArray(ch.choices)) {
              registerChoiceList(listName, ch.choices as Record<string, unknown>[]);
            }
            normalizedXlsType = `rank ${listName}`;
          }

          const parsedType = parseSurveyType(normalizedXlsType, appearance);
          const fieldType = parsedType.fieldType ?? 'text';

          rawSurveyRows.push({
            type: normalizedXlsType,
            name,
            label: labelLoc.primary,
            hint: hintLoc.primary || undefined,
            guidance_hint: guidanceLoc.primary || undefined,
            required: required ? 'yes' : undefined,
            relevant: relevant || undefined,
            constraint: constraint || undefined,
            constraint_message: conMsgLoc.primary || undefined,
            calculation: calculation || undefined,
            trigger: trigger || undefined,
            default: defaultValue || undefined,
            appearance: appearance || undefined,
            choice_filter: choiceFilter || undefined,
            read_only: readOnly ? 'yes' : undefined,
            parameters: paramsStr || undefined,
          });

          nodes.push({
            kind: 'field',
            id: uid('fld'),
            name,
            rawType: normalizedXlsType,
            type: fieldType,
            label: labelLoc.primary || name,
            labels: labelLoc.map,
            hint: hintLoc.primary || undefined,
            hints: hintLoc.map,
            guidanceHint: guidanceLoc.primary || undefined,
            guidanceHints: guidanceLoc.map,
            required,
            requiredMessage: reqMsgLoc.primary || undefined,
            requiredMessages: reqMsgLoc.map,
            relevant: relevant || undefined,
            constraint: constraint || undefined,
            constraintMessage: conMsgLoc.primary || undefined,
            constraintMessages: conMsgLoc.map,
            calculation: calculation || undefined,
            trigger: trigger || undefined,
            defaultValue: defaultValue || undefined,
            appearance: appearance || undefined,
            readOnly,
            listName: parsedType.listName,
            fileSource: parsedType.fileSource,
            orOther: parsedType.orOther,
            choiceFilter: choiceFilter || undefined,
            rangeParams:
              fieldType === 'range' ? parseRangeParameters(paramsStr) : undefined,
            ...parsedParams,
            media,
            metaKind: parsedType.metaKind,
          });
        }
        return nodes;
      };

      const rootNodes = convertPyxChildren(
        parsed.children as Record<string, unknown>[]
      );
      const stats = computeFormStats(rootNodes, choices);
      if (stats.totalQuestions === 0 && stats.calculationsCount === 0) {
        diagnostics.push({
          severity: 'error',
          sheet: 'json',
          message: 'Aucune question exploitable trouvée dans « children ».',
        });
        return { form: null, diagnostics };
      }

      const languages = Array.from(langSet);
      const baseFileName = file.name.replace(/\.json$/i, '');
      const stamp = nowIsoStamp();
      return {
        form: {
          id: uid('kobo'),
          formId: strVal(parsed.id_string ?? parsed.name) || baseFileName,
          title: strVal(parsed.title) || baseFileName || 'Formulaire importé',
          description: strVal(parsed.description) || undefined,
          version: strVal(parsed.version) || '1.0',
          defaultLanguage,
          languages: languages.length > 0 ? languages : undefined,
          style: strVal(parsed.style) || undefined,
          instanceName: strVal(parsed.instance_name) || undefined,
          allowChoiceDuplicates: truthyFlag(parsed.allow_choice_duplicates) || undefined,
          submissionUrl: strVal(parsed.submission_url) || undefined,
          publicKey: strVal(parsed.public_key) || undefined,
          sourceFormat: 'json',
          sourceFileName: file.name,
          importedAt: stamp,
          updatedAt: stamp,
          nodes: rootNodes,
          choices,
          rawSurveyRows,
          csvAttachments: [],
          drafts: [],
          stats,
          submissions: [],
        },
        diagnostics,
      };
    }

    return {
      form: null,
      diagnostics: [
        {
          severity: 'error',
          sheet: 'json',
          message:
            'Structure JSON non reconnue. Le fichier doit respecter le format XLSForm-JSON, ODK (« children ») ou « sections ».',
        },
      ],
    };
  } catch (err) {
    return {
      form: null,
      diagnostics: [
        {
          severity: 'error',
          sheet: 'json',
          message: `JSON invalide : ${
            err instanceof Error ? err.message : 'syntaxe incorrecte'
          }.`,
        },
      ],
    };
  }
}

export async function parseImportedFormFile(file: File): Promise<KoboParseResult> {
  const lower = file.name.toLowerCase();
  const mime = (file.type || '').toLowerCase();
  if (lower.endsWith('.json') || mime.includes('json')) {
    return parseJsonFormFile(file);
  }
  if (
    lower.endsWith('.xlsx') ||
    lower.endsWith('.xls') ||
    lower.endsWith('.csv') ||
    mime.includes('spreadsheet') ||
    mime.includes('excel') ||
    mime.includes('csv')
  ) {
    return parseXlsFormFile(file);
  }
  // Content-sniff fallback for mobile OS file pickers that strip extensions
  try {
    const head = (await file.slice(0, 64).text()).trim();
    if (head.startsWith('{') || head.startsWith('[')) {
      return parseJsonFormFile(file);
    }
    return parseXlsFormFile(file);
  } catch {
    return parseXlsFormFile(file);
  }
}

// ============================================================================
// INITIAL VALUES, RECOMPUTATION (with trigger + once() + repeat_count) & VALIDATION
// ============================================================================

function resolveDefaultFieldValue(field: KoboQuestionNode): unknown {
  if (field.defaultValue !== undefined && field.defaultValue !== '') {
    const dv = field.defaultValue.trim();
    if (dv.toLowerCase() === 'today()') return todayIso();
    if (dv.toLowerCase() === 'now()') return new Date().toISOString();
    if (
      field.type === 'select_multiple' ||
      field.type === 'select_multiple_from_file' ||
      field.type === 'rank'
    ) {
      return dv.split(/\s+/).filter(Boolean);
    }
    if (field.type === 'boolean' || field.type === 'acknowledge') {
      return truthyFlag(dv);
    }
    return dv;
  }
  if (field.type === 'date') return todayIso();
  if (field.type === 'time') return nowTimeHm();
  if (
    field.type === 'select_multiple' ||
    field.type === 'select_multiple_from_file' ||
    field.type === 'rank'
  ) {
    return [];
  }
  return '';
}

export function buildInitialRepeatRow(nodes: KoboFormNode[]): KoboFormValues {
  const row: KoboFormValues = {};
  const initList = (list: KoboFormNode[]) => {
    for (const n of list) {
      if (n.kind === 'group') {
        initList(n.children);
      } else if (n.kind === 'field') {
        if (n.type === 'note' || n.type === 'meta') continue;
        row[n.name] = resolveDefaultFieldValue(n);
      }
    }
  };
  initList(nodes);
  return row;
}

export function buildInitialKoboValues(form: KoboImportedForm): KoboFormValues {
  const values: KoboFormValues = {};
  const initList = (list: KoboFormNode[]) => {
    for (const n of list) {
      if (n.kind === 'group') {
        if (n.bodyless || n.name.toLowerCase() === 'meta') continue;
        initList(n.children);
      } else if (n.kind === 'repeat') {
        values[n.name] = n.repeatCount ? [] : [buildInitialRepeatRow(n.children)];
      } else if (n.kind === 'field') {
        if (n.type === 'note') continue;
        if (n.type === 'meta') {
          if (n.metaKind === 'start') values[n.name] = new Date().toISOString();
          else if (n.metaKind === 'today') values[n.name] = todayIso();
          else if (n.metaKind === 'deviceid') values[n.name] = 'web-agristock';
          else if (n.metaKind === 'username') values[n.name] = 'enqueteur_terrain';
          else if (n.metaKind === 'email') values[n.name] = '';
          else if (n.metaKind === 'phonenumber') values[n.name] = '';
          else if (n.metaKind === 'subscriberid' || n.metaKind === 'simserial') {
            values[n.name] = 'web-session';
          }
          continue;
        }
        values[n.name] = resolveDefaultFieldValue(n);
      }
    }
  };
  initList(form.nodes);
  return recomputeKoboCalculations(form, values);
}

export function recomputeKoboCalculations(
  form: KoboImportedForm,
  values: KoboFormValues,
  changedFieldName?: string,
  activeLanguage?: string
): KoboFormValues {
  const next: KoboFormValues = { ...values };

  const shouldEvalTrigger = (field: KoboQuestionNode): boolean => {
    if (!field.trigger || !changedFieldName) return true;
    const m = field.trigger.match(/\$\{([^}]+)\}/);
    const triggerVar = (m ? m[1] : field.trigger).trim();
    return triggerVar === changedFieldName;
  };

  const evalCalcField = (
    field: KoboQuestionNode,
    target: KoboFormValues,
    rowValues?: KoboFormValues,
    repeatIndex?: number
  ) => {
    if (!field.calculation) return;
    if (!shouldEvalTrigger(field)) return;

    if (
      field.calculation.trim().toLowerCase() === 'uuid()' &&
      typeof target[field.name] === 'string' &&
      String(target[field.name]).length > 10
    ) {
      return;
    }

    const res = evaluateXlsExpression(field.calculation, {
      values: next,
      rowValues,
      existingFieldValue: target[field.name],
      repeatIndex,
      form,
      activeLanguage,
    });
    target[field.name] =
      typeof res === 'number' && !Number.isFinite(res) ? '' : res;
  };

  const walkAndCompute = (list: KoboFormNode[]) => {
    for (const n of list) {
      if (n.kind === 'group') {
        if (n.bodyless || n.name.toLowerCase() === 'meta') continue;
        walkAndCompute(n.children);
      } else if (n.kind === 'repeat') {
        let rows = Array.isArray(next[n.name])
          ? [...(next[n.name] as KoboFormValues[])]
          : [];

        if (n.repeatCount && n.repeatCount.trim()) {
          const countRaw = evaluateXlsExpression(n.repeatCount, {
            values: next,
            form,
            activeLanguage,
          });
          const countNum = Math.max(
            0,
            Math.min(50, Math.floor(toNum(countRaw) || 0))
          );
          if (rows.length < countNum) {
            while (rows.length < countNum) {
              rows.push(buildInitialRepeatRow(n.children));
            }
          } else if (rows.length > countNum) {
            rows = rows.slice(0, countNum);
          }
        }

        next[n.name] = rows.map((row, rIdx) => {
          const updatedRow = { ...row };
          const evalInRow = (children: KoboFormNode[]) => {
            for (const c of children) {
              if (c.kind === 'group') evalInRow(c.children);
              else if (
                c.kind === 'field' &&
                Boolean(c.calculation && c.calculation.trim())
              ) {
                evalCalcField(c, updatedRow, updatedRow, rIdx);
              }
            }
          };
          evalInRow(n.children);
          return updatedRow;
        });
      } else if (
        n.kind === 'field' &&
        Boolean(n.calculation && n.calculation.trim())
      ) {
        evalCalcField(n, next);
      }
    }
  };

  walkAndCompute(form.nodes);
  walkAndCompute(form.nodes);
  walkAndCompute(form.nodes);
  return next;
}

export function isAutoCalculatedField(field: KoboQuestionNode): boolean {
  return (
    field.type === 'calculate' ||
    (Boolean(field.readOnly) &&
      Boolean(field.calculation && field.calculation.trim()))
  );
}

export function evaluateInstanceName(
  form: KoboImportedForm,
  values: KoboFormValues,
  activeLanguage?: string
): string | undefined {
  if (!form.instanceName || !form.instanceName.trim()) return undefined;
  const res = evaluateXlsExpression(form.instanceName, {
    values,
    form,
    activeLanguage,
  });
  const s = toStr(res).trim();
  return s && s !== '—' ? s : undefined;
}

export function findDuplicateSubmissions(
  form: KoboImportedForm,
  values: KoboFormValues,
  excludeSubmissionId?: string
): KoboSubmissionRecord[] {
  const key = strVal(values.cle_unicite);
  const instName = evaluateInstanceName(form, values);
  if (!key && !instName) return [];
  return form.submissions.filter((sub) => {
    if (excludeSubmissionId && sub.id === excludeSubmissionId) return false;
    if (key && strVal(sub.values.cle_unicite) === key) return true;
    if (instName && sub.instanceName && sub.instanceName === instName) return true;
    return false;
  });
}

function isFieldEmpty(field: KoboQuestionNode, val: unknown): boolean {
  if (field.type === 'boolean') return val !== true && val !== false;
  if (field.type === 'acknowledge') return val !== true;
  if (
    field.type === 'select_multiple' ||
    field.type === 'select_multiple_from_file' ||
    field.type === 'rank'
  ) {
    return !Array.isArray(val) || val.length === 0;
  }
  if (field.type === 'geopoint') {
    const gp = val as KoboGeoPointValue | undefined;
    return !gp || !Number.isFinite(gp.lat) || !Number.isFinite(gp.lng);
  }
  if (field.type === 'geotrace') {
    const gt = val as KoboGeoTraceValue | undefined;
    return !gt || !Array.isArray(gt.points) || gt.points.length < 2;
  }
  if (field.type === 'geoshape') {
    const gs = val as KoboGeoShapeValue | undefined;
    return !gs || !Array.isArray(gs.points) || gs.points.length < 3;
  }
  if (field.type === 'image') {
    const ph = val as KoboPhotoValue | undefined;
    return !ph || !ph.dataUrl;
  }
  if (field.type === 'audio' || field.type === 'video' || field.type === 'file') {
    const mf = val as KoboMediaFileValue | undefined;
    return !mf || !mf.dataUrl;
  }
  if (field.type === 'signature') {
    return !val || String(val).trim() === '';
  }
  return val === undefined || val === null || String(val).trim() === '';
}

export function validateKoboField(
  field: KoboQuestionNode,
  val: unknown,
  values: KoboFormValues,
  rowValues?: KoboFormValues,
  repeatName?: string,
  repeatIndex?: number,
  form?: KoboImportedForm,
  activeLanguage?: string
): KoboValidationIssue[] {
  const issues: KoboValidationIssue[] = [];
  if (
    field.type === 'note' ||
    field.type === 'calculate' ||
    field.type === 'meta' ||
    field.type === 'hidden'
  ) {
    return issues;
  }
  if (!isNodeRelevant(field.relevant, values, rowValues, form, repeatIndex)) {
    return issues;
  }

  const localizedLabel = getLocalizedText(field.label, field.labels, activeLanguage);
  const label = stripXlsMarkdown(
    interpolateXlsText(localizedLabel, values, rowValues, form, activeLanguage)
  );
  const empty = isFieldEmpty(field, val);

  if (field.required && !isAutoCalculatedField(field) && empty) {
    const reqMsg = getLocalizedText(
      field.requiredMessage,
      field.requiredMessages,
      activeLanguage
    );
    issues.push({
      fieldName: field.name,
      label,
      message: reqMsg || `Champ obligatoire.`,
      repeatName,
      repeatIndex,
    });
    return issues;
  }
  if (empty) return issues;

  if (field.type === 'integer' || field.type === 'decimal' || field.type === 'range') {
    const num = toNum(val);
    if (Number.isNaN(num)) {
      issues.push({
        fieldName: field.name,
        label,
        message: 'Veuillez saisir un nombre valide.',
        repeatName,
        repeatIndex,
      });
      return issues;
    }
    if (field.type === 'integer' && !Number.isInteger(num)) {
      issues.push({
        fieldName: field.name,
        label,
        message: 'Un nombre entier sans virgule est attendu.',
        repeatName,
        repeatIndex,
      });
    }
  }

  if (field.constraint && field.constraint.trim()) {
    const ok = toBool(
      evaluateXlsExpression(field.constraint, {
        values,
        rowValues,
        currentValue: val,
        repeatIndex,
        form,
        activeLanguage,
      })
    );
    if (!ok) {
      const conMsg = getLocalizedText(
        field.constraintMessage,
        field.constraintMessages,
        activeLanguage
      );
      issues.push({
        fieldName: field.name,
        label,
        message:
          conMsg ||
          `La réponse ne respecte pas la règle de validation (${field.constraint}).`,
        repeatName,
        repeatIndex,
      });
    }
  }

  return issues;
}

export function validateKoboNodes(
  nodes: KoboFormNode[],
  values: KoboFormValues,
  form?: KoboImportedForm,
  activeLanguage?: string
): KoboValidationIssue[] {
  const issues: KoboValidationIssue[] = [];

  const walk = (
    list: KoboFormNode[],
    rowValues?: KoboFormValues,
    repeatName?: string,
    repeatIndex?: number
  ) => {
    for (const node of list) {
      if (
        node.kind === 'group' &&
        (node.bodyless || node.name.toLowerCase() === 'meta')
      ) {
        continue;
      }
      if (!isNodeRelevant(node.relevant, values, rowValues, form, repeatIndex)) continue;
      if (node.kind === 'group') {
        walk(node.children, rowValues, repeatName, repeatIndex);
      } else if (node.kind === 'repeat') {
        const rows = Array.isArray(values[node.name])
          ? (values[node.name] as KoboFormValues[])
          : [];
        rows.forEach((r, idx) => walk(node.children, r, node.name, idx));
      } else {
        const val = rowValues ? rowValues[node.name] : values[node.name];
        issues.push(
          ...validateKoboField(
            node,
            val,
            values,
            rowValues,
            repeatName,
            repeatIndex,
            form,
            activeLanguage
          )
        );
      }
    }
  };

  walk(nodes);
  return issues;
}

export function validateKoboForm(
  form: KoboImportedForm,
  values: KoboFormValues,
  activeLanguage?: string
): KoboValidationIssue[] {
  return validateKoboNodes(form.nodes, values, form, activeLanguage);
}

// ============================================================================
// DETAILED COLUMNS, FORMATTING & EXPORTS (Multi-sheet XLSX, CSV, GeoJSON, KML)
// ============================================================================

export type KoboDetachedKind =
  | 'scalar'
  | 'select_multiple_option'
  | 'select_multiple_other'
  | 'select_one_main'
  | 'select_one_other'
  | 'rank_option'
  | 'geopoint_part'
  | 'geotrace_part'
  | 'geoshape_part';

export interface KoboDetailedColumn {
  /** Unique column key (e.g. "circuits_vente/marche_local", "freins/cout_eleve", "gps/_latitude") */
  name: string;
  /** Original question field name in the XLSForm */
  sourceFieldName: string;
  /** Internal hierarchical position code */
  numberCode: string;
  /** Full human-readable label */
  label: string;
  /** Parent question label when detached */
  parentLabel?: string;
  /** Specific choice / rank / coordinate label when detached */
  subLabel?: string;
  /** Section/group path (e.g. "Bloc A : identification") */
  groupPath: string;
  /** Ancestor group/repeat relevant expressions so skipped blocks never emit fake "Non" */
  ancestorRelevants?: string[];
  type: KoboFieldType | 'repeat';
  detachedKind: KoboDetachedKind;
  field?: KoboQuestionNode;
  repeatNode?: KoboRepeatNode;
  optionName?: string;
  rankMax?: number;
  geoPart?: 'lat' | 'lng' | 'alt' | 'accuracy';
  geoLinePart?: 'lengthMeters' | 'pointsCount';
  geoShapePart?: 'areaHa' | 'pointsCount';
  repeatName?: string;
  repeatIndex?: number;
  repeatLabel?: string;
}

function getOrderedChoicesForColumn(
  field: KoboQuestionNode,
  form: KoboImportedForm,
  activeLanguage?: string
): { name: string; label: string }[] {
  if (
    (field.type === 'select_multiple_from_file' ||
      field.type === 'select_one_from_file') &&
    field.fileSource
  ) {
    const csv = findCsvAttachment(form, field.fileSource);
    if (!csv) return [];
    return csv.rows
      .map((r) => {
        const name = r.name ?? r.code ?? r.id ?? Object.values(r)[0] ?? '';
        const label =
          r.label ?? r.nom ?? r.libelle ?? r.name ?? Object.values(r)[1] ?? name;
        return { name: String(name).trim(), label: String(label).trim() };
      })
      .filter((c) => c.name);
  }
  if (field.listName && form.choices[field.listName]) {
    return form.choices[field.listName].map((c) => ({
      name: c.name,
      label: stripXlsMarkdown(getLocalizedText(c.label, c.labels, activeLanguage)),
    }));
  }
  return [];
}

function extractMultiTokens(rawVal: unknown): string[] {
  if (Array.isArray(rawVal)) {
    return rawVal
      .filter((v) => v !== undefined && v !== null && typeof v !== 'object')
      .map((v) => String(v).trim())
      .filter(Boolean);
  }
  if (typeof rawVal === 'string' && rawVal.trim() !== '') {
    return rawVal.trim().split(/\s+/).filter(Boolean);
  }
  return [];
}

function discoverDynamicArrayOptions(
  fieldName: string,
  form: KoboImportedForm,
  repeatName?: string
): { name: string; label: string }[] {
  const seen = new Set<string>();
  const out: { name: string; label: string }[] = [];
  const collectVal = (val: unknown) => {
    if (!Array.isArray(val)) return;
    for (const item of val) {
      if (item === undefined || item === null || typeof item === 'object') continue;
      const s = String(item).trim();
      if (s && !seen.has(s)) {
        seen.add(s);
        out.push({ name: s, label: s });
      }
    }
  };
  for (const sub of form.submissions) {
    if (repeatName) {
      const rows = Array.isArray(sub.values[repeatName])
        ? (sub.values[repeatName] as KoboFormValues[])
        : [];
      for (const r of rows) collectVal(r[fieldName]);
    } else {
      collectVal(sub.values[fieldName]);
    }
  }
  return out;
}

function formatFrenchOrdinal(rank1Based: number): string {
  return rank1Based === 1 ? '1er' : `${rank1Based}e`;
}

function emitDetachedColumnsForField(
  field: KoboQuestionNode,
  qNumber: string,
  groupPath: string,
  ancestorRelevants: string[],
  form: KoboImportedForm,
  activeLanguage?: string,
  repeatMeta?: { repeatName: string; repeatIndex: number; repeatLabel: string }
): KoboDetailedColumn[] {
  const qLabel = stripXlsMarkdown(
    getLocalizedText(field.label, field.labels, activeLanguage)
  );
  const keyPrefix = repeatMeta
    ? `${repeatMeta.repeatName}[${repeatMeta.repeatIndex + 1}]/`
    : '';
  const repeatPrefixLabel = repeatMeta
    ? `${repeatMeta.repeatLabel} #${repeatMeta.repeatIndex + 1} — `
    : '';
  const relCopy = ancestorRelevants.length > 0 ? [...ancestorRelevants] : undefined;

  // 1. SELECT MULTIPLE & SELECT MULTIPLE FROM FILE -> Detach EVERY choice into Oui / Non
  if (
    field.type === 'select_multiple' ||
    field.type === 'select_multiple_from_file'
  ) {
    const staticChoices = getOrderedChoicesForColumn(field, form, activeLanguage);
    const knownCodes = new Set(staticChoices.map((c) => c.name));
    const discovered = discoverDynamicArrayOptions(
      field.name,
      form,
      repeatMeta?.repeatName
    );
    const choices =
      staticChoices.length > 0
        ? [
            ...staticChoices,
            ...(field.orOther
              ? []
              : discovered.filter((d) => !knownCodes.has(d.name))),
          ]
        : discovered;

    if (choices.length > 0) {
      const detached: KoboDetailedColumn[] = choices.map((ch, idx) => ({
        name: `${keyPrefix}${field.name}/${ch.name}`,
        sourceFieldName: field.name,
        numberCode: `${qNumber}.${idx + 1}`,
        label: `${repeatPrefixLabel}${qLabel} — ${ch.label}`,
        parentLabel: `${repeatPrefixLabel}${qLabel}`,
        subLabel: ch.label,
        groupPath,
        ancestorRelevants: relCopy,
        type: field.type,
        detachedKind: 'select_multiple_option',
        field,
        optionName: ch.name,
        repeatName: repeatMeta?.repeatName,
        repeatIndex: repeatMeta?.repeatIndex,
        repeatLabel: repeatMeta?.repeatLabel,
      }));
      if (field.orOther) {
        detached.push({
          name: `${keyPrefix}${field.name}/_autre`,
          sourceFieldName: field.name,
          numberCode: `${qNumber}.${choices.length + 1}`,
          label: `${repeatPrefixLabel}${qLabel} — Autre (précision)`,
          parentLabel: `${repeatPrefixLabel}${qLabel}`,
          subLabel: 'Autre (précision)',
          groupPath,
          ancestorRelevants: relCopy,
          type: 'text',
          detachedKind: 'select_multiple_other',
          field,
          repeatName: repeatMeta?.repeatName,
          repeatIndex: repeatMeta?.repeatIndex,
          repeatLabel: repeatMeta?.repeatLabel,
        });
      }
      return detached;
    }
  }

  // 2. RANK -> Detach EVERY choice option into its own column (1er, 2e, 3e… / Non)
  if (field.type === 'rank') {
    const staticChoices = getOrderedChoicesForColumn(field, form, activeLanguage);
    const knownCodes = new Set(staticChoices.map((c) => c.name));
    const discovered = discoverDynamicArrayOptions(
      field.name,
      form,
      repeatMeta?.repeatName
    );
    const choices = [
      ...staticChoices,
      ...discovered.filter((d) => !knownCodes.has(d.name)),
    ];
    if (choices.length > 0) {
      return choices.map((ch, idx) => ({
        name: `${keyPrefix}${field.name}/${ch.name}`,
        sourceFieldName: field.name,
        numberCode: `${qNumber}.${idx + 1}`,
        label: `${repeatPrefixLabel}${qLabel} — ${ch.label}`,
        parentLabel: `${repeatPrefixLabel}${qLabel}`,
        subLabel: ch.label,
        groupPath,
        ancestorRelevants: relCopy,
        type: 'rank',
        detachedKind: 'rank_option',
        field,
        optionName: ch.name,
        rankMax: choices.length,
        repeatName: repeatMeta?.repeatName,
        repeatIndex: repeatMeta?.repeatIndex,
        repeatLabel: repeatMeta?.repeatLabel,
      }));
    }
  }

  // 3. SELECT ONE / SELECT ONE FROM FILE with or_other -> Detach standard choice + "Autre (précision)"
  if (
    (field.type === 'select_one' || field.type === 'select_one_from_file') &&
    field.orOther
  ) {
    return [
      {
        name: `${keyPrefix}${field.name}`,
        sourceFieldName: field.name,
        numberCode: qNumber,
        label: `${repeatPrefixLabel}${qLabel}`,
        parentLabel: repeatMeta
          ? `${repeatMeta.repeatLabel} #${repeatMeta.repeatIndex + 1}`
          : undefined,
        subLabel: repeatMeta ? qLabel : undefined,
        groupPath,
        ancestorRelevants: relCopy,
        type: field.type,
        detachedKind: 'select_one_main',
        field,
        repeatName: repeatMeta?.repeatName,
        repeatIndex: repeatMeta?.repeatIndex,
        repeatLabel: repeatMeta?.repeatLabel,
      },
      {
        name: `${keyPrefix}${field.name}/_autre`,
        sourceFieldName: field.name,
        numberCode: `${qNumber}.2`,
        label: `${repeatPrefixLabel}${qLabel} — Autre (précision)`,
        parentLabel: `${repeatPrefixLabel}${qLabel}`,
        subLabel: 'Autre (précision)',
        groupPath,
        ancestorRelevants: relCopy,
        type: 'text',
        detachedKind: 'select_one_other',
        field,
        repeatName: repeatMeta?.repeatName,
        repeatIndex: repeatMeta?.repeatIndex,
        repeatLabel: repeatMeta?.repeatLabel,
      },
    ];
  }

  // 4. GEOPOINT -> Detach into Latitude, Longitude, Altitude, Précision
  if (field.type === 'geopoint') {
    const parts: { key: 'lat' | 'lng' | 'alt' | 'accuracy'; suffix: string; sub: string }[] = [
      { key: 'lat', suffix: '_latitude', sub: 'Latitude' },
      { key: 'lng', suffix: '_longitude', sub: 'Longitude' },
      { key: 'alt', suffix: '_altitude', sub: 'Altitude (m)' },
      { key: 'accuracy', suffix: '_precision', sub: 'Précision GPS (m)' },
    ];
    return parts.map((p, idx) => ({
      name: `${keyPrefix}${field.name}/${p.suffix}`,
      sourceFieldName: field.name,
      numberCode: `${qNumber}.${idx + 1}`,
      label: `${repeatPrefixLabel}${qLabel} — ${p.sub}`,
      parentLabel: `${repeatPrefixLabel}${qLabel}`,
      subLabel: p.sub,
      groupPath,
      ancestorRelevants: relCopy,
      type: 'geopoint',
      detachedKind: 'geopoint_part',
      field,
      geoPart: p.key,
      repeatName: repeatMeta?.repeatName,
      repeatIndex: repeatMeta?.repeatIndex,
      repeatLabel: repeatMeta?.repeatLabel,
    }));
  }

  // 5. GEOTRACE -> Detach into Distance (m) and Points count
  if (field.type === 'geotrace') {
    const parts: { key: 'lengthMeters' | 'pointsCount'; suffix: string; sub: string }[] = [
      { key: 'lengthMeters', suffix: '_distance_m', sub: 'Distance (m)' },
      { key: 'pointsCount', suffix: '_points', sub: 'Nombre de points' },
    ];
    return parts.map((p, idx) => ({
      name: `${keyPrefix}${field.name}/${p.suffix}`,
      sourceFieldName: field.name,
      numberCode: `${qNumber}.${idx + 1}`,
      label: `${repeatPrefixLabel}${qLabel} — ${p.sub}`,
      parentLabel: `${repeatPrefixLabel}${qLabel}`,
      subLabel: p.sub,
      groupPath,
      ancestorRelevants: relCopy,
      type: 'geotrace',
      detachedKind: 'geotrace_part',
      field,
      geoLinePart: p.key,
      repeatName: repeatMeta?.repeatName,
      repeatIndex: repeatMeta?.repeatIndex,
      repeatLabel: repeatMeta?.repeatLabel,
    }));
  }

  // 6. GEOSHAPE -> Detach into Surface (ha) and Vertices count
  if (field.type === 'geoshape') {
    const parts: { key: 'areaHa' | 'pointsCount'; suffix: string; sub: string }[] = [
      { key: 'areaHa', suffix: '_surface_ha', sub: 'Surface (ha)' },
      { key: 'pointsCount', suffix: '_sommets', sub: 'Nombre de sommets' },
    ];
    return parts.map((p, idx) => ({
      name: `${keyPrefix}${field.name}/${p.suffix}`,
      sourceFieldName: field.name,
      numberCode: `${qNumber}.${idx + 1}`,
      label: `${repeatPrefixLabel}${qLabel} — ${p.sub}`,
      parentLabel: `${repeatPrefixLabel}${qLabel}`,
      subLabel: p.sub,
      groupPath,
      ancestorRelevants: relCopy,
      type: 'geoshape',
      detachedKind: 'geoshape_part',
      field,
      geoShapePart: p.key,
      repeatName: repeatMeta?.repeatName,
      repeatIndex: repeatMeta?.repeatIndex,
      repeatLabel: repeatMeta?.repeatLabel,
    }));
  }

  // 7. CATCH-ALL: Any field whose submissions actually hold an array of multiple strings -> Detach into Oui / Non!
  const dynamicArrOpts = discoverDynamicArrayOptions(
    field.name,
    form,
    repeatMeta?.repeatName
  );
  if (dynamicArrOpts.length > 0) {
    return dynamicArrOpts.map((ch, idx) => ({
      name: `${keyPrefix}${field.name}/${ch.name}`,
      sourceFieldName: field.name,
      numberCode: `${qNumber}.${idx + 1}`,
      label: `${repeatPrefixLabel}${qLabel} — ${ch.label}`,
      parentLabel: `${repeatPrefixLabel}${qLabel}`,
      subLabel: ch.label,
      groupPath,
      ancestorRelevants: relCopy,
      type: 'select_multiple',
      detachedKind: 'select_multiple_option',
      field,
      optionName: ch.name,
      repeatName: repeatMeta?.repeatName,
      repeatIndex: repeatMeta?.repeatIndex,
      repeatLabel: repeatMeta?.repeatLabel,
    }));
  }

  // 8. STANDARD SCALAR QUESTION
  return [
    {
      name: `${keyPrefix}${field.name}`,
      sourceFieldName: field.name,
      numberCode: qNumber,
      label: `${repeatPrefixLabel}${qLabel}`,
      parentLabel: repeatMeta
        ? `${repeatMeta.repeatLabel} #${repeatMeta.repeatIndex + 1}`
        : undefined,
      subLabel: repeatMeta ? qLabel : undefined,
      groupPath,
      ancestorRelevants: relCopy,
      type: field.type,
      detachedKind: 'scalar',
      field,
      repeatName: repeatMeta?.repeatName,
      repeatIndex: repeatMeta?.repeatIndex,
      repeatLabel: repeatMeta?.repeatLabel,
    },
  ];
}

export function getFormDetailedColumns(
  form: KoboImportedForm,
  activeLanguage?: string
): KoboDetailedColumn[] {
  const cols: KoboDetailedColumn[] = [];

  const walk = (
    list: KoboFormNode[],
    groupPrefix: string[],
    numPrefix: string[],
    ancestorRelevants: string[],
    repeatMeta?: { repeatName: string; repeatIndex: number; repeatLabel: string }
  ) => {
    let seq = 0;
    for (const n of list) {
      if (n.kind === 'group') {
        if (n.bodyless || n.name.toLowerCase() === 'meta') continue;
        seq += 1;
        const gNum = [...numPrefix, String(seq)];
        const gLabel = stripXlsMarkdown(
          getLocalizedText(n.label, n.labels, activeLanguage)
        );
        const nextRelevants =
          n.relevant && n.relevant.trim()
            ? [...ancestorRelevants, n.relevant]
            : ancestorRelevants;
        walk(n.children, [...groupPrefix, gLabel], gNum, nextRelevants, repeatMeta);
      } else if (n.kind === 'repeat') {
        seq += 1;
        const rNum = [...numPrefix, String(seq)];
        const rLabel = stripXlsMarkdown(
          getLocalizedText(n.label, n.labels, activeLanguage)
        );
        const maxRows = Math.min(
          20,
          Math.max(
            1,
            ...form.submissions.map((s) =>
              Array.isArray(s.values[n.name])
                ? (s.values[n.name] as unknown[]).length
                : 0
            )
          )
        );
        const groupPathStr = [...groupPrefix, rLabel].join(' / ');
        const nextRelevants =
          n.relevant && n.relevant.trim()
            ? [...ancestorRelevants, n.relevant]
            : ancestorRelevants;
        for (let rIdx = 0; rIdx < maxRows; rIdx++) {
          walk(
            n.children,
            [groupPathStr],
            [`${rNum.join('.')} (#${rIdx + 1})`],
            nextRelevants,
            { repeatName: n.name, repeatIndex: rIdx, repeatLabel: rLabel }
          );
        }
      } else if (n.type !== 'note' && n.type !== 'meta') {
        seq += 1;
        const qNum = [...numPrefix, String(seq)].join('.');
        cols.push(
          ...emitDetachedColumnsForField(
            n,
            qNum,
            groupPrefix.join(' / '),
            ancestorRelevants,
            form,
            activeLanguage,
            repeatMeta
          )
        );
      }
    }
  };

  walk(form.nodes, [], [], []);
  return cols;
}

export function getFormExportColumns(
  form: KoboImportedForm
): { name: string; label: string; numberCode: string; type: KoboFieldType | 'repeat' }[] {
  return getFormDetailedColumns(form).map((c) => ({
    name: c.name,
    label: c.label,
    numberCode: c.numberCode,
    type: c.type,
  }));
}

export function getKoboColumnRawValue(
  col: KoboDetailedColumn,
  values: KoboFormValues
): unknown {
  if (col.repeatName !== undefined && col.repeatIndex !== undefined) {
    const arr = Array.isArray(values[col.repeatName])
      ? (values[col.repeatName] as KoboFormValues[])
      : [];
    const row = arr[col.repeatIndex];
    return row ? row[col.sourceFieldName] : undefined;
  }
  return values[col.sourceFieldName];
}

export function resolveKoboColumnValue(
  col: KoboDetailedColumn,
  values: KoboFormValues,
  form: KoboImportedForm,
  mode: 'labels' | 'codes' = 'labels',
  activeLanguage?: string
): string {
  // If column belongs to a repeat row that doesn't exist in this submission, leave blank
  let rowVals: KoboFormValues | undefined;
  if (col.repeatName !== undefined && col.repeatIndex !== undefined) {
    const arr = Array.isArray(values[col.repeatName])
      ? (values[col.repeatName] as KoboFormValues[])
      : [];
    rowVals = arr[col.repeatIndex];
    if (!rowVals) return '';
  }

  // Respect ancestor group/repeat skip-logic (relevant) so skipped blocks stay blank
  if (col.ancestorRelevants && col.ancestorRelevants.length > 0) {
    for (const rel of col.ancestorRelevants) {
      if (!isNodeRelevant(rel, values, rowVals, form, col.repeatIndex)) {
        return '';
      }
    }
  }

  // Respect field-level skip-logic (relevant)
  if (
    col.field?.relevant &&
    !isNodeRelevant(col.field.relevant, values, rowVals, form, col.repeatIndex)
  ) {
    return '';
  }

  const rawVal = getKoboColumnRawValue(col, values);

  // Detached select_multiple (or dynamic array) option -> intelligent Oui/Non (labels) or 1/0 (codes)
  if (col.detachedKind === 'select_multiple_option' && col.optionName !== undefined) {
    const selectedArr = extractMultiTokens(rawVal);
    const isChecked = selectedArr.includes(col.optionName);
    if (mode === 'codes') return isChecked ? '1' : '0';
    return isChecked ? 'Oui' : 'Non';
  }

  // Detached rank option -> intelligent 1er / 2e / 3e… (or 1 / 2 / 3) when ranked, Non (or 0) otherwise
  if (col.detachedKind === 'rank_option' && col.optionName !== undefined) {
    const rankedArr = extractMultiTokens(rawVal);
    const posIdx = rankedArr.indexOf(col.optionName);
    if (posIdx === -1) {
      return mode === 'codes' ? '0' : 'Non';
    }
    const rankNum = posIdx + 1;
    return mode === 'codes' ? String(rankNum) : formatFrenchOrdinal(rankNum);
  }

  // Acknowledge checkbox -> intelligent Oui/Non
  if (col.field?.type === 'acknowledge') {
    const isChecked = truthyFlag(rawVal);
    if (mode === 'codes') return isChecked ? '1' : '0';
    return isChecked ? 'Oui' : 'Non';
  }

  // Detached select_multiple "other" free-text precision
  if (col.detachedKind === 'select_multiple_other' && col.field) {
    const selectedArr = extractMultiTokens(rawVal);
    if (selectedArr.length === 0) return '';
    const knownCodes = new Set(
      getOrderedChoicesForColumn(col.field, form, activeLanguage).map((c) => c.name)
    );
    const extras = selectedArr.filter((v) => !knownCodes.has(v));
    return extras.join(', ');
  }

  // Detached select_one main choice (when or_other is enabled)
  if (col.detachedKind === 'select_one_main' && col.field) {
    const s = rawVal === undefined || rawVal === null ? '' : String(rawVal).trim();
    if (!s) return '';
    const choices = getOrderedChoicesForColumn(col.field, form, activeLanguage);
    const found = choices.find((c) => c.name === s);
    if (found) return mode === 'codes' ? found.name : found.label;
    return mode === 'codes' ? 'other' : 'Autre';
  }

  // Detached select_one "other" free-text precision
  if (col.detachedKind === 'select_one_other' && col.field) {
    const s = rawVal === undefined || rawVal === null ? '' : String(rawVal).trim();
    if (!s) return '';
    const choices = getOrderedChoicesForColumn(col.field, form, activeLanguage);
    const isKnown = choices.some((c) => c.name === s);
    return isKnown ? '' : s;
  }

  // Detached geopoint coordinate component
  if (col.detachedKind === 'geopoint_part' && col.geoPart) {
    if (!rawVal || typeof rawVal !== 'object') return '';
    const gp = rawVal as Partial<KoboGeoPointValue>;
    if (col.geoPart === 'lat') {
      return Number.isFinite(gp.lat) ? Number(gp.lat).toFixed(6) : '';
    }
    if (col.geoPart === 'lng') {
      return Number.isFinite(gp.lng) ? Number(gp.lng).toFixed(6) : '';
    }
    if (col.geoPart === 'alt') {
      return Number.isFinite(gp.alt) ? String(Math.round(Number(gp.alt))) : '';
    }
    if (col.geoPart === 'accuracy') {
      return Number.isFinite(gp.accuracy)
        ? String(Math.round(Number(gp.accuracy)))
        : '';
    }
    return '';
  }

  // Detached geotrace component
  if (col.detachedKind === 'geotrace_part' && col.geoLinePart) {
    if (!rawVal || typeof rawVal !== 'object') return '';
    const gt = rawVal as Partial<KoboGeoTraceValue>;
    if (col.geoLinePart === 'lengthMeters') {
      return Number.isFinite(gt.lengthMeters) ? String(gt.lengthMeters) : '';
    }
    if (col.geoLinePart === 'pointsCount') {
      return Array.isArray(gt.points) ? String(gt.points.length) : '';
    }
    return '';
  }

  // Detached geoshape component
  if (col.detachedKind === 'geoshape_part' && col.geoShapePart) {
    if (!rawVal || typeof rawVal !== 'object') return '';
    const gs = rawVal as Partial<KoboGeoShapeValue>;
    if (col.geoShapePart === 'areaHa') {
      return Number.isFinite(gs.areaHa) ? String(gs.areaHa) : '';
    }
    if (col.geoShapePart === 'pointsCount') {
      return Array.isArray(gs.points) ? String(gs.points.length) : '';
    }
    return '';
  }

  return formatKoboCell(rawVal, col.field, form.choices, mode, form);
}

export function formatKoboCell(
  val: unknown,
  field?: KoboQuestionNode,
  choices?: Record<string, KoboChoiceItem[]>,
  mode: 'labels' | 'codes' = 'labels',
  form?: KoboImportedForm
): string {
  if (val === undefined || val === null || val === '') return '';
  if (typeof val === 'boolean') return mode === 'codes' ? String(val) : val ? 'Oui' : 'Non';
  if (Array.isArray(val)) {
    if (val.length === 0) return '';
    if (typeof val[0] === 'object' && val[0] !== null) {
      return `${val.length} fiche(s)`;
    }
    if (mode === 'codes') return val.map(String).join(' ');
    if (field?.listName && choices?.[field.listName]) {
      const map = new Map(choices[field.listName].map((c) => [c.name, c.label]));
      return val.map((v) => map.get(String(v)) ?? String(v)).join(', ');
    }
    if (field?.fileSource && form) {
      const csv = findCsvAttachment(form, field.fileSource);
      if (csv) {
        return val
          .map((v) => {
            const codeStr = String(v);
            const row = csv.rows.find(
              (r) =>
                r.name === codeStr || r.code === codeStr || r.id === codeStr
            );
            return row?.label ?? row?.nom ?? codeStr;
          })
          .join(', ');
      }
    }
    return val.map(String).join(', ');
  }
  if (typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    if ('lat' in obj && 'lng' in obj) {
      return mode === 'codes'
        ? toStr(val)
        : `${Number(obj.lat).toFixed(5)}, ${Number(obj.lng).toFixed(5)}`;
    }
    if ('areaHa' in obj && 'points' in obj) {
      const gs = obj as unknown as KoboGeoShapeValue;
      return mode === 'codes'
        ? toStr(val)
        : `${gs.areaHa} ha (${gs.points.length} pts)`;
    }
    if ('lengthMeters' in obj && 'points' in obj) {
      const gt = obj as unknown as KoboGeoTraceValue;
      return mode === 'codes'
        ? toStr(val)
        : `${gt.lengthMeters} m (${gt.points.length} pts)`;
    }
    if ('name' in obj && 'dataUrl' in obj) {
      return String(obj.name);
    }
    return JSON.stringify(val);
  }
  if (typeof val === 'string' && val.startsWith('data:image/')) {
    return 'Signature enregistrée';
  }
  if (mode === 'codes') return String(val);
  if (field?.listName && choices?.[field.listName]) {
    const found = choices[field.listName].find((c) => c.name === String(val));
    if (found) return found.label;
  }
  if (field?.fileSource && form) {
    const csv = findCsvAttachment(form, field.fileSource);
    const codeStr = String(val);
    const row = csv?.rows.find(
      (r) => r.name === codeStr || r.code === codeStr || r.id === codeStr
    );
    if (row) return row.label ?? row.nom ?? codeStr;
  }
  return String(val);
}

export function buildSubmissionFlatCells(
  form: KoboImportedForm,
  values: KoboFormValues
): Record<string, string> {
  const flat: Record<string, string> = {};
  const cols = getFormDetailedColumns(form);
  for (const col of cols) {
    flat[col.name] = resolveKoboColumnValue(col, values, form, 'labels');
  }
  return flat;
}

export function buildSubmissionRawCells(
  form: KoboImportedForm,
  values: KoboFormValues
): Record<string, string> {
  const raw: Record<string, string> = {};
  const cols = getFormDetailedColumns(form);
  for (const col of cols) {
    raw[col.name] = resolveKoboColumnValue(col, values, form, 'codes');
  }
  return raw;
}

function getHeaderForExport(
  col: KoboDetailedColumn,
  options: KoboExportOptions
): string {
  const base = options.mode === 'codes' ? col.name : col.label;
  if (options.includeGroups && col.groupPath) {
    return `${col.groupPath} / ${base}`;
  }
  return base;
}

function statusLabelFr(status: KoboSubmissionRecord['status']): string {
  if (status === 'valide') return 'Approuvée';
  if (status === 'a_revoir') return 'Non approuvée';
  return 'En attente';
}

function collectAllRepeatNodes(nodes: KoboFormNode[]): KoboRepeatNode[] {
  const out: KoboRepeatNode[] = [];
  const walk = (list: KoboFormNode[]) => {
    for (const n of list) {
      if (n.kind === 'group') {
        if (!n.bodyless && n.name.toLowerCase() !== 'meta') walk(n.children);
      } else if (n.kind === 'repeat') {
        out.push(n);
      }
    }
  };
  walk(nodes);
  return out;
}

function getRankPriorityOneValue(
  col: KoboDetailedColumn,
  values: KoboFormValues,
  form: KoboImportedForm,
  mode: 'labels' | 'codes'
): string {
  const raw = getKoboColumnRawValue(col, values);
  const tokens = extractMultiTokens(raw);
  const firstCode = tokens[0];
  if (!firstCode) return '';
  if (mode === 'codes' || !col.field) return firstCode;
  const choices = getOrderedChoicesForColumn(col.field, form);
  const found = choices.find((c) => c.name === firstCode);
  return found ? found.label : firstCode;
}

function buildExportColumnEntries(
  cols: KoboDetailedColumn[],
  computedValues: KoboFormValues,
  form: KoboImportedForm,
  options: KoboExportOptions
): { header: string; value: string | number }[] {
  const rankMode = options.rankMode ?? 'raw';
  const emittedRankTop1 = new Set<string>();
  const entries: { header: string; value: string | number }[] = [];

  for (const col of cols) {
    const baseHeader = getHeaderForExport(col, options);

    if (col.detachedKind === 'rank_option' && rankMode !== 'raw') {
      const rankKey = `${col.repeatName ?? ''}::${col.repeatIndex ?? ''}::${col.sourceFieldName}`;
      const rawRankCode = resolveKoboColumnValue(col, computedValues, form, 'codes');
      const isSkipped = rawRankCode === '';
      const rankNum = isSkipped ? 0 : Number(rawRankCode);
      const maxPts = Math.min(3, Math.max(2, col.rankMax ?? 3));
      const score = rankNum > 0 ? Math.max(0, maxPts - rankNum + 1) : 0;
      const inTop3 = rankNum >= 1 && rankNum <= 3;

      if (
        (rankMode === 'analysis' || rankMode === 'top3_only') &&
        !emittedRankTop1.has(rankKey)
      ) {
        emittedRankTop1.add(rankKey);
        const top1Base =
          options.mode === 'codes'
            ? `${col.repeatName ? `${col.repeatName}[${(col.repeatIndex ?? 0) + 1}]/` : ''}${col.sourceFieldName}/_priorite_1`
            : `${col.parentLabel ?? col.label} — Priorité n°1`;
        const top1Header =
          options.includeGroups && col.groupPath
            ? `${col.groupPath} / ${top1Base}`
            : top1Base;
        entries.push({
          header: top1Header,
          value: isSkipped
            ? ''
            : getRankPriorityOneValue(col, computedValues, form, options.mode),
        });
      }

      if (rankMode === 'analysis' || rankMode === 'top3_only') {
        entries.push({
          header:
            options.mode === 'codes'
              ? `${baseHeader}_top3`
              : `${baseHeader} (Top 3)`,
          value: isSkipped
            ? ''
            : options.mode === 'codes'
              ? inTop3
                ? 1
                : 0
              : inTop3
                ? 'Oui'
                : 'Non',
        });
      }

      if (rankMode === 'analysis' || rankMode === 'score_only') {
        entries.push({
          header:
            options.mode === 'codes'
              ? `${baseHeader}_score`
              : `${baseHeader} (Score)`,
          value: isSkipped ? '' : score,
        });
      }
      continue;
    }

    const valStr = resolveKoboColumnValue(col, computedValues, form, options.mode);
    const shouldBeNumber =
      valStr !== '' &&
      (((col.detachedKind === 'select_multiple_option' ||
        col.detachedKind === 'rank_option') &&
        options.mode === 'codes') ||
        col.type === 'integer' ||
        col.type === 'decimal' ||
        col.type === 'range' ||
        col.type === 'rating' ||
        col.detachedKind === 'geopoint_part' ||
        col.detachedKind === 'geotrace_part' ||
        col.detachedKind === 'geoshape_part' ||
        (col.type === 'calculate' && /^-?\d+([.,]\d+)?$/.test(valStr.trim())));

    if (shouldBeNumber) {
      const parsed = Number(valStr.replace(',', '.'));
      entries.push({
        header: baseHeader,
        value: Number.isFinite(parsed) ? parsed : valStr,
      });
    } else {
      entries.push({ header: baseHeader, value: valStr });
    }
  }

  return entries;
}

export function exportKoboSubmissionsXlsx(
  form: KoboImportedForm,
  options: KoboExportOptions = { mode: 'labels', includeGroups: false },
  extraSummaryRows?: Record<string, string | number>[]
): void {
  const allCols = getFormDetailedColumns(form);
  const selectedSet = options.selectedColumns
    ? new Set(options.selectedColumns)
    : null;
  const cols = selectedSet
    ? allCols.filter((c) => selectedSet.has(c.name))
    : allCols;

  const idSet = options.submissionIds ? new Set(options.submissionIds) : null;
  const targetSubs = idSet
    ? form.submissions.filter((s) => idSet.has(s.id))
    : form.submissions;
  const includeMeta = options.includeMeta !== false;

  const mainRows = targetSubs.map((sub, idx) => {
    const computedValues = recomputeKoboCalculations(form, sub.values);
    const obj: Record<string, string | number> = includeMeta
      ? {
          _id: idx + 1,
          _uuid: sub.uuid || sub.id,
          Code: sub.code,
          'meta/instanceName': sub.instanceName || sub.code,
          _submission_time: sub.submittedAt,
          _validation_status: statusLabelFr(sub.status),
          _validation_comment: sub.validationComment || '',
          __version__: sub.formVersion,
        }
      : {};
    const entries = buildExportColumnEntries(cols, computedValues, form, options);
    for (const entry of entries) {
      obj[entry.header] = entry.value;
    }
    return obj;
  });

  const wb = XLSX.utils.book_new();
  const wsMain = XLSX.utils.json_to_sheet(mainRows);
  XLSX.utils.book_append_sheet(wb, wsMain, 'Reponses');

  // Optional Synthesis & Analytics worksheet
  if (extraSummaryRows && extraSummaryRows.length > 0) {
    const wsSummary = XLSX.utils.json_to_sheet(extraSummaryRows);
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Synthese_Analyse');
  }

  // Dedicated linked sheet per repeat group (also with detached columns!)
  const repeatNodes = collectAllRepeatNodes(form.nodes);
  for (const rep of repeatNodes) {
    const childCols: KoboDetailedColumn[] = [];
    const walkRep = (
      list: KoboFormNode[],
      prefix: string[],
      numPrefix: string[],
      relevants: string[]
    ) => {
      let seq = 0;
      for (const n of list) {
        if (n.kind === 'group') {
          seq += 1;
          const gNum = [...numPrefix, String(seq)];
          const nextRel = n.relevant ? [...relevants, n.relevant] : relevants;
          walkRep(
            n.children,
            [...prefix, stripXlsMarkdown(n.label)],
            gNum,
            nextRel
          );
        } else if (n.kind === 'field' && n.type !== 'note' && n.type !== 'meta') {
          seq += 1;
          const qNum = [...numPrefix, String(seq)].join('.');
          childCols.push(
            ...emitDetachedColumnsForField(
              n,
              qNum,
              prefix.join(' / '),
              relevants,
              form
            )
          );
        }
      }
    };
    walkRep(rep.children, [], [], []);

    const repRows: Record<string, string | number>[] = [];
    targetSubs.forEach((sub, subIdx) => {
      const computedValues = recomputeKoboCalculations(form, sub.values);
      const arr = Array.isArray(computedValues[rep.name])
        ? (computedValues[rep.name] as KoboFormValues[])
        : [];
      arr.forEach((r, rIdx) => {
        const rowObj: Record<string, string | number> = {
          _parent_index: subIdx + 1,
          _parent_uuid: sub.uuid || sub.id,
          _parent_code: sub.code,
          _repeat_index: rIdx + 1,
        };
        const entries = buildExportColumnEntries(childCols, r, form, options);
        for (const entry of entries) {
          rowObj[entry.header] = entry.value;
        }
        repRows.push(rowObj);
      });
    });

    if (repRows.length > 0) {
      const safeSheetName = rep.name.slice(0, 31).replace(/[\\/*?:[\]]/g, '_');
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(repRows),
        safeSheetName
      );
    }
  }

  XLSX.writeFile(wb, `${form.formId}_reponses.xlsx`);
}

export function exportKoboSubmissionsCsv(
  form: KoboImportedForm,
  options: KoboExportOptions = { mode: 'labels', includeGroups: false }
): void {
  const allCols = getFormDetailedColumns(form);
  const selectedSet = options.selectedColumns
    ? new Set(options.selectedColumns)
    : null;
  const cols = selectedSet
    ? allCols.filter((c) => selectedSet.has(c.name))
    : allCols;

  const idSet = options.submissionIds ? new Set(options.submissionIds) : null;
  const targetSubs = idSet
    ? form.submissions.filter((s) => idSet.has(s.id))
    : form.submissions;
  const includeMeta = options.includeMeta !== false;

  const sampleEntries = buildExportColumnEntries(
    cols,
    targetSubs[0] ? recomputeKoboCalculations(form, targetSubs[0].values) : {},
    form,
    options
  );
  const dynamicHeaders = sampleEntries.map((e) => e.header);

  const metaHeaders = includeMeta
    ? [
        '_uuid',
        'Code',
        'meta/instanceName',
        '_submission_time',
        '_validation_status',
        '_validation_comment',
      ]
    : [];
  const headers = [...metaHeaders, ...dynamicHeaders];

  const esc = (v: string | number) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [
    headers.map(esc).join(';'),
    ...targetSubs.map((sub) => {
      const computedValues = recomputeKoboCalculations(form, sub.values);
      const entries = buildExportColumnEntries(cols, computedValues, form, options);
      const metaCells = includeMeta
        ? [
            sub.uuid || sub.id,
            sub.code,
            sub.instanceName || sub.code,
            sub.submittedAt,
            statusLabelFr(sub.status),
            sub.validationComment || '',
          ]
        : [];
      return [...metaCells, ...entries.map((e) => e.value)].map(esc).join(';');
    }),
  ];
  const blob = new Blob(['\uFEFF' + lines.join('\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${form.formId}_reponses.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function collectGeoFields(nodes: KoboFormNode[]): KoboQuestionNode[] {
  const out: KoboQuestionNode[] = [];
  const walk = (list: KoboFormNode[]) => {
    for (const n of list) {
      if (n.kind === 'group') {
        if (!n.bodyless && n.name.toLowerCase() !== 'meta') walk(n.children);
      } else if (
        n.kind === 'field' &&
        (n.type === 'geopoint' || n.type === 'geotrace' || n.type === 'geoshape')
      ) {
        out.push(n);
      }
    }
  };
  walk(nodes);
  return out;
}

function extractSubmissionGeoFeatures(form: KoboImportedForm) {
  const geoFields = collectGeoFields(form.nodes);
  const features: Record<string, unknown>[] = [];

  for (const sub of form.submissions) {
    const props: Record<string, string> = {
      code: sub.code,
      uuid: sub.uuid || sub.id,
      instanceName: sub.instanceName || sub.code,
      submittedAt: sub.submittedAt,
      status: statusLabelFr(sub.status),
      ...sub.flatCells,
    };

    for (const gField of geoFields) {
      const val = sub.values[gField.name];
      if (!val || typeof val !== 'object') continue;
      if (gField.type === 'geopoint' && 'lat' in (val as Record<string, unknown>)) {
        const gp = val as KoboGeoPointValue;
        features.push({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [gp.lng, gp.lat] },
          properties: { ...props, _geo_field: gField.name },
        });
      } else if (
        gField.type === 'geotrace' &&
        'points' in (val as Record<string, unknown>)
      ) {
        const gt = val as KoboGeoTraceValue;
        if (gt.points.length >= 2) {
          features.push({
            type: 'Feature',
            geometry: {
              type: 'LineString',
              coordinates: gt.points.map((p) => [p.lng, p.lat]),
            },
            properties: {
              ...props,
              _geo_field: gField.name,
              length_m: String(gt.lengthMeters),
            },
          });
        }
      } else if (
        gField.type === 'geoshape' &&
        'points' in (val as Record<string, unknown>)
      ) {
        const gs = val as KoboGeoShapeValue;
        if (gs.points.length >= 3) {
          const ring = gs.points.map((p) => [p.lng, p.lat]);
          ring.push(ring[0]);
          features.push({
            type: 'Feature',
            geometry: { type: 'Polygon', coordinates: [ring] },
            properties: {
              ...props,
              _geo_field: gField.name,
              area_ha: String(gs.areaHa),
            },
          });
        }
      }
    }
  }
  return features;
}

export function exportKoboSubmissionsGeoJson(form: KoboImportedForm): boolean {
  const features = extractSubmissionGeoFeatures(form);
  if (features.length === 0) return false;
  const fc = { type: 'FeatureCollection', features };
  const blob = new Blob([JSON.stringify(fc, null, 2)], {
    type: 'application/geo+json;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${form.formId}_reponses.geojson`;
  a.click();
  URL.revokeObjectURL(url);
  return true;
}

export function exportKoboSubmissionsKml(form: KoboImportedForm): boolean {
  const features = extractSubmissionGeoFeatures(form) as {
    geometry: { type: string; coordinates: unknown };
    properties: Record<string, string>;
  }[];
  if (features.length === 0) return false;
  const escXml = (s: string) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

  const placemarks = features
    .map((f) => {
      const name = escXml(f.properties.instanceName || f.properties.code);
      const desc = escXml(
        `Statut: ${f.properties.status} | Date: ${f.properties.submittedAt}`
      );
      let geomXml = '';
      if (f.geometry.type === 'Point') {
        const [lng, lat] = f.geometry.coordinates as [number, number];
        geomXml = `<Point><coordinates>${lng},${lat},0</coordinates></Point>`;
      } else if (f.geometry.type === 'LineString') {
        const coords = (f.geometry.coordinates as [number, number][])
          .map(([lng, lat]) => `${lng},${lat},0`)
          .join(' ');
        geomXml = `<LineString><coordinates>${coords}</coordinates></LineString>`;
      } else if (f.geometry.type === 'Polygon') {
        const ring = ((f.geometry.coordinates as [number, number][][])[0] ?? [])
          .map(([lng, lat]) => `${lng},${lat},0`)
          .join(' ');
        geomXml = `<Polygon><outerBoundaryIs><LinearRing><coordinates>${ring}</coordinates></LinearRing></outerBoundaryIs></Polygon>`;
      }
      return `<Placemark><name>${name}</name><description>${desc}</description>${geomXml}</Placemark>`;
    })
    .join('\n');

  const kml = `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>${escXml(
    form.title
  )}</name>\n${placemarks}\n</Document></kml>`;
  const blob = new Blob([kml], {
    type: 'application/vnd.google-earth.kml+xml;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${form.formId}_reponses.kml`;
  a.click();
  URL.revokeObjectURL(url);
  return true;
}

// ============================================================================
// REAL STARTER TEMPLATES (.xlsx XLSForm & .json) FOR IMMEDIATE TESTING
// ============================================================================

const STARTER_SURVEY_ROWS = [
  { type: 'start', name: 'start', label: '' },
  { type: 'today', name: 'today', label: '' },
  { type: 'end', name: 'end', label: '' },
  {
    type: 'begin_group',
    name: 'identification',
    label: 'Identification & Localisation',
    hint: 'Renseignez le contexte terrain et la zone couverte.',
  },
  {
    type: 'text',
    name: 'enqueteur',
    label: 'Nom complet de l’enquêteur',
    required: 'yes',
    constraint: 'string-length(normalize-space(.)) >= 3',
    constraint_message: 'Indiquez au moins 3 caractères.',
  },
  {
    type: 'select_one sites',
    name: 'site',
    label: 'Site pilote',
    appearance: 'minimal',
    required: 'yes',
  },
  {
    type: 'date',
    name: 'date_visite',
    label: 'Date de la visite',
    default: 'today()',
    required: 'yes',
  },
  {
    type: 'geopoint',
    name: 'position_gps',
    label: 'Coordonnées GPS du point de collecte',
    parameters: 'warning-accuracy=30',
    required: 'no',
  },
  { type: 'end_group', name: 'identification', label: '' },
  {
    type: 'begin_repeat',
    name: 'parcelles',
    label: 'Relevé par culture',
    hint: 'Ajoutez autant de cultures que nécessaire pour cette visite.',
  },
  {
    type: 'select_one cultures',
    name: 'culture',
    label: 'Culture observée',
    appearance: 'horizontal-compact',
    required: 'yes',
  },
  {
    type: 'decimal',
    name: 'superficie',
    label: 'Superficie cultivée (ha)',
    required: 'yes',
    constraint: '. > 0 and . <= 5000',
    constraint_message: 'Entre 0,1 et 5000 ha.',
  },
  {
    type: 'decimal',
    name: 'rendement',
    label: 'Rendement estimé (t/ha)',
    required: 'yes',
    constraint: '. > 0 and . <= 120',
    constraint_message: 'Entre 0,1 et 120 t/ha.',
  },
  {
    type: 'calculate',
    name: 'volume_estime',
    label: 'Volume estimé (tonnes)',
    calculation: 'round(${superficie} * ${rendement}, 1)',
  },
  {
    type: 'note',
    name: 'note_volume',
    label: 'Volume calculé : **${volume_estime} tonnes**',
    relevant: '${superficie} > 0 and ${rendement} > 0',
  },
  {
    type: 'select_multiple mois',
    name: 'mois_recolte',
    label: 'Mois de récolte principaux',
    appearance: 'columns-4',
    required: 'yes',
  },
  { type: 'end_repeat', name: 'parcelles', label: '' },
  {
    type: 'begin_group',
    name: 'pertes_qualite',
    label: 'Pertes post-récolte & Validation',
  },
  {
    type: 'calculate',
    name: 'surface_totale',
    label: 'Superficie totale déclarée (ha)',
    calculation: 'round(sum(${superficie}), 1)',
  },
  {
    type: 'range',
    name: 'taux_pertes',
    label: 'Taux de pertes post-récolte estimé (%)',
    required: 'yes',
    parameters: 'start=0 end=60 step=1',
    default: '15',
  },
  {
    type: 'note',
    name: 'alerte_pertes',
    label: '⚠ Taux de pertes élevé (**${taux_pertes} %**). Précisez la cause ci-dessous.',
    relevant: '${taux_pertes} >= 20',
  },
  {
    type: 'text',
    name: 'cause_pertes',
    label: 'Cause principale des pertes constatées',
    appearance: 'multiline',
    required: 'yes',
    relevant: '${taux_pertes} >= 20',
  },
  {
    type: 'image',
    name: 'photo_terrain',
    label: 'Photo justificative terrain',
    parameters: 'max-pixels=1024',
    required: 'no',
  },
  {
    type: 'image',
    name: 'signature_agent',
    label: 'Signature de validation',
    appearance: 'signature',
    required: 'no',
  },
  {
    type: 'acknowledge',
    name: 'certification',
    label: 'Je confirme l’exactitude des données collectées sur le terrain',
    required: 'yes',
  },
  { type: 'end_group', name: 'pertes_qualite', label: '' },
];

const STARTER_CHOICES_ROWS = [
  { list_name: 'sites', name: 'podor_fanaye', label: 'Podor-Fanaye' },
  { list_name: 'sites', name: 'thies_ngomene', label: 'Thiès-Ngomène' },
  { list_name: 'sites', name: 'louga_potou', label: 'Louga-Potou' },
  { list_name: 'sites', name: 'thieppe', label: 'Thieppe' },
  { list_name: 'cultures', name: 'oignon', label: 'Oignon' },
  { list_name: 'cultures', name: 'tomate', label: 'Tomate' },
  { list_name: 'cultures', name: 'pomme_de_terre', label: 'Pomme de terre' },
  { list_name: 'mois', name: 'm01', label: 'Janvier' },
  { list_name: 'mois', name: 'm02', label: 'Février' },
  { list_name: 'mois', name: 'm03', label: 'Mars' },
  { list_name: 'mois', name: 'm04', label: 'Avril' },
  { list_name: 'mois', name: 'm05', label: 'Mai' },
  { list_name: 'mois', name: 'm06', label: 'Juin' },
];

const STARTER_SETTINGS = {
  form_title: 'Enquête Productions & Pertes — Modèle',
  form_id: 'enquete_productions_agristock',
  version: '2026.1',
  default_language: 'Français (fr)',
  style: 'pages',
  instance_name: "concat(${site}, ' - ', ${date_visite})",
};

export function downloadStarterXlsForm(): void {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(STARTER_SURVEY_ROWS), 'survey');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(STARTER_CHOICES_ROWS), 'choices');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([STARTER_SETTINGS]), 'settings');
  XLSX.writeFile(wb, 'modele_enquete_agristock.xlsx');
}

export function downloadStarterJsonForm(): void {
  const payload = {
    settings: STARTER_SETTINGS,
    survey: STARTER_SURVEY_ROWS,
    choices: STARTER_CHOICES_ROWS,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'modele_formulaire_agristock.json';
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadFormAsXlsForm(form: KoboImportedForm): void {
  const surveyRows = form.rawSurveyRows.map((r) => ({
    type: r.type,
    name: r.name,
    label: r.label,
    hint: r.hint ?? '',
    guidance_hint: r.guidance_hint ?? '',
    required: r.required ?? '',
    relevant: r.relevant ?? '',
    constraint: r.constraint ?? '',
    constraint_message: r.constraint_message ?? '',
    calculation: r.calculation ?? '',
    trigger: r.trigger ?? '',
    default: r.default ?? '',
    appearance: r.appearance ?? '',
    choice_filter: r.choice_filter ?? '',
    read_only: r.read_only ?? '',
    repeat_count: r.repeat_count ?? '',
    parameters: r.parameters ?? '',
  }));

  const choiceRows = Object.entries(form.choices).flatMap(([list_name, items]) =>
    items.map((item) => ({
      list_name,
      name: item.name,
      label: item.label,
      ...(item.filters ?? {}),
    }))
  );

  const settingsRows = [
    {
      form_title: form.title,
      form_id: form.formId,
      version: form.version,
      default_language: form.defaultLanguage ?? 'Français (fr)',
      style: form.style ?? 'pages',
      instance_name: form.instanceName ?? '',
    },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(surveyRows), 'survey');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(choiceRows), 'choices');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(settingsRows), 'settings');
  XLSX.writeFile(wb, `${form.formId}.xlsx`);
}

