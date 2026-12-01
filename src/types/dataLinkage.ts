import {
  CollectionBatch,
  DataSettings,
  DatabaseState,
  RecordAttachment,
  RecordNote,
  SavedViewTab,
  TableKey,
} from './database';
import { KoboImportedForm, KoboSubmissionStatus } from './kobo';

export type BackendProviderType = 'local' | 'supabase' | 'firebase';

export interface WorkspacePayload {
  db: DatabaseState;
  notes: RecordNote[];
  attachments: RecordAttachment[];
  savedViews: SavedViewTab[];
  pinnedTables: TableKey[];
  dataSettings: DataSettings;
  collectionBatches: CollectionBatch[];
  koboForms: KoboImportedForm[];
  isDemoData: boolean;
}

export interface NormalizedKoboFormEntity {
  id: string;
  form_id: string;
  title: string;
  description: string;
  version: string;
  source_format: 'xlsform' | 'json';
  default_language: string;
  imported_at: string;
  updated_at: string;
  schema_json: Record<string, unknown>;
}

export interface NormalizedSubmissionEntity {
  id: string;
  uuid: string;
  form_id: string;
  form_version: string;
  code: string;
  instance_name: string | null;
  status: KoboSubmissionStatus;
  validation_comment: string | null;
  submitted_by: string | null;
  submitted_at: string;
  updated_at: string | null;
  /** Foreign keys linking survey submissions directly to core AgriStock entities */
  site_id: string | null;
  site_nom: string | null;
  organisation_id: string | null;
  region: string | null;
  culture: string | null;
  values_json: Record<string, unknown>;
  flat_cells_json: Record<string, string>;
  raw_cells_json: Record<string, string>;
  audit_log_json: unknown[];
}

export interface NormalizedAnswerFact {
  id: string;
  submission_id: string;
  form_id: string;
  site_id: string | null;
  organisation_id: string | null;
  column_key: string;
  source_field: string;
  section: string;
  detached_kind: string;
  option_code: string | null;
  value_text: string | null;
  value_number: number | null;
  value_bool: boolean | null;
  rank_position: number | null;
  rank_score: number | null;
  is_relevant: boolean;
}

export interface RelationalForeignKeyDef {
  fromTable: string;
  fromColumn: string;
  toTable: string;
  toColumn: string;
  cardinality: 'N:1' | '1:N';
  onDelete: 'CASCADE' | 'SET NULL';
}

export interface LinkageIntegrityReport {
  totalSites: number;
  totalCoreRecords: number;
  totalForms: number;
  totalSubmissions: number;
  linkedSubmissionsCount: number;
  unlinkedSubmissionsCount: number;
  sitesWithSurveysCount: number;
  totalNormalizedAnswers: number;
  orphanSiteRefs: number;
}

export interface LinkedWorkspaceSnapshot {
  schemaVersion: string;
  generatedAt: string;
  providerReady: ('supabase' | 'firebase')[];
  relations: RelationalForeignKeyDef[];
  integrity: LinkageIntegrityReport;
  tables: {
    sites: DatabaseState['sites'];
    productions: DatabaseState['productions'];
    organisations: DatabaseState['organisations'];
    pertes: DatabaseState['pertes'];
    prix: DatabaseState['prix'];
    formations: DatabaseState['formations'];
    alertes: DatabaseState['alertes'];
    journal: DatabaseState['journal'];
    dictionnaire: DatabaseState['dictionnaire'];
    record_notes: RecordNote[];
    record_attachments: RecordAttachment[];
    saved_views: SavedViewTab[];
    data_settings: DataSettings;
    collection_batches: CollectionBatch[];
    kobo_forms: NormalizedKoboFormEntity[];
    kobo_submissions: NormalizedSubmissionEntity[];
    kobo_answers: NormalizedAnswerFact[];
  };
}

export interface FirestoreCollectionContract {
  collectionPath: string;
  documentIdField: string;
  foreignKeyFields: string[];
  indexedFields: string[];
}

export interface WorkspaceRepository {
  readonly provider: BackendProviderType;
  loadSync(): WorkspacePayload | null;
  saveSync(payload: WorkspacePayload): void;
  loadAsync(): Promise<WorkspacePayload | null>;
  saveAsync(payload: WorkspacePayload): Promise<void>;
  clear(): void;
}
