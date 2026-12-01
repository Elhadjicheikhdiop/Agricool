import * as XLSX from 'xlsx';
import {
  AnyRecord,
  CollectionRowIssue,
  DataSettings,
  DatabaseState,
  FormationRecord,
  OrganisationRecord,
  PerteRecord,
  PrixRecord,
  ProductionRecord,
  SiteRecord,
} from '../types/database';
import { TABLE_META } from './tableConfig';

export type CollectibleModule =
  | 'productions'
  | 'organisations'
  | 'pertes'
  | 'prix'
  | 'formations'
  | 'sites';

export const COLLECTIBLE_MODULES: CollectibleModule[] = [
  'productions',
  'organisations',
  'pertes',
  'prix',
  'formations',
  'sites',
];

export interface ValidationColumnDef {
  key: string;
  label: string;
  type: 'text' | 'number' | 'integer' | 'date' | 'list';
  unit?: string;
  editable?: boolean;
  getValue: (row: AnyRecord) => string;
}

function normalizeKey(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export interface StrictNumberResult {
  value: number;
  isInvalidFormat: boolean;
  isEmpty: boolean;
  rawDisplay: string;
}

/**
 * Strictly parses a numeric value while explicitly detecting text mistakenly typed
 * into a numeric column (e.g. "quinze", "15 tonnes", "N/A", "abc").
 */
export function parseStrictNumber(
  raw: unknown,
  options?: { allowPercentSuffix?: boolean }
): StrictNumberResult {
  if (raw === undefined || raw === null) {
    return { value: 0, isInvalidFormat: false, isEmpty: true, rawDisplay: '' };
  }
  if (typeof raw === 'number') {
    if (Number.isFinite(raw)) {
      return {
        value: raw,
        isInvalidFormat: false,
        isEmpty: false,
        rawDisplay: String(raw),
      };
    }
    return {
      value: 0,
      isInvalidFormat: true,
      isEmpty: false,
      rawDisplay: String(raw),
    };
  }

  const trimmed = String(raw).trim();
  if (trimmed === '') {
    return { value: 0, isInvalidFormat: false, isEmpty: true, rawDisplay: '' };
  }

  let candidate = trimmed;
  if (options?.allowPercentSuffix && candidate.endsWith('%')) {
    candidate = candidate.slice(0, -1).trim();
  }

  // Strip French thousand separators (spaces / narrow non-breaking spaces)
  const compact = candidate.replace(/[\s\u00A0\u202F]/g, '').replace(',', '.');
  const strictNumericRegex = /^[+-]?(\d+(\.\d+)?|\.\d+)$/;

  if (!strictNumericRegex.test(compact)) {
    return {
      value: 0,
      isInvalidFormat: true,
      isEmpty: false,
      rawDisplay: trimmed,
    };
  }

  const parsed = Number(compact);
  if (!Number.isFinite(parsed)) {
    return {
      value: 0,
      isInvalidFormat: true,
      isEmpty: false,
      rawDisplay: trimmed,
    };
  }

  return {
    value: parsed,
    isInvalidFormat: false,
    isEmpty: false,
    rawDisplay: trimmed,
  };
}

/**
 * Strictly parses a date from ISO (YYYY-MM-DD), French format (DD/MM/YYYY),
 * or spreadsheet serial number. Flags malformed text dates.
 */
export function parseStrictDate(raw: unknown): {
  value: string;
  isInvalidFormat: boolean;
  isEmpty: boolean;
  rawDisplay: string;
} {
  if (raw === undefined || raw === null) {
    return {
      value: todayIso(),
      isInvalidFormat: false,
      isEmpty: true,
      rawDisplay: '',
    };
  }
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 20000 && raw < 80000) {
    // Spreadsheet serial date (days since 1899-12-30)
    const utc = new Date(Math.round((raw - 25569) * 86400 * 1000));
    const iso = utc.toISOString().slice(0, 10);
    return { value: iso, isInvalidFormat: false, isEmpty: false, rawDisplay: iso };
  }
  const trimmed = String(raw).trim();
  if (!trimmed) {
    return {
      value: todayIso(),
      isInvalidFormat: false,
      isEmpty: true,
      rawDisplay: '',
    };
  }
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    const mn = Number(m);
    const dn = Number(d);
    if (mn >= 1 && mn <= 12 && dn >= 1 && dn <= 31) {
      return {
        value: `${y}-${m}-${d}`,
        isInvalidFormat: false,
        isEmpty: false,
        rawDisplay: trimmed,
      };
    }
  }
  const frMatch = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(trimmed);
  if (frMatch) {
    const [, d, m, y] = frMatch;
    const mn = Number(m);
    const dn = Number(d);
    if (mn >= 1 && mn <= 12 && dn >= 1 && dn <= 31) {
      const iso = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
      return { value: iso, isInvalidFormat: false, isEmpty: false, rawDisplay: trimmed };
    }
  }
  return {
    value: trimmed,
    isInvalidFormat: true,
    isEmpty: false,
    rawDisplay: trimmed,
  };
}

function splitList(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((x) => String(x).trim()).filter(Boolean);
  }
  return String(raw ?? '')
    .split(/[,;|/]+/)
    .map((x) => x.trim())
    .filter(Boolean);
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function pickField(
  normRow: Record<string, unknown>,
  aliases: string[]
): unknown {
  for (const a of aliases) {
    const key = normalizeKey(a);
    if (
      normRow[key] !== undefined &&
      normRow[key] !== null &&
      String(normRow[key]).trim() !== ''
    ) {
      return normRow[key];
    }
  }
  return undefined;
}

function resolveSiteFromRow(
  db: DatabaseState,
  rawSite: unknown,
  defaultSiteId?: string
): SiteRecord | undefined {
  const txt = String(rawSite ?? '').trim();
  if (txt) {
    const norm = normalizeKey(txt);
    const exact = db.sites.find(
      (s) =>
        normalizeKey(s.nom) === norm ||
        normalizeKey(s.code) === norm ||
        normalizeKey(s.id) === norm ||
        normalizeKey(s.commune) === norm
    );
    if (exact) return exact;
    const partial = db.sites.find(
      (s) =>
        normalizeKey(s.nom).includes(norm) ||
        norm.includes(normalizeKey(s.nom))
    );
    if (partial) return partial;
  }
  if (defaultSiteId) {
    return db.sites.find((s) => s.id === defaultSiteId);
  }
  return undefined;
}

/**
 * Returns the complete ordered column definitions for any collectible module,
 * including all custom dropdown fields configured in DataSettings.
 */
export function getModuleValidationColumns(
  module: CollectibleModule,
  settings: DataSettings
): ValidationColumnDef[] {
  const customCols: ValidationColumnDef[] = (settings.customLists ?? [])
    .filter((l) => l.table === module)
    .map((cl) => ({
      key: `custom_fields.${cl.id}`,
      label: cl.label,
      type: 'text',
      editable: true,
      getValue: (row: AnyRecord) => {
        const cf = (row as unknown as { custom_fields?: Record<string, string> })
          .custom_fields;
        return cf?.[cl.id] ?? '';
      },
    }));

  const str = (v: unknown) => (v === undefined || v === null ? '' : String(v));
  const arr = (v: unknown) => (Array.isArray(v) ? v.join(', ') : str(v));

  switch (module) {
    case 'productions':
      return [
        { key: 'code', label: 'Code', type: 'text', editable: true, getValue: (r) => str((r as ProductionRecord).code) },
        { key: 'site_nom', label: 'Site / Zone', type: 'text', editable: true, getValue: (r) => str((r as ProductionRecord).site_nom) },
        { key: 'campagne', label: 'Campagne', type: 'text', editable: true, getValue: (r) => str((r as ProductionRecord).campagne) },
        { key: 'culture', label: 'Culture', type: 'text', editable: true, getValue: (r) => str((r as ProductionRecord).culture) },
        { key: 'superficie', label: 'Superficie (ha)', type: 'number', unit: 'ha', editable: true, getValue: (r) => str((r as ProductionRecord).superficie) },
        { key: 'rendement', label: 'Rendement (t/ha)', type: 'number', unit: 't/ha', editable: true, getValue: (r) => str((r as ProductionRecord).rendement) },
        { key: 'volume', label: 'Volume (t)', type: 'number', unit: 't', editable: true, getValue: (r) => str((r as ProductionRecord).volume) },
        { key: 'mois_recolte', label: 'Mois de récolte', type: 'list', editable: true, getValue: (r) => arr((r as ProductionRecord).mois_recolte) },
        { key: 'source', label: 'Source', type: 'text', editable: true, getValue: (r) => str((r as ProductionRecord).source) },
        { key: 'date_releve', label: 'Date relevé', type: 'date', editable: true, getValue: (r) => str((r as ProductionRecord).date_releve) },
        ...customCols,
      ];

    case 'organisations':
      return [
        { key: 'code', label: 'Code', type: 'text', editable: true, getValue: (r) => str((r as OrganisationRecord).code) },
        { key: 'site_nom', label: 'Site / Zone', type: 'text', editable: true, getValue: (r) => str((r as OrganisationRecord).site_nom) },
        { key: 'type', label: 'Type OP', type: 'text', editable: true, getValue: (r) => str((r as OrganisationRecord).type) },
        { key: 'nom', label: 'Nom organisation', type: 'text', editable: true, getValue: (r) => str((r as OrganisationRecord).nom) },
        { key: 'membres', label: 'Membres', type: 'integer', editable: true, getValue: (r) => str((r as OrganisationRecord).membres) },
        { key: 'femmes', label: 'Femmes', type: 'integer', editable: true, getValue: (r) => str((r as OrganisationRecord).femmes) },
        { key: 'jeunes', label: 'Jeunes', type: 'integer', editable: true, getValue: (r) => str((r as OrganisationRecord).jeunes) },
        { key: 'responsable', label: 'Responsable', type: 'text', editable: true, getValue: (r) => str((r as OrganisationRecord).responsable) },
        { key: 'contact', label: 'Contact', type: 'text', editable: true, getValue: (r) => str((r as OrganisationRecord).contact) },
        { key: 'filieres', label: 'Filières', type: 'list', editable: true, getValue: (r) => arr((r as OrganisationRecord).filieres) },
        { key: 'date_maj', label: 'Date MAJ', type: 'date', editable: true, getValue: (r) => str((r as OrganisationRecord).date_maj) },
        ...customCols,
      ];

    case 'pertes':
      return [
        { key: 'code', label: 'Code', type: 'text', editable: true, getValue: (r) => str((r as PerteRecord).code) },
        { key: 'site_nom', label: 'Site / Zone', type: 'text', editable: true, getValue: (r) => str((r as PerteRecord).site_nom) },
        { key: 'culture', label: 'Culture', type: 'text', editable: true, getValue: (r) => str((r as PerteRecord).culture) },
        { key: 'taux', label: 'Taux pertes (%)', type: 'number', unit: '%', editable: true, getValue: (r) => str((r as PerteRecord).taux) },
        { key: 'etape', label: 'Étape critique', type: 'text', editable: true, getValue: (r) => str((r as PerteRecord).etape) },
        { key: 'pratiques.sechage', label: 'Séchage', type: 'text', editable: true, getValue: (r) => str((r as PerteRecord).pratiques?.sechage) },
        { key: 'pratiques.tri', label: 'Tri', type: 'text', editable: true, getValue: (r) => str((r as PerteRecord).pratiques?.tri) },
        { key: 'pratiques.calibrage', label: 'Calibrage', type: 'text', editable: true, getValue: (r) => str((r as PerteRecord).pratiques?.calibrage) },
        { key: 'pratiques.conditionnement', label: 'Conditionnement', type: 'text', editable: true, getValue: (r) => str((r as PerteRecord).pratiques?.conditionnement) },
        { key: 'cause_principale', label: 'Cause principale', type: 'text', editable: true, getValue: (r) => str((r as PerteRecord).cause_principale) },
        { key: 'date_observation', label: 'Date observation', type: 'date', editable: true, getValue: (r) => str((r as PerteRecord).date_observation) },
        ...customCols,
      ];

    case 'prix':
      return [
        { key: 'code', label: 'Code', type: 'text', editable: true, getValue: (r) => str((r as PrixRecord).code) },
        { key: 'site_nom', label: 'Site / Zone', type: 'text', editable: true, getValue: (r) => str((r as PrixRecord).site_nom) },
        { key: 'culture', label: 'Culture', type: 'text', editable: true, getValue: (r) => str((r as PrixRecord).culture) },
        { key: 'prix_saison', label: 'Prix saison (F/kg)', type: 'integer', unit: 'F/kg', editable: true, getValue: (r) => str((r as PrixRecord).prix_saison) },
        { key: 'prix_hors_saison', label: 'Prix hors-saison (F/kg)', type: 'integer', unit: 'F/kg', editable: true, getValue: (r) => str((r as PrixRecord).prix_hors_saison) },
        { key: 'circuits', label: 'Circuits de vente', type: 'list', editable: true, getValue: (r) => arr((r as PrixRecord).circuits) },
        { key: 'marches', label: 'Marchés', type: 'list', editable: true, getValue: (r) => arr((r as PrixRecord).marches) },
        { key: 'acteurs', label: 'Acteurs', type: 'list', editable: true, getValue: (r) => arr((r as PrixRecord).acteurs) },
        { key: 'date_releve', label: 'Date relevé', type: 'date', editable: true, getValue: (r) => str((r as PrixRecord).date_releve) },
        ...customCols,
      ];

    case 'formations':
      return [
        { key: 'code', label: 'Code', type: 'text', editable: true, getValue: (r) => str((r as FormationRecord).code) },
        { key: 'site_nom', label: 'Site / Zone', type: 'text', editable: true, getValue: (r) => str((r as FormationRecord).site_nom) },
        { key: 'theme', label: 'Thème', type: 'text', editable: true, getValue: (r) => str((r as FormationRecord).theme) },
        { key: 'domaine', label: 'Domaine', type: 'text', editable: true, getValue: (r) => str((r as FormationRecord).domaine) },
        { key: 'priorite', label: 'Priorité', type: 'text', editable: true, getValue: (r) => str((r as FormationRecord).priorite) },
        { key: 'profil', label: 'Profil ciblé', type: 'text', editable: true, getValue: (r) => str((r as FormationRecord).profil) },
        { key: 'effectif', label: 'Effectif', type: 'integer', editable: true, getValue: (r) => str((r as FormationRecord).effectif) },
        { key: 'part_femmes_pct', label: 'Part femmes (%)', type: 'number', unit: '%', editable: true, getValue: (r) => str((r as FormationRecord).part_femmes_pct) },
        { key: 'date_recensement', label: 'Date recensement', type: 'date', editable: true, getValue: (r) => str((r as FormationRecord).date_recensement) },
        ...customCols,
      ];

    case 'sites':
      return [
        { key: 'code', label: 'Code', type: 'text', editable: true, getValue: (r) => str((r as SiteRecord).code) },
        { key: 'nom', label: 'Nom du site', type: 'text', editable: true, getValue: (r) => str((r as SiteRecord).nom) },
        { key: 'region', label: 'Région', type: 'text', editable: true, getValue: (r) => str((r as SiteRecord).region) },
        { key: 'departement', label: 'Département', type: 'text', editable: true, getValue: (r) => str((r as SiteRecord).departement) },
        { key: 'commune', label: 'Commune', type: 'text', editable: true, getValue: (r) => str((r as SiteRecord).commune) },
        { key: 'gps_lat', label: 'Latitude', type: 'number', editable: true, getValue: (r) => str((r as SiteRecord).gps_lat) },
        { key: 'gps_lng', label: 'Longitude', type: 'number', editable: true, getValue: (r) => str((r as SiteRecord).gps_lng) },
        { key: 'capacite_froid_t', label: 'Capacité froid (t)', type: 'number', unit: 't', editable: true, getValue: (r) => str((r as SiteRecord).capacite_froid_t) },
        { key: 'coordinateur', label: 'Coordinateur', type: 'text', editable: true, getValue: (r) => str((r as SiteRecord).coordinateur) },
        { key: 'infrastructures', label: 'Infrastructures', type: 'text', editable: true, getValue: (r) => str((r as SiteRecord).infrastructures) },
        { key: 'date_maj', label: 'Date MAJ', type: 'date', editable: true, getValue: (r) => str((r as SiteRecord).date_maj) },
        ...customCols,
      ];
  }
}

/**
 * Applies an inline cell edit from the validation table to a single row and its rawCells map.
 */
export function applyValidationCellEdit(
  module: CollectibleModule,
  row: AnyRecord,
  rawCellMap: Record<string, string> | undefined,
  fieldKey: string,
  newValue: string,
  db: DatabaseState,
  settings: DataSettings
): { nextRow: AnyRecord; nextRawCellMap: Record<string, string> } {
  const cols = getModuleValidationColumns(module, settings);
  const col = cols.find((c) => c.key === fieldKey);
  const nextRaw: Record<string, string> = { ...(rawCellMap ?? {}) };
  const cloned = JSON.parse(JSON.stringify(row)) as Record<string, unknown>;

  if (fieldKey.startsWith('custom_fields.')) {
    const cfId = fieldKey.slice('custom_fields.'.length);
    const cf = { ...((cloned['custom_fields'] as Record<string, string>) ?? {}) };
    cf[cfId] = newValue.trim();
    cloned['custom_fields'] = cf;
    delete nextRaw[fieldKey];
    return { nextRow: cloned as unknown as AnyRecord, nextRawCellMap: nextRaw };
  }

  if (fieldKey.startsWith('pratiques.')) {
    const subKey = fieldKey.slice('pratiques.'.length);
    const prat = { ...((cloned['pratiques'] as Record<string, string>) ?? {}) };
    prat[subKey] = newValue.trim();
    cloned['pratiques'] = prat;
    delete nextRaw[fieldKey];
    return { nextRow: cloned as unknown as AnyRecord, nextRawCellMap: nextRaw };
  }

  if (fieldKey === 'site_nom') {
    const matched = resolveSiteFromRow(db, newValue);
    cloned['site_nom'] = matched ? matched.nom : newValue.trim();
    cloned['site_id'] = matched ? matched.id : '';
    delete nextRaw['site_nom'];
    return { nextRow: cloned as unknown as AnyRecord, nextRawCellMap: nextRaw };
  }

  if (col?.type === 'number' || col?.type === 'integer') {
    const parsed = parseStrictNumber(newValue, {
      allowPercentSuffix: col.unit === '%',
    });
    if (parsed.isInvalidFormat) {
      cloned[fieldKey] = 0;
      nextRaw[fieldKey] = parsed.rawDisplay;
    } else {
      cloned[fieldKey] =
        col.type === 'integer' ? Math.round(parsed.value) : parsed.value;
      delete nextRaw[fieldKey];
    }
    return { nextRow: cloned as unknown as AnyRecord, nextRawCellMap: nextRaw };
  }

  if (col?.type === 'date') {
    const parsed = parseStrictDate(newValue);
    if (parsed.isInvalidFormat) {
      cloned[fieldKey] = parsed.rawDisplay;
      nextRaw[fieldKey] = parsed.rawDisplay;
    } else {
      cloned[fieldKey] = parsed.value;
      delete nextRaw[fieldKey];
    }
    return { nextRow: cloned as unknown as AnyRecord, nextRawCellMap: nextRaw };
  }

  if (col?.type === 'list') {
    cloned[fieldKey] = splitList(newValue);
    delete nextRaw[fieldKey];
    return { nextRow: cloned as unknown as AnyRecord, nextRawCellMap: nextRaw };
  }

  cloned[fieldKey] = newValue.trim();
  delete nextRaw[fieldKey];
  return { nextRow: cloned as unknown as AnyRecord, nextRawCellMap: nextRaw };
}

/**
 * Computes a deterministic natural business fingerprint per module to detect
 * both intra-file duplicates and duplicates already existing in the database.
 */
function getDuplicateFingerprint(module: CollectibleModule, row: AnyRecord): string {
  switch (module) {
    case 'productions': {
      const p = row as ProductionRecord;
      return [
        p.site_id || normalizeKey(p.site_nom),
        normalizeKey(p.culture),
        normalizeKey(p.campagne),
        Number(p.superficie || 0).toFixed(2),
        Number(p.rendement || 0).toFixed(2),
        Number(p.volume || 0).toFixed(2),
      ].join('|');
    }
    case 'organisations': {
      const o = row as OrganisationRecord;
      return [o.site_id || normalizeKey(o.site_nom), normalizeKey(o.nom)].join('|');
    }
    case 'pertes': {
      const pr = row as PerteRecord;
      return [
        pr.site_id || normalizeKey(pr.site_nom),
        normalizeKey(pr.culture),
        normalizeKey(pr.etape),
        Number(pr.taux || 0).toFixed(2),
        pr.date_observation,
      ].join('|');
    }
    case 'prix': {
      const px = row as PrixRecord;
      return [
        px.site_id || normalizeKey(px.site_nom),
        normalizeKey(px.culture),
        Math.round(px.prix_saison || 0),
        Math.round(px.prix_hors_saison || 0),
        px.date_releve,
      ].join('|');
    }
    case 'formations': {
      const f = row as FormationRecord;
      return [
        f.site_id || normalizeKey(f.site_nom),
        normalizeKey(f.theme),
        normalizeKey(f.domaine),
      ].join('|');
    }
    case 'sites': {
      const s = row as SiteRecord;
      return [normalizeKey(s.nom), normalizeKey(s.commune)].join('|');
    }
  }
}

export function getDuplicateRowIndices(issues: CollectionRowIssue[]): number[] {
  return Array.from(
    new Set(
      issues
        .filter(
          (i) =>
            i.kind === 'duplicate_in_batch' || i.kind === 'duplicate_in_db'
        )
        .map((i) => i.rowIndex)
    )
  ).sort((a, b) => a - b);
}

/**
 * Generates and downloads a spreadsheet template (.xlsx) aligned with AgriStock columns,
 * active DataSettings dropdown lists, and any custom dropdowns configured for the module.
 */
export function downloadCollectionTemplate(
  module: CollectibleModule,
  db: DatabaseState,
  settings: DataSettings
) {
  const firstSite = db.sites[0]?.nom ?? 'Podor-Fanaye';
  const firstCulture = settings.lists.cultures[0] ?? 'Oignon';
  const firstCampagne = settings.lists.campagnes[0] ?? '2026 (Contre-saison)';
  const customForMod = (settings.customLists ?? []).filter(
    (l) => l.table === module
  );

  const customSample: Record<string, string> = {};
  for (const cl of customForMod) {
    customSample[cl.label] = cl.options[0] ?? '';
  }

  let sampleRows: Record<string, unknown>[] = [];
  switch (module) {
    case 'productions':
      sampleRows = [
        {
          Site: firstSite,
          Campagne: firstCampagne,
          Culture: firstCulture,
          'Superficie (ha)': 20,
          'Rendement (t/ha)': 24.5,
          'Volume (t)': 490,
          'Mois de récolte': 'Mars, Avril',
          Source: 'Relevé responsable de zone',
          'Date relevé': todayIso(),
          ...customSample,
        },
      ];
      break;
    case 'organisations':
      sampleRows = [
        {
          Site: firstSite,
          'Type OP': settings.lists.types_op[0] ?? 'Coopérative',
          'Nom organisation': 'GIE Producteurs Exemple',
          Membres: 120,
          Femmes: 68,
          Jeunes: 42,
          Responsable: 'Aïssatou Ndiaye',
          Contact: '+221 77 000 00 00',
          Filières: firstCulture,
          ...customSample,
        },
      ];
      break;
    case 'pertes':
      sampleRows = [
        {
          Site: firstSite,
          Culture: firstCulture,
          'Taux pertes (%)': 16.5,
          Étape: settings.lists.etapes_perte[3] ?? 'Stockage',
          Séchage: settings.lists.pratiques_sechage[0] ?? 'Claies ventilées',
          Tri: settings.lists.pratiques_tri[0] ?? 'Tri systématique',
          Calibrage: settings.lists.pratiques_calibrage[0] ?? 'Calibrage 3 calibres',
          Conditionnement:
            settings.lists.pratiques_conditionnement[0] ?? 'Sacs filet 25 kg',
          'Cause principale': 'Température élevée en fin de stockage',
          'Date observation': todayIso(),
          ...customSample,
        },
      ];
      break;
    case 'prix':
      sampleRows = [
        {
          Site: firstSite,
          Culture: firstCulture,
          'Prix saison (FCFA/kg)': 210,
          'Prix hors-saison (FCFA/kg)': 410,
          Circuits: settings.lists.circuits_vente.slice(0, 2).join(', '),
          Marchés: settings.lists.marches_destination.slice(0, 2).join(', '),
          Acteurs: 'Coopérative locale, Grossistes',
          'Date relevé': todayIso(),
          ...customSample,
        },
      ];
      break;
    case 'formations':
      sampleRows = [
        {
          Site: firstSite,
          Thème: 'Tri, calibrage et conservation en chambre froide',
          Domaine: settings.lists.domaines_formation[0] ?? 'Post-récolte',
          Priorité: 'Haute',
          Profil: 'Producteurs et responsables OP',
          Effectif: 45,
          'Part femmes (%)': 55,
          'Date recensement': todayIso(),
          ...customSample,
        },
      ];
      break;
    case 'sites':
      sampleRows = [
        {
          Nom: 'Nouveau Site Pilote',
          Région: 'Saint-Louis',
          Département: 'Podor',
          Commune: 'Fanaye',
          Latitude: 16.53,
          Longitude: -15.22,
          Accessibilité: 'Bitume direct',
          Foncier: 'Délibération communale',
          Eau: 'Forage dédié',
          Électricité: 'Senelec + Solaire',
          'Chambre froide': 'En installation',
          'Capacité froid (t)': 80,
          Coordinateur: 'Nom du coordinateur',
          Infrastructures: 'Hangar ventilé',
          ...customSample,
        },
      ];
      break;
  }

  const wb = XLSX.utils.book_new();
  const wsData = XLSX.utils.json_to_sheet(sampleRows);
  XLSX.utils.book_append_sheet(wb, wsData, 'Saisie');

  const maxRows = Math.max(
    db.sites.length,
    settings.lists.cultures.length,
    settings.lists.campagnes.length,
    settings.lists.types_op.length,
    settings.lists.etapes_perte.length,
    settings.lists.domaines_formation.length,
    ...customForMod.map((c) => c.options.length),
    1
  );
  const refRows: Record<string, string>[] = [];
  for (let i = 0; i < maxRows; i++) {
    const row: Record<string, string> = {
      'Sites autorisés': db.sites[i]?.nom ?? '',
      Cultures: settings.lists.cultures[i] ?? '',
      Campagnes: settings.lists.campagnes[i] ?? '',
      'Types OP': settings.lists.types_op[i] ?? '',
      'Étapes pertes': settings.lists.etapes_perte[i] ?? '',
      'Domaines formation': settings.lists.domaines_formation[i] ?? '',
    };
    for (const cl of customForMod) {
      row[cl.label] = cl.options[i] ?? '';
    }
    refRows.push(row);
  }
  const wsRef = XLSX.utils.json_to_sheet(refRows);
  XLSX.utils.book_append_sheet(wb, wsRef, 'Listes_autorisees');

  const safeLabel = normalizeKey(TABLE_META[module].label);
  XLSX.writeFile(wb, `modele_collecte_agristock_${safeLabel}.xlsx`);
}

/**
 * Runs complete validation on a batch of rows:
 * 1. Format checks (detecting text written inside numeric/integer/date fields via rawCells)
 * 2. Intra-lot duplicate detection AND database duplicate detection
 * 3. Required fields, referential integrity (site/dropdowns), and business coherence rules
 */
export function validateCollectionRecords(
  module: CollectibleModule,
  rows: AnyRecord[],
  db: DatabaseState,
  settings: DataSettings,
  rawCells?: Record<string, string>[]
): CollectionRowIssue[] {
  const issues: CollectionRowIssue[] = [];
  const validSiteIds = new Set(db.sites.map((s) => s.id));
  const cultureSet = new Set(settings.lists.cultures.map((c) => normalizeKey(c)));
  const opTypeSet = new Set(settings.lists.types_op.map((t) => normalizeKey(t)));
  const etapeSet = new Set(settings.lists.etapes_perte.map((e) => normalizeKey(e)));
  const domaineSet = new Set(
    settings.lists.domaines_formation.map((d) => normalizeKey(d))
  );
  const cols = getModuleValidationColumns(module, settings);
  const colLabelByKey = new Map(cols.map((c) => [c.key, c.label]));
  const colTypeByKey = new Map(cols.map((c) => [c.key, c.type]));

  // Pre-compute existing DB fingerprints for duplicate-in-db checks
  const existingDbMap = new Map<string, string>();
  for (const ex of db[module] as AnyRecord[]) {
    const fp = getDuplicateFingerprint(module, ex);
    if (!existingDbMap.has(fp)) {
      const code = String((ex as unknown as { code?: string }).code ?? ex.id);
      existingDbMap.set(fp, code);
    }
  }

  // Track first occurrence within this batch for intra-batch duplicate checks
  const seenInBatch = new Map<string, number>();

  rows.forEach((row, idx) => {
    const rawMap = rawCells?.[idx] ?? {};
    const formatErroredFields = new Set<string>();

    // 1. Format checks from preserved raw cell strings (e.g. text in numeric or date column)
    for (const [fieldKey, rawVal] of Object.entries(rawMap)) {
      if (!rawVal || !rawVal.trim()) continue;
      const colType = colTypeByKey.get(fieldKey);
      const colLabel = colLabelByKey.get(fieldKey) ?? fieldKey;
      if (colType === 'number' || colType === 'integer') {
        formatErroredFields.add(fieldKey);
        issues.push({
          rowIndex: idx,
          severity: 'error',
          kind: 'format',
          field: fieldKey,
          rawValue: rawVal,
          message: `Format texte dans un champ numérique (« ${colLabel} » = "${rawVal}") : saisissez un chiffre valide.`,
        });
      } else if (colType === 'date') {
        formatErroredFields.add(fieldKey);
        issues.push({
          rowIndex: idx,
          severity: 'error',
          kind: 'format',
          field: fieldKey,
          rawValue: rawVal,
          message: `Format de date invalide (« ${colLabel} » = "${rawVal}") : attendu AAAA-MM-JJ ou JJ/MM/AAAA.`,
        });
      }
    }

    // 2. Intra-batch duplicate check (only when row has no format-broken key values)
    const fp = getDuplicateFingerprint(module, row);
    const firstBatchIdx = seenInBatch.get(fp);
    if (firstBatchIdx !== undefined) {
      issues.push({
        rowIndex: idx,
        severity: 'warning',
        kind: 'duplicate_in_batch',
        field: 'code',
        message: `Doublon dans ce lot : ligne identique à la ligne #${firstBatchIdx + 1}. Supprimez-la pour éviter un double comptage.`,
      });
    } else {
      seenInBatch.set(fp, idx);
    }

    // 3. Database duplicate check
    const existingCode = existingDbMap.get(fp);
    if (existingCode) {
      issues.push({
        rowIndex: idx,
        severity: 'warning',
        kind: 'duplicate_in_db',
        field: 'code',
        message: `Doublon avec la base centrale : un enregistrement identique (${existingCode}) existe déjà.`,
      });
    }

    // 4. Module-specific referential, missing & coherence rules
    switch (module) {
      case 'productions': {
        const p = row as ProductionRecord;
        if (!p.site_id || !validSiteIds.has(p.site_id)) {
          issues.push({
            rowIndex: idx,
            severity: 'error',
            kind: 'referential',
            field: 'site_nom',
            message: `Site introuvable (« ${p.site_nom || 'vide'} »). Indiquez un site pilote valide.`,
          });
        }
        if (!p.culture?.trim()) {
          issues.push({
            rowIndex: idx,
            severity: 'error',
            kind: 'missing',
            field: 'culture',
            message: 'Culture manquante.',
          });
        } else if (!cultureSet.has(normalizeKey(p.culture))) {
          issues.push({
            rowIndex: idx,
            severity: 'warning',
            kind: 'referential',
            field: 'culture',
            message: `Culture « ${p.culture} » absente des listes de paramètres.`,
          });
        }

        if (!formatErroredFields.has('superficie') && !(p.superficie > 0)) {
          issues.push({
            rowIndex: idx,
            severity: 'error',
            kind: 'missing',
            field: 'superficie',
            message: 'Superficie (ha) doit être strictement positive.',
          });
        }
        if (!formatErroredFields.has('rendement') && !(p.rendement > 0)) {
          issues.push({
            rowIndex: idx,
            severity: 'error',
            kind: 'missing',
            field: 'rendement',
            message: 'Rendement (t/ha) doit être strictement positif.',
          });
        }
        if (!formatErroredFields.has('volume') && !(p.volume > 0)) {
          issues.push({
            rowIndex: idx,
            severity: 'error',
            kind: 'missing',
            field: 'volume',
            message: 'Volume (t) doit être strictement positif.',
          });
        }

        if (
          !formatErroredFields.has('superficie') &&
          !formatErroredFields.has('rendement') &&
          !formatErroredFields.has('volume') &&
          p.superficie > 0 &&
          p.rendement > 0 &&
          p.volume > 0
        ) {
          const expected = p.superficie * p.rendement;
          const diffPct =
            (Math.abs(p.volume - expected) / Math.max(expected, 1)) * 100;
          if (diffPct > settings.thresholds.volumeTolerancePct) {
            issues.push({
              rowIndex: idx,
              severity: 'warning',
              kind: 'coherence',
              field: 'volume',
              message: `Volume (${p.volume} t) différent de superficie × rendement (${expected.toFixed(1)} t, écart ${diffPct.toFixed(1)} %).`,
            });
          }
        }
        break;
      }

      case 'organisations': {
        const o = row as OrganisationRecord;
        if (!o.site_id || !validSiteIds.has(o.site_id)) {
          issues.push({
            rowIndex: idx,
            severity: 'error',
            kind: 'referential',
            field: 'site_nom',
            message: `Site introuvable (« ${o.site_nom || 'vide'} »).`,
          });
        }
        if (!o.nom?.trim()) {
          issues.push({
            rowIndex: idx,
            severity: 'error',
            kind: 'missing',
            field: 'nom',
            message: 'Nom de l’organisation obligatoire.',
          });
        }
        if (!formatErroredFields.has('membres') && !(o.membres > 0)) {
          issues.push({
            rowIndex: idx,
            severity: 'error',
            kind: 'missing',
            field: 'membres',
            message: 'Effectif total (membres) doit être supérieur à 0.',
          });
        }
        if (
          !formatErroredFields.has('femmes') &&
          !formatErroredFields.has('membres') &&
          (o.femmes > o.membres || o.femmes < 0)
        ) {
          issues.push({
            rowIndex: idx,
            severity: 'error',
            kind: 'coherence',
            field: 'femmes',
            message: `Effectif femmes (${o.femmes}) incohérent par rapport aux membres (${o.membres}).`,
          });
        }
        if (
          !formatErroredFields.has('jeunes') &&
          !formatErroredFields.has('membres') &&
          (o.jeunes > o.membres || o.jeunes < 0)
        ) {
          issues.push({
            rowIndex: idx,
            severity: 'error',
            kind: 'coherence',
            field: 'jeunes',
            message: `Effectif jeunes (${o.jeunes}) incohérent par rapport aux membres (${o.membres}).`,
          });
        }
        if (o.type && !opTypeSet.has(normalizeKey(o.type))) {
          issues.push({
            rowIndex: idx,
            severity: 'warning',
            kind: 'referential',
            field: 'type',
            message: `Type OP « ${o.type} » non référencé dans les paramètres.`,
          });
        }
        break;
      }

      case 'pertes': {
        const pr = row as PerteRecord;
        if (!pr.site_id || !validSiteIds.has(pr.site_id)) {
          issues.push({
            rowIndex: idx,
            severity: 'error',
            kind: 'referential',
            field: 'site_nom',
            message: `Site introuvable (« ${pr.site_nom || 'vide'} »).`,
          });
        }
        if (!pr.culture?.trim()) {
          issues.push({
            rowIndex: idx,
            severity: 'error',
            kind: 'missing',
            field: 'culture',
            message: 'Culture manquante.',
          });
        }
        if (!formatErroredFields.has('taux')) {
          if (pr.taux < 0 || pr.taux > 100) {
            issues.push({
              rowIndex: idx,
              severity: 'error',
              kind: 'coherence',
              field: 'taux',
              message: `Taux de perte (${pr.taux} %) doit être compris entre 0 et 100 %.`,
            });
          } else if (pr.taux > settings.thresholds.criticalLossPct) {
            issues.push({
              rowIndex: idx,
              severity: 'warning',
              kind: 'coherence',
              field: 'taux',
              message: `Taux critique (${pr.taux} % > seuil ${settings.thresholds.criticalLossPct} %) : générera une alerte dans À vérifier.`,
            });
          }
        }
        if (pr.etape && !etapeSet.has(normalizeKey(pr.etape))) {
          issues.push({
            rowIndex: idx,
            severity: 'warning',
            kind: 'referential',
            field: 'etape',
            message: `Étape « ${pr.etape} » hors liste contrôlée.`,
          });
        }
        break;
      }

      case 'prix': {
        const px = row as PrixRecord;
        if (!px.site_id || !validSiteIds.has(px.site_id)) {
          issues.push({
            rowIndex: idx,
            severity: 'error',
            kind: 'referential',
            field: 'site_nom',
            message: `Site introuvable (« ${px.site_nom || 'vide'} »).`,
          });
        }
        if (!formatErroredFields.has('prix_saison') && !(px.prix_saison > 0)) {
          issues.push({
            rowIndex: idx,
            severity: 'error',
            kind: 'missing',
            field: 'prix_saison',
            message: 'Le prix saison doit être strictement positif (FCFA/kg).',
          });
        }
        if (
          !formatErroredFields.has('prix_hors_saison') &&
          !(px.prix_hors_saison > 0)
        ) {
          issues.push({
            rowIndex: idx,
            severity: 'error',
            kind: 'missing',
            field: 'prix_hors_saison',
            message: 'Le prix hors-saison doit être strictement positif (FCFA/kg).',
          });
        }
        if (
          !formatErroredFields.has('prix_saison') &&
          !formatErroredFields.has('prix_hors_saison') &&
          px.prix_saison > 0 &&
          px.prix_hors_saison > 0 &&
          px.prix_hors_saison < px.prix_saison
        ) {
          issues.push({
            rowIndex: idx,
            severity: 'warning',
            kind: 'coherence',
            field: 'prix_hors_saison',
            message: `Prix hors-saison (${px.prix_hors_saison} F) inférieur au prix saison (${px.prix_saison} F).`,
          });
        }
        break;
      }

      case 'formations': {
        const f = row as FormationRecord;
        if (!f.site_id || !validSiteIds.has(f.site_id)) {
          issues.push({
            rowIndex: idx,
            severity: 'error',
            kind: 'referential',
            field: 'site_nom',
            message: `Site introuvable (« ${f.site_nom || 'vide'} »).`,
          });
        }
        if (!f.theme?.trim()) {
          issues.push({
            rowIndex: idx,
            severity: 'error',
            kind: 'missing',
            field: 'theme',
            message: 'Thème de formation obligatoire.',
          });
        }
        if (!formatErroredFields.has('effectif') && !(f.effectif > 0)) {
          issues.push({
            rowIndex: idx,
            severity: 'error',
            kind: 'missing',
            field: 'effectif',
            message: 'Effectif à former doit être supérieur à 0.',
          });
        }
        if (
          !formatErroredFields.has('part_femmes_pct') &&
          (f.part_femmes_pct < 0 || f.part_femmes_pct > 100)
        ) {
          issues.push({
            rowIndex: idx,
            severity: 'error',
            kind: 'coherence',
            field: 'part_femmes_pct',
            message: 'La part femmes (%) doit être entre 0 et 100.',
          });
        }
        if (f.domaine && !domaineSet.has(normalizeKey(f.domaine))) {
          issues.push({
            rowIndex: idx,
            severity: 'warning',
            kind: 'referential',
            field: 'domaine',
            message: `Domaine « ${f.domaine} » hors liste contrôlée.`,
          });
        }
        break;
      }

      case 'sites': {
        const s = row as SiteRecord;
        if (!s.nom?.trim()) {
          issues.push({
            rowIndex: idx,
            severity: 'error',
            kind: 'missing',
            field: 'nom',
            message: 'Nom du site obligatoire.',
          });
        }
        if (
          !formatErroredFields.has('gps_lat') &&
          !formatErroredFields.has('gps_lng') &&
          (s.gps_lat < 12 ||
            s.gps_lat > 17 ||
            s.gps_lng < -18 ||
            s.gps_lng > -11)
        ) {
          issues.push({
            rowIndex: idx,
            severity: 'warning',
            kind: 'coherence',
            field: 'gps_lat',
            message: 'Coordonnées GPS hors périmètre Sénégal attendu.',
          });
        }
        break;
      }
    }
  });

  return issues;
}

export interface ParsedCollectionFile {
  rows: AnyRecord[];
  rawCells: Record<string, string>[];
  issues: CollectionRowIssue[];
  detectedColumns: string[];
  rawRowCount: number;
}

/**
 * Reads an uploaded .xlsx or .csv file, maps French/canonical headers into strongly typed
 * AgriStock records while preserving raw cell strings whenever a format error occurs
 * (e.g. text typed in a numeric or date column), then runs full validation.
 */
export async function parseAndValidateCollectionFile(
  file: File,
  module: CollectibleModule,
  db: DatabaseState,
  settings: DataSettings,
  options: { defaultSiteId?: string; submittedBy?: string }
): Promise<ParsedCollectionFile> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const sheetName = wb.SheetNames[0];
  const sheet = wb.Sheets[sheetName];
  const rawObjects = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
  });

  const detectedColumns =
    rawObjects.length > 0 ? Object.keys(rawObjects[0]) : [];
  const customListsForMod = (settings.customLists ?? []).filter(
    (l) => l.table === module
  );
  const ts = Date.now();
  const existingLen = db[module].length;

  const nonEmptyRaw = rawObjects.filter((obj) =>
    Object.values(obj).some((v) => String(v ?? '').trim() !== '')
  );

  const rawCells: Record<string, string>[] = [];

  const rows: AnyRecord[] = nonEmptyRaw.map((raw, i) => {
    const normRow: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(raw)) {
      normRow[normalizeKey(k)] = v;
    }

    const rowRawErrors: Record<string, string> = {};

    const readNum = (
      fieldKey: string,
      aliases: string[],
      fallback = 0,
      allowPercentSuffix = false
    ): number => {
      const picked = pickField(normRow, aliases);
      const res = parseStrictNumber(picked, { allowPercentSuffix });
      if (res.isInvalidFormat) {
        rowRawErrors[fieldKey] = res.rawDisplay;
        return fallback;
      }
      return res.isEmpty ? fallback : res.value;
    };

    const readDate = (fieldKey: string, aliases: string[]): string => {
      const picked = pickField(normRow, aliases);
      const res = parseStrictDate(picked);
      if (res.isInvalidFormat) {
        rowRawErrors[fieldKey] = res.rawDisplay;
        return res.rawDisplay;
      }
      return res.value;
    };

    const customFields: Record<string, string> = {};
    for (const cl of customListsForMod) {
      const val = pickField(normRow, [cl.label, cl.id]);
      if (val !== undefined) {
        customFields[cl.id] = String(val).trim();
      }
    }
    const cfPatch =
      Object.keys(customFields).length > 0
        ? { custom_fields: customFields }
        : {};

    const rawSite = pickField(normRow, [
      'site',
      'site_nom',
      'zone',
      'site_id',
      'localite',
    ]);
    const matchedSite = resolveSiteFromRow(db, rawSite, options.defaultSiteId);
    const seq = String(existingLen + i + 1).padStart(2, '0');
    const id = `${module}-col-${ts}-${i}`;
    const sourceLabel = options.submittedBy?.trim()
      ? `Import responsable · ${options.submittedBy.trim()}`
      : `Import fichier · ${file.name}`;

    let built: AnyRecord;

    switch (module) {
      case 'productions': {
        const sup = readNum('superficie', ['superficie', 'superficie_ha', 'surface', 'ha']);
        const rnd = readNum('rendement', ['rendement', 'rendement_t_ha', 't_ha']);
        const volRaw = pickField(normRow, ['volume', 'volume_t', 'tonnage', 'production']);
        let vol: number;
        if (volRaw !== undefined) {
          vol = readNum('volume', ['volume', 'volume_t', 'tonnage', 'production']);
        } else {
          vol = Number((sup * rnd).toFixed(1));
        }
        const mois = splitList(
          pickField(normRow, ['mois_recolte', 'mois_de_recolte', 'mois', 'recolte'])
        );
        built = {
          id,
          code: String(pickField(normRow, ['code']) ?? `PROD-2026-${seq}`),
          site_id: matchedSite?.id ?? '',
          site_nom: matchedSite?.nom ?? String(rawSite ?? ''),
          campagne: String(
            pickField(normRow, ['campagne', 'saison']) ??
              settings.lists.campagnes[0] ??
              '2026 (Contre-saison)'
          ).trim(),
          culture: String(
            pickField(normRow, ['culture', 'filiere', 'speculation']) ?? ''
          ).trim(),
          superficie: sup,
          rendement: rnd,
          volume: vol,
          mois_recolte: mois.length > 0 ? mois : ['Mars', 'Avril'],
          source: String(
            pickField(normRow, ['source']) ?? sourceLabel
          ).trim(),
          date_releve: readDate('date_releve', ['date_releve', 'date']),
          ...cfPatch,
        } as ProductionRecord;
        break;
      }

      case 'organisations': {
        const filieres = splitList(
          pickField(normRow, ['filieres', 'filiere', 'cultures', 'culture'])
        );
        built = {
          id,
          code: String(pickField(normRow, ['code']) ?? `OP-2026-${seq}`),
          site_id: matchedSite?.id ?? '',
          site_nom: matchedSite?.nom ?? String(rawSite ?? ''),
          type: String(
            pickField(normRow, ['type', 'type_op', 'statut']) ??
              settings.lists.types_op[0] ??
              'Coopérative'
          ).trim(),
          nom: String(
            pickField(normRow, ['nom', 'nom_organisation', 'organisation', 'op']) ?? ''
          ).trim(),
          membres: Math.round(readNum('membres', ['membres', 'effectif', 'total'])),
          femmes: Math.round(readNum('femmes', ['femmes', 'nb_femmes'])),
          jeunes: Math.round(readNum('jeunes', ['jeunes', 'nb_jeunes'])),
          responsable: String(
            pickField(normRow, ['responsable', 'president', 'presidente']) ??
              options.submittedBy ??
              'À préciser'
          ).trim(),
          contact: String(
            pickField(normRow, ['contact', 'telephone', 'tel']) ?? '—'
          ).trim(),
          filieres:
            filieres.length > 0
              ? filieres
              : [settings.lists.cultures[0] ?? 'Oignon'],
          date_maj: readDate('date_maj', ['date_maj', 'date']),
          ...cfPatch,
        } as OrganisationRecord;
        break;
      }

      case 'pertes': {
        built = {
          id,
          code: String(pickField(normRow, ['code']) ?? `PR-2026-${seq}`),
          site_id: matchedSite?.id ?? '',
          site_nom: matchedSite?.nom ?? String(rawSite ?? ''),
          culture: String(
            pickField(normRow, ['culture', 'filiere']) ?? ''
          ).trim(),
          taux: readNum(
            'taux',
            ['taux', 'taux_pertes', 'taux_pertes_', 'perte', 'pertes'],
            0,
            true
          ),
          etape: String(
            pickField(normRow, ['etape', 'stade']) ??
              settings.lists.etapes_perte[3] ??
              'Stockage'
          ).trim(),
          pratiques: {
            sechage: String(
              pickField(normRow, ['sechage', 'pratique_sechage']) ??
                settings.lists.pratiques_sechage[0] ??
                'Claies ventilées'
            ).trim(),
            tri: String(
              pickField(normRow, ['tri', 'pratique_tri']) ??
                settings.lists.pratiques_tri[0] ??
                'Tri systématique'
            ).trim(),
            calibrage: String(
              pickField(normRow, ['calibrage', 'pratique_calibrage']) ??
                settings.lists.pratiques_calibrage[0] ??
                'Calibrage 3 calibres'
            ).trim(),
            conditionnement: String(
              pickField(normRow, ['conditionnement', 'emballage']) ??
                settings.lists.pratiques_conditionnement[0] ??
                'Sacs filet 25 kg'
            ).trim(),
          },
          cause_principale: String(
            pickField(normRow, ['cause_principale', 'cause', 'observation']) ??
              'Relevé terrain importé'
          ).trim(),
          date_observation: readDate('date_observation', [
            'date_observation',
            'date',
          ]),
          ...cfPatch,
        } as PerteRecord;
        break;
      }

      case 'prix': {
        const circuits = splitList(pickField(normRow, ['circuits', 'circuit']));
        const marches = splitList(pickField(normRow, ['marches', 'marche']));
        const acteurs = splitList(pickField(normRow, ['acteurs', 'acteur']));
        built = {
          id,
          code: String(pickField(normRow, ['code']) ?? `PRX-2026-${seq}`),
          site_id: matchedSite?.id ?? '',
          site_nom: matchedSite?.nom ?? String(rawSite ?? ''),
          culture: String(
            pickField(normRow, ['culture', 'filiere']) ??
              settings.lists.cultures[0] ??
              'Oignon'
          ).trim(),
          prix_saison: Math.round(
            readNum('prix_saison', [
              'prix_saison',
              'prix_saison_fcfa_kg',
              'prix_bord_champ',
              'saison',
            ])
          ),
          prix_hors_saison: Math.round(
            readNum('prix_hors_saison', [
              'prix_hors_saison',
              'prix_hors_saison_fcfa_kg',
              'hors_saison',
              'soudure',
            ])
          ),
          circuits:
            circuits.length > 0
              ? circuits
              : [settings.lists.circuits_vente[0] ?? 'Coopérative groupée'],
          marches:
            marches.length > 0
              ? marches
              : [settings.lists.marches_destination[0] ?? 'Dakar'],
          acteurs: acteurs.length > 0 ? acteurs : ['Coopérative locale'],
          date_releve: readDate('date_releve', ['date_releve', 'date']),
          ...cfPatch,
        } as PrixRecord;
        break;
      }

      case 'formations': {
        const rawPrio = String(
          pickField(normRow, ['priorite', 'urgence']) ?? 'Haute'
        ).trim();
        const priorite: FormationRecord['priorite'] =
          normalizeKey(rawPrio) === 'moyenne'
            ? 'Moyenne'
            : normalizeKey(rawPrio) === 'normale'
              ? 'Normale'
              : 'Haute';
        built = {
          id,
          code: String(pickField(normRow, ['code']) ?? `FRM-2026-${seq}`),
          site_id: matchedSite?.id ?? '',
          site_nom: matchedSite?.nom ?? String(rawSite ?? ''),
          theme: String(
            pickField(normRow, ['theme', 'intitule', 'formation', 'sujet']) ?? ''
          ).trim(),
          domaine: String(
            pickField(normRow, ['domaine', 'categorie']) ??
              settings.lists.domaines_formation[0] ??
              'Post-récolte'
          ).trim(),
          priorite,
          profil: String(
            pickField(normRow, ['profil', 'public', 'beneficiaires']) ??
              'Producteurs et membres OP'
          ).trim(),
          effectif: Math.round(
            readNum('effectif', ['effectif', 'participants', 'nombre'])
          ),
          part_femmes_pct: readNum(
            'part_femmes_pct',
            ['part_femmes_pct', 'part_femmes', 'femmes_pct', 'femmes'],
            0,
            true
          ),
          date_recensement: readDate('date_recensement', [
            'date_recensement',
            'date',
          ]),
          ...cfPatch,
        } as FormationRecord;
        break;
      }

      case 'sites': {
        built = {
          id,
          code: String(pickField(normRow, ['code']) ?? `SITE-${seq}`),
          nom: String(pickField(normRow, ['nom', 'site']) ?? '').trim(),
          region: String(pickField(normRow, ['region']) ?? 'Saint-Louis').trim(),
          departement: String(pickField(normRow, ['departement']) ?? '').trim(),
          commune: String(pickField(normRow, ['commune']) ?? '').trim(),
          gps_lat: readNum('gps_lat', ['gps_lat', 'latitude', 'lat'], 15.5),
          gps_lng: readNum('gps_lng', ['gps_lng', 'longitude', 'lng'], -16.1),
          accessibilite: 'Bitume direct',
          foncier: 'Délibération communale',
          eau: 'Forage dédié',
          electricite: 'Senelec + Solaire',
          infrastructures: String(
            pickField(normRow, ['infrastructures']) ?? 'À documenter'
          ).trim(),
          chambre_froide: 'Planifiée',
          capacite_froid_t: readNum(
            'capacite_froid_t',
            ['capacite_froid_t', 'capacite_froid', 'capacite'],
            80
          ),
          coordinateur: String(
            pickField(normRow, ['coordinateur', 'responsable']) ??
              options.submittedBy ??
              'À désigner'
          ).trim(),
          date_maj: readDate('date_maj', ['date_maj', 'date']),
          observations: String(
            pickField(normRow, ['observations', 'notes']) ?? ''
          ).trim(),
          photos: [],
          ...cfPatch,
        } as SiteRecord;
        break;
      }
    }

    rawCells.push(rowRawErrors);
    return built;
  });

  const issues = validateCollectionRecords(module, rows, db, settings, rawCells);
  return {
    rows,
    rawCells,
    issues,
    detectedColumns,
    rawRowCount: rawObjects.length,
  };
}
