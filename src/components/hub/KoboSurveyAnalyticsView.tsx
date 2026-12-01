import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  Download,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { DatabaseState } from '../../types/database';
import {
  KoboFormValues,
  KoboImportedForm,
  KoboSubmissionRecord,
  KoboSubmissionStatus,
} from '../../types/kobo';
import {
  KoboDetailedColumn,
  resolveKoboColumnValue,
} from '../../utils/xlsformEngine';
import {
  buildSurveyAnalysis,
  RankAnalysisMode,
  SurveyAnalysisQuestion,
} from '../../utils/surveyAnalyticsEngine';
import { resolveSubmissionEntityLinks } from '../../utils/dataLinkage';

interface KoboSurveyAnalyticsViewProps {
  form: KoboImportedForm;
  db?: DatabaseState;
  allCols: KoboDetailedColumn[];
  selectedColNames: Set<string>;
  computedBySubId: Map<string, KoboFormValues>;
  statusFilter: 'all' | KoboSubmissionStatus;
  onChangeStatusFilter: (status: 'all' | KoboSubmissionStatus) => void;
  onOpenColumnSelector: () => void;
  onOpenExportModal: (filteredSubIds: string[]) => void;
}

type Tone = 'good' | 'bad' | 'neutral';

const SCALE_SEGMENT_COLORS = [
  'bg-[#94A3B8]',
  'bg-[#3B82F6]',
  'bg-[#0D8A4E]',
  'bg-[#F59E0B]',
  'bg-[#E11D48]',
  'bg-[#6366F1]',
  'bg-[#0F766E]',
];

function fmtNum(n: number): string {
  if (!Number.isFinite(n)) return '0';
  return new Intl.NumberFormat('fr-FR', {
    maximumFractionDigits: 2,
  }).format(n);
}

function fmtPct(val: number): string {
  const clamped = Math.max(0, Math.min(100, val));
  if (Math.abs(clamped - Math.round(clamped)) < 0.05) {
    return `${Math.round(clamped)}%`;
  }
  return `${clamped.toFixed(1).replace('.', ',')}%`;
}

/**
 * Anneau de progression inspiré directement de la page Analyse & KPIs.
 */
const KpiRing: React.FC<{
  percent: number;
  tone: Tone;
  label?: string;
}> = ({ percent, tone, label }) => {
  const safePct = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0));
  const r = 25.5;
  const circumference = 2 * Math.PI * r;
  const dashOffset = circumference * (1 - safePct / 100);
  const strokeColor =
    tone === 'good' ? '#0D8A4E' : tone === 'bad' ? '#E11D48' : '#1D4ED8';
  const textFill =
    tone === 'good' ? '#0B7443' : tone === 'bad' ? '#D81B4C' : '#1E40AF';
  const displayLabel = label ?? fmtPct(safePct);
  const fontSize = displayLabel.length >= 6 ? 10.5 : 12.2;

  return (
    <div className="relative inline-flex h-[58px] w-[58px] shrink-0 items-center justify-center">
      <svg viewBox="0 0 64 64" className="h-full w-full block" role="img" aria-label={displayLabel}>
        <circle cx="32" cy="32" r={r} fill="none" stroke="#EDF2F5" strokeWidth="5.5" />
        {safePct > 0 && (
          <circle
            cx="32"
            cy="32"
            r={r}
            fill="none"
            stroke={strokeColor}
            strokeWidth="5.5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            transform="rotate(-90 32 32)"
          />
        )}
        <text
          x="32"
          y="32.5"
          textAnchor="middle"
          dominantBaseline="central"
          fill={textFill}
          fontSize={fontSize}
          fontWeight="700"
          className="font-sans tabular-nums"
        >
          {displayLabel}
        </text>
      </svg>
    </div>
  );
};

const KpiFilterSelect: React.FC<{
  ariaLabel: string;
  value: string;
  onChange: (val: string) => void;
  options: { value: string; label: string }[];
  active?: boolean;
}> = ({ ariaLabel, value, onChange, options, active }) => (
  <div className="relative inline-flex w-full sm:w-auto items-center">
    <select
      aria-label={ariaLabel}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`h-8.5 w-full sm:w-auto appearance-none rounded-lg border pl-3 pr-7.5 text-[12.5px] font-medium cursor-pointer transition-colors focus:border-[#0D5C46] focus:outline-none ${
        active
          ? 'border-[#0D5C46] bg-[#ECF8F3] text-[#0D5C46] font-semibold'
          : 'border-[#D5DDD9] bg-white text-[#24332C] hover:border-[#A8B8B0]'
      }`}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
    <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-[#5F7067]" />
  </div>
);

const MiniStatPair: React.FC<{
  leftLabel: string;
  leftValue: string;
  leftTone?: Tone;
  rightLabel: string;
  rightValue: string;
  rightTone?: Tone;
}> = ({
  leftLabel,
  leftValue,
  leftTone = 'neutral',
  rightLabel,
  rightValue,
  rightTone = 'neutral',
}) => {
  const toneCls = (t: Tone) =>
    t === 'good'
      ? 'bg-[#EEF9F3] text-[#0B6B49]'
      : t === 'bad'
        ? 'bg-[#FFF1F3] text-[#D11943]'
        : 'bg-[#F5F7F6] text-[#37483F]';

  return (
    <div className="grid w-full grid-cols-2 divide-x divide-[#E3EAE6] overflow-hidden rounded-xl border border-[#E3EAE6]">
      <div className={`px-2.5 py-2 text-center min-w-0 ${toneCls(leftTone)}`}>
        <span className="block text-[10.5px] font-medium text-[#64756C] truncate">
          {leftLabel}
        </span>
        <span className="mt-0.5 block font-mono text-[12px] font-bold tabular-nums truncate">
          {leftValue}
        </span>
      </div>
      <div className={`px-2.5 py-2 text-center min-w-0 ${toneCls(rightTone)}`}>
        <span className="block text-[10.5px] font-medium text-[#64756C] truncate">
          {rightLabel}
        </span>
        <span className="mt-0.5 block font-mono text-[12px] font-bold tabular-nums truncate">
          {rightValue}
        </span>
      </div>
    </div>
  );
};

export const KoboSurveyAnalyticsView: React.FC<KoboSurveyAnalyticsViewProps> = ({
  form,
  db,
  allCols,
  selectedColNames,
  computedBySubId,
  statusFilter,
  onChangeStatusFilter,
  onOpenColumnSelector,
  onOpenExportModal,
}) => {
  const [activeSection, setActiveSection] = useState<string>('ALL');
  const [globalRankMode, setGlobalRankMode] =
    useState<RankAnalysisMode>('weighted_score');
  const [cardRankModes, setCardRankModes] = useState<
    Record<string, RankAnalysisMode>
  >({});
  const [siteFilter, setSiteFilter] = useState<string>('ALL');
  const [crossFilters, setCrossFilters] = useState<Record<string, string>>({});
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Resolve AgriStock site foreign keys for every submission
  const linkedSitesMap = useMemo(() => {
    const map = new Map<string, { siteId?: string; siteName?: string }>();
    for (const sub of form.submissions) {
      const links = resolveSubmissionEntityLinks(form, sub, db);
      map.set(sub.id, {
        siteId: links.linkedSiteId,
        siteName: links.linkedSiteName,
      });
    }
    return map;
  }, [form, db]);

  const linkedSitesList = useMemo(() => {
    const seen = new Map<string, string>();
    for (const info of linkedSitesMap.values()) {
      if (info.siteId && info.siteName) {
        seen.set(info.siteId, info.siteName);
      }
    }
    return Array.from(seen.entries()).sort((a, b) =>
      a[1].localeCompare(b[1], 'fr')
    );
  }, [linkedSitesMap]);

  const baseCandidates = useMemo(() => {
    return buildSurveyAnalysis(
      form,
      form.submissions,
      allCols,
      selectedColNames,
      computedBySubId
    ).crossFilterCandidates.slice(0, 3);
  }, [form, allCols, selectedColNames, computedBySubId]);

  const filteredSubmissions = useMemo<KoboSubmissionRecord[]>(() => {
    return form.submissions.filter((sub) => {
      if (statusFilter !== 'all' && sub.status !== statusFilter) return false;
      if (siteFilter !== 'ALL') {
        const info = linkedSitesMap.get(sub.id);
        if (info?.siteId !== siteFilter) return false;
      }
      const subDate = sub.submittedAt.slice(0, 10);
      if (dateFrom && subDate < dateFrom) return false;
      if (dateTo && subDate > dateTo) return false;

      const vals = computedBySubId.get(sub.id) ?? sub.values;
      for (const [colName, expected] of Object.entries(crossFilters)) {
        if (!expected) continue;
        const col = allCols.find((c) => c.name === colName);
        if (!col) continue;
        if (resolveKoboColumnValue(col, vals, form, 'labels') !== expected) {
          return false;
        }
      }
      return true;
    });
  }, [
    form,
    statusFilter,
    siteFilter,
    linkedSitesMap,
    dateFrom,
    dateTo,
    crossFilters,
    allCols,
    computedBySubId,
  ]);

  const report = useMemo(
    () =>
      buildSurveyAnalysis(
        form,
        filteredSubmissions,
        allCols,
        selectedColNames,
        computedBySubId
      ),
    [form, filteredSubmissions, allCols, selectedColNames, computedBySubId]
  );

  const groupedSections = useMemo(() => {
    const out: { title: string; questions: SurveyAnalysisQuestion[] }[] = [];
    for (const q of report.questions) {
      const last = out[out.length - 1];
      if (last && last.title === q.groupPath) {
        last.questions.push(q);
      } else {
        out.push({ title: q.groupPath, questions: [q] });
      }
    }
    return out;
  }, [report.questions]);

  const visibleSections = useMemo(
    () =>
      activeSection === 'ALL'
        ? groupedSections
        : groupedSections.filter((s) => s.title === activeSection),
    [groupedSections, activeSection]
  );

  const hasRankQuestions = useMemo(
    () => report.questions.some((q) => q.kind === 'case3_rank'),
    [report.questions]
  );

  const hasFilters =
    statusFilter !== 'all' ||
    siteFilter !== 'ALL' ||
    Boolean(dateFrom) ||
    Boolean(dateTo) ||
    Object.values(crossFilters).some(Boolean);

  const resetFilters = () => {
    onChangeStatusFilter('all');
    setSiteFilter('ALL');
    setCrossFilters({});
    setDateFrom('');
    setDateTo('');
  };

  const approvalPct =
    report.totalSubmissions > 0
      ? Math.round((report.approvedCount / report.totalSubmissions) * 100)
      : 0;

  const linkedCount = filteredSubmissions.filter((s) =>
    Boolean(linkedSitesMap.get(s.id)?.siteId)
  ).length;

  return (
    <div className="flex-1 min-h-0 overflow-y-auto crm-scroll bg-[#F4F6F5]">
      <div className="mx-auto max-w-[1440px] space-y-5 px-3.5 py-4 sm:px-6 sm:py-6">
        {/* ================================================================
            EXECUTIVE DARK HEADER (Aligned with Analyse & KPIs AgriStock)
           ================================================================ */}
        <header className="rounded-2xl bg-[#111927] px-4 py-4 sm:px-6 sm:py-5 text-white shadow-xs">
          <div className="flex flex-col gap-3.5 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <h2 className="font-display text-[19px] sm:text-[21px] font-bold tracking-tight truncate">
                {form.title}
              </h2>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-[#C5D2E0]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#10B981]" />
                  <strong className="font-mono text-white tabular-nums">
                    {report.approvedCount}
                  </strong>{' '}
                  approuvées ({approvalPct}%)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#F59E0B]" />
                  <strong className="font-mono text-white tabular-nums">
                    {report.pendingCount}
                  </strong>{' '}
                  en attente
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#F43F5E]" />
                  <strong className="font-mono text-white tabular-nums">
                    {report.rejectedCount}
                  </strong>{' '}
                  non approuvées
                </span>
                {linkedSitesList.length > 0 && (
                  <span className="text-[#9FB0C4]">
                    · {linkedCount}/{report.totalSubmissions} reliées aux sites
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onOpenColumnSelector}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-[12.5px] font-semibold text-white hover:bg-white/15 transition-colors"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>
                  Colonnes ({selectedColNames.size}/{allCols.length})
                </span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenExportModal(filteredSubmissions.map((s) => s.id))
                }
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0D8A4E] px-3.5 text-[12.5px] font-semibold text-white hover:bg-[#0B7443] transition-colors"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Exporter</span>
              </button>
            </div>
          </div>
        </header>

        {/* ================================================================
            SECTION NAVIGATION TABS (Matches AnalyticsKpiView)
           ================================================================ */}
        {groupedSections.length > 1 && (
          <nav
            aria-label="Sections"
            className="-mx-3.5 px-3.5 sm:mx-0 sm:px-0 overflow-x-auto"
          >
            <div className="inline-flex sm:flex sm:flex-wrap items-center gap-1.5 pb-0.5">
              <button
                type="button"
                onClick={() => setActiveSection('ALL')}
                className={`h-9 shrink-0 rounded-xl px-3.5 text-[13px] font-semibold transition-colors ${
                  activeSection === 'ALL'
                    ? 'bg-[#111927] text-white'
                    : 'border border-[#DFE6E2] bg-white text-[#41534A] hover:bg-[#EDF2EF]'
                }`}
              >
                Toutes les sections ({report.questions.length})
              </button>
              {groupedSections.map((s) => (
                <button
                  key={s.title}
                  type="button"
                  onClick={() => setActiveSection(s.title)}
                  className={`h-9 shrink-0 rounded-xl px-3.5 text-[13px] font-semibold transition-colors ${
                    activeSection === s.title
                      ? 'bg-[#111927] text-white'
                      : 'border border-[#DFE6E2] bg-white text-[#41534A] hover:bg-[#EDF2EF]'
                  }`}
                >
                  {s.title}
                </button>
              ))}
            </div>
          </nav>
        )}

        {/* ================================================================
            CLEAN FILTER BAR (Zero fluff, matching KPIs FilterSelect)
           ================================================================ */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#DFE6E2] bg-white px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <KpiFilterSelect
              ariaLabel="Statut"
              value={statusFilter}
              onChange={(v) =>
                onChangeStatusFilter(v as 'all' | KoboSubmissionStatus)
              }
              active={statusFilter !== 'all'}
              options={[
                { value: 'all', label: `Tous statuts (${form.submissions.length})` },
                { value: 'valide', label: 'Approuvées' },
                { value: 'en_attente', label: 'En attente' },
                { value: 'a_revoir', label: 'Non approuvées' },
              ]}
            />

            {linkedSitesList.length > 0 && (
              <KpiFilterSelect
                ariaLabel="Site"
                value={siteFilter}
                onChange={setSiteFilter}
                active={siteFilter !== 'ALL'}
                options={[
                  { value: 'ALL', label: 'Tous les sites' },
                  ...linkedSitesList.map(([id, name]) => ({
                    value: id,
                    label: name,
                  })),
                ]}
              />
            )}

            {baseCandidates.map((cand) => (
              <KpiFilterSelect
                key={cand.colName}
                ariaLabel={cand.label}
                value={crossFilters[cand.colName] ?? ''}
                onChange={(v) =>
                  setCrossFilters((p) => ({ ...p, [cand.colName]: v }))
                }
                active={Boolean(crossFilters[cand.colName])}
                options={[
                  { value: '', label: cand.label },
                  ...cand.options.map((opt) => ({ value: opt, label: opt })),
                ]}
              />
            ))}

            <input
              type="date"
              aria-label="Date de début"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="h-8.5 rounded-lg border border-[#D5DDD9] bg-white px-2.5 text-[12px] text-[#24332C] focus:border-[#0D5C46] focus:outline-none"
            />
            <input
              type="date"
              aria-label="Date de fin"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="h-8.5 rounded-lg border border-[#D5DDD9] bg-white px-2.5 text-[12px] text-[#24332C] focus:border-[#0D5C46] focus:outline-none"
            />

            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex h-8.5 items-center gap-1 rounded-lg px-2.5 text-[12.5px] font-semibold text-[#0D5C46] hover:bg-[#ECF8F3]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Réinitialiser</span>
              </button>
            )}
          </div>

          {hasRankQuestions && (
            <div className="inline-flex items-center rounded-lg border border-[#D5DDD9] bg-[#F5F7F6] p-0.5 text-[12px]">
              {(
                [
                  ['weighted_score', 'Score'],
                  ['top1', '1er choix'],
                  ['top3', 'Top 3'],
                ] as const
              ).map(([mode, lbl]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    setGlobalRankMode(mode);
                    setCardRankModes({});
                  }}
                  className={`rounded-md px-2.5 py-1 font-semibold transition-colors ${
                    globalRankMode === mode
                      ? 'bg-white text-[#111927] shadow-xs'
                      : 'text-[#5A6B62] hover:text-[#111927]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* ================================================================
            EMPTY STATES
           ================================================================ */}
        {report.totalSubmissions === 0 ? (
          <div className="rounded-2xl border border-[#DFE6E2] bg-white px-6 py-14 text-center space-y-2">
            <p className="text-[14.5px] font-semibold text-[#111927]">
              Aucune fiche sur ce périmètre.
            </p>
            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-[#CBD5D0] bg-white px-3 text-[12.5px] font-semibold text-[#111927] hover:bg-[#F5F7F6]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Réinitialiser</span>
              </button>
            )}
          </div>
        ) : report.questions.length === 0 ? (
          <div className="rounded-2xl border border-[#DFE6E2] bg-white px-6 py-14 text-center space-y-3">
            <p className="text-[14.5px] font-semibold text-[#111927]">
              Aucune colonne sélectionnée.
            </p>
            <button
              type="button"
              onClick={onOpenColumnSelector}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#111927] px-4 text-[13px] font-semibold text-white hover:bg-[#1E293B]"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Sélectionner des colonnes</span>
            </button>
          </div>
        ) : (
          /* ================================================================
             SECTIONS (KPI Matrix Style + Distribution Cards)
             ================================================================ */
          <div className="space-y-6">
            {visibleSections.map((section, sIdx) => {
              const numericQs = section.questions.filter(
                (q): q is Extract<SurveyAnalysisQuestion, { kind: 'numeric' }> =>
                  q.kind === 'numeric'
              );
              const scaleQs = section.questions.filter(
                (q): q is Extract<SurveyAnalysisQuestion, { kind: 'case2_scale' }> =>
                  q.kind === 'case2_scale'
              );
              const distributionQs = section.questions.filter(
                (q) =>
                  q.kind === 'case1_multiple' ||
                  q.kind === 'case3_rank' ||
                  q.kind === 'select_one' ||
                  (q.kind === 'case2_scale' && scaleQs.length < 2)
              );

              return (
                <div key={`${section.title}-${sIdx}`} className="space-y-4">
                  {/* Section Title Bar */}
                  <div className="flex items-center justify-between px-1">
                    <div className="flex items-center gap-2.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#0D8A4E]" />
                      <h3 className="font-display text-[16px] font-bold tracking-tight text-[#111927]">
                        {section.title}
                      </h3>
                    </div>
                    <span className="font-mono text-[12px] text-[#64756C] tabular-nums">
                      {report.totalSubmissions} fiches
                    </span>
                  </div>

                  {/* 1. NUMERIC & CALCULATED MATRIX (Direct AnalyticsKpiView Matrix DNA) */}
                  {numericQs.length > 0 && (
                    <section className="overflow-hidden rounded-2xl border border-[#DFE6E2] bg-white">
                      <div className="hidden md:grid grid-cols-[minmax(200px,1.4fr)_repeat(3,minmax(0,1fr))] bg-[#162032] text-white">
                        <div className="px-5 py-3 text-[11px] font-bold uppercase tracking-wider text-[#9FB0C4]">
                          Indicateur
                        </div>
                        <div className="px-4 py-3 text-center text-[11px] font-bold uppercase tracking-wider text-[#D2DCE8]">
                          Moyenne
                        </div>
                        <div className="px-4 py-3 text-center text-[11px] font-bold uppercase tracking-wider text-[#D2DCE8]">
                          Médiane & Quartiles
                        </div>
                        <div className="px-4 py-3 text-center text-[11px] font-bold uppercase tracking-wider text-[#D2DCE8]">
                          Total & Étendue
                        </div>
                      </div>

                      <div className="divide-y divide-[#EDF1EE]">
                        {numericQs.map((q) => {
                          const coveragePct =
                            q.eligibleCount > 0
                              ? Math.round((q.answeredCount / q.eligibleCount) * 100)
                              : 0;
                          return (
                            <div
                              key={q.id}
                              className="grid grid-cols-1 md:grid-cols-[minmax(200px,1.4fr)_repeat(3,minmax(0,1fr))] md:divide-x divide-[#EDF1EE]"
                            >
                              {/* Row Header */}
                              <div className="flex flex-col justify-center bg-[#FAFBF9] md:bg-white px-5 py-3.5">
                                <span className="text-[13.5px] font-bold text-[#111927] leading-snug">
                                  {q.label}
                                </span>
                                <span className="mt-1 font-mono text-[11.5px] text-[#64756C] tabular-nums">
                                  n = {q.answeredCount}/{q.eligibleCount} ({coveragePct}%)
                                </span>
                              </div>

                              {/* Cell 1: Moyenne */}
                              <div className="flex flex-col items-center justify-center px-4 py-4">
                                <span className="md:hidden mb-1 text-[10.5px] font-bold uppercase text-[#64756C]">
                                  Moyenne
                                </span>
                                <div className="inline-flex items-center gap-2">
                                  <span
                                    className={`h-2 w-2 rounded-full ${
                                      q.isCalculated ? 'bg-[#0D8A4E]' : 'bg-[#1D4ED8]'
                                    }`}
                                  />
                                  <span className="font-display text-[22px] sm:text-[24px] font-extrabold tracking-tight text-[#111927] tabular-nums leading-none">
                                    {q.answeredCount > 0 ? fmtNum(q.mean) : '—'}
                                  </span>
                                </div>
                              </div>

                              {/* Cell 2: Médiane + P25/P75 */}
                              <div className="flex flex-col items-center justify-center gap-2.5 px-4 py-3.5">
                                <span className="font-display text-[19px] font-extrabold text-[#111927] tabular-nums leading-none">
                                  {q.answeredCount > 0 ? fmtNum(q.median) : '—'}
                                </span>
                                <MiniStatPair
                                  leftLabel="P25"
                                  leftValue={q.answeredCount > 0 ? fmtNum(q.p25) : '—'}
                                  rightLabel="P75"
                                  rightValue={q.answeredCount > 0 ? fmtNum(q.p75) : '—'}
                                />
                              </div>

                              {/* Cell 3: Total + Min/Max */}
                              <div className="flex flex-col items-center justify-center gap-2.5 px-4 py-3.5">
                                <span className="font-display text-[19px] font-extrabold text-[#0B7443] tabular-nums leading-none">
                                  {q.answeredCount > 0 ? fmtNum(q.sum) : '—'}
                                </span>
                                <MiniStatPair
                                  leftLabel="Min"
                                  leftValue={q.answeredCount > 0 ? fmtNum(q.min) : '—'}
                                  rightLabel="Max"
                                  rightValue={q.answeredCount > 0 ? fmtNum(q.max) : '—'}
                                  rightTone="good"
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  {/* 2. MULTI-CRITERIA SCALE MATRIX (when 2+ intensity/severity scales share a section) */}
                  {scaleQs.length >= 2 && (
                    <section className="overflow-hidden rounded-2xl border border-[#DFE6E2] bg-white">
                      <div className="hidden md:grid grid-cols-[minmax(200px,1.3fr)_150px_minmax(0,1.6fr)] bg-[#162032] text-white">
                        <div className="px-5 py-3 text-[11px] font-bold uppercase tracking-wider text-[#9FB0C4]">
                          Critère
                        </div>
                        <div className="px-4 py-3 text-center text-[11px] font-bold uppercase tracking-wider text-[#D2DCE8]">
                          Score moyen
                        </div>
                        <div className="px-5 py-3 text-[11px] font-bold uppercase tracking-wider text-[#D2DCE8]">
                          Répartition
                        </div>
                      </div>

                      <div className="divide-y divide-[#EDF1EE]">
                        {[...scaleQs]
                          .sort((a, b) => b.mean - a.mean)
                          .map((sq) => {
                            const span = Math.max(1, sq.scaleMax - sq.scaleMin);
                            const pctScore = Math.round(
                              ((sq.mean - sq.scaleMin) / span) * 100
                            );
                            const tone: Tone =
                              pctScore >= 70
                                ? 'good'
                                : pctScore <= 35
                                  ? 'bad'
                                  : 'neutral';
                            return (
                              <div
                                key={sq.id}
                                className="grid grid-cols-1 md:grid-cols-[minmax(200px,1.3fr)_150px_minmax(0,1.6fr)] md:divide-x divide-[#EDF1EE] items-center"
                              >
                                <div className="px-5 py-3.5">
                                  <span className="block text-[13.5px] font-bold text-[#111927]">
                                    {sq.label}
                                  </span>
                                  <span className="font-mono text-[11.5px] text-[#64756C] tabular-nums">
                                    n = {sq.answeredCount} · médiane {fmtNum(sq.median)}
                                  </span>
                                </div>
                                <div className="flex items-center justify-center px-4 py-3">
                                  <KpiRing
                                    percent={pctScore}
                                    tone={tone}
                                    label={`${fmtNum(sq.mean)}/${sq.scaleMax}`}
                                  />
                                </div>
                                <div className="px-5 py-3.5 space-y-2">
                                  <div className="flex h-3.5 w-full overflow-hidden rounded-md bg-[#EDF2F5]">
                                    {sq.levels.map((lvl, idx) =>
                                      lvl.pct > 0 ? (
                                        <div
                                          key={lvl.code}
                                          title={`${lvl.label} : ${lvl.count} (${fmtPct(lvl.pct)})`}
                                          className={`${SCALE_SEGMENT_COLORS[idx % SCALE_SEGMENT_COLORS.length]} h-full`}
                                          style={{ width: `${lvl.pct}%` }}
                                        />
                                      ) : null
                                    )}
                                  </div>
                                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11.5px] text-[#41534A]">
                                    {sq.levels.map((lvl, idx) => (
                                      <span
                                        key={lvl.code}
                                        className="inline-flex items-center gap-1"
                                      >
                                        <span
                                          className={`h-2 w-2 rounded-xs ${SCALE_SEGMENT_COLORS[idx % SCALE_SEGMENT_COLORS.length]}`}
                                        />
                                        <span>{lvl.label}</span>
                                        <strong className="font-mono tabular-nums">
                                          {fmtPct(lvl.pct)}
                                        </strong>
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                      </div>
                    </section>
                  )}

                  {/* 3. DISTRIBUTION CARDS (Multiple Choice, Rank, Single Choice, Single Scale) */}
                  {distributionQs.length > 0 && (
                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                      {distributionQs.map((q) => {
                        // MULTIPLE CHOICE (+ optional linked Priority #1)
                        if (q.kind === 'case1_multiple') {
                          const leader = q.options[0];
                          const maxPct = Math.max(1, ...q.options.map((o) => o.pct));
                          return (
                            <article
                              key={q.id}
                              className="overflow-hidden rounded-2xl border border-[#DFE6E2] bg-white"
                            >
                              <div className="flex items-center justify-between gap-3 border-b border-[#EDF1EE] px-5 py-3.5">
                                <div className="min-w-0">
                                  <h4 className="font-display text-[14.5px] font-bold text-[#111927] leading-snug">
                                    {q.label}
                                  </h4>
                                  <span className="font-mono text-[11.5px] text-[#64756C] tabular-nums">
                                    n = {q.eligibleCount}
                                  </span>
                                </div>
                                {leader && q.eligibleCount > 0 && (
                                  <KpiRing percent={leader.pct} tone="good" />
                                )}
                              </div>

                              <div className="p-5 space-y-3">
                                {q.options.map((opt, idx) => (
                                  <div key={opt.colName} className="space-y-1">
                                    <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
                                      <span className="font-medium text-[#1F2D27] truncate">
                                        {opt.label}
                                      </span>
                                      <span className="shrink-0 flex items-center gap-2 font-mono tabular-nums">
                                        <strong className="text-[#111927]">
                                          {fmtPct(opt.pct)}
                                        </strong>
                                        <span className="text-[11.5px] text-[#64756C]">
                                          ({opt.count})
                                        </span>
                                        {opt.top1Pct !== undefined && (
                                          <span className="rounded-md bg-[#EEF9F3] px-1.5 py-0.5 text-[11px] font-bold text-[#0B6B49]">
                                            1er : {fmtPct(opt.top1Pct)}
                                          </span>
                                        )}
                                      </span>
                                    </div>
                                    <div className="h-2 w-full rounded-full bg-[#EDF2F5] overflow-hidden">
                                      <div
                                        className={`h-full rounded-full ${
                                          idx === 0 ? 'bg-[#0D8A4E]' : 'bg-[#1D4ED8]/80'
                                        }`}
                                        style={{
                                          width: `${Math.min(100, (opt.pct / maxPct) * 100)}%`,
                                        }}
                                      />
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </article>
                          );
                        }

                        // RANK (Score / 1er choix / Top 3)
                        if (q.kind === 'case3_rank') {
                          const mode = cardRankModes[q.id] ?? globalRankMode;
                          const sorted = [...q.options].sort((a, b) => {
                            if (mode === 'top1') {
                              return b.top1Count - a.top1Count || b.totalScore - a.totalScore;
                            }
                            if (mode === 'top3') {
                              return b.top3Count - a.top3Count || b.totalScore - a.totalScore;
                            }
                            return b.totalScore - a.totalScore || b.top1Count - a.top1Count;
                          });
                          const leader = sorted[0];
                          const maxBar = Math.max(
                            1,
                            ...sorted.map((o) =>
                              mode === 'top1'
                                ? o.top1Pct
                                : mode === 'top3'
                                  ? o.top3Pct
                                  : o.totalScore
                            )
                          );

                          return (
                            <article
                              key={q.id}
                              className="overflow-hidden rounded-2xl border border-[#DFE6E2] bg-white"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#EDF1EE] px-5 py-3.5">
                                <div className="min-w-0">
                                  <h4 className="font-display text-[14.5px] font-bold text-[#111927] leading-snug">
                                    {q.label}
                                  </h4>
                                  <span className="font-mono text-[11.5px] text-[#64756C] tabular-nums">
                                    n = {q.eligibleCount}
                                  </span>
                                </div>
                                <div className="inline-flex rounded-lg border border-[#D5DDD9] bg-[#F5F7F6] p-0.5 text-[11.5px] shrink-0">
                                  {(
                                    [
                                      ['weighted_score', 'Score'],
                                      ['top1', '1er choix'],
                                      ['top3', 'Top 3'],
                                    ] as const
                                  ).map(([m, lbl]) => (
                                    <button
                                      key={m}
                                      type="button"
                                      onClick={() =>
                                        setCardRankModes((p) => ({
                                          ...p,
                                          [q.id]: m,
                                        }))
                                      }
                                      className={`rounded-md px-2 py-0.5 font-semibold ${
                                        mode === m
                                          ? 'bg-white text-[#111927] shadow-xs'
                                          : 'text-[#5A6B62]'
                                      }`}
                                    >
                                      {lbl}
                                    </button>
                                  ))}
                                </div>
                              </div>

                              <div className="p-5 space-y-3">
                                {leader && q.eligibleCount > 0 && (
                                  <MiniStatPair
                                    leftLabel={`En tête · ${leader.label}`}
                                    leftValue={`${leader.totalScore} pts`}
                                    leftTone="good"
                                    rightLabel="1er choix / Top 3"
                                    rightValue={`${fmtPct(leader.top1Pct)} / ${fmtPct(leader.top3Pct)}`}
                                    rightTone="neutral"
                                  />
                                )}

                                <div className="space-y-2.5 pt-1">
                                  {sorted.map((opt, idx) => {
                                    const barVal =
                                      mode === 'top1'
                                        ? opt.top1Pct
                                        : mode === 'top3'
                                          ? opt.top3Pct
                                          : opt.totalScore;
                                    return (
                                      <div key={opt.colName} className="space-y-1">
                                        <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
                                          <span className="flex items-center gap-1.5 min-w-0 font-medium text-[#1F2D27]">
                                            <span className="font-mono text-[11px] font-bold text-[#64756C] w-5 shrink-0">
                                              #{idx + 1}
                                            </span>
                                            <span className="truncate">{opt.label}</span>
                                          </span>
                                          <span className="shrink-0 font-mono tabular-nums text-[12px]">
                                            {mode === 'weighted_score' ? (
                                              <>
                                                <strong className="text-[#111927]">
                                                  {opt.totalScore} pts
                                                </strong>{' '}
                                                <span className="text-[11px] text-[#64756C]">
                                                  ({fmtNum(opt.meanScore)}/fiche)
                                                </span>
                                              </>
                                            ) : mode === 'top1' ? (
                                              <>
                                                <strong className="text-[#0B7443]">
                                                  {fmtPct(opt.top1Pct)}
                                                </strong>{' '}
                                                <span className="text-[11px] text-[#64756C]">
                                                  ({opt.top1Count})
                                                </span>
                                              </>
                                            ) : (
                                              <>
                                                <strong className="text-[#1D4ED8]">
                                                  {fmtPct(opt.top3Pct)}
                                                </strong>{' '}
                                                <span className="text-[11px] text-[#64756C]">
                                                  ({opt.top3Count})
                                                </span>
                                              </>
                                            )}
                                          </span>
                                        </div>
                                        <div className="h-2 w-full rounded-full bg-[#EDF2F5] overflow-hidden">
                                          <div
                                            className={`h-full rounded-full ${
                                              idx === 0 ? 'bg-[#0D8A4E]' : 'bg-[#1D4ED8]/80'
                                            }`}
                                            style={{
                                              width: `${Math.min(100, (barVal / maxBar) * 100)}%`,
                                            }}
                                          />
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            </article>
                          );
                        }

                        // SINGLE SCALE CARD (when only 1 scale item in section)
                        if (q.kind === 'case2_scale') {
                          const span = Math.max(1, q.scaleMax - q.scaleMin);
                          const pctScore = Math.round(
                            ((q.mean - q.scaleMin) / span) * 100
                          );
                          return (
                            <article
                              key={q.id}
                              className="overflow-hidden rounded-2xl border border-[#DFE6E2] bg-white"
                            >
                              <div className="flex items-center justify-between gap-3 border-b border-[#EDF1EE] px-5 py-3.5">
                                <div className="min-w-0">
                                  <h4 className="font-display text-[14.5px] font-bold text-[#111927] leading-snug">
                                    {q.label}
                                  </h4>
                                  <span className="font-mono text-[11.5px] text-[#64756C] tabular-nums">
                                    n = {q.answeredCount} · médiane {fmtNum(q.median)}
                                  </span>
                                </div>
                                <KpiRing
                                  percent={pctScore}
                                  tone={pctScore >= 65 ? 'good' : 'neutral'}
                                  label={`${fmtNum(q.mean)}/${q.scaleMax}`}
                                />
                              </div>

                              <div className="p-5 space-y-3">
                                <div className="flex h-4 w-full overflow-hidden rounded-md bg-[#EDF2F5]">
                                  {q.levels.map((lvl, idx) =>
                                    lvl.pct > 0 ? (
                                      <div
                                        key={lvl.code}
                                        title={`${lvl.label} : ${lvl.count} (${fmtPct(lvl.pct)})`}
                                        className={`${SCALE_SEGMENT_COLORS[idx % SCALE_SEGMENT_COLORS.length]} h-full`}
                                        style={{ width: `${lvl.pct}%` }}
                                      />
                                    ) : null
                                  )}
                                </div>
                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                                  {q.levels.map((lvl, idx) => (
                                    <div
                                      key={lvl.code}
                                      className="flex items-center justify-between gap-1.5 rounded-lg bg-[#F5F7F6] px-2.5 py-1.5 text-[12px]"
                                    >
                                      <span className="flex items-center gap-1.5 min-w-0">
                                        <span
                                          className={`h-2.5 w-2.5 shrink-0 rounded-xs ${SCALE_SEGMENT_COLORS[idx % SCALE_SEGMENT_COLORS.length]}`}
                                        />
                                        <span className="truncate text-[#24332C]">
                                          {lvl.label}
                                        </span>
                                      </span>
                                      <strong className="font-mono text-[#111927] tabular-nums">
                                        {fmtPct(lvl.pct)}
                                      </strong>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            </article>
                          );
                        }

                        // SINGLE CHOICE
                        if (q.kind !== 'select_one') return null;
                        const topItem = q.items[0];
                        const maxPct = Math.max(1, ...q.items.map((i) => i.pct));
                        return (
                          <article
                            key={q.id}
                            className="overflow-hidden rounded-2xl border border-[#DFE6E2] bg-white"
                          >
                            <div className="flex items-center justify-between gap-3 border-b border-[#EDF1EE] px-5 py-3.5">
                              <div className="min-w-0">
                                <h4 className="font-display text-[14.5px] font-bold text-[#111927] leading-snug">
                                  {q.label}
                                </h4>
                                <span className="font-mono text-[11.5px] text-[#64756C] tabular-nums">
                                  n = {q.answeredCount}
                                </span>
                              </div>
                              {topItem && (
                                <KpiRing percent={topItem.pct} tone="neutral" />
                              )}
                            </div>

                            <div className="p-5 space-y-2.5">
                              {q.items.length === 0 ? (
                                <p className="text-[12.5px] text-[#64756C]">—</p>
                              ) : (
                                q.items.slice(0, 8).map((item, idx) => (
                                  <div key={item.code} className="space-y-1">
                                    <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
                                      <span className="truncate font-medium text-[#1F2D27]">
                                        {item.label}
                                      </span>
                                      <span className="shrink-0 font-mono tabular-nums">
                                        <strong className="text-[#111927]">
                                          {fmtPct(item.pct)}
                                        </strong>{' '}
                                        <span className="text-[11.5px] text-[#64756C]">
                                          ({item.count})
                                        </span>
                                      </span>
                                    </div>
                                    <div className="h-2 w-full rounded-full bg-[#EDF2F5] overflow-hidden">
                                      <div
                                        className={`h-full rounded-full ${
                                          idx === 0 ? 'bg-[#1D4ED8]' : 'bg-[#64748B]/60'
                                        }`}
                                        style={{
                                          width: `${Math.min(100, (item.pct / maxPct) * 100)}%`,
                                        }}
                                      />
                                    </div>
                                  </div>
                                ))
                              )}
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
