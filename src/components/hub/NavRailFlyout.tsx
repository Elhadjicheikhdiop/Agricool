import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  Bookmark,
  Box,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Coins,
  Database,
  FilePlus2,
  GraduationCap,
  Home,
  Inbox,
  MapPin,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  Sprout,
  Table2,
  TrendingDown,
  Users,
  X,
} from 'lucide-react';
import { AppUserSession } from '../../types/auth';
import { DatabaseState, TableKey } from '../../types/database';
import { TABLE_META } from '../../utils/tableConfig';

interface NavRailFlyoutProps {
  activeView:
    | 'home'
    | 'analytics'
    | 'collection'
    | 'kobo'
    | 'kobo_results'
    | 'database'
    | 'settings';
  activeTable: TableKey;
  mobileOpen: boolean;
  pinnedTables: TableKey[];
  pendingBatchesCount?: number;
  koboFormsCount?: number;
  koboSubmissionsCount?: number;
  openAlertsCount?: number;
  session: AppUserSession;
  db: DatabaseState;
  onCloseMobile: () => void;
  onSelectHome: () => void;
  onSelectAnalytics: () => void;
  onSelectCollection: () => void;
  onSelectKobo: () => void;
  onSelectKoboResults: () => void;
  canAccessSettings?: boolean;
  onSelectSettings: () => void;
  onSelectTable: (table: TableKey) => void;
  onTogglePin: (table: TableKey) => void;
  onOpenAlertsDrawer: () => void;
  onSignOut: () => void;
  onQuickCreate?: (table: TableKey) => void;
}

const DB_TABLES: TableKey[] = [
  'sites',
  'productions',
  'organisations',
  'pertes',
  'prix',
  'formations',
];

const TABLE_ICONS: Partial<
  Record<TableKey, React.ComponentType<{ className?: string }>>
> = {
  sites: MapPin,
  productions: Sprout,
  organisations: Users,
  pertes: TrendingDown,
  prix: Coins,
  formations: GraduationCap,
};

export const NavRailFlyout: React.FC<NavRailFlyoutProps> = ({
  activeView,
  activeTable,
  mobileOpen,
  pinnedTables,
  pendingBatchesCount = 0,
  koboFormsCount = 0,
  koboSubmissionsCount = 0,
  openAlertsCount = 0,
  session,
  db,
  onCloseMobile,
  onSelectHome,
  onSelectAnalytics,
  onSelectCollection,
  onSelectKobo,
  onSelectKoboResults,
  canAccessSettings = true,
  onSelectSettings,
  onSelectTable,
  onTogglePin,
  onOpenAlertsDrawer,
  onSignOut,
  onQuickCreate,
}) => {
  const [expanded, setExpanded] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1180 : true
  );
  const [enquetesOpen, setEnquetesOpen] = useState(true);
  const [dbOpen, setDbOpen] = useState(true);

  const isEnquetesFamily =
    activeView === 'kobo' ||
    activeView === 'kobo_results' ||
    activeView === 'collection';

  const scopeSubtitle =
    session.role === 'directeur_projet'
      ? `Direction · ${db.sites.length} sites`
      : `Zone · ${session.assignedSiteName || 'Site assigné'}`;

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseMobile();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [onCloseMobile]);

  const handleCreateFromSidebar = (e: React.MouseEvent) => {
    e.stopPropagation();
    const targetTable: TableKey =
      activeTable === 'sites' && !session.permissions.canManageSites
        ? 'productions'
        : activeTable;
    if (onQuickCreate) {
      onQuickCreate(targetTable);
    } else {
      onSelectTable(targetTable);
    }
  };

  return (
    <>
      {/* Desktop Smoothly Collapsible Light Sidebar — 100% locked to viewport height with pinned bottom footer */}
      <aside
        aria-label="Navigation principale"
        className={`relative hidden lg:flex h-full min-h-0 shrink-0 flex-col bg-white border-r border-[#EAECF0] p-2 select-none transition-[width] duration-200 ease-out ${
          expanded ? 'w-[258px]' : 'w-[68px]'
        }`}
      >
        {/* Edge Collapse / Expand Handle */}
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          title={expanded ? 'Replier la barre latérale' : 'Déplier la barre latérale'}
          aria-label={
            expanded ? 'Replier la barre latérale' : 'Déplier la barre latérale'
          }
          aria-expanded={expanded}
          className="absolute -right-3 top-6 z-20 flex h-6 w-6 items-center justify-center rounded-full border border-[#D0D5DD] bg-white text-[#475467] shadow-sm hover:border-[#98A2B3] hover:text-[#101828] transition-colors"
        >
          {expanded ? (
            <ChevronLeft className="h-3.5 w-3.5" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5" />
          )}
        </button>

        {/* Rounded Inner Light Surface (Inspired by Reference Screenshot) */}
        <div className="flex h-full min-h-0 w-full flex-col rounded-2xl border border-[#EAECF0] bg-[#F7F8FA] overflow-hidden">
          {/* 1. Fixed Top Header (Never scrolls away) */}
          <div
            className={`shrink-0 border-b border-[#EAECF0] ${
              expanded ? 'px-3 pt-3 pb-2.5' : 'px-1.5 py-2.5'
            }`}
          >
            <div
              className={`flex items-center ${
                expanded ? 'justify-between gap-2' : 'flex-col gap-2'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  if (!expanded) {
                    setExpanded(true);
                  } else {
                    onSelectHome();
                  }
                }}
                title={expanded ? 'AgriStock — Accueil' : 'Déplier AgriStock'}
                className={`flex items-center gap-2.5 min-w-0 text-left rounded-xl transition-colors ${
                  expanded ? 'flex-1' : 'justify-center'
                }`}
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#101828] text-white shadow-xs hover:bg-[#1D2939] transition-colors">
                  <Box className="h-4.5 w-4.5 stroke-[2.1]" />
                </span>
                {expanded && (
                  <span className="min-w-0 flex-1">
                    <span className="block font-display text-[14.5px] font-bold tracking-tight text-[#101828] truncate leading-tight">
                      AgriStock
                    </span>
                    <span className="block text-[11.5px] text-[#667085] truncate leading-tight mt-0.5">
                      {scopeSubtitle}
                    </span>
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                title={expanded ? 'Replier le menu' : 'Déplier le menu'}
                aria-label={expanded ? 'Replier le menu' : 'Déplier le menu'}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#667085] hover:bg-[#EAECF0] hover:text-[#101828] transition-colors"
              >
                {expanded ? (
                  <PanelLeftClose className="h-4 w-4" />
                ) : (
                  <PanelLeftOpen className="h-4 w-4" />
                )}
              </button>
            </div>

            {expanded && (
              <button
                type="button"
                onClick={onSignOut}
                className="mt-2 flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[12px] font-medium text-[#475467] hover:bg-[#EAECF0]/80 hover:text-[#101828] transition-colors"
              >
                <ArrowLeftRight className="h-3.5 w-3.5 text-[#667085] shrink-0" />
                <span className="truncate">Changer de profil</span>
              </button>
            )}
          </div>

          {/* 2. Scrollable Middle Navigation (Always fits any viewport height cleanly) */}
          <nav
            aria-label="Sections de navigation"
            className={`flex-1 min-h-0 overflow-y-auto overflow-x-hidden crm-scroll ${
              expanded ? 'px-2 py-2.5 space-y-3' : 'px-1.5 py-2 space-y-1.5'
            }`}
          >
            {/* Primary Navigation */}
            <div className="space-y-0.5">
              <button
                type="button"
                onClick={onSelectHome}
                title={!expanded ? 'Accueil' : undefined}
                aria-label="Accueil"
                aria-current={activeView === 'home' ? 'page' : undefined}
                className={`flex w-full items-center rounded-lg transition-colors ${
                  expanded
                    ? 'gap-2.5 px-2.5 py-1.5 text-left text-[13px]'
                    : 'h-9 justify-center'
                } ${
                  activeView === 'home'
                    ? 'bg-[#EAECF0] font-semibold text-[#101828]'
                    : 'font-medium text-[#344054] hover:bg-[#ECEFF3] hover:text-[#101828]'
                }`}
              >
                <Home className="h-[17px] w-[17px] shrink-0 stroke-[1.8] text-[#475467]" />
                {expanded && <span className="truncate">Accueil</span>}
              </button>

              <button
                type="button"
                onClick={onSelectAnalytics}
                title={!expanded ? 'Analyse & KPIs' : undefined}
                aria-label="Analyse & KPIs"
                aria-current={activeView === 'analytics' ? 'page' : undefined}
                className={`flex w-full items-center rounded-lg transition-colors ${
                  expanded
                    ? 'gap-2.5 px-2.5 py-1.5 text-left text-[13px]'
                    : 'h-9 justify-center'
                } ${
                  activeView === 'analytics'
                    ? 'bg-[#EAECF0] font-semibold text-[#101828]'
                    : 'font-medium text-[#344054] hover:bg-[#ECEFF3] hover:text-[#101828]'
                }`}
              >
                <BarChart3 className="h-[17px] w-[17px] shrink-0 stroke-[1.8] text-[#475467]" />
                {expanded && <span className="truncate">Analyse & KPIs</span>}
              </button>

              <button
                type="button"
                onClick={onSelectCollection}
                title={!expanded ? 'Sas & Imports' : undefined}
                aria-label="Sas & Imports"
                aria-current={activeView === 'collection' ? 'page' : undefined}
                className={`relative flex w-full items-center rounded-lg transition-colors ${
                  expanded
                    ? 'justify-between gap-2 px-2.5 py-1.5 text-left text-[13px]'
                    : 'h-9 justify-center'
                } ${
                  activeView === 'collection'
                    ? 'bg-[#EAECF0] font-semibold text-[#101828]'
                    : 'font-medium text-[#344054] hover:bg-[#ECEFF3] hover:text-[#101828]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Inbox className="h-[17px] w-[17px] shrink-0 stroke-[1.8] text-[#475467]" />
                  {expanded && <span className="truncate">Sas & Imports</span>}
                </span>
                {expanded && pendingBatchesCount > 0 && (
                  <span className="min-w-[20px] rounded-md bg-[#101828] px-1.5 py-0.5 text-center font-mono text-[10.5px] font-semibold text-white tabular-nums">
                    {pendingBatchesCount}
                  </span>
                )}
                {!expanded && pendingBatchesCount > 0 && (
                  <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#101828]" />
                )}
              </button>
            </div>

            {!expanded && <div className="mx-1.5 h-px bg-[#E4E7EC]" />}

            {/* Collapsible Section 1: Enquêtes */}
            {expanded ? (
              <div>
                <div className="flex items-center justify-between rounded-lg px-2 py-1 hover:bg-[#ECEFF3] transition-colors">
                  <button
                    type="button"
                    onClick={() => setEnquetesOpen((o) => !o)}
                    aria-expanded={enquetesOpen}
                    className="flex flex-1 items-center gap-2 text-left text-[13px] font-semibold text-[#344054] hover:text-[#101828]"
                  >
                    <ChevronDown
                      className={`h-3.5 w-3.5 shrink-0 text-[#667085] transition-transform duration-150 ${
                        enquetesOpen ? '' : '-rotate-90'
                      }`}
                    />
                    <ClipboardList
                      className={`h-[16px] w-[16px] shrink-0 stroke-[1.8] ${
                        isEnquetesFamily ? 'text-[#101828]' : 'text-[#475467]'
                      }`}
                    />
                    <span className="truncate">Enquêtes</span>
                  </button>
                  <button
                    type="button"
                    onClick={onSelectKobo}
                    title="Importer ou créer un formulaire"
                    aria-label="Nouveau formulaire d’enquête"
                    className="flex h-6 w-6 items-center justify-center rounded-md text-[#667085] hover:bg-[#E4E7EC] hover:text-[#101828] transition-colors"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div
                  className={`grid transition-[grid-template-rows] duration-150 ease-out ${
                    enquetesOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
                  }`}
                >
                  <div className="overflow-hidden">
                    <div className="mt-0.5 space-y-0.5">
                      <button
                        type="button"
                        onClick={onSelectKobo}
                        aria-current={activeView === 'kobo' ? 'page' : undefined}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg pl-8 pr-2 py-1.5 text-left text-[13px] transition-colors ${
                          activeView === 'kobo'
                            ? 'bg-[#EAECF0] font-semibold text-[#101828]'
                            : 'font-medium text-[#344054] hover:bg-[#ECEFF3] hover:text-[#101828]'
                        }`}
                      >
                        <span className="truncate">Formulaires</span>
                        <span className="min-w-[20px] rounded-md bg-[#101828] px-1.5 py-0.5 text-center font-mono text-[10.5px] font-semibold text-white tabular-nums">
                          {koboFormsCount}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={onSelectKoboResults}
                        aria-current={
                          activeView === 'kobo_results' ? 'page' : undefined
                        }
                        className={`flex w-full items-center justify-between gap-2 rounded-lg pl-8 pr-2 py-1.5 text-left text-[13px] transition-colors ${
                          activeView === 'kobo_results'
                            ? 'bg-[#EAECF0] font-semibold text-[#101828]'
                            : 'font-medium text-[#344054] hover:bg-[#ECEFF3] hover:text-[#101828]'
                        }`}
                      >
                        <span className="truncate">Résultats</span>
                        <span className="min-w-[20px] rounded-md bg-[#101828] px-1.5 py-0.5 text-center font-mono text-[10.5px] font-semibold text-white tabular-nums">
                          {koboSubmissionsCount}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={onSelectCollection}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg pl-8 pr-2 py-1.5 text-left text-[13px] transition-colors ${
                          activeView === 'collection'
                            ? 'bg-[#EAECF0] font-semibold text-[#101828]'
                            : 'font-medium text-[#344054] hover:bg-[#ECEFF3] hover:text-[#101828]'
                        }`}
                      >
                        <span className="truncate">Lots à valider</span>
                        <span className="min-w-[20px] rounded-md bg-[#101828] px-1.5 py-0.5 text-center font-mono text-[10.5px] font-semibold text-white tabular-nums">
                          {pendingBatchesCount}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-0.5">
                <button
                  type="button"
                  onClick={onSelectKobo}
                  title="Formulaires d’enquêtes"
                  aria-label="Formulaires d’enquêtes"
                  className={`flex h-9 w-full items-center justify-center rounded-lg transition-colors ${
                    activeView === 'kobo'
                      ? 'bg-[#EAECF0] text-[#101828]'
                      : 'text-[#475467] hover:bg-[#ECEFF3] hover:text-[#101828]'
                  }`}
                >
                  <FilePlus2 className="h-[17px] w-[17px] stroke-[1.8]" />
                </button>
                <button
                  type="button"
                  onClick={onSelectKoboResults}
                  title="Résultats d’enquêtes"
                  aria-label="Résultats d’enquêtes"
                  className={`flex h-9 w-full items-center justify-center rounded-lg transition-colors ${
                    activeView === 'kobo_results'
                      ? 'bg-[#EAECF0] text-[#101828]'
                      : 'text-[#475467] hover:bg-[#ECEFF3] hover:text-[#101828]'
                  }`}
                >
                  <Table2 className="h-[17px] w-[17px] stroke-[1.8]" />
                </button>
              </div>
            )}

            {!expanded && <div className="mx-1.5 h-px bg-[#E4E7EC]" />}

            {/* Collapsible Section 2: Base de données */}
            {expanded ? (
              <div>
                <div className="flex items-center justify-between rounded-lg px-2 py-1 hover:bg-[#ECEFF3] transition-colors">
                  <button
                    type="button"
                    onClick={() => setDbOpen((o) => !o)}
                    aria-expanded={dbOpen}
                    className="flex flex-1 items-center gap-2 text-left text-[13px] font-semibold text-[#344054] hover:text-[#101828]"
                  >
                    <ChevronDown
                      className={`h-3.5 w-3.5 shrink-0 text-[#667085] transition-transform duration-150 ${
                        dbOpen ? '' : '-rotate-90'
                      }`}
                    />
                    <Database
                      className={`h-[16px] w-[16px] shrink-0 stroke-[1.8] ${
                        activeView === 'database'
                          ? 'text-[#101828]'
                          : 'text-[#475467]'
                      }`}
                    />
                    <span className="truncate">Base de données</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCreateFromSidebar}
                    title="Ajouter une nouvelle fiche"
                    aria-label="Ajouter une fiche"
                    className="flex h-6 w-6 items-center justify-center rounded-md text-[#667085] hover:bg-[#E4E7EC] hover:text-[#101828] transition-colors"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div
                  className={`grid transition-[grid-template-rows] duration-150 ease-out ${
                    dbOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
                  }`}
                >
                  <div className="overflow-hidden">
                    <div className="mt-0.5 space-y-0.5">
                      {DB_TABLES.map((tableKey) => {
                        const meta = TABLE_META[tableKey];
                        const isActive =
                          activeView === 'database' && activeTable === tableKey;
                        const isPinned = pinnedTables.includes(tableKey);
                        const count = db[tableKey].length;

                        return (
                          <div
                            key={tableKey}
                            className={`group flex items-center rounded-lg transition-colors ${
                              isActive
                                ? 'bg-[#EAECF0] text-[#101828]'
                                : 'text-[#344054] hover:bg-[#ECEFF3] hover:text-[#101828]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => onSelectTable(tableKey)}
                              className={`flex flex-1 items-center justify-between gap-2 pl-8 pr-2 py-1.5 text-left text-[13px] min-w-0 ${
                                isActive ? 'font-semibold' : 'font-medium'
                              }`}
                            >
                              <span className="truncate">{meta.label}</span>
                              <span className="font-mono text-[11px] text-[#667085] tabular-nums">
                                {count}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onTogglePin(tableKey);
                              }}
                              title={
                                isPinned
                                  ? 'Retirer des favoris'
                                  : 'Marquer en favori'
                              }
                              aria-label={
                                isPinned
                                  ? `Retirer ${meta.label}`
                                  : `Marquer ${meta.label}`
                              }
                              className={`mr-1 flex h-6 w-6 shrink-0 items-center justify-center rounded transition-opacity ${
                                isPinned
                                  ? 'text-[#0D5C46] opacity-100'
                                  : 'text-[#98A2B3] opacity-0 group-hover:opacity-100 hover:text-[#101828]'
                              }`}
                            >
                              <Bookmark
                                className={`h-3 w-3 ${isPinned ? 'fill-current' : ''}`}
                              />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-0.5">
                {DB_TABLES.map((tableKey) => {
                  const meta = TABLE_META[tableKey];
                  const Icon = TABLE_ICONS[tableKey] ?? Database;
                  const isActive =
                    activeView === 'database' && activeTable === tableKey;
                  return (
                    <button
                      key={tableKey}
                      type="button"
                      onClick={() => onSelectTable(tableKey)}
                      title={`${meta.label} (${db[tableKey].length})`}
                      aria-label={meta.label}
                      className={`flex h-9 w-full items-center justify-center rounded-lg transition-colors ${
                        isActive
                          ? 'bg-[#EAECF0] text-[#101828]'
                          : 'text-[#475467] hover:bg-[#ECEFF3] hover:text-[#101828]'
                      }`}
                    >
                      <Icon className="h-[17px] w-[17px] stroke-[1.8]" />
                    </button>
                  );
                })}
              </div>
            )}
          </nav>

          {/* 3. Pinned Bottom Footer (Always visible regardless of viewport height) */}
          <div
            className={`shrink-0 border-t border-[#EAECF0] bg-[#F7F8FA] ${
              expanded ? 'p-2 space-y-0.5' : 'p-1.5 space-y-1'
            }`}
          >
            <button
              type="button"
              onClick={onOpenAlertsDrawer}
              title={!expanded ? 'À vérifier' : undefined}
              aria-label="À vérifier"
              className={`relative flex w-full items-center rounded-lg transition-colors ${
                expanded
                  ? 'justify-between gap-2 px-2.5 py-1.5 text-left text-[13px] font-medium text-[#344054] hover:bg-[#ECEFF3] hover:text-[#101828]'
                  : 'h-9 justify-center text-[#475467] hover:bg-[#ECEFF3] hover:text-[#101828]'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Bell className="h-[17px] w-[17px] shrink-0 stroke-[1.8] text-[#475467]" />
                {expanded && <span className="truncate">À vérifier</span>}
              </span>
              {expanded && openAlertsCount > 0 && (
                <span className="min-w-[20px] rounded-md bg-[#101828] px-1.5 py-0.5 text-center font-mono text-[10.5px] font-semibold text-white tabular-nums">
                  {openAlertsCount}
                </span>
              )}
              {!expanded && openAlertsCount > 0 && (
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#DC2626]" />
              )}
            </button>

            {canAccessSettings && (
              <button
                type="button"
                onClick={onSelectSettings}
                title={!expanded ? 'Paramètres' : undefined}
                aria-label="Paramètres"
                aria-current={activeView === 'settings' ? 'page' : undefined}
                className={`flex w-full items-center rounded-lg transition-colors ${
                  expanded
                    ? 'gap-2.5 px-2.5 py-1.5 text-left text-[13px]'
                    : 'h-9 justify-center'
                } ${
                  activeView === 'settings'
                    ? 'bg-[#EAECF0] font-semibold text-[#101828]'
                    : 'font-medium text-[#344054] hover:bg-[#ECEFF3] hover:text-[#101828]'
                }`}
              >
                <Settings className="h-[17px] w-[17px] shrink-0 stroke-[1.8] text-[#475467]" />
                {expanded && <span className="truncate">Paramètres</span>}
              </button>
            )}

            {!expanded && (
              <button
                type="button"
                onClick={onSignOut}
                title="Changer de profil"
                aria-label="Changer de profil"
                className="flex h-9 w-full items-center justify-center rounded-lg text-[#475467] hover:bg-[#ECEFF3] hover:text-[#101828] transition-colors"
              >
                <ArrowLeftRight className="h-[16px] w-[16px] stroke-[1.8]" />
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Mobile Light Slide-Over Drawer (Cohesive with Desktop Light Sidebar) */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#101828]/45 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 flex h-dvh w-[304px] max-w-[86vw] flex-col bg-white shadow-2xl overflow-hidden">
            {/* Drawer Header */}
            <div className="flex items-center justify-between border-b border-[#EAECF0] px-4 py-3.5 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#101828] text-white">
                  <Box className="h-4.5 w-4.5 stroke-[2.1]" />
                </div>
                <div className="min-w-0">
                  <p className="font-display text-[15px] font-bold text-[#101828] truncate">
                    AgriStock
                  </p>
                  <p className="text-[12px] text-[#667085] truncate">
                    {scopeSubtitle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Fermer le menu"
                className="flex h-10 w-10 items-center justify-center rounded-lg text-[#475467] hover:bg-[#F2F4F7] hover:text-[#101828]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Active Profile Switch Row */}
            <div className="border-b border-[#EAECF0] bg-[#F7F8FA] px-4 py-2.5 shrink-0">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-[#101828] truncate">
                    {session.displayName}
                  </p>
                  <p className="text-[11.5px] text-[#667085] truncate">
                    {session.role === 'directeur_projet'
                      ? 'Directeur de projet'
                      : 'Responsable de zone'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onCloseMobile();
                    onSignOut();
                  }}
                  className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg border border-[#D0D5DD] bg-white px-2.5 py-1.5 text-[12px] font-semibold text-[#344054] active:bg-[#F2F4F7]"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                  <span>Changer</span>
                </button>
              </div>
            </div>

            {/* Scrollable Mobile Nav Items (>= 44px touch targets) */}
            <div className="flex-1 min-h-0 overflow-y-auto crm-scroll px-3 py-3 space-y-4">
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    onSelectHome();
                    onCloseMobile();
                  }}
                  className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 text-left text-[14.5px] transition-colors ${
                    activeView === 'home'
                      ? 'bg-[#EAECF0] font-semibold text-[#101828]'
                      : 'font-medium text-[#344054] active:bg-[#F2F4F7]'
                  }`}
                >
                  <Home className="h-4.5 w-4.5 text-[#475467]" />
                  <span>Accueil</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onSelectAnalytics();
                    onCloseMobile();
                  }}
                  className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 text-left text-[14.5px] transition-colors ${
                    activeView === 'analytics'
                      ? 'bg-[#EAECF0] font-semibold text-[#101828]'
                      : 'font-medium text-[#344054] active:bg-[#F2F4F7]'
                  }`}
                >
                  <BarChart3 className="h-4.5 w-4.5 text-[#475467]" />
                  <span>Analyse & KPIs</span>
                </button>
              </div>

              {/* Enquêtes Section */}
              <div className="border-t border-[#EAECF0] pt-3">
                <p className="px-3 pb-1.5 text-[12px] font-semibold text-[#667085]">
                  Enquêtes terrain
                </p>
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectKobo();
                      onCloseMobile();
                    }}
                    className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl px-3 text-left text-[14.5px] transition-colors ${
                      activeView === 'kobo'
                        ? 'bg-[#EAECF0] font-semibold text-[#101828]'
                        : 'font-medium text-[#344054] active:bg-[#F2F4F7]'
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <FilePlus2 className="h-4.5 w-4.5 text-[#475467]" />
                      <span className="truncate">Formulaires</span>
                    </span>
                    <span className="min-w-[24px] rounded-md bg-[#101828] px-1.5 py-0.5 text-center font-mono text-[11px] font-semibold text-white tabular-nums">
                      {koboFormsCount}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onSelectKoboResults();
                      onCloseMobile();
                    }}
                    className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl px-3 text-left text-[14.5px] transition-colors ${
                      activeView === 'kobo_results'
                        ? 'bg-[#EAECF0] font-semibold text-[#101828]'
                        : 'font-medium text-[#344054] active:bg-[#F2F4F7]'
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <Table2 className="h-4.5 w-4.5 text-[#475467]" />
                      <span className="truncate">Résultats d’enquêtes</span>
                    </span>
                    <span className="min-w-[24px] rounded-md bg-[#101828] px-1.5 py-0.5 text-center font-mono text-[11px] font-semibold text-white tabular-nums">
                      {koboSubmissionsCount}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onSelectCollection();
                      onCloseMobile();
                    }}
                    className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl px-3 text-left text-[14.5px] transition-colors ${
                      activeView === 'collection'
                        ? 'bg-[#EAECF0] font-semibold text-[#101828]'
                        : 'font-medium text-[#344054] active:bg-[#F2F4F7]'
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <Inbox className="h-4.5 w-4.5 text-[#475467]" />
                      <span className="truncate">Sas & Imports</span>
                    </span>
                    <span className="min-w-[24px] rounded-md bg-[#101828] px-1.5 py-0.5 text-center font-mono text-[11px] font-semibold text-white tabular-nums">
                      {pendingBatchesCount}
                    </span>
                  </button>
                </div>
              </div>

              {/* Base de données Section */}
              <div className="border-t border-[#EAECF0] pt-3">
                <p className="px-3 pb-1.5 text-[12px] font-semibold text-[#667085]">
                  Base de données
                </p>
                <div className="space-y-1">
                  {DB_TABLES.map((tableKey) => {
                    const meta = TABLE_META[tableKey];
                    const Icon = TABLE_ICONS[tableKey] ?? Database;
                    const isActive =
                      activeView === 'database' && activeTable === tableKey;
                    const count = db[tableKey].length;
                    return (
                      <button
                        key={tableKey}
                        type="button"
                        onClick={() => {
                          onSelectTable(tableKey);
                          onCloseMobile();
                        }}
                        className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl px-3 text-left text-[14.5px] transition-colors ${
                          isActive
                            ? 'bg-[#EAECF0] font-semibold text-[#101828]'
                            : 'font-medium text-[#344054] active:bg-[#F2F4F7]'
                        }`}
                      >
                        <span className="flex items-center gap-3 min-w-0">
                          <Icon className="h-4.5 w-4.5 text-[#475467] shrink-0" />
                          <span className="truncate">{meta.label}</span>
                        </span>
                        <span className="font-mono text-[12px] text-[#667085] tabular-nums">
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Pinned Mobile Drawer Footer (Always visible at bottom) */}
            <div className="shrink-0 border-t border-[#EAECF0] bg-[#F7F8FA] p-3 space-y-1">
              <button
                type="button"
                onClick={() => {
                  onCloseMobile();
                  onOpenAlertsDrawer();
                }}
                className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl px-3 text-left text-[14.5px] font-medium text-[#344054] active:bg-[#EAECF0]"
              >
                <span className="flex items-center gap-3">
                  <Bell className="h-4.5 w-4.5 text-[#475467]" />
                  <span>À vérifier</span>
                </span>
                {openAlertsCount > 0 && (
                  <span className="min-w-[24px] rounded-md bg-[#101828] px-1.5 py-0.5 text-center font-mono text-[11px] font-semibold text-white tabular-nums">
                    {openAlertsCount}
                  </span>
                )}
              </button>

              {canAccessSettings && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectSettings();
                    onCloseMobile();
                  }}
                  className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 text-left text-[14.5px] transition-colors ${
                    activeView === 'settings'
                      ? 'bg-[#EAECF0] font-semibold text-[#101828]'
                      : 'font-medium text-[#344054] active:bg-[#EAECF0]'
                  }`}
                >
                  <Settings className="h-4.5 w-4.5 text-[#475467]" />
                  <span>Paramètres</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Fixed Bottom Navigation Bar (4 thumb-friendly primary destinations) */}
      <nav
        aria-label="Navigation mobile"
        className="fixed inset-x-0 bottom-0 z-30 flex h-14 items-center justify-around border-t border-[#EAECF0] bg-white/95 backdrop-blur-sm px-1 lg:hidden"
      >
        <button
          type="button"
          onClick={onSelectHome}
          aria-current={activeView === 'home' ? 'page' : undefined}
          className={`flex min-h-[44px] flex-1 flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-semibold transition-colors ${
            activeView === 'home' ? 'text-[#101828]' : 'text-[#667085]'
          }`}
        >
          <Home
            className={`h-5 w-5 ${
              activeView === 'home' ? 'stroke-[2.25]' : 'stroke-[1.75]'
            }`}
          />
          <span>Accueil</span>
        </button>

        <button
          type="button"
          onClick={onSelectAnalytics}
          aria-current={activeView === 'analytics' ? 'page' : undefined}
          className={`flex min-h-[44px] flex-1 flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-semibold transition-colors ${
            activeView === 'analytics' ? 'text-[#101828]' : 'text-[#667085]'
          }`}
        >
          <BarChart3
            className={`h-5 w-5 ${
              activeView === 'analytics' ? 'stroke-[2.25]' : 'stroke-[1.75]'
            }`}
          />
          <span>KPIs</span>
        </button>

        <button
          type="button"
          onClick={onSelectKobo}
          aria-current={isEnquetesFamily ? 'page' : undefined}
          className={`relative flex min-h-[44px] flex-1 flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-semibold transition-colors ${
            isEnquetesFamily ? 'text-[#101828]' : 'text-[#667085]'
          }`}
        >
          <span className="relative">
            <ClipboardList
              className={`h-5 w-5 ${
                isEnquetesFamily ? 'stroke-[2.25]' : 'stroke-[1.75]'
              }`}
            />
            {pendingBatchesCount > 0 && (
              <span className="absolute -right-1 -top-0.5 h-2 w-2 rounded-full bg-[#101828]" />
            )}
          </span>
          <span>Enquêtes</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTable(activeTable)}
          aria-current={activeView === 'database' ? 'page' : undefined}
          className={`flex min-h-[44px] flex-1 flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-semibold transition-colors ${
            activeView === 'database' ? 'text-[#101828]' : 'text-[#667085]'
          }`}
        >
          <Database
            className={`h-5 w-5 ${
              activeView === 'database' ? 'stroke-[2.25]' : 'stroke-[1.75]'
            }`}
          />
          <span>Base</span>
        </button>
      </nav>
    </>
  );
};
