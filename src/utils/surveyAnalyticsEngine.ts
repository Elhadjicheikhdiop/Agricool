import {
  KoboFormValues,
  KoboImportedForm,
  KoboSubmissionRecord,
} from '../types/kobo';
import {
  isAutoCalculatedField,
  isNodeRelevant,
  KoboDetailedColumn,
  recomputeKoboCalculations,
  resolveKoboColumnValue,
} from './xlsformEngine';

export type RankAnalysisMode = 'weighted_score' | 'top1' | 'top3';

export interface MultipleOptionStat {
  colName: string;
  optionName: string;
  label: string;
  count: number;
  pct: number;
  top1Count?: number;
  top1Pct?: number;
}

export interface ScaleLevelStat {
  code: string;
  label: string;
  weight: number;
  count: number;
  pct: number;
}

export interface RankOptionStat {
  colName: string;
  optionName: string;
  label: string;
  top1Count: number;
  top1Pct: number;
  top3Count: number;
  top3Pct: number;
  anyRankCount: number;
  anyRankPct: number;
  totalScore: number;
  meanScore: number;
}

export interface SingleChoiceOptionStat {
  code: string;
  label: string;
  count: number;
  pct: number;
}

export type SurveyAnalysisQuestion =
  | {
      kind: 'case1_multiple';
      id: string;
      sourceFieldName: string;
      groupPath: string;
      label: string;
      eligibleCount: number;
      answeredCount: number;
      options: MultipleOptionStat[];
      linkedPriorityLabel?: string;
      linkedPriorityEligible?: number;
    }
  | {
      kind: 'case2_scale';
      id: string;
      sourceFieldName: string;
      colName: string;
      groupPath: string;
      label: string;
      eligibleCount: number;
      answeredCount: number;
      scaleMin: number;
      scaleMax: number;
      mean: number;
      median: number;
      min: number;
      max: number;
      levels: ScaleLevelStat[];
    }
  | {
      kind: 'case3_rank';
      id: string;
      sourceFieldName: string;
      groupPath: string;
      label: string;
      eligibleCount: number;
      answeredCount: number;
      maxPoints: number;
      options: RankOptionStat[];
    }
  | {
      kind: 'select_one';
      id: string;
      sourceFieldName: string;
      colName: string;
      groupPath: string;
      label: string;
      eligibleCount: number;
      answeredCount: number;
      items: SingleChoiceOptionStat[];
    }
  | {
      kind: 'numeric';
      id: string;
      sourceFieldName: string;
      colName: string;
      groupPath: string;
      label: string;
      isCalculated: boolean;
      eligibleCount: number;
      answeredCount: number;
      sum: number;
      mean: number;
      median: number;
      min: number;
      max: number;
      p25: number;
      p75: number;
    };

export interface CrossFilterCandidate {
  colName: string;
  label: string;
  options: string[];
}

export interface SurveyAnalysisReport {
  totalSubmissions: number;
  approvedCount: number;
  pendingCount: number;
  rejectedCount: number;
  selectedColumnCount: number;
  totalColumnCount: number;
  questions: SurveyAnalysisQuestion[];
  crossFilterCandidates: CrossFilterCandidate[];
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function calcPercentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

/**
 * Evaluate whether a column is relevant (eligible in the denominator) for a given submission.
 * Skipped questions / skipped ancestor groups / missing repeat rows return false -> excluded from denominator!
 */
export function isColumnEligibleForSubmission(
  col: KoboDetailedColumn,
  values: KoboFormValues,
  form: KoboImportedForm
): boolean {
  let rowVals: KoboFormValues | undefined;
  if (col.repeatName !== undefined && col.repeatIndex !== undefined) {
    const arr = Array.isArray(values[col.repeatName])
      ? (values[col.repeatName] as KoboFormValues[])
      : [];
    rowVals = arr[col.repeatIndex];
    if (!rowVals) return false;
  }
  if (col.ancestorRelevants && col.ancestorRelevants.length > 0) {
    for (const rel of col.ancestorRelevants) {
      if (!isNodeRelevant(rel, values, rowVals, form, col.repeatIndex)) {
        return false;
      }
    }
  }
  if (
    col.field?.relevant &&
    !isNodeRelevant(col.field.relevant, values, rowVals, form, col.repeatIndex)
  ) {
    return false;
  }
  return true;
}

function extractRawFieldValue(
  col: KoboDetailedColumn,
  values: KoboFormValues
): unknown {
  if (col.repeatName !== undefined && col.repeatIndex !== undefined) {
    const arr = Array.isArray(values[col.repeatName])
      ? (values[col.repeatName] as KoboFormValues[])
      : [];
    const row = arr[col.repeatIndex];
    return row ? row[col.sourceFieldName] : undefined;
  }
  return values[col.sourceFieldName];
}

function extractTokens(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw
      .filter((v) => v !== undefined && v !== null && typeof v !== 'object')
      .map((v) => String(v).trim())
      .filter(Boolean);
  }
  if (typeof raw === 'string' && raw.trim() !== '') {
    return raw.trim().split(/\s+/).filter(Boolean);
  }
  return [];
}

/**
 * Compute Borda-style weighted score for a rank position (1-based).
 * Standard 3-tier weighting: 1er = 3 pts, 2e = 2 pts, 3e = 1 pt, au-delà / non cité = 0.
 * If the choice list has fewer than 3 options (e.g. 2), maxPts = 2 (1er = 2 pts, 2e = 1 pt).
 */
export function getRankWeightedPoints(
  rank1Based: number,
  rankMax = 3
): number {
  if (rank1Based <= 0) return 0;
  const maxPts = Math.min(3, Math.max(2, rankMax));
  const pts = maxPts - rank1Based + 1;
  return pts > 0 ? pts : 0;
}

export function getRankMaxPoints(rankMax = 3): number {
  return Math.min(3, Math.max(2, rankMax));
}

const SCALE_PATTERNS: RegExp[] = [
  /^(aucun|nul|pas du tout|jamais|très faible|tres faible|très mauvais|tres mauvais|pas satisfait|pas d'accord|non concerné|non concerne)/i,
  /^(faible|peu|rarement|mauvais|plutôt pas|plutot pas|légèrement|legerement|mineur)/i,
  /^(moyen|moyennement|parfois|neutre|modéré|modere|acceptable|passable)/i,
  /^(fort|élevé|eleve|souvent|bon|important|majeur|plutôt|plutot|satisfait|d'accord)/i,
  /^(bloquant|critique|très fort|tres fort|très élevé|tres eleve|toujours|très bon|tres bon|excellent|très satisfait|tres satisfait|tout à fait|tout a fait|extrême|extreme)/i,
];

/**
 * Detect whether a `select_one` question represents an ordered intensity / Likert / severity scale (Case 2).
 */
function detectOrderedScaleChoices(
  col: KoboDetailedColumn,
  form: KoboImportedForm
): { code: string; label: string; weight: number }[] | null {
  if (col.type !== 'select_one' || !col.field?.listName) return null;
  const choices = form.choices[col.field.listName];
  if (!choices || choices.length < 3 || choices.length > 7) return null;

  // Check if all codes are purely numeric (e.g. 0..3, 1..5)
  const allNumericCodes = choices.every((c) => /^-?\d+$/.test(c.name.trim()));
  if (allNumericCodes) {
    return choices.map((c) => ({
      code: c.name,
      label: c.label,
      weight: Number(c.name.trim()),
    }));
  }

  // Check if labels match standard French intensity/Likert/satisfaction terms
  let matched = 0;
  for (const c of choices) {
    const lbl = c.label.trim();
    if (SCALE_PATTERNS.some((rx) => rx.test(lbl))) {
      matched += 1;
    }
  }
  if (matched >= Math.max(2, Math.ceil(choices.length * 0.5))) {
    const startsWithZero = /^(aucun|nul|jamais|non concern|pas du tout)/i.test(
      choices[0].label.trim()
    );
    const base = startsWithZero ? 0 : 1;
    return choices.map((c, idx) => ({
      code: c.name,
      label: c.label,
      weight: base + idx,
    }));
  }

  return null;
}

function getColumnGroupKey(col: KoboDetailedColumn): string {
  return col.repeatName !== undefined && col.repeatIndex !== undefined
    ? `${col.repeatName}[${col.repeatIndex}]/${col.sourceFieldName}`
    : col.sourceFieldName;
}

export function buildSurveyAnalysis(
  form: KoboImportedForm,
  submissions: KoboSubmissionRecord[],
  allCols: KoboDetailedColumn[],
  selectedColNames?: Set<string>,
  computedBySubId?: Map<string, KoboFormValues>
): SurveyAnalysisReport {
  const activeCols = selectedColNames
    ? allCols.filter((c) => selectedColNames.has(c.name))
    : allCols;

  const computedMap = new Map<string, KoboFormValues>();
  for (const sub of submissions) {
    computedMap.set(
      sub.id,
      computedBySubId?.get(sub.id) ?? recomputeKoboCalculations(form, sub.values)
    );
  }

  // Cross-filter candidates: single-choice columns (from allCols) with 2..30 distinct values
  const crossFilterCandidates: CrossFilterCandidate[] = [];
  for (const col of allCols) {
    if (
      (col.type === 'select_one' || col.type === 'select_one_from_file') &&
      col.detachedKind !== 'select_one_other' &&
      col.repeatName === undefined
    ) {
      const valSet = new Set<string>();
      for (const sub of form.submissions) {
        const vals =
          computedBySubId?.get(sub.id) ??
          recomputeKoboCalculations(form, sub.values);
        const txt = resolveKoboColumnValue(col, vals, form, 'labels');
        if (txt) valSet.add(txt);
      }
      if (valSet.size >= 2 && valSet.size <= 35) {
        crossFilterCandidates.push({
          colName: col.name,
          label: col.label,
          options: Array.from(valSet).sort((a, b) =>
            a.localeCompare(b, 'fr', { numeric: true })
          ),
        });
      }
    }
  }

  // Group active columns while preserving form order
  type ColBucket = {
    key: string;
    cols: KoboDetailedColumn[];
  };
  const buckets: ColBucket[] = [];
  const bucketMap = new Map<string, ColBucket>();

  for (const col of activeCols) {
    if (
      col.detachedKind === 'select_multiple_option' ||
      col.detachedKind === 'rank_option'
    ) {
      const key = `${col.detachedKind}::${getColumnGroupKey(col)}`;
      let b = bucketMap.get(key);
      if (!b) {
        b = { key, cols: [] };
        bucketMap.set(key, b);
        buckets.push(b);
      }
      b.cols.push(col);
    } else {
      buckets.push({ key: col.name, cols: [col] });
    }
  }

  // Pre-detect linked "Priority #1" select_one questions that reference a select_multiple
  // (either via choice_filter mentioning the multiple field, or same choice listName + priority keywords)
  const linkedPriorityByMultiKey = new Map<string, KoboDetailedColumn>();
  for (let i = 0; i < buckets.length; i++) {
    const b = buckets[i];
    if (b.cols[0]?.detachedKind !== 'select_multiple_option') continue;
    const multiField = b.cols[0].field;
    if (!multiField) continue;
    // Look at the next 1..2 buckets for a select_one priority question
    for (let j = i + 1; j <= Math.min(buckets.length - 1, i + 2); j++) {
      const cand = buckets[j].cols[0];
      if (!cand || cand.detachedKind === 'select_one_other') continue;
      if (
        cand.type !== 'select_one' &&
        cand.type !== 'select_one_from_file'
      ) {
        continue;
      }
      const cf = cand.field?.choiceFilter ?? '';
      const sameList =
        Boolean(multiField.listName) &&
        cand.field?.listName === multiField.listName;
      const refsMulti = cf.includes(`\${${multiField.name}}`);
      const priorityWord = /(principal|priorit|n°\s*1|numero 1|majeur|premier)/i.test(
        cand.label
      );
      if (refsMulti || (sameList && priorityWord)) {
        linkedPriorityByMultiKey.set(b.key, cand);
        break;
      }
    }
  }

  const questions: SurveyAnalysisQuestion[] = [];

  for (const bucket of buckets) {
    const first = bucket.cols[0];
    if (!first) continue;

    // ------------------------------------------------------------------
    // CASE 1: SELECT MULTIPLE (+ optional linked Priority #1)
    // ------------------------------------------------------------------
    if (first.detachedKind === 'select_multiple_option') {
      let eligibleCount = 0;
      let answeredCount = 0;
      const counts = new Map<string, number>();
      bucket.cols.forEach((c) => counts.set(c.name, 0));

      for (const sub of submissions) {
        const vals = computedMap.get(sub.id)!;
        if (!isColumnEligibleForSubmission(first, vals, form)) continue;
        eligibleCount += 1;
        const raw = extractRawFieldValue(first, vals);
        const tokens = extractTokens(raw);
        if (tokens.length > 0) answeredCount += 1;
        for (const optCol of bucket.cols) {
          if (optCol.optionName && tokens.includes(optCol.optionName)) {
            counts.set(optCol.name, (counts.get(optCol.name) ?? 0) + 1);
          }
        }
      }

      // Optional linked priority #1
      const linkedPri = linkedPriorityByMultiKey.get(bucket.key);
      let linkedPriorityEligible = 0;
      const priCounts = new Map<string, number>();
      if (linkedPri) {
        for (const sub of submissions) {
          const vals = computedMap.get(sub.id)!;
          if (!isColumnEligibleForSubmission(linkedPri, vals, form)) continue;
          const rawCode = resolveKoboColumnValue(linkedPri, vals, form, 'codes');
          if (rawCode) {
            linkedPriorityEligible += 1;
            priCounts.set(rawCode, (priCounts.get(rawCode) ?? 0) + 1);
          }
        }
      }

      const options: MultipleOptionStat[] = bucket.cols
        .map((c) => {
          const count = counts.get(c.name) ?? 0;
          const pct = eligibleCount > 0 ? round1((count / eligibleCount) * 100) : 0;
          const optCode = c.optionName ?? '';
          const top1Count = linkedPri ? priCounts.get(optCode) ?? 0 : undefined;
          const top1Pct =
            linkedPri && linkedPriorityEligible > 0
              ? round1(((top1Count ?? 0) / linkedPriorityEligible) * 100)
              : linkedPri
                ? 0
                : undefined;
          return {
            colName: c.name,
            optionName: optCode,
            label: c.subLabel ?? c.label,
            count,
            pct,
            top1Count,
            top1Pct,
          };
        })
        .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'fr'));

      questions.push({
        kind: 'case1_multiple',
        id: bucket.key,
        sourceFieldName: first.sourceFieldName,
        groupPath: first.groupPath || 'Questions générales',
        label: first.parentLabel ?? first.label,
        eligibleCount,
        answeredCount,
        options,
        linkedPriorityLabel: linkedPri?.label,
        linkedPriorityEligible: linkedPri ? linkedPriorityEligible : undefined,
      });
      continue;
    }

    // ------------------------------------------------------------------
    // CASE 3: RANK (Freins / Priorités -> Score pondéré, Top 1, Top 3)
    // ------------------------------------------------------------------
    if (first.detachedKind === 'rank_option') {
      const rankMax = first.rankMax ?? bucket.cols.length;
      const maxPoints = getRankMaxPoints(rankMax);
      let eligibleCount = 0;
      let answeredCount = 0;

      const statMap = new Map<
        string,
        {
          top1Count: number;
          top3Count: number;
          anyRankCount: number;
          totalScore: number;
        }
      >();
      bucket.cols.forEach((c) =>
        statMap.set(c.name, {
          top1Count: 0,
          top3Count: 0,
          anyRankCount: 0,
          totalScore: 0,
        })
      );

      for (const sub of submissions) {
        const vals = computedMap.get(sub.id)!;
        if (!isColumnEligibleForSubmission(first, vals, form)) continue;
        eligibleCount += 1;
        const raw = extractRawFieldValue(first, vals);
        const ranked = extractTokens(raw);
        if (ranked.length > 0) answeredCount += 1;
        for (const optCol of bucket.cols) {
          if (!optCol.optionName) continue;
          const idx = ranked.indexOf(optCol.optionName);
          if (idx === -1) continue;
          const rankNum = idx + 1;
          const st = statMap.get(optCol.name)!;
          st.anyRankCount += 1;
          if (rankNum === 1) st.top1Count += 1;
          if (rankNum <= 3) st.top3Count += 1;
          st.totalScore += getRankWeightedPoints(rankNum, rankMax);
        }
      }

      const options: RankOptionStat[] = bucket.cols.map((c) => {
        const st = statMap.get(c.name)!;
        return {
          colName: c.name,
          optionName: c.optionName ?? '',
          label: c.subLabel ?? c.label,
          top1Count: st.top1Count,
          top1Pct: eligibleCount > 0 ? round1((st.top1Count / eligibleCount) * 100) : 0,
          top3Count: st.top3Count,
          top3Pct: eligibleCount > 0 ? round1((st.top3Count / eligibleCount) * 100) : 0,
          anyRankCount: st.anyRankCount,
          anyRankPct:
            eligibleCount > 0 ? round1((st.anyRankCount / eligibleCount) * 100) : 0,
          totalScore: st.totalScore,
          meanScore: eligibleCount > 0 ? round2(st.totalScore / eligibleCount) : 0,
        };
      });

      questions.push({
        kind: 'case3_rank',
        id: bucket.key,
        sourceFieldName: first.sourceFieldName,
        groupPath: first.groupPath || 'Questions générales',
        label: first.parentLabel ?? first.label,
        eligibleCount,
        answeredCount,
        maxPoints,
        options,
      });
      continue;
    }

    // Skip media/free-text/other-text columns from quantitative charts
    if (
      first.type === 'text' ||
      first.type === 'image' ||
      first.type === 'signature' ||
      first.type === 'audio' ||
      first.type === 'video' ||
      first.type === 'file' ||
      first.type === 'date' ||
      first.type === 'time' ||
      first.type === 'datetime' ||
      first.type === 'hidden' ||
      first.detachedKind === 'select_multiple_other' ||
      first.detachedKind === 'select_one_other'
    ) {
      continue;
    }

    // ------------------------------------------------------------------
    // CASE 2A: RANGE / RATING scale
    // ------------------------------------------------------------------
    if (first.type === 'range' || first.type === 'rating') {
      const scaleMin =
        first.field?.rangeParams?.start ?? (first.type === 'rating' ? 1 : 0);
      const scaleMax =
        first.field?.rangeParams?.end ?? (first.type === 'rating' ? 5 : 10);
      const step = first.field?.rangeParams?.step ?? 1;
      let eligibleCount = 0;
      const nums: number[] = [];
      const bucketCounts = new Map<number, number>();

      for (const sub of submissions) {
        const vals = computedMap.get(sub.id)!;
        if (!isColumnEligibleForSubmission(first, vals, form)) continue;
        eligibleCount += 1;
        const txt = resolveKoboColumnValue(first, vals, form, 'codes');
        if (txt === '') continue;
        const n = Number(txt.replace(',', '.'));
        if (Number.isFinite(n)) {
          nums.push(n);
          bucketCounts.set(n, (bucketCounts.get(n) ?? 0) + 1);
        }
      }

      const sorted = [...nums].sort((a, b) => a - b);
      const sum = nums.reduce((a, b) => a + b, 0);
      const levels: ScaleLevelStat[] = [];
      const totalSteps = step > 0 ? Math.floor((scaleMax - scaleMin) / step) + 1 : 0;
      if (totalSteps >= 2 && totalSteps <= 11) {
        for (let v = scaleMin; v <= scaleMax + 1e-9; v += step) {
          const roundedV = round2(v);
          const cnt = bucketCounts.get(roundedV) ?? 0;
          levels.push({
            code: String(roundedV),
            label: String(roundedV),
            weight: roundedV,
            count: cnt,
            pct: nums.length > 0 ? round1((cnt / nums.length) * 100) : 0,
          });
        }
      } else {
        Array.from(bucketCounts.entries())
          .sort((a, b) => a[0] - b[0])
          .forEach(([v, cnt]) => {
            levels.push({
              code: String(v),
              label: String(v),
              weight: v,
              count: cnt,
              pct: nums.length > 0 ? round1((cnt / nums.length) * 100) : 0,
            });
          });
      }

      questions.push({
        kind: 'case2_scale',
        id: first.name,
        sourceFieldName: first.sourceFieldName,
        colName: first.name,
        groupPath: first.groupPath || 'Questions générales',
        label: first.label,
        eligibleCount,
        answeredCount: nums.length,
        scaleMin,
        scaleMax,
        mean: nums.length > 0 ? round2(sum / nums.length) : 0,
        median: nums.length > 0 ? round2(calcPercentile(sorted, 0.5)) : 0,
        min: sorted[0] ?? 0,
        max: sorted[sorted.length - 1] ?? 0,
        levels,
      });
      continue;
    }

    // ------------------------------------------------------------------
    // CASE 2B: Ordered severity / intensity / Likert select_one
    // ------------------------------------------------------------------
    const orderedScale = detectOrderedScaleChoices(first, form);
    if (orderedScale) {
      let eligibleCount = 0;
      const weights: number[] = [];
      const countByCode = new Map<string, number>();
      orderedScale.forEach((o) => countByCode.set(o.code, 0));
      const weightByCode = new Map(orderedScale.map((o) => [o.code, o.weight]));

      for (const sub of submissions) {
        const vals = computedMap.get(sub.id)!;
        if (!isColumnEligibleForSubmission(first, vals, form)) continue;
        eligibleCount += 1;
        const code = resolveKoboColumnValue(first, vals, form, 'codes');
        if (!code) continue;
        if (countByCode.has(code)) {
          countByCode.set(code, (countByCode.get(code) ?? 0) + 1);
          weights.push(weightByCode.get(code)!);
        }
      }

      const sorted = [...weights].sort((a, b) => a - b);
      const sum = weights.reduce((a, b) => a + b, 0);
      const scaleMin = Math.min(...orderedScale.map((o) => o.weight));
      const scaleMax = Math.max(...orderedScale.map((o) => o.weight));

      questions.push({
        kind: 'case2_scale',
        id: first.name,
        sourceFieldName: first.sourceFieldName,
        colName: first.name,
        groupPath: first.groupPath || 'Questions générales',
        label: first.label,
        eligibleCount,
        answeredCount: weights.length,
        scaleMin,
        scaleMax,
        mean: weights.length > 0 ? round2(sum / weights.length) : 0,
        median: weights.length > 0 ? round2(calcPercentile(sorted, 0.5)) : 0,
        min: sorted[0] ?? scaleMin,
        max: sorted[sorted.length - 1] ?? scaleMin,
        levels: orderedScale.map((o) => {
          const cnt = countByCode.get(o.code) ?? 0;
          return {
            code: o.code,
            label: o.label,
            weight: o.weight,
            count: cnt,
            pct: weights.length > 0 ? round1((cnt / weights.length) * 100) : 0,
          };
        }),
      });
      continue;
    }

    // ------------------------------------------------------------------
    // SELECT ONE / BOOLEAN / ACKNOWLEDGE
    // ------------------------------------------------------------------
    if (
      first.type === 'select_one' ||
      first.type === 'select_one_from_file' ||
      first.type === 'boolean' ||
      first.type === 'acknowledge'
    ) {
      let eligibleCount = 0;
      let answeredCount = 0;
      const counts = new Map<string, { label: string; count: number }>();

      for (const sub of submissions) {
        const vals = computedMap.get(sub.id)!;
        if (!isColumnEligibleForSubmission(first, vals, form)) continue;
        eligibleCount += 1;
        const code = resolveKoboColumnValue(first, vals, form, 'codes');
        const label = resolveKoboColumnValue(first, vals, form, 'labels');
        if (!label) continue;
        answeredCount += 1;
        const key = code || label;
        const existing = counts.get(key);
        if (existing) {
          existing.count += 1;
        } else {
          counts.set(key, { label, count: 1 });
        }
      }

      const items: SingleChoiceOptionStat[] = Array.from(counts.entries())
        .map(([code, info]) => ({
          code,
          label: info.label,
          count: info.count,
          pct: answeredCount > 0 ? round1((info.count / answeredCount) * 100) : 0,
        }))
        .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'fr'));

      questions.push({
        kind: 'select_one',
        id: first.name,
        sourceFieldName: first.sourceFieldName,
        colName: first.name,
        groupPath: first.groupPath || 'Questions générales',
        label: first.label,
        eligibleCount,
        answeredCount,
        items,
      });
      continue;
    }

    // ------------------------------------------------------------------
    // NUMERIC & CALCULATED FIELDS (and geo metrics)
    // ------------------------------------------------------------------
    if (
      first.type === 'integer' ||
      first.type === 'decimal' ||
      first.type === 'calculate' ||
      first.detachedKind === 'geopoint_part' ||
      first.detachedKind === 'geotrace_part' ||
      first.detachedKind === 'geoshape_part'
    ) {
      let eligibleCount = 0;
      const nums: number[] = [];
      for (const sub of submissions) {
        const vals = computedMap.get(sub.id)!;
        if (!isColumnEligibleForSubmission(first, vals, form)) continue;
        eligibleCount += 1;
        const txt = resolveKoboColumnValue(first, vals, form, 'codes');
        if (txt === '') continue;
        const n = Number(txt.replace(/\s+/g, '').replace(',', '.'));
        if (Number.isFinite(n)) nums.push(n);
      }
      // If calculate field returned pure text (not numeric), skip numeric card
      if (first.type === 'calculate' && nums.length === 0 && eligibleCount > 0) {
        continue;
      }
      const sorted = [...nums].sort((a, b) => a - b);
      const sum = nums.reduce((a, b) => a + b, 0);

      questions.push({
        kind: 'numeric',
        id: first.name,
        sourceFieldName: first.sourceFieldName,
        colName: first.name,
        groupPath: first.groupPath || 'Questions générales',
        label: first.label,
        isCalculated: Boolean(first.field && isAutoCalculatedField(first.field)),
        eligibleCount,
        answeredCount: nums.length,
        sum: round2(sum),
        mean: nums.length > 0 ? round2(sum / nums.length) : 0,
        median: nums.length > 0 ? round2(calcPercentile(sorted, 0.5)) : 0,
        min: sorted[0] ?? 0,
        max: sorted[sorted.length - 1] ?? 0,
        p25: nums.length > 0 ? round2(calcPercentile(sorted, 0.25)) : 0,
        p75: nums.length > 0 ? round2(calcPercentile(sorted, 0.75)) : 0,
      });
    }
  }

  return {
    totalSubmissions: submissions.length,
    approvedCount: submissions.filter((s) => s.status === 'valide').length,
    pendingCount: submissions.filter((s) => s.status === 'en_attente').length,
    rejectedCount: submissions.filter((s) => s.status === 'a_revoir').length,
    selectedColumnCount: activeCols.length,
    totalColumnCount: allCols.length,
    questions,
    crossFilterCandidates,
  };
}

export function buildExcelSummaryRows(
  report: SurveyAnalysisReport
): Record<string, string | number>[] {
  const rows: Record<string, string | number>[] = [];

  for (const q of report.questions) {
    if (q.kind === 'case1_multiple') {
      for (const opt of q.options) {
        rows.push({
          Section: q.groupPath,
          Question: q.label,
          Type: 'Choix multiple',
          'Modalité / Indicateur': opt.label,
          'Base (N)': q.eligibleCount,
          'Effectif (n)': opt.count,
          'Part (%)': opt.pct,
          '1er choix (n)': opt.top1Count ?? '',
          '1er choix (%)': opt.top1Pct ?? '',
          'Moyenne / Score': '',
          Médiane: '',
          Min: '',
          Max: '',
          Total: '',
        });
      }
    } else if (q.kind === 'case2_scale') {
      rows.push({
        Section: q.groupPath,
        Question: q.label,
        Type: `Échelle (${q.scaleMin}–${q.scaleMax})`,
        'Modalité / Indicateur': 'Synthèse',
        'Base (N)': q.eligibleCount,
        'Effectif (n)': q.answeredCount,
        'Part (%)':
          q.eligibleCount > 0
            ? round1((q.answeredCount / q.eligibleCount) * 100)
            : 0,
        '1er choix (n)': '',
        '1er choix (%)': '',
        'Moyenne / Score': q.mean,
        Médiane: q.median,
        Min: q.min,
        Max: q.max,
        Total: '',
      });
      for (const lvl of q.levels) {
        rows.push({
          Section: q.groupPath,
          Question: q.label,
          Type: 'Échelle · Niveau',
          'Modalité / Indicateur': lvl.label,
          'Base (N)': q.answeredCount,
          'Effectif (n)': lvl.count,
          'Part (%)': lvl.pct,
          '1er choix (n)': '',
          '1er choix (%)': '',
          'Moyenne / Score': '',
          Médiane: '',
          Min: '',
          Max: '',
          Total: '',
        });
      }
    } else if (q.kind === 'case3_rank') {
      const sorted = [...q.options].sort(
        (a, b) => b.totalScore - a.totalScore || b.top1Count - a.top1Count
      );
      for (const opt of sorted) {
        rows.push({
          Section: q.groupPath,
          Question: q.label,
          Type: 'Classement',
          'Modalité / Indicateur': opt.label,
          'Base (N)': q.eligibleCount,
          'Effectif (n)': opt.top3Count,
          'Part (%)': opt.top3Pct,
          '1er choix (n)': opt.top1Count,
          '1er choix (%)': opt.top1Pct,
          'Moyenne / Score': opt.meanScore,
          Médiane: '',
          Min: '',
          Max: '',
          Total: opt.totalScore,
        });
      }
    } else if (q.kind === 'select_one') {
      for (const item of q.items) {
        rows.push({
          Section: q.groupPath,
          Question: q.label,
          Type: 'Choix unique',
          'Modalité / Indicateur': item.label,
          'Base (N)': q.answeredCount,
          'Effectif (n)': item.count,
          'Part (%)': item.pct,
          '1er choix (n)': '',
          '1er choix (%)': '',
          'Moyenne / Score': '',
          Médiane: '',
          Min: '',
          Max: '',
          Total: '',
        });
      }
    } else if (q.kind === 'numeric') {
      rows.push({
        Section: q.groupPath,
        Question: q.label,
        Type: q.isCalculated ? 'Calculé' : 'Numérique',
        'Modalité / Indicateur': 'Synthèse',
        'Base (N)': q.eligibleCount,
        'Effectif (n)': q.answeredCount,
        'Part (%)':
          q.eligibleCount > 0
            ? round1((q.answeredCount / q.eligibleCount) * 100)
            : 0,
        '1er choix (n)': '',
        '1er choix (%)': '',
        'Moyenne / Score': q.mean,
        Médiane: q.median,
        Min: q.min,
        Max: q.max,
        Total: q.sum,
      });
    }
  }

  return rows;
}
