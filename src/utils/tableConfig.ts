import * as XLSX from 'xlsx';
import {
  AlerteRecord,
  AnyRecord,
  DataSettings,
  DatabaseState,
  DictionnaireRecord,
  FormationRecord,
  JournalRecord,
  OrganisationRecord,
  PerteRecord,
  PrixRecord,
  ProductionRecord,
  SiteRecord,
  TableKey,
} from '../types/database';

export type NavGroupId = 'pinned' | 'all' | 'terrain' | 'marches' | 'suivi' | 'gouvernance';

export interface TableColumnDef {
  key: string;
  label: string;
  align?: 'left' | 'right';
  width?: string;
  sortable?: boolean;
  defaultVisible?: boolean;
  format?: (row: AnyRecord, db: DatabaseState) => string;
}

export interface TableFilterDef {
  key: string;
  label: string;
  getOptions: (db: DatabaseState, settings?: DataSettings) => string[];
  match: (row: AnyRecord, value: string, settings?: DataSettings) => boolean;
}

const mergeUnique = (primary: string[], secondary: string[]) =>
  Array.from(new Set([...primary, ...secondary].filter(Boolean)));

export interface TableMeta {
  key: TableKey;
  label: string;
  singular: string;
  addButtonLabel: string;
  group: Exclude<NavGroupId, 'pinned' | 'all'>;
  groupLabel: string;
  codePrefix: string;
  primaryField: string;
  subtitleField?: string;
  columns: TableColumnDef[];
  quickFilters: TableFilterDef[];
}

export const fmtNum = (n: number, d = 0) =>
  new Intl.NumberFormat('fr-FR', { maximumFractionDigits: d }).format(n);

export const PRIMARY_TABLES: TableKey[] = [
  'sites',
  'productions',
  'organisations',
  'pertes',
  'prix',
  'formations',
];

export const TABLE_ORDER: TableKey[] = [
  'sites',
  'productions',
  'organisations',
  'pertes',
  'prix',
  'formations',
  'alertes',
  'journal',
  'dictionnaire',
];

export const TABLE_META: Record<TableKey, TableMeta> = {
  sites: {
    key: 'sites',
    label: 'Sites',
    singular: 'Site',
    addButtonLabel: 'Ajouter un site',
    group: 'terrain',
    groupLabel: 'Terrain & Filières',
    codePrefix: 'SITE',
    primaryField: 'nom',
    subtitleField: 'region',
    columns: [
      { key: 'nom', label: 'Nom', sortable: true, defaultVisible: true },
      { key: 'gps', label: 'GPS', sortable: false, defaultVisible: true },
      { key: 'accessibilite', label: 'Accessibilité', sortable: true, defaultVisible: true },
      { key: 'foncier', label: 'Foncier', sortable: true, defaultVisible: true },
      { key: 'eau', label: 'Eau', sortable: true, defaultVisible: true },
      { key: 'electricite', label: 'Électricité', sortable: true, defaultVisible: true },
      { key: 'infrastructures', label: 'Infrastructures', sortable: false, defaultVisible: true },
      { key: 'photos', label: 'Photos', align: 'right', sortable: false, defaultVisible: true },
      { key: 'capacite_froid_t', label: 'Capacité froid (t)', align: 'right', sortable: true, defaultVisible: false },
      { key: 'coordinateur', label: 'Coordinateur', sortable: true, defaultVisible: false },
    ],
    quickFilters: [
      {
        key: 'region',
        label: 'Région',
        getOptions: (db) => Array.from(new Set(db.sites.map((s) => s.region))),
        match: (r, v) => (r as SiteRecord).region === v,
      },
      {
        key: 'chambre_froide',
        label: 'Chambre froide',
        getOptions: () => ['Opérationnelle (solaire)', 'En installation', 'Planifiée'],
        match: (r, v) => (r as SiteRecord).chambre_froide === v,
      },
      {
        key: 'foncier',
        label: 'Foncier',
        getOptions: () => [
          'Titre foncier',
          'Délibération communale',
          'Bail emphytéotique',
          'En cours de régularisation',
        ],
        match: (r, v) => (r as SiteRecord).foncier === v,
      },
      {
        key: 'electricite',
        label: 'Électricité',
        getOptions: () => ['Senelec + Solaire', 'Solaire autonome', 'Senelec seul', 'En raccordement'],
        match: (r, v) => (r as SiteRecord).electricite === v,
      },
    ],
  },

  productions: {
    key: 'productions',
    label: 'Productions',
    singular: 'Production',
    addButtonLabel: 'Ajouter une production',
    group: 'terrain',
    groupLabel: 'Terrain & Filières',
    codePrefix: 'PROD',
    primaryField: 'culture',
    subtitleField: 'site_nom',
    columns: [
      { key: 'culture', label: 'Culture', sortable: true, defaultVisible: true },
      { key: 'site_nom', label: 'Site', sortable: true, defaultVisible: true },
      { key: 'superficie', label: 'Superficie (ha)', align: 'right', sortable: true, defaultVisible: true },
      { key: 'rendement', label: 'Rendement (t/ha)', align: 'right', sortable: true, defaultVisible: true },
      { key: 'volume', label: 'Volume (t)', align: 'right', sortable: true, defaultVisible: true },
      { key: 'mois_recolte', label: 'Mois de récolte', sortable: false, defaultVisible: true },
      { key: 'campagne', label: 'Campagne', sortable: true, defaultVisible: false },
      { key: 'date_releve', label: 'Date relevé', sortable: true, defaultVisible: false },
    ],
    quickFilters: [
      {
        key: 'site_nom',
        label: 'Site',
        getOptions: (db) => db.sites.map((s) => s.nom),
        match: (r, v) => (r as ProductionRecord).site_nom === v,
      },
      {
        key: 'culture',
        label: 'Culture',
        getOptions: (db, settings) =>
          mergeUnique(
            settings?.lists.cultures ?? ['Oignon', 'Tomate', 'Pomme de terre'],
            db.productions.map((p) => p.culture)
          ),
        match: (r, v) => (r as ProductionRecord).culture === v,
      },
      {
        key: 'campagne',
        label: 'Campagne',
        getOptions: (db, settings) =>
          mergeUnique(
            settings?.lists.campagnes ?? [],
            db.productions.map((p) => p.campagne)
          ),
        match: (r, v) => (r as ProductionRecord).campagne === v,
      },
      {
        key: 'mois',
        label: 'Mois récolte',
        getOptions: (db) =>
          mergeUnique(
            ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin'],
            db.productions.flatMap((p) => p.mois_recolte)
          ),
        match: (r, v) => (r as ProductionRecord).mois_recolte.includes(v),
      },
    ],
  },

  organisations: {
    key: 'organisations',
    label: 'Organisations',
    singular: 'Organisation',
    addButtonLabel: 'Ajouter une organisation',
    group: 'terrain',
    groupLabel: 'Terrain & Filières',
    codePrefix: 'OP',
    primaryField: 'nom',
    subtitleField: 'site_nom',
    columns: [
      { key: 'nom', label: 'Nom', sortable: true, defaultVisible: true },
      { key: 'type', label: 'Type', sortable: true, defaultVisible: true },
      { key: 'site_nom', label: 'Site', sortable: true, defaultVisible: true },
      { key: 'membres', label: 'Membres', align: 'right', sortable: true, defaultVisible: true },
      { key: 'femmes', label: 'Femmes', align: 'right', sortable: true, defaultVisible: true },
      { key: 'jeunes', label: 'Jeunes', align: 'right', sortable: true, defaultVisible: true },
      { key: 'contact', label: 'Contact', sortable: false, defaultVisible: true },
      { key: 'responsable', label: 'Responsable', sortable: true, defaultVisible: false },
    ],
    quickFilters: [
      {
        key: 'site_nom',
        label: 'Site',
        getOptions: (db) => db.sites.map((s) => s.nom),
        match: (r, v) => (r as OrganisationRecord).site_nom === v,
      },
      {
        key: 'type',
        label: 'Type OP',
        getOptions: (db, settings) =>
          mergeUnique(
            settings?.lists.types_op ?? ['Coopérative', 'GIE', 'Union', 'Groupement'],
            db.organisations.map((o) => o.type)
          ),
        match: (r, v) => (r as OrganisationRecord).type === v,
      },
    ],
  },

  pertes: {
    key: 'pertes',
    label: 'Pertes & post-récolte',
    singular: 'Relevé de perte',
    addButtonLabel: 'Ajouter un relevé',
    group: 'terrain',
    groupLabel: 'Terrain & Filières',
    codePrefix: 'PR',
    primaryField: 'culture',
    subtitleField: 'site_nom',
    columns: [
      { key: 'culture', label: 'Culture', sortable: true, defaultVisible: true },
      { key: 'site_nom', label: 'Site', sortable: true, defaultVisible: true },
      { key: 'taux', label: 'Taux (%)', align: 'right', sortable: true, defaultVisible: true },
      { key: 'etape', label: 'Étape', sortable: true, defaultVisible: true },
      { key: 'pratiques', label: 'Pratiques (séchage · tri · calibrage · cond.)', sortable: false, defaultVisible: true },
      { key: 'cause_principale', label: 'Cause principale', sortable: false, defaultVisible: false },
      { key: 'date_observation', label: 'Date', sortable: true, defaultVisible: false },
    ],
    quickFilters: [
      {
        key: 'site_nom',
        label: 'Site',
        getOptions: (db) => db.sites.map((s) => s.nom),
        match: (r, v) => (r as PerteRecord).site_nom === v,
      },
      {
        key: 'culture',
        label: 'Culture',
        getOptions: (db, settings) =>
          mergeUnique(
            settings?.lists.cultures ?? ['Oignon', 'Tomate', 'Pomme de terre'],
            db.pertes.map((p) => p.culture)
          ),
        match: (r, v) => (r as PerteRecord).culture === v,
      },
      {
        key: 'etape',
        label: 'Étape',
        getOptions: (db, settings) =>
          mergeUnique(
            settings?.lists.etapes_perte ?? ['Récolte', 'Séchage', 'Tri & calibrage', 'Stockage', 'Transport'],
            db.pertes.map((p) => p.etape)
          ),
        match: (r, v) => (r as PerteRecord).etape === v,
      },
      {
        key: 'seuil',
        label: 'Niveau',
        getOptions: () => ['critique', 'maitrise'],
        match: (r, v, settings) => {
          const threshold = settings?.thresholds.criticalLossPct ?? 20;
          return v === 'critique'
            ? (r as PerteRecord).taux > threshold
            : (r as PerteRecord).taux <= threshold;
        },
      },
    ],
  },

  prix: {
    key: 'prix',
    label: 'Commercialisation',
    singular: 'Relevé commercialisation',
    addButtonLabel: 'Ajouter un relevé prix',
    group: 'marches',
    groupLabel: 'Suivi & Marchés',
    codePrefix: 'PRX',
    primaryField: 'culture',
    subtitleField: 'site_nom',
    columns: [
      { key: 'culture', label: 'Culture', sortable: true, defaultVisible: true },
      { key: 'site_nom', label: 'Site', sortable: true, defaultVisible: true },
      { key: 'prix_saison', label: 'Prix saison (F/kg)', align: 'right', sortable: true, defaultVisible: true },
      { key: 'prix_hors_saison', label: 'Prix hors-saison (F/kg)', align: 'right', sortable: true, defaultVisible: true },
      { key: 'circuits', label: 'Circuits', sortable: false, defaultVisible: true },
      { key: 'marches', label: 'Marchés', sortable: false, defaultVisible: true },
      { key: 'acteurs', label: 'Acteurs', sortable: false, defaultVisible: true },
      { key: 'date_releve', label: 'Date relevé', sortable: true, defaultVisible: false },
    ],
    quickFilters: [
      {
        key: 'site_nom',
        label: 'Site',
        getOptions: (db) => db.sites.map((s) => s.nom),
        match: (r, v) => (r as PrixRecord).site_nom === v,
      },
      {
        key: 'culture',
        label: 'Culture',
        getOptions: (db, settings) =>
          mergeUnique(
            settings?.lists.cultures ?? ['Oignon', 'Tomate', 'Pomme de terre'],
            db.prix.map((p) => p.culture)
          ),
        match: (r, v) => (r as PrixRecord).culture === v,
      },
    ],
  },

  formations: {
    key: 'formations',
    label: 'Formations',
    singular: 'Formation',
    addButtonLabel: 'Ajouter une formation',
    group: 'marches',
    groupLabel: 'Marchés & Formation',
    codePrefix: 'FRM',
    primaryField: 'theme',
    subtitleField: 'site_nom',
    columns: [
      { key: 'theme', label: 'Thème', sortable: true, defaultVisible: true },
      { key: 'priorite', label: 'Priorité', sortable: true, defaultVisible: true },
      { key: 'profil', label: 'Profil', sortable: true, defaultVisible: true },
      { key: 'effectif', label: 'Effectif', align: 'right', sortable: true, defaultVisible: true },
      { key: 'site_nom', label: 'Site', sortable: true, defaultVisible: true },
      { key: 'domaine', label: 'Domaine', sortable: true, defaultVisible: true },
      { key: 'part_femmes_pct', label: 'Femmes (%)', align: 'right', sortable: true, defaultVisible: false },
    ],
    quickFilters: [
      {
        key: 'site_nom',
        label: 'Site',
        getOptions: (db) => db.sites.map((s) => s.nom),
        match: (r, v) => (r as FormationRecord).site_nom === v,
      },
      {
        key: 'priorite',
        label: 'Priorité',
        getOptions: () => ['Haute', 'Moyenne', 'Normale'],
        match: (r, v) => (r as FormationRecord).priorite === v,
      },
      {
        key: 'domaine',
        label: 'Domaine',
        getOptions: (db, settings) =>
          mergeUnique(
            settings?.lists.domaines_formation ?? [
              'Post-récolte',
              'Froid solaire',
              'Qualité & Hygiène',
              'Commercialisation',
              'Gestion OP',
            ],
            db.formations.map((f) => f.domaine)
          ),
        match: (r, v) => (r as FormationRecord).domaine === v,
      },
    ],
  },

  alertes: {
    key: 'alertes',
    label: 'Alertes',
    singular: 'Alerte',
    addButtonLabel: 'Créer une alerte',
    group: 'gouvernance',
    groupLabel: 'Qualité & Gouvernance',
    codePrefix: 'ALR',
    primaryField: 'ligne',
    subtitleField: 'type',
    columns: [
      { key: 'ligne', label: 'Ligne', sortable: true, defaultVisible: true },
      { key: 'table', label: 'Table', sortable: true, defaultVisible: true },
      { key: 'type', label: 'Type', sortable: true, defaultVisible: true },
      { key: 'message', label: 'Message', sortable: false, defaultVisible: true },
      { key: 'etat', label: 'État', sortable: true, defaultVisible: true },
      { key: 'severite', label: 'Gravité', sortable: true, defaultVisible: true },
      { key: 'responsable', label: 'Responsable', sortable: true, defaultVisible: false },
      { key: 'date', label: 'Date', sortable: true, defaultVisible: false },
    ],
    quickFilters: [
      {
        key: 'etat',
        label: 'État',
        getOptions: () => ['Ouverte', 'En cours', 'Résolue'],
        match: (r, v) => (r as AlerteRecord).etat === v,
      },
      {
        key: 'type',
        label: 'Type',
        getOptions: () => ['Complétude', 'Cohérence', 'Seuil critique', 'Doublon', 'Écart cible'],
        match: (r, v) => (r as AlerteRecord).type === v,
      },
      {
        key: 'table',
        label: 'Table',
        getOptions: () => TABLE_ORDER.map((k) => TABLE_META[k].label),
        match: (r, v) => TABLE_META[(r as AlerteRecord).table]?.label === v,
      },
    ],
  },

  journal: {
    key: 'journal',
    label: 'Journal',
    singular: 'Entrée journal',
    addButtonLabel: 'Consigner une entrée',
    group: 'gouvernance',
    groupLabel: 'Qualité & Gouvernance',
    codePrefix: 'JRN',
    primaryField: 'ligne',
    subtitleField: 'champ',
    columns: [
      { key: 'ligne', label: 'Ligne', sortable: true, defaultVisible: true },
      { key: 'table', label: 'Table', sortable: true, defaultVisible: true },
      { key: 'champ', label: 'Champ', sortable: true, defaultVisible: true },
      { key: 'ancienne_valeur', label: 'Ancienne valeur', sortable: false, defaultVisible: true },
      { key: 'nouvelle_valeur', label: 'Nouvelle valeur', sortable: false, defaultVisible: true },
      { key: 'motif', label: 'Motif', sortable: false, defaultVisible: true },
      { key: 'auteur', label: 'Auteur', sortable: true, defaultVisible: true },
      { key: 'date', label: 'Date', sortable: true, defaultVisible: true },
    ],
    quickFilters: [
      {
        key: 'table',
        label: 'Table',
        getOptions: () => TABLE_ORDER.map((k) => TABLE_META[k].label),
        match: (r, v) => TABLE_META[(r as JournalRecord).table]?.label === v,
      },
      {
        key: 'auteur',
        label: 'Auteur',
        getOptions: (db) => Array.from(new Set(db.journal.map((j) => j.auteur))),
        match: (r, v) => (r as JournalRecord).auteur === v,
      },
    ],
  },

  dictionnaire: {
    key: 'dictionnaire',
    label: 'Dictionnaire',
    singular: 'Variable',
    addButtonLabel: 'Ajouter une variable',
    group: 'gouvernance',
    groupLabel: 'Qualité & Gouvernance',
    codePrefix: 'DIC',
    primaryField: 'champ',
    subtitleField: 'table',
    columns: [
      { key: 'champ', label: 'Champ', sortable: true, defaultVisible: true },
      { key: 'table', label: 'Table', sortable: true, defaultVisible: true },
      { key: 'definition', label: 'Définition', sortable: false, defaultVisible: true },
      { key: 'format', label: 'Format', sortable: true, defaultVisible: true },
      { key: 'source', label: 'Source', sortable: true, defaultVisible: true },
      { key: 'regle', label: 'Règle de contrôle', sortable: false, defaultVisible: true },
      { key: 'frequence', label: 'Fréquence', sortable: true, defaultVisible: true },
    ],
    quickFilters: [
      {
        key: 'table',
        label: 'Table',
        getOptions: () => TABLE_ORDER.map((k) => TABLE_META[k].label),
        match: (r, v) => TABLE_META[(r as DictionnaireRecord).table]?.label === v,
      },
      {
        key: 'format',
        label: 'Format',
        getOptions: () => ['Texte', 'Entier', 'Décimal', 'Date', 'Liste', 'GPS', 'Objet', 'Tableau'],
        match: (r, v) => (r as DictionnaireRecord).format === v,
      },
    ],
  },
};

export function getRecordTitle(table: TableKey, record: AnyRecord): string {
  switch (table) {
    case 'sites':
      return (record as SiteRecord).nom;
    case 'productions': {
      const p = record as ProductionRecord;
      return `${p.culture} · ${p.site_nom}`;
    }
    case 'organisations':
      return (record as OrganisationRecord).nom;
    case 'pertes': {
      const p = record as PerteRecord;
      return `${p.culture} (${p.taux} %)`;
    }
    case 'prix': {
      const p = record as PrixRecord;
      return `${p.culture} · ${p.site_nom}`;
    }
    case 'formations':
      return (record as FormationRecord).theme;
    case 'alertes': {
      const a = record as AlerteRecord;
      return `${a.ligne} · ${a.type}`;
    }
    case 'journal': {
      const j = record as JournalRecord;
      return `${j.ligne} · ${j.champ}`;
    }
    case 'dictionnaire':
      return (record as DictionnaireRecord).champ;
  }
}

export function getRecordCode(table: TableKey, record: AnyRecord): string {
  const r = record as unknown as Record<string, unknown>;
  if (typeof r['code'] === 'string' && r['code']) return r['code'];
  if (table === 'journal') return (record as JournalRecord).ligne;
  if (table === 'dictionnaire') return `${TABLE_META[(record as DictionnaireRecord).table]?.codePrefix ?? 'DIC'}.${(record as DictionnaireRecord).champ}`;
  return record.id;
}

export function getRecordInitials(title: string): string {
  const words = title
    .replace(/[^a-zA-ZÀ-ÿ0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'AF';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export function recordMatchesSearch(record: AnyRecord, q: string): boolean {
  if (!q.trim()) return true;
  const needle = q.trim().toLowerCase();
  const flat = JSON.stringify(record).toLowerCase();
  return flat.includes(needle);
}

export function scanDatabaseAlerts(
  db: DatabaseState,
  settings?: DataSettings
): AlerteRecord[] {
  const generated: AlerteRecord[] = [];
  const today = new Date().toISOString().slice(0, 10);
  const volumeTol = (settings?.thresholds.volumeTolerancePct ?? 5) / 100;
  const criticalLoss = settings?.thresholds.criticalLossPct ?? 20;

  db.productions.forEach((p) => {
    const expected = p.superficie * p.rendement;
    if (expected > 0) {
      const diff = Math.abs(p.volume - expected) / expected;
      if (diff > volumeTol) {
        generated.push({
          id: `scan-prod-${p.id}`,
          code: `ALR-SCAN-${p.code}`,
          table: 'productions',
          ligne: p.code,
          record_id: p.id,
          site_id: p.site_id,
          field: 'volume',
          type: 'Cohérence',
          severite: 'Majeure',
          message: `Volume saisi (${fmtNum(p.volume, 1)} t) différent du produit superficie × rendement (${fmtNum(expected, 1)} t) au-delà de ±${settings?.thresholds.volumeTolerancePct ?? 5} %.`,
          etat: 'Ouverte',
          date: today,
          responsable: 'Analyste de données',
        });
      }
    }
  });

  db.pertes.forEach((p) => {
    if (p.taux > criticalLoss) {
      generated.push({
        id: `scan-perte-${p.id}`,
        code: `ALR-SCAN-${p.code}`,
        table: 'pertes',
        ligne: p.code,
        record_id: p.id,
        site_id: p.site_id,
        field: 'taux',
        type: 'Seuil critique',
        severite: 'Critique',
        message: `Taux de pertes ${p.culture} (${p.taux} %) supérieur au seuil critique de ${criticalLoss} % sur ${p.site_nom}.`,
        etat: 'Ouverte',
        date: today,
        responsable: 'Coordinateur site',
      });
    }
  });

  db.organisations.forEach((o) => {
    if (o.femmes > o.membres || o.jeunes > o.membres) {
      generated.push({
        id: `scan-org-${o.id}`,
        code: `ALR-SCAN-${o.code}`,
        table: 'organisations',
        ligne: o.code,
        record_id: o.id,
        site_id: o.site_id,
        field: o.femmes > o.membres ? 'femmes' : 'jeunes',
        type: 'Cohérence',
        severite: 'Critique',
        message: `Effectif femmes (${o.femmes}) ou jeunes (${o.jeunes}) supérieur au total membres (${o.membres}).`,
        etat: 'Ouverte',
        date: today,
        responsable: 'Analyste de données',
      });
    }
  });

  return generated;
}

function serializeRowForExport(row: AnyRecord): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  Object.entries(row as unknown as Record<string, unknown>).forEach(([k, v]) => {
    if (k === 'photos' && Array.isArray(v)) {
      out[k] = `${v.length} photo(s)`;
    } else if (Array.isArray(v)) {
      out[k] = v.join(', ');
    } else if (v && typeof v === 'object') {
      out[k] = Object.entries(v as Record<string, unknown>)
        .map(([sk, sv]) => `${sk}: ${sv}`)
        .join(' | ');
    } else if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
      out[k] = v;
    } else {
      out[k] = '';
    }
  });
  return out;
}

export function exportTableCsv(table: TableKey, rows: AnyRecord[]): void {
  if (rows.length === 0) return;
  const serialized = rows.map(serializeRowForExport);
  const headers = Object.keys(serialized[0]);
  const esc = (val: unknown) => {
    const s = String(val ?? '');
    return s.includes(';') || s.includes('"') || s.includes('\n')
      ? `"${s.replace(/"/g, '""')}"`
      : s;
  };
  const csv = [
    headers.join(';'),
    ...serialized.map((r) => headers.map((h) => esc(r[h])).join(';')),
  ].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `AgriStock_${table}_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportFullDatabaseXlsx(db: DatabaseState): void {
  const wb = XLSX.utils.book_new();
  TABLE_ORDER.forEach((key) => {
    const rows = (db[key] as AnyRecord[]).map(serializeRowForExport);
    const sheet = XLSX.utils.json_to_sheet(rows.length > 0 ? rows : [{ info: 'Vide' }]);
    XLSX.utils.book_append_sheet(wb, sheet, TABLE_META[key].label.slice(0, 31));
  });
  XLSX.writeFile(wb, `AgriStock_Base_Donnees_${new Date().toISOString().slice(0, 10)}.xlsx`);
}
