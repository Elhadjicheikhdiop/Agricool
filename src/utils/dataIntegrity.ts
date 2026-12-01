import {
  AlerteRecord,
  AnyRecord,
  DataSettings,
  DatabaseState,
  JournalRecord,
  SiteRecord,
  TableKey,
} from '../types/database';
import {
  PRIMARY_TABLES,
  TABLE_META,
  getRecordTitle,
  scanDatabaseAlerts,
} from './tableConfig';

export interface CompletenessItem {
  id: string;
  status: 'complete' | 'missing';
  zoneName: string;
  siteId?: string;
  module: TableKey;
  moduleLabel: string;
  title: string;
  reason: string;
  actionKind: 'open_record' | 'create_record' | 'open_table';
  recordId?: string;
  focusField?: string;
  focusTab?: 'overview' | 'activities' | 'media';
}

export interface CompletenessReport {
  pct: number;
  filled: number;
  total: number;
  missingCount: number;
  items: CompletenessItem[];
}

export interface ResolvedRecordZone {
  siteId?: string;
  zoneName: string;
  recordTitle: string;
  exists: boolean;
  navTarget: { table: TableKey; id: string } | null;
}

export function parseIsoDay(raw?: string): Date | null {
  if (!raw) return null;
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]) - 1;
  const d = Number(match[3]);
  const dt = new Date(y, m, d);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

export function getYesterdayStart(refDate: Date = new Date()): Date {
  return new Date(
    refDate.getFullYear(),
    refDate.getMonth(),
    refDate.getDate() - 1
  );
}

export function getRecentJournalEntries(
  db: DatabaseState,
  refDate: Date = new Date()
): JournalRecord[] {
  const yesterday = getYesterdayStart(refDate);
  return db.journal.filter((entry) => {
    const d = parseIsoDay(entry.date);
    return d !== null && d >= yesterday;
  });
}

export function getSiteLatestDate(site: SiteRecord, db: DatabaseState): Date {
  const candidates: Date[] = [];

  const push = (raw?: string) => {
    const d = parseIsoDay(raw);
    if (d) candidates.push(d);
  };

  push(site.date_maj);

  for (const p of db.productions) {
    if (p.site_id === site.id) push(p.date_releve);
  }
  for (const o of db.organisations) {
    if (o.site_id === site.id) push(o.date_maj);
  }
  for (const pr of db.pertes) {
    if (pr.site_id === site.id) push(pr.date_observation);
  }
  for (const px of db.prix) {
    if (px.site_id === site.id) push(px.date_releve);
  }
  for (const f of db.formations) {
    if (f.site_id === site.id) push(f.date_recensement);
  }
  for (const j of db.journal) {
    if (
      j.site_id === site.id ||
      j.record_id === site.id ||
      j.ligne === site.code
    ) {
      push(j.date);
    }
  }

  if (candidates.length === 0) return new Date();
  return candidates.reduce((latest, cur) => (cur > latest ? cur : latest));
}

export function getDatabaseLatestDate(
  db: DatabaseState,
  fallback: Date = new Date()
): Date {
  const allDates: Date[] = [];
  const push = (raw?: string) => {
    const d = parseIsoDay(raw);
    if (d) allDates.push(d);
  };

  db.sites.forEach((s) => push(s.date_maj));
  db.productions.forEach((p) => push(p.date_releve));
  db.organisations.forEach((o) => push(o.date_maj));
  db.pertes.forEach((p) => push(p.date_observation));
  db.prix.forEach((p) => push(p.date_releve));
  db.formations.forEach((f) => push(f.date_recensement));
  db.alertes.forEach((a) => push(a.date));
  db.journal.forEach((j) => push(j.date));

  if (allDates.length === 0) return fallback;
  return allDates.reduce((latest, cur) => (cur > latest ? cur : latest));
}

export function resolveRecordZone(
  db: DatabaseState,
  table: TableKey,
  recordId?: string,
  ligne?: string,
  explicitSiteId?: string,
  explicitSiteNom?: string
): ResolvedRecordZone {
  const rows = db[table] as AnyRecord[];
  const record = recordId
    ? rows.find((r) => r.id === recordId)
    : undefined;

  let siteId = explicitSiteId;
  let zoneName = explicitSiteNom ?? '';
  let navTarget: { table: TableKey; id: string } | null = null;

  if (record) {
    if (table === 'sites') {
      const s = record as SiteRecord;
      siteId = s.id;
      zoneName = s.nom;
      navTarget = { table: 'sites', id: s.id };
    } else if (PRIMARY_TABLES.includes(table)) {
      const raw = record as unknown as Record<string, unknown>;
      if (typeof raw['site_id'] === 'string' && raw['site_id']) {
        siteId = raw['site_id'];
      }
      if (typeof raw['site_nom'] === 'string' && raw['site_nom']) {
        zoneName = raw['site_nom'];
      }
      navTarget = { table, id: record.id };
    }
  }

  if (!zoneName && siteId) {
    const matchedSite = db.sites.find((s) => s.id === siteId);
    if (matchedSite) zoneName = matchedSite.nom;
  }

  if (!navTarget && siteId && db.sites.some((s) => s.id === siteId)) {
    navTarget = { table: 'sites', id: siteId };
  }

  const recordTitle = record
    ? getRecordTitle(table, record)
    : ligne || TABLE_META[table]?.label || table;

  return {
    siteId,
    zoneName: zoneName || 'Projet global (4 sites)',
    recordTitle,
    exists: Boolean(record),
    navTarget,
  };
}

export function computeCompletenessReport(
  db: DatabaseState
): CompletenessReport {
  if (db.sites.length === 0) {
    return { pct: 0, filled: 0, total: 1, missingCount: 1, items: [] };
  }

  const items: CompletenessItem[] = [];

  for (const site of db.sites) {
    // 1. Infrastructure & raccordement check
    const missingSiteFields: { field: string; label: string }[] = [];
    if (!site.gps_lat || !site.gps_lng) {
      missingSiteFields.push({ field: 'gps_lat', label: 'coordonnées GPS' });
    }
    if (!site.foncier) {
      missingSiteFields.push({ field: 'foncier', label: 'statut foncier' });
    }
    if (!site.eau) {
      missingSiteFields.push({ field: 'eau', label: 'accès à l’eau' });
    }
    if (!site.electricite || site.electricite === 'En raccordement') {
      missingSiteFields.push({
        field: 'electricite',
        label:
          site.electricite === 'En raccordement'
            ? 'électricité encore « En raccordement »'
            : 'accès à l’électricité',
      });
    }

    const infraComplete = missingSiteFields.length === 0;
    items.push({
      id: `comp-infra-${site.id}`,
      status: infraComplete ? 'complete' : 'missing',
      zoneName: site.nom,
      siteId: site.id,
      module: 'sites',
      moduleLabel: 'Sites',
      title: 'Fiche technique & raccordements',
      reason: infraComplete
        ? `GPS, foncier (${site.foncier}), eau et électricité renseignés.`
        : `À compléter : ${missingSiteFields.map((f) => f.label).join(', ')}.`,
      actionKind: 'open_record',
      recordId: site.id,
      focusField: missingSiteFields[0]?.field,
      focusTab: 'overview',
    });

    // 2. Photos terrain check (>= 2 photos)
    const photosOk = site.photos.length >= 2;
    items.push({
      id: `comp-photos-${site.id}`,
      status: photosOk ? 'complete' : 'missing',
      zoneName: site.nom,
      siteId: site.id,
      module: 'sites',
      moduleLabel: 'Sites',
      title: 'Galerie photos terrain',
      reason: photosOk
        ? `${site.photos.length} photos terrain enregistrées.`
        : `${site.photos.length} photo sur 2 recommandées pour documenter le site.`,
      actionKind: 'open_record',
      recordId: site.id,
      focusTab: 'media',
    });

    // 3. Productions
    const prodCount = db.productions.filter((p) => p.site_id === site.id).length;
    items.push({
      id: `comp-prod-${site.id}`,
      status: prodCount > 0 ? 'complete' : 'missing',
      zoneName: site.nom,
      siteId: site.id,
      module: 'productions',
      moduleLabel: 'Productions',
      title: 'Relevés de production agricole',
      reason:
        prodCount > 0
          ? `${prodCount} relevé(s) de production saisi(s).`
          : `Aucune production agricole enregistrée pour ${site.nom}.`,
      actionKind: prodCount > 0 ? 'open_record' : 'create_record',
      recordId:
        prodCount > 0
          ? db.productions.find((p) => p.site_id === site.id)?.id
          : undefined,
    });

    // 4. Organisations
    const orgCount = db.organisations.filter((o) => o.site_id === site.id).length;
    items.push({
      id: `comp-org-${site.id}`,
      status: orgCount > 0 ? 'complete' : 'missing',
      zoneName: site.nom,
      siteId: site.id,
      module: 'organisations',
      moduleLabel: 'Organisations',
      title: 'Organisations de producteurs (OP)',
      reason:
        orgCount > 0
          ? `${orgCount} organisation(s) recensée(s).`
          : `Aucune organisation de producteurs saisie pour ${site.nom}.`,
      actionKind: orgCount > 0 ? 'open_record' : 'create_record',
      recordId:
        orgCount > 0
          ? db.organisations.find((o) => o.site_id === site.id)?.id
          : undefined,
    });

    // 5. Pertes post-récolte
    const perteCount = db.pertes.filter((p) => p.site_id === site.id).length;
    items.push({
      id: `comp-perte-${site.id}`,
      status: perteCount > 0 ? 'complete' : 'missing',
      zoneName: site.nom,
      siteId: site.id,
      module: 'pertes',
      moduleLabel: 'Pertes & post-récolte',
      title: 'Diagnostics pertes post-récolte',
      reason:
        perteCount > 0
          ? `${perteCount} diagnostic(s) de pertes saisi(s).`
          : `Aucun relevé de pertes post-récolte pour ${site.nom}.`,
      actionKind: perteCount > 0 ? 'open_record' : 'create_record',
      recordId:
        perteCount > 0
          ? db.pertes.find((p) => p.site_id === site.id)?.id
          : undefined,
    });

    // 6. Commercialisation & Prix
    const prixCount = db.prix.filter((p) => p.site_id === site.id).length;
    items.push({
      id: `comp-prix-${site.id}`,
      status: prixCount > 0 ? 'complete' : 'missing',
      zoneName: site.nom,
      siteId: site.id,
      module: 'prix',
      moduleLabel: 'Commercialisation',
      title: 'Relevés de prix & marchés',
      reason:
        prixCount > 0
          ? `${prixCount} relevé(s) de prix saisi(s).`
          : `Aucun relevé de prix bord champ / hors-saison pour ${site.nom}.`,
      actionKind: prixCount > 0 ? 'open_record' : 'create_record',
      recordId:
        prixCount > 0
          ? db.prix.find((p) => p.site_id === site.id)?.id
          : undefined,
    });

    // 8. Formations
    const formCount = db.formations.filter((f) => f.site_id === site.id).length;
    items.push({
      id: `comp-form-${site.id}`,
      status: formCount > 0 ? 'complete' : 'missing',
      zoneName: site.nom,
      siteId: site.id,
      module: 'formations',
      moduleLabel: 'Formations',
      title: 'Recensement des besoins en formation',
      reason:
        formCount > 0
          ? `${formCount} besoin(s) en formation recensé(s).`
          : `Aucun besoin en formation encore saisi pour ${site.nom}.`,
      actionKind: formCount > 0 ? 'open_record' : 'create_record',
      recordId:
        formCount > 0
          ? db.formations.find((f) => f.site_id === site.id)?.id
          : undefined,
    });
  }

  // Global check
  items.push({
    id: 'comp-global-dic',
    status: db.dictionnaire.length > 0 ? 'complete' : 'missing',
    zoneName: 'Projet global (4 sites)',
    module: 'dictionnaire',
    moduleLabel: 'Règles de saisie',
    title: 'Guide & règles de saisie',
    reason:
      db.dictionnaire.length > 0
        ? `${db.dictionnaire.length} règle(s) de saisie documentée(s).`
        : 'Aucune règle de saisie renseignée dans les paramètres.',
    actionKind: 'open_table',
  });

  // Include any open manual Completeness alerts as explicit missing items so nothing is hidden
  const openManualCompleteness = db.alertes.filter(
    (a) => a.etat !== 'Résolue' && a.type === 'Complétude'
  );
  for (const a of openManualCompleteness) {
    const resolved = resolveRecordZone(
      db,
      a.table,
      a.record_id,
      a.ligne,
      a.site_id
    );
    items.push({
      id: `comp-alert-${a.id}`,
      status: 'missing',
      zoneName: resolved.zoneName,
      siteId: resolved.siteId,
      module: resolved.navTarget?.table ?? a.table,
      moduleLabel: TABLE_META[a.table]?.label ?? a.table,
      title: `Complétude signalée · ${a.ligne}`,
      reason: a.message,
      actionKind: resolved.navTarget ? 'open_record' : 'open_table',
      recordId: resolved.navTarget?.id,
      focusField: a.field,
    });
  }

  const total = items.length;
  const filled = items.filter((i) => i.status === 'complete').length;
  const missingCount = total - filled;
  const pct = total > 0 ? Math.round((filled / total) * 100) : 0;

  return { pct, filled, total, missingCount, items };
}

export function syncAutoAlerts(
  db: DatabaseState,
  settings: DataSettings
): AlerteRecord[] {
  const scanned = scanDatabaseAlerts(db, settings);
  const scannedByKey = new Map<string, AlerteRecord>();
  for (const a of scanned) {
    scannedByKey.set(`${a.table}:${a.record_id ?? a.ligne}:${a.type}`, a);
  }

  const recordExists = (table: TableKey, recordId?: string): boolean => {
    if (!recordId) return true;
    return (db[table] as AnyRecord[]).some((r) => r.id === recordId);
  };

  const kept: AlerteRecord[] = [];
  const seenKeys = new Set<string>();

  for (const existing of db.alertes) {
    // Remove orphaned alerts whose target record was deleted
    if (existing.record_id && !recordExists(existing.table, existing.record_id)) {
      continue;
    }

    const key = `${existing.table}:${existing.record_id ?? existing.ligne}:${existing.type}`;
    const freshMatch = scannedByKey.get(key);

    if (existing.id.startsWith('scan-')) {
      if (!freshMatch) {
        // Condition is now fixed -> automatically remove stale auto-alert
        continue;
      }
      seenKeys.add(key);
      kept.push({
        ...existing,
        message: freshMatch.message,
        site_id: freshMatch.site_id,
        field: freshMatch.field,
      });
    } else {
      // Seed or manually created alert
      const isAutoCheckable =
        Boolean(existing.record_id) &&
        ((existing.table === 'productions' && existing.type === 'Cohérence') ||
          (existing.table === 'pertes' && existing.type === 'Seuil critique') ||
          (existing.table === 'organisations' && existing.type === 'Cohérence'));

      if (isAutoCheckable && !freshMatch && existing.etat !== 'Résolue') {
        // Underlying issue has been fixed -> automatically mark resolved
        kept.push({ ...existing, etat: 'Résolue' });
      } else {
        kept.push({
          ...existing,
          message: freshMatch ? freshMatch.message : existing.message,
          field: existing.field ?? freshMatch?.field,
        });
      }
      seenKeys.add(key);
    }
  }

  // Prepend newly detected violations
  const added: AlerteRecord[] = [];
  for (const fresh of scanned) {
    const key = `${fresh.table}:${fresh.record_id ?? fresh.ligne}:${fresh.type}`;
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      added.push(fresh);
    }
  }

  return [...added, ...kept];
}

export function cascadeSiteRename(
  db: DatabaseState,
  siteId: string,
  newNom: string
): DatabaseState {
  const trimmed = newNom.trim();
  if (!trimmed) return db;
  return {
    ...db,
    productions: db.productions.map((p) =>
      p.site_id === siteId ? { ...p, site_nom: trimmed } : p
    ),
    organisations: db.organisations.map((o) =>
      o.site_id === siteId ? { ...o, site_nom: trimmed } : o
    ),
    pertes: db.pertes.map((p) =>
      p.site_id === siteId ? { ...p, site_nom: trimmed } : p
    ),
    prix: db.prix.map((p) =>
      p.site_id === siteId ? { ...p, site_nom: trimmed } : p
    ),
    formations: db.formations.map((f) =>
      f.site_id === siteId ? { ...f, site_nom: trimmed } : f
    ),
    journal: db.journal.map((j) =>
      j.site_id === siteId ? { ...j, site_nom: trimmed } : j
    ),
  };
}

export function countSiteLinkedRecords(
  db: DatabaseState,
  siteIds: string[]
): number {
  const set = new Set(siteIds);
  return (
    db.productions.filter((r) => set.has(r.site_id)).length +
    db.organisations.filter((r) => set.has(r.site_id)).length +
    db.pertes.filter((r) => set.has(r.site_id)).length +
    db.prix.filter((r) => set.has(r.site_id)).length +
    db.formations.filter((r) => set.has(r.site_id)).length
  );
}

export function cascadeSiteDelete(
  db: DatabaseState,
  siteIds: string[]
): DatabaseState {
  const set = new Set(siteIds);
  return {
    ...db,
    sites: db.sites.filter((s) => !set.has(s.id)),
    productions: db.productions.filter((r) => !set.has(r.site_id)),
    organisations: db.organisations.filter((r) => !set.has(r.site_id)),
    pertes: db.pertes.filter((r) => !set.has(r.site_id)),
    prix: db.prix.filter((r) => !set.has(r.site_id)),
    formations: db.formations.filter((r) => !set.has(r.site_id)),
    alertes: db.alertes.filter((a) => !a.site_id || !set.has(a.site_id)),
  };
}

export function touchSiteDateMaj(
  db: DatabaseState,
  siteId?: string
): DatabaseState {
  if (!siteId) return db;
  const today = new Date().toISOString().slice(0, 10);
  return {
    ...db,
    sites: db.sites.map((s) =>
      s.id === siteId ? { ...s, date_maj: today } : s
    ),
  };
}
