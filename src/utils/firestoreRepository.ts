import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  OperationType,
  firebaseAuth,
  firestoreDb,
  handleFirestoreError,
} from '../firebase';
import { DataSettings, DatabaseState } from '../types/database';
import { WorkspacePayload } from '../types/dataLinkage';
import {
  CollectionRouteConfig,
  DEFAULT_FIREBASE_ROUTING_CONFIG,
  FIRESTORE_COLLECTION_DESCRIPTORS,
  FirebaseRoutingConfig,
  FirestoreCollectionKey,
} from '../types/firebaseRouting';
import { KoboImportedForm, KoboSubmissionRecord } from '../types/kobo';
import { normalizeWorkspaceGraph } from './dataLinkage';

const ROUTING_STORAGE_KEY = 'agristock_firebase_routing_v1';

export const SYNC_DEPENDENCY_ORDER: FirestoreCollectionKey[] = [
  'sites',
  'organisations',
  'productions',
  'pertes',
  'prix',
  'formations',
  'alertes',
  'journal',
  'dictionnaire',
  'kobo_forms',
  'kobo_submissions',
  'kobo_answers',
];

export function sanitizeFirestoreId(raw: string, fallbackPrefix = 'doc'): string {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 128);
  return cleaned || `${fallbackPrefix}_${Date.now()}`;
}

export function sanitizeOptionalFirestoreId(raw?: string | null): string {
  if (!raw || !raw.trim()) return '';
  return sanitizeFirestoreId(raw, 'ref');
}

function capString(raw: unknown, maxLen: number): string {
  const str = String(raw ?? '').trim();
  return str.length > maxLen ? str.slice(0, maxLen) : str;
}

/**
 * Recursively strips undefined values, NaN/Infinity, and oversized inline base64 blobs
 * so every outgoing Firestore payload stays strictly within schema and 1MB limits.
 */
function sanitizeValueForFirestore(value: unknown, depth = 0): unknown {
  if (depth > 12) return null;
  if (value === null || value === undefined) return null;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'string') {
    // Prevent huge embedded dataUrl images/files from breaching the 1MB Firestore limit
    if (value.startsWith('data:') && value.length > 48000) {
      return '[media-local-omitted]';
    }
    return value.length > 50000 ? value.slice(0, 50000) : value;
  }
  if (Array.isArray(value)) {
    return value
      .slice(0, 500)
      .map((item) => sanitizeValueForFirestore(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    const entries = Object.entries(value as Record<string, unknown>);
    const maxKeys = depth === 0 ? 118 : 300;
    for (const [k, v] of entries.slice(0, maxKeys)) {
      if (v === undefined) continue;
      const safeKey = k.trim();
      if (!safeKey) continue;
      out[safeKey] = sanitizeValueForFirestore(v, depth + 1);
    }
    return out;
  }
  return String(value);
}

export function resolveCollectionPathPreview(
  route: CollectionRouteConfig,
  workspaceId: string
): string {
  const safeWs = sanitizeFirestoreId(workspaceId || 'agristock_prod', 'ws');
  if (route.target === 'workspace') {
    return `/workspaces/${safeWs}/records/${route.key}__{id}`;
  }
  return `/${route.key}/{id}`;
}

export function loadRoutingConfigFromLocal(): FirebaseRoutingConfig {
  try {
    const raw = localStorage.getItem(ROUTING_STORAGE_KEY);
    if (!raw) return DEFAULT_FIREBASE_ROUTING_CONFIG;
    const parsed = JSON.parse(raw) as Partial<FirebaseRoutingConfig>;
    const mergedRoutes = { ...DEFAULT_FIREBASE_ROUTING_CONFIG.routes };
    if (parsed.routes) {
      for (const desc of FIRESTORE_COLLECTION_DESCRIPTORS) {
        const candidate = parsed.routes[desc.key];
        if (candidate) {
          mergedRoutes[desc.key] = {
            key: desc.key,
            enabled: Boolean(candidate.enabled),
            target: candidate.target === 'workspace' ? 'workspace' : 'canonical',
            direction:
              candidate.direction === 'push_only' ||
              candidate.direction === 'pull_only'
                ? candidate.direction
                : 'bidirectional',
          };
        }
      }
    }
    return {
      workspaceId: sanitizeFirestoreId(
        parsed.workspaceId || DEFAULT_FIREBASE_ROUTING_CONFIG.workspaceId,
        'agristock'
      ),
      workspaceName: capString(
        parsed.workspaceName || DEFAULT_FIREBASE_ROUTING_CONFIG.workspaceName,
        120
      ),
      environment:
        parsed.environment === 'staging' || parsed.environment === 'archive'
          ? parsed.environment
          : 'production',
      defaultRoutingMode:
        parsed.defaultRoutingMode === 'namespaced' ? 'namespaced' : 'canonical',
      autoSync: Boolean(parsed.autoSync),
      routes: mergedRoutes,
    };
  } catch {
    return DEFAULT_FIREBASE_ROUTING_CONFIG;
  }
}

export function saveRoutingConfigToLocal(config: FirebaseRoutingConfig): void {
  try {
    localStorage.setItem(ROUTING_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore localStorage quota errors
  }
}

function requireVerifiedUid(): string {
  const user = firebaseAuth.currentUser;
  if (!user) {
    throw new Error(
      'Veuillez vous connecter avec Google avant de synchroniser avec Firestore.'
    );
  }
  if (!user.emailVerified) {
    throw new Error(
      'Votre adresse e-mail Google doit être vérifiée pour accéder à Firestore.'
    );
  }
  return user.uid;
}

interface ExtractedDocItem {
  docId: string;
  code: string;
  siteId: string;
  label: string;
  status: string;
  data: Record<string, unknown>;
}

export function getLocalCollectionCounts(
  payload: WorkspacePayload
): Record<FirestoreCollectionKey, number> {
  const snapshot = normalizeWorkspaceGraph(payload);
  return {
    sites: payload.db.sites.length,
    productions: payload.db.productions.length,
    organisations: payload.db.organisations.length,
    pertes: payload.db.pertes.length,
    prix: payload.db.prix.length,
    formations: payload.db.formations.length,
    alertes: payload.db.alertes.length,
    journal: payload.db.journal.length,
    dictionnaire: payload.db.dictionnaire.length,
    kobo_forms: payload.koboForms.length,
    kobo_submissions: snapshot.tables.kobo_submissions.length,
    kobo_answers: snapshot.tables.kobo_answers.length,
  };
}

function extractDocumentsForCollection(
  key: FirestoreCollectionKey,
  payload: WorkspacePayload
): ExtractedDocItem[] {
  switch (key) {
    case 'sites':
      return payload.db.sites.map((s) => ({
        docId: sanitizeFirestoreId(s.id, 'site'),
        code: capString(s.code, 120),
        siteId: sanitizeOptionalFirestoreId(s.id),
        label: capString(s.nom, 200),
        status: capString(s.chambre_froide, 60),
        data: sanitizeValueForFirestore(s) as Record<string, unknown>,
      }));
    case 'productions':
      return payload.db.productions.map((p) => ({
        docId: sanitizeFirestoreId(p.id, 'prd'),
        code: capString(p.code, 120),
        siteId: sanitizeOptionalFirestoreId(p.site_id),
        label: capString(`${p.culture} (${p.campagne})`, 200),
        status: 'actif',
        data: sanitizeValueForFirestore(p) as Record<string, unknown>,
      }));
    case 'organisations':
      return payload.db.organisations.map((o) => ({
        docId: sanitizeFirestoreId(o.id, 'org'),
        code: capString(o.code, 120),
        siteId: sanitizeOptionalFirestoreId(o.site_id),
        label: capString(o.nom, 200),
        status: capString(o.type, 60),
        data: sanitizeValueForFirestore(o) as Record<string, unknown>,
      }));
    case 'pertes':
      return payload.db.pertes.map((p) => ({
        docId: sanitizeFirestoreId(p.id, 'prt'),
        code: capString(p.code, 120),
        siteId: sanitizeOptionalFirestoreId(p.site_id),
        label: capString(`${p.culture} · ${p.etape}`, 200),
        status: p.taux > 20 ? 'critique' : 'suivi',
        data: sanitizeValueForFirestore(p) as Record<string, unknown>,
      }));
    case 'prix':
      return payload.db.prix.map((p) => ({
        docId: sanitizeFirestoreId(p.id, 'prx'),
        code: capString(p.code, 120),
        siteId: sanitizeOptionalFirestoreId(p.site_id),
        label: capString(p.culture, 200),
        status: 'actif',
        data: sanitizeValueForFirestore(p) as Record<string, unknown>,
      }));
    case 'formations':
      return payload.db.formations.map((f) => ({
        docId: sanitizeFirestoreId(f.id, 'frm'),
        code: capString(f.code, 120),
        siteId: sanitizeOptionalFirestoreId(f.site_id),
        label: capString(f.theme, 200),
        status: capString(f.priorite, 60),
        data: sanitizeValueForFirestore(f) as Record<string, unknown>,
      }));
    case 'alertes':
      return payload.db.alertes.map((a) => ({
        docId: sanitizeFirestoreId(a.id, 'alr'),
        code: capString(a.code, 120),
        siteId: sanitizeOptionalFirestoreId(a.site_id),
        label: capString(a.message, 200),
        status: capString(a.etat, 60),
        data: sanitizeValueForFirestore(a) as Record<string, unknown>,
      }));
    case 'journal':
      return payload.db.journal.slice(0, 200).map((j) => ({
        docId: sanitizeFirestoreId(j.id, 'jrn'),
        code: capString(j.ligne, 120),
        siteId: sanitizeOptionalFirestoreId(j.site_id),
        label: capString(`${j.table} · ${j.champ}`, 200),
        status: 'journalise',
        data: sanitizeValueForFirestore(j) as Record<string, unknown>,
      }));
    case 'dictionnaire':
      return payload.db.dictionnaire.map((d) => ({
        docId: sanitizeFirestoreId(d.id, 'dic'),
        code: capString(d.table, 120),
        siteId: '',
        label: capString(d.champ, 200),
        status: d.obligatoire ? 'obligatoire' : 'optionnel',
        data: sanitizeValueForFirestore(d) as Record<string, unknown>,
      }));
    case 'kobo_forms':
      return payload.koboForms.map((f) => {
        // Store form definition without duplicating all submissions inside the form doc
        const { submissions: _omitSubs, ...formDef } = f;
        return {
          docId: sanitizeFirestoreId(f.id, 'kform'),
          code: capString(f.formId, 120),
          siteId: '',
          label: capString(f.title, 200),
          status: capString(f.version || 'v1', 60),
          data: sanitizeValueForFirestore(formDef) as Record<string, unknown>,
        };
      });
    case 'kobo_submissions': {
      const items: ExtractedDocItem[] = [];
      for (const form of payload.koboForms) {
        for (const sub of form.submissions) {
          items.push({
            docId: sanitizeFirestoreId(sub.id, 'ksub'),
            code: capString(sub.code, 120),
            siteId: sanitizeOptionalFirestoreId(sub.linkedSiteId),
            label: capString(sub.instanceName || sub.code, 200),
            status: capString(sub.status, 60),
            data: sanitizeValueForFirestore({
              ...sub,
              parentFormId: form.id,
            }) as Record<string, unknown>,
          });
        }
      }
      return items;
    }
    case 'kobo_answers': {
      const snapshot = normalizeWorkspaceGraph(payload);
      return snapshot.tables.kobo_answers.slice(0, 600).map((ans) => ({
        docId: sanitizeFirestoreId(ans.id, 'kans'),
        code: capString(ans.column_key, 120),
        siteId: sanitizeOptionalFirestoreId(ans.site_id),
        label: capString(ans.value_text ?? ans.column_key, 200),
        status: ans.is_relevant ? 'relevant' : 'skipped',
        data: sanitizeValueForFirestore(ans) as Record<string, unknown>,
      }));
    }
  }
}

export async function saveWorkspaceConfigToFirestore(
  config: FirebaseRoutingConfig,
  dataSettings: DataSettings
): Promise<void> {
  const uid = requireVerifiedUid();
  const wsId = sanitizeFirestoreId(config.workspaceId, 'agristock');
  const path = `workspaces/${wsId}`;
  const ref = doc(firestoreDb, 'workspaces', wsId);

  const sanitizedRoutes = sanitizeValueForFirestore(config.routes) as Record<
    string,
    unknown
  >;
  const sanitizedSettings = sanitizeValueForFirestore(dataSettings) as Record<
    string,
    unknown
  >;

  let existsSnap = false;
  try {
    const snap = await getDoc(ref);
    existsSnap = snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  try {
    if (existsSnap) {
      await updateDoc(ref, {
        name: capString(config.workspaceName || 'AgriStock', 120),
        environment: config.environment,
        routingMode: config.defaultRoutingMode,
        autoSync: Boolean(config.autoSync),
        routes: sanitizedRoutes,
        dataSettings: sanitizedSettings,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: wsId,
        ownerId: uid,
        name: capString(config.workspaceName || 'AgriStock', 120),
        environment: config.environment,
        routingMode: config.defaultRoutingMode,
        autoSync: Boolean(config.autoSync),
        routes: sanitizedRoutes,
        dataSettings: sanitizedSettings,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      existsSnap ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }
}

export async function loadWorkspaceConfigFromFirestore(
  workspaceId: string
): Promise<{
  routingConfig: FirebaseRoutingConfig;
  dataSettings?: DataSettings;
} | null> {
  requireVerifiedUid();
  const wsId = sanitizeFirestoreId(workspaceId, 'agristock');
  const path = `workspaces/${wsId}`;
  const ref = doc(firestoreDb, 'workspaces', wsId);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    const raw = snap.data() as Record<string, unknown>;
    const routesRaw = (raw.routes ?? {}) as Partial<
      Record<FirestoreCollectionKey, CollectionRouteConfig>
    >;
    const mergedRoutes = { ...DEFAULT_FIREBASE_ROUTING_CONFIG.routes };
    for (const desc of FIRESTORE_COLLECTION_DESCRIPTORS) {
      const r = routesRaw[desc.key];
      if (r) {
        mergedRoutes[desc.key] = {
          key: desc.key,
          enabled: Boolean(r.enabled),
          target: r.target === 'workspace' ? 'workspace' : 'canonical',
          direction:
            r.direction === 'push_only' || r.direction === 'pull_only'
              ? r.direction
              : 'bidirectional',
        };
      }
    }

    return {
      routingConfig: {
        workspaceId: wsId,
        workspaceName: capString(
          raw.name ?? DEFAULT_FIREBASE_ROUTING_CONFIG.workspaceName,
          120
        ),
        environment:
          raw.environment === 'staging' || raw.environment === 'archive'
            ? raw.environment
            : 'production',
        defaultRoutingMode:
          raw.routingMode === 'namespaced' ? 'namespaced' : 'canonical',
        autoSync: Boolean(raw.autoSync),
        routes: mergedRoutes,
      },
      dataSettings: raw.dataSettings as DataSettings | undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchRemoteCollectionCounts(
  config: FirebaseRoutingConfig
): Promise<Record<FirestoreCollectionKey, number>> {
  const uid = requireVerifiedUid();
  const wsId = sanitizeFirestoreId(config.workspaceId, 'agristock');
  const counts = {} as Record<FirestoreCollectionKey, number>;

  // Fetch workspace sub-collection once if any route targets 'workspace'
  const needsWorkspace = Object.values(config.routes).some(
    (r) => r.target === 'workspace'
  );
  const wsCounts = new Map<string, number>();

  if (needsWorkspace) {
    const wsRecordsPath = `workspaces/${wsId}/records`;
    try {
      const q = query(
        collection(firestoreDb, 'workspaces', wsId, 'records'),
        where('ownerId', '==', uid)
      );
      const snap = await getDocs(q);
      snap.forEach((docSnap) => {
        const ck = String(docSnap.data().collectionKey ?? '');
        wsCounts.set(ck, (wsCounts.get(ck) ?? 0) + 1);
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, wsRecordsPath);
    }
  }

  for (const desc of FIRESTORE_COLLECTION_DESCRIPTORS) {
    const route = config.routes[desc.key];
    if (route.target === 'workspace') {
      counts[desc.key] = wsCounts.get(desc.key) ?? 0;
    } else {
      const colPath = desc.key;
      try {
        const q = query(
          collection(firestoreDb, desc.key),
          where('ownerId', '==', uid)
        );
        const snap = await getDocs(q);
        counts[desc.key] = snap.size;
      } catch (error) {
        handleFirestoreError(error, OperationType.LIST, colPath);
      }
    }
  }

  return counts;
}

export async function pushCollectionToFirestore(
  key: FirestoreCollectionKey,
  payload: WorkspacePayload,
  config: FirebaseRoutingConfig
): Promise<{ writtenCount: number; targetPath: string }> {
  const uid = requireVerifiedUid();
  const route = config.routes[key];
  const wsId = sanitizeFirestoreId(config.workspaceId, 'agristock');
  const items = extractDocumentsForCollection(key, payload);
  const isWorkspace = route.target === 'workspace';
  const targetPath = isWorkspace ? `workspaces/${wsId}/records` : key;

  if (isWorkspace) {
    // Master Gate invariant: parent workspace document must exist and be owned by requester
    await saveWorkspaceConfigToFirestore(config, payload.dataSettings);
  }

  // Load existing document IDs so updates preserve immutable createdAt
  const existingIds = new Set<string>();
  try {
    const colRef = isWorkspace
      ? collection(firestoreDb, 'workspaces', wsId, 'records')
      : collection(firestoreDb, key);
    const snap = await getDocs(query(colRef, where('ownerId', '==', uid)));
    snap.forEach((d) => existingIds.add(d.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, targetPath);
  }

  const CHUNK_SIZE = 400;
  let writtenCount = 0;

  for (let i = 0; i < items.length; i += CHUNK_SIZE) {
    const chunk = items.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(firestoreDb);

    for (const item of chunk) {
      const finalDocId = isWorkspace
        ? sanitizeFirestoreId(`${key}__${item.docId}`, key)
        : item.docId;
      const docRef = isWorkspace
        ? doc(firestoreDb, 'workspaces', wsId, 'records', finalDocId)
        : doc(firestoreDb, key, finalDocId);

      if (existingIds.has(finalDocId)) {
        batch.update(docRef, {
          code: item.code,
          siteId: item.siteId,
          label: item.label,
          status: item.status,
          data: item.data,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(docRef, {
          id: finalDocId,
          ...(isWorkspace ? { workspaceId: wsId } : {}),
          ownerId: uid,
          collectionKey: key,
          code: item.code,
          siteId: item.siteId,
          label: item.label,
          status: item.status,
          data: item.data,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      writtenCount += 1;
    }

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, targetPath);
    }
  }

  return { writtenCount, targetPath };
}

export async function pushAllEnabledCollectionsToFirestore(
  payload: WorkspacePayload,
  config: FirebaseRoutingConfig,
  onCollectionDone?: (key: FirestoreCollectionKey, writtenCount: number) => void
): Promise<{ totalDocs: number; syncedCollections: number }> {
  await saveWorkspaceConfigToFirestore(config, payload.dataSettings);

  let totalDocs = 0;
  let syncedCollections = 0;

  for (const key of SYNC_DEPENDENCY_ORDER) {
    const route = config.routes[key];
    if (!route.enabled || route.direction === 'pull_only') continue;
    const res = await pushCollectionToFirestore(key, payload, config);
    totalDocs += res.writtenCount;
    syncedCollections += 1;
    onCollectionDone?.(key, res.writtenCount);
  }

  return { totalDocs, syncedCollections };
}

export async function pullCollectionFromFirestore(
  key: FirestoreCollectionKey,
  config: FirebaseRoutingConfig
): Promise<Record<string, unknown>[]> {
  const uid = requireVerifiedUid();
  const route = config.routes[key];
  const wsId = sanitizeFirestoreId(config.workspaceId, 'agristock');
  const isWorkspace = route.target === 'workspace';
  const targetPath = isWorkspace ? `workspaces/${wsId}/records` : key;

  try {
    const colRef = isWorkspace
      ? collection(firestoreDb, 'workspaces', wsId, 'records')
      : collection(firestoreDb, key);
    const snap = await getDocs(query(colRef, where('ownerId', '==', uid)));
    const rows: Record<string, unknown>[] = [];
    snap.forEach((docSnap) => {
      const raw = docSnap.data() as Record<string, unknown>;
      if (isWorkspace && raw.collectionKey !== key) return;
      if (raw.data && typeof raw.data === 'object') {
        rows.push(raw.data as Record<string, unknown>);
      }
    });
    return rows;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, targetPath);
  }
}

export async function pullWorkspaceFromFirestore(
  current: WorkspacePayload,
  config: FirebaseRoutingConfig
): Promise<{
  nextDb: DatabaseState;
  nextKoboForms: KoboImportedForm[];
  nextDataSettings: DataSettings;
  loadedDocs: number;
}> {
  const nextDb: DatabaseState = { ...current.db };
  let nextDataSettings: DataSettings = current.dataSettings;
  let nextKoboForms: KoboImportedForm[] = current.koboForms;
  let loadedDocs = 0;

  // Load workspace settings if available
  const remoteWs = await loadWorkspaceConfigFromFirestore(config.workspaceId);
  if (remoteWs?.dataSettings && remoteWs.dataSettings.lists) {
    nextDataSettings = remoteWs.dataSettings;
  }

  const dbTableKeys: (keyof DatabaseState)[] = [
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

  for (const key of dbTableKeys) {
    const route = config.routes[key];
    if (!route.enabled || route.direction === 'push_only') continue;
    const rows = await pullCollectionFromFirestore(key, config);
    if (rows.length > 0) {
      (nextDb as unknown as Record<string, unknown>)[key] = rows;
      loadedDocs += rows.length;
    }
  }

  // Pull KoBo forms & submissions
  const formsRoute = config.routes.kobo_forms;
  const subsRoute = config.routes.kobo_submissions;
  if (formsRoute.enabled && formsRoute.direction !== 'push_only') {
    const remoteForms = (await pullCollectionFromFirestore(
      'kobo_forms',
      config
    )) as unknown as Omit<KoboImportedForm, 'submissions'>[];

    const remoteSubsRaw =
      subsRoute.enabled && subsRoute.direction !== 'push_only'
        ? await pullCollectionFromFirestore('kobo_submissions', config)
        : [];

    if (remoteForms.length > 0) {
      const subsByForm = new Map<string, KoboSubmissionRecord[]>();
      for (const rawSub of remoteSubsRaw) {
        const parentId = String(rawSub.parentFormId ?? rawSub.formId ?? '');
        if (!parentId) continue;
        const { parentFormId: _drop, ...cleanSub } = rawSub;
        const list = subsByForm.get(parentId) ?? [];
        list.push(cleanSub as unknown as KoboSubmissionRecord);
        subsByForm.set(parentId, list);
      }

      nextKoboForms = remoteForms.map((f) => ({
        ...(f as KoboImportedForm),
        submissions: subsByForm.get(f.id) ?? [],
      }));
      loadedDocs += remoteForms.length + remoteSubsRaw.length;
    }
  }

  return {
    nextDb,
    nextKoboForms,
    nextDataSettings,
    loadedDocs,
  };
}
