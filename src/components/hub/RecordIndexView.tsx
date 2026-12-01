import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Download,
  Eye,
  Filter,
  LayoutGrid,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Table2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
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
  SavedViewTab,
  SiteRecord,
  TableKey,
} from '../../types/database';
import {
  COLLECTIBLE_MODULES,
  CollectibleModule,
  parseAndValidateCollectionFile,
} from '../../utils/dataCollection';
import {
  PRIMARY_TABLES,
  TABLE_META,
  TableColumnDef,
  TableFilterDef,
  exportTableCsv,
  fmtNum,
  getRecordCode,
  getRecordTitle,
  recordMatchesSearch,
} from '../../utils/tableConfig';

interface RecordIndexViewProps {
  table: TableKey;
  db: DatabaseState;
  settings: DataSettings;
  savedViews: SavedViewTab[];
  onSelectTable: (table: TableKey) => void;
  onOpenDetail: (table: TableKey, recordId: string) => void;
  onOpenPreview: (table: TableKey, record: AnyRecord) => void;
  onOpenCreate: (table: TableKey) => void;
  onDeleteRecords: (table: TableKey, ids: string[]) => void;
  onImportRecords: (table: TableKey, rows: Record<string, unknown>[]) => void;
  onSaveCustomView: (view: SavedViewTab) => void;
  onDeleteCustomView: (viewId: string) => void;
  canCreate?: boolean;
  canDelete?: boolean;
  onScanAlerts: () => void;
  onExportAll: () => void;
  onNotify: (msg: string) => void;
}

interface StatItem {
  label: string;
  value: string;
  sub: string;
}

function computeTableStats(
  table: TableKey,
  rows: AnyRecord[],
  db: DatabaseState,
  settings: DataSettings
): StatItem[] {
  switch (table) {
    case 'sites': {
      const list = rows as SiteRecord[];
      const cap = list.reduce((acc, s) => acc + (s.capacite_froid_t || 0), 0);
      const withCold = list.filter((s) => (s.capacite_froid_t || 0) > 0).length;
      const photos = list.reduce((acc, s) => acc + (s.photos?.length || 0), 0);
      return [
        { label: 'Sites recensés', value: fmtNum(list.length), sub: 'Périmètre affiché' },
        { label: 'Capacité froid', value: `${fmtNum(cap)} t`, sub: 'Stockage cumulé' },
        { label: 'Sites équipés froid', value: `${withCold} / ${list.length}`, sub: 'Chambres actives' },
        { label: 'Photos terrain', value: fmtNum(photos), sub: 'Médias indexés' },
      ];
    }
    case 'productions': {
      const list = rows as ProductionRecord[];
      const surf = list.reduce((acc, p) => acc + (p.superficie || 0), 0);
      const vol = list.reduce((acc, p) => acc + (p.volume || 0), 0);
      const avgRend = list.length ? list.reduce((acc, p) => acc + (p.rendement || 0), 0) / list.length : 0;
      return [
        { label: 'Parcelles / relevés', value: fmtNum(list.length), sub: 'Lignes filtrées' },
        { label: 'Superficie totale', value: `${fmtNum(surf, 1)} ha`, sub: 'Surfaces cultivées' },
        { label: 'Volume cumulé', value: `${fmtNum(vol, 1)} t`, sub: 'Production totale' },
        { label: 'Rendement moyen', value: `${fmtNum(avgRend, 1)} t/ha`, sub: 'Moyenne simple' },
      ];
    }
    case 'organisations': {
      const list = rows as OrganisationRecord[];
      const membres = list.reduce((acc, o) => acc + (o.membres || 0), 0);
      const femmes = list.reduce((acc, o) => acc + (o.femmes || 0), 0);
      const jeunes = list.reduce((acc, o) => acc + (o.jeunes || 0), 0);
      const pctF = membres > 0 ? (femmes / membres) * 100 : 0;
      const pctJ = membres > 0 ? (jeunes / membres) * 100 : 0;
      return [
        { label: 'Organisations', value: fmtNum(list.length), sub: 'Coopératives & GIE' },
        { label: 'Total membres', value: fmtNum(membres), sub: 'Adhérents cumulés' },
        { label: 'Femmes membres', value: `${fmtNum(pctF, 1)} %`, sub: `${fmtNum(femmes)} femmes` },
        { label: 'Jeunes membres', value: `${fmtNum(pctJ, 1)} %`, sub: `${fmtNum(jeunes)} jeunes` },
      ];
    }
    case 'pertes': {
      const list = rows as PerteRecord[];
      const crit = settings.thresholds.criticalLossPct;
      const avg = list.length ? list.reduce((acc, p) => acc + p.taux, 0) / list.length : 0;
      const critiques = list.filter((p) => p.taux > crit).length;
      const max = list.length ? Math.max(...list.map((p) => p.taux)) : 0;
      return [
        { label: 'Diagnostics pertes', value: fmtNum(list.length), sub: 'Relevés filtrés' },
        { label: 'Taux moyen observé', value: `${fmtNum(avg, 1)} %`, sub: 'Toutes cultures' },
        { label: `Cas critiques (> ${crit} %)`, value: fmtNum(critiques), sub: 'Priorité d’action' },
        { label: 'Pic de perte', value: `${fmtNum(max, 1)} %`, sub: 'Maximum relevé' },
      ];
    }
    case 'prix': {
      const list = rows as PrixRecord[];
      const avgSaison = list.length
        ? list.reduce((acc, p) => acc + p.prix_saison, 0) / list.length
        : 0;
      const avgHors = list.length
        ? list.reduce((acc, p) => acc + p.prix_hors_saison, 0) / list.length
        : 0;
      const ecart = avgSaison > 0 ? ((avgHors - avgSaison) / avgSaison) * 100 : 0;
      return [
        { label: 'Relevés de prix', value: fmtNum(list.length), sub: 'Filières suivies' },
        { label: 'Moy. bord champ saison', value: `${fmtNum(Math.round(avgSaison))} F`, sub: 'FCFA / kg' },
        { label: 'Moy. hors-saison', value: `${fmtNum(Math.round(avgHors))} F`, sub: 'FCFA / kg' },
        { label: 'Amplitude saisonnière', value: `+${fmtNum(ecart, 0)} %`, sub: 'Gain potentiel froid' },
      ];
    }
    case 'formations': {
      const list = rows as FormationRecord[];
      const eff = list.reduce((acc, f) => acc + (f.effectif || 0), 0);
      const haute = list.filter((f) => f.priorite === 'Haute').length;
      const avgF = list.length
        ? list.reduce((acc, f) => acc + (f.part_femmes_pct || 0), 0) / list.length
        : 0;
      return [
        { label: 'Modules identifiés', value: fmtNum(list.length), sub: 'Plan de formation' },
        { label: 'Bénéficiaires prévus', value: fmtNum(eff), sub: 'Effectif cumulé' },
        { label: 'Priorité haute', value: fmtNum(haute), sub: 'Sessions urgentes' },
        { label: 'Part femmes moyenne', value: `${fmtNum(avgF, 0)} %`, sub: 'Objectif inclusion' },
      ];
    }
    case 'alertes': {
      const list = rows as AlerteRecord[];
      const open = list.filter((a) => a.etat === 'Ouverte').length;
      const prog = list.filter((a) => a.etat === 'En cours').length;
      const done = list.filter((a) => a.etat === 'Résolue').length;
      return [
        { label: 'Alertes qualité', value: fmtNum(list.length), sub: 'Contrôles détectés' },
        { label: 'Ouvertes', value: fmtNum(open), sub: 'À traiter' },
        { label: 'En cours', value: fmtNum(prog), sub: 'Vérification terrain' },
        { label: 'Résolues', value: fmtNum(done), sub: 'Anomalies clôturées' },
      ];
    }
    case 'journal': {
      const list = rows as JournalRecord[];
      const tables = new Set(list.map((j) => j.table)).size;
      const auteurs = new Set(list.map((j) => j.auteur)).size;
      const latest = list.length
        ? [...list].sort((a, b) => b.date.localeCompare(a.date))[0].date
        : '—';
      return [
        { label: 'Opérations tracées', value: fmtNum(list.length), sub: 'Historique complet' },
        { label: 'Tables touchées', value: fmtNum(tables), sub: 'Modules modifiés' },
        { label: 'Contributeurs', value: fmtNum(auteurs), sub: 'Auteurs enregistrés' },
        { label: 'Dernière entrée', value: latest, sub: 'Horodatage récent' },
      ];
    }
    case 'dictionnaire': {
      const list = rows as DictionnaireRecord[];
      const tables = new Set(list.map((d) => d.table)).size;
      const req = list.filter((d) => d.obligatoire).length;
      const rules = list.filter((d) => Boolean(d.regle?.trim())).length;
      return [
        { label: 'Champs spécifiés', value: fmtNum(list.length), sub: 'Référentiel schéma' },
        { label: 'Tables couvertes', value: fmtNum(tables), sub: 'Sur 9 tables' },
        { label: 'Champs obligatoires', value: fmtNum(req), sub: 'Saisie requise' },
        { label: 'Règles de validation', value: fmtNum(rules), sub: 'Contrôles définis' },
      ];
    }
  }
}

export const RecordIndexView: React.FC<RecordIndexViewProps> = ({
  table,
  db,
  settings,
  savedViews,
  onSelectTable,
  onOpenDetail,
  onOpenPreview,
  onOpenCreate,
  onDeleteRecords,
  onImportRecords,
  onSaveCustomView,
  onDeleteCustomView,
  canCreate = true,
  canDelete = true,
  onScanAlerts,
  onExportAll,
  onNotify,
}) => {
  const meta = TABLE_META[table];
  const rows = db[table] as AnyRecord[];

  const tableCustomLists = useMemo(
    () => (settings.customLists ?? []).filter((l) => l.table === table),
    [settings.customLists, table]
  );

  const allColumns: TableColumnDef[] = useMemo(() => {
    const customCols: TableColumnDef[] = tableCustomLists.map((def) => ({
      key: `cf:${def.id}`,
      label: def.label,
      sortable: true,
      defaultVisible: true,
    }));
    return [...meta.columns, ...customCols];
  }, [meta.columns, tableCustomLists]);

  const allQuickFilters: TableFilterDef[] = useMemo(() => {
    const customFilters: TableFilterDef[] = tableCustomLists.map((def) => ({
      key: `cf:${def.id}`,
      label: def.label,
      getOptions: (d) => {
        const existing = (d[table] as AnyRecord[])
          .map(
            (r) =>
              (r as unknown as { custom_fields?: Record<string, string> })
                .custom_fields?.[def.id] ?? ''
          )
          .filter(Boolean);
        return Array.from(new Set([...def.options, ...existing]));
      },
      match: (r, v) =>
        (r as unknown as { custom_fields?: Record<string, string> })
          .custom_fields?.[def.id] === v,
    }));
    return [...meta.quickFilters, ...customFilters];
  }, [meta.quickFilters, tableCustomLists, table]);

  const tableViews = useMemo(
    () => savedViews.filter((v) => v.table === table),
    [savedViews, table]
  );

  const [activeViewId, setActiveViewId] = useState<string>(
    tableViews[0]?.id ?? ''
  );
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [showFiltersBar, setShowFiltersBar] = useState(false);
  const [showStats, setShowStats] = useState(true);
  const [sortKey, setSortKey] = useState<string>(meta.columns[0]?.key ?? 'id');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [jumpPageInput, setJumpPageInput] = useState('');

  const [visibleCols, setVisibleCols] = useState<string[]>(() =>
    meta.columns.filter((c) => c.defaultVisible !== false).map((c) => c.key)
  );

  const [objectMenuOpen, setObjectMenuOpen] = useState(false);
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false);
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const [colsMenuOpen, setColsMenuOpen] = useState(false);
  const [addingView, setAddingView] = useState(false);
  const [newViewName, setNewViewName] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const objectMenuRef = useRef<HTMLDivElement>(null);
  const actionsMenuRef = useRef<HTMLDivElement>(null);
  const sortMenuRef = useRef<HTMLDivElement>(null);
  const colsMenuRef = useRef<HTMLDivElement>(null);

  // Reset local view state when switching table or adding custom lists
  useEffect(() => {
    const firstView = savedViews.find((v) => v.table === table);
    setActiveViewId(firstView?.id ?? '');
    setFilters(firstView?.filters ?? {});
    setSearch('');
    setSelectedIds([]);
    setPage(1);
    setJumpPageInput('');
    setSortKey(TABLE_META[table].columns[0]?.key ?? 'id');
    setSortDir('asc');
    setVisibleCols(
      allColumns
        .filter((c) => c.defaultVisible !== false)
        .map((c) => c.key)
    );
  }, [table, tableCustomLists.length]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      const n = e.target as Node;
      if (objectMenuRef.current && !objectMenuRef.current.contains(n))
        setObjectMenuOpen(false);
      if (actionsMenuRef.current && !actionsMenuRef.current.contains(n))
        setActionsMenuOpen(false);
      if (sortMenuRef.current && !sortMenuRef.current.contains(n))
        setSortMenuOpen(false);
      if (colsMenuRef.current && !colsMenuRef.current.contains(n))
        setColsMenuOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const applyView = (view: SavedViewTab) => {
    setActiveViewId(view.id);
    setFilters({ ...view.filters });
    setSearch(view.search ?? '');
    setPage(1);
  };

  const activeFilterCount = Object.values(filters).filter(Boolean).length;

  const filteredAndSorted = useMemo(() => {
    const list = rows.filter((row) => {
      if (!recordMatchesSearch(row, search)) return false;
      for (const fDef of allQuickFilters) {
        const val = filters[fDef.key];
        if (val && !fDef.match(row, val, settings)) return false;
      }
      return true;
    });

    const getSortVal = (r: AnyRecord, key: string) => {
      if (key.startsWith('cf:')) {
        const cid = key.slice(3);
        return (
          (r as unknown as { custom_fields?: Record<string, string> })
            .custom_fields?.[cid] ?? ''
        );
      }
      return (r as unknown as Record<string, unknown>)[key];
    };

    const sorted = [...list].sort((a, b) => {
      const ra = getSortVal(a, sortKey);
      const rb = getSortVal(b, sortKey);
      if (typeof ra === 'number' && typeof rb === 'number') {
        return sortDir === 'asc' ? ra - rb : rb - ra;
      }
      const sa = String(ra ?? '').toLowerCase();
      const sb = String(rb ?? '').toLowerCase();
      return sortDir === 'asc' ? sa.localeCompare(sb) : sb.localeCompare(sa);
    });
    return sorted;
  }, [rows, search, filters, allQuickFilters, settings, sortKey, sortDir]);

  const stats = useMemo(
    () => computeTableStats(table, filteredAndSorted, db, settings),
    [table, filteredAndSorted, db, settings]
  );

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = useMemo(
    () =>
      filteredAndSorted.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filteredAndSorted, safePage, pageSize]
  );

  const allOnPageSelected =
    pageRows.length > 0 && pageRows.every((r) => selectedIds.includes(r.id));

  const toggleSelectAll = () => {
    if (allOnPageSelected) {
      setSelectedIds((prev) =>
        prev.filter((id) => !pageRows.some((r) => r.id === id))
      );
    } else {
      const next = new Set(selectedIds);
      pageRows.forEach((r) => next.add(r.id));
      setSelectedIds(Array.from(next));
    }
  };

  const toggleSelectRow = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSortClick = (colKey: string) => {
    if (sortKey === colKey) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(colKey);
      setSortDir('asc');
    }
  };

  const toggleCol = (key: string) => {
    setVisibleCols((prev) => {
      if (prev.includes(key)) {
        if (prev.length <= 2) return prev;
        return prev.filter((k) => k !== key);
      }
      return [...prev, key];
    });
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const isCollectible = (COLLECTIBLE_MODULES as string[]).includes(table);
      if (isCollectible) {
        const defaultSiteId =
          db.sites.length === 1 ? db.sites[0].id : undefined;
        const parsed = await parseAndValidateCollectionFile(
          file,
          table as CollectibleModule,
          db,
          settings,
          { defaultSiteId }
        );
        if (parsed.rows.length > 0) {
          onImportRecords(
            table,
            parsed.rows as unknown as Record<string, unknown>[]
          );
          return;
        }
      }
      const data = await file.arrayBuffer();
      const wb = XLSX.read(data, { type: 'array' });
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet);
      if (json.length === 0) {
        onNotify('Le fichier importé ne contient aucune ligne.');
      } else {
        onImportRecords(table, json);
      }
    } catch {
      onNotify('Impossible de lire ce fichier. Utilisez un fichier .xlsx ou .csv valide.');
    } finally {
      e.target.value = '';
    }
  };

  const handleJumpPage = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseInt(jumpPageInput, 10);
    if (!Number.isNaN(num)) {
      const clamped = Math.max(1, Math.min(totalPages, num));
      setPage(clamped);
      setJumpPageInput('');
    }
  };

  const activeColumns = allColumns.filter((c) => visibleCols.includes(c.key));
  const primaryColKey = allColumns[0].key;
  const secondaryCols = activeColumns.filter((c) => c.key !== primaryColKey);

  const renderCell = (colKey: string, row: AnyRecord): React.ReactNode => {
    if (colKey.startsWith('cf:')) {
      const cid = colKey.slice(3);
      const val = (row as unknown as { custom_fields?: Record<string, string> })
        .custom_fields?.[cid];
      return (
        <span className="text-[14px] text-[#1A2620]">
          {val || '—'}
        </span>
      );
    }
    if (table === 'sites') {
      const s = row as SiteRecord;
      switch (colKey) {
        case 'gps':
          return (
            <span className="font-mono text-[13.5px] text-[#4D5E55] tabular-nums">
              {s.gps_lat.toFixed(4)}, {s.gps_lng.toFixed(4)}
            </span>
          );
        case 'photos':
          return (
            <span className="font-mono text-[13.5px] font-medium text-[#1A2620] tabular-nums">
              {s.photos.length} photo{s.photos.length > 1 ? 's' : ''}
            </span>
          );
        case 'capacite_froid_t':
          return (
            <span className="font-mono text-[14px] font-semibold text-[#1A2620] tabular-nums">
              {fmtNum(s.capacite_froid_t)} t
            </span>
          );
        default:
          return (
            <span className="text-[14.5px] text-[#1A2620]">
              {String((s as unknown as Record<string, unknown>)[colKey] ?? '—')}
            </span>
          );
      }
    }

    if (table === 'productions') {
      const p = row as ProductionRecord;
      switch (colKey) {
        case 'superficie':
          return <span className="font-mono tabular-nums text-[#1A2620]">{fmtNum(p.superficie, 1)}</span>;
        case 'rendement':
          return <span className="font-mono tabular-nums text-[#1A2620]">{fmtNum(p.rendement, 1)}</span>;
        case 'volume':
          return (
            <span className="font-mono font-semibold text-[#1A2620] tabular-nums">
              {fmtNum(p.volume, 1)}
            </span>
          );
        case 'mois_recolte':
          return (
            <span className="text-[14px] text-[#4D5E55]">
              {p.mois_recolte.join(' · ')}
            </span>
          );
        default:
          return String((p as unknown as Record<string, unknown>)[colKey] ?? '—');
      }
    }

    if (table === 'organisations') {
      const o = row as OrganisationRecord;
      if (colKey === 'membres') {
        return (
          <span className="font-mono font-semibold tabular-nums text-[#1A2620]">
            {fmtNum(o.membres)}
          </span>
        );
      }
      if (colKey === 'femmes' || colKey === 'jeunes') {
        const pct = o.membres > 0 ? Math.round((o[colKey] / o.membres) * 100) : 0;
        return (
          <span className="font-mono tabular-nums text-[#1A2620]">
            {fmtNum(o[colKey])}{' '}
            <span className="text-[12.5px] text-[#64756C]">({pct} %)</span>
          </span>
        );
      }
      if (colKey === 'contact') {
        return <span className="font-mono text-[13.5px] text-[#4D5E55]">{o.contact}</span>;
      }
      return String((o as unknown as Record<string, unknown>)[colKey] ?? '—');
    }

    if (table === 'pertes') {
      const p = row as PerteRecord;
      if (colKey === 'taux') {
        return (
          <span
            className={`font-mono font-semibold tabular-nums ${
              p.taux > settings.thresholds.criticalLossPct ? 'text-[#C81E1E]' : 'text-[#0D5C46]'
            }`}
          >
            {fmtNum(p.taux, 1)} %
          </span>
        );
      }
      if (colKey === 'pratiques') {
        return (
          <span className="text-[13.5px] text-[#4D5E55]">
            {p.pratiques.sechage} · {p.pratiques.tri} · {p.pratiques.calibrage} ·{' '}
            {p.pratiques.conditionnement}
          </span>
        );
      }
      return String((p as unknown as Record<string, unknown>)[colKey] ?? '—');
    }

    if (table === 'prix') {
      const pr = row as PrixRecord;
      if (colKey === 'prix_saison' || colKey === 'prix_hors_saison') {
        return (
          <span className="font-mono font-medium text-[#1A2620] tabular-nums">
            {fmtNum(pr[colKey])} F
          </span>
        );
      }
      if (colKey === 'circuits' || colKey === 'marches' || colKey === 'acteurs') {
        return (
          <span className="text-[13.5px] text-[#4D5E55]">
            {pr[colKey].join(' · ')}
          </span>
        );
      }
      return String((pr as unknown as Record<string, unknown>)[colKey] ?? '—');
    }

    if (table === 'formations') {
      const f = row as FormationRecord;
      if (colKey === 'priorite') {
        const cls =
          f.priorite === 'Haute'
            ? 'font-semibold text-[#C81E1E]'
            : f.priorite === 'Moyenne'
            ? 'font-semibold text-[#B45309]'
            : 'text-[#4D5E55]';
        return <span className={cls}>{f.priorite}</span>;
      }
      if (colKey === 'effectif') {
        return <span className="font-mono font-semibold text-[#1A2620] tabular-nums">{fmtNum(f.effectif)}</span>;
      }
      if (colKey === 'part_femmes_pct') {
        return <span className="font-mono tabular-nums text-[#1A2620]">{f.part_femmes_pct} %</span>;
      }
      return String((f as unknown as Record<string, unknown>)[colKey] ?? '—');
    }

    if (table === 'alertes') {
      const a = row as AlerteRecord;
      if (colKey === 'table') return TABLE_META[a.table]?.label ?? a.table;
      if (colKey === 'etat') {
        const cls =
          a.etat === 'Ouverte'
            ? 'font-semibold text-[#C81E1E]'
            : a.etat === 'En cours'
            ? 'font-semibold text-[#B45309]'
            : 'font-semibold text-[#0D5C46]';
        return <span className={cls}>{a.etat}</span>;
      }
      if (colKey === 'severite') {
        return (
          <span className={a.severite === 'Critique' ? 'font-semibold text-[#C81E1E]' : 'text-[#4D5E55]'}>
            {a.severite}
          </span>
        );
      }
      return String((a as unknown as Record<string, unknown>)[colKey] ?? '—');
    }

    if (table === 'journal') {
      const j = row as JournalRecord;
      if (colKey === 'table') return TABLE_META[j.table]?.label ?? j.table;
      if (colKey === 'ancienne_valeur') {
        return <span className="font-mono text-[13.5px] text-[#728279]">{j.ancienne_valeur}</span>;
      }
      if (colKey === 'nouvelle_valeur') {
        return <span className="font-mono text-[13.5px] font-semibold text-[#0D5C46]">{j.nouvelle_valeur}</span>;
      }
      if (colKey === 'date') {
        return <span className="font-mono text-[13px] text-[#728279] tabular-nums">{j.date}</span>;
      }
      return String((j as unknown as Record<string, unknown>)[colKey] ?? '—');
    }

    if (table === 'dictionnaire') {
      const d = row as DictionnaireRecord;
      if (colKey === 'table') return TABLE_META[d.table]?.label ?? d.table;
      if (colKey === 'format') {
        return <span className="font-mono text-[13.5px] text-[#0F6D54]">{d.format}</span>;
      }
      return String((d as unknown as Record<string, unknown>)[colKey] ?? '—');
    }

    return '—';
  };

  return (
    <div className="relative flex flex-1 flex-col bg-white dark:bg-[#18201C] sm:rounded-2xl sm:border sm:border-[#DCE3E8] dark:sm:border-[#24302A] card-layered md:h-full md:min-h-0 md:overflow-hidden">
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
        onChange={handleFileImport}
        className="hidden"
      />

      {/* 1. Header Row: Object Switcher + Saved Views Inline + Secondary Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#EDF1F3] dark:border-[#24302A] px-4 sm:px-6 py-3 sm:py-4 shrink-0">
        <div className="flex flex-wrap items-center gap-3 sm:gap-4 min-w-0">
          {/* Table Switcher */}
          <div ref={objectMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setObjectMenuOpen((o) => !o)}
              className="inline-flex items-center gap-1.5 sm:gap-2 rounded-lg py-0.5 pr-1 text-left font-display text-[21px] sm:text-[25px] font-semibold leading-[1.2] tracking-tight text-[#2A3136] dark:text-[#E6ECE8] hover:text-[#3E7B42] dark:hover:text-[#5CA661] transition-colors duration-100"
            >
              <span>{meta.label}</span>
              <ChevronDown className="h-5 w-5 text-[#647078] dark:text-[#94A39B]" />
            </button>

            {objectMenuOpen && (
              <div className="absolute left-0 top-11 z-40 w-[min(16rem,calc(100vw-2rem))] rounded-xl border border-[#D7DFDA] bg-white py-1.5 shadow-xl">
                <p className="px-3 py-1.5 text-[11.5px] font-semibold text-[#728279]">
                  Changer de module (6 modules)
                </p>
                <div className="max-h-[340px] overflow-y-auto crm-scroll">
                  {PRIMARY_TABLES.map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => {
                        onSelectTable(k);
                        setObjectMenuOpen(false);
                      }}
                      className={`flex w-full items-center justify-between px-3 py-2 text-left text-[13.5px] ${
                        k === table
                          ? 'bg-[#EEF6F2] font-semibold text-[#0D5C46]'
                          : 'text-[#1A2620] hover:bg-[#F5F8F6]'
                      }`}
                    >
                      <span>{TABLE_META[k].label}</span>
                      <span className="font-mono text-[12px] text-[#728279] tabular-nums">
                        {db[k].length}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Saved Views Switcher Strip (wraps cleanly, zero horizontal scroll) */}
          <div className="hidden sm:flex flex-wrap items-center gap-1 border-l border-[#DCE3E8] dark:border-[#24302A] pl-4">
            {tableViews.map((v) => {
              const isActive = v.id === activeViewId;
              return (
                <div
                  key={v.id}
                  className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[13.5px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-[#F0F4F2] font-semibold text-[#1A2620]'
                      : 'text-[#5F7067] hover:bg-[#F6F8F7] hover:text-[#1A2620]'
                  }`}
                >
                  <button type="button" onClick={() => applyView(v)}>
                    {v.label}
                  </button>
                  {!v.isDefault && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteCustomView(v.id);
                      }}
                      aria-label={`Supprimer la vue ${v.label}`}
                      className="rounded p-0.5 text-[#728279] hover:text-[#C81E1E]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              );
            })}

            {addingView ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newViewName.trim()) return;
                  const created: SavedViewTab = {
                    id: `v-custom-${Date.now()}`,
                    table,
                    label: newViewName.trim(),
                    filters: { ...filters },
                    search,
                  };
                  onSaveCustomView(created);
                  setActiveViewId(created.id);
                  setNewViewName('');
                  setAddingView(false);
                }}
                className="flex items-center gap-1.5 pl-1"
              >
                <input
                  autoFocus
                  type="text"
                  value={newViewName}
                  onChange={(e) => setNewViewName(e.target.value)}
                  placeholder="Nom de la vue…"
                  className="h-8 w-36 rounded-lg border border-[#CBD4CF] px-2.5 text-[13px] focus:border-[#0D5C46] focus:outline-none"
                />
                <button
                  type="submit"
                  className="h-8 rounded-lg bg-[#0D5C46] px-2.5 text-[12.5px] font-semibold text-white"
                >
                  OK
                </button>
                <button
                  type="button"
                  onClick={() => setAddingView(false)}
                  className="p-1 text-[#728279] hover:text-[#1A2620]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setAddingView(true)}
                title="Enregistrer les filtres actuels comme vue"
                aria-label="Ajouter une vue"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#5F7067] hover:bg-[#F0F4F2] hover:text-[#1A2620]"
              >
                <Plus className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Right Header Utilities */}
        <div className="flex items-center gap-2 shrink-0">
          {canCreate && (
            <button
              type="button"
              onClick={() => onOpenCreate(table)}
              className="inline-flex sm:hidden h-10 items-center gap-1 rounded-lg bg-[#3E7B42] dark:bg-[#5CA661] px-4 text-[13px] font-semibold text-white hover:bg-[#326636] dark:hover:bg-[#4E9653] transition-colors duration-100 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>Ajouter</span>
            </button>
          )}

          {table === 'alertes' && (
            <button
              type="button"
              onClick={onScanAlerts}
              className="inline-flex h-9 sm:h-9.5 items-center gap-1.5 rounded-lg border border-[#D4DCD7] bg-white px-3 sm:px-3.5 text-[13px] sm:text-[13.5px] font-semibold text-[#1A2620] hover:bg-[#F6F8F7] whitespace-nowrap"
            >
              <RefreshCw className="h-4 w-4 text-[#4D5E55]" />
              <span className="hidden sm:inline">Scanner la base</span>
            </button>
          )}

          <div ref={actionsMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setActionsMenuOpen((o) => !o)}
              aria-label="Options d'import et d'export"
              className="inline-flex h-9 sm:h-9.5 items-center gap-1.5 rounded-lg border border-[#D4DCD7] bg-white px-2.5 sm:px-3 text-[13.5px] font-medium text-[#1A2620] hover:bg-[#F6F8F7]"
            >
              <Upload className="h-4 w-4 text-[#4D5E55]" />
              <span className="hidden md:inline">Importer</span>
              <MoreHorizontal className="h-4 w-4 text-[#728279]" />
            </button>

            {actionsMenuOpen && (
              <div className="absolute right-0 top-11 z-40 w-[min(15rem,calc(100vw-2rem))] rounded-xl border border-[#D7DFDA] bg-white py-1.5 shadow-xl">
                <button
                  type="button"
                  onClick={() => {
                    setActionsMenuOpen(false);
                    fileInputRef.current?.click();
                  }}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[13.5px] text-[#1A2620] hover:bg-[#F3F8F5]"
                >
                  <Upload className="h-4 w-4 text-[#0D5C46]" />
                  <span>Importer (.xlsx / .csv)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActionsMenuOpen(false);
                    exportTableCsv(table, filteredAndSorted);
                    onNotify(`Export CSV (${meta.label}) téléchargé.`);
                  }}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[13.5px] text-[#1A2620] hover:bg-[#F3F8F5]"
                >
                  <Download className="h-4 w-4 text-[#0D5C46]" />
                  <span>Exporter cette vue (.csv)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActionsMenuOpen(false);
                    onExportAll();
                  }}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[13.5px] text-[#1A2620] hover:bg-[#F3F8F5]"
                >
                  <Download className="h-4 w-4 text-[#0D5C46]" />
                  <span>Exporter toute la base (.xlsx)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActionsMenuOpen(false);
                    onScanAlerts();
                  }}
                  className="flex w-full items-center gap-2.5 border-t border-[#EDF1EE] mt-1 pt-2 px-3.5 pb-2 text-left text-[13.5px] text-[#1A2620] hover:bg-[#F3F8F5]"
                >
                  <RefreshCw className="h-4 w-4 text-[#0D5C46]" />
                  <span>Contrôler la cohérence</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 2. Structured Action Toolbar */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2.5 px-4 sm:px-6 py-3 shrink-0">
        {/* Left: Search + View mode + Filter + Sort + Stats Toggle */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Local Search Input */}
          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#647078] dark:text-[#94A39B]" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              aria-label={`Rechercher dans ${meta.label.toLowerCase()}`}
              placeholder={`Ex. ${meta.label.toLowerCase()}…`}
              className="h-9.5 w-full rounded-lg border border-[#DCE3E8] dark:border-[#24302A] bg-white dark:bg-[#131916] pl-9 pr-7 text-[13.5px] text-[#2A3136] dark:text-[#E6ECE8] placeholder:text-[#8C9196] focus:border-[#3E7B42] dark:focus:border-[#5CA661] focus:outline-none transition-colors duration-100"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Effacer la recherche"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#647078] hover:text-[#2A3136] dark:hover:text-[#E6ECE8]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Table / Cards Segmented Control (Desktop >= xl) */}
          <div className="hidden xl:inline-flex h-9.5 items-center rounded-lg border border-[#DCE3E8] dark:border-[#24302A] bg-[#F7F9FA] dark:bg-[#131916] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-[13px] font-semibold transition-colors duration-100 whitespace-nowrap ${
                viewMode === 'table'
                  ? 'bg-white dark:bg-[#18201C] text-[#2A3136] dark:text-[#E6ECE8] shadow-xs'
                  : 'text-[#647078] dark:text-[#94A39B] hover:text-[#2A3136] dark:hover:text-[#E6ECE8]'
              }`}
            >
              <Table2 className="h-3.5 w-3.5" />
              <span>Tableau</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-[13px] font-semibold transition-colors duration-100 whitespace-nowrap ${
                viewMode === 'cards'
                  ? 'bg-white dark:bg-[#18201C] text-[#2A3136] dark:text-[#E6ECE8] shadow-xs'
                  : 'text-[#647078] dark:text-[#94A39B] hover:text-[#2A3136] dark:hover:text-[#E6ECE8]'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>Fiches</span>
            </button>
          </div>

          {/* Filter button (Hick's Law collapsible filters) */}
          <button
            type="button"
            onClick={() => setShowFiltersBar((s) => !s)}
            className={`inline-flex h-9 sm:h-9.5 items-center gap-1.5 rounded-lg border px-3 sm:px-3.5 text-[13px] font-semibold transition-colors duration-100 whitespace-nowrap ${
              showFiltersBar || activeFilterCount > 0
                ? 'border-[#C6E0C8] bg-[#EBF4EC] text-[#1A3D1D] dark:border-[#5CA661]/40 dark:bg-[#5CA661]/15 dark:text-[#A3D9A6]'
                : 'border-[#DCE3E8] dark:border-[#24302A] bg-white dark:bg-[#18201C] text-[#2A3136] dark:text-[#E6ECE8] hover:bg-[#F7F9FA] dark:hover:bg-[#1F2A24]'
            }`}
          >
            <Filter className="h-3.5 w-3.5" />
            <span>
              Plus de filtres{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
            </span>
          </button>

          {/* Sort dropdown */}
          <div ref={sortMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setSortMenuOpen((o) => !o)}
              className="inline-flex h-9 sm:h-9.5 items-center gap-1.5 rounded-lg border border-[#D4DCD7] bg-white px-3 sm:px-3.5 text-[13px] sm:text-[13.5px] font-semibold text-[#1A2620] hover:bg-[#F6F8F7] whitespace-nowrap"
            >
              <ArrowUpDown className="h-3.5 w-3.5 text-[#5F7067]" />
              <span>Trier</span>
            </button>

            {sortMenuOpen && (
              <div className="absolute left-0 top-11 z-40 w-[min(14rem,calc(100vw-2rem))] rounded-xl border border-[#D7DFDA] bg-white py-1.5 shadow-xl">
                {allColumns
                  .filter((c) => c.sortable !== false)
                  .map((col) => (
                    <button
                      key={col.key}
                      type="button"
                      onClick={() => {
                        handleSortClick(col.key);
                        setSortMenuOpen(false);
                      }}
                      className={`flex w-full items-center justify-between px-3 py-2 text-left text-[13px] ${
                        sortKey === col.key
                          ? 'bg-[#EEF6F2] font-semibold text-[#0D5C46]'
                          : 'text-[#1A2620] hover:bg-[#F5F8F6]'
                      }`}
                    >
                      <span>{col.label}</span>
                      {sortKey === col.key &&
                        (sortDir === 'asc' ? (
                          <ArrowUp className="h-3.5 w-3.5" />
                        ) : (
                          <ArrowDown className="h-3.5 w-3.5" />
                        ))}
                    </button>
                  ))}
              </div>
            )}
          </div>

          {/* Show Statistics Toggle Switch */}
          <button
            type="button"
            role="switch"
            aria-checked={showStats}
            onClick={() => setShowStats((v) => !v)}
            className="inline-flex h-9 sm:h-9.5 items-center gap-2 rounded-lg px-2 text-[13px] sm:text-[13.5px] font-medium text-[#37483F] hover:text-[#1A2620] whitespace-nowrap"
          >
            <span>Stats</span>
            <span
              className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                showStats ? 'bg-[#0D5C46]' : 'bg-[#CBD4CF]'
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                  showStats ? 'translate-x-4.5' : 'translate-x-1'
                }`}
              />
            </span>
          </button>
        </div>

        {/* Right: Customize Columns + Export + Primary Solid Button (sm+) */}
        <div className="hidden sm:flex items-center gap-2 shrink-0">
          <div ref={colsMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setColsMenuOpen((o) => !o)}
              className="hidden xl:inline-flex h-9.5 items-center gap-1.5 rounded-lg border border-[#DCE3E8] dark:border-[#24302A] bg-white dark:bg-[#18201C] px-3.5 text-[13.5px] font-semibold text-[#2A3136] dark:text-[#E6ECE8] hover:bg-[#F7F9FA] dark:hover:bg-[#1F2A24] whitespace-nowrap"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#5F7067]" />
              <span>Colonnes</span>
            </button>

            {colsMenuOpen && (
              <div className="absolute right-0 top-11 z-40 w-64 rounded-xl border border-[#D7DFDA] bg-white p-2.5 shadow-xl">
                <p className="px-2 pb-2 text-[12px] font-semibold text-[#728279]">
                  Colonnes affichées ({visibleCols.length}/{allColumns.length})
                </p>
                <div className="space-y-1 max-h-64 overflow-y-auto crm-scroll">
                  {allColumns.map((c, idx) => (
                    <label
                      key={c.key}
                      className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-[13.5px] text-[#1A2620] hover:bg-[#F5F8F6] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        disabled={idx === 0}
                        checked={visibleCols.includes(c.key)}
                        onChange={() => toggleCol(c.key)}
                        className="h-4 w-4 rounded border-[#CBD4CF] text-[#0D5C46] focus:ring-[#0D5C46]"
                      />
                      <span className="truncate">{c.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              exportTableCsv(table, filteredAndSorted);
              onNotify(`Table ${meta.label} exportée (.csv).`);
            }}
            className="inline-flex h-9.5 items-center gap-1.5 rounded-lg border border-[#D4DCD7] bg-white px-3.5 text-[13.5px] font-semibold text-[#1A2620] hover:bg-[#F6F8F7] whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5 text-[#5F7067]" />
            <span>Exporter</span>
          </button>

          {canCreate && (
            <button
              type="button"
              onClick={() => onOpenCreate(table)}
              className="inline-flex h-9.5 items-center gap-1.5 rounded-lg bg-[#3E7B42] hover:bg-[#326636] dark:bg-[#5CA661] dark:hover:bg-[#4E9653] px-4 text-[13.5px] font-semibold text-white transition-colors duration-100 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>{meta.addButtonLabel}</span>
            </button>
          )}
        </div>
      </div>

      {/* 3. Optional Quick Filters Strip */}
      {showFiltersBar && allQuickFilters.length > 0 && (
        <div className="mx-3.5 sm:mx-6 mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-[#E5EAE7] bg-[#F8FAF9] px-3.5 py-2.5 text-[13.5px]">
          {allQuickFilters.map((f) => {
            const options = f.getOptions(db, settings);
            const currentVal = filters[f.key] ?? '';
            const crit = settings.thresholds.criticalLossPct;
            return (
              <div key={f.key} className="relative inline-flex items-center">
                <select
                  aria-label={f.label}
                  value={currentVal}
                  onChange={(e) => {
                    setFilters((prev) => ({
                      ...prev,
                      [f.key]: e.target.value,
                    }));
                    setPage(1);
                  }}
                  className={`appearance-none rounded-lg border py-1.5 pl-3 pr-8 text-[13.5px] font-medium cursor-pointer focus:outline-none ${
                    currentVal
                      ? 'border-[#0D5C46] bg-[#ECF8F3] text-[#0D5C46] font-semibold'
                      : 'border-[#DCE3DF] bg-white text-[#2B3B33] hover:border-[#B6C4BC]'
                  }`}
                >
                  <option value="">{f.label}</option>
                  {options.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt === 'critique'
                        ? `Critique (> ${crit} %)`
                        : opt === 'maitrise'
                        ? `Maîtrisé (≤ ${crit} %)`
                        : opt}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-[#5F7067]" />
              </div>
            );
          })}

          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={() => {
                setFilters({});
                setPage(1);
              }}
              className="ml-auto text-[13px] font-semibold text-[#0D5C46] hover:underline"
            >
              Effacer les filtres
            </button>
          )}
        </div>
      )}

      {/* 4. Contextual Live Statistics Bar */}
      {showStats && (
        <div className="mx-4 sm:mx-6 mb-3 grid grid-cols-2 lg:grid-cols-4 gap-px overflow-hidden rounded-xl border border-[#DCE3E8] dark:border-[#24302A] bg-[#DCE3E8] dark:bg-[#24302A] shrink-0">
          {stats.map((st, idx) => (
            <div key={idx} className="bg-white dark:bg-[#18201C] px-3.5 py-2.5 sm:px-4 sm:py-3">
              <p className="text-[12px] sm:text-[12.5px] font-medium text-[#647078] dark:text-[#94A39B] truncate">
                {st.label}
              </p>
              <p className="mt-0.5 sm:mt-1 font-display text-[18px] sm:text-[22px] font-semibold tracking-tight text-[#2A3136] dark:text-[#E6ECE8] tabular-nums">
                {st.value}
              </p>
              <p className="mt-0.5 text-[11.5px] text-[#647078] dark:text-[#94A39B] truncate">
                {st.sub}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* 5. Framed Data Grid Area */}
      <div className="flex flex-col px-4 sm:px-6 pb-4 md:flex-1 md:min-h-0">
        {pageRows.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-[#DCE3E8] dark:border-[#24302A] bg-[#F7F9FA] dark:bg-[#131916] px-6 py-14 text-center">
            <p className="font-display text-[17px] font-semibold text-[#2A3136] dark:text-[#E6ECE8]">
              Aucun enregistrement trouvé dans {meta.label}
            </p>
            <p className="mt-1 text-[13.5px] text-[#647078] dark:text-[#94A39B]">
              Ajustez vos critères de recherche ou ajoutez une nouvelle ligne.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              {(search || activeFilterCount > 0) && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setFilters({});
                  }}
                  className="rounded-lg border border-[#DCE3E8] dark:border-[#24302A] bg-white dark:bg-[#18201C] px-4 py-2 text-[13.5px] font-semibold text-[#2A3136] dark:text-[#E6ECE8] hover:border-[#3E7B42] transition-colors duration-100"
                >
                  Réinitialiser les filtres
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenCreate(table)}
                className="rounded-lg bg-[#3E7B42] hover:bg-[#326636] dark:bg-[#5CA661] dark:hover:bg-[#4E9653] px-5 py-2 text-[13.5px] font-semibold text-white transition-colors duration-100"
              >
                {meta.addButtonLabel}
              </button>
            </div>
          </div>
        ) : viewMode === 'table' ? (
          <>
            {/* Responsive Mobile & Tablet Card Grid (< xl) — zero horizontal scrolling */}
            <div className="xl:hidden grid grid-cols-1 md:grid-cols-2 gap-3 md:overflow-y-auto crm-scroll">
              {pageRows.map((row) => {
                const title = getRecordTitle(table, row);
                const code = getRecordCode(table, row);
                const sitePhoto =
                  table === 'sites' ? (row as SiteRecord).photos[0]?.url : null;

                return (
                  <div
                    key={row.id}
                    onClick={() => onOpenDetail(table, row.id)}
                    className="flex flex-col overflow-hidden rounded-xl border border-[#DCE3E8] dark:border-[#24302A] bg-white dark:bg-[#18201C] hover:border-[#3E7B42] dark:hover:border-[#5CA661] active:bg-[#F7F9FA] dark:active:bg-[#1D2722] transition-colors duration-100 cursor-pointer"
                  >
                    {sitePhoto && (
                      <img
                        src={sitePhoto}
                        alt={title}
                        referrerPolicy="no-referrer"
                        className="h-36 w-full object-cover"
                      />
                    )}
                    <div className="p-3.5 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-mono text-[11.5px] font-semibold text-[#3E7B42] dark:text-[#5CA661]">
                            {code}
                          </p>
                          <h3 className="mt-0.5 font-display text-[15px] font-semibold text-[#2A3136] dark:text-[#E6ECE8] leading-snug truncate">
                            {title}
                          </h3>
                        </div>
                        <ChevronRight className="mt-1 h-4.5 w-4.5 shrink-0 text-[#647078] dark:text-[#94A39B]" />
                      </div>
                      <div className="grid grid-cols-2 gap-x-3 gap-y-2 border-t border-[#EDF1F3] dark:border-[#24302A] pt-2.5 text-[13px]">
                        {secondaryCols.slice(0, 4).map((col) => (
                          <div key={col.key} className="min-w-0">
                            <p className="text-[11px] text-[#647078] dark:text-[#94A39B] truncate">
                              {col.label}
                            </p>
                            <div className="truncate font-medium text-[#2A3136] dark:text-[#E6ECE8] tabular-nums">
                              {renderCell(col.key, row)}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Full Data Table (>= xl) */}
            <div className="hidden xl:flex xl:flex-1 xl:min-h-0 flex-col rounded-xl border border-[#DCE3E8] dark:border-[#24302A] bg-white dark:bg-[#18201C] overflow-hidden">
            <div className="flex-1 min-h-0 overflow-auto crm-scroll">
              <table className="w-full border-collapse text-left">
                <thead className="sticky top-0 z-10 bg-[#F7F9FA] dark:bg-[#131916]">
                  <tr className="border-b border-[#DCE3E8] dark:border-[#24302A] text-[13px] font-semibold text-[#647078] dark:text-[#94A39B]">
                    <th className="w-12 border-r border-[#EDF1F3] dark:border-[#24302A] px-3.5 py-3 text-center">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={allOnPageSelected}
                        aria-label="Tout sélectionner sur cette page"
                        onClick={toggleSelectAll}
                        className={`mx-auto flex h-4.5 w-4.5 items-center justify-center rounded-[5px] border transition-colors duration-100 ${
                          allOnPageSelected
                            ? 'border-[#3E7B42] bg-[#3E7B42] dark:border-[#5CA661] dark:bg-[#5CA661] text-white'
                            : 'border-[#C7D1CB] dark:border-[#34433B] bg-white dark:bg-[#18201C] hover:border-[#3E7B42]'
                        }`}
                      >
                        {allOnPageSelected && <Check className="h-3 w-3 stroke-[3]" />}
                      </button>
                    </th>

                    <th className="min-w-[260px] border-r border-[#EDF1F3] dark:border-[#24302A] px-4 py-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleSortClick(primaryColKey)}
                        className="inline-flex items-center gap-1.5 hover:text-[#2A3136] dark:hover:text-[#E6ECE8] transition-colors duration-100"
                      >
                        <span>{meta.columns[0].label}</span>
                        {sortKey === primaryColKey &&
                          (sortDir === 'asc' ? (
                            <ArrowUp className="h-3.5 w-3.5 text-[#3E7B42] dark:text-[#5CA661]" />
                          ) : (
                            <ArrowDown className="h-3.5 w-3.5 text-[#3E7B42] dark:text-[#5CA661]" />
                          ))}
                      </button>
                    </th>

                    {secondaryCols.map((col) => (
                      <th
                        key={col.key}
                        className={`border-r border-[#EDF1F3] dark:border-[#24302A] px-4 py-3 whitespace-nowrap ${
                          col.align === 'right' ? 'text-right' : 'text-left'
                        }`}
                      >
                        {col.sortable !== false ? (
                          <button
                            type="button"
                            onClick={() => handleSortClick(col.key)}
                            className="inline-flex items-center gap-1.5 hover:text-[#2A3136] dark:hover:text-[#E6ECE8] transition-colors duration-100"
                          >
                            <span>{col.label}</span>
                            {sortKey === col.key &&
                              (sortDir === 'asc' ? (
                                <ArrowUp className="h-3.5 w-3.5 text-[#3E7B42] dark:text-[#5CA661]" />
                              ) : (
                                <ArrowDown className="h-3.5 w-3.5 text-[#3E7B42] dark:text-[#5CA661]" />
                              ))}
                          </button>
                        ) : (
                          <span>{col.label}</span>
                        )}
                      </th>
                    ))}

                    <th className="w-12 px-2 py-3 text-center">
                      <button
                        type="button"
                        onClick={() => setColsMenuOpen((o) => !o)}
                        title="Afficher ou masquer des colonnes"
                        aria-label="Afficher ou masquer des colonnes"
                        className="rounded-md p-1 text-[#647078] dark:text-[#94A39B] hover:bg-[#EDF1F3] dark:hover:bg-[#1F2A24] hover:text-[#2A3136] dark:hover:text-[#E6ECE8]"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-[#EDF1F3] dark:divide-[#24302A] text-[14px] text-[#2A3136] dark:text-[#E6ECE8]">
                  {pageRows.map((row) => {
                    const isSelected = selectedIds.includes(row.id);
                    const title = getRecordTitle(table, row);
                    const code = getRecordCode(table, row);
                    const sitePhoto =
                      table === 'sites' ? (row as SiteRecord).photos[0]?.url : null;

                    return (
                      <tr
                        key={row.id}
                        className={`group transition-colors duration-100 ${
                          isSelected
                            ? 'bg-[#EBF4EC] dark:bg-[#5CA661]/15'
                            : 'bg-white dark:bg-[#18201C] hover:bg-[#F7F9FA] dark:hover:bg-[#1D2722]'
                        }`}
                      >
                        {/* Selection Checkbox */}
                        <td className="border-r border-[#EDF1F3] dark:border-[#24302A] px-3.5 py-3 text-center">
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={isSelected}
                            aria-label={`Sélectionner ${title}`}
                            onClick={() => toggleSelectRow(row.id)}
                            className={`mx-auto flex h-4.5 w-4.5 items-center justify-center rounded-[5px] border transition-colors duration-100 ${
                              isSelected
                                ? 'border-[#3E7B42] bg-[#3E7B42] dark:border-[#5CA661] dark:bg-[#5CA661] text-white'
                                : 'border-[#C7D1CB] dark:border-[#34433B] bg-white dark:bg-[#18201C] hover:border-[#3E7B42]'
                            }`}
                          >
                            {isSelected && <Check className="h-3 w-3 stroke-[3]" />}
                          </button>
                        </td>

                        {/* Primary Column */}
                        <td className="border-r border-[#EDF1F3] dark:border-[#24302A] px-4 py-3">
                          <div className="flex items-center justify-between gap-2.5 min-w-0">
                            <div className="flex items-center gap-3 min-w-0">
                              {sitePhoto && (
                                <img
                                  src={sitePhoto}
                                  alt={title}
                                  referrerPolicy="no-referrer"
                                  className="h-8.5 w-8.5 shrink-0 rounded-lg object-cover border border-[#DCE3E8] dark:border-[#24302A]"
                                />
                              )}
                              <div className="min-w-0">
                                <button
                                  type="button"
                                  onClick={() => onOpenDetail(table, row.id)}
                                  className="block max-w-[260px] truncate text-left text-[14px] font-semibold text-[#2A3136] dark:text-[#E6ECE8] hover:text-[#3E7B42] dark:hover:text-[#5CA661] transition-colors duration-100"
                                >
                                  {title}
                                </button>
                                <span className="block font-mono text-[12px] text-[#647078] dark:text-[#94A39B]">
                                  {code}
                                </span>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => onOpenPreview(table, row)}
                              title="Aperçu rapide"
                              aria-label={`Aperçu rapide de ${title}`}
                              className="opacity-0 group-hover:opacity-100 focus:opacity-100 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#DCE3E8] dark:border-[#24302A] bg-white dark:bg-[#18201C] text-[#647078] dark:text-[#94A39B] hover:border-[#3E7B42] hover:text-[#3E7B42] dark:hover:text-[#5CA661] transition-opacity duration-100"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>

                        {/* Secondary Columns (right-aligned tabular-nums for numeric data) */}
                        {secondaryCols.map((col) => (
                          <td
                            key={col.key}
                            className={`max-w-[300px] truncate border-r border-[#EDF1F3] dark:border-[#24302A] px-4 py-3 ${
                              col.align === 'right'
                                ? 'text-right tabular-nums font-medium'
                                : 'text-left'
                            }`}
                          >
                            {renderCell(col.key, row)}
                          </td>
                        ))}

                        {/* Row Detail Action */}
                        <td className="px-2 py-3 text-center">
                          <button
                            type="button"
                            onClick={() => onOpenDetail(table, row.id)}
                            title="Ouvrir la fiche complète"
                            aria-label={`Ouvrir ${title}`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#647078] dark:text-[#94A39B] hover:bg-[#EBF4EC] dark:hover:bg-[#5CA661]/15 hover:text-[#3E7B42] dark:hover:text-[#5CA661] transition-colors duration-100"
                          >
                            <ChevronRight className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Bottom Inside-Grid Bar ("+ Ajouter une entrée" / "+ Gérer les colonnes") */}
            <div className="flex items-center justify-between border-t border-[#EAEFED] bg-[#FAFBFA] px-4 py-2 text-[13px] text-[#5F7067]">
              <button
                type="button"
                onClick={() => onOpenCreate(table)}
                className="inline-flex items-center gap-1.5 font-medium hover:text-[#0D5C46] transition-colors"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Ajouter une ligne</span>
              </button>
              <button
                type="button"
                onClick={() => setColsMenuOpen((o) => !o)}
                className="inline-flex items-center gap-1.5 font-medium hover:text-[#0D5C46] transition-colors"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Afficher / masquer des colonnes</span>
              </button>
            </div>
          </div>
          </>
        ) : (
          /* Cards / Fiches View */
          <div className="lg:flex-1 lg:min-h-0 lg:overflow-auto crm-scroll">
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              {pageRows.map((row) => {
                const title = getRecordTitle(table, row);
                const code = getRecordCode(table, row);
                const sitePhoto =
                  table === 'sites' ? (row as SiteRecord).photos[0]?.url : null;

                return (
                  <div
                    key={row.id}
                    onClick={() => onOpenDetail(table, row.id)}
                    className="group flex flex-col justify-between rounded-xl border border-[#E3E8E5] bg-white overflow-hidden cursor-pointer hover:border-[#0D5C46] transition-colors"
                  >
                    {sitePhoto && (
                      <img
                        src={sitePhoto}
                        alt={title}
                        referrerPolicy="no-referrer"
                        className="h-36 w-full object-cover"
                      />
                    )}
                    <div className="p-4 space-y-2.5">
                      <div>
                        <p className="font-mono text-[12px] text-[#728279]">{code}</p>
                        <h3 className="mt-0.5 font-display text-[15.5px] font-bold text-[#1A2620] group-hover:text-[#0D5C46]">
                          {title}
                        </h3>
                      </div>
                      <div className="grid grid-cols-2 gap-x-3 gap-y-2 border-t border-[#EFF3F1] pt-2.5 text-[13px]">
                        {secondaryCols.slice(0, 4).map((col) => (
                          <div key={col.key} className="min-w-0">
                            <p className="text-[11.5px] text-[#728279] truncate">
                              {col.label}
                            </p>
                            <div className="truncate font-medium text-[#1A2620]">
                              {renderCell(col.key, row)}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Floating Bottom-Center Bulk Action Dock (Inspired by reference screenshot) */}
      {selectedIds.length > 0 && (
        <div className="pointer-events-none absolute inset-x-0 bottom-16 z-30 flex justify-center px-4">
          <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-xl border border-[#D4DCD7] bg-white px-3.5 py-2 shadow-xl">
            <span className="pr-1.5 text-[13.5px] font-semibold text-[#1A2620] tabular-nums">
              {selectedIds.length} sélectionné{selectedIds.length > 1 ? 's' : ''}
            </span>

            {selectedIds.length === 1 && (
              <button
                type="button"
                onClick={() => onOpenDetail(table, selectedIds[0])}
                className="inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-[#DCE3DF] bg-white px-3 text-[13px] font-semibold text-[#1A2620] hover:bg-[#F5F8F6]"
              >
                <Eye className="h-3.5 w-3.5 text-[#0D5C46]" />
                <span>Ouvrir la fiche</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                const chosen = filteredAndSorted.filter((r) =>
                  selectedIds.includes(r.id)
                );
                exportTableCsv(table, chosen);
                onNotify(`${chosen.length} ligne(s) exportée(s).`);
              }}
              className="inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-[#DCE3DF] bg-white px-3 text-[13px] font-semibold text-[#1A2620] hover:bg-[#F5F8F6]"
            >
              <Download className="h-3.5 w-3.5 text-[#0D5C46]" />
              <span>Exporter CSV</span>
            </button>

            {canDelete && (
              <button
                type="button"
                onClick={() => {
                  onDeleteRecords(table, selectedIds);
                  setSelectedIds([]);
                }}
                className="inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-[#F3D1D1] bg-[#FFF5F5] px-3 text-[13px] font-semibold text-[#C81E1E] hover:bg-[#FEECEC]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Supprimer</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setSelectedIds([])}
              aria-label="Annuler la sélection"
              className="ml-0.5 flex h-8 w-8 items-center justify-center rounded-lg text-[#728279] hover:bg-[#F3F5F4] hover:text-[#1A2620]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* 6. Clean Modern Pagination Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#EAEEEC] bg-white px-4 sm:px-6 py-3 text-[13px] sm:text-[13.5px] text-[#4D5E55] shrink-0">
        {/* Left: Showing per page + total */}
        <div className="flex items-center gap-2">
          <span className="hidden sm:inline text-[#5F7067]">Afficher</span>
          <select
            aria-label="Lignes par page"
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setPage(1);
            }}
            className="h-8.5 rounded-lg border border-[#D4DCD7] bg-white px-2 text-[13px] font-semibold text-[#1A2620] cursor-pointer focus:border-[#0D5C46] focus:outline-none"
          >
            <option value={10}>10</option>
            <option value={25}>25</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
          </select>
          <span className="text-[#728279] tabular-nums">
            · {fmtNum(filteredAndSorted.length)} {meta.label.toLowerCase()}
          </span>
        </div>

        {/* Center: Square-rounded Pagination Controls */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage(1)}
            aria-label="Première page"
            className="hidden sm:flex h-8.5 w-8.5 items-center justify-center rounded-lg border border-[#E4E9E6] text-[#4D5E55] hover:bg-[#F4F7F5] disabled:opacity-40"
          >
            <ChevronsLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            aria-label="Page précédente"
            className="flex h-8.5 w-8.5 items-center justify-center rounded-lg border border-[#E4E9E6] text-[#4D5E55] hover:bg-[#F4F7F5] disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          {Array.from({ length: totalPages }, (_, i) => i + 1)
            .slice(0, 7)
            .map((num) => (
              <button
                key={num}
                type="button"
                onClick={() => setPage(num)}
                className={`flex h-8.5 min-w-8.5 items-center justify-center rounded-lg px-2.5 font-mono text-[13.5px] font-semibold tabular-nums transition-colors ${
                  num === safePage
                    ? 'bg-[#0D5C46] text-white'
                    : 'text-[#4D5E55] hover:bg-[#F4F7F5]'
                }`}
              >
                {num}
              </button>
            ))}

          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            aria-label="Page suivante"
            className="flex h-8.5 w-8.5 items-center justify-center rounded-lg border border-[#E4E9E6] text-[#4D5E55] hover:bg-[#F4F7F5] disabled:opacity-40"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage(totalPages)}
            aria-label="Dernière page"
            className="flex h-8.5 w-8.5 items-center justify-center rounded-lg border border-[#E4E9E6] text-[#4D5E55] hover:bg-[#F4F7F5] disabled:opacity-40"
          >
            <ChevronsRight className="h-4 w-4" />
          </button>
        </div>

        {/* Right: Go to page input */}
        <form onSubmit={handleJumpPage} className="hidden md:flex items-center gap-2">
          <span className="text-[#5F7067]">Aller à la page</span>
          <input
            type="number"
            min={1}
            max={totalPages}
            value={jumpPageInput}
            onChange={(e) => setJumpPageInput(e.target.value)}
            placeholder={String(safePage)}
            className="h-8.5 w-14 rounded-lg border border-[#D4DCD7] bg-white px-2 text-center font-mono text-[13.5px] text-[#1A2620] tabular-nums focus:border-[#0D5C46] focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex h-8.5 items-center gap-1 rounded-lg px-2 font-semibold text-[#1A2620] hover:bg-[#F4F7F5] hover:text-[#0D5C46]"
          >
            <span>Aller</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </form>
      </div>
    </div>
  );
};
