import React, { useMemo, useState } from 'react';
import {
  Database,
  FileSpreadsheet,
  FileText,
  Globe,
  MapPin,
  X,
} from 'lucide-react';
import { DatabaseState } from '../../types/database';
import {
  KoboExportOptions,
  KoboFormValues,
  KoboImportedForm,
  KoboRankExportMode,
} from '../../types/kobo';
import {
  exportKoboSubmissionsCsv,
  exportKoboSubmissionsGeoJson,
  exportKoboSubmissionsKml,
  exportKoboSubmissionsXlsx,
  KoboDetailedColumn,
} from '../../utils/xlsformEngine';
import {
  buildExcelSummaryRows,
  buildSurveyAnalysis,
} from '../../utils/surveyAnalyticsEngine';
import { downloadLinkedSnapshotJson } from '../../utils/dataLinkage';
import { DEFAULT_DATA_SETTINGS } from '../../data/databaseSeed';
import { KoboColumnSelectorList } from './KoboColumnSelectorList';

interface KoboExportModalProps {
  form: KoboImportedForm;
  db?: DatabaseState;
  allCols: KoboDetailedColumn[];
  initialSelectedSet: Set<string>;
  filteredSubIds: string[];
  computedBySubId: Map<string, KoboFormValues>;
  initialOptions: KoboExportOptions;
  onSyncSelectedColumns: (nextSet: Set<string>) => void;
  onUpdateExportOptions: (opts: KoboExportOptions) => void;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

type RowScope = 'filtered' | 'all' | 'approved';

export const KoboExportModal: React.FC<KoboExportModalProps> = ({
  form,
  db,
  allCols,
  initialSelectedSet,
  filteredSubIds,
  computedBySubId,
  initialOptions,
  onSyncSelectedColumns,
  onUpdateExportOptions,
  onClose,
  onNotify,
}) => {
  const [selectedSet, setSelectedSet] = useState<Set<string>>(
    () => new Set(initialSelectedSet)
  );
  const [rowScope, setRowScope] = useState<RowScope>(
    filteredSubIds.length < form.submissions.length ? 'filtered' : 'all'
  );
  const [mode, setMode] = useState<'labels' | 'codes'>(initialOptions.mode);
  const [includeGroups, setIncludeGroups] = useState<boolean>(
    initialOptions.includeGroups
  );
  const [includeMeta, setIncludeMeta] = useState<boolean>(
    initialOptions.includeMeta !== false
  );
  const [rankMode, setRankMode] = useState<KoboRankExportMode>(
    initialOptions.rankMode ?? 'analysis'
  );
  const [includeSummarySheet, setIncludeSummarySheet] = useState<boolean>(
    initialOptions.includeSummarySheet !== false
  );

  const hasRankCols = useMemo(
    () => allCols.some((c) => c.detachedKind === 'rank_option'),
    [allCols]
  );

  const approvedSubs = useMemo(
    () => form.submissions.filter((s) => s.status === 'valide'),
    [form.submissions]
  );

  const targetSubmissions = useMemo(() => {
    if (rowScope === 'approved') return approvedSubs;
    if (rowScope === 'filtered') {
      const fSet = new Set(filteredSubIds);
      return form.submissions.filter((s) => fSet.has(s.id));
    }
    return form.submissions;
  }, [rowScope, approvedSubs, filteredSubIds, form.submissions]);

  const buildFinalOptions = (): KoboExportOptions => ({
    mode,
    includeGroups,
    includeMeta,
    rankMode,
    includeSummarySheet,
    selectedColumns: Array.from(selectedSet),
    submissionIds: targetSubmissions.map((s) => s.id),
  });

  const handleExportXlsx = () => {
    if (selectedSet.size === 0 && !includeMeta) {
      onNotify('Cochez au moins une colonne avant d’exporter.');
      return;
    }
    const opts = buildFinalOptions();
    onUpdateExportOptions(opts);
    const summaryRows = includeSummarySheet
      ? buildExcelSummaryRows(
          buildSurveyAnalysis(
            form,
            targetSubmissions,
            allCols,
            selectedSet,
            computedBySubId
          )
        )
      : undefined;
    exportKoboSubmissionsXlsx(form, opts, summaryRows);
    onNotify(
      `Export Excel téléchargé (${targetSubmissions.length} fiches, ${selectedSet.size} colonnes).`
    );
    onClose();
  };

  const handleExportCsv = () => {
    if (selectedSet.size === 0 && !includeMeta) {
      onNotify('Cochez au moins une colonne avant d’exporter.');
      return;
    }
    const opts = buildFinalOptions();
    onUpdateExportOptions(opts);
    exportKoboSubmissionsCsv(form, opts);
    onNotify(
      `Export CSV téléchargé (${targetSubmissions.length} fiches, ${selectedSet.size} colonnes).`
    );
    onClose();
  };

  const handleExportBackendJson = () => {
    const targetForm: KoboImportedForm = {
      ...form,
      submissions: targetSubmissions,
    };
    const emptyDb: DatabaseState = db ?? {
      sites: [],
      productions: [],
      organisations: [],
      pertes: [],
      prix: [],
      formations: [],
      alertes: [],
      journal: [],
      dictionnaire: [],
    };
    downloadLinkedSnapshotJson(
      {
        db: emptyDb,
        notes: [],
        attachments: [],
        savedViews: [],
        pinnedTables: [],
        dataSettings: DEFAULT_DATA_SETTINGS,
        collectionBatches: [],
        koboForms: [targetForm],
        isDemoData: false,
      },
      `${form.formId}_donnees.json`
    );
    onNotify('Export JSON structuré téléchargé.');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4">
      <div
        className="fixed inset-0 bg-black/45"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E2E8ED] px-4 sm:px-5 py-3.5 shrink-0">
          <div>
            <h3 className="font-display text-[17px] font-bold text-[#111927]">
              Exporter les données
            </h3>
            <p className="text-[12.5px] text-[#5E6E7D]">
              Sélectionnez les colonnes et le format d’export.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#E2E8ED] text-[#5E6E7D] hover:bg-[#F5F8FA]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 2-Column Body */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 overflow-y-auto crm-scroll p-4 sm:p-5">
          {/* Left: Hierarchical Column Selection */}
          <div className="lg:col-span-7 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12.5px] font-bold text-[#111927]">
                Colonnes ({selectedSet.size}/{allCols.length})
              </span>
              <button
                type="button"
                onClick={() => {
                  onSyncSelectedColumns(new Set(selectedSet));
                  onNotify('Sélection appliquée au Tableau et à l’Analyse.');
                }}
                className="text-[11.5px] font-semibold text-[#156598] hover:underline"
              >
                Appliquer aussi à l’affichage
              </button>
            </div>

            <KoboColumnSelectorList
              allCols={allCols}
              selectedSet={selectedSet}
              onChangeSelected={setSelectedSet}
              maxHeightCls="max-h-[340px]"
            />

            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#E2E8ED] bg-[#F7F9FB] px-3 py-2 text-[12.5px]">
              <input
                type="checkbox"
                checked={includeMeta}
                onChange={(e) => setIncludeMeta(e.target.checked)}
                className="h-4 w-4 accent-[#0D5C46]"
              />
              <span className="font-medium text-[#253240]">
                Inclure Code, UUID, Date et Statut
              </span>
            </label>
          </div>

          {/* Right: Export Scope, Value Format, Rank Mode & Download */}
          <div className="lg:col-span-5 space-y-4">
            {/* Row scope */}
            <div className="space-y-1.5">
              <span className="block text-[11.5px] font-bold uppercase tracking-wider text-[#5B6B7A]">
                Lignes
              </span>
              <div className="space-y-1.5 text-[12.5px]">
                <label className="flex cursor-pointer items-center justify-between rounded-lg border border-[#DCE4EC] px-3 py-2 hover:bg-[#F7F9FB]">
                  <span className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="rowScope"
                      checked={rowScope === 'filtered'}
                      onChange={() => setRowScope('filtered')}
                      className="accent-[#0D5C46]"
                    />
                    <span className="font-medium text-[#253240]">
                      Périmètre filtré
                    </span>
                  </span>
                  <span className="font-mono text-[12px] font-bold text-[#156598]">
                    {filteredSubIds.length}
                  </span>
                </label>
                <label className="flex cursor-pointer items-center justify-between rounded-lg border border-[#DCE4EC] px-3 py-2 hover:bg-[#F7F9FB]">
                  <span className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="rowScope"
                      checked={rowScope === 'approved'}
                      onChange={() => setRowScope('approved')}
                      className="accent-[#0D5C46]"
                    />
                    <span className="font-medium text-[#253240]">
                      Approuvées uniquement
                    </span>
                  </span>
                  <span className="font-mono text-[12px] font-bold text-[#0E7454]">
                    {approvedSubs.length}
                  </span>
                </label>
                <label className="flex cursor-pointer items-center justify-between rounded-lg border border-[#DCE4EC] px-3 py-2 hover:bg-[#F7F9FB]">
                  <span className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="rowScope"
                      checked={rowScope === 'all'}
                      onChange={() => setRowScope('all')}
                      className="accent-[#0D5C46]"
                    />
                    <span className="font-medium text-[#253240]">
                      Toutes les fiches
                    </span>
                  </span>
                  <span className="font-mono text-[12px] font-bold text-[#475666]">
                    {form.submissions.length}
                  </span>
                </label>
              </div>
            </div>

            {/* Value Format */}
            <div className="space-y-1.5">
              <span className="block text-[11.5px] font-bold uppercase tracking-wider text-[#5B6B7A]">
                Valeurs
              </span>
              <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-[#EEF2F6] p-1 text-[12px]">
                <button
                  type="button"
                  onClick={() => setMode('labels')}
                  className={`rounded-md py-1.5 font-semibold transition-colors ${
                    mode === 'labels'
                      ? 'bg-white text-[#111927] shadow-2xs'
                      : 'text-[#5E6E7D]'
                  }`}
                >
                  Libellés (Oui / Non)
                </button>
                <button
                  type="button"
                  onClick={() => setMode('codes')}
                  className={`rounded-md py-1.5 font-semibold transition-colors ${
                    mode === 'codes'
                      ? 'bg-white text-[#111927] shadow-2xs'
                      : 'text-[#5E6E7D]'
                  }`}
                >
                  Codes (1 / 0)
                </button>
              </div>
            </div>

            {/* Rank Export Mode */}
            {hasRankCols && (
              <div className="space-y-1.5">
                <span className="block text-[11.5px] font-bold uppercase tracking-wider text-[#5B6B7A]">
                  Classements
                </span>
                <select
                  value={rankMode}
                  onChange={(e) =>
                    setRankMode(e.target.value as KoboRankExportMode)
                  }
                  className="h-9 w-full rounded-lg border border-[#D2DBE2] bg-white px-2.5 text-[12.5px] font-medium text-[#253240] focus:border-[#0D5C46] focus:outline-none"
                >
                  <option value="analysis">1er choix + Top 3 + Score</option>
                  <option value="top3_only">1er choix + Top 3 (Oui/Non)</option>
                  <option value="score_only">Score pondéré (3 / 2 / 1 / 0)</option>
                  <option value="raw">Rangs bruts (1er / 2e / Non)</option>
                </select>
              </div>
            )}

            {/* Extra Options */}
            <div className="space-y-2 border-t border-[#EDF1F5] pt-3 text-[12.5px]">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={includeSummarySheet}
                  onChange={(e) => setIncludeSummarySheet(e.target.checked)}
                  className="h-4 w-4 accent-[#0D5C46]"
                />
                <span className="font-medium text-[#253240]">
                  Ajouter l’onglet Synthèse dans Excel
                </span>
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={includeGroups}
                  onChange={(e) => setIncludeGroups(e.target.checked)}
                  className="h-4 w-4 accent-[#0D5C46]"
                />
                <span className="text-[#253240]">
                  Inclure les sections en en-têtes
                </span>
              </label>
            </div>

            {/* Primary Download Buttons */}
            <div className="space-y-2 border-t border-[#EDF1F5] pt-3">
              <button
                type="button"
                disabled={targetSubmissions.length === 0}
                onClick={handleExportXlsx}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0D5C46] px-4 py-2.5 text-[13px] font-semibold text-white hover:bg-[#0A4A38] disabled:opacity-50"
              >
                <FileSpreadsheet className="h-4 w-4" />
                <span>Excel (.xlsx)</span>
              </button>
              <button
                type="button"
                disabled={targetSubmissions.length === 0}
                onClick={handleExportCsv}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#D4DDE4] bg-white px-4 py-2 text-[13px] font-semibold text-[#253240] hover:bg-[#F5F8FA] disabled:opacity-50"
              >
                <FileText className="h-4 w-4 text-[#5E6E7D]" />
                <span>CSV (.csv)</span>
              </button>

              <div className="grid grid-cols-3 gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleExportBackendJson}
                  className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-[#E2E8ED] bg-[#F7F9FB] px-2.5 py-1.5 text-[11.5px] font-semibold text-[#111927] hover:bg-[#ECF8F3] hover:text-[#0D5C46]"
                >
                  <Database className="h-3.5 w-3.5" />
                  <span>JSON</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const ok = exportKoboSubmissionsGeoJson(form);
                    onNotify(
                      ok
                        ? 'Export GeoJSON téléchargé.'
                        : 'Aucune donnée GPS dans cette enquête.'
                    );
                  }}
                  className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-[#E2E8ED] bg-[#F7F9FB] px-2.5 py-1.5 text-[11.5px] font-semibold text-[#344250] hover:bg-[#ECF8F3] hover:text-[#0D5C46]"
                >
                  <Globe className="h-3.5 w-3.5" />
                  <span>GeoJSON</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const ok = exportKoboSubmissionsKml(form);
                    onNotify(
                      ok
                        ? 'Export KML téléchargé.'
                        : 'Aucune donnée GPS dans cette enquête.'
                    );
                  }}
                  className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-[#E2E8ED] bg-[#F7F9FB] px-2.5 py-1.5 text-[11.5px] font-semibold text-[#344250] hover:bg-[#ECF8F3] hover:text-[#0D5C46]"
                >
                  <MapPin className="h-3.5 w-3.5" />
                  <span>KML</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
