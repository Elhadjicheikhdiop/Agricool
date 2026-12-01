import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  ChevronDown,
  Layers,
  MapPin,
  Maximize2,
  Minimize2,
  RotateCcw,
  Snowflake,
  TrendingUp,
} from 'lucide-react';
import {
  DataSettings,
  DatabaseState,
  SiteRecord,
  TableKey,
} from '../../types/database';
import { fmtNum } from '../../utils/tableConfig';

interface AnalyticsKpiViewProps {
  db: DatabaseState;
  settings: DataSettings;
  onOpenTable: (table: TableKey) => void;
  onOpenSite: (siteId: string) => void;
}

type ComparisonTone = 'good' | 'bad' | 'neutral';
type ModuleTab =
  | 'all'
  | 'production'
  | 'commercialisation'
  | 'pertes'
  | 'organisations';

interface ComparisonBox {
  label: string;
  value: string;
  tone: ComparisonTone;
  trend?: 'up' | 'down';
}

interface RingIndicator {
  percent: number;
  label?: string;
  tone?: ComparisonTone;
}

interface MatrixCell {
  value: string;
  unit: string;
  tone: ComparisonTone;
  ring?: RingIndicator;
  highlight?: boolean;
  left: ComparisonBox;
  right: ComparisonBox;
}

interface MatrixRow {
  id: string;
  label: string;
  sublabel?: string;
  tone: ComparisonTone;
  siteId?: string;
  cells: [MatrixCell, MatrixCell, MatrixCell];
}

const COLD_STATUSES: SiteRecord['chambre_froide'][] = [
  'Opérationnelle (solaire)',
  'En installation',
  'Planifiée',
];

const MONTHS_ORDER = [
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre',
];

const CROP_YIELD_REF: Record<string, number> = {
  Oignon: 24.5,
  Tomate: 28.0,
  'Pomme de terre': 21.0,
};

function shortColdStatus(status: SiteRecord['chambre_froide']): string {
  if (status.startsWith('Opérationnelle')) return 'Froid solaire actif';
  if (status.includes('installation')) return 'En installation';
  return 'Planifiée';
}

function mostFrequent(values: string[], fallback = '—'): string {
  if (values.length === 0) return fallback;
  const counts = new Map<string, number>();
  for (const v of values) {
    counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  let best = values[0];
  let bestCount = 0;
  for (const [k, c] of counts.entries()) {
    if (c > bestCount) {
      best = k;
      bestCount = c;
    }
  }
  return best;
}

function formatPctCompact(val: number): string {
  const clamped = Math.max(0, Math.min(999, val));
  if (clamped >= 100 || Math.abs(clamped - Math.round(clamped)) < 0.05) {
    return `${Math.round(clamped)}%`;
  }
  return `${clamped.toFixed(1).replace('.', ',')}%`;
}

/**
 * Petit graphique circulaire (anneau de progression) inspiré des visuels de référence.
 * Utilisé de manière sélective uniquement là où un pourcentage éclaire un volume ou une cible.
 */
const MiniDonutRing: React.FC<{
  percent: number;
  tone: ComparisonTone;
  label?: string;
  size?: 'sm' | 'md';
}> = ({ percent, tone, label, size = 'md' }) => {
  const safePct = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0));
  const r = 25.5;
  const circumference = 2 * Math.PI * r;
  const dashOffset = circumference * (1 - safePct / 100);

  const strokeColor =
    tone === 'good' ? '#0D8A4E' : tone === 'bad' ? '#E11D48' : '#1D4ED8';
  const textFill =
    tone === 'good' ? '#0B7443' : tone === 'bad' ? '#D81B4C' : '#1E40AF';

  const dimCls =
    size === 'sm'
      ? 'h-14 w-14 sm:h-[58px] sm:w-[58px]'
      : 'h-[60px] w-[60px] sm:h-[66px] sm:w-[66px]';

  const displayLabel = label ?? formatPctCompact(safePct);
  const svgFontSize = displayLabel.length >= 6 ? 10.5 : 12.2;

  return (
    <div className={`relative inline-flex shrink-0 items-center justify-center ${dimCls}`}>
      <svg
        viewBox="0 0 64 64"
        className="h-full w-full block"
        role="img"
        aria-label={displayLabel}
      >
        <circle
          cx="32"
          cy="32"
          r={r}
          fill="none"
          stroke="#EDF2F5"
          strokeWidth="5.5"
        />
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
          fontSize={svgFontSize}
          fontWeight="700"
          className="font-sans tabular-nums"
        >
          {displayLabel}
        </text>
      </svg>
    </div>
  );
};

const FilterSelect: React.FC<{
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
      className={`h-8.5 w-full sm:w-auto appearance-none rounded-lg border pl-3 pr-7.5 text-[12.5px] font-medium cursor-pointer transition-colors duration-100 focus:border-[#3E7B42] dark:focus:border-[#5CA661] focus:outline-none ${
        active
          ? 'border-[#C6E0C8] bg-[#EBF4EC] text-[#1A3D1D] dark:border-[#5CA661]/40 dark:bg-[#5CA661]/15 dark:text-[#A3D9A6] font-semibold'
          : 'border-[#DCE3E8] dark:border-[#24302A] bg-white dark:bg-[#18201C] text-[#2A3136] dark:text-[#E6ECE8] hover:border-[#8C9196]'
      }`}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value} className="bg-white dark:bg-[#18201C] text-[#2A3136] dark:text-[#E6ECE8]">
          {o.label}
        </option>
      ))}
    </select>
    <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-[#647078] dark:text-[#94A39B]" />
  </div>
);

const ViewAxisSwitch: React.FC<{
  value: 'site' | 'culture';
  onChange: (v: 'site' | 'culture') => void;
}> = ({ value, onChange }) => (
  <div className="inline-flex w-full sm:w-auto items-center rounded-lg border border-[#DCE3E8] dark:border-[#24302A] bg-[#F7F9FA] dark:bg-[#131916] p-0.5">
    <button
      type="button"
      onClick={() => onChange('site')}
      className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1 rounded-md px-2.5 py-1 text-[12px] font-semibold transition-colors duration-100 ${
        value === 'site'
          ? 'bg-white dark:bg-[#18201C] text-[#2A3136] dark:text-[#E6ECE8] shadow-xs'
          : 'text-[#647078] dark:text-[#94A39B] hover:text-[#2A3136] dark:hover:text-[#E6ECE8]'
      }`}
    >
      <MapPin className="h-3 w-3" />
      <span>Par site</span>
    </button>
    <button
      type="button"
      onClick={() => onChange('culture')}
      className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1 rounded-md px-2.5 py-1 text-[12px] font-semibold transition-colors duration-100 ${
        value === 'culture'
          ? 'bg-white dark:bg-[#18201C] text-[#2A3136] dark:text-[#E6ECE8] shadow-xs'
          : 'text-[#647078] dark:text-[#94A39B] hover:text-[#2A3136] dark:hover:text-[#E6ECE8]'
      }`}
    >
      <Layers className="h-3 w-3" />
      <span>Par culture</span>
    </button>
  </div>
);

const ComparisonMiniBox: React.FC<{ box: ComparisonBox }> = ({ box }) => {
  const bgCls =
    box.tone === 'good'
      ? 'bg-[#EBF4EC] text-[#1A3D1D] dark:bg-[#5CA661]/15 dark:text-[#A3D9A6]'
      : box.tone === 'bad'
      ? 'bg-[#FFF1F3] text-[#BE123C] dark:bg-[#E11D48]/15 dark:text-[#FDA4AF]'
      : 'bg-[#F7F9FA] text-[#2A3136] dark:bg-[#131916] dark:text-[#E6ECE8]';

  return (
    <div className={`flex flex-col items-center justify-center px-2 py-2 text-center min-w-0 ${bgCls}`}>
      <span className="text-[11px] font-medium text-[#647078] dark:text-[#94A39B] leading-tight truncate max-w-full">
        {box.label}
      </span>
      <span className="mt-0.5 inline-flex items-center justify-center gap-0.5 font-mono text-[12px] sm:text-[12.5px] font-bold tabular-nums leading-tight max-w-full">
        {box.trend === 'up' && <ArrowUp className="h-3 w-3 shrink-0" />}
        {box.trend === 'down' && <ArrowDown className="h-3 w-3 shrink-0" />}
        <span className="truncate">{box.value}</span>
      </span>
    </div>
  );
};

const MetricCellContent: React.FC<{
  cell: MatrixCell;
  mobileColumnLabel?: string;
}> = ({ cell, mobileColumnLabel }) => {
  const valueToneCls =
    cell.tone === 'good'
      ? 'text-[#3E7B42] dark:text-[#5CA661]'
      : cell.tone === 'bad'
      ? 'text-[#D81B4C] dark:text-[#FB7185]'
      : 'text-[#2A3136] dark:text-[#E6ECE8]';

  const dotToneCls =
    cell.tone === 'good'
      ? 'bg-[#3E7B42] dark:bg-[#5CA661]'
      : cell.tone === 'bad'
      ? 'bg-[#E11D48]'
      : 'bg-[#647078] dark:bg-[#94A39B]';

  return (
    <div
      className={`flex flex-col items-center justify-between px-3.5 py-4 sm:px-4 sm:py-5 ${
        cell.highlight
          ? 'bg-[#EBF4EC]/60 dark:bg-[#5CA661]/10 ring-1 ring-inset ring-[#C6E0C8] dark:ring-[#5CA661]/30'
          : ''
      }`}
    >
      {mobileColumnLabel && (
        <span className="mb-2 text-[11px] font-semibold text-[#647078] dark:text-[#94A39B] lg:hidden">
          {mobileColumnLabel}
        </span>
      )}

      {cell.ring ? (
        <div className="flex items-center justify-center gap-3 sm:gap-3.5">
          <MiniDonutRing
            percent={cell.ring.percent}
            tone={cell.ring.tone ?? cell.tone}
            label={cell.ring.label}
            size="md"
          />
          <div className="text-left min-w-0">
            <div className="flex items-baseline gap-1.5">
              <span
                className={`font-display text-[22px] sm:text-[26px] font-bold tracking-tight leading-none tabular-nums ${valueToneCls}`}
              >
                {cell.value}
              </span>
            </div>
            <div className="mt-1 text-[11.5px] font-medium text-[#647078] dark:text-[#94A39B]">
              {cell.unit}
            </div>
          </div>
        </div>
      ) : (
        <div className="text-center">
          <div className="inline-flex items-baseline justify-center gap-2">
            <span aria-hidden="true" className={`h-2 w-2 rounded-full shrink-0 self-center ${dotToneCls}`} />
            <span
              className={`font-display text-[22px] sm:text-[26px] font-bold tracking-tight leading-none tabular-nums ${valueToneCls}`}
            >
              {cell.value}
            </span>
          </div>
          <div className="mt-1 text-[11.5px] font-medium text-[#647078] dark:text-[#94A39B]">
            {cell.unit}
          </div>
        </div>
      )}

      <div className="mt-3.5 grid w-full max-w-[310px] grid-cols-2 divide-x divide-[#DCE3E8] dark:divide-[#24302A] overflow-hidden rounded-xl border border-[#DCE3E8] dark:border-[#24302A]">
        <ComparisonMiniBox box={cell.left} />
        <ComparisonMiniBox box={cell.right} />
      </div>
    </div>
  );
};

interface ResponsiveMatrixProps {
  title: string;
  subtitle: string;
  tone: ComparisonTone;
  actionLabel: string;
  actionTable: TableKey;
  rowHeaderLabel: string;
  columns: [string, string, string];
  rows: MatrixRow[];
  filters: React.ReactNode;
  hasActiveFilters: boolean;
  onResetFilters: () => void;
  topBanner?: React.ReactNode;
  onOpenTable: (t: TableKey) => void;
  onOpenSite: (siteId: string) => void;
}

const ResponsiveMatrixModule: React.FC<ResponsiveMatrixProps> = ({
  title,
  subtitle,
  tone,
  actionLabel,
  actionTable,
  rowHeaderLabel,
  columns,
  rows,
  filters,
  hasActiveFilters,
  onResetFilters,
  topBanner,
  onOpenTable,
  onOpenSite,
}) => {
  const [hoveredRowId, setHoveredRowId] = useState<string | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);

  const sectionContent = (
    <section
      className={`overflow-hidden rounded-2xl border border-[#DCE3E8] dark:border-[#24302A] bg-white dark:bg-[#18201C] card-layered transition-all duration-150 ${
        isExpanded ? 'max-h-[92vh] flex flex-col w-full max-w-[1440px]' : ''
      }`}
    >
      {/* Module Header */}
      <div className="flex flex-col gap-3 border-b border-[#EDF1F3] dark:border-[#24302A] px-4 py-3.5 sm:px-5 shrink-0">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                  tone === 'good'
                    ? 'bg-[#3E7B42] dark:bg-[#5CA661]'
                    : tone === 'bad'
                    ? 'bg-[#E11D48]'
                    : 'bg-[#647078] dark:bg-[#94A39B]'
                }`}
              />
              <h2 className="font-display text-[16px] sm:text-[17px] font-semibold leading-[1.2] tracking-tight text-[#2A3136] dark:text-[#E6ECE8]">
                {title}
              </h2>
            </div>
            <p className="mt-1 text-[13px] leading-[1.5] text-[#647078] dark:text-[#94A39B]">
              {subtitle}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setIsExpanded((v) => !v)}
              title={isExpanded ? 'Réduire le module' : 'Agrandir le module'}
              aria-label={isExpanded ? 'Réduire le module' : 'Agrandir le module'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#DCE3E8] dark:border-[#24302A] text-[#647078] dark:text-[#94A39B] hover:bg-[#EDF1F3] dark:hover:bg-[#1F2A24] hover:text-[#2A3136] dark:hover:text-[#E6ECE8] transition-colors duration-100"
            >
              {isExpanded ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => onOpenTable(actionTable)}
              className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[12.5px] font-semibold text-[#3E7B42] dark:text-[#5CA661] hover:bg-[#EBF4EC] dark:hover:bg-[#5CA661]/15 whitespace-nowrap transition-colors duration-100"
            >
              <span>{actionLabel}</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Dedicated Domain Filters Bar */}
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          {filters}
          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex h-8.5 items-center gap-1 rounded-lg px-2.5 text-[12.5px] font-semibold text-[#3E7B42] dark:text-[#5CA661] hover:bg-[#EBF4EC] dark:hover:bg-[#5CA661]/15 transition-colors duration-100"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Réinitialiser</span>
            </button>
          )}
        </div>
      </div>

      {/* Optional Embedded Summary Strip */}
      {topBanner}

      <div className={isExpanded ? 'flex-1 overflow-y-auto crm-scroll' : ''}>
        {rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
            <p className="text-[14px] font-semibold text-[#2A3136] dark:text-[#E6ECE8]">
              Aucune donnée ne correspond aux filtres de ce module.
            </p>
            <p className="mt-1 text-[13px] text-[#647078] dark:text-[#94A39B]">
              Ajustez un critère ou réinitialisez uniquement ce module.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={onResetFilters}
                className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#3E7B42] hover:bg-[#326636] dark:bg-[#5CA661] dark:hover:bg-[#4E9653] px-4 text-[13px] font-semibold text-white transition-colors duration-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Réinitialiser ce module</span>
              </button>
            )}
          </div>
        ) : (
          <>
            {/* DESKTOP MATRIX (>= xl) with Single Focal Point Hover Dimming */}
            <div className="hidden xl:block">
              <div className="grid grid-cols-[175px_repeat(3,minmax(0,1fr))] xl:grid-cols-[195px_repeat(3,minmax(0,1fr))] bg-[#2A3136] dark:bg-[#131916] text-white border-b border-[#24302A]">
                <div className="flex items-center px-5 py-3 text-[11px] font-semibold uppercase tracking-wider text-[#B6C2C9] dark:text-[#94A39B]">
                  {rowHeaderLabel}
                </div>
                {columns.map((col) => (
                  <div
                    key={col}
                    className="flex items-center justify-center border-l border-white/10 px-4 py-3 text-center text-[13px] font-semibold"
                  >
                    {col}
                  </div>
                ))}
              </div>

              <div
                className="divide-y divide-[#EDF1F3] dark:divide-[#24302A]"
                onMouseLeave={() => setHoveredRowId(null)}
              >
                {rows.map((row) => {
                  const isDimmed = hoveredRowId !== null && hoveredRowId !== row.id;
                  const borderAccent =
                    row.tone === 'good'
                      ? 'border-l-[#3E7B42] dark:border-l-[#5CA661]'
                      : row.tone === 'bad'
                      ? 'border-l-[#E11D48]'
                      : 'border-l-[#8C9196]';
                  const labelTone =
                    row.tone === 'good'
                      ? 'text-[#1A3D1D] dark:text-[#A3D9A6]'
                      : row.tone === 'bad'
                      ? 'text-[#BE123C] dark:text-[#FDA4AF]'
                      : 'text-[#2A3136] dark:text-[#E6ECE8]';

                  return (
                    <div
                      key={row.id}
                      onMouseEnter={() => setHoveredRowId(row.id)}
                      className={`grid grid-cols-[175px_repeat(3,minmax(0,1fr))] xl:grid-cols-[195px_repeat(3,minmax(0,1fr))] border-l-[4px] transition-opacity duration-100 ${borderAccent} ${
                        isDimmed ? 'opacity-25' : 'opacity-100'
                      }`}
                    >
                      <div className="flex flex-col items-start justify-center border-r border-[#EDF1F3] dark:border-[#24302A] px-4 py-4">
                        {row.siteId ? (
                          <button
                            type="button"
                            onClick={() => onOpenSite(row.siteId!)}
                            className={`text-left text-[14px] font-semibold hover:underline ${labelTone}`}
                          >
                            {row.label}
                          </button>
                        ) : (
                          <span className={`text-[14px] font-semibold ${labelTone}`}>
                            {row.label}
                          </span>
                        )}
                        {row.sublabel && (
                          <span className="mt-0.5 text-[11.5px] font-medium text-[#647078] dark:text-[#94A39B]">
                            {row.sublabel}
                          </span>
                        )}
                      </div>

                      {row.cells.map((cell, idx) => (
                        <div
                          key={idx}
                          className={
                            idx > 0 ? 'border-l border-[#EDF1F3] dark:border-[#24302A]' : ''
                          }
                        >
                          <MetricCellContent cell={cell} />
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* MOBILE & TABLET STACKED CARDS (< xl) */}
            <div className="divide-y divide-[#DCE3E8] dark:divide-[#24302A] xl:hidden">
              {rows.map((row) => {
                const borderAccent =
                  row.tone === 'good'
                    ? 'border-l-[#3E7B42] dark:border-l-[#5CA661]'
                    : row.tone === 'bad'
                    ? 'border-l-[#E11D48]'
                    : 'border-l-[#8C9196]';
                const labelTone =
                  row.tone === 'good'
                    ? 'text-[#1A3D1D] dark:text-[#A3D9A6]'
                    : row.tone === 'bad'
                    ? 'text-[#BE123C] dark:text-[#FDA4AF]'
                    : 'text-[#2A3136] dark:text-[#E6ECE8]';

                return (
                  <div key={row.id} className={`border-l-[4px] ${borderAccent}`}>
                    <div className="flex items-center justify-between gap-2 bg-[#F7F9FA] dark:bg-[#131916] px-4 py-2.5 border-b border-[#EDF1F3] dark:border-[#24302A]">
                      <div>
                        {row.siteId ? (
                          <button
                            type="button"
                            onClick={() => onOpenSite(row.siteId!)}
                            className={`text-left text-[14px] font-semibold hover:underline ${labelTone}`}
                          >
                            {row.label}
                          </button>
                        ) : (
                          <span className={`text-[14px] font-semibold ${labelTone}`}>
                            {row.label}
                          </span>
                        )}
                        {row.sublabel && (
                          <p className="text-[11.5px] text-[#647078] dark:text-[#94A39B]">
                            {row.sublabel}
                          </p>
                        )}
                      </div>
                      {row.siteId && (
                        <button
                          type="button"
                          onClick={() => onOpenSite(row.siteId!)}
                          className="inline-flex items-center gap-0.5 text-[12px] font-semibold text-[#3E7B42] dark:text-[#5CA661]"
                        >
                          <span>Fiche</span>
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#EDF1F3] dark:divide-[#24302A]">
                      {row.cells.map((cell, idx) => (
                        <MetricCellContent
                          key={idx}
                          cell={cell}
                          mobileColumnLabel={columns[idx]}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </section>
  );

  if (isExpanded) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F1412]/70 backdrop-blur-xs p-3 sm:p-6"
        onClick={(e) => {
          if (e.target === e.currentTarget) setIsExpanded(false);
        }}
      >
        {sectionContent}
      </div>
    );
  }

  return sectionContent;
};

export const AnalyticsKpiView: React.FC<AnalyticsKpiViewProps> = ({
  db,
  settings,
  onOpenTable,
  onOpenSite,
}) => {
  const [activeTab, setActiveTab] = useState<ModuleTab>('all');

  // --- Module 1: Production agricole (100% agronomique) ---
  const [prodAxis, setProdAxis] = useState<'site' | 'culture'>('site');
  const [prodSite, setProdSite] = useState<string>('ALL');
  const [prodCulture, setProdCulture] = useState<string>('ALL');
  const [prodCampagne, setProdCampagne] = useState<string>('ALL');
  const [prodMois, setProdMois] = useState<string>('ALL');

  // --- Module 2: Commercialisation & Prix (100% marchés & prix) ---
  const [prixAxis, setPrixAxis] = useState<'site' | 'culture'>('site');
  const [prixSite, setPrixSite] = useState<string>('ALL');
  const [prixCulture, setPrixCulture] = useState<string>('ALL');
  const [prixCircuit, setPrixCircuit] = useState<string>('ALL');
  const [prixMarche, setPrixMarche] = useState<string>('ALL');

  // --- Module 3: Pertes post-récolte & Froid solaire ---
  const [perteSite, setPerteSite] = useState<string>('ALL');
  const [perteCulture, setPerteCulture] = useState<string>('ALL');
  const [perteColdStatus, setPerteColdStatus] = useState<string>('ALL');
  const [perteEtape, setPerteEtape] = useState<string>('ALL');
  const [perteTri, setPerteTri] = useState<string>('ALL');

  // --- Module 4: Organisations & Inclusion ---
  const [orgSite, setOrgSite] = useState<string>('ALL');
  const [orgType, setOrgType] = useState<string>('ALL');
  const [orgFiliere, setOrgFiliere] = useState<string>('ALL');
  const [orgFocus, setOrgFocus] = useState<'Tous' | 'Femmes' | 'Jeunes'>('Tous');

  const sitesById = useMemo(
    () => new Map(db.sites.map((s) => [s.id, s])),
    [db.sites]
  );

  const {
    targetLossPct,
    targetWomenPct,
    targetYouthPct,
    targetOffSeasonGainPct,
  } = settings.thresholds;

  // Dynamic option lists merging DataSettings lists + existing records
  const culturesList = useMemo(() => {
    const s = new Set<string>(settings.lists.cultures);
    db.productions.forEach((p) => s.add(p.culture));
    db.pertes.forEach((p) => s.add(p.culture));
    db.prix.forEach((p) => s.add(p.culture));
    return Array.from(s);
  }, [settings.lists.cultures, db.productions, db.pertes, db.prix]);

  const campagnes = useMemo(() => {
    const s = new Set<string>(settings.lists.campagnes);
    db.productions.forEach((p) => {
      if (p.campagne) s.add(p.campagne);
    });
    return Array.from(s).sort();
  }, [settings.lists.campagnes, db.productions]);

  const harvestMonths = useMemo(() => {
    const s = new Set<string>();
    db.productions.forEach((p) => p.mois_recolte.forEach((m) => s.add(m)));
    return MONTHS_ORDER.filter((m) => s.has(m));
  }, [db.productions]);

  const circuits = useMemo(() => {
    const s = new Set<string>(settings.lists.circuits_vente);
    db.prix.forEach((p) => p.circuits.forEach((c) => s.add(c)));
    return Array.from(s).sort();
  }, [settings.lists.circuits_vente, db.prix]);

  const marches = useMemo(() => {
    const s = new Set<string>(settings.lists.marches_destination);
    db.prix.forEach((p) => p.marches.forEach((m) => s.add(m)));
    return Array.from(s).sort();
  }, [settings.lists.marches_destination, db.prix]);

  const etapesList = useMemo(() => {
    const s = new Set<string>(settings.lists.etapes_perte);
    db.pertes.forEach((p) => s.add(p.etape));
    return Array.from(s);
  }, [settings.lists.etapes_perte, db.pertes]);

  const triList = useMemo(() => {
    const s = new Set<string>(settings.lists.pratiques_tri);
    db.pertes.forEach((p) => s.add(p.pratiques.tri));
    return Array.from(s);
  }, [settings.lists.pratiques_tri, db.pertes]);

  const opTypesList = useMemo(() => {
    const s = new Set<string>(settings.lists.types_op);
    db.organisations.forEach((o) => s.add(o.type));
    return Array.from(s);
  }, [settings.lists.types_op, db.organisations]);

  // =========================================================================
  // MODULE 1: PRODUCTION AGRICOLE
  // =========================================================================
  const productionRows = useMemo<MatrixRow[]>(() => {
    const filtered = db.productions.filter((p) => {
      if (prodAxis === 'site' && prodCulture !== 'ALL' && p.culture !== prodCulture)
        return false;
      if (prodAxis === 'culture' && prodSite !== 'ALL' && p.site_id !== prodSite)
        return false;
      if (prodCampagne !== 'ALL' && p.campagne !== prodCampagne) return false;
      if (prodMois !== 'ALL' && !p.mois_recolte.includes(prodMois)) return false;
      return true;
    });

    if (filtered.length === 0) return [];

    const totalVolumeAll = filtered.reduce((sum, p) => sum + p.volume, 0);
    const totalAreaAll = filtered.reduce((sum, p) => sum + p.superficie, 0);

    if (prodAxis === 'site') {
      const activeSites = db.sites.filter((s) =>
        filtered.some((p) => p.site_id === s.id)
      );
      const avgVolPerSite =
        activeSites.length > 0 ? totalVolumeAll / activeSites.length : 0;

      return activeSites.map((site) => {
        const rows = filtered.filter((p) => p.site_id === site.id);
        const vol = rows.reduce((s, r) => s + r.volume, 0);
        const area = rows.reduce((s, r) => s + r.superficie, 0);
        const rdt = area > 0 ? vol / area : 0;
        const expectedRdt =
          area > 0
            ? rows.reduce(
                (s, r) => s + r.superficie * (CROP_YIELD_REF[r.culture] ?? 22.0),
                0
              ) / area
            : 23.5;

        const shareVolPct = totalVolumeAll > 0 ? (vol / totalVolumeAll) * 100 : 0;
        const shareAreaPct = totalAreaAll > 0 ? (area / totalAreaAll) * 100 : 0;
        const volVsAvgPct =
          avgVolPerSite > 0 ? ((vol - avgVolPerSite) / avgVolPerSite) * 100 : 0;
        const rdtDiffPct =
          expectedRdt > 0 ? ((rdt - expectedRdt) / expectedRdt) * 100 : 0;

        const peakMonths = Array.from(
          new Set(rows.flatMap((r) => r.mois_recolte))
        ).slice(0, 2);

        const volTone: ComparisonTone = volVsAvgPct >= -5 ? 'good' : 'bad';
        const rdtTone: ComparisonTone = rdtDiffPct >= -3 ? 'good' : 'bad';
        const rowTone: ComparisonTone =
          rdtTone === 'bad' && volTone === 'bad' ? 'bad' : 'good';

        return {
          id: site.id,
          label: site.nom,
          sublabel: `${rows.length} culture${rows.length > 1 ? 's' : ''} suivie${rows.length > 1 ? 's' : ''}`,
          tone: rowTone,
          siteId: site.id,
          cells: [
            {
              value: fmtNum(vol, 0),
              unit: 'tonnes',
              tone: volTone,
              ring: { percent: shareVolPct, tone: volTone },
              left: {
                label: 'Vs. Moyenne sites',
                value: `${volVsAvgPct >= 0 ? '+' : ''}${fmtNum(volVsAvgPct, 1)} %`,
                tone: volTone,
                trend: volVsAvgPct >= 0 ? 'up' : 'down',
              },
              right: {
                label: 'Part du projet',
                value: `${fmtNum(shareVolPct, 1)} %`,
                tone: 'neutral',
              },
            },
            {
              value: fmtNum(area, 1),
              unit: 'hectares',
              tone: 'neutral',
              left: {
                label: 'Part surface',
                value: `${fmtNum(shareAreaPct, 1)} %`,
                tone: 'neutral',
              },
              right: {
                label: 'Cultures',
                value: rows.map((r) => r.culture.split(' ')[0]).join(' · '),
                tone: 'neutral',
              },
            },
            {
              value: fmtNum(rdt, 1),
              unit: 't / hectare',
              tone: rdtTone,
              left: {
                label: 'Vs. Référence',
                value: `${rdtDiffPct >= 0 ? '+' : ''}${fmtNum(rdtDiffPct, 1)} %`,
                tone: rdtTone,
                trend: rdtDiffPct >= 0 ? 'up' : 'down',
              },
              right: {
                label: 'Pic récolte',
                value: peakMonths.length > 0 ? peakMonths.join(', ') : '—',
                tone: 'neutral',
              },
            },
          ],
        };
      });
    }

    // View by culture
    const activeCultures = culturesList.filter((c) =>
      filtered.some((p) => p.culture === c)
    );
    return activeCultures.map((culture) => {
      const rows = filtered.filter((p) => p.culture === culture);
      const vol = rows.reduce((s, r) => s + r.volume, 0);
      const area = rows.reduce((s, r) => s + r.superficie, 0);
      const rdt = area > 0 ? vol / area : 0;
      const refRdt = CROP_YIELD_REF[culture] ?? 22.0;
      const rdtDiffPct = refRdt > 0 ? ((rdt - refRdt) / refRdt) * 100 : 0;
      const shareVolPct = totalVolumeAll > 0 ? (vol / totalVolumeAll) * 100 : 0;
      const shareAreaPct = totalAreaAll > 0 ? (area / totalAreaAll) * 100 : 0;
      const peakMonths = Array.from(
        new Set(rows.flatMap((r) => r.mois_recolte))
      ).slice(0, 2);

      const rdtTone: ComparisonTone = rdtDiffPct >= -3 ? 'good' : 'bad';

      return {
        id: culture,
        label: culture,
        sublabel: `${rows.length} site${rows.length > 1 ? 's' : ''} producteur${rows.length > 1 ? 's' : ''}`,
        tone: rdtTone,
        cells: [
          {
            value: fmtNum(vol, 0),
            unit: 'tonnes',
            tone: 'good',
            ring: { percent: shareVolPct, tone: 'good' },
            left: {
              label: 'Part du volume',
              value: `${fmtNum(shareVolPct, 1)} %`,
              tone: 'good',
            },
            right: {
              label: 'Sites suivis',
              value: `${rows.length} / ${db.sites.length}`,
              tone: 'neutral',
            },
          },
          {
            value: fmtNum(area, 1),
            unit: 'hectares',
            tone: 'neutral',
            left: {
              label: 'Part surface',
              value: `${fmtNum(shareAreaPct, 1)} %`,
              tone: 'neutral',
            },
            right: {
              label: 'Moy. par site',
              value: `${fmtNum(area / rows.length, 1)} ha`,
              tone: 'neutral',
            },
          },
          {
            value: fmtNum(rdt, 1),
            unit: 't / hectare',
            tone: rdtTone,
            left: {
              label: `Vs. Réf (${fmtNum(refRdt, 1)})`,
              value: `${rdtDiffPct >= 0 ? '+' : ''}${fmtNum(rdtDiffPct, 1)} %`,
              tone: rdtTone,
              trend: rdtDiffPct >= 0 ? 'up' : 'down',
            },
            right: {
              label: 'Pic récolte',
              value: peakMonths.join(', ') || '—',
              tone: 'neutral',
            },
          },
        ],
      };
    });
  }, [db.productions, db.sites, prodAxis, prodSite, prodCulture, prodCampagne, prodMois]);

  // =========================================================================
  // MODULE 2: COMMERCIALISATION & PRIX
  // =========================================================================
  const prixRows = useMemo<MatrixRow[]>(() => {
    const filtered = db.prix.filter((p) => {
      if (prixAxis === 'site' && prixCulture !== 'ALL' && p.culture !== prixCulture)
        return false;
      if (prixAxis === 'culture' && prixSite !== 'ALL' && p.site_id !== prixSite)
        return false;
      if (prixCircuit !== 'ALL' && !p.circuits.includes(prixCircuit)) return false;
      if (prixMarche !== 'ALL' && !p.marches.includes(prixMarche)) return false;
      return true;
    });

    if (filtered.length === 0) return [];

    const avgSaisonAll =
      filtered.reduce((s, r) => s + r.prix_saison, 0) / filtered.length;

    const groups =
      prixAxis === 'site'
        ? db.sites
            .filter((s) => filtered.some((p) => p.site_id === s.id))
            .map((s) => ({
              id: s.id,
              label: s.nom,
              siteId: s.id,
              items: filtered.filter((p) => p.site_id === s.id),
            }))
        : culturesList.filter((c) => filtered.some((p) => p.culture === c)).map(
            (c) => ({
              id: c,
              label: c,
              siteId: undefined,
              items: filtered.filter((p) => p.culture === c),
            })
          );

    return groups.map((g) => {
      const pSaison =
        g.items.reduce((s, r) => s + r.prix_saison, 0) / g.items.length;
      const pHors =
        g.items.reduce((s, r) => s + r.prix_hors_saison, 0) / g.items.length;
      const gainKg = pHors - pSaison;
      const gainPct = pSaison > 0 ? (gainKg / pSaison) * 100 : 0;
      const saisonVsAvg =
        avgSaisonAll > 0 ? ((pSaison - avgSaisonAll) / avgSaisonAll) * 100 : 0;

      const topMarket = mostFrequent(g.items.flatMap((r) => r.marches));
      const topCircuit = mostFrequent(g.items.flatMap((r) => r.circuits));
      const gainTone: ComparisonTone =
        gainPct >= targetOffSeasonGainPct ? 'good' : 'bad';

      return {
        id: g.id,
        label: g.label,
        sublabel: `${g.items.length} relevé${g.items.length > 1 ? 's' : ''} marché`,
        tone: gainTone,
        siteId: g.siteId,
        cells: [
          {
            value: fmtNum(pSaison, 0),
            unit: 'FCFA / kg',
            tone: 'neutral',
            left: {
              label: 'Vs. Moyenne',
              value: `${saisonVsAvg >= 0 ? '+' : ''}${fmtNum(saisonVsAvg, 1)} %`,
              tone: saisonVsAvg >= 0 ? 'good' : 'neutral',
              trend: saisonVsAvg >= 0 ? 'up' : 'down',
            },
            right: {
              label: 'Marché clé',
              value: topMarket,
              tone: 'neutral',
            },
          },
          {
            value: fmtNum(pHors, 0),
            unit: 'FCFA / kg',
            tone: gainTone,
            left: {
              label: 'Vs. Saison',
              value: `+${fmtNum(gainPct, 0)} %`,
              tone: gainTone,
              trend: 'up',
            },
            right: {
              label: 'Circuit clé',
              value: topCircuit,
              tone: 'neutral',
            },
          },
          {
            value: `+${fmtNum(gainKg, 0)}`,
            unit: 'FCFA / kg gagnés',
            tone: gainTone,
            left: {
              label: `Cible (+${targetOffSeasonGainPct} %)`,
              value:
                gainPct >= targetOffSeasonGainPct
                  ? `+${fmtNum(gainPct - targetOffSeasonGainPct, 0)} pts`
                  : `${fmtNum(gainPct - targetOffSeasonGainPct, 0)} pts`,
              tone: gainTone,
              trend: gainPct >= targetOffSeasonGainPct ? 'up' : 'down',
            },
            right: {
              label: 'Bonus / tonne',
              value: `+${fmtNum(gainKg, 0)} k`,
              tone: 'good',
            },
          },
        ],
      };
    });
  }, [
    db.prix,
    db.sites,
    culturesList,
    targetOffSeasonGainPct,
    prixAxis,
    prixSite,
    prixCulture,
    prixCircuit,
    prixMarche,
  ]);

  // =========================================================================
  // MODULE 3: PERTES POST-RÉCOLTE & FROID SOLAIRE
  // =========================================================================
  const pertesData = useMemo(() => {
    const filteredPertes = db.pertes.filter((p) => {
      const site = sitesById.get(p.site_id);
      if (perteSite !== 'ALL' && p.site_id !== perteSite) return false;
      if (perteCulture !== 'ALL' && p.culture !== perteCulture) return false;
      if (perteColdStatus !== 'ALL' && site?.chambre_froide !== perteColdStatus)
        return false;
      if (perteEtape !== 'ALL' && p.etape !== perteEtape) return false;
      if (perteTri !== 'ALL' && p.pratiques.tri !== perteTri) return false;
      return true;
    });

    // Helper: estimate tonnage produced on a site for matching cultures
    const volumeForSite = (siteId: string) =>
      db.productions
        .filter(
          (pr) =>
            pr.site_id === siteId &&
            (perteCulture === 'ALL' || pr.culture === perteCulture)
        )
        .reduce((s, r) => s + r.volume, 0);

    // Cold impact comparison computed on same culture / stage / tri filters (ignoring cold status filter so comparison stays readable!)
    const comparisonPertes = db.pertes.filter((p) => {
      if (perteCulture !== 'ALL' && p.culture !== perteCulture) return false;
      if (perteEtape !== 'ALL' && p.etape !== perteEtape) return false;
      if (perteTri !== 'ALL' && p.pratiques.tri !== perteTri) return false;
      return true;
    });

    const withColdSites = db.sites.filter((s) =>
      s.chambre_froide.startsWith('Opérationnelle')
    );
    const withoutColdSites = db.sites.filter(
      (s) => !s.chambre_froide.startsWith('Opérationnelle')
    );

    const withColdObs = comparisonPertes.filter((p) =>
      withColdSites.some((s) => s.id === p.site_id)
    );
    const withoutColdObs = comparisonPertes.filter((p) =>
      withoutColdSites.some((s) => s.id === p.site_id)
    );

    const avgLossWithCold =
      withColdObs.length > 0
        ? withColdObs.reduce((s, r) => s + r.taux, 0) / withColdObs.length
        : 0;
    const avgLossWithoutCold =
      withoutColdObs.length > 0
        ? withoutColdObs.reduce((s, r) => s + r.taux, 0) / withoutColdObs.length
        : 0;

    const volWithCold = withColdSites.reduce((s, site) => s + volumeForSite(site.id), 0);
    const volWithoutCold = withoutColdSites.reduce(
      (s, site) => s + volumeForSite(site.id),
      0
    );

    const lostTonsWithCold = (volWithCold * avgLossWithCold) / 100;
    const lostTonsWithoutCold = (volWithoutCold * avgLossWithoutCold) / 100;
    const deltaPts = avgLossWithoutCold - avgLossWithCold;
    const savableTons =
      deltaPts > 0 ? (volWithoutCold * deltaPts) / 100 : 0;

    const avgPriceKg =
      db.prix.length > 0
        ? db.prix.reduce((s, p) => s + p.prix_hors_saison, 0) / db.prix.length
        : 410;
    const savableValueM = (savableTons * 1000 * avgPriceKg) / 1_000_000;

    // Matrix rows per site
    const activeSites = db.sites.filter((s) =>
      filteredPertes.some((p) => p.site_id === s.id)
    );

    const rows: MatrixRow[] = activeSites.map((site) => {
      const obs = filteredPertes.filter((p) => p.site_id === site.id);
      const avgLoss = obs.reduce((s, r) => s + r.taux, 0) / obs.length;
      const siteVol = volumeForSite(site.id);
      const lostTons = (siteVol * avgLoss) / 100;
      const diffTarget = avgLoss - targetLossPct;
      const lossTone: ComparisonTone = avgLoss <= targetLossPct ? 'good' : 'bad';

      const mainStage = mostFrequent(obs.map((o) => o.etape));
      const mainTri = mostFrequent(obs.map((o) => o.pratiques.tri));
      const mainDry = mostFrequent(obs.map((o) => o.pratiques.sechage));
      const mainPack = mostFrequent(obs.map((o) => o.pratiques.conditionnement));
      const triTone: ComparisonTone =
        mainTri === 'Tri systématique'
          ? 'good'
          : mainTri === 'Aucun tri'
          ? 'bad'
          : 'neutral';

      const coldActive = site.chambre_froide.startsWith('Opérationnelle');
      const coldCoveragePct =
        siteVol > 0 ? Math.min(100, (site.capacite_froid_t / siteVol) * 100) : 0;

      return {
        id: site.id,
        label: site.nom,
        sublabel: shortColdStatus(site.chambre_froide),
        tone: lossTone,
        siteId: site.id,
        cells: [
          {
            value: fmtNum(lostTons, 0),
            unit: 'tonnes perdues est.',
            tone: lossTone,
            ring: {
              percent: avgLoss,
              label: formatPctCompact(avgLoss),
              tone: lossTone,
            },
            left: {
              label: `Vs. Cible (${targetLossPct} %)`,
              value: `${diffTarget > 0 ? '+' : ''}${fmtNum(diffTarget, 1)} pts`,
              tone: lossTone,
              trend: diffTarget > 0 ? 'up' : 'down',
            },
            right: {
              label: 'Étape critique',
              value: mainStage,
              tone: 'neutral',
            },
          },
          {
            value: mainTri,
            unit: 'pratique de tri',
            tone: triTone,
            left: {
              label: 'Séchage',
              value: mainDry,
              tone: mainDry === 'Claies ventilées' ? 'good' : 'neutral',
            },
            right: {
              label: 'Conditionnement',
              value: mainPack.replace('Caisses plastique ventilées', 'Caisses ventilées').replace('Sacs polypropylène 50 kg', 'Sacs PP 50 kg'),
              tone: 'neutral',
            },
          },
          {
            value: `${fmtNum(site.capacite_froid_t, 0)} t`,
            unit: 'capacité froid',
            tone: coldActive ? 'good' : 'bad',
            left: {
              label: 'Statut',
              value: coldActive
                ? 'Active'
                : site.chambre_froide.includes('installation')
                ? 'Installation'
                : 'Planifiée',
              tone: coldActive ? 'good' : 'bad',
            },
            right: {
              label: 'Couverture vol.',
              value: `${fmtNum(coldCoveragePct, 1)} %`,
              tone: 'neutral',
            },
          },
        ],
      };
    });

    return {
      rows,
      comparison: {
        hasData: withColdObs.length > 0 && withoutColdObs.length > 0,
        avgLossWithCold,
        avgLossWithoutCold,
        lostTonsWithCold,
        lostTonsWithoutCold,
        deltaPts,
        savableTons,
        savableValueM,
        withColdNames: withColdSites.map((s) => s.nom).join(', '),
        withoutColdNames: withoutColdSites.map((s) => s.nom).join(', '),
      },
    };
  }, [
    db.pertes,
    db.productions,
    db.prix,
    db.sites,
    sitesById,
    targetLossPct,
    perteSite,
    perteCulture,
    perteColdStatus,
    perteEtape,
    perteTri,
  ]);

  // =========================================================================
  // MODULE 4: ORGANISATIONS DE PRODUCTEURS & INCLUSION
  // =========================================================================
  const orgRows = useMemo<MatrixRow[]>(() => {
    const filtered = db.organisations.filter((o) => {
      if (orgSite !== 'ALL' && o.site_id !== orgSite) return false;
      if (orgType !== 'ALL' && o.type !== orgType) return false;
      if (orgFiliere !== 'ALL' && !o.filieres.includes(orgFiliere)) return false;
      return true;
    });

    const activeSites = db.sites.filter((s) =>
      filtered.some((o) => o.site_id === s.id)
    );

    return activeSites.map((site) => {
      const ops = filtered.filter((o) => o.site_id === site.id);
      const totalMembers = ops.reduce((s, r) => s + r.membres, 0);
      const totalWomen = ops.reduce((s, r) => s + r.femmes, 0);
      const totalYouth = ops.reduce((s, r) => s + r.jeunes, 0);

      const womenPct = totalMembers > 0 ? (totalWomen / totalMembers) * 100 : 0;
      const youthPct = totalMembers > 0 ? (totalYouth / totalMembers) * 100 : 0;
      const avgOpSize = ops.length > 0 ? totalMembers / ops.length : 0;

      const womenTone: ComparisonTone =
        womenPct >= targetWomenPct ? 'good' : 'bad';
      const youthTone: ComparisonTone =
        youthPct >= targetYouthPct ? 'good' : 'bad';

      const rowTone: ComparisonTone =
        orgFocus === 'Femmes'
          ? womenTone
          : orgFocus === 'Jeunes'
          ? youthTone
          : womenTone === 'good' && youthTone === 'good'
          ? 'good'
          : 'bad';

      return {
        id: site.id,
        label: site.nom,
        sublabel: `${ops.length} organisation${ops.length > 1 ? 's' : ''}`,
        tone: rowTone,
        siteId: site.id,
        cells: [
          {
            value: fmtNum(totalMembers, 0),
            unit: 'membres actifs',
            tone: 'neutral',
            left: {
              label: 'Organisations',
              value: `${ops.length} OP`,
              tone: 'neutral',
            },
            right: {
              label: 'Taille moy. OP',
              value: `${fmtNum(avgOpSize, 0)} pers.`,
              tone: 'neutral',
            },
          },
          {
            value: fmtNum(totalWomen, 0),
            unit: 'femmes',
            tone: womenTone,
            highlight: orgFocus === 'Femmes',
            ring: { percent: womenPct, tone: womenTone },
            left: {
              label: `Vs. Cible (${targetWomenPct} %)`,
              value: `${womenPct - targetWomenPct >= 0 ? '+' : ''}${fmtNum(womenPct - targetWomenPct, 1)} pts`,
              tone: womenTone,
              trend: womenPct >= targetWomenPct ? 'up' : 'down',
            },
            right: {
              label: 'Hommes',
              value: fmtNum(Math.max(0, totalMembers - totalWomen), 0),
              tone: 'neutral',
            },
          },
          {
            value: fmtNum(totalYouth, 0),
            unit: 'jeunes (< 35 ans)',
            tone: youthTone,
            highlight: orgFocus === 'Jeunes',
            ring: { percent: youthPct, tone: youthTone },
            left: {
              label: `Vs. Cible (${targetYouthPct} %)`,
              value: `${youthPct - targetYouthPct >= 0 ? '+' : ''}${fmtNum(youthPct - targetYouthPct, 1)} pts`,
              tone: youthTone,
              trend: youthPct >= targetYouthPct ? 'up' : 'down',
            },
            right: {
              label: 'Part dans OP',
              value: `${fmtNum(youthPct, 1)} %`,
              tone: youthTone,
            },
          },
        ],
      };
    });
  }, [
    db.organisations,
    db.sites,
    targetWomenPct,
    targetYouthPct,
    orgSite,
    orgType,
    orgFiliere,
    orgFocus,
  ]);

  const showModule = (id: Exclude<ModuleTab, 'all'>) =>
    activeTab === 'all' || activeTab === id;

  const tabs: { id: ModuleTab; label: string }[] = [
    { id: 'all', label: 'Tous (4)' },
    { id: 'production', label: 'Production' },
    { id: 'commercialisation', label: 'Commercialisation' },
    { id: 'pertes', label: 'Pertes & Froid' },
    { id: 'organisations', label: 'Organisations' },
  ];

  const prodHasFilters =
    prodSite !== 'ALL' ||
    prodCulture !== 'ALL' ||
    prodCampagne !== 'ALL' ||
    prodMois !== 'ALL';

  const prixHasFilters =
    prixSite !== 'ALL' ||
    prixCulture !== 'ALL' ||
    prixCircuit !== 'ALL' ||
    prixMarche !== 'ALL';

  const perteHasFilters =
    perteSite !== 'ALL' ||
    perteCulture !== 'ALL' ||
    perteColdStatus !== 'ALL' ||
    perteEtape !== 'ALL' ||
    perteTri !== 'ALL';

  const orgHasFilters =
    orgSite !== 'ALL' ||
    orgType !== 'ALL' ||
    orgFiliere !== 'ALL' ||
    orgFocus !== 'Tous';

  return (
    <div className="flex-1 bg-[#F7F9FA] dark:bg-[#0F1412] md:overflow-y-auto crm-scroll">
      <div className="mx-auto max-w-[1440px] space-y-5 px-3.5 py-4 sm:px-6 sm:py-6">
        {/* Clean 60-30-10 Header Card (Squint Test compliant) */}
        <header className="rounded-2xl border border-[#DCE3E8] dark:border-[#24302A] bg-white dark:bg-[#18201C] px-4 py-4 sm:px-6 sm:py-5 card-layered">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="font-display text-[20px] sm:text-[23px] font-semibold leading-[1.2] tracking-tight text-[#2A3136] dark:text-[#E6ECE8]">
                Analyse et indicateurs
              </h1>
              <p className="mt-1 text-[13px] leading-[1.5] text-[#647078] dark:text-[#94A39B]">
                Quatre modules indépendants avec filtres métier dédiés. Survolez une ligne pour l’isoler.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] sm:text-[12.5px] font-medium text-[#647078] dark:text-[#94A39B]">
              <span className="inline-flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-[#3E7B42] dark:bg-[#5CA661]" />
                Conforme à l’objectif
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-[#E11D48]" />
                Écart à surveiller
              </span>
            </div>
          </div>
        </header>

        {/* Responsive Module Navigation Tabs (wraps cleanly — zero horizontal scroll) */}
        <nav aria-label="Modules d’analyse">
          <div className="flex flex-wrap items-center gap-1.5 pb-1">
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`h-9 shrink-0 rounded-xl px-4 text-[13px] font-semibold transition-colors duration-100 ${
                    active
                      ? 'bg-[#3E7B42] dark:bg-[#5CA661] text-white shadow-xs'
                      : 'border border-[#DCE3E8] dark:border-[#24302A] bg-white dark:bg-[#18201C] text-[#2A3136] dark:text-[#E6ECE8] hover:bg-[#EDF1F3] dark:hover:bg-[#1F2A24]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </nav>

        {/* =============================================================== */}
        {/* MODULE 1 — PRODUCTION AGRICOLE                                  */}
        {/* =============================================================== */}
        {showModule('production') && (
          <ResponsiveMatrixModule
            title="1. Production agricole"
            subtitle="Volumes récoltés, superficies suivies et rendements réels par rapport aux références agronomiques"
            tone="good"
            actionLabel="Voir productions"
            actionTable="productions"
            rowHeaderLabel={prodAxis === 'site' ? 'SITE' : 'CULTURE'}
            columns={['Volume produit', 'Superficie cultivée', 'Rendement moyen']}
            rows={productionRows}
            hasActiveFilters={prodHasFilters}
            onResetFilters={() => {
              setProdSite('ALL');
              setProdCulture('ALL');
              setProdCampagne('ALL');
              setProdMois('ALL');
            }}
            onOpenTable={onOpenTable}
            onOpenSite={onOpenSite}
            filters={
              <>
                <ViewAxisSwitch value={prodAxis} onChange={setProdAxis} />
                {prodAxis === 'site' ? (
                  <FilterSelect
                    ariaLabel="Culture"
                    value={prodCulture}
                    onChange={setProdCulture}
                    active={prodCulture !== 'ALL'}
                    options={[
                      { value: 'ALL', label: 'Toutes les cultures' },
                      ...culturesList.map((c) => ({ value: c, label: c })),
                    ]}
                  />
                ) : (
                  <FilterSelect
                    ariaLabel="Site"
                    value={prodSite}
                    onChange={setProdSite}
                    active={prodSite !== 'ALL'}
                    options={[
                      { value: 'ALL', label: 'Tous les sites' },
                      ...db.sites.map((s) => ({ value: s.id, label: s.nom })),
                    ]}
                  />
                )}
                <FilterSelect
                  ariaLabel="Campagne"
                  value={prodCampagne}
                  onChange={setProdCampagne}
                  active={prodCampagne !== 'ALL'}
                  options={[
                    { value: 'ALL', label: 'Toutes campagnes' },
                    ...campagnes.map((c) => ({ value: c, label: c })),
                  ]}
                />
                <FilterSelect
                  ariaLabel="Mois de récolte"
                  value={prodMois}
                  onChange={setProdMois}
                  active={prodMois !== 'ALL'}
                  options={[
                    { value: 'ALL', label: 'Tous mois de récolte' },
                    ...harvestMonths.map((m) => ({ value: m, label: m })),
                  ]}
                />
              </>
            }
          />
        )}

        {/* =============================================================== */}
        {/* MODULE 2 — COMMERCIALISATION & PRIX                             */}
        {/* =============================================================== */}
        {showModule('commercialisation') && (
          <ResponsiveMatrixModule
            title="2. Commercialisation & Prix"
            subtitle="Écart entre prix bord champ en pleine récolte et prix hors-saison selon les circuits et marchés"
            tone="neutral"
            actionLabel="Voir prix"
            actionTable="prix"
            rowHeaderLabel={prixAxis === 'site' ? 'SITE' : 'CULTURE'}
            columns={[
              'Prix saison (bord champ)',
              'Prix hors-saison',
              'Gain de valorisation',
            ]}
            rows={prixRows}
            hasActiveFilters={prixHasFilters}
            onResetFilters={() => {
              setPrixSite('ALL');
              setPrixCulture('ALL');
              setPrixCircuit('ALL');
              setPrixMarche('ALL');
            }}
            onOpenTable={onOpenTable}
            onOpenSite={onOpenSite}
            filters={
              <>
                <ViewAxisSwitch value={prixAxis} onChange={setPrixAxis} />
                {prixAxis === 'site' ? (
                  <FilterSelect
                    ariaLabel="Culture"
                    value={prixCulture}
                    onChange={setPrixCulture}
                    active={prixCulture !== 'ALL'}
                    options={[
                      { value: 'ALL', label: 'Toutes les cultures' },
                      ...culturesList.map((c) => ({ value: c, label: c })),
                    ]}
                  />
                ) : (
                  <FilterSelect
                    ariaLabel="Site"
                    value={prixSite}
                    onChange={setPrixSite}
                    active={prixSite !== 'ALL'}
                    options={[
                      { value: 'ALL', label: 'Tous les sites' },
                      ...db.sites.map((s) => ({ value: s.id, label: s.nom })),
                    ]}
                  />
                )}
                <FilterSelect
                  ariaLabel="Circuit de vente"
                  value={prixCircuit}
                  onChange={setPrixCircuit}
                  active={prixCircuit !== 'ALL'}
                  options={[
                    { value: 'ALL', label: 'Tous circuits de vente' },
                    ...circuits.map((c) => ({ value: c, label: c })),
                  ]}
                />
                <FilterSelect
                  ariaLabel="Marché de destination"
                  value={prixMarche}
                  onChange={setPrixMarche}
                  active={prixMarche !== 'ALL'}
                  options={[
                    { value: 'ALL', label: 'Tous marchés' },
                    ...marches.map((m) => ({ value: m, label: m })),
                  ]}
                />
              </>
            }
          />
        )}

        {/* =============================================================== */}
        {/* MODULE 3 — PERTES POST-RÉCOLTE & FROID SOLAIRE                  */}
        {/* =============================================================== */}
        {showModule('pertes') && (
          <ResponsiveMatrixModule
            title="3. Pertes post-récolte & Froid solaire"
            subtitle="Taux de perte observé, pratiques terrain et impact mesuré des chambres froides solaires"
            tone="bad"
            actionLabel="Voir pertes"
            actionTable="pertes"
            rowHeaderLabel="SITE"
            columns={[
              'Pertes observées',
              'Pratiques post-récolte',
              'Équipement froid',
            ]}
            rows={pertesData.rows}
            hasActiveFilters={perteHasFilters}
            onResetFilters={() => {
              setPerteSite('ALL');
              setPerteCulture('ALL');
              setPerteColdStatus('ALL');
              setPerteEtape('ALL');
              setPerteTri('ALL');
            }}
            onOpenTable={onOpenTable}
            onOpenSite={onOpenSite}
            filters={
              <>
                <FilterSelect
                  ariaLabel="Site"
                  value={perteSite}
                  onChange={setPerteSite}
                  active={perteSite !== 'ALL'}
                  options={[
                    { value: 'ALL', label: 'Tous les sites' },
                    ...db.sites.map((s) => ({ value: s.id, label: s.nom })),
                  ]}
                />
                <FilterSelect
                  ariaLabel="Culture"
                  value={perteCulture}
                  onChange={setPerteCulture}
                  active={perteCulture !== 'ALL'}
                  options={[
                    { value: 'ALL', label: 'Toutes les cultures' },
                    ...culturesList.map((c) => ({ value: c, label: c })),
                  ]}
                />
                <FilterSelect
                  ariaLabel="Statut chambre froide"
                  value={perteColdStatus}
                  onChange={setPerteColdStatus}
                  active={perteColdStatus !== 'ALL'}
                  options={[
                    { value: 'ALL', label: 'Tous statuts froid' },
                    ...COLD_STATUSES.map((s) => ({
                      value: s,
                      label: shortColdStatus(s),
                    })),
                  ]}
                />
                <FilterSelect
                  ariaLabel="Étape critique"
                  value={perteEtape}
                  onChange={setPerteEtape}
                  active={perteEtape !== 'ALL'}
                  options={[
                    { value: 'ALL', label: 'Toutes étapes' },
                    ...etapesList.map((e) => ({ value: e, label: e })),
                  ]}
                />
                <FilterSelect
                  ariaLabel="Pratique de tri"
                  value={perteTri}
                  onChange={setPerteTri}
                  active={perteTri !== 'ALL'}
                  options={[
                    { value: 'ALL', label: 'Toutes pratiques de tri' },
                    ...triList.map((t) => ({ value: t, label: t })),
                  ]}
                />
              </>
            }
            topBanner={
              pertesData.comparison.hasData ? (
                <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#E3EAE6] border-b border-[#E3EAE6] bg-[#FAFBFB]">
                  {/* Avec froid solaire */}
                  <div className="flex items-center gap-3.5 px-4 py-3.5 sm:px-5">
                    <MiniDonutRing
                      percent={pertesData.comparison.avgLossWithCold}
                      tone="good"
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[11.5px] font-bold uppercase tracking-wide text-[#0B7443]">
                        <Snowflake className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">Sites avec froid solaire</span>
                      </div>
                      <div className="mt-0.5 text-[13.5px] font-bold text-[#111927] tabular-nums">
                        {fmtNum(pertesData.comparison.lostTonsWithCold, 0)} t perdues est.
                      </div>
                      <p className="truncate text-[11.5px] text-[#64756C]">
                        {pertesData.comparison.withColdNames}
                      </p>
                    </div>
                  </div>

                  {/* Sans froid opérationnel */}
                  <div className="flex items-center gap-3.5 px-4 py-3.5 sm:px-5">
                    <MiniDonutRing
                      percent={pertesData.comparison.avgLossWithoutCold}
                      tone="bad"
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="text-[11.5px] font-bold uppercase tracking-wide text-[#D81B4C]">
                        Sites sans froid actif
                      </div>
                      <div className="mt-0.5 text-[13.5px] font-bold text-[#111927] tabular-nums">
                        {fmtNum(pertesData.comparison.lostTonsWithoutCold, 0)} t perdues est.
                      </div>
                      <p className="truncate text-[11.5px] text-[#64756C]">
                        {pertesData.comparison.withoutColdNames}
                      </p>
                    </div>
                  </div>

                  {/* Écart mesuré / gain potentiel */}
                  <div className="flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5 bg-[#EEF9F3]/60">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[11.5px] font-bold uppercase tracking-wide text-[#0B7443]">
                        <TrendingUp className="h-3.5 w-3.5 shrink-0" />
                        <span>Impact du froid solaire</span>
                      </div>
                      <div className="mt-0.5 font-display text-[19px] sm:text-[21px] font-extrabold text-[#0B7443] tabular-nums leading-tight">
                        −{fmtNum(Math.max(0, pertesData.comparison.deltaPts), 1)} pts de pertes
                      </div>
                      <p className="mt-0.5 text-[11.5px] font-medium text-[#2F5E48]">
                        ≈ {fmtNum(pertesData.comparison.savableTons, 0)} t sauvables ({fmtNum(pertesData.comparison.savableValueM, 0)} M FCFA)
                      </p>
                    </div>
                  </div>
                </div>
              ) : undefined
            }
          />
        )}

        {/* =============================================================== */}
        {/* MODULE 4 — ORGANISATIONS DE PRODUCTEURS & INCLUSION             */}
        {/* =============================================================== */}
        {showModule('organisations') && (
          <ResponsiveMatrixModule
            title="4. Organisations de producteurs & Inclusion"
            subtitle={`Effectifs accompagnés, représentation des femmes (cible ${targetWomenPct} %) et place des jeunes < 35 ans (cible ${targetYouthPct} %)`}
            tone="good"
            actionLabel="Voir organisations"
            actionTable="organisations"
            rowHeaderLabel="SITE"
            columns={[
              'Membres & Organisations',
              'Part des femmes',
              'Part des jeunes (< 35 ans)',
            ]}
            rows={orgRows}
            hasActiveFilters={orgHasFilters}
            onResetFilters={() => {
              setOrgSite('ALL');
              setOrgType('ALL');
              setOrgFiliere('ALL');
              setOrgFocus('Tous');
            }}
            onOpenTable={onOpenTable}
            onOpenSite={onOpenSite}
            filters={
              <>
                <FilterSelect
                  ariaLabel="Site"
                  value={orgSite}
                  onChange={setOrgSite}
                  active={orgSite !== 'ALL'}
                  options={[
                    { value: 'ALL', label: 'Tous les sites' },
                    ...db.sites.map((s) => ({ value: s.id, label: s.nom })),
                  ]}
                />
                <FilterSelect
                  ariaLabel="Type d’organisation"
                  value={orgType}
                  onChange={setOrgType}
                  active={orgType !== 'ALL'}
                  options={[
                    { value: 'ALL', label: 'Tous types d’OP' },
                    ...opTypesList.map((t) => ({ value: t, label: t })),
                  ]}
                />
                <FilterSelect
                  ariaLabel="Filière"
                  value={orgFiliere}
                  onChange={setOrgFiliere}
                  active={orgFiliere !== 'ALL'}
                  options={[
                    { value: 'ALL', label: 'Toutes filières' },
                    ...culturesList.map((c) => ({ value: c, label: c })),
                  ]}
                />
                <FilterSelect
                  ariaLabel="Public mis en avant"
                  value={orgFocus}
                  onChange={(v) =>
                    setOrgFocus(v as 'Tous' | 'Femmes' | 'Jeunes')
                  }
                  active={orgFocus !== 'Tous'}
                  options={[
                    { value: 'Tous', label: 'Public : Tous' },
                    { value: 'Femmes', label: 'Focus : Femmes' },
                    { value: 'Jeunes', label: 'Focus : Jeunes (< 35 ans)' },
                  ]}
                />
              </>
            }
          />
        )}
      </div>
    </div>
  );
};
