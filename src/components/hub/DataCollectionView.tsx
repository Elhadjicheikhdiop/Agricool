import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Clock,
  Download,
  History,
  MapPin,
  MessageSquareText,
  Search,
  Send,
  Upload,
  User,
  XCircle,
} from 'lucide-react';
import {
  CollectionBatch,
  CollectionChannel,
  DataSettings,
  DatabaseState,
  ProductionRecord,
  TableKey,
} from '../../types/database';
import {
  COLLECTIBLE_MODULES,
  CollectibleModule,
  ParsedCollectionFile,
  applyValidationCellEdit,
  downloadCollectionTemplate,
  getDuplicateRowIndices,
  parseAndValidateCollectionFile,
  validateCollectionRecords,
} from '../../utils/dataCollection';
import { TABLE_META, fmtNum } from '../../utils/tableConfig';
import { CollectionValidationTable } from './CollectionValidationTable';

interface DataCollectionViewProps {
  db: DatabaseState;
  settings: DataSettings;
  batches: CollectionBatch[];
  koboFormsCount?: number;
  onSubmitBatch: (
    batch: Omit<CollectionBatch, 'id' | 'code' | 'submittedAt' | 'status'>,
    integrateImmediately?: boolean
  ) => void;
  onValidateBatch: (batchId: string, validOnly?: boolean) => void;
  onRejectBatch: (batchId: string, reason: string) => void;
  onRemoveBatchRow: (batchId: string, rowIndex: number) => void;
  onRemoveBatchDuplicates: (batchId: string) => void;
  onUpdateBatchCell: (
    batchId: string,
    rowIndex: number,
    fieldKey: string,
    value: string
  ) => void;
  onAutoFixBatchVolumes: (batchId: string) => void;
  canValidateBatches?: boolean;
  defaultSiteId?: string;
  defaultSubmittedBy?: string;
  onOpenTable: (table: TableKey) => void;
  onOpenKobo?: () => void;
  onNotify: (msg: string) => void;
}

type CollectionTab = 'staging' | 'import' | 'history';

function formatStampFr(stamp?: string): string {
  if (!stamp) return '—';
  const [datePart, timePart] = stamp.split(' ');
  const parts = datePart?.split('-');
  if (parts && parts.length === 3) {
    const frDate = `${parts[2]}/${parts[1]}/${parts[0]}`;
    return timePart ? `le ${frDate} à ${timePart}` : `le ${frDate}`;
  }
  return stamp;
}

export const DataCollectionView: React.FC<DataCollectionViewProps> = ({
  db,
  settings,
  batches,
  koboFormsCount = 0,
  onSubmitBatch,
  onValidateBatch,
  onRejectBatch,
  onRemoveBatchRow,
  onRemoveBatchDuplicates,
  onUpdateBatchCell,
  onAutoFixBatchVolumes,
  canValidateBatches = true,
  defaultSiteId,
  defaultSubmittedBy,
  onOpenTable,
  onOpenKobo,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<CollectionTab>('staging');

  // --- Staging filters & UI ---
  const [channelFilter, setChannelFilter] = useState<'all' | CollectionChannel>('all');
  const [zoneFilter, setZoneFilter] = useState<string>('ALL');
  const [expandedBatchId, setExpandedBatchId] = useState<string | null>(
    batches.find((b) => b.status === 'a_valider')?.id ?? null
  );
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  // --- History tab filters & UI ---
  const [histSearch, setHistSearch] = useState('');
  const [histStatus, setHistStatus] = useState<'all' | 'valide' | 'a_valider' | 'rejete'>('all');
  const [histChannel, setHistChannel] = useState<'all' | CollectionChannel>('all');
  const [histModule, setHistModule] = useState<'all' | CollectibleModule>('all');
  const [histExpandedId, setHistExpandedId] = useState<string | null>(
    batches.find((b) => b.status === 'valide')?.id ?? null
  );

  // --- Canal 1: Import responsables de zone ---
  const [impModule, setImpModule] = useState<CollectibleModule>('productions');
  const [impDefaultSiteId, setImpDefaultSiteId] = useState<string>(
    defaultSiteId ?? (db.sites.length === 1 ? db.sites[0].id : '')
  );
  const [impCoordinator, setImpCoordinator] = useState<string>(
    defaultSubmittedBy ?? ''
  );
  const [impNotes, setImpNotes] = useState<string>('');
  const [impFileName, setImpFileName] = useState<string>('');
  const [impParsed, setImpParsed] = useState<ParsedCollectionFile | null>(null);
  const [impError, setImpError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Summary metrics
  const pendingCount = useMemo(
    () => batches.filter((b) => b.status === 'a_valider').length,
    [batches]
  );
  const validatedCount = useMemo(
    () => batches.filter((b) => b.status === 'valide').length,
    [batches]
  );
  const validatedRowsTotal = useMemo(
    () =>
      batches
        .filter((b) => b.status === 'valide')
        .reduce((sum, b) => sum + b.rows.length, 0),
    [batches]
  );

  const pendingBatches = useMemo(() => {
    return batches.filter((b) => {
      if (b.status !== 'a_valider') return false;
      if (channelFilter !== 'all' && b.channel !== channelFilter) return false;
      if (zoneFilter !== 'ALL' && b.zoneName !== zoneFilter) return false;
      return true;
    });
  }, [batches, channelFilter, zoneFilter]);

  const historyBatches = useMemo(() => {
    const q = histSearch.trim().toLowerCase();
    return batches.filter((b) => {
      if (histStatus !== 'all' && b.status !== histStatus) return false;
      if (histChannel !== 'all' && b.channel !== histChannel) return false;
      if (histModule !== 'all' && b.module !== histModule) return false;
      if (q) {
        const hay = [
          b.code,
          b.sourceName,
          b.submittedBy,
          b.zoneName,
          b.notes,
          TABLE_META[b.module].label,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [batches, histSearch, histStatus, histChannel, histModule]);

  const batchZones = useMemo(
    () => Array.from(new Set(batches.map((b) => b.zoneName))),
    [batches]
  );

  // --- Handlers for Canal 1 (File Import) ---
  const handleSelectImpSite = (siteId: string) => {
    setImpDefaultSiteId(siteId);
    const site = db.sites.find((s) => s.id === siteId);
    if (site && !impCoordinator.trim()) {
      setImpCoordinator(site.coordinateur);
    }
  };

  const processFile = async (file: File) => {
    setImpError(null);
    const effectiveSiteId =
      impDefaultSiteId || defaultSiteId || (db.sites.length === 1 ? db.sites[0].id : undefined);
    const effectiveAuthor =
      impCoordinator.trim() || defaultSubmittedBy || 'Responsable AgriStock';
    try {
      const parsed = await parseAndValidateCollectionFile(
        file,
        impModule,
        db,
        settings,
        {
          defaultSiteId: effectiveSiteId,
          submittedBy: effectiveAuthor,
        }
      );
      if (parsed.rows.length === 0) {
        setImpError(
          'Aucune ligne exploitable détectée dans ce fichier. Vérifiez la première feuille ou téléchargez le modèle.'
        );
        setImpParsed(null);
        return;
      }
      setImpFileName(file.name);
      if (!impCoordinator.trim() && defaultSubmittedBy) {
        setImpCoordinator(defaultSubmittedBy);
      }
      if (!impNotes.trim()) {
        setImpNotes(`Import du fichier ${file.name}`);
      }
      setImpParsed(parsed);
    } catch {
      setImpError(
        'Impossible de lire ce fichier. Utilisez un format .xlsx ou .csv valide.'
      );
      setImpParsed(null);
    }
  };

  const handleRemoveImportPreviewRow = (rowIdx: number) => {
    if (!impParsed) return;
    const nextRows = impParsed.rows.filter((_, i) => i !== rowIdx);
    const nextRawCells = impParsed.rawCells.filter((_, i) => i !== rowIdx);
    const nextIssues = validateCollectionRecords(
      impModule,
      nextRows,
      db,
      settings,
      nextRawCells
    );
    setImpParsed({
      ...impParsed,
      rows: nextRows,
      rawCells: nextRawCells,
      issues: nextIssues,
    });
    onNotify('Ligne supprimée de l’aperçu.');
  };

  const handleRemoveImportDuplicates = () => {
    if (!impParsed) return;
    const dupSet = new Set(getDuplicateRowIndices(impParsed.issues));
    if (dupSet.size === 0) return;
    const nextRows = impParsed.rows.filter((_, i) => !dupSet.has(i));
    const nextRawCells = impParsed.rawCells.filter((_, i) => !dupSet.has(i));
    const nextIssues = validateCollectionRecords(
      impModule,
      nextRows,
      db,
      settings,
      nextRawCells
    );
    setImpParsed({
      ...impParsed,
      rows: nextRows,
      rawCells: nextRawCells,
      issues: nextIssues,
    });
    onNotify(`${dupSet.size} doublon(s) supprimé(s) du fichier importé.`);
  };

  const handleUpdateImportCell = (
    rowIdx: number,
    fieldKey: string,
    newVal: string
  ) => {
    if (!impParsed) return;
    const { nextRow, nextRawCellMap } = applyValidationCellEdit(
      impModule,
      impParsed.rows[rowIdx],
      impParsed.rawCells[rowIdx],
      fieldKey,
      newVal,
      db,
      settings
    );
    const nextRows = impParsed.rows.map((r, i) => (i === rowIdx ? nextRow : r));
    const nextRawCells = impParsed.rawCells.map((rc, i) =>
      i === rowIdx ? nextRawCellMap : rc
    );
    const nextIssues = validateCollectionRecords(
      impModule,
      nextRows,
      db,
      settings,
      nextRawCells
    );
    setImpParsed({
      ...impParsed,
      rows: nextRows,
      rawCells: nextRawCells,
      issues: nextIssues,
    });
  };

  const handleAutoFixImportVolumes = () => {
    if (!impParsed || impModule !== 'productions') return;
    const nextRows = impParsed.rows.map((r) => {
      const p = r as ProductionRecord;
      if (p.superficie > 0 && p.rendement > 0) {
        return {
          ...p,
          volume: Number((p.superficie * p.rendement).toFixed(1)),
        };
      }
      return p;
    });
    const nextIssues = validateCollectionRecords(
      impModule,
      nextRows,
      db,
      settings,
      impParsed.rawCells
    );
    setImpParsed({
      ...impParsed,
      rows: nextRows,
      issues: nextIssues,
    });
    onNotify('Volumes alignés sur superficie × rendement.');
  };

  const handleCommitImport = (integrateImmediately: boolean) => {
    if (!impParsed || impParsed.rows.length === 0) return;
    const finalCoordinator =
      impCoordinator.trim() || defaultSubmittedBy || 'Responsable AgriStock';
    const finalNotes =
      impNotes.trim() ||
      `Import fichier ${impFileName || TABLE_META[impModule].label}`;

    const errorRowIndices = new Set(
      impParsed.issues
        .filter((i) => i.severity === 'error')
        .map((i) => i.rowIndex)
    );

    let rowsToCommit = impParsed.rows;
    let rawCellsToCommit = impParsed.rawCells;
    let issuesToCommit = impParsed.issues;

    if (integrateImmediately && errorRowIndices.size > 0) {
      const validRows = impParsed.rows.filter((_, idx) => !errorRowIndices.has(idx));
      if (validRows.length === 0) {
        setImpError(
          'Toutes les lignes comportent une erreur bloquante : corrigez-les dans le tableau ci-dessous ou envoyez le lot au sas de validation.'
        );
        return;
      }
      rowsToCommit = validRows;
      rawCellsToCommit = impParsed.rawCells.filter(
        (_, idx) => !errorRowIndices.has(idx)
      );
      issuesToCommit = validateCollectionRecords(
        impModule,
        rowsToCommit,
        db,
        settings,
        rawCellsToCommit
      );
    }

    const siteIds = Array.from(
      new Set(
        rowsToCommit
          .map((r) => (r as unknown as { site_id?: string }).site_id)
          .filter(Boolean) as string[]
      )
    );
    const effectiveDefaultSiteId = impDefaultSiteId || defaultSiteId;
    const singleSite =
      siteIds.length === 1
        ? db.sites.find((s) => s.id === siteIds[0])
        : effectiveDefaultSiteId
          ? db.sites.find((s) => s.id === effectiveDefaultSiteId)
          : undefined;

    onSubmitBatch(
      {
        channel: 'import_responsable',
        module: impModule,
        zoneName:
          singleSite?.nom ??
          (siteIds.length > 1
            ? `Multi-zones (${siteIds.length} sites)`
            : 'Zone à confirmer'),
        siteId: singleSite?.id,
        sourceName: impFileName || `Import_${TABLE_META[impModule].label}.xlsx`,
        submittedBy: finalCoordinator,
        rows: rowsToCommit,
        rawCells: rawCellsToCommit,
        detectedColumns: impParsed.detectedColumns,
        issues: issuesToCommit,
        notes: finalNotes,
        initialRowCount: impParsed.rawRowCount,
      },
      integrateImmediately
    );

    setImpParsed(null);
    setImpFileName('');
    setImpNotes('');
    setImpError(null);
    setActiveTab(integrateImmediately ? 'history' : 'staging');
  };

  const inputCls =
    'h-9.5 w-full rounded-lg border border-[#D4DCD7] bg-white px-3 text-[14px] text-[#1A2620] placeholder:text-[#84948B] focus:border-[#0D5C46] focus:outline-none';
  const labelCls = 'mb-1.5 block text-[13px] font-medium text-[#4D5E55]';

  const impErrorCount = impParsed
    ? impParsed.issues.filter((i) => i.severity === 'error').length
    : 0;
  const impFormatErrorCount = impParsed
    ? impParsed.issues.filter((i) => i.kind === 'format').length
    : 0;
  const impDupCount = impParsed
    ? getDuplicateRowIndices(impParsed.issues).length
    : 0;
  const impWarnCount = impParsed
    ? impParsed.issues.filter((i) => i.severity === 'warning').length
    : 0;

  return (
    <div className="relative flex flex-1 flex-col bg-white sm:rounded-2xl sm:border sm:border-[#DCE3DF] lg:h-full lg:min-h-0 lg:overflow-hidden">
      {/* 1. Header Row */}
      <div className="flex flex-col gap-3 border-b border-[#EAEEEC] px-4 sm:px-6 py-3.5 sm:py-4 shrink-0 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-4 min-w-0">
          <h1 className="font-display text-[21px] sm:text-[26px] font-bold tracking-tight text-[#1A2620]">
            Sas & Imports de données
          </h1>

          {/* Inline Section Switcher Strip (wraps cleanly — zero horizontal scroll) */}
          <nav
            aria-label="Sections collecte de données"
            className="flex flex-wrap items-center gap-1 sm:border-l sm:border-[#DCE3E8] dark:sm:border-[#24302A] sm:pl-4"
          >
            <button
              type="button"
              onClick={() => setActiveTab('staging')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13.5px] transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'staging'
                  ? 'bg-[#F0F4F2] font-semibold text-[#1A2620]'
                  : 'font-medium text-[#5F7067] hover:bg-[#F6F8F7] hover:text-[#1A2620]'
              }`}
            >
              <span>Sas de validation</span>
              {pendingCount > 0 && (
                <span className="rounded-md bg-[#FEF3C7] px-1.5 py-0.5 font-mono text-[11.5px] font-semibold tabular-nums text-[#B45309]">
                  {pendingCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('import')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13.5px] transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'import'
                  ? 'bg-[#F0F4F2] font-semibold text-[#1A2620]'
                  : 'font-medium text-[#5F7067] hover:bg-[#F6F8F7] hover:text-[#1A2620]'
              }`}
            >
              <span>Import responsables</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13.5px] transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'history'
                  ? 'bg-[#F0F4F2] font-semibold text-[#1A2620]'
                  : 'font-medium text-[#5F7067] hover:bg-[#F6F8F7] hover:text-[#1A2620]'
              }`}
            >
              <span>Historique</span>
              <span className="font-mono text-[12px] text-[#728279] tabular-nums">
                {batches.length}
              </span>
            </button>
          </nav>
        </div>

        {/* Right Primary Actions */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenKobo && (
            <button
              type="button"
              onClick={onOpenKobo}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#0D5C46] bg-[#ECF8F3] px-3 text-[13px] font-semibold text-[#0D5C46] hover:bg-[#DDF2E8] whitespace-nowrap"
            >
              <Send className="h-3.5 w-3.5 text-[#0D5C46]" />
              <span>Enquêtes terrain ({koboFormsCount})</span>
            </button>
          )}
          {activeTab !== 'import' && (
            <button
              type="button"
              onClick={() => setActiveTab('import')}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0D5C46] px-3.5 text-[13px] font-semibold text-white hover:bg-[#0A4A38] whitespace-nowrap"
            >
              <Upload className="h-4 w-4" />
              <span>Importer</span>
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Workspace Content */}
      <div className="px-4 sm:px-6 py-4 space-y-5 lg:flex-1 lg:min-h-0 lg:overflow-y-auto crm-scroll">
        {/* 2. Unified 4-Column Hairline-Divided Statistics Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-px overflow-hidden rounded-xl border border-[#E4E9E6] bg-[#E6EBE8]">
          <div className="bg-white px-4 py-3">
            <p className="text-[13px] font-medium text-[#5F7067] truncate">
              Lots à valider
            </p>
            <p className="mt-1 font-display text-[22px] font-bold tracking-tight text-[#1A2620] tabular-nums">
              {fmtNum(pendingCount)}
            </p>
            <p className="mt-0.5 text-[12.5px] text-[#7A8B82] truncate">
              En attente de contrôle
            </p>
          </div>
          <div className="bg-white px-4 py-3">
            <p className="text-[13px] font-medium text-[#5F7067] truncate">
              Fiches validées
            </p>
            <p className="mt-1 font-display text-[22px] font-bold tracking-tight text-[#1A2620] tabular-nums">
              {fmtNum(validatedCount)}
            </p>
            <p className="mt-0.5 text-[12.5px] text-[#7A8B82] truncate">
              Intégrées à la base centrale
            </p>
          </div>
          <div className="bg-white px-4 py-3">
            <p className="text-[13px] font-medium text-[#5F7067] truncate">
              Lignes intégrées
            </p>
            <p className="mt-1 font-display text-[22px] font-bold tracking-tight text-[#1A2620] tabular-nums">
              {fmtNum(validatedRowsTotal)}
            </p>
            <p className="mt-0.5 text-[12.5px] text-[#7A8B82] truncate">
              Toutes zones pilotes
            </p>
          </div>
          <div className="bg-white px-4 py-3">
            <p className="text-[13px] font-medium text-[#5F7067] truncate">
              Fiches archivées
            </p>
            <p className="mt-1 font-display text-[22px] font-bold tracking-tight text-[#1A2620] tabular-nums">
              {fmtNum(batches.length)}
            </p>
            <p className="mt-0.5 text-[12.5px] text-[#7A8B82] truncate">
              Historique complet conservé
            </p>
          </div>
        </div>

        {/* ===================================================================
         * TAB 1: SAS DE VALIDATION (LOTS EN ATTENTE DE CONTRÔLE COMPLET)
         * ================================================================= */}
        {activeTab === 'staging' && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-[17px] font-semibold text-[#1A2620]">
                  Lots en attente de validation ({pendingBatches.length})
                </h2>
                <p className="mt-0.5 text-[13.5px] text-[#5F7067]">
                  Inspectez toutes les colonnes importées, supprimez les doublons et corrigez les erreurs de format avant intégration.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filtrer par canal"
                  value={channelFilter}
                  onChange={(e) =>
                    setChannelFilter(e.target.value as 'all' | CollectionChannel)
                  }
                  className="h-9.5 rounded-lg border border-[#D4DCD7] bg-white px-3 text-[13.5px] font-medium text-[#1A2620] focus:border-[#0D5C46] focus:outline-none"
                >
                  <option value="all">Tous les canaux</option>
                  <option value="import_responsable">Import responsables</option>
                  <option value="formulaire_enquete">Formulaires d’enquête</option>
                </select>

                <select
                  aria-label="Filtrer par zone"
                  value={zoneFilter}
                  onChange={(e) => setZoneFilter(e.target.value)}
                  className="h-9.5 rounded-lg border border-[#D4DCD7] bg-white px-3 text-[13.5px] font-medium text-[#1A2620] focus:border-[#0D5C46] focus:outline-none"
                >
                  <option value="ALL">Toutes les zones</option>
                  {batchZones.map((z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {pendingBatches.length === 0 ? (
              <div className="rounded-xl border border-[#E4E9E6] bg-[#FAFBFB] px-6 py-14 text-center">
                <CheckCircle2 className="mx-auto h-9 w-9 text-[#0D5C46]" />
                <p className="mt-3 font-display text-[17px] font-semibold text-[#1A2620]">
                  Tous les lots en attente ont été traités
                </p>
                <p className="mt-1 text-[14px] text-[#728279]">
                  Retrouvez l’ensemble des fiches validées dans l’onglet « Historique des fiches », ou démarrez une nouvelle collecte.
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setActiveTab('import')}
                    className="inline-flex h-9.5 items-center gap-1.5 rounded-lg bg-[#0D5C46] px-4 text-[13.5px] font-semibold text-white hover:bg-[#0A4A38]"
                  >
                    <Upload className="h-4 w-4" />
                    <span>Importer un fichier</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('history')}
                    className="inline-flex h-9.5 items-center gap-1.5 rounded-lg border border-[#D4DCD7] bg-white px-4 text-[13.5px] font-semibold text-[#1A2620] hover:bg-[#F6F8F7]"
                  >
                    <History className="h-4 w-4 text-[#5F7067]" />
                    <span>Voir l’historique ({batches.length})</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {pendingBatches.map((batch) => {
                  const isExpanded = expandedBatchId === batch.id;
                  const errorIssues = batch.issues.filter(
                    (i) => i.severity === 'error'
                  );
                  const formatIssues = batch.issues.filter(
                    (i) => i.kind === 'format'
                  );
                  const dupIndices = getDuplicateRowIndices(batch.issues);
                  const errorRowIndices = new Set(
                    errorIssues.map((i) => i.rowIndex)
                  );
                  const validRowCount = batch.rows.length - errorRowIndices.size;

                  return (
                    <article
                      key={batch.id}
                      className="overflow-hidden rounded-xl border border-[#E4E9E6] bg-white"
                    >
                      <div className="flex flex-col gap-3.5 px-5 py-4 lg:flex-row lg:items-start lg:justify-between">
                        <div className="min-w-0 flex-1 space-y-2">
                          <div className="flex flex-wrap items-center gap-2 text-[13px]">
                            <span className="font-mono font-semibold text-[#1A2620]">
                              {batch.code}
                            </span>
                            <span className="text-[#CBD4CF]">·</span>
                            <span className="font-medium text-[#4D5E55]">
                              {batch.channel === 'import_responsable'
                                ? 'Import responsable'
                                : 'Formulaire d’enquête'}
                            </span>
                            <span className="text-[#CBD4CF]">·</span>
                            <span className="font-medium text-[#4D5E55]">
                              {TABLE_META[batch.module].label}
                            </span>
                            <span className="text-[#CBD4CF]">·</span>
                            <span className="inline-flex items-center gap-1 font-medium text-[#0D5C46]">
                              <MapPin className="h-3.5 w-3.5" />
                              {batch.zoneName}
                            </span>
                            <span className="rounded-md bg-[#FEF3C7] px-2 py-0.5 text-[12px] font-semibold text-[#B45309]">
                              À valider
                            </span>
                          </div>

                          <p className="font-display text-[16px] font-semibold text-[#1A2620]">
                            {batch.sourceName}
                          </p>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13.5px] text-[#5F7067]">
                            <span className="inline-flex items-center gap-1.5">
                              <User className="h-3.5 w-3.5 text-[#728279]" />
                              Importé par <strong className="font-semibold text-[#1A2620]">{batch.submittedBy}</strong>
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <Clock className="h-3.5 w-3.5 text-[#728279]" />
                              {formatStampFr(batch.submittedAt)}
                            </span>
                            <span className="font-mono text-[13px] font-semibold text-[#1A2620] tabular-nums">
                              {batch.rows.length} ligne(s)
                            </span>
                            {formatIssues.length > 0 && (
                              <span className="font-semibold text-[#B91C1C]">
                                · {formatIssues.length} erreur(s) de format
                              </span>
                            )}
                            {errorIssues.length > formatIssues.length && (
                              <span className="font-semibold text-[#B91C1C]">
                                · {errorIssues.length - formatIssues.length} autre(s) erreur(s)
                              </span>
                            )}
                            {dupIndices.length > 0 && (
                              <span className="font-semibold text-[#B45309]">
                                · {dupIndices.length} doublon(s)
                              </span>
                            )}
                            {batch.issues.length === 0 && (
                              <span className="font-semibold text-[#0D5C46]">
                                · 100 % conforme
                              </span>
                            )}
                          </div>

                          {batch.notes && (
                            <div className="flex items-start gap-2 rounded-lg border border-[#E6ECE9] bg-[#F7F9F8] px-3.5 py-2 text-[13.5px] text-[#3B4C44]">
                              <MessageSquareText className="mt-0.5 h-4 w-4 shrink-0 text-[#0D5C46]" />
                              <div>
                                <span className="font-semibold text-[#1A2620]">
                                  Note de {batch.submittedBy} :{' '}
                                </span>
                                <span>{batch.notes}</span>
                              </div>
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedBatchId(isExpanded ? null : batch.id)
                            }
                            className="inline-flex h-9.5 items-center gap-1.5 rounded-lg border border-[#D4DCD7] bg-white px-3.5 text-[13.5px] font-semibold text-[#1A2620] hover:bg-[#F6F8F7]"
                          >
                            <span>
                              {isExpanded
                                ? 'Masquer le tableau'
                                : 'Inspecter les colonnes'}
                            </span>
                            {isExpanded ? (
                              <ChevronUp className="h-4 w-4 text-[#5F7067]" />
                            ) : (
                              <ChevronDown className="h-4 w-4 text-[#5F7067]" />
                            )}
                          </button>

                          {canValidateBatches ? (
                            <>
                              {errorIssues.length === 0 ? (
                                <button
                                  type="button"
                                  disabled={batch.rows.length === 0}
                                  onClick={() => onValidateBatch(batch.id, false)}
                                  className="inline-flex h-9.5 items-center gap-1.5 rounded-lg bg-[#0D5C46] px-4 text-[13.5px] font-semibold text-white hover:bg-[#0A4A38] disabled:opacity-45"
                                >
                                  <Check className="h-4 w-4" />
                                  <span>Valider et intégrer</span>
                                </button>
                              ) : validRowCount > 0 ? (
                                <button
                                  type="button"
                                  onClick={() => onValidateBatch(batch.id, true)}
                                  className="inline-flex h-9.5 items-center gap-1.5 rounded-lg bg-[#0D5C46] px-4 text-[13.5px] font-semibold text-white hover:bg-[#0A4A38]"
                                >
                                  <Check className="h-4 w-4" />
                                  <span>Intégrer {validRowCount} valide(s)</span>
                                </button>
                              ) : null}

                              <button
                                type="button"
                                onClick={() => {
                                  setRejectingId(batch.id);
                                  setRejectReason('');
                                }}
                                className="inline-flex h-9.5 items-center gap-1.5 rounded-lg border border-[#F5C6C6] bg-white px-3.5 text-[13.5px] font-semibold text-[#B91C1C] hover:bg-[#FEF2F2]"
                              >
                                <XCircle className="h-4 w-4" />
                                <span>Rejeter</span>
                              </button>
                            </>
                          ) : (
                            <span className="text-[12.5px] font-medium text-[#5F7067]">
                              En attente de validation · Direction de projet
                            </span>
                          )}
                        </div>
                      </div>

                      {rejectingId === batch.id && (
                        <div className="flex flex-wrap items-center gap-2 border-t border-[#F5C6C6] bg-[#FEF2F2] px-5 py-3">
                          <input
                            type="text"
                            value={rejectReason}
                            onChange={(e) => setRejectReason(e.target.value)}
                            placeholder="Motif du rejet (ex. chiffres incomplets ou doublons à re-vérifier sur le terrain)…"
                            className="h-9.5 w-full sm:flex-1 sm:min-w-[240px] rounded-lg border border-[#FCA5A5] bg-white px-3 text-[13.5px] text-[#1A2620] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              onRejectBatch(
                                batch.id,
                                rejectReason.trim() ||
                                  'Données à vérifier avant intégration.'
                              );
                              setRejectingId(null);
                            }}
                            className="h-9.5 rounded-lg bg-[#DC2626] px-4 text-[13.5px] font-semibold text-white hover:bg-[#B91C1C]"
                          >
                            Confirmer le rejet
                          </button>
                          <button
                            type="button"
                            onClick={() => setRejectingId(null)}
                            className="h-9.5 rounded-lg px-3 text-[13.5px] font-medium text-[#5F7067] hover:bg-white"
                          >
                            Annuler
                          </button>
                        </div>
                      )}

                      {isExpanded && (
                        <div className="border-t border-[#EAEEEC] bg-[#FAFBFB] px-5 py-4">
                          <CollectionValidationTable
                            module={batch.module as CollectibleModule}
                            rows={batch.rows}
                            rawCells={batch.rawCells}
                            issues={batch.issues}
                            settings={settings}
                            editable
                            onUpdateCell={(rowIdx, fieldKey, val) =>
                              onUpdateBatchCell(batch.id, rowIdx, fieldKey, val)
                            }
                            onRemoveRow={(rowIdx) =>
                              onRemoveBatchRow(batch.id, rowIdx)
                            }
                            onRemoveDuplicates={() =>
                              onRemoveBatchDuplicates(batch.id)
                            }
                            onAutoFixVolumes={() =>
                              onAutoFixBatchVolumes(batch.id)
                            }
                          />
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ===================================================================
         * TAB 2: CANAL 1 — IMPORT DES FICHIERS RESPONSABLES DE ZONE
         * ================================================================= */}
        {activeTab === 'import' && (
          <section className="space-y-5">
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="lg:col-span-5 rounded-xl border border-[#E4E9E6] bg-white p-5 space-y-4">
                <div>
                  <h2 className="font-display text-[17px] font-semibold text-[#1A2620]">
                    1. Identification et préparation
                  </h2>
                  <p className="mt-0.5 text-[13.5px] text-[#5F7067]">
                    Chaque import est horodaté automatiquement et relié à son auteur ainsi qu’à une note obligatoire.
                  </p>
                </div>

                <div>
                  <label className={labelCls}>Module cible *</label>
                  <select
                    value={impModule}
                    onChange={(e) => {
                      setImpModule(e.target.value as CollectibleModule);
                      setImpParsed(null);
                      setImpError(null);
                    }}
                    className={inputCls}
                  >
                    {COLLECTIBLE_MODULES.map((m) => (
                      <option key={m} value={m}>
                        {TABLE_META[m].label}
                      </option>
                    ))}
                  </select>
                </div>

                {impModule !== 'sites' && (
                  <div>
                    <label className={labelCls}>
                      Zone / Site par défaut (optionnel)
                    </label>
                    <select
                      value={impDefaultSiteId}
                      onChange={(e) => handleSelectImpSite(e.target.value)}
                      className={inputCls}
                    >
                      <option value="">
                        Détecter depuis la colonne « Site » du fichier
                      </option>
                      {db.sites.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.nom} ({s.region})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className={labelCls}>
                    Personne qui importe la donnée *
                  </label>
                  <input
                    type="text"
                    required
                    value={impCoordinator}
                    onChange={(e) => {
                      setImpCoordinator(e.target.value);
                      if (impError) setImpError(null);
                    }}
                    placeholder="Ex. Mamadou Diallo, Fatou Kiné Sarr…"
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className={labelCls}>
                    Note sur les données importées *
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={impNotes}
                    onChange={(e) => {
                      setImpNotes(e.target.value);
                      if (impError) setImpError(null);
                    }}
                    placeholder="Précisez la source, la période couverte, les points particuliers ou réserves sur ce fichier…"
                    className="w-full rounded-lg border border-[#D4DCD7] bg-white px-3 py-2 text-[14px] text-[#1A2620] placeholder:text-[#84948B] focus:border-[#0D5C46] focus:outline-none"
                  />
                  <p className="mt-1.5 text-[12.5px] text-[#7A8B82]">
                    Conservée dans le sas de validation et dans l’historique permanent des fiches.
                  </p>
                </div>

                <div className="border-t border-[#EAEEEC] pt-4">
                  <button
                    type="button"
                    onClick={() => {
                      downloadCollectionTemplate(impModule, db, settings);
                      onNotify(
                        `Modèle « ${TABLE_META[impModule].label} » téléchargé (.xlsx).`
                      );
                    }}
                    className="inline-flex h-9.5 w-full items-center justify-center gap-2 rounded-lg border border-[#B8DEC9] bg-[#ECF8F3] px-4 text-[13.5px] font-semibold text-[#0D5C46] hover:bg-[#DFF3E9] transition-colors"
                  >
                    <Download className="h-4 w-4" />
                    <span>
                      Télécharger le modèle {TABLE_META[impModule].label} (.xlsx)
                    </span>
                  </button>
                  <p className="mt-1.5 text-[12.5px] text-[#7A8B82]">
                    Inclut un 2ᵉ onglet « Listes_autorisees » avec vos sites, cultures et listes personnalisées.
                  </p>
                </div>
              </div>

              <div className="lg:col-span-7 rounded-xl border border-[#E4E9E6] bg-white p-5 flex flex-col justify-between gap-4">
                <div>
                  <h2 className="font-display text-[17px] font-semibold text-[#1A2620]">
                    2. Déposer le fichier transmis (.xlsx ou .csv)
                  </h2>
                  <p className="mt-0.5 text-[13.5px] text-[#5F7067]">
                    Le contrôle complet inspecte toutes les colonnes, repère les doublons (dans le fichier et en base) et signale toute erreur de format.
                  </p>
                </div>

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOver(true);
                  }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOver(false);
                    const file = e.dataTransfer.files?.[0];
                    if (file) void processFile(file);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  className={`flex flex-1 min-h-[220px] cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
                    dragOver
                      ? 'border-[#0D5C46] bg-[#ECF8F3]'
                      : 'border-[#CFD9D4] bg-[#FAFBFB] hover:border-[#0D5C46]'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void processFile(f);
                      e.target.value = '';
                    }}
                  />
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#ECF8F3] text-[#0D5C46]">
                    <Upload className="h-5 w-5" />
                  </div>
                  <p className="mt-3 font-display text-[15.5px] font-semibold text-[#1A2620]">
                    {impFileName
                      ? `Fichier chargé : ${impFileName}`
                      : 'Glissez un fichier ici ou cliquez pour parcourir'}
                  </p>
                  <p className="mt-1 text-[13.5px] text-[#728279]">
                    Formats acceptés : classeur tableur (.xlsx, .xls) ou fichier texte (.csv)
                  </p>
                </div>

                {impError && (
                  <div className="flex items-start gap-2.5 rounded-xl border border-[#F5C6C6] bg-[#FEF2F2] px-4 py-3 text-[13.5px] font-medium text-[#B91C1C]">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{impError}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Full-Column Live Validation Table */}
            {impParsed && (
              <div className="overflow-hidden rounded-xl border border-[#E4E9E6] bg-white">
                <div className="flex flex-col gap-3 border-b border-[#EAEEEC] px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="space-y-1">
                    <h3 className="font-display text-[17px] font-semibold text-[#1A2620]">
                      3. Contrôle complet avant soumission ({impParsed.rows.length} ligne
                      {impParsed.rows.length > 1 ? 's' : ''})
                    </h3>
                    <p className="text-[13.5px] text-[#5F7067]">
                      Colonnes du fichier ({impParsed.detectedColumns.length}) :{' '}
                      <span className="font-medium text-[#1A2620]">
                        {impParsed.detectedColumns.join(', ')}
                      </span>
                    </p>
                    <p className="text-[13.5px] text-[#5F7067]">
                      <span className="font-semibold text-[#B91C1C]">
                        {impErrorCount} erreur(s) bloquante(s)
                        {impFormatErrorCount > 0
                          ? ` dont ${impFormatErrorCount} format texte`
                          : ''}
                      </span>{' '}
                      ·{' '}
                      <span className="font-semibold text-[#B45309]">
                        {impDupCount} doublon(s)
                      </span>{' '}
                      ·{' '}
                      <span className="font-semibold text-[#B45309]">
                        {impWarnCount} alerte(s)
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCommitImport(false)}
                      className={`inline-flex h-10 items-center gap-1.5 rounded-lg px-4 text-[13.5px] font-semibold ${
                        canValidateBatches
                          ? 'border border-[#D4DCD7] bg-white text-[#1A2620] hover:bg-[#F6F8F7]'
                          : 'bg-[#0D5C46] text-white hover:bg-[#0A4A38]'
                      }`}
                    >
                      <ClipboardList className="h-4 w-4" />
                      <span>Envoyer au sas de validation</span>
                    </button>

                    {canValidateBatches && (
                      <button
                        type="button"
                        onClick={() => handleCommitImport(true)}
                        className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#0D5C46] px-4 text-[13.5px] font-semibold text-white hover:bg-[#0A4A38]"
                      >
                        <Check className="h-4 w-4" />
                        <span>
                          {impErrorCount > 0
                            ? 'Intégrer les lignes valides'
                            : 'Intégrer directement'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="bg-[#FAFBFB] p-5">
                  <CollectionValidationTable
                    module={impModule}
                    rows={impParsed.rows}
                    rawCells={impParsed.rawCells}
                    issues={impParsed.issues}
                    settings={settings}
                    editable
                    onUpdateCell={handleUpdateImportCell}
                    onRemoveRow={handleRemoveImportPreviewRow}
                    onRemoveDuplicates={handleRemoveImportDuplicates}
                    onAutoFixVolumes={handleAutoFixImportVolumes}
                  />
                </div>
              </div>
            )}
          </section>
        )}

        {/* ===================================================================
         * TAB 3: HISTORIQUE COMPLET DE TOUTES LES FICHES RENSEIGNÉES
         * ================================================================= */}
        {activeTab === 'history' && (
          <section className="space-y-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <h2 className="font-display text-[17px] font-semibold text-[#1A2620]">
                  Historique complet des fiches ({historyBatches.length} / {batches.length})
                </h2>
                <p className="mt-0.5 text-[13.5px] text-[#5F7067]">
                  Archive permanente de chaque fichier importé et chaque enquête renseignée, y compris après validation.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#728279]" />
                  <input
                    type="text"
                    value={histSearch}
                    onChange={(e) => setHistSearch(e.target.value)}
                    placeholder="Rechercher auteur, note, fichier…"
                    className="h-9.5 w-56 sm:w-64 rounded-lg border border-[#D4DCD7] bg-white pl-9 pr-3 text-[14px] text-[#1A2620] placeholder:text-[#84948B] focus:border-[#0D5C46] focus:outline-none"
                  />
                </div>

                <select
                  aria-label="Filtrer par statut"
                  value={histStatus}
                  onChange={(e) =>
                    setHistStatus(
                      e.target.value as 'all' | 'valide' | 'a_valider' | 'rejete'
                    )
                  }
                  className="h-9.5 rounded-lg border border-[#D4DCD7] bg-white px-3 text-[13.5px] font-medium text-[#1A2620] focus:border-[#0D5C46] focus:outline-none"
                >
                  <option value="all">Tous les statuts</option>
                  <option value="valide">Validées & intégrées</option>
                  <option value="a_valider">En attente de validation</option>
                  <option value="rejete">Rejetées</option>
                </select>

                <select
                  aria-label="Filtrer par canal"
                  value={histChannel}
                  onChange={(e) =>
                    setHistChannel(e.target.value as 'all' | CollectionChannel)
                  }
                  className="h-9.5 rounded-lg border border-[#D4DCD7] bg-white px-3 text-[13.5px] font-medium text-[#1A2620] focus:border-[#0D5C46] focus:outline-none"
                >
                  <option value="all">Tous les canaux</option>
                  <option value="import_responsable">Import responsables</option>
                  <option value="formulaire_enquete">Formulaires d’enquête</option>
                </select>

                <select
                  aria-label="Filtrer par module"
                  value={histModule}
                  onChange={(e) =>
                    setHistModule(e.target.value as 'all' | CollectibleModule)
                  }
                  className="h-9.5 rounded-lg border border-[#D4DCD7] bg-white px-3 text-[13.5px] font-medium text-[#1A2620] focus:border-[#0D5C46] focus:outline-none"
                >
                  <option value="all">Tous les modules</option>
                  {COLLECTIBLE_MODULES.map((m) => (
                    <option key={m} value={m}>
                      {TABLE_META[m].label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {historyBatches.length === 0 ? (
              <div className="rounded-xl border border-[#E4E9E6] bg-[#FAFBFB] px-6 py-12 text-center text-[14px] text-[#728279]">
                Aucune fiche ne correspond à ces critères de recherche.
              </div>
            ) : (
              <div className="space-y-3.5">
                {historyBatches.map((batch) => {
                  const isOpen = histExpandedId === batch.id;
                  return (
                    <article
                      key={batch.id}
                      className="overflow-hidden rounded-xl border border-[#E4E9E6] bg-white"
                    >
                      <div className="flex flex-col gap-3.5 px-5 py-4 lg:flex-row lg:items-start lg:justify-between">
                        <div className="min-w-0 flex-1 space-y-2">
                          <div className="flex flex-wrap items-center gap-2 text-[13px]">
                            <span className="font-mono font-semibold text-[#1A2620]">
                              {batch.code}
                            </span>
                            <span className="text-[#CBD4CF]">·</span>
                            <span className="font-medium text-[#4D5E55]">
                              {batch.channel === 'import_responsable'
                                ? 'Import responsable'
                                : 'Formulaire d’enquête'}
                            </span>
                            <span className="text-[#CBD4CF]">·</span>
                            <span className="font-medium text-[#4D5E55]">
                              {TABLE_META[batch.module].label}
                            </span>
                            <span className="text-[#CBD4CF]">·</span>
                            <span className="inline-flex items-center gap-1 font-medium text-[#0D5C46]">
                              <MapPin className="h-3.5 w-3.5" />
                              {batch.zoneName}
                            </span>
                            <span
                              className={`rounded-md px-2 py-0.5 text-[12px] font-semibold ${
                                batch.status === 'valide'
                                  ? 'bg-[#ECF8F3] text-[#0D5C46]'
                                  : batch.status === 'a_valider'
                                    ? 'bg-[#FEF3C7] text-[#B45309]'
                                    : 'bg-[#FEE2E2] text-[#B91C1C]'
                              }`}
                            >
                              {batch.status === 'valide'
                                ? 'Validée & intégrée'
                                : batch.status === 'a_valider'
                                  ? 'À valider'
                                  : 'Rejetée'}
                            </span>
                          </div>

                          <p className="font-display text-[16px] font-semibold text-[#1A2620]">
                            {batch.sourceName}
                          </p>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13.5px] text-[#5F7067]">
                            <span className="inline-flex items-center gap-1.5">
                              <User className="h-3.5 w-3.5 text-[#728279]" />
                              Renseigné par <strong className="font-semibold text-[#1A2620]">{batch.submittedBy}</strong>
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <Clock className="h-3.5 w-3.5 text-[#728279]" />
                              {formatStampFr(batch.submittedAt)}
                            </span>
                            <span className="font-mono text-[13px] font-semibold text-[#1A2620] tabular-nums">
                              {batch.rows.length} ligne(s)
                              {batch.initialRowCount &&
                              batch.initialRowCount > batch.rows.length
                                ? ` (sur ${batch.initialRowCount} initiales)`
                                : ''}
                            </span>
                            {batch.validatedAt && (
                              <span className="font-medium text-[#0D5C46]">
                                · Validé {formatStampFr(batch.validatedAt)}
                                {batch.validatedBy
                                  ? ` par ${batch.validatedBy}`
                                  : ''}
                              </span>
                            )}
                          </div>

                          {batch.notes && (
                            <div className="flex items-start gap-2 rounded-lg border border-[#E6ECE9] bg-[#F7F9F8] px-3.5 py-2 text-[13.5px] text-[#3B4C44]">
                              <MessageSquareText className="mt-0.5 h-4 w-4 shrink-0 text-[#0D5C46]" />
                              <div>
                                <span className="font-semibold text-[#1A2620]">
                                  Note :{' '}
                                </span>
                                <span>{batch.notes}</span>
                              </div>
                            </div>
                          )}

                          {batch.rejectedReason && (
                            <p className="text-[13.5px] font-medium text-[#B91C1C]">
                              Motif du rejet : {batch.rejectedReason}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setHistExpandedId(isOpen ? null : batch.id)
                            }
                            className="inline-flex h-9.5 items-center gap-1.5 rounded-lg border border-[#D4DCD7] bg-white px-3.5 text-[13.5px] font-semibold text-[#1A2620] hover:bg-[#F6F8F7]"
                          >
                            <span>
                              {isOpen
                                ? 'Masquer la fiche'
                                : `Voir les colonnes (${batch.rows.length})`}
                            </span>
                            {isOpen ? (
                              <ChevronUp className="h-4 w-4 text-[#5F7067]" />
                            ) : (
                              <ChevronDown className="h-4 w-4 text-[#5F7067]" />
                            )}
                          </button>

                          {batch.status === 'valide' && (
                            <button
                              type="button"
                              onClick={() => onOpenTable(batch.module)}
                              className="inline-flex h-9.5 items-center gap-1.5 rounded-lg border border-[#B8DEC9] bg-[#ECF8F3] px-3.5 text-[13.5px] font-semibold text-[#0D5C46] hover:bg-[#DFF3E9]"
                            >
                              <span>Voir {TABLE_META[batch.module].label}</span>
                              <ArrowUpRight className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      {isOpen && (
                        <div className="border-t border-[#EAEEEC] bg-[#FAFBFB] px-5 py-4">
                          <CollectionValidationTable
                            module={batch.module as CollectibleModule}
                            rows={batch.rows}
                            rawCells={batch.rawCells}
                            issues={batch.issues}
                            settings={settings}
                            editable={false}
                          />
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
};
