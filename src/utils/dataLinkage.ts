import {
  collection as collectionLite,
  doc as docLite,
  getDoc as getDocLite,
  getDocs as getDocsLite,
  serverTimestamp as serverTimestampLite,
  writeBatch as writeBatchLite,
} from 'firebase/firestore/lite';
import { firestoreLiteDb } from '../firebase';
import { DatabaseState, SiteRecord } from '../types/database';
import {
  BackendProviderType,
  FirestoreCollectionContract,
  LinkedWorkspaceSnapshot,
  NormalizedAnswerFact,
  NormalizedKoboFormEntity,
  NormalizedSubmissionEntity,
  RelationalForeignKeyDef,
  WorkspacePayload,
  WorkspaceRepository,
} from '../types/dataLinkage';
import { KoboImportedForm, KoboSubmissionRecord } from '../types/kobo';
import {
  getFormDetailedColumns,
  recomputeKoboCalculations,
  resolveKoboColumnValue,
} from './xlsformEngine';
import {
  getRankWeightedPoints,
  isColumnEligibleForSubmission,
} from './surveyAnalyticsEngine';

export const WORKSPACE_STORAGE_KEY = 'agristock_hub_db_v1';
const LEGACY_WORKSPACE_STORAGE_KEY = 'africool_hub_db_v1';
const IDB_NAME = 'agristock_idb_v1';
const IDB_STORE = 'workspace';
const IDB_MAIN_KEY = 'main';
const SHARED_WORKSPACE_COLLECTION = 'shared_workspaces';
const SHARED_WORKSPACE_DOC_ID = 'agristock_main_v1';

export const AGRISTOCK_RELATIONAL_FOREIGN_KEYS: RelationalForeignKeyDef[] = [
  {
    fromTable: 'productions',
    fromColumn: 'site_id',
    toTable: 'sites',
    toColumn: 'id',
    cardinality: 'N:1',
    onDelete: 'CASCADE',
  },
  {
    fromTable: 'organisations',
    fromColumn: 'site_id',
    toTable: 'sites',
    toColumn: 'id',
    cardinality: 'N:1',
    onDelete: 'CASCADE',
  },
  {
    fromTable: 'pertes',
    fromColumn: 'site_id',
    toTable: 'sites',
    toColumn: 'id',
    cardinality: 'N:1',
    onDelete: 'CASCADE',
  },
  {
    fromTable: 'prix',
    fromColumn: 'site_id',
    toTable: 'sites',
    toColumn: 'id',
    cardinality: 'N:1',
    onDelete: 'CASCADE',
  },
  {
    fromTable: 'formations',
    fromColumn: 'site_id',
    toTable: 'sites',
    toColumn: 'id',
    cardinality: 'N:1',
    onDelete: 'CASCADE',
  },
  {
    fromTable: 'alertes',
    fromColumn: 'site_id',
    toTable: 'sites',
    toColumn: 'id',
    cardinality: 'N:1',
    onDelete: 'SET NULL',
  },
  {
    fromTable: 'journal',
    fromColumn: 'site_id',
    toTable: 'sites',
    toColumn: 'id',
    cardinality: 'N:1',
    onDelete: 'SET NULL',
  },
  {
    fromTable: 'kobo_submissions',
    fromColumn: 'form_id',
    toTable: 'kobo_forms',
    toColumn: 'id',
    cardinality: 'N:1',
    onDelete: 'CASCADE',
  },
  {
    fromTable: 'kobo_submissions',
    fromColumn: 'site_id',
    toTable: 'sites',
    toColumn: 'id',
    cardinality: 'N:1',
    onDelete: 'SET NULL',
  },
  {
    fromTable: 'kobo_submissions',
    fromColumn: 'organisation_id',
    toTable: 'organisations',
    toColumn: 'id',
    cardinality: 'N:1',
    onDelete: 'SET NULL',
  },
  {
    fromTable: 'kobo_answers',
    fromColumn: 'submission_id',
    toTable: 'kobo_submissions',
    toColumn: 'id',
    cardinality: 'N:1',
    onDelete: 'CASCADE',
  },
  {
    fromTable: 'kobo_answers',
    fromColumn: 'form_id',
    toTable: 'kobo_forms',
    toColumn: 'id',
    cardinality: 'N:1',
    onDelete: 'CASCADE',
  },
  {
    fromTable: 'kobo_answers',
    fromColumn: 'site_id',
    toTable: 'sites',
    toColumn: 'id',
    cardinality: 'N:1',
    onDelete: 'SET NULL',
  },
];

function normKey(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

function findMatchingSite(
  rawCandidate: string,
  sites: SiteRecord[]
): SiteRecord | undefined {
  const c = rawCandidate.trim();
  if (!c) return undefined;
  const cn = normKey(c);
  return sites.find(
    (s) =>
      s.id === c ||
      s.code.toLowerCase() === c.toLowerCase() ||
      normKey(s.nom) === cn ||
      normKey(s.code) === cn ||
      (cn.length >= 4 && normKey(s.nom).includes(cn))
  );
}

/**
 * Automatically resolves AgriStock entity foreign keys (site_id, organisation_id, region, culture)
 * for any KoBo submission using CSV references, field names, and values.
 */
export function resolveSubmissionEntityLinks(
  form: KoboImportedForm,
  submission: KoboSubmissionRecord,
  db?: DatabaseState
): Pick<
  KoboSubmissionRecord,
  | 'linkedSiteId'
  | 'linkedSiteName'
  | 'linkedOrganisationId'
  | 'linkedRegion'
  | 'linkedCulture'
> {
  if (!db) {
    return {
      linkedSiteId: submission.linkedSiteId,
      linkedSiteName: submission.linkedSiteName,
      linkedOrganisationId: submission.linkedOrganisationId,
      linkedRegion: submission.linkedRegion,
      linkedCulture: submission.linkedCulture,
    };
  }

  const cols = getFormDetailedColumns(form);
  const computed = recomputeKoboCalculations(form, submission.values);

  let matchedSite: SiteRecord | undefined;
  let linkedOrganisationId: string | undefined;
  let linkedRegion: string | undefined;
  let linkedCulture: string | undefined;

  for (const col of cols) {
    if (col.repeatName !== undefined) continue;
    const fName = col.sourceFieldName.toLowerCase();
    const fLabel = col.label.toLowerCase();
    const fileSrc = (col.field?.fileSource ?? '').toLowerCase();

    const codeVal = resolveKoboColumnValue(col, computed, form, 'codes').trim();
    const labelVal = resolveKoboColumnValue(col, computed, form, 'labels').trim();
    if (!codeVal && !labelVal) continue;

    // 1. Site foreign key
    if (
      !matchedSite &&
      (fileSrc.includes('site') ||
        /\bsite\b|site_id|site_rattachement|zone_site/.test(fName) ||
        /\bsite\b/.test(fLabel))
    ) {
      matchedSite =
        findMatchingSite(codeVal, db.sites) ??
        findMatchingSite(labelVal, db.sites);
    }

    // 2. Organisation foreign key
    if (
      !linkedOrganisationId &&
      (fileSrc.includes('organis') ||
        /(organisation|cooperative|coop|gie|groupement|op_)/.test(fName) ||
        /(organisation|coopérative|groupement)/.test(fLabel))
    ) {
      const cn = normKey(labelVal || codeVal);
      const foundOrg = db.organisations.find(
        (o) =>
          o.id === codeVal ||
          o.code.toLowerCase() === codeVal.toLowerCase() ||
          normKey(o.nom) === cn
      );
      if (foundOrg) {
        linkedOrganisationId = foundOrg.id;
        if (!matchedSite && foundOrg.site_id) {
          matchedSite = db.sites.find((s) => s.id === foundOrg.site_id);
        }
      }
    }

    // 3. Culture
    if (
      !linkedCulture &&
      (fileSrc.includes('culture') ||
        /culture|produit|speculation/.test(fName) ||
        /culture|spéculation/.test(fLabel))
    ) {
      linkedCulture = labelVal || codeVal;
    }

    // 4. Region
    if (
      !linkedRegion &&
      (fileSrc.includes('region') ||
        /region|zone/.test(fName) ||
        /région/.test(fLabel))
    ) {
      linkedRegion = labelVal || codeVal;
    }
  }

  // Fallback: preserve explicit linkedSiteId if still valid in db.sites
  if (!matchedSite && submission.linkedSiteId) {
    matchedSite = db.sites.find((s) => s.id === submission.linkedSiteId);
  }

  if (matchedSite && !linkedRegion) {
    linkedRegion = matchedSite.region;
  }

  return {
    linkedSiteId: matchedSite?.id,
    linkedSiteName: matchedSite?.nom,
    linkedOrganisationId,
    linkedRegion,
    linkedCulture,
  };
}

export function enrichKoboFormsWithLinks(
  forms: KoboImportedForm[],
  db: DatabaseState
): KoboImportedForm[] {
  return forms.map((form) => {
    let changed = false;
    const nextSubs = form.submissions.map((sub) => {
      const links = resolveSubmissionEntityLinks(form, sub, db);
      if (
        links.linkedSiteId !== sub.linkedSiteId ||
        links.linkedSiteName !== sub.linkedSiteName ||
        links.linkedOrganisationId !== sub.linkedOrganisationId ||
        links.linkedRegion !== sub.linkedRegion ||
        links.linkedCulture !== sub.linkedCulture
      ) {
        changed = true;
        return { ...sub, ...links };
      }
      return sub;
    });
    return changed ? { ...form, submissions: nextSubs } : form;
  });
}

/**
 * Builds a complete, normalized relational graph linking every AgriStock table,
 * KoBo form, submission, and atomic detached answer — ready for Supabase (PostgreSQL)
 * or Firebase (Firestore) ingestion.
 */
export function normalizeWorkspaceGraph(
  payload: WorkspacePayload
): LinkedWorkspaceSnapshot {
  const siteIds = new Set(payload.db.sites.map((s) => s.id));
  const koboFormsEntities: NormalizedKoboFormEntity[] = [];
  const koboSubmissionsEntities: NormalizedSubmissionEntity[] = [];
  const koboAnswerFacts: NormalizedAnswerFact[] = [];
  const sitesWithSurveys = new Set<string>();

  for (const form of payload.koboForms) {
    koboFormsEntities.push({
      id: form.id,
      form_id: form.formId,
      title: form.title,
      description: form.description ?? '',
      version: form.version,
      source_format: form.sourceFormat,
      default_language: form.defaultLanguage ?? 'Français (fr)',
      imported_at: form.importedAt,
      updated_at: form.updatedAt ?? form.importedAt,
      schema_json: {
        nodes: form.nodes,
        choices: form.choices,
        style: form.style ?? null,
        instanceName: form.instanceName ?? null,
        languages: form.languages ?? [],
        allowChoiceDuplicates: Boolean(form.allowChoiceDuplicates),
      },
    });

    const cols = getFormDetailedColumns(form);
    for (const sub of form.submissions) {
      const links = resolveSubmissionEntityLinks(form, sub, payload.db);
      const computed = recomputeKoboCalculations(form, sub.values);
      const resolvedSiteId =
        links.linkedSiteId && siteIds.has(links.linkedSiteId)
          ? links.linkedSiteId
          : null;
      if (resolvedSiteId) sitesWithSurveys.add(resolvedSiteId);

      koboSubmissionsEntities.push({
        id: sub.id,
        uuid: sub.uuid || sub.id,
        form_id: form.id,
        form_version: sub.formVersion,
        code: sub.code,
        instance_name: sub.instanceName ?? null,
        status: sub.status,
        validation_comment: sub.validationComment ?? null,
        submitted_by: sub.submittedBy ?? null,
        submitted_at: sub.submittedAt,
        updated_at: sub.updatedAt ?? null,
        site_id: resolvedSiteId,
        site_nom: links.linkedSiteName ?? null,
        organisation_id: links.linkedOrganisationId ?? null,
        region: links.linkedRegion ?? null,
        culture: links.linkedCulture ?? null,
        values_json: computed,
        flat_cells_json: sub.flatCells ?? {},
        raw_cells_json: sub.rawCells ?? {},
        audit_log_json: sub.auditLog ?? [],
      });

      for (const col of cols) {
        const isRelevant = isColumnEligibleForSubmission(col, computed, form);
        const labelVal = isRelevant
          ? resolveKoboColumnValue(col, computed, form, 'labels')
          : '';
        const codeVal = isRelevant
          ? resolveKoboColumnValue(col, computed, form, 'codes')
          : '';

        let valueBool: boolean | null = null;
        let valueNumber: number | null = null;
        let rankPosition: number | null = null;
        let rankScore: number | null = null;

        if (isRelevant) {
          if (
            col.detachedKind === 'select_multiple_option' ||
            col.type === 'boolean' ||
            col.type === 'acknowledge'
          ) {
            if (codeVal === '1' || codeVal === 'true') valueBool = true;
            else if (codeVal === '0' || codeVal === 'false') valueBool = false;
          } else if (col.detachedKind === 'rank_option') {
            const rn = Number(codeVal);
            if (Number.isFinite(rn) && rn > 0) {
              rankPosition = rn;
              rankScore = getRankWeightedPoints(rn, col.rankMax ?? 3);
            } else {
              rankPosition = 0;
              rankScore = 0;
            }
          } else if (
            codeVal !== '' &&
            (col.type === 'integer' ||
              col.type === 'decimal' ||
              col.type === 'range' ||
              col.type === 'rating' ||
              col.type === 'calculate' ||
              col.detachedKind === 'geopoint_part' ||
              col.detachedKind === 'geotrace_part' ||
              col.detachedKind === 'geoshape_part')
          ) {
            const n = Number(codeVal.replace(',', '.'));
            if (Number.isFinite(n)) valueNumber = n;
          }
        }

        koboAnswerFacts.push({
          id: `${sub.id}::${col.name}`,
          submission_id: sub.id,
          form_id: form.id,
          site_id: resolvedSiteId,
          organisation_id: links.linkedOrganisationId ?? null,
          column_key: col.name,
          source_field: col.sourceFieldName,
          section: col.groupPath || 'Questions générales',
          detached_kind: col.detachedKind,
          option_code: col.optionName ?? null,
          value_text: labelVal || null,
          value_number: valueNumber,
          value_bool: valueBool,
          rank_position: rankPosition,
          rank_score: rankScore,
          is_relevant: isRelevant,
        });
      }
    }
  }

  let orphanSiteRefs = 0;
  const checkSiteRef = (siteId?: string) => {
    if (siteId && !siteIds.has(siteId)) orphanSiteRefs += 1;
  };
  payload.db.productions.forEach((r) => checkSiteRef(r.site_id));
  payload.db.organisations.forEach((r) => checkSiteRef(r.site_id));
  payload.db.pertes.forEach((r) => checkSiteRef(r.site_id));
  payload.db.prix.forEach((r) => checkSiteRef(r.site_id));
  payload.db.formations.forEach((r) => checkSiteRef(r.site_id));

  const linkedSubs = koboSubmissionsEntities.filter((s) => s.site_id !== null).length;

  return {
    schemaVersion: '1.0.0',
    generatedAt: new Date().toISOString(),
    providerReady: ['supabase', 'firebase'],
    relations: AGRISTOCK_RELATIONAL_FOREIGN_KEYS,
    integrity: {
      totalSites: payload.db.sites.length,
      totalCoreRecords:
        payload.db.sites.length +
        payload.db.productions.length +
        payload.db.organisations.length +
        payload.db.pertes.length +
        payload.db.prix.length +
        payload.db.formations.length,
      totalForms: koboFormsEntities.length,
      totalSubmissions: koboSubmissionsEntities.length,
      linkedSubmissionsCount: linkedSubs,
      unlinkedSubmissionsCount: koboSubmissionsEntities.length - linkedSubs,
      sitesWithSurveysCount: sitesWithSurveys.size,
      totalNormalizedAnswers: koboAnswerFacts.length,
      orphanSiteRefs,
    },
    tables: {
      sites: payload.db.sites,
      productions: payload.db.productions,
      organisations: payload.db.organisations,
      pertes: payload.db.pertes,
      prix: payload.db.prix,
      formations: payload.db.formations,
      alertes: payload.db.alertes,
      journal: payload.db.journal,
      dictionnaire: payload.db.dictionnaire,
      record_notes: payload.notes,
      record_attachments: payload.attachments,
      saved_views: payload.savedViews,
      data_settings: payload.dataSettings,
      collection_batches: payload.collectionBatches,
      kobo_forms: koboFormsEntities,
      kobo_submissions: koboSubmissionsEntities,
      kobo_answers: koboAnswerFacts,
    },
  };
}

/**
 * Generates ready-to-run PostgreSQL DDL for Supabase with all tables, foreign keys, and indexes.
 */
export function generateSupabaseSchemaSql(): string {
  return `-- AgriStock — Schéma relationnel PostgreSQL / Supabase
-- Généré automatiquement avec toutes les clés étrangères et index analytiques

CREATE TABLE IF NOT EXISTS sites (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  nom TEXT NOT NULL,
  region TEXT NOT NULL,
  departement TEXT,
  commune TEXT,
  gps_lat DOUBLE PRECISION,
  gps_lng DOUBLE PRECISION,
  chambre_froide TEXT,
  capacite_froid_t DOUBLE PRECISION DEFAULT 0,
  coordinateur TEXT,
  date_maj TIMESTAMPTZ DEFAULT NOW(),
  metadata JSONB DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS organisations (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  nom TEXT NOT NULL,
  membres INTEGER DEFAULT 0,
  femmes INTEGER DEFAULT 0,
  jeunes INTEGER DEFAULT 0,
  filieres TEXT[] DEFAULT '{}',
  date_maj TIMESTAMPTZ DEFAULT NOW(),
  metadata JSONB DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS productions (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  campagne TEXT NOT NULL,
  culture TEXT NOT NULL,
  superficie DOUBLE PRECISION DEFAULT 0,
  rendement DOUBLE PRECISION DEFAULT 0,
  volume DOUBLE PRECISION DEFAULT 0,
  mois_recolte TEXT[] DEFAULT '{}',
  date_releve DATE,
  metadata JSONB DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS pertes (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  culture TEXT NOT NULL,
  taux DOUBLE PRECISION DEFAULT 0,
  etape TEXT,
  pratiques JSONB DEFAULT '{}'::jsonb,
  cause_principale TEXT,
  date_observation DATE
);

CREATE TABLE IF NOT EXISTS prix (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  culture TEXT NOT NULL,
  prix_saison DOUBLE PRECISION DEFAULT 0,
  prix_hors_saison DOUBLE PRECISION DEFAULT 0,
  circuits TEXT[] DEFAULT '{}',
  marches TEXT[] DEFAULT '{}',
  acteurs TEXT[] DEFAULT '{}',
  date_releve DATE
);

CREATE TABLE IF NOT EXISTS formations (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  theme TEXT NOT NULL,
  domaine TEXT,
  priorite TEXT,
  effectif INTEGER DEFAULT 0,
  part_femmes_pct DOUBLE PRECISION DEFAULT 0,
  date_recensement DATE
);

CREATE TABLE IF NOT EXISTS kobo_forms (
  id TEXT PRIMARY KEY,
  form_id TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  version TEXT NOT NULL,
  source_format TEXT NOT NULL,
  default_language TEXT,
  schema_json JSONB NOT NULL,
  imported_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS kobo_submissions (
  id TEXT PRIMARY KEY,
  uuid TEXT UNIQUE NOT NULL,
  form_id TEXT NOT NULL REFERENCES kobo_forms(id) ON DELETE CASCADE,
  form_version TEXT NOT NULL,
  code TEXT NOT NULL,
  instance_name TEXT,
  status TEXT NOT NULL DEFAULT 'en_attente',
  validation_comment TEXT,
  submitted_by TEXT,
  submitted_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ,
  site_id TEXT REFERENCES sites(id) ON DELETE SET NULL,
  organisation_id TEXT REFERENCES organisations(id) ON DELETE SET NULL,
  region TEXT,
  culture TEXT,
  values_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  flat_cells_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  raw_cells_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  audit_log_json JSONB NOT NULL DEFAULT '[]'::jsonb
);

CREATE TABLE IF NOT EXISTS kobo_answers (
  id TEXT PRIMARY KEY,
  submission_id TEXT NOT NULL REFERENCES kobo_submissions(id) ON DELETE CASCADE,
  form_id TEXT NOT NULL REFERENCES kobo_forms(id) ON DELETE CASCADE,
  site_id TEXT REFERENCES sites(id) ON DELETE SET NULL,
  organisation_id TEXT REFERENCES organisations(id) ON DELETE SET NULL,
  column_key TEXT NOT NULL,
  source_field TEXT NOT NULL,
  section TEXT,
  detached_kind TEXT NOT NULL,
  option_code TEXT,
  value_text TEXT,
  value_number DOUBLE PRECISION,
  value_bool BOOLEAN,
  rank_position INTEGER,
  rank_score INTEGER,
  is_relevant BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE INDEX IF NOT EXISTS idx_submissions_form ON kobo_submissions(form_id);
CREATE INDEX IF NOT EXISTS idx_submissions_site ON kobo_submissions(site_id);
CREATE INDEX IF NOT EXISTS idx_submissions_status ON kobo_submissions(status);
CREATE INDEX IF NOT EXISTS idx_answers_form_col ON kobo_answers(form_id, column_key);
CREATE INDEX IF NOT EXISTS idx_answers_site ON kobo_answers(site_id);
CREATE INDEX IF NOT EXISTS idx_answers_submission ON kobo_answers(submission_id);
`;
}

/**
 * Generates exact Firestore collection paths & reference fields for Firebase.
 */
export function generateFirestoreBlueprint(): Record<
  string,
  FirestoreCollectionContract
> {
  return {
    sites: {
      collectionPath: 'sites/{siteId}',
      documentIdField: 'id',
      foreignKeyFields: [],
      indexedFields: ['region', 'chambre_froide', 'code'],
    },
    organisations: {
      collectionPath: 'organisations/{organisationId}',
      documentIdField: 'id',
      foreignKeyFields: ['site_id'],
      indexedFields: ['site_id', 'type'],
    },
    productions: {
      collectionPath: 'productions/{productionId}',
      documentIdField: 'id',
      foreignKeyFields: ['site_id'],
      indexedFields: ['site_id', 'culture', 'campagne'],
    },
    pertes: {
      collectionPath: 'pertes/{perteId}',
      documentIdField: 'id',
      foreignKeyFields: ['site_id'],
      indexedFields: ['site_id', 'culture', 'etape'],
    },
    prix: {
      collectionPath: 'prix/{prixId}',
      documentIdField: 'id',
      foreignKeyFields: ['site_id'],
      indexedFields: ['site_id', 'culture'],
    },
    formations: {
      collectionPath: 'formations/{formationId}',
      documentIdField: 'id',
      foreignKeyFields: ['site_id'],
      indexedFields: ['site_id', 'domaine', 'priorite'],
    },
    kobo_forms: {
      collectionPath: 'kobo_forms/{formId}',
      documentIdField: 'id',
      foreignKeyFields: [],
      indexedFields: ['form_id', 'version'],
    },
    kobo_submissions: {
      collectionPath: 'kobo_forms/{formId}/submissions/{submissionId}',
      documentIdField: 'id',
      foreignKeyFields: ['form_id', 'site_id', 'organisation_id'],
      indexedFields: ['status', 'site_id', 'region', 'culture', 'submitted_at'],
    },
    kobo_answers: {
      collectionPath: 'kobo_answers/{answerId}',
      documentIdField: 'id',
      foreignKeyFields: ['submission_id', 'form_id', 'site_id', 'organisation_id'],
      indexedFields: ['form_id', 'column_key', 'site_id', 'is_relevant'],
    },
  };
}

export function downloadLinkedSnapshotJson(
  payload: WorkspacePayload,
  fileName = 'agristock_export_complet.json'
): void {
  const snapshot = normalizeWorkspaceGraph(payload);
  const fullBundle = {
    ...snapshot,
    firestoreBlueprint: generateFirestoreBlueprint(),
  };
  const blob = new Blob([JSON.stringify(fullBundle, null, 2)], {
    type: 'application/json;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadSupabaseSchemaSql(
  fileName = 'agristock_schema.sql'
): void {
  const blob = new Blob([generateSupabaseSchemaSql()], {
    type: 'text/sql;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

function sanitizeDocId(id: string): string {
  const cleaned = id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned || 'form_default';
}

function openWorkspaceIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readIdbWorkspace(): Promise<WorkspacePayload | null> {
  const db = await openWorkspaceIdb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(IDB_MAIN_KEY);
      req.onsuccess = () => resolve((req.result as WorkspacePayload) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeIdbWorkspace(payload: WorkspacePayload): Promise<void> {
  const db = await openWorkspaceIdb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(payload, IDB_MAIN_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function mergeKoboFormsList(
  localForms: KoboImportedForm[],
  remoteForms: KoboImportedForm[]
): KoboImportedForm[] {
  const byId = new Map<string, KoboImportedForm>();
  for (const rf of remoteForms) {
    if (rf && rf.id) byId.set(rf.id, rf);
  }
  for (const lf of localForms) {
    if (!lf || !lf.id) continue;
    const existing = byId.get(lf.id);
    if (!existing) {
      byId.set(lf.id, lf);
    } else {
      // Merge submissions by id so no response from mobile or desktop is ever lost
      const subMap = new Map<string, KoboSubmissionRecord>();
      for (const s of existing.submissions ?? []) subMap.set(s.id, s);
      for (const s of lf.submissions ?? []) subMap.set(s.id, s);
      const newerForm =
        (lf.updatedAt ?? lf.importedAt ?? '') >=
        (existing.updatedAt ?? existing.importedAt ?? '')
          ? lf
          : existing;
      byId.set(lf.id, {
        ...newerForm,
        submissions: Array.from(subMap.values()),
      });
    }
  }
  return Array.from(byId.values());
}

export function mergeWorkspaces(
  local: WorkspacePayload | null,
  remote: WorkspacePayload | null
): WorkspacePayload | null {
  if (!remote) return local;
  if (!local) return remote;

  // Prefer user-imported workspace over unmodified demo workspace when merging fields
  const localHasImports =
    !local.isDemoData || (local.collectionBatches?.length ?? 0) > 0;
  const remoteHasImports =
    !remote.isDemoData || (remote.collectionBatches?.length ?? 0) > 0;

  const primary =
    localHasImports && !remoteHasImports
      ? local
      : remoteHasImports && !localHasImports
        ? remote
        : local;
  const secondary = primary === local ? remote : local;

  const mergedForms = mergeKoboFormsList(
    primary.koboForms ?? [],
    secondary.koboForms ?? []
  );

  // Merge collectionBatches by id
  const batchMap = new Map<string, WorkspacePayload['collectionBatches'][number]>();
  for (const b of secondary.collectionBatches ?? []) if (b?.id) batchMap.set(b.id, b);
  for (const b of primary.collectionBatches ?? []) if (b?.id) batchMap.set(b.id, b);

  // Merge database tables by record id (primary wins on conflict so latest edits/imports prevail)
  const mergeTable = <T extends { id: string }>(pri: T[], sec: T[]): T[] => {
    const map = new Map<string, T>();
    for (const r of sec ?? []) if (r?.id) map.set(r.id, r);
    for (const r of pri ?? []) if (r?.id) map.set(r.id, r);
    return Array.from(map.values());
  };

  const mergeNotes = (
    pri: WorkspacePayload['notes'],
    sec: WorkspacePayload['notes']
  ) => {
    const map = new Map<string, WorkspacePayload['notes'][number]>();
    for (const n of sec ?? []) if (n?.id) map.set(n.id, n);
    for (const n of pri ?? []) if (n?.id) map.set(n.id, n);
    return Array.from(map.values());
  };

  const mergeAttachments = (
    pri: WorkspacePayload['attachments'],
    sec: WorkspacePayload['attachments']
  ) => {
    const map = new Map<string, WorkspacePayload['attachments'][number]>();
    for (const a of sec ?? []) if (a?.id) map.set(a.id, a);
    for (const a of pri ?? []) if (a?.id) map.set(a.id, a);
    return Array.from(map.values());
  };

  const mergeSavedViews = (
    pri: WorkspacePayload['savedViews'],
    sec: WorkspacePayload['savedViews']
  ) => {
    const map = new Map<string, WorkspacePayload['savedViews'][number]>();
    for (const v of sec ?? []) if (v?.id) map.set(v.id, v);
    for (const v of pri ?? []) if (v?.id) map.set(v.id, v);
    return Array.from(map.values());
  };

  return {
    ...secondary,
    ...primary,
    db: {
      sites: mergeTable(primary.db?.sites ?? [], secondary.db?.sites ?? []),
      productions: mergeTable(
        primary.db?.productions ?? [],
        secondary.db?.productions ?? []
      ),
      organisations: mergeTable(
        primary.db?.organisations ?? [],
        secondary.db?.organisations ?? []
      ),
      pertes: mergeTable(primary.db?.pertes ?? [], secondary.db?.pertes ?? []),
      prix: mergeTable(primary.db?.prix ?? [], secondary.db?.prix ?? []),
      formations: mergeTable(
        primary.db?.formations ?? [],
        secondary.db?.formations ?? []
      ),
      alertes: mergeTable(
        primary.db?.alertes ?? [],
        secondary.db?.alertes ?? []
      ),
      journal: mergeTable(
        primary.db?.journal ?? [],
        secondary.db?.journal ?? []
      ),
      dictionnaire:
        (primary.db?.dictionnaire?.length ?? 0) > 0
          ? primary.db.dictionnaire
          : secondary.db?.dictionnaire ?? [],
    },
    notes: mergeNotes(primary.notes ?? [], secondary.notes ?? []),
    attachments: mergeAttachments(
      primary.attachments ?? [],
      secondary.attachments ?? []
    ),
    savedViews: mergeSavedViews(
      primary.savedViews ?? [],
      secondary.savedViews ?? []
    ),
    dataSettings: primary.dataSettings ?? secondary.dataSettings,
    collectionBatches: Array.from(batchMap.values()),
    koboForms: mergedForms,
    isDemoData: Boolean(local.isDemoData && remote.isDemoData),
  };
}

function toPlainDataMap(record: unknown): Record<string, unknown> {
  try {
    const parsed = JSON.parse(JSON.stringify(record ?? {})) as Record<
      string,
      unknown
    >;
    const out: Record<string, unknown> = {};
    const keys = Object.keys(parsed).slice(0, 115);
    for (const k of keys) {
      out[k] = parsed[k];
    }
    return out;
  } catch {
    return {};
  }
}

class HybridWorkspaceRepository implements WorkspaceRepository {
  readonly provider: BackendProviderType = 'firebase';
  private cloudPushTimer: number | null = null;
  private isPushing = false;
  private pendingPayload: WorkspacePayload | null = null;
  private lastPushedSignature = '';
  private lastCanonicalSyncHash = '';
  private cloudBackoffUntil = 0;

  loadSync(): WorkspacePayload | null {
    try {
      const raw =
        localStorage.getItem(WORKSPACE_STORAGE_KEY) ??
        localStorage.getItem(LEGACY_WORKSPACE_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as WorkspacePayload;
      if (!localStorage.getItem(WORKSPACE_STORAGE_KEY)) {
        try {
          localStorage.setItem(WORKSPACE_STORAGE_KEY, raw);
        } catch {
          // ignore quota error
        }
      }
      return parsed;
    } catch {
      return null;
    }
  }

  saveSync(payload: WorkspacePayload): void {
    // 1. Write to localStorage (with compact fallback if 5MB quota is exceeded)
    try {
      localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      try {
        const compact: WorkspacePayload = {
          ...payload,
          koboForms: payload.koboForms.map((f) => ({
            ...f,
            rawSurveyRows: [],
          })),
        };
        localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(compact));
      } catch {
        // IndexedDB and Google Cloud Firestore still hold the full payload
      }
    }

    // 2. Write full payload to IndexedDB (no 5MB limit)
    void writeIdbWorkspace(payload);

    // 3. Debounced, coalesced background push to Google Cloud Firestore
    if (typeof window !== 'undefined') {
      if (this.cloudPushTimer !== null) {
        window.clearTimeout(this.cloudPushTimer);
      }
      this.cloudPushTimer = window.setTimeout(() => {
        this.cloudPushTimer = null;
        void this.pushToCloud(payload);
      }, 800);
    }
  }

  private computePayloadSignature(payload: WorkspacePayload): string {
    const formsSig = (payload.koboForms ?? [])
      .map(
        (f) =>
          `${f.id}:${f.updatedAt ?? f.importedAt}:${f.submissions?.length ?? 0}`
      )
      .join('|');
    const batchesSig = (payload.collectionBatches ?? [])
      .map((b) => `${b.id}:${b.status}:${b.rows?.length ?? 0}`)
      .join('|');
    return [
      payload.isDemoData ? '1' : '0',
      payload.db.sites.length,
      payload.db.productions.length,
      payload.db.organisations.length,
      payload.db.pertes.length,
      payload.db.prix.length,
      payload.db.formations.length,
      payload.db.alertes.length,
      payload.db.journal.length,
      payload.notes?.length ?? 0,
      payload.attachments?.length ?? 0,
      payload.savedViews?.length ?? 0,
      formsSig,
      batchesSig,
    ].join('#');
  }

  private async pushToCloud(
    payload: WorkspacePayload,
    force = false
  ): Promise<void> {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    if (!force && Date.now() < this.cloudBackoffUntil) return;

    const signature = this.computePayloadSignature(payload);
    if (!force && signature === this.lastPushedSignature) return;

    // Serialize concurrent pushes so we never flood the network with overlapping RPCs
    if (this.isPushing) {
      this.pendingPayload = payload;
      return;
    }

    this.isPushing = true;
    try {
      const nowMs = Math.trunc(Date.now());
      let payloadJson = JSON.stringify(payload);
      if (payloadJson.length > 850000) {
        const lightPayload: WorkspacePayload = {
          ...payload,
          koboForms: [],
        };
        payloadJson = JSON.stringify(lightPayload);
      }
      if (payloadJson.length > 850000) {
        const ultraLightPayload: WorkspacePayload = {
          ...payload,
          db: {
            sites: payload.db.sites,
            productions: [],
            organisations: [],
            pertes: [],
            prix: [],
            formations: [],
            alertes: [],
            journal: [],
            dictionnaire: payload.db.dictionnaire,
          },
          koboForms: [],
        };
        payloadJson = JSON.stringify(ultraLightPayload);
      }

      // Single atomic Firestore batch for main workspace + all 16 tables + all forms
      const mainBatch = writeBatchLite(firestoreLiteDb);
      let mainBatchOps = 0;

      if (payloadJson.length <= 940000) {
        const mainRef = docLite(
          firestoreLiteDb,
          SHARED_WORKSPACE_COLLECTION,
          SHARED_WORKSPACE_DOC_ID
        );
        mainBatch.set(mainRef, {
          id: SHARED_WORKSPACE_DOC_ID,
          updatedAtMs: nowMs,
          payloadJson,
          updatedAt: serverTimestampLite(),
        });
        mainBatchOps += 1;
      }

      const snapshot = normalizeWorkspaceGraph(payload);
      const tableEntries: Array<{ key: string; rows: unknown[]; count: number }> = [
        { key: 'sites', rows: payload.db.sites, count: payload.db.sites.length },
        {
          key: 'productions',
          rows: payload.db.productions,
          count: payload.db.productions.length,
        },
        {
          key: 'organisations',
          rows: payload.db.organisations,
          count: payload.db.organisations.length,
        },
        { key: 'pertes', rows: payload.db.pertes, count: payload.db.pertes.length },
        { key: 'prix', rows: payload.db.prix, count: payload.db.prix.length },
        {
          key: 'formations',
          rows: payload.db.formations,
          count: payload.db.formations.length,
        },
        {
          key: 'alertes',
          rows: payload.db.alertes,
          count: payload.db.alertes.length,
        },
        {
          key: 'journal',
          rows: payload.db.journal,
          count: payload.db.journal.length,
        },
        {
          key: 'dictionnaire',
          rows: payload.db.dictionnaire,
          count: payload.db.dictionnaire.length,
        },
        {
          key: 'collection_batches',
          rows: payload.collectionBatches ?? [],
          count: (payload.collectionBatches ?? []).length,
        },
        {
          key: 'record_notes',
          rows: payload.notes ?? [],
          count: (payload.notes ?? []).length,
        },
        {
          key: 'record_attachments',
          rows: payload.attachments ?? [],
          count: (payload.attachments ?? []).length,
        },
        {
          key: 'saved_views',
          rows: payload.savedViews ?? [],
          count: (payload.savedViews ?? []).length,
        },
        {
          key: 'data_settings',
          rows: [payload.dataSettings],
          count: 1,
        },
        {
          key: 'kobo_forms',
          rows: snapshot.tables.kobo_forms,
          count: snapshot.tables.kobo_forms.length,
        },
        {
          key: 'kobo_submissions',
          rows: snapshot.tables.kobo_submissions,
          count: snapshot.tables.kobo_submissions.length,
        },
      ];

      for (const entry of tableEntries) {
        const rowsJson = JSON.stringify(entry.rows);
        if (rowsJson.length <= 940000) {
          const tableRef = docLite(
            firestoreLiteDb,
            SHARED_WORKSPACE_COLLECTION,
            SHARED_WORKSPACE_DOC_ID,
            'tables',
            entry.key
          );
          mainBatch.set(tableRef, {
            id: entry.key,
            tableKey: entry.key,
            rowCount: entry.count,
            updatedAtMs: nowMs,
            rowsJson,
            updatedAt: serverTimestampLite(),
          });
          mainBatchOps += 1;
        }
      }

      for (const form of payload.koboForms) {
        const docId = sanitizeDocId(form.id);
        let formJson = JSON.stringify(form);
        if (formJson.length > 900000) {
          formJson = JSON.stringify({ ...form, rawSurveyRows: [] });
        }
        if (formJson.length <= 940000 && mainBatchOps < 450) {
          const formRef = docLite(
            firestoreLiteDb,
            SHARED_WORKSPACE_COLLECTION,
            SHARED_WORKSPACE_DOC_ID,
            'forms',
            docId
          );
          mainBatch.set(formRef, {
            id: docId,
            updatedAtMs: nowMs,
            formJson,
            updatedAt: serverTimestampLite(),
          });
          mainBatchOps += 1;
        }
      }

      if (mainBatchOps > 0) {
        await mainBatch.commit();
      }

      // Mirror normalized records into the top-level canonical collections in a single batched commit
      const canonicalHash = `${payload.db.sites.length}:${payload.db.productions.length}:${payload.db.organisations.length}:${payload.db.pertes.length}:${payload.db.prix.length}:${payload.db.formations.length}:${snapshot.tables.kobo_forms.length}:${snapshot.tables.kobo_submissions.length}:${(payload.collectionBatches ?? []).length}`;
      if (canonicalHash !== this.lastCanonicalSyncHash) {
        await this.syncCanonicalCollections(payload, snapshot);
        this.lastCanonicalSyncHash = canonicalHash;
      }

      this.lastPushedSignature = signature;
      this.cloudBackoffUntil = 0;
    } catch {
      // Back off for 30s on transient network / RPC failures so we never spam requests
      this.cloudBackoffUntil = Date.now() + 30_000;
    } finally {
      this.isPushing = false;
      const next = this.pendingPayload;
      this.pendingPayload = null;
      if (next && Date.now() >= this.cloudBackoffUntil) {
        void this.pushToCloud(next);
      }
    }
  }

  private async syncCanonicalCollections(
    payload: WorkspacePayload,
    snapshot: LinkedWorkspaceSnapshot
  ): Promise<void> {
    const ownerId = 'agristock_shared';
    interface CanonicalOp {
      collectionKey: string;
      docId: string;
      docData: Record<string, unknown>;
    }

    const ops: CanonicalOp[] = [];
    const enqueue = (
      collectionKey: string,
      rawId: string,
      code: string,
      siteId: string,
      label: string,
      status: string,
      recordData: unknown
    ) => {
      const docId = sanitizeDocId(rawId);
      ops.push({
        collectionKey,
        docId,
        docData: {
          id: docId,
          ownerId,
          collectionKey,
          code: (code || docId).slice(0, 120),
          siteId: siteId ? sanitizeDocId(siteId) : '',
          label: (label || code || docId).slice(0, 200),
          status: (status || 'actif').slice(0, 60),
          data: toPlainDataMap(recordData),
          createdAt: serverTimestampLite(),
          updatedAt: serverTimestampLite(),
        },
      });
    };

    for (const s of payload.db.sites) {
      enqueue('sites', s.id, s.code, s.id, s.nom, s.chambre_froide, s);
    }
    for (const p of payload.db.productions) {
      enqueue(
        'productions',
        p.id,
        p.code,
        p.site_id,
        `${p.culture} (${p.campagne})`,
        'valide',
        p
      );
    }
    for (const o of payload.db.organisations) {
      enqueue('organisations', o.id, o.code, o.site_id, o.nom, o.type, o);
    }
    for (const l of payload.db.pertes) {
      enqueue(
        'pertes',
        l.id,
        l.code,
        l.site_id,
        `${l.culture} - ${l.etape}`,
        'observe',
        l
      );
    }
    for (const pr of payload.db.prix) {
      enqueue('prix', pr.id, pr.code, pr.site_id, pr.culture, 'releve', pr);
    }
    for (const f of payload.db.formations) {
      enqueue(
        'formations',
        f.id,
        f.code,
        f.site_id,
        f.theme,
        f.priorite || 'Haute',
        f
      );
    }
    for (const kf of snapshot.tables.kobo_forms) {
      enqueue('kobo_forms', kf.id, kf.form_id, '', kf.title, kf.version || 'v1', {
        id: kf.id,
        form_id: kf.form_id,
        title: kf.title,
        description: kf.description,
        version: kf.version,
        source_format: kf.source_format,
        default_language: kf.default_language,
        imported_at: kf.imported_at,
        updated_at: kf.updated_at,
      });
    }
    for (const ks of snapshot.tables.kobo_submissions.slice(0, 120)) {
      enqueue(
        'kobo_submissions',
        ks.id,
        ks.code,
        ks.site_id ?? '',
        ks.instance_name || ks.code,
        ks.status,
        {
          id: ks.id,
          uuid: ks.uuid,
          form_id: ks.form_id,
          code: ks.code,
          status: ks.status,
          site_id: ks.site_id,
          site_nom: ks.site_nom,
          region: ks.region,
          culture: ks.culture,
          submitted_by: ks.submitted_by,
          submitted_at: ks.submitted_at,
        }
      );
    }

    // Commit in chunks of 350 ops (typically 1 single HTTP request total!)
    for (let i = 0; i < ops.length; i += 350) {
      const chunk = ops.slice(i, i + 350);
      const batch = writeBatchLite(firestoreLiteDb);
      for (const op of chunk) {
        const ref = docLite(firestoreLiteDb, op.collectionKey, op.docId);
        batch.set(ref, op.docData);
      }
      await batch.commit();
    }
  }

  async loadAsync(): Promise<WorkspacePayload | null> {
    const syncLocal = this.loadSync();
    const idbLocal = await readIdbWorkspace();
    let bestLocal = mergeWorkspaces(idbLocal, syncLocal);

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return bestLocal;
    }
    if (Date.now() < this.cloudBackoffUntil) {
      return bestLocal;
    }

    try {
      const mainRef = docLite(
        firestoreLiteDb,
        SHARED_WORKSPACE_COLLECTION,
        SHARED_WORKSPACE_DOC_ID
      );
      const mainSnap = await getDocLite(mainRef);
      let cloudWorkspace: WorkspacePayload | null = null;
      if (mainSnap.exists()) {
        const data = mainSnap.data() as { payloadJson?: string };
        if (typeof data.payloadJson === 'string') {
          cloudWorkspace = JSON.parse(data.payloadJson) as WorkspacePayload;
        }
      }

      // Fetch individual relational tables stored in /shared_workspaces/agristock_main_v1/tables
      const tablesColRef = collectionLite(
        firestoreLiteDb,
        SHARED_WORKSPACE_COLLECTION,
        SHARED_WORKSPACE_DOC_ID,
        'tables'
      );
      const tablesSnap = await getDocsLite(tablesColRef);
      const cloudTables = new Map<string, unknown[]>();
      tablesSnap.forEach((docSnap) => {
        const tData = docSnap.data() as { tableKey?: string; rowsJson?: string };
        if (tData.tableKey && typeof tData.rowsJson === 'string') {
          try {
            const parsedRows = JSON.parse(tData.rowsJson);
            if (Array.isArray(parsedRows)) {
              cloudTables.set(tData.tableKey, parsedRows);
            }
          } catch {
            // ignore malformed
          }
        }
      });

      if (cloudTables.size > 0) {
        const base = cloudWorkspace ?? bestLocal;
        if (base) {
          cloudWorkspace = {
            ...base,
            db: {
              sites:
                (cloudTables.get('sites') as WorkspacePayload['db']['sites']) ??
                base.db.sites,
              productions:
                (cloudTables.get(
                  'productions'
                ) as WorkspacePayload['db']['productions']) ??
                base.db.productions,
              organisations:
                (cloudTables.get(
                  'organisations'
                ) as WorkspacePayload['db']['organisations']) ??
                base.db.organisations,
              pertes:
                (cloudTables.get('pertes') as WorkspacePayload['db']['pertes']) ??
                base.db.pertes,
              prix:
                (cloudTables.get('prix') as WorkspacePayload['db']['prix']) ??
                base.db.prix,
              formations:
                (cloudTables.get(
                  'formations'
                ) as WorkspacePayload['db']['formations']) ??
                base.db.formations,
              alertes:
                (cloudTables.get(
                  'alertes'
                ) as WorkspacePayload['db']['alertes']) ?? base.db.alertes,
              journal:
                (cloudTables.get(
                  'journal'
                ) as WorkspacePayload['db']['journal']) ?? base.db.journal,
              dictionnaire:
                (cloudTables.get(
                  'dictionnaire'
                ) as WorkspacePayload['db']['dictionnaire']) ??
                base.db.dictionnaire,
            },
            collectionBatches:
              (cloudTables.get(
                'collection_batches'
              ) as WorkspacePayload['collectionBatches']) ??
              base.collectionBatches,
            notes:
              (cloudTables.get('record_notes') as WorkspacePayload['notes']) ??
              base.notes,
            attachments:
              (cloudTables.get(
                'record_attachments'
              ) as WorkspacePayload['attachments']) ?? base.attachments,
            savedViews:
              (cloudTables.get(
                'saved_views'
              ) as WorkspacePayload['savedViews']) ?? base.savedViews,
          };
        }
      }

      // Fetch individual forms stored in /shared_workspaces/agristock_main_v1/forms
      const formsColRef = collectionLite(
        firestoreLiteDb,
        SHARED_WORKSPACE_COLLECTION,
        SHARED_WORKSPACE_DOC_ID,
        'forms'
      );
      const formsSnap = await getDocsLite(formsColRef);
      const cloudForms: KoboImportedForm[] = [];
      formsSnap.forEach((docSnap) => {
        const fData = docSnap.data() as { formJson?: string };
        if (typeof fData.formJson === 'string') {
          try {
            cloudForms.push(JSON.parse(fData.formJson) as KoboImportedForm);
          } catch {
            // ignore malformed
          }
        }
      });

      if (cloudWorkspace && cloudForms.length > 0) {
        cloudWorkspace = {
          ...cloudWorkspace,
          koboForms: mergeKoboFormsList(
            cloudWorkspace.koboForms ?? [],
            cloudForms
          ),
        };
      } else if (!cloudWorkspace && cloudForms.length > 0 && bestLocal) {
        cloudWorkspace = {
          ...bestLocal,
          koboForms: mergeKoboFormsList(bestLocal.koboForms ?? [], cloudForms),
        };
      }

      const merged = mergeWorkspaces(bestLocal, cloudWorkspace);
      if (merged) {
        try {
          localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(merged));
        } catch {
          // ignore
        }
        void writeIdbWorkspace(merged);
        // Only push back to cloud if cloud had no snapshot/tables yet or differed from local
        const mergedSig = this.computePayloadSignature(merged);
        const cloudSig = cloudWorkspace
          ? this.computePayloadSignature(cloudWorkspace)
          : '';
        if (!mainSnap.exists() || cloudTables.size === 0 || mergedSig !== cloudSig) {
          void this.pushToCloud(merged);
        } else {
          this.lastPushedSignature = mergedSig;
        }
      }
      return merged;
    } catch {
      this.cloudBackoffUntil = Date.now() + 30_000;
      return bestLocal;
    }
  }

  async saveAsync(payload: WorkspacePayload): Promise<void> {
    this.saveSync(payload);
    await this.pushToCloud(payload, true);
  }

  clear(): void {
    try {
      localStorage.removeItem(WORKSPACE_STORAGE_KEY);
      localStorage.removeItem(LEGACY_WORKSPACE_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
}

export const workspaceRepository: WorkspaceRepository =
  new HybridWorkspaceRepository();
