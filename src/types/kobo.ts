export type KoboFieldType =
  | 'text'
  | 'integer'
  | 'decimal'
  | 'range'
  | 'select_one'
  | 'select_multiple'
  | 'select_one_from_file'
  | 'select_multiple_from_file'
  | 'rank'
  | 'acknowledge'
  | 'boolean'
  | 'date'
  | 'time'
  | 'datetime'
  | 'geopoint'
  | 'geotrace'
  | 'geoshape'
  | 'image'
  | 'signature'
  | 'audio'
  | 'video'
  | 'file'
  | 'note'
  | 'calculate'
  | 'hidden'
  | 'rating'
  | 'meta';

export type KoboMetaKind =
  | 'start'
  | 'end'
  | 'today'
  | 'deviceid'
  | 'username'
  | 'email'
  | 'phonenumber'
  | 'subscriberid'
  | 'simserial'
  | 'audit'
  | 'start-geopoint';

export interface KoboChoiceItem {
  name: string;
  label: string;
  /** Localized choice labels keyed by language name (e.g. "Français (fr)", "Wolof (wo)") */
  labels?: Record<string, string>;
  /** Extra columns from the XLSForm `choices` sheet used by `choice_filter` (e.g. region, culture) */
  filters?: Record<string, string>;
}

export interface KoboRangeParams {
  start: number;
  end: number;
  step: number;
}

export interface KoboQuestionMedia {
  image?: string;
  audio?: string;
  video?: string;
}

export interface KoboQuestionNode {
  kind: 'field';
  id: string;
  name: string;
  rawType: string;
  type: KoboFieldType;
  label: string;
  labels?: Record<string, string>;
  hint?: string;
  hints?: Record<string, string>;
  guidanceHint?: string;
  guidanceHints?: Record<string, string>;
  required?: boolean;
  requiredMessage?: string;
  requiredMessages?: Record<string, string>;
  relevant?: string;
  constraint?: string;
  constraintMessage?: string;
  constraintMessages?: Record<string, string>;
  calculation?: string;
  trigger?: string;
  defaultValue?: string;
  appearance?: string;
  readOnly?: boolean;
  listName?: string;
  fileSource?: string;
  orOther?: boolean;
  choiceFilter?: string;
  rangeParams?: KoboRangeParams;
  maxPixels?: number;
  randomize?: boolean;
  randomizeSeed?: number;
  captureAccuracy?: number;
  warningAccuracy?: number;
  trackChanges?: boolean;
  media?: KoboQuestionMedia;
  metaKind?: KoboMetaKind;
}

export interface KoboGroupNode {
  kind: 'group';
  id: string;
  name: string;
  label: string;
  labels?: Record<string, string>;
  hint?: string;
  hints?: Record<string, string>;
  relevant?: string;
  appearance?: string;
  bodyless?: boolean;
  children: KoboFormNode[];
}

export interface KoboRepeatNode {
  kind: 'repeat';
  id: string;
  name: string;
  label: string;
  labels?: Record<string, string>;
  hint?: string;
  hints?: Record<string, string>;
  relevant?: string;
  repeatCount?: string;
  children: KoboFormNode[];
}

export type KoboFormNode = KoboQuestionNode | KoboGroupNode | KoboRepeatNode;

export interface KoboGeoPointValue {
  lat: number;
  lng: number;
  alt?: number;
  accuracy?: number;
  capturedAt?: string;
}

export interface KoboGeoTraceValue {
  points: KoboGeoPointValue[];
  lengthMeters: number;
}

export interface KoboGeoShapeValue {
  points: KoboGeoPointValue[];
  areaHa: number;
}

export interface KoboPhotoValue {
  name: string;
  dataUrl: string;
  capturedAt: string;
}

export interface KoboMediaFileValue {
  name: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl: string;
  capturedAt: string;
}

export type KoboFormValues = Record<string, unknown>;

export interface KoboImportDiagnostic {
  severity: 'error' | 'warning';
  row?: number;
  sheet?: 'survey' | 'choices' | 'settings' | 'json';
  fieldName?: string;
  message: string;
}

export interface KoboFormStats {
  totalQuestions: number;
  requiredCount: number;
  groupsCount: number;
  repeatsCount: number;
  choiceListsCount: number;
  relevantRulesCount: number;
  constraintRulesCount: number;
  calculationsCount: number;
  choiceFiltersCount: number;
}

export interface KoboImportedSurveyRow {
  type: string;
  name: string;
  label: string;
  hint?: string;
  guidance_hint?: string;
  required?: string;
  relevant?: string;
  constraint?: string;
  constraint_message?: string;
  calculation?: string;
  trigger?: string;
  default?: string;
  appearance?: string;
  choice_filter?: string;
  read_only?: string;
  repeat_count?: string;
  parameters?: string;
}

export interface KoboCsvAttachment {
  id: string;
  fileName: string;
  uploadedAt: string;
  headers: string[];
  rows: Record<string, string>[];
  autoLinked?: boolean;
  sourceLabel?: string;
}

export interface KoboAuditEntry {
  timestamp: string;
  fieldName: string;
  oldValue: string;
  newValue: string;
}

export interface KoboDraftRecord {
  id: string;
  label: string;
  savedAt: string;
  activeStepIndex: number;
  values: KoboFormValues;
  answeredCount: number;
  totalCount: number;
}

export type KoboSubmissionStatus = 'valide' | 'en_attente' | 'a_revoir';

export interface KoboSubmissionRecord {
  id: string;
  uuid: string;
  code: string;
  instanceName?: string;
  submittedAt: string;
  updatedAt?: string;
  submittedBy?: string;
  formVersion: string;
  status: KoboSubmissionStatus;
  validationComment?: string;
  deprecatedIds?: string[];
  auditLog?: KoboAuditEntry[];
  /** Resolved AgriStock relational foreign keys (for database linkage) */
  linkedSiteId?: string;
  linkedSiteName?: string;
  linkedOrganisationId?: string;
  linkedRegion?: string;
  linkedCulture?: string;
  values: KoboFormValues;
  /** Human-readable formatted values (labels) */
  flatCells: Record<string, string>;
  /** Raw technical values (option codes) */
  rawCells?: Record<string, string>;
}

export type KoboRankExportMode = 'analysis' | 'top3_only' | 'score_only' | 'raw';

export interface KoboExportOptions {
  mode: 'labels' | 'codes';
  includeGroups: boolean;
  selectedColumns?: string[];
  includeMeta?: boolean;
  submissionIds?: string[];
  rankMode?: KoboRankExportMode;
  includeSummarySheet?: boolean;
}

export interface KoboImportedForm {
  id: string;
  formId: string;
  title: string;
  description?: string;
  version: string;
  defaultLanguage?: string;
  languages?: string[];
  style?: string;
  instanceName?: string;
  allowChoiceDuplicates?: boolean;
  submissionUrl?: string;
  publicKey?: string;
  webhookUrl?: string;
  sourceFormat: 'xlsform' | 'json';
  sourceFileName: string;
  importedAt: string;
  updatedAt: string;
  nodes: KoboFormNode[];
  choices: Record<string, KoboChoiceItem[]>;
  rawSurveyRows: KoboImportedSurveyRow[];
  csvAttachments?: KoboCsvAttachment[];
  drafts?: KoboDraftRecord[];
  stats: KoboFormStats;
  submissions: KoboSubmissionRecord[];
}

export interface KoboParseResult {
  form: KoboImportedForm | null;
  diagnostics: KoboImportDiagnostic[];
}

export interface KoboValidationIssue {
  fieldName: string;
  label: string;
  message: string;
  repeatName?: string;
  repeatIndex?: number;
}
