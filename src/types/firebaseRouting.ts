export type FirestoreCollectionKey =
  | 'sites'
  | 'productions'
  | 'organisations'
  | 'pertes'
  | 'prix'
  | 'formations'
  | 'alertes'
  | 'journal'
  | 'dictionnaire'
  | 'kobo_forms'
  | 'kobo_submissions'
  | 'kobo_answers';

export type CollectionRoutingTarget = 'canonical' | 'workspace';

export type CollectionSyncDirection =
  | 'bidirectional'
  | 'push_only'
  | 'pull_only';

export type WorkspaceEnvironment = 'production' | 'staging' | 'archive';

export interface CollectionRouteConfig {
  key: FirestoreCollectionKey;
  enabled: boolean;
  target: CollectionRoutingTarget;
  direction: CollectionSyncDirection;
}

export interface FirebaseRoutingConfig {
  workspaceId: string;
  workspaceName: string;
  environment: WorkspaceEnvironment;
  defaultRoutingMode: 'canonical' | 'namespaced';
  autoSync: boolean;
  routes: Record<FirestoreCollectionKey, CollectionRouteConfig>;
}

export interface CollectionDescriptor {
  key: FirestoreCollectionKey;
  label: string;
  group: 'core' | 'kobo' | 'system';
  canonicalPath: string;
  foreignKeys: string[];
  indexedFields: string[];
}

export interface CollectionSyncMetrics {
  localCount: number;
  remoteCount: number | null;
  lastSyncedAt: string | null;
  status: 'idle' | 'syncing' | 'ok' | 'error';
  lastError?: string;
}

export const FIRESTORE_COLLECTION_DESCRIPTORS: CollectionDescriptor[] = [
  {
    key: 'sites',
    label: 'Sites pilotes',
    group: 'core',
    canonicalPath: '/sites/{siteId}',
    foreignKeys: [],
    indexedFields: ['region', 'chambre_froide', 'code'],
  },
  {
    key: 'productions',
    label: 'Productions agricoles',
    group: 'core',
    canonicalPath: '/productions/{productionId}',
    foreignKeys: ['site_id → sites'],
    indexedFields: ['site_id', 'culture', 'campagne'],
  },
  {
    key: 'organisations',
    label: 'Organisations (OP / GIE)',
    group: 'core',
    canonicalPath: '/organisations/{organisationId}',
    foreignKeys: ['site_id → sites'],
    indexedFields: ['site_id', 'type'],
  },
  {
    key: 'pertes',
    label: 'Pertes & post-récolte',
    group: 'core',
    canonicalPath: '/pertes/{perteId}',
    foreignKeys: ['site_id → sites'],
    indexedFields: ['site_id', 'culture', 'etape'],
  },
  {
    key: 'prix',
    label: 'Commercialisation & Prix',
    group: 'core',
    canonicalPath: '/prix/{prixId}',
    foreignKeys: ['site_id → sites'],
    indexedFields: ['site_id', 'culture'],
  },
  {
    key: 'formations',
    label: 'Formations & capacités',
    group: 'core',
    canonicalPath: '/formations/{formationId}',
    foreignKeys: ['site_id → sites'],
    indexedFields: ['site_id', 'domaine', 'priorite'],
  },
  {
    key: 'kobo_forms',
    label: 'Formulaires KoBo (XLSForm)',
    group: 'kobo',
    canonicalPath: '/kobo_forms/{formId}',
    foreignKeys: [],
    indexedFields: ['form_id', 'version'],
  },
  {
    key: 'kobo_submissions',
    label: 'Soumissions d’enquêtes KoBo',
    group: 'kobo',
    canonicalPath: '/kobo_submissions/{submissionId}',
    foreignKeys: ['form_id → kobo_forms', 'site_id → sites'],
    indexedFields: ['form_id', 'site_id', 'status'],
  },
  {
    key: 'kobo_answers',
    label: 'Réponses détachées (Analytique)',
    group: 'kobo',
    canonicalPath: '/kobo_answers/{answerId}',
    foreignKeys: ['submission_id → kobo_submissions', 'site_id → sites'],
    indexedFields: ['form_id', 'column_key', 'is_relevant'],
  },
  {
    key: 'alertes',
    label: 'Alertes qualité',
    group: 'system',
    canonicalPath: '/alertes/{alerteId}',
    foreignKeys: ['site_id → sites'],
    indexedFields: ['severite', 'etat', 'table'],
  },
  {
    key: 'journal',
    label: 'Journal d’audit',
    group: 'system',
    canonicalPath: '/journal/{journalId}',
    foreignKeys: ['site_id → sites'],
    indexedFields: ['table', 'date'],
  },
  {
    key: 'dictionnaire',
    label: 'Règles & dictionnaire',
    group: 'system',
    canonicalPath: '/dictionnaire/{dictionnaireId}',
    foreignKeys: [],
    indexedFields: ['table', 'obligatoire'],
  },
];

export const DEFAULT_FIREBASE_ROUTING_CONFIG: FirebaseRoutingConfig = {
  workspaceId: 'agristock_prod',
  workspaceName: 'AgriStock — Base Centrale',
  environment: 'production',
  defaultRoutingMode: 'canonical',
  autoSync: false,
  routes: {
    sites: {
      key: 'sites',
      enabled: true,
      target: 'canonical',
      direction: 'bidirectional',
    },
    productions: {
      key: 'productions',
      enabled: true,
      target: 'canonical',
      direction: 'bidirectional',
    },
    organisations: {
      key: 'organisations',
      enabled: true,
      target: 'canonical',
      direction: 'bidirectional',
    },
    pertes: {
      key: 'pertes',
      enabled: true,
      target: 'canonical',
      direction: 'bidirectional',
    },
    prix: {
      key: 'prix',
      enabled: true,
      target: 'canonical',
      direction: 'bidirectional',
    },
    formations: {
      key: 'formations',
      enabled: true,
      target: 'canonical',
      direction: 'bidirectional',
    },
    kobo_forms: {
      key: 'kobo_forms',
      enabled: true,
      target: 'canonical',
      direction: 'bidirectional',
    },
    kobo_submissions: {
      key: 'kobo_submissions',
      enabled: true,
      target: 'canonical',
      direction: 'bidirectional',
    },
    kobo_answers: {
      key: 'kobo_answers',
      enabled: false,
      target: 'canonical',
      direction: 'push_only',
    },
    alertes: {
      key: 'alertes',
      enabled: true,
      target: 'canonical',
      direction: 'bidirectional',
    },
    journal: {
      key: 'journal',
      enabled: true,
      target: 'canonical',
      direction: 'push_only',
    },
    dictionnaire: {
      key: 'dictionnaire',
      enabled: true,
      target: 'canonical',
      direction: 'bidirectional',
    },
  },
};
