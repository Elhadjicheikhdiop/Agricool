import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  History,
  MapPin,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  AlerteRecord,
  DatabaseState,
  DetailFocusContext,
  TableKey,
} from '../../types/database';
import {
  CompletenessItem,
  computeCompletenessReport,
  getRecentJournalEntries,
  parseIsoDay,
  getYesterdayStart,
  resolveRecordZone,
} from '../../utils/dataIntegrity';
import { TABLE_META } from '../../utils/tableConfig';

/* ============================================================================
 * 1. COMPLETENESS DRAWER (À compléter — exact checklist + direct zone jump)
 * ========================================================================== */
interface CompletenessDrawerProps {
  open: boolean;
  db: DatabaseState;
  onClose: () => void;
  onOpenRecord: (
    table: TableKey,
    recordId: string,
    focus?: DetailFocusContext
  ) => void;
  onCreateForSite: (table: TableKey, siteId?: string) => void;
  onOpenTable: (table: TableKey) => void;
  onOpenSettings: () => void;
}

export const CompletenessDrawer: React.FC<CompletenessDrawerProps> = ({
  open,
  db,
  onClose,
  onOpenRecord,
  onCreateForSite,
  onOpenTable,
  onOpenSettings,
}) => {
  const report = useMemo(() => computeCompletenessReport(db), [db]);
  const [statusFilter, setStatusFilter] = useState<'missing' | 'complete' | 'all'>('missing');
  const [zoneFilter, setZoneFilter] = useState<string>('ALL');

  useEffect(() => {
    if (open) {
      setStatusFilter(report.missingCount > 0 ? 'missing' : 'all');
      setZoneFilter('ALL');
    }
  }, [open, report.missingCount]);

  const zones = useMemo(() => {
    const names = Array.from(new Set(report.items.map((i) => i.zoneName)));
    return names;
  }, [report.items]);

  const filteredItems = useMemo(() => {
    return report.items.filter((item) => {
      if (statusFilter === 'missing' && item.status !== 'missing') return false;
      if (statusFilter === 'complete' && item.status !== 'complete') return false;
      if (zoneFilter !== 'ALL' && item.zoneName !== zoneFilter) return false;
      return true;
    });
  }, [report.items, statusFilter, zoneFilter]);

  if (!open) return null;

  const handleAction = (item: CompletenessItem) => {
    if (item.module === 'dictionnaire') {
      onClose();
      onOpenSettings();
      return;
    }

    if (item.actionKind === 'create_record') {
      onClose();
      onCreateForSite(item.module, item.siteId);
      return;
    }

    if (item.actionKind === 'open_record' && item.recordId) {
      onClose();
      onOpenRecord(item.module, item.recordId, {
        source: 'completeness',
        title: item.title,
        detail: item.reason,
        zoneName: item.zoneName,
        field: item.focusField,
        tab: item.focusTab,
      });
      return;
    }

    onClose();
    onOpenTable(item.module);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/35"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-label="Détail de la complétude et zones à compléter"
        className="relative z-10 flex h-full w-full max-w-[500px] flex-col bg-white shadow-2xl border-l border-[#DCE3DF]"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#E5EAE7] px-5 py-4">
          <div className="flex items-start gap-2.5 min-w-0">
            <ClipboardCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#1D4ED8]" />
            <div className="min-w-0">
              <h2 className="font-display text-[17px] font-bold text-[#1A2620]">
                Complétude · {report.pct} %
              </h2>
              <p className="mt-0.5 text-[12.5px] text-[#64756C] tabular-nums">
                {report.filled} sur {report.total} critères renseignés
                {report.missingCount > 0
                  ? ` · ${report.missingCount} à compléter`
                  : ' · Base complète'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le panneau de complétude"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#5F7067] hover:bg-[#F3F5F4] hover:text-[#1A2620]"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Progress Bar + Filters */}
        <div className="space-y-3 border-b border-[#EDF1EE] bg-[#F8FAF9] px-5 py-3">
          <div className="h-2 w-full overflow-hidden rounded-full bg-[#E3EBF5]">
            <div
              className="h-full rounded-full bg-[#1D4ED8] transition-[width] duration-300"
              style={{ width: `${report.pct}%` }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-lg border border-[#DCE3DF] bg-white p-0.5 text-[12.5px] font-semibold">
              {(
                [
                  ['missing', `À compléter (${report.missingCount})`],
                  ['complete', `Complets (${report.filled})`],
                  ['all', `Tout (${report.total})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStatusFilter(key)}
                  className={`rounded-md px-2.5 py-1 transition-colors whitespace-nowrap ${
                    statusFilter === key
                      ? 'bg-[#1A2620] text-white'
                      : 'text-[#5F7067] hover:text-[#1A2620]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <select
              aria-label="Filtrer par zone"
              value={zoneFilter}
              onChange={(e) => setZoneFilter(e.target.value)}
              className="h-8 rounded-lg border border-[#CBD4CF] bg-white px-2.5 text-[12.5px] font-medium text-[#1A2620] focus:border-[#1D4ED8] focus:outline-none"
            >
              <option value="ALL">Toutes les zones</option>
              {zones.map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Checklist Items */}
        <div className="flex-1 overflow-y-auto divide-y divide-[#EEF1EF] crm-scroll">
          {filteredItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <CheckCircle2 className="h-9 w-9 text-[#0D5C46]" />
              <p className="mt-3 font-display text-[16px] font-semibold text-[#1A2620]">
                {statusFilter === 'missing'
                  ? 'Rien à compléter ici'
                  : 'Aucun élément trouvé'}
              </p>
              <p className="mt-1 text-[13.5px] text-[#64756C]">
                {statusFilter === 'missing'
                  ? 'Tous les critères de cette zone sont déjà renseignés.'
                  : 'Essayez un autre filtre de zone.'}
              </p>
            </div>
          ) : (
            filteredItems.map((item) => {
              const isMissing = item.status === 'missing';
              return (
                <div
                  key={item.id}
                  className="px-5 py-4 space-y-2 hover:bg-[#FAFBFD] transition-colors"
                >
                  {/* Zone + Module metadata */}
                  <div className="flex items-center justify-between gap-2 text-[12.5px]">
                    <div className="flex items-center gap-1.5 min-w-0 text-[#4D5E55]">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-[#1D4ED8]" />
                      <span className="font-semibold text-[#1A2620] truncate">
                        {item.zoneName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{item.moduleLabel}</span>
                    </div>
                    <span
                      className={`shrink-0 text-[12px] font-semibold ${
                        isMissing ? 'text-[#B45309]' : 'text-[#0D5C46]'
                      }`}
                    >
                      {isMissing ? 'À compléter' : 'Complet'}
                    </span>
                  </div>

                  <div>
                    <p className="text-[14px] font-semibold text-[#1A2620]">
                      {item.title}
                    </p>
                    <p className="mt-0.5 text-[13.5px] leading-snug text-[#55665D]">
                      {item.reason}
                    </p>
                  </div>

                  <div className="flex items-center justify-end pt-1">
                    <button
                      type="button"
                      onClick={() => handleAction(item)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${
                        isMissing
                          ? 'bg-[#1D4ED8] text-white hover:bg-[#173A99]'
                          : 'border border-[#DCE3DF] bg-white text-[#1A2620] hover:border-[#0D5C46] hover:text-[#0D5C46]'
                      }`}
                    >
                      {item.actionKind === 'create_record' && isMissing ? (
                        <>
                          <Plus className="h-3.5 w-3.5" />
                          <span>Compléter sur {item.zoneName}</span>
                        </>
                      ) : (
                        <>
                          <span>
                            {isMissing
                              ? 'Ouvrir la zone concernée'
                              : 'Consulter la zone'}
                          </span>
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
};

/* ============================================================================
 * 2. VERIFICATION DRAWER (À vérifier — exact zone, record & field highlight)
 * ========================================================================== */
interface VerificationDrawerProps {
  open: boolean;
  db: DatabaseState;
  onClose: () => void;
  onScanAlerts: () => void;
  onUpdateAlertStatus: (alertId: string, etat: AlerteRecord['etat']) => void;
  onOpenRecord: (
    table: TableKey,
    recordId: string,
    focus?: DetailFocusContext
  ) => void;
}

function inferAlertFocusField(a: AlerteRecord): string | undefined {
  if (a.field) return a.field;
  if (a.table === 'productions' && a.type === 'Cohérence') return 'volume';
  if (a.table === 'pertes') return 'taux';
  if (a.table === 'organisations') return 'femmes';
  if (a.table === 'sites' && a.message.toLowerCase().includes('électri')) {
    return 'electricite';
  }
  return undefined;
}

export const VerificationDrawer: React.FC<VerificationDrawerProps> = ({
  open,
  db,
  onClose,
  onScanAlerts,
  onUpdateAlertStatus,
  onOpenRecord,
}) => {
  const [filter, setFilter] = useState<'active' | 'all' | 'resolved'>('active');
  const [zoneFilter, setZoneFilter] = useState<string>('ALL');

  const enriched = useMemo(() => {
    return db.alertes.map((a) => ({
      alert: a,
      resolved: resolveRecordZone(db, a.table, a.record_id, a.ligne, a.site_id),
    }));
  }, [db]);

  const zones = useMemo(
    () => Array.from(new Set(enriched.map((e) => e.resolved.zoneName))),
    [enriched]
  );

  const items = useMemo(() => {
    return enriched.filter(({ alert: a, resolved }) => {
      if (filter === 'active' && a.etat === 'Résolue') return false;
      if (filter === 'resolved' && a.etat !== 'Résolue') return false;
      if (zoneFilter !== 'ALL' && resolved.zoneName !== zoneFilter) return false;
      return true;
    });
  }, [enriched, filter, zoneFilter]);

  const activeCount = useMemo(
    () => db.alertes.filter((a) => a.etat !== 'Résolue').length,
    [db.alertes]
  );

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/35"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-label="Valeurs à vérifier"
        className="relative z-10 flex h-full w-full max-w-[500px] flex-col bg-white shadow-2xl border-l border-[#DCE3DF]"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E5EAE7] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-5 w-5 text-[#B45309]" />
            <div>
              <h2 className="font-display text-[17px] font-bold text-[#1A2620]">
                À vérifier ({activeCount})
              </h2>
              <p className="text-[12.5px] text-[#64756C]">
                Cliquez sur une ligne pour ouvrir la zone et corriger la valeur
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le panneau"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#5F7067] hover:bg-[#F3F5F4] hover:text-[#1A2620]"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Filter & Scan Toolbar */}
        <div className="space-y-2.5 border-b border-[#EDF1EE] bg-[#F8FAF9] px-5 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-lg border border-[#DCE3DF] bg-white p-0.5 text-[12.5px] font-semibold">
              {(
                [
                  ['active', `En attente (${activeCount})`],
                  ['resolved', 'Vérifiées'],
                  ['all', 'Toutes'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  className={`rounded-md px-2.5 py-1 transition-colors whitespace-nowrap ${
                    filter === key
                      ? 'bg-[#1A2620] text-white'
                      : 'text-[#5F7067] hover:text-[#1A2620]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onScanAlerts}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD4CF] bg-white px-3 py-1.5 text-[12.5px] font-semibold text-[#1A2620] hover:border-[#0D5C46] hover:text-[#0D5C46]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Contrôler</span>
            </button>
          </div>

          {zones.length > 1 && (
            <div className="flex items-center gap-2">
              <span className="text-[12px] font-medium text-[#64756C]">
                Zone :
              </span>
              <select
                aria-label="Filtrer les alertes par zone"
                value={zoneFilter}
                onChange={(e) => setZoneFilter(e.target.value)}
                className="h-8 rounded-lg border border-[#CBD4CF] bg-white px-2.5 text-[12.5px] font-medium text-[#1A2620] focus:border-[#0D5C46] focus:outline-none"
              >
                <option value="ALL">Toutes les zones</option>
                {zones.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto divide-y divide-[#EEF1EF] crm-scroll">
          {items.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <CheckCircle2 className="h-9 w-9 text-[#0D5C46]" />
              <p className="mt-3 font-display text-[16px] font-semibold text-[#1A2620]">
                Rien à signaler
              </p>
              <p className="mt-1 text-[13.5px] text-[#64756C]">
                Aucune valeur en attente dans cette catégorie.
              </p>
            </div>
          ) : (
            items.map(({ alert: a, resolved }) => {
              const target = resolved.navTarget;
              const isResolved = a.etat === 'Résolue';
              const focusField = inferAlertFocusField(a);

              return (
                <div
                  key={a.id}
                  className="px-5 py-4 space-y-2.5 hover:bg-[#FAFBFD] transition-colors"
                >
                  {/* Zone / Site + Date */}
                  <div className="flex items-center justify-between gap-2 text-[12.5px]">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-[#B45309]" />
                      <span className="font-semibold text-[#1A2620] truncate">
                        {resolved.zoneName}
                      </span>
                      <span className="text-[#8FA096]" aria-hidden="true">·</span>
                      <span className="text-[#5F7067] truncate">
                        {TABLE_META[a.table]?.label ?? a.table}
                      </span>
                    </div>
                    <span className="shrink-0 font-mono text-[12px] text-[#7A8B82] tabular-nums">
                      {a.date}
                    </span>
                  </div>

                  {/* Type + Fiche */}
                  <div className="text-[12.5px] text-[#5F7067]">
                    <span
                      className={`font-semibold ${
                        a.severite === 'Critique'
                          ? 'text-[#C81E1E]'
                          : a.etat === 'En cours'
                          ? 'text-[#B45309]'
                          : 'text-[#1A2620]'
                      }`}
                    >
                      {a.type} ({a.severite})
                    </span>
                    <span aria-hidden="true"> · </span>
                    <span className="font-medium text-[#1A2620]">
                      {resolved.recordTitle}
                    </span>
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono text-[12px]">{a.ligne}</span>
                  </div>

                  <p className="text-[14px] leading-snug text-[#1A2620]">
                    {a.message}
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-1.5">
                      {!isResolved ? (
                        <>
                          {a.etat !== 'En cours' && (
                            <button
                              type="button"
                              onClick={() => onUpdateAlertStatus(a.id, 'En cours')}
                              className="rounded-lg border border-[#DCE3DF] bg-white px-2.5 py-1 text-[12.5px] font-semibold text-[#B45309] hover:bg-[#FFFBEB]"
                            >
                              En cours
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onUpdateAlertStatus(a.id, 'Résolue')}
                            className="rounded-lg bg-[#0D5C46] px-2.5 py-1 text-[12.5px] font-semibold text-white hover:bg-[#0A4A38]"
                          >
                            Marquer vérifiée
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onUpdateAlertStatus(a.id, 'Ouverte')}
                          className="rounded-lg border border-[#DCE3DF] bg-white px-2.5 py-1 text-[12.5px] font-medium text-[#5F7067] hover:text-[#1A2620]"
                        >
                          Rouvrir
                        </button>
                      )}
                    </div>

                    {target && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenRecord(target.table, target.id, {
                            source: 'verification',
                            title: `À vérifier · ${a.type} (${a.ligne})`,
                            detail: a.message,
                            zoneName: resolved.zoneName,
                            field: focusField,
                            tab: 'overview',
                          });
                        }}
                        className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#1D4ED8] hover:underline"
                      >
                        <span>Voir la zone concernée</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
};

/* ============================================================================
 * 3. ACTIVITY & NOVELTIES DRAWER (Nouveautés — exact recent changes + zone jump)
 * ========================================================================== */
interface ActivityDrawerProps {
  open: boolean;
  db: DatabaseState;
  initialMode?: 'recent' | 'all';
  onClose: () => void;
  onOpenRecord: (
    table: TableKey,
    recordId: string,
    focus?: DetailFocusContext
  ) => void;
}

export const ActivityDrawer: React.FC<ActivityDrawerProps> = ({
  open,
  db,
  initialMode = 'recent',
  onClose,
  onOpenRecord,
}) => {
  const [onlyRecent, setOnlyRecent] = useState(initialMode === 'recent');
  const [zoneFilter, setZoneFilter] = useState<string>('ALL');

  const recentEntries = useMemo(() => getRecentJournalEntries(db), [db]);
  const yesterday = useMemo(() => getYesterdayStart(), []);

  useEffect(() => {
    if (open) {
      setOnlyRecent(initialMode === 'recent' && recentEntries.length > 0);
      setZoneFilter('ALL');
    }
  }, [open, initialMode, recentEntries.length]);

  const enrichedAll = useMemo(() => {
    return db.journal.map((j) => ({
      entry: j,
      resolved: resolveRecordZone(
        db,
        j.table,
        j.record_id,
        j.ligne,
        j.site_id,
        j.site_nom
      ),
      isRecent: (() => {
        const d = parseIsoDay(j.date);
        return d !== null && d >= yesterday;
      })(),
    }));
  }, [db, yesterday]);

  const zones = useMemo(
    () => Array.from(new Set(enrichedAll.map((e) => e.resolved.zoneName))),
    [enrichedAll]
  );

  const entries = useMemo(() => {
    return enrichedAll.filter((item) => {
      if (onlyRecent && !item.isRecent) return false;
      if (zoneFilter !== 'ALL' && item.resolved.zoneName !== zoneFilter) return false;
      return true;
    });
  }, [enrichedAll, onlyRecent, zoneFilter]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/35"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-label="Nouveautés et historique des saisies"
        className="relative z-10 flex h-full w-full max-w-[500px] flex-col bg-white shadow-2xl border-l border-[#DCE3DF]"
      >
        <div className="flex items-center justify-between border-b border-[#E5EAE7] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <History className="h-5 w-5 text-[#1D4ED8]" />
            <div>
              <h2 className="font-display text-[17px] font-bold text-[#1A2620]">
                Nouveautés & Historique
              </h2>
              <p className="text-[12.5px] text-[#64756C]">
                {recentEntries.length} saisie{recentEntries.length > 1 ? 's' : ''}{' '}
                depuis hier · cliquez pour ouvrir la zone concernée
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer l'historique"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#5F7067] hover:bg-[#F3F5F4] hover:text-[#1A2620]"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EDF1EE] bg-[#F8FAF9] px-5 py-2.5">
          <div className="inline-flex rounded-lg border border-[#DCE3DF] bg-white p-0.5 text-[12.5px] font-semibold">
            <button
              type="button"
              onClick={() => setOnlyRecent(true)}
              className={`rounded-md px-2.5 py-1 transition-colors whitespace-nowrap ${
                onlyRecent
                  ? 'bg-[#1A2620] text-white'
                  : 'text-[#5F7067] hover:text-[#1A2620]'
              }`}
            >
              Depuis hier ({recentEntries.length})
            </button>
            <button
              type="button"
              onClick={() => setOnlyRecent(false)}
              className={`rounded-md px-2.5 py-1 transition-colors whitespace-nowrap ${
                !onlyRecent
                  ? 'bg-[#1A2620] text-white'
                  : 'text-[#5F7067] hover:text-[#1A2620]'
              }`}
            >
              Tout ({db.journal.length})
            </button>
          </div>

          {zones.length > 1 && (
            <select
              aria-label="Filtrer les nouveautés par zone"
              value={zoneFilter}
              onChange={(e) => setZoneFilter(e.target.value)}
              className="h-8 rounded-lg border border-[#CBD4CF] bg-white px-2.5 text-[12.5px] font-medium text-[#1A2620] focus:border-[#1D4ED8] focus:outline-none"
            >
              <option value="ALL">Toutes les zones</option>
              {zones.map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#EEF1EF] crm-scroll">
          {entries.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <Clock className="h-8 w-8 text-[#8FA096]" />
              <p className="mt-3 font-display text-[16px] font-semibold text-[#1A2620]">
                Aucune saisie récente
              </p>
              <p className="mt-1 text-[13.5px] text-[#64756C]">
                Toute création ou modification apparaît automatiquement ici.
              </p>
            </div>
          ) : (
            entries.map(({ entry: j, resolved, isRecent }) => {
              const target = resolved.navTarget;
              return (
                <div
                  key={j.id}
                  className="px-5 py-4 space-y-2 hover:bg-[#FAFBFD] transition-colors"
                >
                  {/* Zone + Timestamp */}
                  <div className="flex items-center justify-between gap-2 text-[12.5px]">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-[#1D4ED8]" />
                      <span className="font-semibold text-[#1A2620] truncate">
                        {resolved.zoneName}
                      </span>
                      <span className="text-[#8FA096]" aria-hidden="true">·</span>
                      <span className="text-[#5F7067] truncate">
                        {TABLE_META[j.table]?.label ?? j.table}
                      </span>
                    </div>
                    <span className="shrink-0 font-mono text-[12px] text-[#7A8B82] tabular-nums">
                      {j.date}
                    </span>
                  </div>

                  {/* Record identity */}
                  <div className="text-[12.5px] text-[#5F7067]">
                    <span className="font-semibold text-[#1A2620]">
                      {resolved.recordTitle}
                    </span>
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono text-[12px]">{j.ligne}</span>
                    {isRecent && (
                      <>
                        <span aria-hidden="true"> · </span>
                        <span className="font-semibold text-[#1D4ED8]">
                          Nouveau
                        </span>
                      </>
                    )}
                  </div>

                  <p className="text-[13.5px] text-[#37483F]">
                    <span className="font-medium text-[#1A2620]">{j.champ}</span> :{' '}
                    <span className="font-mono text-[#728279]">{j.ancienne_valeur}</span>
                    {' → '}
                    <span className="font-mono font-semibold text-[#0D5C46]">
                      {j.nouvelle_valeur}
                    </span>
                  </p>

                  {j.motif && (
                    <p className="text-[13px] text-[#64756C]">{j.motif}</p>
                  )}

                  <div className="flex items-center justify-between pt-1 text-[12.5px] text-[#7A8B82]">
                    <span>{j.auteur}</span>
                    {target ? (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenRecord(target.table, target.id, {
                            source: 'activity',
                            title: `Nouveauté · ${j.champ} (${j.ligne})`,
                            detail: `${j.ancienne_valeur} → ${j.nouvelle_valeur}${j.motif ? ` — ${j.motif}` : ''}`,
                            zoneName: resolved.zoneName,
                            field:
                              j.champ !== 'Création' &&
                              j.champ !== 'Suppression' &&
                              j.champ !== 'Import fichier'
                                ? j.champ
                                : undefined,
                            tab: 'overview',
                          });
                        }}
                        className="inline-flex items-center gap-1 font-semibold text-[#1D4ED8] hover:underline"
                      >
                        <span>Voir la zone concernée</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                    ) : (
                      <span className="text-[12px] text-[#8FA096]">
                        Fiche archivée
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
};
