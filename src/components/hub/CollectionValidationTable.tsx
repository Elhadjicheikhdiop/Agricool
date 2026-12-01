import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Pencil,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  AnyRecord,
  CollectionRowIssue,
  DataSettings,
} from '../../types/database';
import {
  CollectibleModule,
  getDuplicateRowIndices,
  getModuleValidationColumns,
} from '../../utils/dataCollection';

interface CollectionValidationTableProps {
  module: CollectibleModule;
  rows: AnyRecord[];
  rawCells?: Record<string, string>[];
  issues: CollectionRowIssue[];
  settings: DataSettings;
  editable?: boolean;
  onUpdateCell?: (rowIndex: number, fieldKey: string, value: string) => void;
  onRemoveRow?: (rowIndex: number) => void;
  onRemoveDuplicates?: () => void;
  onAutoFixVolumes?: () => void;
}

type RowFilter = 'all' | 'errors' | 'duplicates' | 'warnings' | 'valid';

export const CollectionValidationTable: React.FC<
  CollectionValidationTableProps
> = ({
  module,
  rows,
  rawCells,
  issues,
  settings,
  editable = false,
  onUpdateCell,
  onRemoveRow,
  onRemoveDuplicates,
  onAutoFixVolumes,
}) => {
  const [filter, setFilter] = useState<RowFilter>('all');
  const [editingCell, setEditingCell] = useState<{
    rowIdx: number;
    fieldKey: string;
    draft: string;
  } | null>(null);

  const columns = useMemo(
    () => getModuleValidationColumns(module, settings),
    [module, settings]
  );

  const issuesByRow = useMemo(() => {
    const map = new Map<number, CollectionRowIssue[]>();
    for (const iss of issues) {
      const list = map.get(iss.rowIndex) ?? [];
      list.push(iss);
      map.set(iss.rowIndex, list);
    }
    return map;
  }, [issues]);

  const duplicateIndices = useMemo(
    () => new Set(getDuplicateRowIndices(issues)),
    [issues]
  );

  const stats = useMemo(() => {
    let errorRows = 0;
    let formatErrorCount = 0;
    let dupRows = 0;
    let warnOnlyRows = 0;
    let validRows = 0;

    for (const iss of issues) {
      if (iss.kind === 'format') formatErrorCount += 1;
    }

    rows.forEach((_, idx) => {
      const rIss = issuesByRow.get(idx) ?? [];
      const hasErr = rIss.some((i) => i.severity === 'error');
      const isDup = duplicateIndices.has(idx);
      const hasOtherWarn = rIss.some(
        (i) =>
          i.severity === 'warning' &&
          i.kind !== 'duplicate_in_batch' &&
          i.kind !== 'duplicate_in_db'
      );
      if (hasErr) errorRows += 1;
      if (isDup) dupRows += 1;
      if (!hasErr && !isDup && hasOtherWarn) warnOnlyRows += 1;
      if (rIss.length === 0) validRows += 1;
    });

    return {
      errorRows,
      formatErrorCount,
      dupRows,
      warnOnlyRows,
      validRows,
    };
  }, [rows, issues, issuesByRow, duplicateIndices]);

  const hasVolMismatch = useMemo(
    () =>
      module === 'productions' &&
      issues.some((i) => i.field === 'volume' && i.severity === 'warning'),
    [module, issues]
  );

  const visibleRowIndices = useMemo(() => {
    return rows
      .map((_, idx) => idx)
      .filter((idx) => {
        const rIss = issuesByRow.get(idx) ?? [];
        const hasErr = rIss.some((i) => i.severity === 'error');
        const isDup = duplicateIndices.has(idx);
        const hasOtherWarn = rIss.some(
          (i) =>
            i.severity === 'warning' &&
            i.kind !== 'duplicate_in_batch' &&
            i.kind !== 'duplicate_in_db'
        );
        if (filter === 'errors') return hasErr;
        if (filter === 'duplicates') return isDup;
        if (filter === 'warnings') return hasOtherWarn;
        if (filter === 'valid') return rIss.length === 0;
        return true;
      });
  }, [rows, filter, issuesByRow, duplicateIndices]);

  const commitInlineEdit = () => {
    if (!editingCell || !onUpdateCell) {
      setEditingCell(null);
      return;
    }
    onUpdateCell(editingCell.rowIdx, editingCell.fieldKey, editingCell.draft);
    setEditingCell(null);
  };

  if (rows.length === 0) {
    return (
      <div className="rounded-xl border border-[#E4E9E6] bg-white px-5 py-8 text-center text-[14px] text-[#728279]">
        Aucune ligne dans ce lot.
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      {/* Control Strip: Segmented Filters + Quick Cleanup Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: `Toutes (${rows.length})`, tone: 'neutral' },
              {
                id: 'errors',
                label: `Erreurs & format (${stats.errorRows})`,
                tone: stats.errorRows > 0 ? 'error' : 'neutral',
              },
              {
                id: 'duplicates',
                label: `Doublons (${stats.dupRows})`,
                tone: stats.dupRows > 0 ? 'warn' : 'neutral',
              },
              {
                id: 'warnings',
                label: `Cohérence (${stats.warnOnlyRows})`,
                tone: stats.warnOnlyRows > 0 ? 'warn' : 'neutral',
              },
              {
                id: 'valid',
                label: `Conformes (${stats.validRows})`,
                tone: 'ok',
              },
            ] as const
          ).map((f) => {
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`h-8.5 rounded-lg border px-3 text-[13px] font-semibold transition-colors ${
                  active
                    ? 'border-[#0D5C46] bg-[#ECF8F3] text-[#0D5C46]'
                    : f.tone === 'error'
                      ? 'border-[#F5C6C6] bg-[#FEF2F2] text-[#B91C1C] hover:bg-[#FEE2E2]'
                      : f.tone === 'warn'
                        ? 'border-[#F3DFB0] bg-[#FFFBEB] text-[#B45309] hover:bg-[#FEF3C7]'
                        : 'border-[#D4DCD7] bg-white text-[#4D5E55] hover:bg-[#F6F8F7] hover:text-[#1A2620]'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        {editable && (
          <div className="flex flex-wrap items-center gap-2">
            {stats.dupRows > 0 && onRemoveDuplicates && (
              <button
                type="button"
                onClick={onRemoveDuplicates}
                className="inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-[#F3DFB0] bg-[#FFFBEB] px-3 text-[13px] font-semibold text-[#B45309] hover:bg-[#FEF3C7] transition-colors"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Supprimer les doublons ({stats.dupRows})</span>
              </button>
            )}
            {hasVolMismatch && onAutoFixVolumes && (
              <button
                type="button"
                onClick={onAutoFixVolumes}
                className="inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-[#B8DEC9] bg-[#ECF8F3] px-3 text-[13px] font-semibold text-[#0D5C46] hover:bg-[#DFF3E9] transition-colors"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Aligner volumes (ha × t/ha)</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Inline correction banner when errors exist */}
      {editable && (stats.formatErrorCount > 0 || stats.errorRows > 0) && (
        <div className="flex items-start gap-2.5 rounded-xl border border-[#F5C6C6] bg-[#FEF2F2] px-4 py-2.5 text-[13.5px] text-[#991B1B]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" />
          <p>
            <strong className="font-semibold">
              {stats.formatErrorCount > 0
                ? `${stats.formatErrorCount} erreur(s) de format détectée(s)`
                : `${stats.errorRows} ligne(s) en erreur bloquante`}
            </strong>{' '}
            — cliquez directement sur une cellule surlignée en rouge pour corriger la valeur (par exemple remplacer un texte par un chiffre), ou supprimez la ligne.
          </p>
        </div>
      )}

      {/* NATIVE MOBILE VALIDATION CARDS (< 768px) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 xl:hidden">
        {visibleRowIndices.length === 0 ? (
          <div className="rounded-xl border border-[#E4E9E6] bg-white px-4 py-8 text-center text-[13.5px] text-[#728279]">
            Aucune ligne ne correspond à ce filtre.
          </div>
        ) : (
          visibleRowIndices.map((rowIdx) => {
            const row = rows[rowIdx];
            const rIss = issuesByRow.get(rowIdx) ?? [];
            const hasFormatErr = rIss.some((i) => i.kind === 'format');
            const hasErr = rIss.some((i) => i.severity === 'error');
            const isDupBatch = rIss.some(
              (i) => i.kind === 'duplicate_in_batch'
            );
            const isDupDb = rIss.some((i) => i.kind === 'duplicate_in_db');
            const isDup = isDupBatch || isDupDb;
            const hasWarn = rIss.some((i) => i.severity === 'warning');

            return (
              <div
                key={rowIdx}
                className={`rounded-xl border p-3.5 space-y-2.5 ${
                  hasErr
                    ? 'border-[#FECACA] bg-[#FFF9F9]'
                    : isDup
                      ? 'border-[#FDE68A] bg-[#FFFDF5]'
                      : 'border-[#E4E9E6] bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[12.5px] font-bold text-[#1A2620]">
                      Ligne #{rowIdx + 1}
                    </span>
                    {hasFormatErr ? (
                      <span className="rounded bg-[#FEE2E2] px-2 py-0.5 text-[11.5px] font-semibold text-[#B91C1C]">
                        Erreur format
                      </span>
                    ) : hasErr ? (
                      <span className="rounded bg-[#FEE2E2] px-2 py-0.5 text-[11.5px] font-semibold text-[#B91C1C]">
                        Erreur
                      </span>
                    ) : isDup ? (
                      <span className="rounded bg-[#FEF3C7] px-2 py-0.5 text-[11.5px] font-semibold text-[#B45309]">
                        Doublon
                      </span>
                    ) : hasWarn ? (
                      <span className="rounded bg-[#FEF3C7] px-2 py-0.5 text-[11.5px] font-semibold text-[#B45309]">
                        À vérifier
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded bg-[#ECF8F3] px-2 py-0.5 text-[11.5px] font-semibold text-[#0D5C46]">
                        <CheckCircle2 className="h-3 w-3" />
                        Conforme
                      </span>
                    )}
                  </div>

                  {editable && onRemoveRow && (
                    <button
                      type="button"
                      onClick={() => onRemoveRow(rowIdx)}
                      className="inline-flex h-7.5 items-center gap-1 rounded-lg border border-[#FECACA] bg-white px-2.5 text-[11.5px] font-semibold text-[#B91C1C]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Supprimer</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {columns.map((col) => {
                    const rawErrVal = rawCells?.[rowIdx]?.[col.key];
                    const displayVal =
                      rawErrVal !== undefined && rawErrVal !== ''
                        ? rawErrVal
                        : col.getValue(row);
                    const cellIssues = rIss.filter((i) => i.field === col.key);
                    const cellHasErr = cellIssues.some(
                      (i) => i.severity === 'error'
                    );
                    const isEditing =
                      editingCell?.rowIdx === rowIdx &&
                      editingCell?.fieldKey === col.key;

                    return (
                      <div
                        key={col.key}
                        className={`rounded-lg border p-2 ${
                          cellHasErr
                            ? 'border-[#FECACA] bg-[#FEF2F2]'
                            : 'border-[#EAEEEC] bg-[#FAFBFB]'
                        }`}
                      >
                        <p className="text-[11px] font-medium text-[#5F7067] truncate">
                          {col.label}
                        </p>
                        {editable && isEditing ? (
                          <input
                            type="text"
                            autoFocus
                            value={editingCell.draft}
                            onChange={(e) =>
                              setEditingCell({
                                ...editingCell,
                                draft: e.target.value,
                              })
                            }
                            onBlur={commitInlineEdit}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitInlineEdit();
                              if (e.key === 'Escape') setEditingCell(null);
                            }}
                            className="mt-1 h-7.5 w-full rounded border border-[#0D5C46] bg-white px-2 text-[12.5px] text-[#1A2620]"
                          />
                        ) : (
                          <button
                            type="button"
                            disabled={!editable}
                            onClick={() =>
                              editable &&
                              setEditingCell({
                                rowIdx,
                                fieldKey: col.key,
                                draft: displayVal,
                              })
                            }
                            className={`mt-0.5 w-full text-left text-[12.5px] font-semibold truncate ${
                              cellHasErr ? 'text-[#B91C1C]' : 'text-[#1A2620]'
                            }`}
                          >
                            {displayVal || '—'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Full-Column Framed Data Grid (Desktop >= 1280px) */}
      <div className="hidden xl:block overflow-x-auto rounded-xl border border-[#DCE3E8] dark:border-[#24302A] bg-white dark:bg-[#18201C] crm-scroll">
        <table className="w-full min-w-[860px] border-collapse text-left">
          <thead className="bg-[#F7F8F7]">
            <tr className="border-b border-[#E4E9E6] text-[13.5px] font-semibold text-[#56665E]">
              <th className="sticky left-0 z-10 w-12 border-r border-[#EEF1EF] bg-[#F7F8F7] px-3 py-3 text-center">
                #
              </th>
              <th className="whitespace-nowrap border-r border-[#EEF1EF] px-4 py-3">
                Diagnostic
              </th>
              {columns.map((col) => (
                <th
                  key={col.key}
                  className="whitespace-nowrap border-r border-[#EEF1EF] px-4 py-3 last:border-r-0"
                >
                  {col.label}
                </th>
              ))}
              {editable && onRemoveRow && (
                <th className="sticky right-0 z-10 w-16 border-l border-[#EEF1EF] bg-[#F7F8F7] px-3 py-3 text-center">
                  Suppr.
                </th>
              )}
            </tr>
          </thead>

          <tbody className="divide-y divide-[#EEF1EF] text-[14px]">
            {visibleRowIndices.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length + (editable && onRemoveRow ? 3 : 2)}
                  className="px-4 py-8 text-center text-[14px] text-[#728279]"
                >
                  Aucune ligne ne correspond à ce filtre.
                </td>
              </tr>
            ) : (
              visibleRowIndices.map((rowIdx) => {
                const row = rows[rowIdx];
                const rIss = issuesByRow.get(rowIdx) ?? [];
                const hasFormatErr = rIss.some((i) => i.kind === 'format');
                const hasErr = rIss.some((i) => i.severity === 'error');
                const isDupBatch = rIss.some(
                  (i) => i.kind === 'duplicate_in_batch'
                );
                const isDupDb = rIss.some((i) => i.kind === 'duplicate_in_db');
                const isDup = isDupBatch || isDupDb;
                const hasWarn = rIss.some((i) => i.severity === 'warning');

                const rowBg = hasErr
                  ? 'bg-[#FFF9F9]'
                  : isDup
                    ? 'bg-[#FFFDF5]'
                    : 'bg-white hover:bg-[#F9FBFA]';

                return (
                  <tr key={rowIdx} className={`transition-colors ${rowBg}`}>
                    <td
                      className={`sticky left-0 z-10 border-r border-[#EEF1EF] px-3 py-2.5 text-center font-mono text-[13px] font-medium text-[#728279] tabular-nums ${
                        hasErr
                          ? 'bg-[#FFF9F9]'
                          : isDup
                            ? 'bg-[#FFFDF5]'
                            : 'bg-white'
                      }`}
                    >
                      {rowIdx + 1}
                    </td>

                    <td className="whitespace-nowrap border-r border-[#EEF1EF] px-4 py-2.5">
                      {hasFormatErr ? (
                        <span className="inline-flex items-center rounded-md bg-[#FEE2E2] px-2 py-0.5 text-[12.5px] font-semibold text-[#B91C1C]">
                          Erreur format
                        </span>
                      ) : hasErr ? (
                        <span className="inline-flex items-center rounded-md bg-[#FEE2E2] px-2 py-0.5 text-[12.5px] font-semibold text-[#B91C1C]">
                          Erreur
                        </span>
                      ) : isDupBatch ? (
                        <span className="inline-flex items-center rounded-md bg-[#FEF3C7] px-2 py-0.5 text-[12.5px] font-semibold text-[#B45309]">
                          Doublon fichier
                        </span>
                      ) : isDupDb ? (
                        <span className="inline-flex items-center rounded-md bg-[#FEF3C7] px-2 py-0.5 text-[12.5px] font-semibold text-[#B45309]">
                          Déjà en base
                        </span>
                      ) : hasWarn ? (
                        <span className="inline-flex items-center rounded-md bg-[#FEF3C7] px-2 py-0.5 text-[12.5px] font-semibold text-[#B45309]">
                          À vérifier
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-md bg-[#ECF8F3] px-2 py-0.5 text-[12.5px] font-semibold text-[#0D5C46]">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Conforme
                        </span>
                      )}
                    </td>

                    {columns.map((col) => {
                      const rawErrVal = rawCells?.[rowIdx]?.[col.key];
                      const displayVal =
                        rawErrVal !== undefined && rawErrVal !== ''
                          ? rawErrVal
                          : col.getValue(row);
                      const cellIssues = rIss.filter(
                        (i) => i.field === col.key
                      );
                      const cellHasErr = cellIssues.some(
                        (i) => i.severity === 'error'
                      );
                      const cellHasFormat = cellIssues.some(
                        (i) => i.kind === 'format'
                      );
                      const cellHasWarn = cellIssues.some(
                        (i) => i.severity === 'warning'
                      );
                      const isEditing =
                        editingCell?.rowIdx === rowIdx &&
                        editingCell?.fieldKey === col.key;

                      const isNumericCol =
                        col.type === 'number' || col.type === 'integer';

                      return (
                        <td
                          key={col.key}
                          title={
                            cellIssues.length > 0
                              ? cellIssues.map((ci) => ci.message).join(' | ')
                              : editable
                                ? 'Cliquer pour modifier'
                                : undefined
                          }
                          className={`max-w-[260px] border-r border-[#EEF1EF] px-3 py-2 align-top last:border-r-0 ${
                            cellHasErr
                              ? 'bg-[#FEE2E2]/65'
                              : cellHasWarn
                                ? 'bg-[#FEF3C7]/55'
                                : ''
                          }`}
                        >
                          {isEditing ? (
                            <input
                              type="text"
                              autoFocus
                              value={editingCell.draft}
                              onChange={(e) =>
                                setEditingCell({
                                  ...editingCell,
                                  draft: e.target.value,
                                })
                              }
                              onBlur={commitInlineEdit}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  commitInlineEdit();
                                }
                                if (e.key === 'Escape') {
                                  setEditingCell(null);
                                }
                              }}
                              className="h-8 w-full min-w-[96px] rounded-md border border-[#0D5C46] bg-white px-2.5 text-[13.5px] text-[#1A2620] focus:outline-none"
                            />
                          ) : editable && onUpdateCell ? (
                            <button
                              type="button"
                              onClick={() =>
                                setEditingCell({
                                  rowIdx,
                                  fieldKey: col.key,
                                  draft: displayVal,
                                })
                              }
                              className={`group flex w-full flex-col rounded-md px-1.5 py-0.5 text-left transition-colors hover:bg-black/5 ${
                                isNumericCol ? 'font-mono tabular-nums' : ''
                              }`}
                            >
                              <span className="flex items-center justify-between gap-2">
                                <span
                                  className={`truncate ${
                                    cellHasErr
                                      ? 'font-semibold text-[#B91C1C]'
                                      : displayVal
                                        ? 'text-[#1A2620]'
                                        : 'text-[#84948B]'
                                  }`}
                                >
                                  {displayVal || '—'}
                                </span>
                                <Pencil className="h-3.5 w-3.5 shrink-0 text-[#84948B] opacity-0 group-hover:opacity-100" />
                              </span>
                              {cellHasFormat && (
                                <span className="mt-0.5 font-sans text-[11.5px] font-medium text-[#B91C1C]">
                                  {col.type === 'date'
                                    ? 'Date invalide'
                                    : 'Texte au lieu d’un nombre'}
                                </span>
                              )}
                            </button>
                          ) : (
                            <div
                              className={`px-1.5 py-0.5 ${
                                isNumericCol ? 'font-mono tabular-nums' : ''
                              }`}
                            >
                              <span
                                className={
                                  cellHasErr
                                    ? 'font-semibold text-[#B91C1C]'
                                    : displayVal
                                      ? 'text-[#1A2620]'
                                      : 'text-[#84948B]'
                                }
                              >
                                {displayVal || '—'}
                              </span>
                              {cellHasFormat && (
                                <p className="mt-0.5 font-sans text-[11.5px] font-medium text-[#B91C1C]">
                                  {col.type === 'date'
                                    ? 'Date invalide'
                                    : 'Texte au lieu d’un nombre'}
                                </p>
                              )}
                            </div>
                          )}
                        </td>
                      );
                    })}

                    {editable && onRemoveRow && (
                      <td
                        className={`sticky right-0 z-10 border-l border-[#EEF1EF] px-2 py-2 text-center ${
                          hasErr
                            ? 'bg-[#FFF9F9]'
                            : isDup
                              ? 'bg-[#FFFDF5]'
                              : 'bg-white'
                        }`}
                      >
                        <button
                          type="button"
                          title="Supprimer cette ligne"
                          aria-label={`Supprimer la ligne ${rowIdx + 1}`}
                          onClick={() => onRemoveRow(rowIdx)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#728279] hover:bg-[#FEE2E2] hover:text-[#B91C1C] transition-colors"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Detailed Anomaly Report Below Table */}
      {issues.length > 0 && (
        <div className="rounded-xl border border-[#E4E9E6] bg-white px-4 py-3.5 space-y-2">
          <p className="font-display text-[13.5px] font-semibold text-[#1A2620]">
            Détail des contrôles détectés ({issues.length})
          </p>
          <div className="max-h-[200px] overflow-y-auto crm-scroll space-y-1.5 pr-1">
            {issues.map((iss, i) => (
              <div
                key={i}
                className={`flex items-start gap-2.5 text-[13px] ${
                  iss.severity === 'error'
                    ? 'text-[#B91C1C] font-medium'
                    : 'text-[#92400E]'
                }`}
              >
                <span className="mt-0.5 shrink-0 font-mono text-[12px] font-semibold tabular-nums">
                  Ligne {iss.rowIndex + 1}
                </span>
                <span className="shrink-0 rounded-md bg-black/5 px-2 py-0.5 text-[11.5px] font-semibold">
                  {iss.kind === 'format'
                    ? 'Format'
                    : iss.kind === 'duplicate_in_batch' ||
                        iss.kind === 'duplicate_in_db'
                      ? 'Doublon'
                      : iss.kind === 'missing'
                        ? 'Requis'
                        : iss.kind === 'referential'
                          ? 'Liste'
                          : 'Cohérence'}
                </span>
                <span className="flex-1 leading-snug">{iss.message}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
