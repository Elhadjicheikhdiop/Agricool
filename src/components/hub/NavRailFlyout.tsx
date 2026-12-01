import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  Box,
  ChevronDown,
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

const SIDEBAR_TABLE_LABELS: Partial<Record<TableKey, string>> = {
  sites: 'Sites',
  productions: 'Productions',
  organisations: 'Organisations',
  pertes: 'Pertes post-récolte',
  prix: 'Commercialisation',
  formations: 'Formations',
};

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
      : session.assignedSiteName || 'Zone assignée';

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

  const navItemClass = (isActive: boolean, isCollapsed: boolean) =>
    isCollapsed
      ? `relative flex h-9 w-9 mx-auto items-center justify-center rounded-lg transition-colors duration-150 ${
          isActive
            ? 'bg-white text-[#1546C7] shadow-[0_1px_2px_rgba(16,24,40,0.06)] ring-1 ring-[#E4E7EC]'
            : 'text-[#667085] hover:bg-[#ECEFF3] hover:text-[#101828]'
        }`
      : `group flex h-8.5 w-full items-center justify-between gap-2 rounded-lg px-2.5 text-left text-[13px] transition-colors duration-150 ${
          isActive
            ? 'bg-white font-semibold text-[#101828] shadow-[0_1px_2px_rgba(16,24,40,0.06)] ring-1 ring-[#E4E7EC]'
            : 'font-medium text-[#475467] hover:bg-[#ECEFF3]/80 hover:text-[#101828]'
        }`;

  const iconClass = (isActive: boolean) =>
    `h-[16px] w-[16px] shrink-0 stroke-[1.85] transition-colors ${
      isActive ? 'text-[#1546C7]' : 'text-[#667085] group-hover:text-[#344054]'
    }`;

  return (
    <>
      {/* Desktop Full-Height Edge-to-Edge Sidebar (Zero box-in-box, zero scrollbars, single toggle) */}
      <aside
        aria-label="Navigation principale"
        className={`hidden lg:flex h-dvh shrink-0 flex-col border-r border-[#EAECF0] bg-[#F8F9FB] select-none transition-[width] duration-200 ease-out ${
          expanded ? 'w-[248px]' : 'w-[64px]'
        }`}
      >
        {/* 1. Top Brand Header (Aligned with 52px TopUtilityBar) */}
        <div
          className={`flex h-[52px] shrink-0 items-center border-b border-[#EAECF0] ${
            expanded ? 'justify-between px-3.5' : 'justify-center px-2'
          }`}
        >
          {expanded ? (
            <>
              <button
                type="button"
                onClick={onSelectHome}
                className="flex items-center gap-2.5 min-w-0 text-left group"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#1546C7] text-white shadow-xs group-hover:bg-[#1139A6] transition-colors">
                  <Box className="h-4 w-4 stroke-[2.2]" />
                </span>
                <span className="min-w-0">
                  <span className="block font-display text-[14.5px] font-bold tracking-tight text-[#101828] leading-none">
                    AgriStock
                  </span>
                  <span className="block text-[11px] font-medium text-[#667085] truncate leading-tight mt-1">
                    {scopeSubtitle}
                  </span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => setExpanded(false)}
                title="Replier le menu"
                aria-label="Replier le menu"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#667085] hover:bg-[#ECEFF3] hover:text-[#101828] transition-colors"
              >
                <PanelLeftClose className="h-4 w-4" />
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setExpanded(true)}
              title="Déplier le menu AgriStock"
              aria-label="Déplier le menu"
              className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#1546C7] text-white shadow-xs hover:bg-[#1139A6] transition-colors"
            >
              <Box className="h-4.5 w-4.5 stroke-[2.2]" />
            </button>
          )}
        </div>

        {/* 2. Scrollable Middle Navigation (Invisible clean scroll, never clips) */}
        <nav
          aria-label="Sections de navigation"
          className={`flex-1 min-h-0 overflow-y-auto overflow-x-hidden sidebar-scroll ${
            expanded ? 'px-2.5 py-3 space-y-4' : 'px-2 py-2.5 space-y-1'
          }`}
        >
          {/* Expand button in collapsed mode */}
          {!expanded && (
            <div className="pb-1.5 mb-1 border-b border-[#EAECF0]">
              <button
                type="button"
                onClick={() => setExpanded(true)}
                title="Déplier la barre latérale"
                aria-label="Déplier la barre latérale"
                className="flex h-8 w-9 mx-auto items-center justify-center rounded-lg text-[#667085] hover:bg-[#ECEFF3] hover:text-[#101828] transition-colors"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Primary Navigation */}
          <div className={expanded ? 'space-y-0.5' : 'space-y-1'}>
            <button
              type="button"
              onClick={onSelectHome}
              title={!expanded ? 'Accueil' : undefined}
              aria-label="Accueil"
              aria-current={activeView === 'home' ? 'page' : undefined}
              className={navItemClass(activeView === 'home', !expanded)}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Home className={iconClass(activeView === 'home')} />
                {expanded && <span className="truncate">Accueil</span>}
              </span>
            </button>

            <button
              type="button"
              onClick={onSelectAnalytics}
              title={!expanded ? 'Analyse & KPIs' : undefined}
              aria-label="Analyse & KPIs"
              aria-current={activeView === 'analytics' ? 'page' : undefined}
              className={navItemClass(activeView === 'analytics', !expanded)}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <BarChart3 className={iconClass(activeView === 'analytics')} />
                {expanded && <span className="truncate">Analyse & KPIs</span>}
              </span>
            </button>

            <button
              type="button"
              onClick={onSelectCollection}
              title={!expanded ? 'Sas & Imports' : undefined}
              aria-label="Sas & Imports"
              aria-current={activeView === 'collection' ? 'page' : undefined}
              className={navItemClass(activeView === 'collection', !expanded)}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Inbox className={iconClass(activeView === 'collection')} />
                {expanded && <span className="truncate">Sas & Imports</span>}
              </span>
              {expanded && pendingBatchesCount > 0 && (
                <span
                  className={`font-mono text-[11px] font-semibold tabular-nums ${
                    activeView === 'collection'
                      ? 'text-[#1546C7]'
                      : 'text-[#667085]'
                  }`}
                >
                  {pendingBatchesCount}
                </span>
              )}
              {!expanded && pendingBatchesCount > 0 && (
                <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[#1546C7]" />
              )}
            </button>
          </div>

          {!expanded && <div className="mx-2 my-1.5 h-px bg-[#EAECF0]" />}

          {/* Section 1: Enquêtes */}
          {expanded ? (
            <div>
              <div className="flex items-center justify-between px-2 pb-1">
                <button
                  type="button"
                  onClick={() => setEnquetesOpen((o) => !o)}
                  aria-expanded={enquetesOpen}
                  className="flex flex-1 items-center gap-1.5 text-left text-[11.5px] font-semibold text-[#667085] hover:text-[#101828] transition-colors"
                >
                  <ChevronDown
                    className={`h-3 w-3 shrink-0 transition-transform duration-150 ${
                      enquetesOpen ? '' : '-rotate-90'
                    }`}
                  />
                  <span>Enquêtes terrain</span>
                </button>
                <button
                  type="button"
                  onClick={onSelectKobo}
                  title="Importer ou créer un formulaire"
                  aria-label="Nouveau formulaire"
                  className="flex h-5 w-5 items-center justify-center rounded text-[#667085] hover:bg-[#ECEFF3] hover:text-[#101828] transition-colors"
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
                  <div className="space-y-0.5 pt-0.5">
                    <button
                      type="button"
                      onClick={onSelectKobo}
                      aria-current={activeView === 'kobo' ? 'page' : undefined}
                      className={navItemClass(activeView === 'kobo', false)}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <FilePlus2 className={iconClass(activeView === 'kobo')} />
                        <span className="truncate">Formulaires</span>
                      </span>
                      <span
                        className={`font-mono text-[11px] tabular-nums ${
                          activeView === 'kobo'
                            ? 'font-semibold text-[#1546C7]'
                            : 'text-[#98A2B3]'
                        }`}
                      >
                        {koboFormsCount}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={onSelectKoboResults}
                      aria-current={
                        activeView === 'kobo_results' ? 'page' : undefined
                      }
                      className={navItemClass(
                        activeView === 'kobo_results',
                        false
                      )}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Table2
                          className={iconClass(activeView === 'kobo_results')}
                        />
                        <span className="truncate">Résultats</span>
                      </span>
                      <span
                        className={`font-mono text-[11px] tabular-nums ${
                          activeView === 'kobo_results'
                            ? 'font-semibold text-[#1546C7]'
                            : 'text-[#98A2B3]'
                        }`}
                      >
                        {koboSubmissionsCount}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-1">
              <button
                type="button"
                onClick={onSelectKobo}
                title={`Formulaires (${koboFormsCount})`}
                aria-label="Formulaires"
                className={navItemClass(activeView === 'kobo', true)}
              >
                <FilePlus2 className="h-[16px] w-[16px] stroke-[1.85]" />
              </button>
              <button
                type="button"
                onClick={onSelectKoboResults}
                title={`Résultats (${koboSubmissionsCount})`}
                aria-label="Résultats"
                className={navItemClass(activeView === 'kobo_results', true)}
              >
                <Table2 className="h-[16px] w-[16px] stroke-[1.85]" />
              </button>
            </div>
          )}

          {!expanded && <div className="mx-2 my-1.5 h-px bg-[#EAECF0]" />}

          {/* Section 2: Base de données */}
          {expanded ? (
            <div>
              <div className="flex items-center justify-between px-2 pb-1">
                <button
                  type="button"
                  onClick={() => setDbOpen((o) => !o)}
                  aria-expanded={dbOpen}
                  className="flex flex-1 items-center gap-1.5 text-left text-[11.5px] font-semibold text-[#667085] hover:text-[#101828] transition-colors"
                >
                  <ChevronDown
                    className={`h-3 w-3 shrink-0 transition-transform duration-150 ${
                      dbOpen ? '' : '-rotate-90'
                    }`}
                  />
                  <span>Base de données</span>
                </button>
                <button
                  type="button"
                  onClick={handleCreateFromSidebar}
                  title="Ajouter une nouvelle fiche"
                  aria-label="Ajouter une fiche"
                  className="flex h-5 w-5 items-center justify-center rounded text-[#667085] hover:bg-[#ECEFF3] hover:text-[#101828] transition-colors"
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
                  <div className="space-y-0.5 pt-0.5">
                    {DB_TABLES.map((tableKey) => {
                      const label =
                        SIDEBAR_TABLE_LABELS[tableKey] ??
                        TABLE_META[tableKey].label;
                      const Icon = TABLE_ICONS[tableKey] ?? Database;
                      const isActive =
                        activeView === 'database' && activeTable === tableKey;
                      const count = db[tableKey].length;

                      return (
                        <button
                          key={tableKey}
                          type="button"
                          onClick={() => onSelectTable(tableKey)}
                          aria-current={isActive ? 'page' : undefined}
                          className={navItemClass(isActive, false)}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <Icon className={iconClass(isActive)} />
                            <span className="truncate">{label}</span>
                          </span>
                          <span
                            className={`font-mono text-[11px] tabular-nums ${
                              isActive
                                ? 'font-semibold text-[#1546C7]'
                                : 'text-[#98A2B3]'
                            }`}
                          >
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-1">
              {DB_TABLES.map((tableKey) => {
                const label =
                  SIDEBAR_TABLE_LABELS[tableKey] ?? TABLE_META[tableKey].label;
                const Icon = TABLE_ICONS[tableKey] ?? Database;
                const isActive =
                  activeView === 'database' && activeTable === tableKey;
                return (
                  <button
                    key={tableKey}
                    type="button"
                    onClick={() => onSelectTable(tableKey)}
                    title={`${label} (${db[tableKey].length})`}
                    aria-label={label}
                    className={navItemClass(isActive, true)}
                  >
                    <Icon className="h-[16px] w-[16px] stroke-[1.85]" />
                  </button>
                );
              })}
            </div>
          )}
        </nav>

        {/* 3. Pinned Bottom Utility Footer (Always visible, crisp hairline separation) */}
        <div
          className={`shrink-0 border-t border-[#EAECF0] bg-[#F8F9FB] ${
            expanded ? 'p-2.5 space-y-0.5' : 'p-2 space-y-1'
          }`}
        >
          <button
            type="button"
            onClick={onOpenAlertsDrawer}
            title={!expanded ? `À vérifier (${openAlertsCount})` : undefined}
            aria-label="À vérifier"
            className={navItemClass(false, !expanded)}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Bell className="h-[16px] w-[16px] shrink-0 stroke-[1.85] text-[#667085]" />
              {expanded && <span className="truncate">À vérifier</span>}
            </span>
            {expanded && openAlertsCount > 0 && (
              <span className="font-mono text-[11px] font-semibold text-[#DC2626] tabular-nums">
                {openAlertsCount}
              </span>
            )}
            {!expanded && openAlertsCount > 0 && (
              <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[#DC2626]" />
            )}
          </button>

          {canAccessSettings && (
            <button
              type="button"
              onClick={onSelectSettings}
              title={!expanded ? 'Paramètres' : undefined}
              aria-label="Paramètres"
              aria-current={activeView === 'settings' ? 'page' : undefined}
              className={navItemClass(activeView === 'settings', !expanded)}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Settings className={iconClass(activeView === 'settings')} />
                {expanded && <span className="truncate">Paramètres</span>}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onSignOut}
            title={!expanded ? 'Changer de profil' : undefined}
            aria-label="Changer de profil"
            className={navItemClass(false, !expanded)}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <ArrowLeftRight className="h-[16px] w-[16px] shrink-0 stroke-[1.85] text-[#667085]" />
              {expanded && <span className="truncate">Changer de profil</span>}
            </span>
          </button>
        </div>
      </aside>

      {/* Mobile Light Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#101828]/45 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 flex h-dvh w-[300px] max-w-[86vw] flex-col bg-[#F8F9FB] shadow-2xl overflow-hidden">
            {/* Drawer Header */}
            <div className="flex items-center justify-between border-b border-[#EAECF0] bg-white px-4 py-3.5 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-lg bg-[#1546C7] text-white">
                  <Box className="h-4.5 w-4.5 stroke-[2.1]" />
                </div>
                <div className="min-w-0">
                  <p className="font-display text-[15px] font-bold text-[#101828] truncate">
                    AgriStock
                  </p>
                  <p className="text-[11.5px] text-[#667085] truncate">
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
            <div className="border-b border-[#EAECF0] bg-white px-4 py-2.5 shrink-0">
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
            <div className="flex-1 min-h-0 overflow-y-auto sidebar-scroll px-3 py-3 space-y-4">
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    onSelectHome();
                    onCloseMobile();
                  }}
                  className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 text-left text-[14px] transition-colors ${
                    activeView === 'home'
                      ? 'bg-white font-semibold text-[#101828] shadow-xs ring-1 ring-[#E4E7EC]'
                      : 'font-medium text-[#344054] active:bg-[#ECEFF3]'
                  }`}
                >
                  <Home
                    className={`h-4.5 w-4.5 ${
                      activeView === 'home' ? 'text-[#1546C7]' : 'text-[#667085]'
                    }`}
                  />
                  <span>Accueil</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onSelectAnalytics();
                    onCloseMobile();
                  }}
                  className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 text-left text-[14px] transition-colors ${
                    activeView === 'analytics'
                      ? 'bg-white font-semibold text-[#101828] shadow-xs ring-1 ring-[#E4E7EC]'
                      : 'font-medium text-[#344054] active:bg-[#ECEFF3]'
                  }`}
                >
                  <BarChart3
                    className={`h-4.5 w-4.5 ${
                      activeView === 'analytics'
                        ? 'text-[#1546C7]'
                        : 'text-[#667085]'
                    }`}
                  />
                  <span>Analyse & KPIs</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onSelectCollection();
                    onCloseMobile();
                  }}
                  className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl px-3 text-left text-[14px] transition-colors ${
                    activeView === 'collection'
                      ? 'bg-white font-semibold text-[#101828] shadow-xs ring-1 ring-[#E4E7EC]'
                      : 'font-medium text-[#344054] active:bg-[#ECEFF3]'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Inbox
                      className={`h-4.5 w-4.5 ${
                        activeView === 'collection'
                          ? 'text-[#1546C7]'
                          : 'text-[#667085]'
                      }`}
                    />
                    <span className="truncate">Sas & Imports</span>
                  </span>
                  {pendingBatchesCount > 0 && (
                    <span className="font-mono text-[12px] font-semibold text-[#1546C7] tabular-nums">
                      {pendingBatchesCount}
                    </span>
                  )}
                </button>
              </div>

              {/* Enquêtes Section */}
              <div className="border-t border-[#EAECF0] pt-3">
                <p className="px-3 pb-1.5 text-[11.5px] font-semibold text-[#667085]">
                  Enquêtes terrain
                </p>
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectKobo();
                      onCloseMobile();
                    }}
                    className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl px-3 text-left text-[14px] transition-colors ${
                      activeView === 'kobo'
                        ? 'bg-white font-semibold text-[#101828] shadow-xs ring-1 ring-[#E4E7EC]'
                        : 'font-medium text-[#344054] active:bg-[#ECEFF3]'
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <FilePlus2
                        className={`h-4.5 w-4.5 ${
                          activeView === 'kobo'
                            ? 'text-[#1546C7]'
                            : 'text-[#667085]'
                        }`}
                      />
                      <span className="truncate">Formulaires</span>
                    </span>
                    <span className="font-mono text-[12px] text-[#667085] tabular-nums">
                      {koboFormsCount}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onSelectKoboResults();
                      onCloseMobile();
                    }}
                    className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl px-3 text-left text-[14px] transition-colors ${
                      activeView === 'kobo_results'
                        ? 'bg-white font-semibold text-[#101828] shadow-xs ring-1 ring-[#E4E7EC]'
                        : 'font-medium text-[#344054] active:bg-[#ECEFF3]'
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <Table2
                        className={`h-4.5 w-4.5 ${
                          activeView === 'kobo_results'
                            ? 'text-[#1546C7]'
                            : 'text-[#667085]'
                        }`}
                      />
                      <span className="truncate">Résultats d’enquêtes</span>
                    </span>
                    <span className="font-mono text-[12px] text-[#667085] tabular-nums">
                      {koboSubmissionsCount}
                    </span>
                  </button>
                </div>
              </div>

              {/* Base de données Section */}
              <div className="border-t border-[#EAECF0] pt-3">
                <p className="px-3 pb-1.5 text-[11.5px] font-semibold text-[#667085]">
                  Base de données
                </p>
                <div className="space-y-1">
                  {DB_TABLES.map((tableKey) => {
                    const label =
                      SIDEBAR_TABLE_LABELS[tableKey] ??
                      TABLE_META[tableKey].label;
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
                        className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl px-3 text-left text-[14px] transition-colors ${
                          isActive
                            ? 'bg-white font-semibold text-[#101828] shadow-xs ring-1 ring-[#E4E7EC]'
                            : 'font-medium text-[#344054] active:bg-[#ECEFF3]'
                        }`}
                      >
                        <span className="flex items-center gap-3 min-w-0">
                          <Icon
                            className={`h-4.5 w-4.5 shrink-0 ${
                              isActive ? 'text-[#1546C7]' : 'text-[#667085]'
                            }`}
                          />
                          <span className="truncate">{label}</span>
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

            {/* Pinned Mobile Drawer Footer */}
            <div className="shrink-0 border-t border-[#EAECF0] bg-white p-3 space-y-1">
              <button
                type="button"
                onClick={() => {
                  onCloseMobile();
                  onOpenAlertsDrawer();
                }}
                className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl px-3 text-left text-[14px] font-medium text-[#344054] active:bg-[#F2F4F7]"
              >
                <span className="flex items-center gap-3">
                  <Bell className="h-4.5 w-4.5 text-[#667085]" />
                  <span>À vérifier</span>
                </span>
                {openAlertsCount > 0 && (
                  <span className="font-mono text-[12px] font-semibold text-[#DC2626] tabular-nums">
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
                  className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 text-left text-[14px] transition-colors ${
                    activeView === 'settings'
                      ? 'bg-[#F8F9FB] font-semibold text-[#101828]'
                      : 'font-medium text-[#344054] active:bg-[#F2F4F7]'
                  }`}
                >
                  <Settings
                    className={`h-4.5 w-4.5 ${
                      activeView === 'settings'
                        ? 'text-[#1546C7]'
                        : 'text-[#667085]'
                    }`}
                  />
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
            activeView === 'home' ? 'text-[#1546C7]' : 'text-[#667085]'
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
            activeView === 'analytics' ? 'text-[#1546C7]' : 'text-[#667085]'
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
            isEnquetesFamily ? 'text-[#1546C7]' : 'text-[#667085]'
          }`}
        >
          <span className="relative">
            <ClipboardList
              className={`h-5 w-5 ${
                isEnquetesFamily ? 'stroke-[2.25]' : 'stroke-[1.75]'
              }`}
            />
            {pendingBatchesCount > 0 && (
              <span className="absolute -right-1 -top-0.5 h-2 w-2 rounded-full bg-[#1546C7]" />
            )}
          </span>
          <span>Enquêtes</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTable(activeTable)}
          aria-current={activeView === 'database' ? 'page' : undefined}
          className={`flex min-h-[44px] flex-1 flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-semibold transition-colors ${
            activeView === 'database' ? 'text-[#1546C7]' : 'text-[#667085]'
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
