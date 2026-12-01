import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { ConfirmModal } from './components/hub/ConfirmModal';
import { AnalyticsKpiView } from './components/hub/AnalyticsKpiView';
import { DataCollectionView } from './components/hub/DataCollectionView';
import { DataSettingsView } from './components/hub/DataSettingsView';
import { HomeView } from './components/hub/HomeView';
import { KoboImportHub } from './components/hub/KoboImportHub';
import { LoginView } from './components/hub/LoginView';
import {
  ActivityDrawer,
  CompletenessDrawer,
  VerificationDrawer,
} from './components/hub/NativeDrawers';
import { NavRailFlyout } from './components/hub/NavRailFlyout';
import { RecordDetailView } from './components/hub/RecordDetailView';
import {
  QuickPreviewDrawer,
  RecordFormModal,
} from './components/hub/RecordFormModal';
import { RecordIndexView } from './components/hub/RecordIndexView';
import { TopUtilityBar } from './components/hub/TopUtilityBar';
import {
  DEFAULT_DATA_SETTINGS,
  DEFAULT_SAVED_VIEWS,
  INITIAL_ATTACHMENTS,
  INITIAL_COLLECTION_BATCHES,
  INITIAL_DATABASE,
  INITIAL_NOTES,
  INITIAL_PINNED_TABLES,
} from './data/databaseSeed';
import { createAgriStockStarterForms } from './data/agristockSurveys';
import {
  AlerteRecord,
  AnyRecord,
  CollectionBatch,
  DataSettings,
  DatabaseState,
  DetailFocusContext,
  DictionnaireRecord,
  JournalRecord,
  RecordAttachment,
  RecordNote,
  SavedViewTab,
  SitePhoto,
  TableKey,
} from './types/database';
import {
  CollectibleModule,
  applyValidationCellEdit,
  getDuplicateRowIndices,
  validateCollectionRecords,
} from './utils/dataCollection';
import { KoboImportedForm } from './types/kobo';
import {
  cascadeSiteDelete,
  cascadeSiteRename,
  countSiteLinkedRecords,
  resolveRecordZone,
  syncAutoAlerts,
  touchSiteDateMaj,
} from './utils/dataIntegrity';
import {
  TABLE_META,
  exportFullDatabaseXlsx,
  getRecordCode,
} from './utils/tableConfig';
import {
  enrichKoboFormsWithLinks,
  workspaceRepository,
} from './utils/dataLinkage';
import { WorkspacePayload } from './types/dataLinkage';
import './firebase';
import {
  AppUserSession,
  filterBatchesForSession,
  filterDatabaseForSession,
  filterKoboFormsForSession,
  loadStoredSession,
  saveStoredSession,
} from './types/auth';

interface PersistedState {
  db: DatabaseState;
  notes: RecordNote[];
  attachments: RecordAttachment[];
  savedViews: SavedViewTab[];
  pinnedTables: TableKey[];
  dataSettings: DataSettings;
  collectionBatches: CollectionBatch[];
  koboForms?: KoboImportedForm[];
  isDemoData: boolean;
}

const VALID_TABLES = new Set<string>([
  'sites',
  'productions',
  'organisations',
  'pertes',
  'prix',
  'formations',
  'alertes',
  'journal',
  'dictionnaire',
]);

function loadWorkspace(): PersistedState {
  try {
    const parsed = workspaceRepository.loadSync() as Partial<PersistedState> | null;
    if (parsed) {
      if (parsed.db && parsed.db.sites && parsed.db.productions && parsed.db.dictionnaire) {
        const mergedSettings: DataSettings = {
          lists: {
            ...DEFAULT_DATA_SETTINGS.lists,
            ...(parsed.dataSettings?.lists ?? {}),
          },
          thresholds: {
            ...DEFAULT_DATA_SETTINGS.thresholds,
            ...(parsed.dataSettings?.thresholds ?? {}),
          },
          customLists: (parsed.dataSettings?.customLists ?? []).filter((l) =>
            VALID_TABLES.has(l.table)
          ),
        };
        const cleanedDb: DatabaseState = {
          sites: parsed.db.sites,
          productions: parsed.db.productions,
          organisations: parsed.db.organisations ?? [],
          pertes: parsed.db.pertes ?? [],
          prix: parsed.db.prix ?? [],
          formations: parsed.db.formations ?? [],
          alertes: (parsed.db.alertes ?? []).filter((a) =>
            VALID_TABLES.has(a.table)
          ),
          journal: (parsed.db.journal ?? []).filter((j) =>
            VALID_TABLES.has(j.table)
          ),
          dictionnaire: (parsed.db.dictionnaire ?? []).filter((d) =>
            VALID_TABLES.has(d.table)
          ),
        };
        const syncedDb: DatabaseState = {
          ...cleanedDb,
          alertes: syncAutoAlerts(cleanedDb, mergedSettings),
        };
        return {
          db: syncedDb,
          notes: (parsed.notes ?? INITIAL_NOTES).filter((n) =>
            VALID_TABLES.has(n.table)
          ),
          attachments: (parsed.attachments ?? INITIAL_ATTACHMENTS).filter((a) =>
            VALID_TABLES.has(a.table)
          ),
          savedViews: (parsed.savedViews ?? DEFAULT_SAVED_VIEWS).filter((v) =>
            VALID_TABLES.has(v.table)
          ),
          pinnedTables: (parsed.pinnedTables ?? INITIAL_PINNED_TABLES).filter(
            (t) => VALID_TABLES.has(t)
          ),
          dataSettings: mergedSettings,
          collectionBatches: (() => {
            const stored = (
              parsed.collectionBatches ?? INITIAL_COLLECTION_BATCHES
            )
              .filter((b) => VALID_TABLES.has(b.module))
              .map((b) => ({ ...b, notes: b.notes ?? '' }));
            const onlyOldSeed =
              stored.length === 2 &&
              stored[0]?.id === 'col-seed-1' &&
              !stored[0]?.rawCells &&
              stored[1]?.id === 'col-seed-2';
            return onlyOldSeed ? INITIAL_COLLECTION_BATCHES : stored;
          })(),
          koboForms:
            Array.isArray(parsed.koboForms) && parsed.koboForms.length > 0
              ? enrichKoboFormsWithLinks(parsed.koboForms, syncedDb)
              : enrichKoboFormsWithLinks(createAgriStockStarterForms(), syncedDb),
          isDemoData: parsed.isDemoData ?? true,
        };
      }
    }
  } catch {
    // fallback to seed
  }
  return {
    db: INITIAL_DATABASE,
    notes: INITIAL_NOTES,
    attachments: INITIAL_ATTACHMENTS,
    savedViews: DEFAULT_SAVED_VIEWS,
    pinnedTables: INITIAL_PINNED_TABLES,
    dataSettings: DEFAULT_DATA_SETTINGS,
    collectionBatches: INITIAL_COLLECTION_BATCHES,
    koboForms: enrichKoboFormsWithLinks(
      createAgriStockStarterForms(),
      INITIAL_DATABASE
    ),
    isDemoData: true,
  };
}

function nowStamp(): string {
  const d = new Date();
  return `${d.toISOString().slice(0, 10)} ${String(d.getHours()).padStart(
    2,
    '0'
  )}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function extractRecordSite(
  state: DatabaseState,
  table: TableKey,
  record: AnyRecord
): { siteId?: string; siteNom?: string } {
  if (table === 'sites') {
    const s = record as DatabaseState['sites'][number];
    return { siteId: s.id, siteNom: s.nom };
  }
  const raw = record as unknown as Record<string, unknown>;
  const siteId =
    typeof raw['site_id'] === 'string' && raw['site_id']
      ? raw['site_id']
      : undefined;
  const siteNomFromRec =
    typeof raw['site_nom'] === 'string' && raw['site_nom']
      ? raw['site_nom']
      : typeof raw['zone'] === 'string' && raw['zone']
        ? raw['zone']
        : undefined;
  const siteNom =
    siteNomFromRec ??
    (siteId ? state.sites.find((s) => s.id === siteId)?.nom : undefined);
  return { siteId, siteNom };
}

export default function App() {
  const seed = useMemo(() => loadWorkspace(), []);

  const [db, setDb] = useState<DatabaseState>(seed.db);
  const [notes, setNotes] = useState<RecordNote[]>(seed.notes);
  const [attachments, setAttachments] = useState<RecordAttachment[]>(
    seed.attachments
  );
  const [savedViews, setSavedViews] = useState<SavedViewTab[]>(seed.savedViews);
  const [pinnedTables, setPinnedTables] = useState<TableKey[]>(
    seed.pinnedTables
  );
  const [dataSettings, setDataSettings] = useState<DataSettings>(
    seed.dataSettings
  );
  const [collectionBatches, setCollectionBatches] = useState<CollectionBatch[]>(
    seed.collectionBatches
  );
  const [koboForms, setKoboForms] = useState<KoboImportedForm[]>(
    seed.koboForms ?? []
  );
  const [isDemoData, setIsDemoData] = useState<boolean>(seed.isDemoData);

  const [session, setSession] = useState<AppUserSession | null>(() =>
    loadStoredSession(seed.db.sites)
  );
  const [activeView, setActiveView] = useState<
    | 'home'
    | 'analytics'
    | 'collection'
    | 'kobo'
    | 'kobo_results'
    | 'database'
    | 'settings'
  >('home');
  const [activeTable, setActiveTable] = useState<TableKey>('sites');
  const [detailTarget, setDetailTarget] = useState<{
    table: TableKey;
    recordId: string;
  } | null>(null);
  const [detailFocus, setDetailFocus] = useState<DetailFocusContext | null>(null);

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [completenessDrawerOpen, setCompletenessDrawerOpen] = useState(false);
  const [alertsDrawerOpen, setAlertsDrawerOpen] = useState(false);
  const [activityDrawerOpen, setActivityDrawerOpen] = useState(false);
  const [activityDrawerMode, setActivityDrawerMode] = useState<'recent' | 'all'>('recent');

  const [previewTarget, setPreviewTarget] = useState<{
    table: TableKey;
    record: AnyRecord;
  } | null>(null);

  const [createModal, setCreateModal] = useState<{
    open: boolean;
    table: TableKey;
    presetSiteId?: string;
  }>({ open: false, table: 'sites' });

  const [confirmState, setConfirmState] = useState<
    | { kind: 'blank' }
    | { kind: 'demo' }
    | { kind: 'delete'; table: TableKey; ids: string[] }
    | null
  >(null);

  const [toast, setToast] = useState<string | null>(null);

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem('agristock_theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('agristock_theme', theme);
    } catch {
      // Ignore storage quota issues
    }
  }, [theme]);

  const linkedKoboForms = useMemo(
    () => enrichKoboFormsWithLinks(koboForms, db),
    [koboForms, db]
  );

  const workspacePayload = useMemo<WorkspacePayload>(
    () => ({
      db,
      notes,
      attachments,
      savedViews,
      pinnedTables,
      dataSettings,
      collectionBatches,
      koboForms: linkedKoboForms,
      isDemoData,
    }),
    [
      db,
      notes,
      attachments,
      savedViews,
      pinnedTables,
      dataSettings,
      collectionBatches,
      linkedKoboForms,
      isDemoData,
    ]
  );

  useEffect(() => {
    workspaceRepository.saveSync(workspacePayload);
  }, [workspacePayload]);

  // Hydrate from IndexedDB & Firestore Cloud on startup and when returning to the app on Mobile/Desktop
  useEffect(() => {
    let active = true;
    const syncFromStorageAndCloud = async () => {
      const hydrated = await workspaceRepository.loadAsync();
      if (!active || !hydrated) return;
      if (hydrated.db?.sites && hydrated.db?.productions) {
        const mergeRows = <T extends { id: string }>(loc: T[], rem: T[]): T[] => {
          const map = new Map<string, T>();
          for (const r of rem ?? []) if (r?.id) map.set(r.id, r);
          for (const r of loc ?? []) if (r?.id) map.set(r.id, r);
          return Array.from(map.values());
        };
        setDb((prev) => {
          const nextDb: DatabaseState = {
            sites: mergeRows(prev.sites, hydrated.db.sites),
            productions: mergeRows(prev.productions, hydrated.db.productions),
            organisations: mergeRows(
              prev.organisations,
              hydrated.db.organisations ?? []
            ),
            pertes: mergeRows(prev.pertes, hydrated.db.pertes ?? []),
            prix: mergeRows(prev.prix, hydrated.db.prix ?? []),
            formations: mergeRows(prev.formations, hydrated.db.formations ?? []),
            alertes: prev.alertes,
            journal: mergeRows(prev.journal, hydrated.db.journal ?? []),
            dictionnaire:
              prev.dictionnaire.length > 0
                ? prev.dictionnaire
                : hydrated.db.dictionnaire ?? prev.dictionnaire,
          };
          return {
            ...nextDb,
            alertes: syncAutoAlerts(
              nextDb,
              hydrated.dataSettings ?? dataSettings
            ),
          };
        });
      }
      if (hydrated.isDemoData === false) {
        setIsDemoData(false);
      }
      if (Array.isArray(hydrated.notes) && hydrated.notes.length > 0) {
        setNotes((prev) => {
          const map = new Map(hydrated.notes.map((n) => [n.id, n]));
          for (const n of prev) map.set(n.id, n);
          return Array.from(map.values());
        });
      }
      if (Array.isArray(hydrated.attachments) && hydrated.attachments.length > 0) {
        setAttachments((prev) => {
          const map = new Map(hydrated.attachments.map((a) => [a.id, a]));
          for (const a of prev) map.set(a.id, a);
          return Array.from(map.values());
        });
      }
      if (Array.isArray(hydrated.koboForms) && hydrated.koboForms.length > 0) {
        setKoboForms((prev) => {
          const map = new Map<string, KoboImportedForm>();
          for (const f of hydrated.koboForms) if (f?.id) map.set(f.id, f);
          for (const f of prev) {
            if (!f?.id) continue;
            const rem = map.get(f.id);
            if (!rem) {
              map.set(f.id, f);
            } else {
              const subMap = new Map(rem.submissions.map((s) => [s.id, s]));
              for (const s of f.submissions) subMap.set(s.id, s);
              map.set(f.id, {
                ...rem,
                ...f,
                submissions: Array.from(subMap.values()),
              });
            }
          }
          return Array.from(map.values());
        });
      }
      if (
        Array.isArray(hydrated.collectionBatches) &&
        hydrated.collectionBatches.length > 0
      ) {
        setCollectionBatches((prev) => {
          const map = new Map(hydrated.collectionBatches.map((b) => [b.id, b]));
          for (const b of prev) map.set(b.id, b);
          return Array.from(map.values());
        });
      }
    };

    void syncFromStorageAndCloud();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void syncFromStorageAndCloud();
      }
    };
    window.addEventListener('focus', handleVisibility);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      active = false;
      window.removeEventListener('focus', handleVisibility);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  const scopedDb = useMemo(
    () => (session ? filterDatabaseForSession(db, session) : db),
    [db, session]
  );

  const scopedKoboForms = useMemo(
    () =>
      session
        ? filterKoboFormsForSession(linkedKoboForms, session)
        : linkedKoboForms,
    [linkedKoboForms, session]
  );

  const scopedBatches = useMemo(
    () =>
      session
        ? filterBatchesForSession(collectionBatches, session)
        : collectionBatches,
    [collectionBatches, session]
  );

  const actorLabel = session?.displayName || 'Analyste de données';

  const handleSignIn = (nextSession: AppUserSession) => {
    saveStoredSession(nextSession);
    setSession(nextSession);
    setActiveView('home');
    setDetailTarget(null);
    setDetailFocus(null);
    setPreviewTarget(null);
    notify(
      nextSession.role === 'directeur_projet'
        ? 'Connecté en tant que Directeur de projet.'
        : `Connecté sur la zone ${nextSession.assignedSiteName} (${nextSession.displayName}).`
    );
  };

  const handleSignOut = () => {
    saveStoredSession(null);
    setSession(null);
    setDetailTarget(null);
    setDetailFocus(null);
    setPreviewTarget(null);
    setActiveView('home');
  };

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  const openAlertsCount = useMemo(
    () => scopedDb.alertes.filter((a) => a.etat !== 'Résolue').length,
    [scopedDb.alertes]
  );

  const pendingBatchesCount = useMemo(
    () => scopedBatches.filter((b) => b.status === 'a_valider').length,
    [scopedBatches]
  );

  const handleGoHome = () => {
    setActiveView('home');
    setDetailTarget(null);
    setDetailFocus(null);
    setPreviewTarget(null);
  };

  const handleOpenAnalytics = () => {
    setActiveView('analytics');
    setDetailTarget(null);
    setDetailFocus(null);
    setPreviewTarget(null);
  };

  const handleOpenCollection = () => {
    setActiveView('collection');
    setDetailTarget(null);
    setDetailFocus(null);
    setPreviewTarget(null);
  };

  const handleOpenKobo = () => {
    setActiveView('kobo');
    setDetailTarget(null);
    setDetailFocus(null);
    setPreviewTarget(null);
  };

  const handleOpenKoboResults = () => {
    setActiveView('kobo_results');
    setDetailTarget(null);
    setDetailFocus(null);
    setPreviewTarget(null);
  };

  const handleSelectTable = (table: TableKey) => {
    setActiveView('database');
    setActiveTable(table);
    setDetailTarget(null);
    setDetailFocus(null);
    setPreviewTarget(null);
  };

  const handleOpenDetail = (
    table: TableKey,
    recordId: string,
    focus?: DetailFocusContext
  ) => {
    setActiveView('database');
    setActiveTable(table);
    setDetailTarget({ table, recordId });
    setDetailFocus(focus ?? null);
    setPreviewTarget(null);
  };

  const handleTogglePin = (table: TableKey) => {
    setPinnedTables((prev) =>
      prev.includes(table) ? prev.filter((k) => k !== table) : [...prev, table]
    );
  };

  const handleCreateRecord = (table: TableKey, record: AnyRecord) => {
    if (table === 'sites' && !session?.permissions.canManageSites) {
      notify('La création de sites pilotes est réservée au Directeur de projet.');
      return;
    }
    setDb((prev) => {
      let nextDb: DatabaseState = {
        ...prev,
        [table]: [record, ...(prev[table] as AnyRecord[])],
      };
      const { siteId, siteNom } = extractRecordSite(nextDb, table, record);
      if (siteId) {
        nextDb = touchSiteDateMaj(nextDb, siteId);
      }
      if (table !== 'journal') {
        const jRow: JournalRecord = {
          id: `jrn-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          table,
          ligne: getRecordCode(table, record),
          record_id: record.id,
          site_id: siteId,
          site_nom: siteNom,
          champ: 'Création',
          ancienne_valeur: '—',
          nouvelle_valeur: getRecordCode(table, record),
          motif: `Nouvel enregistrement ajouté dans ${TABLE_META[table].label}.`,
          auteur: actorLabel,
          date: nowStamp(),
        };
        nextDb = { ...nextDb, journal: [jRow, ...nextDb.journal] };
      }
      if (table !== 'alertes') {
        nextDb = { ...nextDb, alertes: syncAutoAlerts(nextDb, dataSettings) };
      }
      return nextDb;
    });
    notify(`${TABLE_META[table].singular} ajouté(e).`);
  };

  const handleUpdateField = (payload: {
    table: TableKey;
    recordId: string;
    field: string;
    newValue: unknown;
    motif: string;
  }) => {
    setDb((prev) => {
      const existing = (prev[payload.table] as AnyRecord[]).find(
        (r) => r.id === payload.recordId
      );
      if (!existing) return prev;

      const oldRaw = (existing as unknown as Record<string, unknown>)[
        payload.field
      ];
      const formatVal = (v: unknown): string => {
        if (Array.isArray(v)) return v.join(', ');
        if (v && typeof v === 'object') {
          const entries = Object.entries(v as Record<string, unknown>)
            .filter(([, val]) => val !== '' && val != null)
            .map(([k, val]) => `${k}: ${String(val)}`);
          return entries.length > 0 ? entries.join(' · ') : '—';
        }
        return String(v ?? '—');
      };
      const oldStr = formatVal(oldRaw);
      const newStr = formatVal(payload.newValue);

      const updatedRecord = {
        ...existing,
        [payload.field]: payload.newValue,
      } as AnyRecord;

      const nextRows = (prev[payload.table] as AnyRecord[]).map((r) =>
        r.id === payload.recordId ? updatedRecord : r
      );

      let nextDb: DatabaseState = {
        ...prev,
        [payload.table]: nextRows,
      };

      // Cascade site rename across all linked modules so names never drift
      if (payload.table === 'sites' && payload.field === 'nom') {
        nextDb = cascadeSiteRename(
          nextDb,
          payload.recordId,
          String(payload.newValue ?? '')
        );
      }

      const { siteId, siteNom } = extractRecordSite(
        nextDb,
        payload.table,
        updatedRecord
      );
      if (siteId && payload.table !== 'alertes') {
        nextDb = touchSiteDateMaj(nextDb, siteId);
      }

      if (payload.table !== 'journal') {
        const journalEntry: JournalRecord = {
          id: `jrn-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          table: payload.table,
          ligne: getRecordCode(payload.table, updatedRecord),
          record_id: payload.recordId,
          site_id: siteId,
          site_nom: siteNom,
          champ: payload.field,
          ancienne_valeur: oldStr,
          nouvelle_valeur: newStr,
          motif: payload.motif,
          auteur: 'Analyste de données',
          date: nowStamp(),
        };
        nextDb = { ...nextDb, journal: [journalEntry, ...nextDb.journal] };
      }

      if (payload.table !== 'alertes') {
        nextDb = { ...nextDb, alertes: syncAutoAlerts(nextDb, dataSettings) };
      }

      return nextDb;
    });
    notify(`Champ « ${payload.field} » mis à jour.`);
  };

  const executeDeleteRecords = (table: TableKey, ids: string[]) => {
    if (!session?.permissions.canDeleteRecords) {
      setConfirmState(null);
      notify('La suppression d’enregistrements est réservée au Directeur de projet.');
      return;
    }
    const targets = (db[table] as AnyRecord[]).filter((r) =>
      ids.includes(r.id)
    );
    const linkedRemovedCount =
      table === 'sites' ? countSiteLinkedRecords(db, ids) : 0;

    setDb((prev) => {
      let nextDb: DatabaseState =
        table === 'sites'
          ? cascadeSiteDelete(prev, ids)
          : {
              ...prev,
              [table]: (prev[table] as AnyRecord[]).filter(
                (r) => !ids.includes(r.id)
              ),
            };

      if (table !== 'journal' && targets.length > 0) {
        const firstSite = extractRecordSite(prev, table, targets[0]);
        const jRow: JournalRecord = {
          id: `jrn-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          table,
          ligne: targets.map((t) => getRecordCode(table, t)).join(', '),
          site_id: targets.length === 1 ? firstSite.siteId : undefined,
          site_nom: targets.length === 1 ? firstSite.siteNom : undefined,
          champ: 'Suppression',
          ancienne_valeur: `${targets.length} ligne(s)`,
          nouvelle_valeur:
            linkedRemovedCount > 0
              ? `(supprimé + ${linkedRemovedCount} lié(s))`
              : '(supprimé)',
          motif:
            linkedRemovedCount > 0
              ? `Suppression en cascade depuis ${TABLE_META[table].label} (${linkedRemovedCount} enregistrement(s) lié(s) nettoyé(s)).`
              : 'Suppression depuis la base de données.',
          auteur: 'Analyste de données',
          date: nowStamp(),
        };
        nextDb = { ...nextDb, journal: [jRow, ...nextDb.journal] };
      }

      nextDb = { ...nextDb, alertes: syncAutoAlerts(nextDb, dataSettings) };
      return nextDb;
    });

    setNotes((prev) =>
      prev.filter((n) => !(n.table === table && ids.includes(n.recordId)))
    );
    setAttachments((prev) =>
      prev.filter((a) => !(a.table === table && ids.includes(a.recordId)))
    );

    if (detailTarget) {
      const targetDeletedDirectly =
        detailTarget.table === table && ids.includes(detailTarget.recordId);
      const targetBelongedToDeletedSite =
        table === 'sites' &&
        ids.includes(
          resolveRecordZone(db, detailTarget.table, detailTarget.recordId)
            .siteId ?? ''
        );
      if (targetDeletedDirectly || targetBelongedToDeletedSite) {
        setDetailTarget(null);
        setDetailFocus(null);
      }
    }
    setConfirmState(null);
    notify(
      linkedRemovedCount > 0
        ? `${ids.length} site(s) et ${linkedRemovedCount} enregistrement(s) lié(s) supprimé(s).`
        : `${ids.length} enregistrement(s) supprimé(s).`
    );
  };

  const handleImportRecords = (
    table: TableKey,
    imported: Record<string, unknown>[]
  ) => {
    const defaultSiteId = session?.assignedSiteId ?? undefined;
    const defaultSiteName = session?.assignedSiteName ?? undefined;
    const stamped = imported.map((r, i) => {
      const existingSiteId =
        typeof r.site_id === 'string' && r.site_id.trim()
          ? r.site_id.trim()
          : undefined;
      return {
        ...r,
        ...(table !== 'sites' &&
        table !== 'dictionnaire' &&
        !existingSiteId &&
        defaultSiteId
          ? {
              site_id: defaultSiteId,
              ...(defaultSiteName && !r.site_nom ? { site_nom: defaultSiteName } : {}),
            }
          : {}),
        id: `${table}-imp-${Date.now()}-${i}`,
      };
    }) as unknown as AnyRecord[];

    setDb((prev) => {
      let nextDb: DatabaseState = {
        ...prev,
        [table]: [...stamped, ...(prev[table] as AnyRecord[])],
      };

      const touchedSites = new Set<string>();
      for (const rec of stamped) {
        const { siteId } = extractRecordSite(nextDb, table, rec);
        if (siteId) touchedSites.add(siteId);
      }
      touchedSites.forEach((sId) => {
        nextDb = touchSiteDateMaj(nextDb, sId);
      });

      const jRow: JournalRecord = {
        id: `jrn-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        table,
        ligne: `IMPORT (${stamped.length})`,
        site_id: defaultSiteId,
        site_nom: defaultSiteName,
        champ: 'Import fichier',
        ancienne_valeur: '—',
        nouvelle_valeur: `+${stamped.length} lignes`,
        motif: `Importation dans ${TABLE_META[table].label}.`,
        auteur: actorLabel,
        date: nowStamp(),
      };
      nextDb = {
        ...nextDb,
        journal: [jRow, ...nextDb.journal],
        alertes: syncAutoAlerts(nextDb, dataSettings),
      };
      return nextDb;
    });
    notify(
      `${stamped.length} ligne(s) importée(s) et enregistrée(s) dans ${TABLE_META[table].label}.`
    );
  };

  const integrateRowsIntoDb = (
    batch: Pick<
      CollectionBatch,
      'code' | 'channel' | 'module' | 'zoneName' | 'siteId' | 'submittedBy' | 'sourceName'
    >,
    rowsToInsert: AnyRecord[]
  ) => {
    if (rowsToInsert.length === 0) return;
    const table = batch.module;
    const stamped = rowsToInsert.map((r, i) => ({
      ...r,
      id: `${table}-col-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
    })) as AnyRecord[];

    setDb((prev) => {
      let nextDb: DatabaseState = {
        ...prev,
        [table]: [...stamped, ...(prev[table] as AnyRecord[])],
      };

      const touchedSites = new Set<string>();
      for (const rec of stamped) {
        const { siteId } = extractRecordSite(nextDb, table, rec);
        if (siteId) touchedSites.add(siteId);
      }
      touchedSites.forEach((sId) => {
        nextDb = touchSiteDateMaj(nextDb, sId);
      });

      const firstSite = extractRecordSite(nextDb, table, stamped[0]);
      const jRow: JournalRecord = {
        id: `jrn-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        table,
        ligne: batch.code,
        record_id: stamped.length === 1 ? stamped[0].id : undefined,
        site_id:
          touchedSites.size === 1 ? firstSite.siteId : batch.siteId,
        site_nom:
          touchedSites.size === 1
            ? firstSite.siteNom
            : batch.zoneName && batch.zoneName !== 'Multi-zones'
              ? batch.zoneName
              : undefined,
        champ:
          batch.channel === 'import_responsable'
            ? 'Import responsable'
            : 'Enquête terrain',
        ancienne_valeur: '—',
        nouvelle_valeur: `+${stamped.length} ligne(s)`,
        motif: `Lot ${batch.code} validé (${batch.sourceName}) vers ${TABLE_META[table].label}.`,
        auteur: batch.submittedBy || 'Analyste de données',
        date: nowStamp(),
      };

      nextDb = {
        ...nextDb,
        journal: [jRow, ...nextDb.journal],
      };
      nextDb = {
        ...nextDb,
        alertes: syncAutoAlerts(nextDb, dataSettings),
      };
      return nextDb;
    });
  };

  const handleSubmitBatch = (
    payload: Omit<CollectionBatch, 'id' | 'code' | 'submittedAt' | 'status'>,
    integrateImmediately = false
  ) => {
    const nextNum = collectionBatches.length + 1;
    const code = `COL-${new Date().getFullYear()}-${String(nextNum).padStart(2, '0')}`;
    const stampedAt = nowStamp();
    const errorIndices = new Set(
      payload.issues
        .filter((iss) => iss.severity === 'error')
        .map((iss) => iss.rowIndex)
    );
    const allowDirect = Boolean(session?.permissions.canValidateBatches);
    const canCommitNow =
      allowDirect &&
      integrateImmediately &&
      errorIndices.size === 0 &&
      payload.rows.length > 0;

    const created: CollectionBatch = {
      ...payload,
      submittedBy: payload.submittedBy || actorLabel,
      siteId: payload.siteId ?? session?.assignedSiteId ?? undefined,
      zoneName:
        payload.zoneName ||
        session?.assignedSiteName ||
        'Multi-zones',
      id: `col-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      code,
      submittedAt: stampedAt,
      initialRowCount: payload.initialRowCount ?? payload.rows.length,
      status: canCommitNow ? 'valide' : 'a_valider',
      validatedAt: canCommitNow ? stampedAt : undefined,
      validatedBy: canCommitNow ? actorLabel : undefined,
    };

    if (canCommitNow) {
      integrateRowsIntoDb(created, created.rows);
      setCollectionBatches((prev) => [created, ...prev]);
      notify(
        `Lot ${code} intégré directement (${created.rows.length} ligne(s) dans ${TABLE_META[created.module].label}) et archivé dans l’historique.`
      );
      return;
    }

    setCollectionBatches((prev) => [created, ...prev]);
    notify(
      `Lot ${code} envoyé dans le sas de validation (${created.rows.length} ligne(s)).`
    );
  };

  const handleValidateBatch = (batchId: string, validOnly = false) => {
    if (!session?.permissions.canValidateBatches) {
      notify('La validation des lots est réservée au Directeur de projet.');
      return;
    }
    const target = collectionBatches.find((b) => b.id === batchId);
    if (!target || target.status !== 'a_valider') return;

    const errorRowSet = new Set(
      target.issues
        .filter((i) => i.severity === 'error')
        .map((i) => i.rowIndex)
    );
    if (!validOnly && errorRowSet.size > 0) {
      notify(
        'Ce lot contient des erreurs bloquantes : corrigez-les ou intégrez uniquement les lignes valides.'
      );
      return;
    }

    const acceptedRows = validOnly
      ? target.rows.filter((_, idx) => !errorRowSet.has(idx))
      : target.rows;
    const acceptedRawCells = target.rawCells
      ? validOnly
        ? target.rawCells.filter((_, idx) => !errorRowSet.has(idx))
        : target.rawCells
      : undefined;

    if (acceptedRows.length === 0) {
      notify('Aucune ligne valide à intégrer dans ce lot.');
      return;
    }

    integrateRowsIntoDb(target, acceptedRows);
    const remainingIssues = validateCollectionRecords(
      target.module as CollectibleModule,
      acceptedRows,
      db,
      dataSettings,
      acceptedRawCells
    );

    setCollectionBatches((prev) =>
      prev.map((b) =>
        b.id === batchId
          ? {
              ...b,
              status: 'valide',
              validatedAt: nowStamp(),
              validatedBy: 'Analyste de données',
              rows: acceptedRows,
              rawCells: acceptedRawCells,
              issues: remainingIssues,
            }
          : b
      )
    );
    notify(
      `Lot ${target.code} validé : ${acceptedRows.length} ligne(s) intégrée(s) et archivée(s) dans l’historique.`
    );
  };

  const handleRejectBatch = (batchId: string, reason: string) => {
    if (!session?.permissions.canValidateBatches) {
      notify('Le rejet des lots est réservé au Directeur de projet.');
      return;
    }
    const target = collectionBatches.find((b) => b.id === batchId);
    if (!target) return;
    setCollectionBatches((prev) =>
      prev.map((b) =>
        b.id === batchId
          ? {
              ...b,
              status: 'rejete',
              rejectedReason:
                reason.trim() || 'Lot refusé lors du contrôle qualité.',
            }
          : b
      )
    );
    notify(`Lot ${target.code} marqué comme refusé et archivé.`);
  };

  const handleRemoveBatchRow = (batchId: string, rowIndex: number) => {
    setCollectionBatches((prev) =>
      prev.map((b) => {
        if (b.id !== batchId || b.status !== 'a_valider') return b;
        const nextRows = b.rows.filter((_, idx) => idx !== rowIndex);
        const nextRawCells = b.rawCells?.filter((_, idx) => idx !== rowIndex);
        const nextIssues = validateCollectionRecords(
          b.module as CollectibleModule,
          nextRows,
          db,
          dataSettings,
          nextRawCells
        );
        return {
          ...b,
          rows: nextRows,
          rawCells: nextRawCells,
          issues: nextIssues,
        };
      })
    );
    notify('Ligne supprimée du lot.');
  };

  const handleRemoveBatchDuplicates = (batchId: string) => {
    const target = collectionBatches.find((b) => b.id === batchId);
    if (!target || target.status !== 'a_valider') return;
    const dupSet = new Set(getDuplicateRowIndices(target.issues));
    if (dupSet.size === 0) return;

    setCollectionBatches((prev) =>
      prev.map((b) => {
        if (b.id !== batchId || b.status !== 'a_valider') return b;
        const nextRows = b.rows.filter((_, idx) => !dupSet.has(idx));
        const nextRawCells = b.rawCells?.filter((_, idx) => !dupSet.has(idx));
        const nextIssues = validateCollectionRecords(
          b.module as CollectibleModule,
          nextRows,
          db,
          dataSettings,
          nextRawCells
        );
        return {
          ...b,
          rows: nextRows,
          rawCells: nextRawCells,
          issues: nextIssues,
        };
      })
    );
    notify(`${dupSet.size} doublon(s) supprimé(s) du lot ${target.code}.`);
  };

  const handleUpdateBatchCell = (
    batchId: string,
    rowIndex: number,
    fieldKey: string,
    value: string
  ) => {
    setCollectionBatches((prev) =>
      prev.map((b) => {
        if (b.id !== batchId || b.status !== 'a_valider') return b;
        const baseRawCells = b.rawCells ?? b.rows.map(() => ({}));
        const { nextRow, nextRawCellMap } = applyValidationCellEdit(
          b.module as CollectibleModule,
          b.rows[rowIndex],
          baseRawCells[rowIndex],
          fieldKey,
          value,
          db,
          dataSettings
        );
        const nextRows = b.rows.map((r, i) => (i === rowIndex ? nextRow : r));
        const nextRawCells = baseRawCells.map((rc, i) =>
          i === rowIndex ? nextRawCellMap : rc
        );
        const nextIssues = validateCollectionRecords(
          b.module as CollectibleModule,
          nextRows,
          db,
          dataSettings,
          nextRawCells
        );
        return {
          ...b,
          rows: nextRows,
          rawCells: nextRawCells,
          issues: nextIssues,
        };
      })
    );
  };

  const handleAutoFixBatchVolumes = (batchId: string) => {
    setCollectionBatches((prev) =>
      prev.map((b) => {
        if (
          b.id !== batchId ||
          b.module !== 'productions' ||
          b.status !== 'a_valider'
        ) {
          return b;
        }
        const nextRows: AnyRecord[] = b.rows.map((row) => {
          const prod = row as DatabaseState['productions'][number];
          const sup = Number(prod.superficie ?? 0);
          const rend = Number(prod.rendement ?? 0);
          if (sup > 0 && rend > 0) {
            return {
              ...prod,
              volume: Number((sup * rend).toFixed(1)),
            };
          }
          return row;
        });
        const nextIssues = validateCollectionRecords(
          'productions',
          nextRows,
          db,
          dataSettings,
          b.rawCells
        );
        return { ...b, rows: nextRows, issues: nextIssues };
      })
    );
    notify('Volumes réalignés automatiquement sur Superficie × Rendement.');
  };

  const handleScanAlerts = () => {
    const synced = syncAutoAlerts(db, dataSettings);
    const prevOpen = db.alertes.filter((a) => a.etat !== 'Résolue').length;
    const nextOpen = synced.filter((a) => a.etat !== 'Résolue').length;
    const prevIds = new Set(db.alertes.map((a) => a.id));
    const addedCount = synced.filter((a) => !prevIds.has(a.id)).length;
    const resolvedDelta = Math.max(0, prevOpen - nextOpen);

    setDb((prev) => ({
      ...prev,
      alertes: syncAutoAlerts(prev, dataSettings),
    }));

    if (addedCount > 0) {
      notify(`${addedCount} nouvelle(s) anomalie(s) détectée(s).`);
    } else if (resolvedDelta > 0) {
      notify(`${resolvedDelta} alerte(s) obsolète(s) nettoyée(s).`);
    } else {
      notify(
        `Contrôle terminé : ${nextOpen} point(s) actif(s), aucune nouvelle anomalie.`
      );
    }
  };

  const handleAddNote = (table: TableKey, recordId: string, content: string) => {
    const created: RecordNote = {
      id: `note-${Date.now()}`,
      table,
      recordId,
      author: 'Analyste de données',
      date: nowStamp(),
      content,
    };
    setNotes((prev) => [created, ...prev]);
    notify('Note consignée.');
  };

  const handleAddAttachment = (att: Omit<RecordAttachment, 'id'>) => {
    setAttachments((prev) => [
      { ...att, id: `att-${Date.now()}` },
      ...prev,
    ]);
    notify(`Pièce jointe « ${att.name} » ajoutée.`);
  };

  const handleAddSitePhoto = (siteId: string, photo: Omit<SitePhoto, 'id'>) => {
    const created: SitePhoto = { ...photo, id: `ph-${Date.now()}` };
    setDb((prev) => {
      const targetSite = prev.sites.find((s) => s.id === siteId);
      let nextDb: DatabaseState = {
        ...prev,
        sites: prev.sites.map((s) =>
          s.id === siteId ? { ...s, photos: [created, ...s.photos] } : s
        ),
      };
      nextDb = touchSiteDateMaj(nextDb, siteId);
      if (targetSite) {
        const jRow: JournalRecord = {
          id: `jrn-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          table: 'sites',
          ligne: targetSite.code,
          record_id: siteId,
          site_id: siteId,
          site_nom: targetSite.nom,
          champ: 'photos',
          ancienne_valeur: `${targetSite.photos.length} photo(s)`,
          nouvelle_valeur: `${targetSite.photos.length + 1} photo(s) · ${photo.caption}`,
          motif: `Nouvelle photo terrain ajoutée pour ${targetSite.nom}.`,
          auteur: 'Analyste de données',
          date: nowStamp(),
        };
        nextDb = { ...nextDb, journal: [jRow, ...nextDb.journal] };
      }
      return nextDb;
    });
    notify('Photo ajoutée à la galerie du site.');
  };

  const handleCreateAlertForRecord = (
    table: TableKey,
    recordId: string,
    ligne: string,
    siteId?: string
  ) => {
    const alerte: AlerteRecord = {
      id: `al-${Date.now()}`,
      code: `ALR-${String(db.alertes.length + 1).padStart(2, '0')}`,
      table,
      ligne,
      record_id: recordId,
      site_id: siteId,
      type: 'Cohérence',
      severite: 'Majeure',
      message: `Vérification demandée sur ${TABLE_META[table].label} (${ligne}).`,
      etat: 'Ouverte',
      date: new Date().toISOString().slice(0, 10),
      responsable: 'Analyste de données',
    };
    setDb((prev) => ({
      ...prev,
      alertes: [alerte, ...prev.alertes],
    }));
    notify(`Alerte ${alerte.code} créée pour ${ligne}.`);
  };

  const handleStartBlank = () => {
    setDb({
      sites: INITIAL_DATABASE.sites,
      productions: [],
      organisations: [],
      pertes: [],
      prix: [],
      formations: [],
      alertes: [],
      journal: [],
      dictionnaire: INITIAL_DATABASE.dictionnaire,
    });
    setNotes([]);
    setAttachments([]);
    setCollectionBatches([]);
    setIsDemoData(false);
    setDetailTarget(null);
    setDetailFocus(null);
    setConfirmState(null);
    notify('Base vierge prête (4 sites pilotes et dictionnaire conservés).');
  };

  const handleResetDemo = () => {
    workspaceRepository.clear();
    setDb(INITIAL_DATABASE);
    setNotes(INITIAL_NOTES);
    setAttachments(INITIAL_ATTACHMENTS);
    setSavedViews(DEFAULT_SAVED_VIEWS);
    setPinnedTables(INITIAL_PINNED_TABLES);
    setDataSettings(DEFAULT_DATA_SETTINGS);
    setCollectionBatches(INITIAL_COLLECTION_BATCHES);
    setIsDemoData(true);
    setDetailTarget(null);
    setDetailFocus(null);
    setConfirmState(null);
    notify('Jeu de données initial restauré.');
  };

  const handleOpenSettings = () => {
    if (!session?.permissions.canAccessSettings) {
      notify('Les paramètres globaux sont réservés au Directeur de projet.');
      return;
    }
    setActiveView('settings');
    setDetailTarget(null);
    setDetailFocus(null);
    setPreviewTarget(null);
  };

  const handleUpdateSettings = (next: DataSettings, toastMsg?: string) => {
    setDataSettings(next);
    setDb((prev) => ({
      ...prev,
      alertes: syncAutoAlerts(prev, next),
    }));
    if (toastMsg) notify(toastMsg);
  };

  const handleAddRule = (rule: DictionnaireRecord) => {
    setDb((prev) => ({
      ...prev,
      dictionnaire: [rule, ...prev.dictionnaire],
    }));
    notify(`Règle « ${rule.champ} » ajoutée au guide de saisie.`);
  };

  const totalKoboSubmissions = useMemo(
    () => scopedKoboForms.reduce((acc, f) => acc + f.submissions.length, 0),
    [scopedKoboForms]
  );

  const currentPageTitle = detailTarget
    ? TABLE_META[detailTarget.table].singular
    : activeView === 'home'
      ? 'Tableau de bord'
      : activeView === 'analytics'
        ? 'Analyse & KPIs'
        : activeView === 'kobo'
          ? 'Enquêtes terrain'
          : activeView === 'kobo_results'
            ? 'Résultats d’enquêtes'
            : activeView === 'collection'
              ? 'Sas & Imports'
              : activeView === 'settings'
                ? 'Paramètres'
                : TABLE_META[activeTable].label;

  if (!session) {
    return (
      <MotionConfig reducedMotion="user">
        <LoginView sites={db.sites} onSignIn={handleSignIn} />
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-dvh md:h-dvh flex-col md:flex-row overflow-x-hidden md:overflow-hidden bg-[#F7F9FA] dark:bg-[#0F1412] text-[#2A3136] dark:text-[#E6ECE8] transition-colors duration-150">
        {/* Full-Height Left Sidebar (Desktop) + Mobile Drawer & Bottom Nav */}
        <NavRailFlyout
          activeView={activeView}
          activeTable={activeTable}
          mobileOpen={mobileNavOpen}
          pinnedTables={pinnedTables}
          pendingBatchesCount={pendingBatchesCount}
          koboFormsCount={scopedKoboForms.length}
          koboSubmissionsCount={totalKoboSubmissions}
          openAlertsCount={openAlertsCount}
          session={session}
          db={scopedDb}
          canAccessSettings={session.permissions.canAccessSettings}
          onCloseMobile={() => setMobileNavOpen(false)}
          onSelectHome={handleGoHome}
          onSelectAnalytics={handleOpenAnalytics}
          onSelectCollection={handleOpenCollection}
          onSelectKobo={handleOpenKobo}
          onSelectKoboResults={handleOpenKoboResults}
          onSelectSettings={handleOpenSettings}
          onSelectTable={handleSelectTable}
          onTogglePin={handleTogglePin}
          onOpenAlertsDrawer={() => setAlertsDrawerOpen(true)}
          onOpenCompletenessDrawer={() => setCompletenessDrawerOpen(true)}
          onSignOut={handleSignOut}
          onQuickCreate={(t) =>
            setCreateModal({
              open: true,
              table: t,
              presetSiteId: session.assignedSiteId ?? undefined,
            })
          }
        />

        {/* Right Workspace Column: Contextual Top Bar + Active Viewport */}
        <div className="flex flex-1 min-w-0 min-h-0 flex-col md:overflow-hidden">
          <TopUtilityBar
            db={scopedDb}
            isDemoData={isDemoData}
            openAlertsCount={openAlertsCount}
            currentPageTitle={currentPageTitle}
            session={session}
            theme={theme}
            onToggleTheme={() =>
              setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))
            }
            onSignOut={handleSignOut}
            onSelectRecord={handleOpenDetail}
            onSelectTable={handleSelectTable}
            onQuickCreate={(t) =>
              setCreateModal({
                open: true,
                table: t,
                presetSiteId: session.assignedSiteId ?? undefined,
              })
            }
            onOpenAlertsDrawer={() => setAlertsDrawerOpen(true)}
            onOpenActivityDrawer={() => {
              setActivityDrawerMode('recent');
              setActivityDrawerOpen(true);
            }}
            onExportAll={() => {
              exportFullDatabaseXlsx(scopedDb);
              notify('Classeur AgriStock téléchargé.');
            }}
            onRequestBlank={() => {
              if (!session.permissions.canResetDatabase) {
                notify('Action réservée au Directeur de projet.');
                return;
              }
              setConfirmState({ kind: 'blank' });
            }}
            onRequestResetDemo={() => {
              if (!session.permissions.canResetDatabase) {
                notify('Action réservée au Directeur de projet.');
                return;
              }
              setConfirmState({ kind: 'demo' });
            }}
            onToggleMobileNav={() => setMobileNavOpen((o) => !o)}
            onGoHome={handleGoHome}
          />

          <main className="flex flex-1 min-w-0 min-h-0 flex-col bg-[#F7F9FA] dark:bg-[#0F1412] p-0 pb-[68px] sm:p-2 sm:pb-[74px] md:p-3 md:pb-3 md:overflow-hidden">
            {detailTarget ? (
              <RecordDetailView
                table={detailTarget.table}
                recordId={detailTarget.recordId}
                db={scopedDb}
                settings={dataSettings}
                focusContext={detailFocus}
                onDismissFocus={() => setDetailFocus(null)}
                notes={notes}
                attachments={attachments}
                onBack={() => {
                  setDetailTarget(null);
                  setDetailFocus(null);
                }}
                onNavigateRecord={handleOpenDetail}
                onUpdateField={handleUpdateField}
                onDeleteRecord={(t, id) => {
                  if (!session.permissions.canDeleteRecords) {
                    notify('La suppression est réservée au Directeur de projet.');
                    return;
                  }
                  setConfirmState({ kind: 'delete', table: t, ids: [id] });
                }}
                onAddNote={handleAddNote}
                onAddAttachment={handleAddAttachment}
                onRemoveAttachment={(id) => {
                  setAttachments((prev) => prev.filter((a) => a.id !== id));
                  notify('Pièce jointe retirée.');
                }}
                onAddSitePhoto={handleAddSitePhoto}
                onOpenCreateLinked={(targetTable, preset) =>
                  setCreateModal({
                    open: true,
                    table: targetTable,
                    presetSiteId:
                      preset.siteId ?? session.assignedSiteId ?? undefined,
                  })
                }
                onCreateAlertForRecord={handleCreateAlertForRecord}
                onNotify={notify}
              />
            ) : activeView === 'home' ? (
              <HomeView
                db={scopedDb}
                onOpenSite={(siteId) => handleOpenDetail('sites', siteId)}
                onOpenCompletenessDrawer={() => setCompletenessDrawerOpen(true)}
                onOpenAlertsDrawer={() => setAlertsDrawerOpen(true)}
                onOpenActivityDrawer={(mode) => {
                  setActivityDrawerMode(mode ?? 'recent');
                  setActivityDrawerOpen(true);
                }}
              />
            ) : activeView === 'analytics' ? (
              <AnalyticsKpiView
                db={scopedDb}
                settings={dataSettings}
                onOpenTable={handleSelectTable}
                onOpenSite={(siteId) => handleOpenDetail('sites', siteId)}
              />
            ) : activeView === 'kobo' || activeView === 'kobo_results' ? (
              <KoboImportHub
                forms={scopedKoboForms}
                db={scopedDb}
                dataSettings={dataSettings}
                initialMode={activeView === 'kobo_results' ? 'data' : 'library'}
                canManageForms={session.permissions.canManageKoboForms}
                onRegisterForm={(form) =>
                  setKoboForms((prev) => [form, ...prev])
                }
                onUpdateForm={(form) =>
                  setKoboForms((prev) =>
                    prev.map((f) => {
                      if (f.id !== form.id) return f;
                      if (session.permissions.scope === 'all') return form;
                      // Preserve submissions from other zones while merging updates from this zone
                      const visibleIds = new Set(
                        scopedKoboForms
                          .find((sf) => sf.id === form.id)
                          ?.submissions.map((s) => s.id) ?? []
                      );
                      const untouchedOtherZone = f.submissions.filter(
                        (s) => !visibleIds.has(s.id)
                      );
                      const stampedIncoming = form.submissions.map((s) => ({
                        ...s,
                        submittedBy: s.submittedBy || actorLabel,
                        linkedSiteId:
                          s.linkedSiteId ??
                          session.assignedSiteId ??
                          undefined,
                        linkedSiteName:
                          s.linkedSiteName ??
                          session.assignedSiteName ??
                          undefined,
                      }));
                      return {
                        ...form,
                        submissions: [...stampedIncoming, ...untouchedOtherZone],
                      };
                    })
                  )
                }
                onDeleteForm={(id) => {
                  if (!session.permissions.canManageKoboForms) {
                    notify(
                      'La suppression de formulaires est réservée au Directeur de projet.'
                    );
                    return;
                  }
                  setKoboForms((prev) => prev.filter((f) => f.id !== id));
                  notify('Formulaire supprimé.');
                }}
                onNotify={notify}
              />
            ) : activeView === 'collection' ? (
              <DataCollectionView
                db={scopedDb}
                settings={dataSettings}
                batches={scopedBatches}
                koboFormsCount={scopedKoboForms.length}
                canValidateBatches={session.permissions.canValidateBatches}
                defaultSiteId={session.assignedSiteId ?? undefined}
                defaultSubmittedBy={actorLabel}
                onSubmitBatch={handleSubmitBatch}
                onValidateBatch={handleValidateBatch}
                onRejectBatch={handleRejectBatch}
                onRemoveBatchRow={handleRemoveBatchRow}
                onRemoveBatchDuplicates={handleRemoveBatchDuplicates}
                onUpdateBatchCell={handleUpdateBatchCell}
                onAutoFixBatchVolumes={handleAutoFixBatchVolumes}
                onOpenTable={handleSelectTable}
                onOpenKobo={handleOpenKobo}
                onNotify={notify}
              />
            ) : activeView === 'settings' && session.permissions.canAccessSettings ? (
              <DataSettingsView
                db={db}
                settings={dataSettings}
                onUpdateSettings={handleUpdateSettings}
                onScanAlerts={handleScanAlerts}
                onAddRule={handleAddRule}
              />
            ) : (
              <RecordIndexView
                table={activeTable}
                db={scopedDb}
                settings={dataSettings}
                savedViews={savedViews}
                canCreate={
                  activeTable === 'sites'
                    ? session.permissions.canManageSites
                    : true
                }
                canDelete={session.permissions.canDeleteRecords}
                onSelectTable={handleSelectTable}
                onOpenDetail={handleOpenDetail}
                onOpenPreview={(t, rec) => setPreviewTarget({ table: t, record: rec })}
                onOpenCreate={(t) =>
                  setCreateModal({
                    open: true,
                    table: t,
                    presetSiteId: session.assignedSiteId ?? undefined,
                  })
                }
                onDeleteRecords={(t, ids) =>
                  setConfirmState({ kind: 'delete', table: t, ids })
                }
                onImportRecords={handleImportRecords}
                onSaveCustomView={(v) => {
                  setSavedViews((prev) => [...prev, v]);
                  notify(`Vue « ${v.label} » enregistrée.`);
                }}
                onDeleteCustomView={(vid) => {
                  setSavedViews((prev) => prev.filter((v) => v.id !== vid));
                  notify('Vue supprimée.');
                }}
                onScanAlerts={handleScanAlerts}
                onExportAll={() => {
                  exportFullDatabaseXlsx(scopedDb);
                  notify('Classeur AgriStock téléchargé.');
                }}
                onNotify={notify}
              />
            )}
          </main>
        </div>

        {/* Create Record Modal */}
        <RecordFormModal
          key={`${createModal.table}-${createModal.open}-${createModal.presetSiteId ?? ''}`}
          open={createModal.open}
          table={createModal.table}
          db={scopedDb}
          settings={dataSettings}
          presetSiteId={
            createModal.presetSiteId ?? session.assignedSiteId ?? undefined
          }
          onClose={() => setCreateModal((m) => ({ ...m, open: false }))}
          onCreate={handleCreateRecord}
        />

        {/* Quick Row Preview Slide-Over */}
        <QuickPreviewDrawer
          preview={previewTarget}
          onClose={() => setPreviewTarget(null)}
          onOpenDetail={handleOpenDetail}
        />

        {/* Native Completeness (À compléter) Slide-Over */}
        <CompletenessDrawer
          open={completenessDrawerOpen}
          db={scopedDb}
          onClose={() => setCompletenessDrawerOpen(false)}
          onOpenRecord={handleOpenDetail}
          onCreateForSite={(t, sId) => {
            setActiveView('database');
            setActiveTable(t);
            setCreateModal({
              open: true,
              table: t,
              presetSiteId: sId,
            });
          }}
          onOpenTable={handleSelectTable}
          onOpenSettings={handleOpenSettings}
        />

        {/* Native Verification (À vérifier) Slide-Over */}
        <VerificationDrawer
          open={alertsDrawerOpen}
          db={scopedDb}
          onClose={() => setAlertsDrawerOpen(false)}
          onScanAlerts={handleScanAlerts}
          onUpdateAlertStatus={(alertId, etat) =>
            handleUpdateField({
              table: 'alertes',
              recordId: alertId,
              field: 'etat',
              newValue: etat,
              motif: `Statut mis à jour : ${etat}.`,
            })
          }
          onOpenRecord={handleOpenDetail}
        />

        {/* Native Activity & Nouveautés Slide-Over */}
        <ActivityDrawer
          open={activityDrawerOpen}
          db={scopedDb}
          initialMode={activityDrawerMode}
          onClose={() => setActivityDrawerOpen(false)}
          onOpenRecord={handleOpenDetail}
        />

        {/* Confirmation Modals */}
        <ConfirmModal
          open={confirmState?.kind === 'blank'}
          title="Passer en base vierge"
          message="Les enregistrements de démonstration (productions, organisations, pertes, prix, formations, alertes et journal) seront vidés. Les 4 sites pilotes et le dictionnaire sont conservés."
          confirmLabel="Vider les données démo"
          destructive
          onConfirm={handleStartBlank}
          onCancel={() => setConfirmState(null)}
        />

        <ConfirmModal
          open={confirmState?.kind === 'demo'}
          title="Restaurer les données initiales"
          message="Toutes les modifications locales en cours seront remplacées par le jeu de données initial AgriStock."
          confirmLabel="Restaurer"
          destructive
          onConfirm={handleResetDemo}
          onCancel={() => setConfirmState(null)}
        />

        <ConfirmModal
          open={confirmState?.kind === 'delete'}
          title="Confirmer la suppression"
          message={
            confirmState?.kind === 'delete'
              ? (() => {
                  const linkedCount =
                    confirmState.table === 'sites'
                      ? countSiteLinkedRecords(db, confirmState.ids)
                      : 0;
                  if (linkedCount > 0) {
                    return `Supprimer définitivement ${confirmState.ids.length} site(s) ainsi que les ${linkedCount} enregistrement(s) lié(s) (productions, organisations, pertes, prix, formations et alertes) afin d’éviter toute donnée orpheline ? L’action sera tracée dans le journal.`;
                  }
                  return `Supprimer définitivement ${confirmState.ids.length} enregistrement(s) de la table ${TABLE_META[confirmState.table].label} ? L’action sera tracée dans le journal.`;
                })()
              : ''
          }
          confirmLabel="Supprimer"
          destructive
          onConfirm={() => {
            if (confirmState?.kind === 'delete') {
              executeDeleteRecords(confirmState.table, confirmState.ids);
            }
          }}
          onCancel={() => setConfirmState(null)}
        />

        {/* Toast Notification */}
        <AnimatePresence>
          {toast && (
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 14 }}
              transition={{ duration: 0.16 }}
              role="status"
              className="fixed bottom-16 md:bottom-4 right-3 sm:right-4 z-50 max-w-[calc(100vw-24px)] sm:max-w-md rounded-xl border border-[#3E7B42]/40 bg-[#2A3136] dark:bg-[#18201C] dark:border-[#5CA661]/40 px-4 py-2.5 text-[12.5px] font-medium text-white shadow-xl"
            >
              {toast}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
