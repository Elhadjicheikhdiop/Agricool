import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Search } from 'lucide-react';
import { isAutoCalculatedField, KoboDetailedColumn } from '../../utils/xlsformEngine';

interface ParentQuestionGroup {
  key: string;
  label: string;
  cols: KoboDetailedColumn[];
  isMultiOption: boolean;
}

interface SectionGroup {
  sectionTitle: string;
  questions: ParentQuestionGroup[];
  allCols: KoboDetailedColumn[];
}

export interface KoboColumnSelectorListProps {
  allCols: KoboDetailedColumn[];
  /** Set of currently CHECKED (included) column names */
  selectedSet: Set<string>;
  onChangeSelected: (nextSelected: Set<string>) => void;
  /** Optional metadata checkboxes shown at top */
  metaToggle?: {
    showCode: boolean;
    showDate: boolean;
    onChangeCode: (checked: boolean) => void;
    onChangeDate: (checked: boolean) => void;
  };
  /** Optional max height class for scrolling */
  maxHeightCls?: string;
}

export const KoboColumnSelectorList: React.FC<KoboColumnSelectorListProps> = ({
  allCols,
  selectedSet,
  onChangeSelected,
  metaToggle,
  maxHeightCls = 'max-h-80',
}) => {
  const [search, setSearch] = useState('');
  const [collapsedSections, setCollapsedSections] = useState<
    Record<string, boolean>
  >({});
  const [collapsedParents, setCollapsedParents] = useState<
    Record<string, boolean>
  >({});

  const sections = useMemo<SectionGroup[]>(() => {
    const q = search.trim().toLowerCase();
    const filtered = q
      ? allCols.filter(
          (c) =>
            c.label.toLowerCase().includes(q) ||
            c.name.toLowerCase().includes(q) ||
            (c.groupPath ?? '').toLowerCase().includes(q) ||
            (c.parentLabel ?? '').toLowerCase().includes(q) ||
            (c.subLabel ?? '').toLowerCase().includes(q)
        )
      : allCols;

    const secList: SectionGroup[] = [];
    const secMap = new Map<string, SectionGroup>();

    for (const col of filtered) {
      const secTitle = col.groupPath || 'Questions générales';
      let sec = secMap.get(secTitle);
      if (!sec) {
        sec = { sectionTitle: secTitle, questions: [], allCols: [] };
        secMap.set(secTitle, sec);
        secList.push(sec);
      }
      sec.allCols.push(col);

      const isDetachedGroup = Boolean(col.parentLabel && col.subLabel);
      const pKey = isDetachedGroup
        ? `${secTitle}::${col.repeatName ?? ''}::${col.repeatIndex ?? ''}::${col.sourceFieldName}`
        : col.name;

      let pg = sec.questions.find((g) => g.key === pKey);
      if (!pg) {
        pg = {
          key: pKey,
          label: isDetachedGroup ? col.parentLabel! : col.label,
          cols: [],
          isMultiOption: isDetachedGroup,
        };
        sec.questions.push(pg);
      }
      pg.cols.push(col);
    }

    return secList;
  }, [allCols, search]);

  const toggleColNames = (names: string[], checked: boolean) => {
    const next = new Set(selectedSet);
    for (const n of names) {
      if (checked) next.add(n);
      else next.delete(n);
    }
    onChangeSelected(next);
  };

  const applyPreset = (
    preset: 'all' | 'none' | 'numeric' | 'multi_rank' | 'choices'
  ) => {
    if (preset === 'all') {
      onChangeSelected(new Set(allCols.map((c) => c.name)));
      return;
    }
    if (preset === 'none') {
      onChangeSelected(new Set());
      return;
    }
    if (preset === 'numeric') {
      onChangeSelected(
        new Set(
          allCols
            .filter(
              (c) =>
                c.type === 'integer' ||
                c.type === 'decimal' ||
                c.type === 'range' ||
                c.type === 'rating' ||
                c.type === 'calculate' ||
                Boolean(c.field && isAutoCalculatedField(c.field))
            )
            .map((c) => c.name)
        )
      );
      return;
    }
    if (preset === 'multi_rank') {
      onChangeSelected(
        new Set(
          allCols
            .filter(
              (c) =>
                c.detachedKind === 'select_multiple_option' ||
                c.detachedKind === 'rank_option'
            )
            .map((c) => c.name)
        )
      );
      return;
    }
    if (preset === 'choices') {
      onChangeSelected(
        new Set(
          allCols
            .filter(
              (c) =>
                c.type === 'select_one' ||
                c.type === 'select_one_from_file' ||
                c.detachedKind === 'select_multiple_option' ||
                c.detachedKind === 'rank_option' ||
                c.type === 'boolean' ||
                c.type === 'acknowledge'
            )
            .map((c) => c.name)
        )
      );
    }
  };

  return (
    <div className="space-y-2.5">
      {/* Search + Quick Presets */}
      <div className="space-y-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#7B8B99]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher un bloc, une question ou une option…"
            className="h-8 w-full rounded-md border border-[#D2DBE2] bg-white pl-8 pr-2.5 text-[12.5px] text-[#253240] placeholder:text-[#8E9CA8] focus:border-[#156598] focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
          <button
            type="button"
            onClick={() => applyPreset('all')}
            className="rounded border border-[#D4DDE4] bg-[#F7F9FB] px-2 py-0.5 font-semibold text-[#156598] hover:bg-[#EAF4FB]"
          >
            Tout cocher
          </button>
          <button
            type="button"
            onClick={() => applyPreset('none')}
            className="rounded border border-[#D4DDE4] bg-[#F7F9FB] px-2 py-0.5 font-semibold text-[#5E6E7D] hover:bg-[#EEF2F6]"
          >
            Tout décocher
          </button>
          <button
            type="button"
            onClick={() => applyPreset('multi_rank')}
            className="rounded border border-[#D4DDE4] bg-[#F7F9FB] px-2 py-0.5 font-semibold text-[#0D5C46] hover:bg-[#ECF8F3]"
          >
            Multiples & Rangs
          </button>
          <button
            type="button"
            onClick={() => applyPreset('numeric')}
            className="rounded border border-[#D4DDE4] bg-[#F7F9FB] px-2 py-0.5 font-semibold text-[#0D5C46] hover:bg-[#ECF8F3]"
          >
            Numériques & Calculs
          </button>
          <button
            type="button"
            onClick={() => applyPreset('choices')}
            className="rounded border border-[#D4DDE4] bg-[#F7F9FB] px-2 py-0.5 font-semibold text-[#475666] hover:bg-[#EEF2F6]"
          >
            Choix & Catégories
          </button>
        </div>
      </div>

      {/* Scrollable 3-Level Hierarchy */}
      <div
        className={`${maxHeightCls} overflow-y-auto crm-scroll rounded-lg border border-[#E2E8ED] bg-white divide-y divide-[#EDF1F5] text-[12.5px]`}
      >
        {metaToggle && (
          <div className="bg-[#F9FBFD] p-2 space-y-1">
            <span className="block px-1.5 text-[10.5px] font-bold uppercase tracking-wider text-[#6F7E8D]">
              Colonnes système
            </span>
            <label className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 hover:bg-[#EEF4F8]">
              <input
                type="checkbox"
                checked={metaToggle.showCode}
                onChange={(e) => metaToggle.onChangeCode(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#156598]"
              />
              <span className="font-medium text-[#253240]">
                Code & Nom de la fiche
              </span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 hover:bg-[#EEF4F8]">
              <input
                type="checkbox"
                checked={metaToggle.showDate}
                onChange={(e) => metaToggle.onChangeDate(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#156598]"
              />
              <span className="font-medium text-[#253240]">Date d’envoi</span>
            </label>
          </div>
        )}

        {sections.length === 0 ? (
          <div className="px-4 py-6 text-center text-[12.5px] text-[#6F7E8D]">
            Aucune colonne ne correspond à votre recherche.
          </div>
        ) : (
          sections.map((sec) => {
            const secNames = sec.allCols.map((c) => c.name);
            const checkedInSec = secNames.filter((n) => selectedSet.has(n)).length;
            const allSecChecked =
              checkedInSec > 0 && checkedInSec === secNames.length;
            const someSecChecked =
              checkedInSec > 0 && checkedInSec < secNames.length;
            const isSecCollapsed = Boolean(collapsedSections[sec.sectionTitle]);

            return (
              <div key={sec.sectionTitle} className="p-1.5">
                {/* Level 1: Section / Block */}
                <div className="flex items-center gap-1.5 rounded-md bg-[#F5F8FA] px-2 py-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setCollapsedSections((p) => ({
                        ...p,
                        [sec.sectionTitle]: !p[sec.sectionTitle],
                      }))
                    }
                    className="text-[#5E6E7D] hover:text-[#1D2834]"
                    aria-label={isSecCollapsed ? 'Déplier' : 'Replier'}
                  >
                    {isSecCollapsed ? (
                      <ChevronRight className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <label className="flex flex-1 cursor-pointer items-center justify-between gap-2 min-w-0">
                    <span className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={allSecChecked}
                        ref={(el) => {
                          if (el) el.indeterminate = someSecChecked;
                        }}
                        onChange={(e) =>
                          toggleColNames(secNames, e.target.checked)
                        }
                        className="h-3.5 w-3.5 shrink-0 accent-[#0D5C46]"
                      />
                      <span className="truncate text-[11.5px] font-bold uppercase tracking-wide text-[#344250]">
                        {sec.sectionTitle}
                      </span>
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-[#6F7E8D] tabular-nums">
                      {checkedInSec}/{secNames.length}
                    </span>
                  </label>
                </div>

                {/* Level 2 & 3: Parent Questions & Detached Options */}
                {!isSecCollapsed && (
                  <div className="mt-1 space-y-0.5 pl-2">
                    {sec.questions.map((pg) => {
                      if (!pg.isMultiOption || pg.cols.length === 1) {
                        const col = pg.cols[0];
                        return (
                          <label
                            key={col.name}
                            className="flex cursor-pointer items-start gap-2 rounded px-2 py-1 hover:bg-[#F4F7FA]"
                          >
                            <input
                              type="checkbox"
                              checked={selectedSet.has(col.name)}
                              onChange={(e) =>
                                toggleColNames([col.name], e.target.checked)
                              }
                              className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[#156598]"
                            />
                            <span className="min-w-0 leading-snug text-[#253240]">
                              <span className="block truncate">{col.label}</span>
                            </span>
                          </label>
                        );
                      }

                      // Multi-option parent (select_multiple, rank, geopoint, etc.)
                      const pNames = pg.cols.map((c) => c.name);
                      const checkedInParent = pNames.filter((n) =>
                        selectedSet.has(n)
                      ).length;
                      const allPChecked =
                        checkedInParent > 0 && checkedInParent === pNames.length;
                      const somePChecked =
                        checkedInParent > 0 && checkedInParent < pNames.length;
                      const isPCollapsed = Boolean(collapsedParents[pg.key]);

                      return (
                        <div key={pg.key} className="rounded py-0.5">
                          <div className="flex items-center gap-1 rounded px-1.5 py-1 hover:bg-[#F4F7FA]">
                            <button
                              type="button"
                              onClick={() =>
                                setCollapsedParents((p) => ({
                                  ...p,
                                  [pg.key]: !p[pg.key],
                                }))
                              }
                              className="text-[#6F7E8D] hover:text-[#253240]"
                              aria-label={isPCollapsed ? 'Déplier' : 'Replier'}
                            >
                              {isPCollapsed ? (
                                <ChevronRight className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronDown className="h-3.5 w-3.5" />
                              )}
                            </button>
                            <label className="flex flex-1 cursor-pointer items-center justify-between gap-2 min-w-0">
                              <span className="flex items-center gap-2 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={allPChecked}
                                  ref={(el) => {
                                    if (el) el.indeterminate = somePChecked;
                                  }}
                                  onChange={(e) =>
                                    toggleColNames(pNames, e.target.checked)
                                  }
                                  className="h-3.5 w-3.5 shrink-0 accent-[#156598]"
                                />
                                <span className="truncate font-semibold text-[#253240]">
                                  {pg.label}
                                </span>
                              </span>
                              <span className="shrink-0 font-mono text-[10.5px] text-[#6F7E8D] tabular-nums">
                                {checkedInParent}/{pNames.length}
                              </span>
                            </label>
                          </div>

                          {!isPCollapsed && (
                            <div className="ml-6 mt-0.5 space-y-0.5 border-l border-[#E2E8ED] pl-2.5">
                              {pg.cols.map((subCol) => (
                                <label
                                  key={subCol.name}
                                  className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-0.5 hover:bg-[#F4F7FA]"
                                >
                                  <input
                                    type="checkbox"
                                    checked={selectedSet.has(subCol.name)}
                                    onChange={(e) =>
                                      toggleColNames(
                                        [subCol.name],
                                        e.target.checked
                                      )
                                    }
                                    className="h-3.5 w-3.5 shrink-0 accent-[#156598]"
                                  />
                                  <span className="truncate text-[12px] text-[#3C4B59]">
                                    {subCol.subLabel ?? subCol.label}
                                  </span>
                                </label>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
