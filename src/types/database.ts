export type TableKey =
  | 'sites'
  | 'productions'
  | 'organisations'
  | 'pertes'
  | 'prix'
  | 'formations'
  | 'alertes'
  | 'journal'
  | 'dictionnaire';

export type CropName = string;

export interface SitePhoto {
  id: string;
  url: string;
  caption: string;
  date: string;
}

export interface SiteRecord {
  id: string;
  code: string;
  nom: string;
  region: string;
  departement: string;
  commune: string;
  gps_lat: number;
  gps_lng: number;
  accessibilite: 'Bitume direct' | 'Piste praticable toute saison' | 'Piste saisonnière';
  foncier: 'Titre foncier' | 'Délibération communale' | 'Bail emphytéotique' | 'En cours de régularisation';
  eau: 'Forage + réseau' | 'Forage dédié' | 'Réseau SDE/SONES' | 'Limitée';
  electricite: 'Senelec + Solaire' | 'Solaire autonome' | 'Senelec seul' | 'En raccordement';
  infrastructures: string;
  chambre_froide: 'Opérationnelle (solaire)' | 'En installation' | 'Planifiée';
  capacite_froid_t: number;
  coordinateur: string;
  date_maj: string;
  observations: string;
  photos: SitePhoto[];
  custom_fields?: Record<string, string>;
}

export interface ProductionRecord {
  id: string;
  code: string;
  site_id: string;
  site_nom: string;
  campagne: string;
  culture: CropName;
  superficie: number; // ha
  rendement: number; // t/ha
  volume: number; // t
  mois_recolte: string[];
  source: string;
  date_releve: string;
  custom_fields?: Record<string, string>;
}

export interface OrganisationRecord {
  id: string;
  code: string;
  site_id: string;
  site_nom: string;
  type: string;
  nom: string;
  membres: number;
  femmes: number;
  jeunes: number;
  contact: string;
  responsable: string;
  filieres: string[];
  date_maj: string;
  custom_fields?: Record<string, string>;
}

export interface PertePratiques {
  sechage: string;
  tri: string;
  calibrage: string;
  conditionnement: string;
}

export interface PerteRecord {
  id: string;
  code: string;
  site_id: string;
  site_nom: string;
  culture: CropName;
  taux: number; // %
  etape: string;
  pratiques: PertePratiques;
  cause_principale: string;
  date_observation: string;
  custom_fields?: Record<string, string>;
}

export interface PrixRecord {
  id: string;
  code: string;
  site_id: string;
  site_nom: string;
  culture: CropName;
  prix_saison: number; // FCFA/kg
  prix_hors_saison: number; // FCFA/kg
  circuits: string[];
  marches: string[];
  acteurs: string[];
  date_releve: string;
  custom_fields?: Record<string, string>;
}

export interface FormationRecord {
  id: string;
  code: string;
  site_id: string;
  site_nom: string;
  theme: string;
  domaine: string;
  priorite: 'Haute' | 'Moyenne' | 'Normale';
  profil: string;
  effectif: number;
  part_femmes_pct: number;
  date_recensement: string;
  custom_fields?: Record<string, string>;
}

export interface AlerteRecord {
  id: string;
  code: string;
  table: TableKey;
  ligne: string;
  record_id?: string;
  site_id?: string;
  field?: string;
  type: 'Complétude' | 'Cohérence' | 'Seuil critique' | 'Doublon' | 'Écart cible';
  severite: 'Critique' | 'Majeure' | 'Mineure';
  message: string;
  etat: 'Ouverte' | 'En cours' | 'Résolue';
  date: string;
  responsable: string;
}

export interface JournalRecord {
  id: string;
  table: TableKey;
  ligne: string;
  record_id?: string;
  site_id?: string;
  site_nom?: string;
  champ: string;
  ancienne_valeur: string;
  nouvelle_valeur: string;
  motif: string;
  auteur: string;
  date: string;
}

export interface DictionnaireRecord {
  id: string;
  table: TableKey;
  champ: string;
  definition: string;
  format: 'Texte' | 'Entier' | 'Décimal' | 'Date' | 'Liste' | 'GPS' | 'Objet' | 'Tableau';
  source: string;
  regle: string;
  frequence: 'À chaque mission' | 'Mensuelle' | 'Par campagne' | 'Trimestrielle' | 'Temps réel';
  obligatoire: boolean;
}

export interface DatabaseState {
  sites: SiteRecord[];
  productions: ProductionRecord[];
  organisations: OrganisationRecord[];
  pertes: PerteRecord[];
  prix: PrixRecord[];
  formations: FormationRecord[];
  alertes: AlerteRecord[];
  journal: JournalRecord[];
  dictionnaire: DictionnaireRecord[];
}

export interface RecordNote {
  id: string;
  table: TableKey;
  recordId: string;
  author: string;
  date: string;
  content: string;
}

export interface RecordAttachment {
  id: string;
  table: TableKey;
  recordId: string;
  name: string;
  type: 'image' | 'document';
  url: string;
  sizeLabel: string;
  uploadedAt: string;
}

export interface SavedViewTab {
  id: string;
  table: TableKey;
  label: string;
  filters: Record<string, string>;
  search?: string;
  isDefault?: boolean;
}

export interface DataSettingsLists {
  cultures: string[];
  campagnes: string[];
  types_op: string[];
  etapes_perte: string[];
  pratiques_sechage: string[];
  pratiques_tri: string[];
  pratiques_calibrage: string[];
  pratiques_conditionnement: string[];
  circuits_vente: string[];
  marches_destination: string[];
  domaines_formation: string[];
}

export interface DataSettingsThresholds {
  criticalLossPct: number;
  targetLossPct: number;
  targetWomenPct: number;
  targetYouthPct: number;
  targetOffSeasonGainPct: number;
  volumeTolerancePct: number;
}

export interface CustomDropdownDef {
  id: string;
  label: string;
  table: TableKey;
  options: string[];
}

export interface DataSettings {
  lists: DataSettingsLists;
  thresholds: DataSettingsThresholds;
  customLists: CustomDropdownDef[];
}

export interface DetailFocusContext {
  source: 'completeness' | 'verification' | 'activity';
  title: string;
  detail: string;
  zoneName?: string;
  field?: string;
  tab?: 'overview' | 'activities' | 'media';
}

export type AnyRecord =
  | SiteRecord
  | ProductionRecord
  | OrganisationRecord
  | PerteRecord
  | PrixRecord
  | FormationRecord
  | AlerteRecord
  | JournalRecord
  | DictionnaireRecord;

export type CollectionChannel = 'import_responsable' | 'formulaire_enquete';
export type CollectionBatchStatus = 'a_valider' | 'valide' | 'rejete';

export type CollectionIssueKind =
  | 'format'
  | 'duplicate_in_batch'
  | 'duplicate_in_db'
  | 'missing'
  | 'coherence'
  | 'referential';

export interface CollectionRowIssue {
  rowIndex: number;
  severity: 'error' | 'warning';
  kind?: CollectionIssueKind;
  field: string;
  rawValue?: string;
  message: string;
}

export interface CollectionBatch {
  id: string;
  code: string;
  channel: CollectionChannel;
  module: TableKey;
  zoneName: string;
  siteId?: string;
  sourceName: string;
  submittedBy: string;
  submittedAt: string;
  status: CollectionBatchStatus;
  rows: AnyRecord[];
  rawCells?: Record<string, string>[];
  detectedColumns?: string[];
  issues: CollectionRowIssue[];
  notes: string;
  initialRowCount?: number;
  validatedAt?: string;
  validatedBy?: string;
  rejectedReason?: string;
}
