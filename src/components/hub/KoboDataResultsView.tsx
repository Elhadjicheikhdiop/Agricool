import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  BarChart3,
  Calculator,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  Download,
  ExternalLink,
  Eye,
  Film,
  Filter,
  Hash,
  Image as ImageIcon,
  Layers,
  ListChecks,
  MapPin,
  Maximize2,
  Minimize2,
  Paperclip,
  Pause,
  Pencil,
  Play,
  Plus,
  Settings,
  SlidersHorizontal,
  Table2,
  Trash2,
  Type,
  Volume2,
  X,
} from 'lucide-react';
import {
  KoboExportOptions,
  KoboFormNode,
  KoboFormValues,
  KoboImportedForm,
  KoboMediaFileValue,
  KoboPhotoValue,
  KoboQuestionNode,
  KoboSubmissionRecord,
  KoboSubmissionStatus,
} from '../../types/kobo';
import {
  findCsvAttachment,
  formatKoboCell,
  getFormDetailedColumns,
  getKoboColumnRawValue,
  isAutoCalculatedField,
  KoboDetailedColumn,
  recomputeKoboCalculations,
  resolveKoboColumnValue,
  stripXlsMarkdown,
} from '../../utils/xlsformEngine';
import { DatabaseState } from '../../types/database';
import { KoboColumnSelectorList } from './KoboColumnSelectorList';
import { KoboSurveyAnalyticsView } from './KoboSurveyAnalyticsView';
import { KoboExportModal } from './KoboExportModal';

interface KoboDataResultsViewProps {
  form: KoboImportedForm;
  db?: DatabaseState;
  onStartNew: () => void;
  onEditSubmission: (submission: KoboSubmissionRecord) => void;
  onUpdateSubmission: (
    subId: string,
    patch: Partial<Pick<KoboSubmissionRecord, 'status' | 'validationComment'>>
  ) => void;
  onBulkStatusChange: (subIds: string[], status: KoboSubmissionStatus) => void;
  onBulkDelete: (subIds: string[]) => void;
  onNotify: (msg: string) => void;
}

const STATUS_META: Record<
  KoboSubmissionStatus,
  { label: string; badgeCls: string; dotCls: string }
> = {
  valide: {
    label: 'Approuvée',
    badgeCls: 'bg-[#DCF4EC] text-[#0E7454]',
    dotCls: 'bg-[#0E7454]',
  },
  en_attente: {
    label: 'En attente',
    badgeCls: 'bg-[#FDEFD5] text-[#B86A0B]',
    dotCls: 'bg-[#D97706]',
  },
  a_revoir: {
    label: 'Non approuvée',
    badgeCls: 'bg-[#FCE8E8] text-[#C43434]',
    dotCls: 'bg-[#DC2626]',
  },
};

function getColumnIcon(col: KoboDetailedColumn) {
  if (col.field && isAutoCalculatedField(col.field)) {
    return Calculator;
  }
  switch (col.type) {
    case 'select_one':
    case 'select_one_from_file':
      return CircleDot;
    case 'select_multiple':
    case 'select_multiple_from_file':
    case 'rank':
      return ListChecks;
    case 'audio':
      return Volume2;
    case 'image':
    case 'signature':
      return ImageIcon;
    case 'video':
      return Film;
    case 'file':
      return Paperclip;
    case 'geopoint':
    case 'geotrace':
    case 'geoshape':
      return MapPin;
    case 'integer':
    case 'decimal':
    case 'range':
    case 'rating':
      return Hash;
    case 'calculate':
      return Calculator;
    case 'date':
    case 'time':
    case 'datetime':
      return Calendar;
    case 'repeat':
      return Layers;
    default:
      return Type;
  }
}

function collectRepeatFields(nodes: KoboFormNode[]): KoboQuestionNode[] {
  const out: KoboQuestionNode[] = [];
  const walk = (list: KoboFormNode[]) => {
    for (const n of list) {
      if (n.kind === 'group') walk(n.children);
      else if (n.kind === 'field' && n.type !== 'note' && n.type !== 'meta') {
        out.push(n);
      }
    }
  };
  walk(nodes);
  return out;
}

type MediaPreviewModalState =
  | { kind: 'image'; title: string; src: string; subtitle?: string }
  | { kind: 'audio'; title: string; src: string; fileName: string }
  | { kind: 'video'; title: string; src: string; fileName: string }
  | {
      kind: 'repeat';
      title: string;
      rows: KoboFormValues[];
      fields: KoboQuestionNode[];
    };

export const KoboDataResultsView: React.FC<KoboDataResultsViewProps> = ({
  form,
  db,
  onStartNew,
  onEditSubmission,
  onUpdateSubmission,
  onBulkStatusChange,
  onBulkDelete,
  onNotify,
}) => {
  const allCols = useMemo(() => getFormDetailedColumns(form), [form]);

  // View tab (Tableau vs Analyse & Synthèse) & display/popover state
  const [activeResultsTab, setActiveResultsTab] = useState<'table' | 'analytics'>(
    'table'
  );
  const [displayMode, setDisplayMode] = useState<'labels' | 'codes'>('labels');
  const [hiddenCols, setHiddenCols] = useState<Record<string, boolean>>({});
  const [showMetaCols, setShowMetaCols] = useState<{
    code: boolean;
    date: boolean;
  }>({ code: false, date: false });
  const [showHideFieldsMenu, setShowHideFieldsMenu] = useState(false);
  const [showSettingsMenu, setShowSettingsMenu] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportModalSubIds, setExportModalSubIds] = useState<string[] | null>(
    null
  );
  const [showBulkStatusMenu, setShowBulkStatusMenu] = useState(false);
  const [openRowStatusId, setOpenRowStatusId] = useState<string | null>(null);
  const [exportOptions, setExportOptions] = useState<KoboExportOptions>({
    mode: 'labels',
    includeGroups: false,
    includeMeta: true,
    rankMode: 'analysis',
    includeSummarySheet: true,
  });
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Filters, sorting, selection, pagination
  const [validationSearch, setValidationSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | KoboSubmissionStatus>(
    'all'
  );
  const [columnFilters, setColumnFilters] = useState<Record<string, string>>({});
  const [sortCol, setSortCol] = useState<string>(() => allCols[0]?.name || '_submittedAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(30);

  // Detail drawer, audio & media modal
  const [inspectedSubId, setInspectedSubId] = useState<string | null>(null);
  const [draftComment, setDraftComment] = useState('');
  const [showAuditInDrawer, setShowAuditInDrawer] = useState(false);
  const [mediaModal, setMediaModal] = useState<MediaPreviewModalState | null>(
    null
  );
  const [playingAudioKey, setPlayingAudioKey] = useState<string | null>(null);
  const inlineAudioRef = useRef<HTMLAudioElement | null>(null);

  const visibleCols = useMemo(
    () => allCols.filter((c) => !hiddenCols[c.name]),
    [allCols, hiddenCols]
  );

  const selectedColSet = useMemo(
    () => new Set(visibleCols.map((c) => c.name)),
    [visibleCols]
  );

  const applySelectedColSet = (nextSet: Set<string>) => {
    const nextHidden: Record<string, boolean> = {};
    for (const c of allCols) {
      if (!nextSet.has(c.name)) nextHidden[c.name] = true;
    }
    setHiddenCols(nextHidden);
  };

  const inspectedSub = useMemo(
    () => form.submissions.find((s) => s.id === inspectedSubId) ?? null,
    [form.submissions, inspectedSubId]
  );

  const closeAllMenus = () => {
    setShowHideFieldsMenu(false);
    setShowSettingsMenu(false);
    setShowBulkStatusMenu(false);
    setOpenRowStatusId(null);
  };

  const openInspector = (sub: KoboSubmissionRecord) => {
    closeAllMenus();
    setInspectedSubId(sub.id);
    setDraftComment(sub.validationComment ?? '');
    setShowAuditInDrawer(false);
  };

  // Ensure calculated columns (including read_only + calculation) always display
  // live computed values even on older submissions saved before recalculation
  const computedBySubId = useMemo(() => {
    const map = new Map<string, KoboFormValues>();
    for (const sub of form.submissions) {
      map.set(sub.id, recomputeKoboCalculations(form, sub.values));
    }
    return map;
  }, [form]);

  const getCellText = (
    sub: KoboSubmissionRecord,
    col: KoboDetailedColumn
  ): string => {
    const resolvedValues = computedBySubId.get(sub.id) ?? sub.values;
    return resolveKoboColumnValue(col, resolvedValues, form, displayMode);
  };

  // Dropdown options per select / boolean / detached-choice column
  const columnDropdownOptions = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const col of allCols) {
      if (col.detachedKind === 'select_multiple_option') {
        map[col.name] = displayMode === 'codes' ? ['1', '0'] : ['Oui', 'Non'];
        continue;
      }
      if (col.detachedKind === 'rank_option') {
        const maxRank = Math.max(col.rankMax ?? 3, 2);
        const set = new Set<string>();
        for (let i = 1; i <= maxRank; i += 1) {
          set.add(
            displayMode === 'codes' ? String(i) : i === 1 ? '1er' : `${i}e`
          );
        }
        for (const sub of form.submissions) {
          const txt = getCellText(sub, col);
          if (txt && txt !== 'Non' && txt !== '0') set.add(txt);
        }
        set.add(displayMode === 'codes' ? '0' : 'Non');
        map[col.name] = Array.from(set);
        continue;
      }
      if (
        (col.type === 'select_one' ||
          col.type === 'select_one_from_file' ||
          col.type === 'boolean' ||
          col.type === 'acknowledge') &&
        col.detachedKind !== 'select_one_other'
      ) {
        const set = new Set<string>();
        if (col.type === 'boolean' || col.type === 'acknowledge') {
          set.add(displayMode === 'codes' ? 'true' : 'Oui');
          set.add(displayMode === 'codes' ? 'false' : 'Non');
        } else if (col.field?.fileSource) {
          const csv = findCsvAttachment(form, col.field.fileSource);
          csv?.rows.forEach((r) => {
            const code = r.name ?? r.code ?? r.id ?? '';
            const label = r.label ?? r.nom ?? code;
            if (code || label) {
              set.add(displayMode === 'codes' ? code : label);
            }
          });
        } else if (col.field?.listName && form.choices[col.field.listName]) {
          form.choices[col.field.listName].forEach((c) =>
            set.add(displayMode === 'codes' ? c.name : c.label)
          );
        }
        for (const sub of form.submissions) {
          const txt = getCellText(sub, col);
          if (txt) set.add(txt);
        }
        map[col.name] = Array.from(set);
      }
    }
    return map;
  }, [allCols, form, displayMode, computedBySubId]);

  const activeFiltersCount = useMemo(() => {
    let n = 0;
    if (statusFilter !== 'all') n += 1;
    if (validationSearch.trim()) n += 1;
    for (const v of Object.values(columnFilters)) {
      if (v.trim()) n += 1;
    }
    return n;
  }, [statusFilter, validationSearch, columnFilters]);

  // Filtered + Sorted submissions
  const processedSubmissions = useMemo(() => {
    const vq = validationSearch.trim().toLowerCase();
    const filtered = form.submissions.filter((sub) => {
      if (statusFilter !== 'all' && sub.status !== statusFilter) return false;

      if (vq) {
        const statusLbl = STATUS_META[sub.status].label.toLowerCase();
        const matchStatus = statusLbl.includes(vq);
        const matchCode = sub.code.toLowerCase().includes(vq);
        const matchName = (sub.instanceName ?? '').toLowerCase().includes(vq);
        const matchComment = (sub.validationComment ?? '')
          .toLowerCase()
          .includes(vq);
        if (!matchStatus && !matchCode && !matchName && !matchComment) {
          return false;
        }
      }

      for (const [colName, rawFilter] of Object.entries(columnFilters)) {
        const fq = rawFilter.trim().toLowerCase();
        if (!fq) continue;
        if (colName === '_code') {
          if (
            !sub.code.toLowerCase().includes(fq) &&
            !(sub.instanceName ?? '').toLowerCase().includes(fq)
          ) {
            return false;
          }
          continue;
        }
        if (colName === '_submittedAt') {
          if (!sub.submittedAt.toLowerCase().includes(fq)) return false;
          continue;
        }
        const col = allCols.find((c) => c.name === colName);
        if (!col) continue;
        const valText = getCellText(sub, col).toLowerCase();
        if (
          col.detachedKind === 'select_multiple_option' ||
          col.detachedKind === 'rank_option' ||
          col.type === 'boolean' ||
          col.type === 'acknowledge'
        ) {
          if (valText !== fq) return false;
        } else if (!valText.includes(fq)) {
          return false;
        }
      }

      return true;
    });

    return [...filtered].sort((a, b) => {
      let va = '';
      let vb = '';
      if (sortCol === '_submittedAt') {
        va = a.submittedAt;
        vb = b.submittedAt;
      } else if (sortCol === '_code') {
        va = a.code;
        vb = b.code;
      } else if (sortCol === '_status') {
        va = STATUS_META[a.status].label;
        vb = STATUS_META[b.status].label;
      } else {
        const col = allCols.find((c) => c.name === sortCol);
        if (col) {
          va = getCellText(a, col);
          vb = getCellText(b, col);
        }
      }
      const na = Number(va.replace(',', '.'));
      const nb = Number(vb.replace(',', '.'));
      const cmp =
        va !== '' && vb !== '' && Number.isFinite(na) && Number.isFinite(nb)
          ? na - nb
          : va.localeCompare(vb, 'fr', { numeric: true, sensitivity: 'base' });
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [
    form.submissions,
    statusFilter,
    validationSearch,
    columnFilters,
    sortCol,
    sortDir,
    allCols,
    displayMode,
  ]);

  const totalResults = processedSubmissions.length;
  const totalPages = Math.max(1, Math.ceil(totalResults / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const pageRows = processedSubmissions.slice(startIdx, startIdx + pageSize);

  const allOnPageSelected =
    pageRows.length > 0 && pageRows.every((r) => selectedIds.includes(r.id));

  const toggleSort = (colKey: string) => {
    if (sortCol === colKey) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortCol(colKey);
      setSortDir('asc');
    }
  };

  const toggleSelectAllPage = () => {
    if (allOnPageSelected) {
      const pageIdSet = new Set(pageRows.map((r) => r.id));
      setSelectedIds((prev) => prev.filter((id) => !pageIdSet.has(id)));
    } else {
      setSelectedIds((prev) =>
        Array.from(new Set([...prev, ...pageRows.map((r) => r.id)]))
      );
    }
  };

  const toggleRowSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const clearAllFilters = () => {
    setValidationSearch('');
    setStatusFilter('all');
    setColumnFilters({});
    setPage(1);
  };

  const toggleInlineAudio = (key: string, src: string) => {
    if (playingAudioKey === key) {
      inlineAudioRef.current?.pause();
      setPlayingAudioKey(null);
      return;
    }
    if (inlineAudioRef.current) {
      inlineAudioRef.current.pause();
    }
    const audio = new Audio(src);
    audio.onended = () => setPlayingAudioKey(null);
    audio.play().catch(() => setPlayingAudioKey(null));
    inlineAudioRef.current = audio;
    setPlayingAudioKey(key);
  };

  const renderCellContent = (
    sub: KoboSubmissionRecord,
    col: KoboDetailedColumn
  ) => {
    const resolvedValues = computedBySubId.get(sub.id) ?? sub.values;
    const rawVal = getKoboColumnRawValue(col, resolvedValues);

    // DETACHED SELECT_MULTIPLE OPTION / BOOLEAN / ACKNOWLEDGE cell: crisp Oui / Non (or 1 / 0)
    if (
      col.detachedKind === 'select_multiple_option' ||
      col.type === 'boolean' ||
      col.type === 'acknowledge'
    ) {
      const text = getCellText(sub, col);
      if (!text) return <span className="text-[#C0CCD6]">—</span>;
      const isPositive = text === 'Oui' || text === '1' || text === 'true';
      const isNegative = text === 'Non' || text === '0' || text === 'false';
      if (isPositive || isNegative) {
        return (
          <div className="flex justify-center">
            <span
              className={`inline-flex h-6 min-w-[44px] items-center justify-center rounded px-2 text-[12px] ${
                isPositive
                  ? 'bg-[#DCF4EC] font-bold text-[#0E7454]'
                  : 'bg-[#F3F6F8] font-medium text-[#8B9AA8]'
              }`}
            >
              {text}
            </span>
          </div>
        );
      }
    }

    // DETACHED RANK OPTION cell: crisp 1er / 2e / 3e... or Non (0 in codes mode)
    if (col.detachedKind === 'rank_option') {
      const text = getCellText(sub, col);
      if (!text) return <span className="text-[#C0CCD6]">—</span>;
      const isUnranked = text === 'Non' || text === '0';
      const isFirst = text === '1er' || text === '1';
      const isTopThree =
        text === '2e' || text === '3e' || text === '2' || text === '3';
      return (
        <div className="flex justify-center">
          <span
            className={`inline-flex h-6 min-w-[44px] items-center justify-center rounded px-2 text-[12px] ${
              isUnranked
                ? 'bg-[#F3F6F8] font-medium text-[#8B9AA8]'
                : isFirst
                  ? 'bg-[#DCF4EC] font-bold text-[#0E7454]'
                  : isTopThree
                    ? 'bg-[#E6F4FB] font-bold text-[#156598]'
                    : 'bg-[#EEF2F6] font-semibold text-[#334155]'
            }`}
          >
            {text}
          </span>
        </div>
      );
    }

    // DETACHED GEOPOINT / GEOTRACE / GEOSHAPE PART cell: clean tabular numeric value
    if (
      col.detachedKind === 'geopoint_part' ||
      col.detachedKind === 'geotrace_part' ||
      col.detachedKind === 'geoshape_part'
    ) {
      const text = getCellText(sub, col);
      if (!text) return <span className="text-[#C0CCD6]">—</span>;
      return (
        <span className="font-mono text-[12.5px] tabular-nums text-[#2B3744]">
          {text}
        </span>
      );
    }

    // AUDIO cell: crisp Play triangle + blue "Ouvrir ↗" button
    if (col.type === 'audio') {
      const mf = rawVal as KoboMediaFileValue | undefined;
      if (!mf?.dataUrl) return <span className="text-[#A0AEB8]">—</span>;
      const aKey = `${sub.id}-${col.name}`;
      const isPlaying = playingAudioKey === aKey;
      return (
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => toggleInlineAudio(aKey, mf.dataUrl)}
            title={isPlaying ? 'Mettre en pause' : 'Écouter l’audio'}
            className="inline-flex h-7 w-7 items-center justify-center rounded text-[#165A8A] hover:bg-[#E8F3FA]"
          >
            {isPlaying ? (
              <Pause className="h-4 w-4 fill-current" />
            ) : (
              <Play className="h-4 w-4 fill-current" />
            )}
          </button>
          <button
            type="button"
            onClick={() =>
              setMediaModal({
                kind: 'audio',
                title: col.label,
                src: mf.dataUrl,
                fileName: mf.name,
              })
            }
            className="inline-flex h-7 items-center gap-1.5 rounded-[5px] bg-[#1F8CEB] px-3 text-[12.5px] font-semibold text-white hover:bg-[#1777CC] transition-colors"
          >
            <span>Ouvrir</span>
            <ExternalLink className="h-3 w-3" />
          </button>
        </div>
      );
    }

    // IMAGE / SIGNATURE cell: centered navy photo icon
    if (col.type === 'image' || col.type === 'signature') {
      const src =
        col.type === 'image'
          ? (rawVal as KoboPhotoValue | undefined)?.dataUrl
          : typeof rawVal === 'string' && rawVal.startsWith('data:image/')
            ? rawVal
            : undefined;
      if (!src) return <span className="text-[#A0AEB8]">—</span>;
      return (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() =>
              setMediaModal({
                kind: 'image',
                title: col.label,
                src,
                subtitle: `${sub.code} · ${sub.submittedAt}`,
              })
            }
            title="Afficher la photo"
            className="inline-flex h-7 w-7 items-center justify-center rounded text-[#165A8A] hover:bg-[#E8F3FA] transition-colors"
          >
            <ImageIcon className="h-4.5 w-4.5" />
          </button>
        </div>
      );
    }

    // VIDEO cell
    if (col.type === 'video') {
      const mf = rawVal as KoboMediaFileValue | undefined;
      if (!mf?.dataUrl) return <span className="text-[#A0AEB8]">—</span>;
      return (
        <button
          type="button"
          onClick={() =>
            setMediaModal({
              kind: 'video',
              title: col.label,
              src: mf.dataUrl,
              fileName: mf.name,
            })
          }
          className="inline-flex h-7 items-center gap-1.5 rounded-[5px] bg-[#EAF4FB] px-2.5 text-[12px] font-semibold text-[#165A8A] hover:bg-[#DCEEF9]"
        >
          <Film className="h-3.5 w-3.5" />
          <span>Lire vidéo</span>
        </button>
      );
    }

    // FILE cell
    if (col.type === 'file') {
      const mf = rawVal as KoboMediaFileValue | undefined;
      if (!mf?.dataUrl) return <span className="text-[#A0AEB8]">—</span>;
      return (
        <a
          href={mf.dataUrl}
          download={mf.name}
          className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#165A8A] hover:underline max-w-[180px] truncate"
        >
          <Paperclip className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{mf.name}</span>
        </a>
      );
    }

    // Standard text / select / number / date / rank cell
    const text = getCellText(sub, col);
    if (!text) return <span className="text-[#A0AEB8]">—</span>;
    const showExpandBtn =
      text.length > 26 || col.name === sortCol || col.type === 'text';

    return (
      <div className="flex items-center justify-between gap-2 max-w-[240px]">
        <span className="truncate text-[#2B3744]" title={text}>
          {text}
        </span>
        {showExpandBtn && (
          <button
            type="button"
            onClick={() => openInspector(sub)}
            title="Voir la réponse complète"
            className="shrink-0 text-[#165A8A]/75 hover:text-[#165A8A] transition-colors"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    );
  };

  const hiddenCount = Object.values(hiddenCols).filter(Boolean).length;

  const wrapperCls = isFullscreen
    ? 'fixed inset-0 z-50 flex flex-col bg-white'
    : 'flex flex-1 flex-col bg-white lg:min-h-0 lg:overflow-hidden';

  return (
    <div className={wrapperCls}>
      {/* ====================================================================
          SUB-TOOLBAR (Matches screenshot: Masquer les champs | N sélectionnée(s) × | Changer le statut ▾ | Modifier ✎ | Supprimer 🗑 ... Exporter | Plein écran | Paramètres)
         ==================================================================== */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#E2E8ED] bg-white px-4 sm:px-5 py-2.5 shrink-0">
        {/* Left Controls: Tableau / Analyse Tabs + Hierarchical Column Selector + Bulk Actions */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Segmented View Switcher: Tableau vs Analyse & Synthèse */}
          <div className="inline-flex rounded-lg border border-[#D4DDE4] bg-[#F4F7FA] p-0.5 text-[12.5px]">
            <button
              type="button"
              onClick={() => {
                closeAllMenus();
                setActiveResultsTab('table');
              }}
              className={`inline-flex h-7.5 items-center gap-1.5 rounded-md px-2.5 font-semibold transition-colors whitespace-nowrap ${
                activeResultsTab === 'table'
                  ? 'bg-white text-[#156598] shadow-2xs'
                  : 'text-[#5E6E7D] hover:text-[#1D2834]'
              }`}
            >
              <Table2 className="h-3.5 w-3.5" />
              <span>Tableau</span>
            </button>
            <button
              type="button"
              onClick={() => {
                closeAllMenus();
                setActiveResultsTab('analytics');
              }}
              className={`inline-flex h-7.5 items-center gap-1.5 rounded-md px-2.5 font-semibold transition-colors whitespace-nowrap ${
                activeResultsTab === 'analytics'
                  ? 'bg-white text-[#0D5C46] shadow-2xs'
                  : 'text-[#5E6E7D] hover:text-[#1D2834]'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              <span>Analyse & Synthèse</span>
            </button>
          </div>

          {/* Hierarchical Column Selector (synced across Table, Analytics & Export) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                const next = !showHideFieldsMenu;
                closeAllMenus();
                setShowHideFieldsMenu(next);
              }}
              className={`inline-flex h-8.5 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-semibold transition-colors whitespace-nowrap ${
                hiddenCount > 0 || showHideFieldsMenu
                  ? 'bg-[#EAF4FB] text-[#156598]'
                  : 'text-[#156598] hover:bg-[#F1F6FA]'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Colonnes</span>
              <span
                className={`rounded px-1.5 py-0.2 font-mono text-[11px] tabular-nums ${
                  hiddenCount > 0
                    ? 'bg-[#156598] text-white'
                    : 'bg-[#E7F0F7] text-[#156598]'
                }`}
              >
                {visibleCols.length}/{allCols.length}
              </span>
            </button>

            {showHideFieldsMenu && (
              <div className="fixed inset-x-3 top-24 sm:absolute sm:inset-x-auto sm:left-0 sm:top-10 z-40 w-auto sm:w-[410px] rounded-xl border border-[#D4DDE4] bg-white p-3 shadow-2xl space-y-2.5">
                <div className="flex items-center justify-between border-b border-[#E7EDF2] pb-2">
                  <div>
                    <span className="block text-[12.5px] font-bold text-[#253240]">
                      Sélection des colonnes ({visibleCols.length}/{allCols.length})
                    </span>
                    <span className="block text-[11px] text-[#6F7E8D]">
                      S’applique au Tableau, à l’Analyse et à l’Export
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowHideFieldsMenu(false)}
                    className="text-[#6F7E8D] hover:text-[#253240]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <KoboColumnSelectorList
                  allCols={allCols}
                  selectedSet={selectedColSet}
                  onChangeSelected={applySelectedColSet}
                  metaToggle={
                    activeResultsTab === 'table'
                      ? {
                          showCode: showMetaCols.code,
                          showDate: showMetaCols.date,
                          onChangeCode: (checked) =>
                            setShowMetaCols((p) => ({ ...p, code: checked })),
                          onChangeDate: (checked) =>
                            setShowMetaCols((p) => ({ ...p, date: checked })),
                        }
                      : undefined
                  }
                  maxHeightCls="max-h-80"
                />
              </div>
            )}
          </div>

          {/* Bulk Selection Strip (Table view only) */}
          {activeResultsTab === 'table' && selectedIds.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#EEF2F6] px-2.5 text-[13px] font-medium text-[#344250]">
                <span className="font-mono font-semibold tabular-nums">
                  {selectedIds.length}
                </span>{' '}
                sélectionnée{selectedIds.length > 1 ? 's' : ''}
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  aria-label="Effacer la sélection"
                  className="ml-0.5 rounded p-0.5 text-[#5E6E7D] hover:bg-[#DCE4EC] hover:text-[#1D2834]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </span>

              {/* Changer le statut ▾ */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    const next = !showBulkStatusMenu;
                    closeAllMenus();
                    setShowBulkStatusMenu(next);
                  }}
                  className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-[13px] font-semibold text-[#156598] hover:bg-[#F1F6FA] whitespace-nowrap"
                >
                  <span>Changer le statut</span>
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>
                {showBulkStatusMenu && (
                  <div className="absolute left-0 top-9 z-30 w-44 rounded-lg border border-[#D4DDE4] bg-white p-1 shadow-xl">
                    {(
                      [
                        ['valide', 'Approuvée'],
                        ['en_attente', 'En attente'],
                        ['a_revoir', 'Non approuvée'],
                      ] as const
                    ).map(([st, lbl]) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => {
                          onBulkStatusChange(selectedIds, st);
                          setShowBulkStatusMenu(false);
                        }}
                        className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-[12.5px] font-medium text-[#253240] hover:bg-[#F4F7FA]"
                      >
                        <span
                          className={`h-2 w-2 rounded-full ${STATUS_META[st].dotCls}`}
                        />
                        <span>{lbl}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Modifier ✎ */}
              <button
                type="button"
                onClick={() => {
                  const target = form.submissions.find(
                    (s) => s.id === selectedIds[0]
                  );
                  if (target) onEditSubmission(target);
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#EAF4FB] px-3 text-[13px] font-semibold text-[#156598] hover:bg-[#DCEEF9] transition-colors whitespace-nowrap"
              >
                <span>Modifier</span>
                <Pencil className="h-3.5 w-3.5" />
              </button>

              {/* Supprimer 🗑 */}
              <button
                type="button"
                onClick={() => {
                  onBulkDelete(selectedIds);
                  setSelectedIds([]);
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#FDECEC] px-3 text-[13px] font-semibold text-[#C43434] hover:bg-[#FADADA] transition-colors whitespace-nowrap"
              >
                <span>Supprimer</span>
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {activeResultsTab === 'table' && activeFiltersCount > 0 && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="inline-flex h-8 items-center gap-1 rounded-md bg-[#FDF0D5] px-2.5 text-[12px] font-semibold text-[#9C5708] hover:bg-[#FCE4B5]"
            >
              <X className="h-3.5 w-3.5" />
              <span>Effacer filtres ({activeFiltersCount})</span>
            </button>
          )}
        </div>

        {/* Right Controls: Exporter Modal Trigger + Fullscreen + Settings Gear */}
        <div className="flex items-center gap-2">
          {form.submissions.length > 0 && (
            <button
              type="button"
              onClick={() => {
                closeAllMenus();
                setExportModalSubIds(processedSubmissions.map((s) => s.id));
                setShowExportModal(true);
              }}
              className="inline-flex h-8.5 items-center gap-1.5 rounded-md border border-[#D4DDE4] bg-white px-2.5 text-[12.5px] font-semibold text-[#344250] hover:bg-[#ECF8F3] hover:border-[#0D5C46]/40 hover:text-[#0D5C46] transition-colors"
            >
              <Download className="h-3.5 w-3.5 text-[#0D5C46]" />
              <span className="hidden sm:inline">Exporter</span>
            </button>
          )}

          {/* Fullscreen icon (matches screenshot) */}
          <button
            type="button"
            onClick={() => setIsFullscreen((v) => !v)}
            title={isFullscreen ? 'Quitter le plein écran' : 'Plein écran'}
            className="inline-flex h-8.5 w-8.5 items-center justify-center rounded-md text-[#475666] hover:bg-[#EEF2F6] hover:text-[#1D2834]"
          >
            {isFullscreen ? (
              <Minimize2 className="h-4.5 w-4.5" />
            ) : (
              <Maximize2 className="h-4.5 w-4.5" />
            )}
          </button>

          {/* Table Display Settings Gear (matches screenshot) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                const next = !showSettingsMenu;
                closeAllMenus();
                setShowSettingsMenu(next);
              }}
              title="Options d’affichage du tableau"
              className={`inline-flex h-8.5 w-8.5 items-center justify-center rounded-md transition-colors ${
                showSettingsMenu
                  ? 'bg-[#EAF4FB] text-[#156598]'
                  : 'text-[#475666] hover:bg-[#EEF2F6] hover:text-[#1D2834]'
              }`}
            >
              <Settings className="h-4.5 w-4.5" />
            </button>

            {showSettingsMenu && (
              <div className="fixed inset-x-3 top-24 sm:absolute sm:inset-x-auto sm:right-0 sm:top-10 z-40 w-auto sm:w-64 rounded-xl border border-[#D4DDE4] bg-white p-3.5 shadow-2xl space-y-3">
                <div className="flex items-center justify-between border-b border-[#E7EDF2] pb-2">
                  <span className="text-[12.5px] font-bold text-[#253240]">
                    Affichage du tableau
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowSettingsMenu(false)}
                    className="text-[#6F7E8D] hover:text-[#253240]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="space-y-1.5">
                  <span className="block text-[11.5px] font-semibold text-[#5E6E7D]">
                    Format des valeurs
                  </span>
                  <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#EEF2F6] p-1 text-[12px]">
                    <button
                      type="button"
                      onClick={() => setDisplayMode('labels')}
                      className={`rounded-md py-1.5 font-semibold transition-colors ${
                        displayMode === 'labels'
                          ? 'bg-white text-[#1D2834] shadow-2xs'
                          : 'text-[#5E6E7D]'
                      }`}
                    >
                      Libellés
                    </button>
                    <button
                      type="button"
                      onClick={() => setDisplayMode('codes')}
                      className={`rounded-md py-1.5 font-semibold transition-colors ${
                        displayMode === 'codes'
                          ? 'bg-white text-[#1D2834] shadow-2xs'
                          : 'text-[#5E6E7D]'
                      }`}
                    >
                      Codes XML
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5 border-t border-[#E7EDF2] pt-2.5 text-[12.5px]">
                  <span className="block text-[11.5px] font-semibold text-[#5E6E7D]">
                    Colonnes système
                  </span>
                  <label className="flex cursor-pointer items-center gap-2 py-0.5">
                    <input
                      type="checkbox"
                      checked={showMetaCols.code}
                      onChange={(e) =>
                        setShowMetaCols((p) => ({ ...p, code: e.target.checked }))
                      }
                      className="h-4 w-4 accent-[#0D5C46]"
                    />
                    <span className="text-[#253240]">Code & Nom de fiche</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 py-0.5">
                    <input
                      type="checkbox"
                      checked={showMetaCols.date}
                      onChange={(e) =>
                        setShowMetaCols((p) => ({ ...p, date: e.target.checked }))
                      }
                      className="h-4 w-4 accent-[#0D5C46]"
                    />
                    <span className="text-[#253240]">Date d’envoi</span>
                  </label>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ====================================================================
          MAIN BODY: ANALYSE & SYNTHÈSE VIEW OR SPREADSHEET TABLE VIEW
         ==================================================================== */}
      {activeResultsTab === 'analytics' && form.submissions.length > 0 ? (
        <KoboSurveyAnalyticsView
          form={form}
          db={db}
          allCols={allCols}
          selectedColNames={selectedColSet}
          computedBySubId={computedBySubId}
          statusFilter={statusFilter}
          onChangeStatusFilter={(st) => {
            setStatusFilter(st);
            setPage(1);
          }}
          onOpenColumnSelector={() => {
            closeAllMenus();
            setShowHideFieldsMenu(true);
          }}
          onOpenExportModal={(ids) => {
            closeAllMenus();
            setExportModalSubIds(ids);
            setShowExportModal(true);
          }}
        />
      ) : (
      <div
        className="flex-1 min-h-0 overflow-auto crm-scroll bg-white"
        onClick={() => {
          if (openRowStatusId) setOpenRowStatusId(null);
        }}
      >
        {form.submissions.length === 0 ? (
          <div className="px-6 py-20 text-center space-y-3">
            <Table2 className="mx-auto h-10 w-10 text-[#97A6B4]" />
            <p className="font-display text-[17px] font-bold text-[#253240]">
              Aucune soumission enregistrée pour cette enquête
            </p>
            <p className="mx-auto max-w-md text-[13.5px] text-[#5E6E7D]">
              Remplissez le formulaire pour enregistrer votre première réponse. Elle apparaîtra instantanément ici pour lecture, validation et modification.
            </p>
            <button
              type="button"
              onClick={onStartNew}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#0D5C46] px-4 text-[13.5px] font-semibold text-white hover:bg-[#0A4A38]"
            >
              <Plus className="h-4 w-4" />
              <span>Nouvelle réponse</span>
            </button>
          </div>
        ) : (
          <>
            {/* MOBILE & TABLET CARDS (< xl) — zero horizontal scroll */}
            <div className="xl:hidden divide-y divide-[#DCE3E8] dark:divide-[#24302A]">
              <div className="flex flex-wrap items-center gap-1.5 bg-[#F7F9FA] dark:bg-[#131916] px-4 py-2.5">
                {(
                  [
                    ['all', 'Toutes'],
                    ['valide', 'Approuvées'],
                    ['en_attente', 'En attente'],
                    ['a_revoir', 'Non approuvées'],
                  ] as const
                ).map(([st, lbl]) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => {
                      setStatusFilter(st);
                      setPage(1);
                    }}
                    className={`rounded-md px-2.5 py-1 text-[12px] font-semibold whitespace-nowrap ${
                      statusFilter === st
                        ? 'bg-[#0D5C46] text-white'
                        : 'bg-white border border-[#D4DDE4] text-[#475666]'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              {pageRows.length === 0 ? (
                <div className="px-4 py-12 text-center text-[13.5px] text-[#5E6E7D]">
                  Aucun résultat ne correspond à vos filtres.
                </div>
              ) : (
                pageRows.map((sub) => {
                  const checked = selectedIds.includes(sub.id);
                  return (
                    <div
                      key={sub.id}
                      className={`p-4 space-y-3 ${
                        checked ? 'bg-[#EDF7FB]' : 'bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label className="flex items-center gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleRowSelect(sub.id)}
                            className="h-4.5 w-4.5 rounded accent-[#1F7CC1]"
                          />
                          <div className="min-w-0">
                            <span className="font-mono text-[13px] font-bold text-[#156598]">
                              {sub.code}
                            </span>
                            {sub.instanceName && (
                              <span className="ml-1.5 text-[12.5px] font-medium text-[#253240] truncate">
                                {sub.instanceName}
                              </span>
                            )}
                            <span className="block font-mono text-[11.5px] text-[#6F7E8D]">
                              {sub.submittedAt}
                            </span>
                          </div>
                        </label>

                        <select
                          aria-label={`Statut de ${sub.code}`}
                          value={sub.status}
                          onChange={(e) =>
                            onUpdateSubmission(sub.id, {
                              status: e.target.value as KoboSubmissionStatus,
                            })
                          }
                          className={`h-7.5 rounded-md px-2.5 text-[12px] font-semibold focus:outline-none ${
                            STATUS_META[sub.status].badgeCls
                          }`}
                        >
                          <option value="valide">Approuvée</option>
                          <option value="en_attente">En attente</option>
                          <option value="a_revoir">Non approuvée</option>
                        </select>
                      </div>

                      <div className="grid grid-cols-2 gap-x-3 gap-y-2 text-[13px]">
                        {visibleCols.slice(0, 4).map((col) => (
                          <div key={col.name} className="min-w-0">
                            <p className="text-[11px] text-[#6F7E8D] truncate">
                              {col.subLabel ?? col.label}
                            </p>
                            <p className="font-medium text-[#253240] truncate">
                              {getCellText(sub, col) || '—'}
                            </p>
                          </div>
                        ))}
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => openInspector(sub)}
                          className="inline-flex h-8.5 items-center gap-1.5 rounded-md border border-[#D4DDE4] bg-white px-3 text-[12.5px] font-semibold text-[#253240]"
                        >
                          <Eye className="h-3.5 w-3.5 text-[#156598]" />
                          <span>Lire</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditSubmission(sub)}
                          className="inline-flex h-8.5 items-center gap-1.5 rounded-md bg-[#EAF4FB] px-3 text-[12.5px] font-semibold text-[#156598]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>Modifier</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* DESKTOP SPREADSHEET GRID (>= xl) */}
            <div className="hidden xl:block">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead className="sticky top-0 z-20 bg-[#F7F9FB] shadow-[inset_0_-1px_0_#DDE4EA]">
                  <tr>
                    {/* Sticky Leftmost Meta/Select Header Cell */}
                    <th className="sticky left-0 z-30 w-[104px] min-w-[104px] border-r border-[#E2E8ED] bg-[#F7F9FB] px-3 py-3 align-top font-normal">
                      <div className="flex h-full flex-col justify-between gap-3">
                        <div className="text-[11.5px] leading-snug text-[#5B6B7A] tabular-nums">
                          <span className="block font-mono">
                            {totalResults === 0
                              ? '0'
                              : `${startIdx + 1} - ${Math.min(
                                  startIdx + pageSize,
                                  totalResults
                                )}`}
                          </span>
                          <span className="block font-bold text-[#253240]">
                            {totalResults} résultat{totalResults > 1 ? 's' : ''}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 pt-1">
                          <input
                            type="checkbox"
                            aria-label="Tout sélectionner sur cette page"
                            checked={allOnPageSelected}
                            onChange={toggleSelectAllPage}
                            className="h-4 w-4 rounded-[3px] accent-[#1F7CC1] cursor-pointer"
                          />
                          <button
                            type="button"
                            onClick={clearAllFilters}
                            title={
                              activeFiltersCount > 0
                                ? 'Effacer tous les filtres'
                                : 'Filtres de colonnes actifs'
                            }
                            className={`rounded p-0.5 transition-colors ${
                              activeFiltersCount > 0
                                ? 'text-[#156598]'
                                : 'text-[#5B6B7A]'
                            }`}
                          >
                            <Filter className="h-3.5 w-3.5 fill-current" />
                          </button>
                        </div>
                      </div>
                    </th>

                    {/* Validation Column Header */}
                    <th
                      className={`min-w-[162px] border-r border-[#E2E8ED] px-3 py-3 align-top font-normal ${
                        sortCol === '_status' ? 'bg-[#D9F2F0]' : 'bg-[#F7F9FB]'
                      }`}
                    >
                      <div className="flex h-full min-h-[82px] flex-col justify-between gap-2.5">
                        <button
                          type="button"
                          onClick={() => toggleSort('_status')}
                          className="flex items-start justify-between gap-1 text-left text-[12.5px] font-semibold text-[#2E3C49] hover:text-[#156598]"
                        >
                          <span>Validation</span>
                          <span className="mt-0.5 flex items-center gap-1 shrink-0">
                            {sortCol === '_status' &&
                              (sortDir === 'asc' ? (
                                <ArrowUpNarrowWide className="h-3.5 w-3.5 text-[#0E8A78]" />
                              ) : (
                                <ArrowDownWideNarrow className="h-3.5 w-3.5 text-[#0E8A78]" />
                              ))}
                            <ChevronDown className="h-3.5 w-3.5 text-[#5B6B7A]" />
                          </span>
                        </button>
                        <input
                          type="text"
                          value={validationSearch}
                          onChange={(e) => {
                            setValidationSearch(e.target.value);
                            setPage(1);
                          }}
                          placeholder="Rechercher"
                          className="h-8.5 w-full rounded-[5px] border border-[#D2DBE2] bg-white px-2.5 text-[12.5px] text-[#253240] placeholder:text-[#8E9CA8] focus:border-[#156598] focus:outline-none"
                        />
                      </div>
                    </th>

                    {/* Optional Code / Instance Name Column */}
                    {showMetaCols.code && (
                      <th
                        className={`min-w-[155px] border-r border-[#E2E8ED] px-3 py-3 align-top font-normal ${
                          sortCol === '_code' ? 'bg-[#D9F2F0]' : 'bg-[#F7F9FB]'
                        }`}
                      >
                        <div className="flex h-full min-h-[82px] flex-col justify-between gap-2.5">
                          <button
                            type="button"
                            onClick={() => toggleSort('_code')}
                            className="flex items-start justify-between gap-1 text-left text-[12.5px] font-semibold text-[#2E3C49] hover:text-[#156598]"
                          >
                            <span>Fiche / Nom</span>
                            <ChevronDown className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#5B6B7A]" />
                          </button>
                          <input
                            type="text"
                            value={columnFilters._code ?? ''}
                            onChange={(e) => {
                              setColumnFilters((p) => ({
                                ...p,
                                _code: e.target.value,
                              }));
                              setPage(1);
                            }}
                            placeholder="Rechercher"
                            className="h-8.5 w-full rounded-[5px] border border-[#D2DBE2] bg-white px-2.5 text-[12.5px] text-[#253240] placeholder:text-[#8E9CA8] focus:border-[#156598] focus:outline-none"
                          />
                        </div>
                      </th>
                    )}

                    {/* Optional Date Column */}
                    {showMetaCols.date && (
                      <th
                        className={`min-w-[155px] border-r border-[#E2E8ED] px-3 py-3 align-top font-normal ${
                          sortCol === '_submittedAt'
                            ? 'bg-[#D9F2F0]'
                            : 'bg-[#F7F9FB]'
                        }`}
                      >
                        <div className="flex h-full min-h-[82px] flex-col justify-between gap-2.5">
                          <button
                            type="button"
                            onClick={() => toggleSort('_submittedAt')}
                            className="flex items-start justify-between gap-1 text-left text-[12.5px] font-semibold text-[#2E3C49] hover:text-[#156598]"
                          >
                            <span className="inline-flex items-center gap-1.5">
                              <Calendar className="h-3.5 w-3.5 text-[#5B6B7A]" />
                              <span>Date d’envoi</span>
                            </span>
                            <ChevronDown className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#5B6B7A]" />
                          </button>
                          <input
                            type="text"
                            value={columnFilters._submittedAt ?? ''}
                            onChange={(e) => {
                              setColumnFilters((p) => ({
                                ...p,
                                _submittedAt: e.target.value,
                              }));
                              setPage(1);
                            }}
                            placeholder="AAAA-MM-JJ"
                            className="h-8.5 w-full rounded-[5px] border border-[#D2DBE2] bg-white px-2.5 text-[12.5px] text-[#253240] placeholder:text-[#8E9CA8] focus:border-[#156598] focus:outline-none"
                          />
                        </div>
                      </th>
                    )}

                    {/* Dynamic Survey Field Columns (Detached & Numbered per Form Structure) */}
                    {visibleCols.map((col) => {
                      const Icon = getColumnIcon(col);
                      const isSorted = sortCol === col.name;
                      const dropdownOpts = columnDropdownOptions[col.name];
                      const isMediaCol =
                        col.type === 'image' ||
                        col.type === 'signature' ||
                        col.type === 'audio' ||
                        col.type === 'video' ||
                        col.type === 'file';
                      const isCompactDetached =
                        col.detachedKind === 'select_multiple_option' ||
                        col.detachedKind === 'rank_option' ||
                        col.detachedKind === 'geopoint_part' ||
                        col.detachedKind === 'geotrace_part' ||
                        col.detachedKind === 'geoshape_part';

                      return (
                        <th
                          key={col.name}
                          className={`${
                            isCompactDetached
                              ? 'min-w-[155px] max-w-[215px]'
                              : 'min-w-[195px] max-w-[260px]'
                          } border-r border-[#E2E8ED] px-3 py-3 align-top font-normal transition-colors ${
                            isSorted ? 'bg-[#D9F2F0]' : 'bg-[#F7F9FB]'
                          }`}
                        >
                          <div className="flex h-full min-h-[86px] flex-col justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => toggleSort(col.name)}
                              className="flex items-start justify-between gap-1.5 text-left hover:text-[#156598]"
                              title={
                                col.groupPath
                                  ? `${col.groupPath} › ${col.label} (${col.name})`
                                  : `${col.label} (${col.name})`
                              }
                            >
                              <span className="flex items-start gap-1.5 min-w-0">
                                <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#5B6B7A]" />
                                {displayMode === 'codes' ? (
                                  <span className="line-clamp-3 font-mono text-[12px] font-semibold leading-[1.35] text-[#2E3C49] break-all">
                                    {col.name}
                                  </span>
                                ) : col.parentLabel && col.subLabel ? (
                                  <span className="block min-w-0 space-y-0.5">
                                    <span className="block truncate text-[11px] font-medium text-[#6C7C8B]">
                                      {col.parentLabel}
                                    </span>
                                    <span className="block line-clamp-2 text-[12.5px] font-semibold leading-[1.3] text-[#22303D]">
                                      {col.subLabel}
                                    </span>
                                  </span>
                                ) : (
                                  <span className="line-clamp-3 text-[12.5px] font-semibold leading-[1.35] text-[#2E3C49]">
                                    {col.label}
                                  </span>
                                )}
                              </span>
                              <span className="mt-0.5 flex items-center gap-1 shrink-0">
                                {isSorted &&
                                  (sortDir === 'asc' ? (
                                    <ArrowUpNarrowWide className="h-3.5 w-3.5 text-[#0E8A78]" />
                                  ) : (
                                    <ArrowDownWideNarrow className="h-3.5 w-3.5 text-[#0E8A78]" />
                                  ))}
                                <ChevronDown className="h-3.5 w-3.5 text-[#5B6B7A]" />
                              </span>
                            </button>

                            {!isMediaCol ? (
                              dropdownOpts && dropdownOpts.length > 0 ? (
                                <select
                                  aria-label={`Filtrer ${col.label}`}
                                  value={columnFilters[col.name] ?? ''}
                                  onChange={(e) => {
                                    setColumnFilters((p) => ({
                                      ...p,
                                      [col.name]: e.target.value,
                                    }));
                                    setPage(1);
                                  }}
                                  className="h-8.5 w-full rounded-[5px] border border-[#D2DBE2] bg-white px-2 text-[12.5px] text-[#465564] focus:border-[#156598] focus:outline-none cursor-pointer"
                                >
                                  <option value="">Tout afficher</option>
                                  {dropdownOpts.map((opt) => (
                                    <option key={opt} value={opt}>
                                      {opt}
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <input
                                  type="text"
                                  value={columnFilters[col.name] ?? ''}
                                  onChange={(e) => {
                                    setColumnFilters((p) => ({
                                      ...p,
                                      [col.name]: e.target.value,
                                    }));
                                    setPage(1);
                                  }}
                                  placeholder="Rechercher"
                                  className="h-8.5 w-full rounded-[5px] border border-[#D2DBE2] bg-white px-2.5 text-[12.5px] text-[#253240] placeholder:text-[#8E9CA8] focus:border-[#156598] focus:outline-none"
                                />
                              )
                            ) : (
                              <div className="h-8.5" />
                            )}
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>

                <tbody className="divide-y divide-[#E7EDF2]">
                  {pageRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={
                          visibleCols.length +
                          2 +
                          (showMetaCols.code ? 1 : 0) +
                          (showMetaCols.date ? 1 : 0)
                        }
                        className="px-6 py-14 text-center text-[13.5px] text-[#5E6E7D]"
                      >
                        Aucune réponse ne correspond aux filtres actifs.
                      </td>
                    </tr>
                  ) : (
                    pageRows.map((sub) => {
                      const isSelected = selectedIds.includes(sub.id);
                      const statusOpen = openRowStatusId === sub.id;
                      return (
                        <tr
                          key={sub.id}
                          className={`transition-colors ${
                            isSelected
                              ? 'bg-[#F0F7FC]'
                              : 'bg-white hover:bg-[#F9FBFD]'
                          }`}
                        >
                          {/* Sticky Leftmost Actions Cell: Checkbox + Eye + Pencil */}
                          <td
                            className={`sticky left-0 z-10 border-r border-[#E7EDF2] px-3 py-2.5 whitespace-nowrap ${
                              isSelected ? 'bg-[#F0F7FC]' : 'bg-white'
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                aria-label={`Sélectionner ${sub.code}`}
                                checked={isSelected}
                                onChange={() => toggleRowSelect(sub.id)}
                                className="h-4 w-4 rounded-[3px] accent-[#1F7CC1] cursor-pointer"
                              />
                              <button
                                type="button"
                                onClick={() => openInspector(sub)}
                                title="Lire la fiche complète"
                                className="inline-flex h-6.5 w-6.5 items-center justify-center rounded text-[#6F7E8D] hover:bg-[#EAF4FB] hover:text-[#156598]"
                              >
                                <Eye className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onEditSubmission(sub)}
                                title="Modifier cette réponse"
                                className="inline-flex h-6.5 w-6.5 items-center justify-center rounded text-[#6F7E8D] hover:bg-[#EAF4FB] hover:text-[#156598]"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>

                          {/* Validation Soft Badge + Subtle Caret Dropdown (exact match to screenshot) */}
                          <td
                            className={`relative border-r border-[#E7EDF2] px-3 py-2 whitespace-nowrap ${
                              sortCol === '_status' ? 'bg-[#ECF8F7]' : ''
                            }`}
                          >
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenRowStatusId(statusOpen ? null : sub.id);
                              }}
                              className="flex w-full items-center justify-between gap-2 text-left group"
                            >
                              <span
                                className={`inline-flex items-center rounded-[5px] px-2.5 py-1 text-[12px] font-semibold ${
                                  STATUS_META[sub.status].badgeCls
                                }`}
                              >
                                {STATUS_META[sub.status].label}
                              </span>
                              <ChevronDown className="h-3.5 w-3.5 text-[#7E8D9B] group-hover:text-[#253240]" />
                            </button>

                            {statusOpen && (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="absolute left-3 top-10 z-30 w-40 rounded-lg border border-[#D4DDE4] bg-white p-1 shadow-xl"
                              >
                                {(
                                  [
                                    ['valide', 'Approuvée'],
                                    ['en_attente', 'En attente'],
                                    ['a_revoir', 'Non approuvée'],
                                  ] as const
                                ).map(([st, lbl]) => (
                                  <button
                                    key={st}
                                    type="button"
                                    onClick={() => {
                                      onUpdateSubmission(sub.id, { status: st });
                                      setOpenRowStatusId(null);
                                    }}
                                    className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-[12px] font-semibold text-[#253240] hover:bg-[#F4F7FA]"
                                  >
                                    <span className="flex items-center gap-2">
                                      <span
                                        className={`h-2 w-2 rounded-full ${STATUS_META[st].dotCls}`}
                                      />
                                      <span>{lbl}</span>
                                    </span>
                                    {sub.status === st && (
                                      <Check className="h-3.5 w-3.5 text-[#0E7454]" />
                                    )}
                                  </button>
                                ))}
                              </div>
                            )}
                          </td>

                          {/* Optional Code & Instance Name */}
                          {showMetaCols.code && (
                            <td
                              className={`border-r border-[#E7EDF2] px-3 py-2.5 whitespace-nowrap ${
                                sortCol === '_code' ? 'bg-[#ECF8F7]' : ''
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => openInspector(sub)}
                                className="text-left group"
                              >
                                <span className="font-mono text-[12.5px] font-bold text-[#156598] group-hover:underline">
                                  {sub.code}
                                </span>
                                {sub.instanceName && (
                                  <span className="block max-w-[165px] truncate text-[11.5px] text-[#5E6E7D]">
                                    {sub.instanceName}
                                  </span>
                                )}
                              </button>
                            </td>
                          )}

                          {/* Optional Date */}
                          {showMetaCols.date && (
                            <td
                              className={`border-r border-[#E7EDF2] px-3 py-2.5 font-mono text-[12px] tabular-nums text-[#5E6E7D] whitespace-nowrap ${
                                sortCol === '_submittedAt' ? 'bg-[#ECF8F7]' : ''
                              }`}
                            >
                              {sub.submittedAt}
                              {sub.updatedAt && (
                                <span className="block text-[10.5px] text-[#0E7454]">
                                  Modifiée {sub.updatedAt.slice(5)}
                                </span>
                              )}
                            </td>
                          )}

                          {/* Dynamic Survey Columns */}
                          {visibleCols.map((col) => (
                            <td
                              key={col.name}
                              className={`border-r border-[#E7EDF2] px-3 py-2.5 ${
                                sortCol === col.name ? 'bg-[#ECF8F7]' : ''
                              }`}
                            >
                              {renderCellContent(sub, col)}
                            </td>
                          ))}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
      )}

      {/* ====================================================================
          PAGINATION FOOTER (Table view only)
         ==================================================================== */}
      {activeResultsTab === 'table' && form.submissions.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8ED] bg-white px-4 sm:px-5 py-2.5 text-[13px] shrink-0">
          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex h-8 items-center gap-1 rounded px-2 font-semibold text-[#156598] hover:bg-[#F1F6FA] disabled:text-[#A4B3C0] disabled:hover:bg-transparent"
            >
              <ChevronLeft className="h-4 w-4" />
              <span>Précédent</span>
            </button>

            <div className="flex items-center gap-2 text-[#475666]">
              <span>Page</span>
              <input
                type="number"
                min={1}
                max={totalPages}
                value={safePage}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  if (Number.isFinite(n) && n >= 1 && n <= totalPages) {
                    setPage(n);
                  }
                }}
                aria-label="Numéro de page"
                className="h-8 w-14 rounded-[5px] border border-[#D2DBE2] bg-white px-2 text-center font-mono text-[13px] font-semibold text-[#253240] focus:border-[#156598] focus:outline-none"
              />
              <span>
                sur{' '}
                <strong className="font-mono font-semibold text-[#253240]">
                  {totalPages}
                </strong>
              </span>
            </div>

            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex h-8 items-center gap-1 rounded px-2 font-semibold text-[#156598] hover:bg-[#F1F6FA] disabled:text-[#A4B3C0] disabled:hover:bg-transparent"
            >
              <span>Suivant</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <select
            aria-label="Lignes par page"
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setPage(1);
            }}
            className="h-8.5 rounded-[5px] border border-[#D2DBE2] bg-white px-3 text-[13px] font-medium text-[#344250] focus:border-[#156598] focus:outline-none cursor-pointer"
          >
            {[10, 30, 50, 100].map((n) => (
              <option key={n} value={n}>
                {n} lignes
              </option>
            ))}
          </select>
        </div>
      )}

      {/* ====================================================================
          SUBMISSION DETAIL & VALIDATION SLIDE-OVER DRAWER (Lire & Modifier)
         ==================================================================== */}
      {inspectedSub && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setInspectedSubId(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 flex h-full w-full max-w-xl flex-col bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#E2E8ED] px-5 py-4 shrink-0">
              <div className="min-w-0">
                <div className="flex items-center gap-2.5">
                  <h3 className="font-display text-[18px] font-bold text-[#253240]">
                    Fiche {inspectedSub.code}
                  </h3>
                  <span
                    className={`rounded-[5px] px-2.5 py-0.5 text-[11.5px] font-semibold ${
                      STATUS_META[inspectedSub.status].badgeCls
                    }`}
                  >
                    {STATUS_META[inspectedSub.status].label}
                  </span>
                </div>
                {inspectedSub.instanceName && (
                  <p className="mt-0.5 text-[13px] font-medium text-[#0D5C46] truncate">
                    {inspectedSub.instanceName}
                  </p>
                )}
                <p className="mt-0.5 font-mono text-[11.5px] text-[#5E6E7D] tabular-nums">
                  Soumise le {inspectedSub.submittedAt} · v{inspectedSub.formVersion}
                  {inspectedSub.updatedAt
                    ? ` · Modifiée le ${inspectedSub.updatedAt}`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectedSubId(null)}
                aria-label="Fermer"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E2E8ED] text-[#5E6E7D] hover:bg-[#F5F8FA]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8ED] bg-[#F7F9FB] px-5 py-2.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const target = inspectedSub;
                  setInspectedSubId(null);
                  onEditSubmission(target);
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0D5C46] px-3.5 text-[13px] font-semibold text-white hover:bg-[#0A4A38]"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>Modifier cette réponse</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onBulkDelete([inspectedSub.id]);
                  setInspectedSubId(null);
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#FDECEC] px-3 text-[12.5px] font-semibold text-[#C43434] hover:bg-[#FADADA]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Supprimer</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto crm-scroll p-5 space-y-5">
              {/* Validation & Comment Card */}
              <div className="rounded-xl border border-[#DCE4EC] bg-[#F7F9FB] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[12px] font-bold uppercase tracking-wider text-[#475666]">
                    Validation & contrôle qualité
                  </span>
                  <select
                    aria-label="Changer le statut de validation"
                    value={inspectedSub.status}
                    onChange={(e) =>
                      onUpdateSubmission(inspectedSub.id, {
                        status: e.target.value as KoboSubmissionStatus,
                      })
                    }
                    className={`h-8 rounded-md px-2.5 text-[12.5px] font-semibold focus:outline-none ${
                      STATUS_META[inspectedSub.status].badgeCls
                    }`}
                  >
                    <option value="valide">Approuvée</option>
                    <option value="en_attente">En attente</option>
                    <option value="a_revoir">Non approuvée</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <textarea
                    rows={2}
                    value={draftComment}
                    onChange={(e) => setDraftComment(e.target.value)}
                    placeholder="Commentaire de validation (ex. vérifié sur le terrain, précision GPS conforme…)"
                    className="w-full rounded-lg border border-[#D2DBE2] bg-white px-3 py-2 text-[13px] text-[#253240] placeholder:text-[#8E9CA8] focus:border-[#0D5C46] focus:outline-none"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateSubmission(inspectedSub.id, {
                          validationComment: draftComment.trim(),
                        });
                        onNotify('Commentaire de validation enregistré.');
                      }}
                      className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#0D5C46] px-3 text-[12px] font-semibold text-white hover:bg-[#0A4A38]"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>Enregistrer le commentaire</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Answers List (Detached & Numbered following the Form Structure) */}
              <div className="space-y-4">
                {(() => {
                  const inspectedVals =
                    computedBySubId.get(inspectedSub.id) ?? inspectedSub.values;
                  const grouped: { groupTitle: string; cols: KoboDetailedColumn[] }[] = [];
                  for (const col of allCols) {
                    const gTitle = col.groupPath || 'Questions générales';
                    const last = grouped[grouped.length - 1];
                    if (last && last.groupTitle === gTitle) {
                      last.cols.push(col);
                    } else {
                      grouped.push({ groupTitle: gTitle, cols: [col] });
                    }
                  }

                  return grouped.map((grp, gIdx) => (
                    <div
                      key={`${grp.groupTitle}-${gIdx}`}
                      className="rounded-xl border border-[#E2E8ED] bg-white overflow-hidden"
                    >
                      <div className="border-b border-[#E7EDF2] bg-[#F7F9FB] px-3.5 py-2 text-[11.5px] font-bold uppercase tracking-[0.04em] text-[#475666]">
                        {grp.groupTitle}
                      </div>
                      <div className="divide-y divide-[#EDF1F5] px-3.5">
                        {grp.cols.map((col) => {
                          const rawVal = getKoboColumnRawValue(col, inspectedVals);
                          const isPhoto =
                            col.type === 'image' &&
                            rawVal &&
                            typeof rawVal === 'object' &&
                            'dataUrl' in (rawVal as Record<string, unknown>);
                          const isSig =
                            col.type === 'signature' &&
                            typeof rawVal === 'string' &&
                            rawVal.startsWith('data:image/');
                          const isAudio =
                            col.type === 'audio' &&
                            rawVal &&
                            typeof rawVal === 'object' &&
                            'dataUrl' in (rawVal as Record<string, unknown>);
                          const isVideo =
                            col.type === 'video' &&
                            rawVal &&
                            typeof rawVal === 'object' &&
                            'dataUrl' in (rawVal as Record<string, unknown>);
                          const isFile =
                            col.type === 'file' &&
                            rawVal &&
                            typeof rawVal === 'object' &&
                            'dataUrl' in (rawVal as Record<string, unknown>);
                          const valText = getCellText(inspectedSub, col);

                          return (
                            <div key={col.name} className="py-2.5 space-y-1">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  {col.parentLabel && col.subLabel ? (
                                    <>
                                      <p className="text-[11px] font-medium text-[#6F7E8D]">
                                        {col.parentLabel}
                                      </p>
                                      <p className="text-[13px] font-semibold text-[#253240]">
                                        {col.subLabel}
                                      </p>
                                    </>
                                  ) : (
                                    <p className="text-[13px] font-semibold text-[#253240]">
                                      {col.label}
                                    </p>
                                  )}
                                </div>
                                <span className="font-mono text-[10.5px] text-[#8E9CA8] shrink-0">
                                  {col.name}
                                </span>
                              </div>

                              {col.detachedKind === 'select_multiple_option' ||
                              col.type === 'boolean' ||
                              col.type === 'acknowledge' ? (
                                <div>
                                  {valText ? (
                                    <span
                                      className={`inline-flex h-6 items-center rounded px-2.5 text-[12px] ${
                                        valText === 'Oui' ||
                                        valText === '1' ||
                                        valText === 'true'
                                          ? 'bg-[#DCF4EC] font-bold text-[#0E7454]'
                                          : 'bg-[#F3F6F8] font-medium text-[#7C8C9A]'
                                      }`}
                                    >
                                      {valText}
                                    </span>
                                  ) : (
                                    <span className="text-[13px] text-[#9AA8B5]">—</span>
                                  )}
                                </div>
                              ) : col.detachedKind === 'rank_option' ? (
                                <div>
                                  {valText ? (
                                    <span
                                      className={`inline-flex h-6 items-center rounded px-2.5 text-[12px] ${
                                        valText === 'Non' || valText === '0'
                                          ? 'bg-[#F3F6F8] font-medium text-[#7C8C9A]'
                                          : valText === '1er' || valText === '1'
                                            ? 'bg-[#DCF4EC] font-bold text-[#0E7454]'
                                            : valText === '2e' ||
                                                valText === '3e' ||
                                                valText === '2' ||
                                                valText === '3'
                                              ? 'bg-[#E6F4FB] font-bold text-[#156598]'
                                              : 'bg-[#EEF2F6] font-semibold text-[#334155]'
                                      }`}
                                    >
                                      {valText}
                                    </span>
                                  ) : (
                                    <span className="text-[13px] text-[#9AA8B5]">—</span>
                                  )}
                                </div>
                              ) : isPhoto ? (
                                <img
                                  src={(rawVal as KoboPhotoValue).dataUrl}
                                  alt={col.label}
                                  referrerPolicy="no-referrer"
                                  className="max-h-56 rounded-lg border border-[#E2E8ED] object-cover"
                                />
                              ) : isSig ? (
                                <img
                                  src={rawVal as string}
                                  alt="Signature"
                                  referrerPolicy="no-referrer"
                                  className="max-h-28 rounded-lg border border-[#E2E8ED] bg-[#F7F9FB] p-2"
                                />
                              ) : isAudio ? (
                                <audio
                                  controls
                                  src={(rawVal as KoboMediaFileValue).dataUrl}
                                  className="w-full h-9"
                                />
                              ) : isVideo ? (
                                <video
                                  controls
                                  src={(rawVal as KoboMediaFileValue).dataUrl}
                                  className="max-h-56 w-full rounded-lg border border-[#E2E8ED] bg-black"
                                />
                              ) : isFile ? (
                                <a
                                  href={(rawVal as KoboMediaFileValue).dataUrl}
                                  download={(rawVal as KoboMediaFileValue).name}
                                  className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#156598] hover:underline"
                                >
                                  <Paperclip className="h-3.5 w-3.5" />
                                  <span>{(rawVal as KoboMediaFileValue).name}</span>
                                </a>
                              ) : (
                                <p className="text-[13.5px] font-medium text-[#253240] whitespace-pre-wrap">
                                  {valText || '—'}
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ));
                })()}
              </div>

              {/* Technical Metadata & Audit */}
              <div className="rounded-xl border border-[#E2E8ED] bg-[#F7F9FB] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowAuditInDrawer((v) => !v)}
                  className="flex w-full items-center justify-between px-4 py-3 text-left text-[12.5px] font-bold text-[#253240]"
                >
                  <span>
                    Métadonnées & Journal d’audit (
                    {inspectedSub.auditLog?.length ?? 0})
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 text-[#5E6E7D] transition-transform ${
                      showAuditInDrawer ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {showAuditInDrawer && (
                  <div className="border-t border-[#E2E8ED] px-4 py-3 space-y-2 text-[12px]">
                    <div className="grid grid-cols-1 gap-1 font-mono text-[#475666]">
                      <div>
                        <span className="text-[#7B8B99]">Identifiant UUID : </span>
                        {inspectedSub.uuid || inspectedSub.id}
                      </div>
                      <div>
                        <span className="text-[#7B8B99]">Version : </span>
                        {inspectedSub.formVersion}
                      </div>
                      {inspectedSub.submittedBy && (
                        <div>
                          <span className="text-[#7B8B99]">Soumis par : </span>
                          {inspectedSub.submittedBy}
                        </div>
                      )}
                      {inspectedSub.deprecatedIds &&
                        inspectedSub.deprecatedIds.length > 0 && (
                          <div>
                            <span className="text-[#7B8B99]">
                              Anciens identifiants :{' '}
                            </span>
                            {inspectedSub.deprecatedIds.join(', ')}
                          </div>
                        )}
                    </div>

                    {inspectedSub.auditLog &&
                      inspectedSub.auditLog.length > 0 && (
                        <div className="max-h-48 overflow-y-auto divide-y divide-[#E7EDF2] rounded-lg border border-[#E2E8ED] bg-white">
                          {inspectedSub.auditLog.map((entry, idx) => (
                            <div
                              key={idx}
                              className="flex items-center justify-between gap-2 px-3 py-1.5 font-mono text-[11px]"
                            >
                              <span className="font-semibold text-[#0D5C46]">
                                {entry.fieldName}
                              </span>
                              <span className="truncate text-[#475666]">
                                {entry.oldValue || '∅'} → {entry.newValue || '∅'}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          MEDIA & REPEAT MODAL
         ==================================================================== */}
      {mediaModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMediaModal(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-2xl rounded-2xl border border-[#D4DDE4] bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#E2E8ED] px-5 py-3.5">
              <div className="min-w-0">
                <h3 className="font-display text-[16px] font-bold text-[#253240] truncate">
                  {mediaModal.title}
                </h3>
                {'subtitle' in mediaModal && mediaModal.subtitle && (
                  <p className="text-[12px] text-[#5E6E7D]">
                    {mediaModal.subtitle}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setMediaModal(null)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8ED] text-[#5E6E7D] hover:bg-[#F5F8FA]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-[75vh] overflow-y-auto p-5">
              {mediaModal.kind === 'image' && (
                <img
                  src={mediaModal.src}
                  alt={mediaModal.title}
                  referrerPolicy="no-referrer"
                  className="mx-auto max-h-[65vh] rounded-xl border border-[#E2E8ED] object-contain"
                />
              )}
              {mediaModal.kind === 'audio' && (
                <div className="space-y-3">
                  <p className="font-mono text-[12.5px] text-[#5E6E7D]">
                    {mediaModal.fileName}
                  </p>
                  <audio controls autoPlay src={mediaModal.src} className="w-full" />
                </div>
              )}
              {mediaModal.kind === 'video' && (
                <video
                  controls
                  autoPlay
                  src={mediaModal.src}
                  className="mx-auto max-h-[65vh] w-full rounded-xl bg-black"
                />
              )}
              {mediaModal.kind === 'repeat' && (
                <div>
                  {/* Mobile & Tablet stacked repeat cards (< xl) — zero horizontal scroll */}
                  <div className="xl:hidden space-y-2.5">
                    {mediaModal.rows.map((r, i) => (
                      <div
                        key={i}
                        className="rounded-xl border border-[#DCE3E8] dark:border-[#24302A] bg-[#F7F9FA] dark:bg-[#131916] p-3 text-[12.5px] space-y-1.5"
                      >
                        <p className="font-mono text-[11.5px] font-bold text-[#3E7B42] dark:text-[#5CA661]">
                          Entrée #{i + 1}
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {mediaModal.fields.map((f) => (
                            <div key={f.name} className="min-w-0">
                              <p className="text-[11px] text-[#647078] dark:text-[#94A39B] truncate">
                                {stripXlsMarkdown(f.label)}
                              </p>
                              <p className="font-medium text-[#2A3136] dark:text-[#E6ECE8] break-words">
                                {formatKoboCell(
                                  r[f.name],
                                  f,
                                  form.choices,
                                  displayMode,
                                  form
                                ) || '—'}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Desktop table (>= xl) */}
                  <div className="hidden xl:block overflow-x-auto">
                    <table className="w-full border-collapse text-left text-[12.5px]">
                      <thead>
                        <tr className="border-b border-[#E2E8ED] bg-[#F7F9FB] text-[#5E6E7D]">
                          <th className="px-3 py-2">#</th>
                          {mediaModal.fields.map((f) => (
                            <th key={f.name} className="px-3 py-2 whitespace-nowrap">
                              {stripXlsMarkdown(f.label)}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E7EDF2]">
                        {mediaModal.rows.map((r, i) => (
                          <tr key={i}>
                            <td className="px-3 py-2 font-mono font-bold text-[#0D5C46]">
                              {i + 1}
                            </td>
                            {mediaModal.fields.map((f) => (
                              <td key={f.name} className="px-3 py-2 text-[#253240]">
                                {formatKoboCell(
                                  r[f.name],
                                  f,
                                  form.choices,
                                  displayMode,
                                  form
                                ) || '—'}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {showExportModal && (
        <KoboExportModal
          form={form}
          db={db}
          allCols={allCols}
          initialSelectedSet={selectedColSet}
          filteredSubIds={
            exportModalSubIds ?? processedSubmissions.map((s) => s.id)
          }
          computedBySubId={computedBySubId}
          initialOptions={exportOptions}
          onSyncSelectedColumns={applySelectedColSet}
          onUpdateExportOptions={setExportOptions}
          onClose={() => setShowExportModal(false)}
          onNotify={onNotify}
        />
      )}
    </div>
  );
};
