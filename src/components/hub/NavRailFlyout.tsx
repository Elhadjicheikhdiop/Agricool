import React, { useEffect, useMemo, useState } from 'react';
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
  Folder,
  GraduationCap,
  Home,
  Inbox,
  MapPin,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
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
  onOpenCompletenessDrawer?: () => void;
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

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AS';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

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
  // Desktop (>= 1280px): 240px expanded by default; Tablet (768px-1279px): 64px collapsed by default
  const [expanded, setExpanded] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1280 : true
  );
  const [enquetesOpen, setEnquetesOpen] = useState(true);
  const [dbOpen, setDbOpen] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  const isEnquetesFamily =
    activeView === 'kobo' || activeView === 'kobo_results';

  const scopeSubtitle =
    session.role === 'directeur_projet'
      ? `Direction · ${db.sites.length} sites`
      : session.assignedSiteName || 'Zone assignée';

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const matchesSearch = (label: string) =>
    !normalizedQuery || label.toLowerCase().includes(normalizedQuery);

  const visibleEnqueteItems = useMemo(() => {
    const all = [
      {
        id: 'kobo',
        label: 'Formulaires',
        count: koboFormsCount,
        isActive: activeView === 'kobo',
        onClick: onSelectKobo,
      },
      {
        id: 'kobo_results',
        label: 'Résultats',
        count: koboSubmissionsCount,
        isActive: activeView === 'kobo_results',
        onClick: onSelectKoboResults,
      },
    ];
    if (!normalizedQuery) return all;
    return all.filter(
      (item) =>
        item.label.toLowerCase().includes(normalizedQuery) ||
        'enquêtes terrain'.includes(normalizedQuery)
    );
  }, [
    koboFormsCount,
    koboSubmissionsCount,
    activeView,
    onSelectKobo,
    onSelectKoboResults,
    normalizedQuery,
  ]);

  const visibleDbTables = useMemo(() => {
    if (!normalizedQuery) return DB_TABLES;
    return DB_TABLES.filter((tableKey) => {
      const label = SIDEBAR_TABLE_LABELS[tableKey] ?? TABLE_META[tableKey].label;
      return (
        label.toLowerCase().includes(normalizedQuery) ||
        'base de données'.includes(normalizedQuery)
      );
    });
  }, [normalizedQuery]);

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

  // 100ms ultra-short transitions + 10% forest green active accent (#EBF4EC / #1A3D1D light, #5CA661/15 / #A3D9A6 dark)
  const primaryRowClass = (isActive: boolean) =>
    `group flex h-9 w-full items-center justify-between gap-2.5 rounded-lg px-3 text-left text-[13.5px] transition-colors duration-100 ${
      isActive
        ? 'bg-[#EBF4EC] font-semibold text-[#1A3D1D] dark:bg-[#5CA661]/15 dark:text-[#A3D9A6]'
        : 'font-normal text-[#2A3136] hover:bg-white/70 hover:text-[#2A3136] dark:text-[#E6ECE8] dark:hover:bg-[#18201C]'
    }`;

  const nestedRowClass = (isActive: boolean) =>
    `group flex h-8.5 w-full items-center justify-between gap-2 rounded-lg pl-9 pr-3 text-left text-[13px] transition-colors duration-100 ${
      isActive
        ? 'bg-[#EBF4EC] font-semibold text-[#1A3D1D] dark:bg-[#5CA661]/15 dark:text-[#A3D9A6]'
        : 'font-normal text-[#647078] hover:bg-white/70 hover:text-[#2A3136] dark:text-[#94A39B] dark:hover:bg-[#18201C] dark:hover:text-[#E6ECE8]'
    }`;

  const iconClass = (isActive: boolean) =>
    `h-[18px] w-[18px] shrink-0 stroke-[1.75] transition-colors duration-100 ${
      isActive
        ? 'text-[#3E7B42] dark:text-[#5CA661]'
        : 'text-[#647078] group-hover:text-[#2A3136] dark:text-[#94A39B] dark:group-hover:text-[#E6ECE8]'
    }`;

  const collapsedBtnClass = (isActive: boolean) =>
    `relative flex h-9 w-9 mx-auto items-center justify-center rounded-lg transition-colors duration-100 ${
      isActive
        ? 'bg-[#EBF4EC] text-[#3E7B42] dark:bg-[#5CA661]/15 dark:text-[#5CA661]'
        : 'text-[#647078] hover:bg-white/70 hover:text-[#2A3136] dark:text-[#94A39B] dark:hover:bg-[#18201C] dark:hover:text-[#E6ECE8]'
    }`;

  const userInitials = getInitials(session.displayName);

  return (
    <>
      {/* Desktop (>=1280px: 240px) & Tablet (768px-1279px: 64px collapsible) Sidebar — 30% Surface #EDF1F3 / #131916 */}
      <aside
        aria-label="Navigation principale"
        className={`hidden md:flex h-dvh shrink-0 flex-col border-r border-[#DCE3E8] dark:border-[#24302A] bg-[#EDF1F3] dark:bg-[#131916] select-none transition-[width] duration-150 ease-out ${
          expanded ? 'w-[240px]' : 'w-[64px]'
        }`}
      >
        {/* Brand Header */}
        <div
          className={`flex h-[54px] shrink-0 items-center ${
            expanded ? 'justify-between px-4' : 'justify-center px-2'
          }`}
        >
          {expanded ? (
            <>
              <button
                type="button"
                onClick={onSelectHome}
                className="flex items-center gap-2.5 min-w-0 text-left group"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#3E7B42] dark:bg-[#5CA661] text-white shadow-xs group-hover:bg-[#326636] dark:group-hover:bg-[#4E9653] transition-colors duration-100">
                  <Box className="h-4.5 w-4.5 stroke-[2.2]" />
                </span>
                <span className="font-display text-[15.5px] font-bold tracking-tight text-[#2A3136] dark:text-[#E6ECE8] truncate">
                  AgriStock
                </span>
              </button>

              <button
                type="button"
                onClick={() => setExpanded(false)}
                title="Replier le menu"
                aria-label="Replier le menu"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#647078] dark:text-[#94A39B] hover:bg-white/70 dark:hover:bg-[#18201C] hover:text-[#2A3136] dark:hover:text-[#E6ECE8] transition-colors duration-100"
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
              className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#3E7B42] dark:bg-[#5CA661] text-white shadow-xs hover:bg-[#326636] dark:hover:bg-[#4E9653] transition-colors duration-100"
            >
              <Box className="h-4.5 w-4.5 stroke-[2.2]" />
            </button>
          )}
        </div>

        {/* Persistent-Label Quick Search Input (Detail #13, Expanded only) */}
        {expanded && (
          <div className="shrink-0 px-3.5 pb-2.5 pt-0.5">
            <label
              htmlFor="sidebar-module-search"
              className="mb-1 block text-[11px] font-medium text-[#647078] dark:text-[#94A39B]"
            >
              Recherche rapide
            </label>
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#8C9196]" />
              <input
                id="sidebar-module-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Ex. Sites, Pertes…"
                className="h-9 w-full rounded-lg border border-[#DCE3E8] dark:border-[#24302A] bg-white dark:bg-[#18201C] pl-8 pr-7 text-[13px] text-[#2A3136] dark:text-[#E6ECE8] placeholder:text-[#8C9196] focus:border-[#3E7B42] dark:focus:border-[#5CA661] focus:outline-none focus:ring-2 focus:ring-[#3E7B42]/15 transition-colors duration-100"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Effacer la recherche"
                  className="absolute right-2 flex h-5 w-5 items-center justify-center rounded text-[#647078] hover:text-[#2A3136] dark:text-[#94A39B] dark:hover:text-[#E6ECE8]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Scrollable Navigation with Hairline Section Dividers */}
        <nav
          aria-label="Sections de navigation"
          className={`flex-1 min-h-0 overflow-y-auto overflow-x-hidden sidebar-scroll ${
            expanded ? 'px-2.5 py-1' : 'px-2 py-2 space-y-1'
          }`}
        >
          {expanded ? (
            <>
              {/* Section 1: Core Overview */}
              <div className="space-y-0.5">
                {matchesSearch('Tableau de bord Accueil') && (
                  <button
                    type="button"
                    onClick={onSelectHome}
                    aria-current={activeView === 'home' ? 'page' : undefined}
                    className={primaryRowClass(activeView === 'home')}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Home className={iconClass(activeView === 'home')} />
                      <span className="truncate">Tableau de bord</span>
                    </span>
                  </button>
                )}

                {matchesSearch('Analyse KPIs indicateurs') && (
                  <button
                    type="button"
                    onClick={onSelectAnalytics}
                    aria-current={
                      activeView === 'analytics' ? 'page' : undefined
                    }
                    className={primaryRowClass(activeView === 'analytics')}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <BarChart3
                        className={iconClass(activeView === 'analytics')}
                      />
                      <span className="truncate">Analyse & KPIs</span>
                    </span>
                  </button>
                )}

                {matchesSearch('Sas Imports collecte lots') && (
                  <button
                    type="button"
                    onClick={onSelectCollection}
                    aria-current={
                      activeView === 'collection' ? 'page' : undefined
                    }
                    className={primaryRowClass(activeView === 'collection')}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Inbox
                        className={iconClass(activeView === 'collection')}
                      />
                      <span className="truncate">Sas & Imports</span>
                    </span>
                    {pendingBatchesCount > 0 && (
                      <span className="font-mono text-[12px] font-medium text-[#647078] dark:text-[#94A39B] tabular-nums">
                        {pendingBatchesCount}
                      </span>
                    )}
                  </button>
                )}
              </div>

              {/* Section Divider 1 */}
              {(visibleEnqueteItems.length > 0 || visibleDbTables.length > 0) && (
                <div
                  className="my-3 h-px bg-[#DCE3E8] dark:bg-[#24302A]"
                  role="separator"
                />
              )}

              {/* Section 2: Expandable Folders (Enquêtes & Base de données) */}
              <div className="space-y-1">
                {visibleEnqueteItems.length > 0 && (
                  <div>
                    <button
                      type="button"
                      onClick={() => setEnquetesOpen((o) => !o)}
                      aria-expanded={enquetesOpen || Boolean(normalizedQuery)}
                      className={`group flex h-9 w-full items-center justify-between gap-2 rounded-lg px-3 text-left text-[13.5px] transition-colors duration-100 ${
                        isEnquetesFamily && !enquetesOpen
                          ? 'bg-[#EBF4EC] font-semibold text-[#1A3D1D] dark:bg-[#5CA661]/15 dark:text-[#A3D9A6]'
                          : 'font-normal text-[#2A3136] hover:bg-white/70 dark:text-[#E6ECE8] dark:hover:bg-[#18201C]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Folder className={iconClass(isEnquetesFamily)} />
                        <span className="truncate">Enquêtes terrain</span>
                      </span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-[#8C9196] transition-transform duration-100 ${
                          enquetesOpen || normalizedQuery ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    <div
                      className={`grid transition-[grid-template-rows] duration-100 ease-out ${
                        enquetesOpen || normalizedQuery
                          ? 'grid-rows-[1fr]'
                          : 'grid-rows-[0fr]'
                      }`}
                    >
                      <div className="overflow-hidden">
                        <div className="mt-0.5 space-y-0.5">
                          {visibleEnqueteItems.map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={item.onClick}
                              aria-current={item.isActive ? 'page' : undefined}
                              className={nestedRowClass(item.isActive)}
                            >
                              <span className="truncate">{item.label}</span>
                              <span className="font-mono text-[12px] text-[#647078] dark:text-[#94A39B] tabular-nums">
                                {item.count}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {visibleDbTables.length > 0 && (
                  <div>
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => setDbOpen((o) => !o)}
                        aria-expanded={dbOpen || Boolean(normalizedQuery)}
                        className={`group flex h-9 flex-1 items-center justify-between gap-2 rounded-lg px-3 text-left text-[13.5px] transition-colors duration-100 ${
                          activeView === 'database' && !dbOpen
                            ? 'bg-[#EBF4EC] font-semibold text-[#1A3D1D] dark:bg-[#5CA661]/15 dark:text-[#A3D9A6]'
                            : 'font-normal text-[#2A3136] hover:bg-white/70 dark:text-[#E6ECE8] dark:hover:bg-[#18201C]'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Database
                            className={iconClass(activeView === 'database')}
                          />
                          <span className="truncate">Base de données</span>
                        </span>
                        <ChevronDown
                          className={`h-4 w-4 shrink-0 text-[#8C9196] transition-transform duration-100 ${
                            dbOpen || normalizedQuery ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      <button
                        type="button"
                        onClick={handleCreateFromSidebar}
                        title="Ajouter une nouvelle fiche"
                        aria-label="Ajouter une fiche"
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#647078] dark:text-[#94A39B] hover:bg-white/70 dark:hover:bg-[#18201C] hover:text-[#2A3136] dark:hover:text-[#E6ECE8] transition-colors duration-100"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>

                    <div
                      className={`grid transition-[grid-template-rows] duration-100 ease-out ${
                        dbOpen || normalizedQuery
                          ? 'grid-rows-[1fr]'
                          : 'grid-rows-[0fr]'
                      }`}
                    >
                      <div className="overflow-hidden">
                        <div className="mt-0.5 space-y-0.5">
                          {visibleDbTables.map((tableKey) => {
                            const label =
                              SIDEBAR_TABLE_LABELS[tableKey] ??
                              TABLE_META[tableKey].label;
                            const isActive =
                              activeView === 'database' &&
                              activeTable === tableKey;
                            const count = db[tableKey].length;

                            return (
                              <button
                                key={tableKey}
                                type="button"
                                onClick={() => onSelectTable(tableKey)}
                                aria-current={isActive ? 'page' : undefined}
                                className={nestedRowClass(isActive)}
                              >
                                <span className="truncate">{label}</span>
                                <span className="font-mono text-[12px] text-[#647078] dark:text-[#94A39B] tabular-nums">
                                  {count}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Section Divider 2 */}
              <div
                className="my-3 h-px bg-[#DCE3E8] dark:bg-[#24302A]"
                role="separator"
              />

              {/* Section 3: Quality Checks & Settings */}
              <div className="space-y-0.5">
                {matchesSearch('À vérifier alertes contrôles') && (
                  <button
                    type="button"
                    onClick={onOpenAlertsDrawer}
                    className={primaryRowClass(false)}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Bell className="h-[18px] w-[18px] shrink-0 stroke-[1.75] text-[#647078] dark:text-[#94A39B]" />
                      <span className="truncate">À vérifier</span>
                    </span>
                    {openAlertsCount > 0 && (
                      <span className="font-mono text-[12px] font-semibold text-[#C2410C] dark:text-[#F59E0B] tabular-nums">
                        {openAlertsCount}
                      </span>
                    )}
                  </button>
                )}

                {canAccessSettings && matchesSearch('Paramètres réglages') && (
                  <button
                    type="button"
                    onClick={onSelectSettings}
                    aria-current={
                      activeView === 'settings' ? 'page' : undefined
                    }
                    className={primaryRowClass(activeView === 'settings')}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Settings
                        className={iconClass(activeView === 'settings')}
                      />
                      <span className="truncate">Paramètres</span>
                    </span>
                  </button>
                )}
              </div>

              {normalizedQuery &&
                !matchesSearch('Tableau de bord Accueil') &&
                !matchesSearch('Analyse KPIs indicateurs') &&
                !matchesSearch('Sas Imports collecte lots') &&
                !matchesSearch('À vérifier alertes contrôles') &&
                !matchesSearch('Paramètres réglages') &&
                visibleEnqueteItems.length === 0 &&
                visibleDbTables.length === 0 && (
                  <div className="px-3 py-4 text-left space-y-2">
                    <p className="text-[12.5px] text-[#647078] dark:text-[#94A39B]">
                      Aucun module trouvé pour « {searchQuery} ».
                    </p>
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="text-[12.5px] font-semibold text-[#3E7B42] dark:text-[#5CA661] hover:underline"
                    >
                      Réinitialiser la recherche
                    </button>
                  </div>
                )}
            </>
          ) : (
            /* Collapsed Icon Rail (Tablet default + Desktop collapsed) */
            <>
              <button
                type="button"
                onClick={() => setExpanded(true)}
                title="Déplier la barre latérale"
                aria-label="Déplier la barre latérale"
                className="flex h-8 w-9 mx-auto items-center justify-center rounded-lg text-[#647078] dark:text-[#94A39B] hover:bg-white/70 dark:hover:bg-[#18201C] hover:text-[#2A3136] dark:hover:text-[#E6ECE8] transition-colors duration-100"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </button>

              <div className="mx-2 my-1.5 h-px bg-[#DCE3E8] dark:bg-[#24302A]" />

              <button
                type="button"
                onClick={onSelectHome}
                title="Tableau de bord"
                aria-label="Tableau de bord"
                className={collapsedBtnClass(activeView === 'home')}
              >
                <Home className="h-[18px] w-[18px] stroke-[1.75]" />
              </button>
              <button
                type="button"
                onClick={onSelectAnalytics}
                title="Analyse & KPIs"
                aria-label="Analyse & KPIs"
                className={collapsedBtnClass(activeView === 'analytics')}
              >
                <BarChart3 className="h-[18px] w-[18px] stroke-[1.75]" />
              </button>
              <button
                type="button"
                onClick={onSelectCollection}
                title={`Sas & Imports (${pendingBatchesCount})`}
                aria-label="Sas & Imports"
                className={collapsedBtnClass(activeView === 'collection')}
              >
                <Inbox className="h-[18px] w-[18px] stroke-[1.75]" />
                {pendingBatchesCount > 0 && (
                  <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[#3E7B42] dark:bg-[#5CA661]" />
                )}
              </button>

              <div className="mx-2 my-1.5 h-px bg-[#DCE3E8] dark:bg-[#24302A]" />

              <button
                type="button"
                onClick={onSelectKobo}
                title={`Formulaires (${koboFormsCount})`}
                aria-label="Formulaires"
                className={collapsedBtnClass(activeView === 'kobo')}
              >
                <FilePlus2 className="h-[18px] w-[18px] stroke-[1.75]" />
              </button>
              <button
                type="button"
                onClick={onSelectKoboResults}
                title={`Résultats (${koboSubmissionsCount})`}
                aria-label="Résultats"
                className={collapsedBtnClass(activeView === 'kobo_results')}
              >
                <Table2 className="h-[18px] w-[18px] stroke-[1.75]" />
              </button>

              <div className="mx-2 my-1.5 h-px bg-[#DCE3E8] dark:bg-[#24302A]" />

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
                    className={collapsedBtnClass(isActive)}
                  >
                    <Icon className="h-[18px] w-[18px] stroke-[1.75]" />
                  </button>
                );
              })}

              <div className="mx-2 my-1.5 h-px bg-[#DCE3E8] dark:bg-[#24302A]" />

              <button
                type="button"
                onClick={onOpenAlertsDrawer}
                title={`À vérifier (${openAlertsCount})`}
                aria-label="À vérifier"
                className={collapsedBtnClass(false)}
              >
                <Bell className="h-[18px] w-[18px] stroke-[1.75]" />
                {openAlertsCount > 0 && (
                  <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[#C2410C] dark:bg-[#F59E0B]" />
                )}
              </button>

              {canAccessSettings && (
                <button
                  type="button"
                  onClick={onSelectSettings}
                  title="Paramètres"
                  aria-label="Paramètres"
                  className={collapsedBtnClass(activeView === 'settings')}
                >
                  <Settings className="h-[18px] w-[18px] stroke-[1.75]" />
                </button>
              )}
            </>
          )}
        </nav>

        {/* Minimal Pinned Account Row (Expanded only) */}
        {expanded && (
          <div className="shrink-0 border-t border-[#DCE3E8] dark:border-[#24302A] px-3.5 py-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-full bg-[#EBF4EC] dark:bg-[#5CA661]/15 border border-[#C6E0C8] dark:border-[#5CA661]/30 text-[12px] font-bold text-[#1A3D1D] dark:text-[#A3D9A6]">
                {userInitials}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-semibold text-[#2A3136] dark:text-[#E6ECE8] truncate leading-tight">
                  {session.displayName}
                </p>
                <p className="text-[11.5px] text-[#647078] dark:text-[#94A39B] truncate leading-tight mt-0.5">
                  {scopeSubtitle}
                </p>
              </div>
            </div>
          </div>
        )}
      </aside>

      {/* Mobile Slide-Over Drawer (< 768px) */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-[#0F1412]/55 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 flex h-dvh w-[304px] max-w-[86vw] flex-col bg-[#EDF1F3] dark:bg-[#131916] shadow-2xl overflow-hidden">
            {/* Drawer Header */}
            <div className="flex items-center justify-between border-b border-[#DCE3E8] dark:border-[#24302A] bg-white dark:bg-[#18201C] px-4 py-3.5 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-lg bg-[#3E7B42] dark:bg-[#5CA661] text-white">
                  <Box className="h-4.5 w-4.5 stroke-[2.2]" />
                </div>
                <div className="min-w-0">
                  <p className="font-display text-[15px] font-bold text-[#2A3136] dark:text-[#E6ECE8] truncate">
                    AgriStock
                  </p>
                  <p className="text-[11.5px] text-[#647078] dark:text-[#94A39B] truncate">
                    {scopeSubtitle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Fermer le menu"
                className="flex h-11 w-11 items-center justify-center rounded-lg text-[#647078] dark:text-[#94A39B] hover:bg-[#EDF1F3] dark:hover:bg-[#131916]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Active Profile Row */}
            <div className="border-b border-[#DCE3E8] dark:border-[#24302A] px-4 py-2.5 shrink-0">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#EBF4EC] dark:bg-[#5CA661]/15 text-[12px] font-bold text-[#1A3D1D] dark:text-[#A3D9A6]">
                    {userInitials}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-[#2A3136] dark:text-[#E6ECE8] truncate">
                      {session.displayName}
                    </p>
                    <p className="text-[11.5px] text-[#647078] dark:text-[#94A39B] truncate">
                      {session.role === 'directeur_projet'
                        ? 'Directeur de projet'
                        : 'Responsable de zone'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onCloseMobile();
                    onSignOut();
                  }}
                  className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg border border-[#DCE3E8] dark:border-[#24302A] bg-white dark:bg-[#18201C] px-3 py-1.5 text-[12.5px] font-medium text-[#2A3136] dark:text-[#E6ECE8]"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                  <span>Changer</span>
                </button>
              </div>
            </div>

            {/* Scrollable Mobile Nav Items (>= 44px Fitts touch targets + elastic scroll) */}
            <div className="flex-1 min-h-0 overflow-y-auto sidebar-scroll px-3 py-3">
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    onSelectHome();
                    onCloseMobile();
                  }}
                  className={`flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3 text-left text-[14px] transition-colors duration-100 ${
                    activeView === 'home'
                      ? 'bg-[#EBF4EC] font-semibold text-[#1A3D1D] dark:bg-[#5CA661]/15 dark:text-[#A3D9A6]'
                      : 'font-normal text-[#2A3136] dark:text-[#E6ECE8]'
                  }`}
                >
                  <Home className={iconClass(activeView === 'home')} />
                  <span>Tableau de bord</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onSelectAnalytics();
                    onCloseMobile();
                  }}
                  className={`flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3 text-left text-[14px] transition-colors duration-100 ${
                    activeView === 'analytics'
                      ? 'bg-[#EBF4EC] font-semibold text-[#1A3D1D] dark:bg-[#5CA661]/15 dark:text-[#A3D9A6]'
                      : 'font-normal text-[#2A3136] dark:text-[#E6ECE8]'
                  }`}
                >
                  <BarChart3 className={iconClass(activeView === 'analytics')} />
                  <span>Analyse & KPIs</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onSelectCollection();
                    onCloseMobile();
                  }}
                  className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg px-3 text-left text-[14px] transition-colors duration-100 ${
                    activeView === 'collection'
                      ? 'bg-[#EBF4EC] font-semibold text-[#1A3D1D] dark:bg-[#5CA661]/15 dark:text-[#A3D9A6]'
                      : 'font-normal text-[#2A3136] dark:text-[#E6ECE8]'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Inbox className={iconClass(activeView === 'collection')} />
                    <span className="truncate">Sas & Imports</span>
                  </span>
                  {pendingBatchesCount > 0 && (
                    <span className="font-mono text-[12px] text-[#647078] dark:text-[#94A39B] tabular-nums">
                      {pendingBatchesCount}
                    </span>
                  )}
                </button>
              </div>

              <div className="my-3 h-px bg-[#DCE3E8] dark:bg-[#24302A]" />

              <div className="space-y-1">
                <p className="px-3 pb-1 text-[12px] font-medium text-[#647078] dark:text-[#94A39B]">
                  Enquêtes terrain
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onSelectKobo();
                    onCloseMobile();
                  }}
                  className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg px-3 text-left text-[14px] transition-colors duration-100 ${
                    activeView === 'kobo'
                      ? 'bg-[#EBF4EC] font-semibold text-[#1A3D1D] dark:bg-[#5CA661]/15 dark:text-[#A3D9A6]'
                      : 'font-normal text-[#2A3136] dark:text-[#E6ECE8]'
                  }`}
                >
                  <span className="truncate">Formulaires</span>
                  <span className="font-mono text-[12px] text-[#647078] dark:text-[#94A39B] tabular-nums">
                    {koboFormsCount}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onSelectKoboResults();
                    onCloseMobile();
                  }}
                  className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg px-3 text-left text-[14px] transition-colors duration-100 ${
                    activeView === 'kobo_results'
                      ? 'bg-[#EBF4EC] font-semibold text-[#1A3D1D] dark:bg-[#5CA661]/15 dark:text-[#A3D9A6]'
                      : 'font-normal text-[#2A3136] dark:text-[#E6ECE8]'
                  }`}
                >
                  <span className="truncate">Résultats d’enquêtes</span>
                  <span className="font-mono text-[12px] text-[#647078] dark:text-[#94A39B] tabular-nums">
                    {koboSubmissionsCount}
                  </span>
                </button>
              </div>

              <div className="my-3 h-px bg-[#DCE3E8] dark:bg-[#24302A]" />

              <div className="space-y-1">
                <p className="px-3 pb-1 text-[12px] font-medium text-[#647078] dark:text-[#94A39B]">
                  Base de données
                </p>
                {DB_TABLES.map((tableKey) => {
                  const label =
                    SIDEBAR_TABLE_LABELS[tableKey] ?? TABLE_META[tableKey].label;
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
                      className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg px-3 text-left text-[14px] transition-colors duration-100 ${
                        isActive
                          ? 'bg-[#EBF4EC] font-semibold text-[#1A3D1D] dark:bg-[#5CA661]/15 dark:text-[#A3D9A6]'
                          : 'font-normal text-[#2A3136] dark:text-[#E6ECE8]'
                      }`}
                    >
                      <span className="truncate">{label}</span>
                      <span className="font-mono text-[12px] text-[#647078] dark:text-[#94A39B] tabular-nums">
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="my-3 h-px bg-[#DCE3E8] dark:bg-[#24302A]" />

              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    onCloseMobile();
                    onOpenAlertsDrawer();
                  }}
                  className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg px-3 text-left text-[14px] font-normal text-[#2A3136] dark:text-[#E6ECE8]"
                >
                  <span className="flex items-center gap-3">
                    <Bell className="h-4.5 w-4.5 text-[#647078] dark:text-[#94A39B]" />
                    <span>À vérifier</span>
                  </span>
                  {openAlertsCount > 0 && (
                    <span className="font-mono text-[12px] font-semibold text-[#C2410C] dark:text-[#F59E0B] tabular-nums">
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
                    className={`flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3 text-left text-[14px] transition-colors duration-100 ${
                      activeView === 'settings'
                        ? 'bg-[#EBF4EC] font-semibold text-[#1A3D1D] dark:bg-[#5CA661]/15 dark:text-[#A3D9A6]'
                        : 'font-normal text-[#2A3136] dark:text-[#E6ECE8]'
                    }`}
                  >
                    <Settings className={iconClass(activeView === 'settings')} />
                    <span>Paramètres</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Fixed Bottom Navigation Bar (< 768px, 4 thumb-friendly Fitts targets) */}
      <nav
        aria-label="Navigation mobile"
        className="fixed inset-x-0 bottom-0 z-30 flex h-14 items-center justify-around border-t border-[#DCE3E8] dark:border-[#24302A] bg-white/95 dark:bg-[#131916]/95 backdrop-blur-sm px-1 md:hidden"
      >
        <button
          type="button"
          onClick={onSelectHome}
          aria-current={activeView === 'home' ? 'page' : undefined}
          className={`flex min-h-[44px] flex-1 flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-medium transition-colors duration-100 ${
            activeView === 'home'
              ? 'text-[#3E7B42] dark:text-[#5CA661] font-semibold'
              : 'text-[#647078] dark:text-[#94A39B]'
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
          className={`flex min-h-[44px] flex-1 flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-medium transition-colors duration-100 ${
            activeView === 'analytics'
              ? 'text-[#3E7B42] dark:text-[#5CA661] font-semibold'
              : 'text-[#647078] dark:text-[#94A39B]'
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
          aria-current={
            isEnquetesFamily || activeView === 'collection' ? 'page' : undefined
          }
          className={`relative flex min-h-[44px] flex-1 flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-medium transition-colors duration-100 ${
            isEnquetesFamily || activeView === 'collection'
              ? 'text-[#3E7B42] dark:text-[#5CA661] font-semibold'
              : 'text-[#647078] dark:text-[#94A39B]'
          }`}
        >
          <span className="relative">
            <ClipboardList
              className={`h-5 w-5 ${
                isEnquetesFamily || activeView === 'collection'
                  ? 'stroke-[2.25]'
                  : 'stroke-[1.75]'
              }`}
            />
            {pendingBatchesCount > 0 && (
              <span className="absolute -right-1 -top-0.5 h-2 w-2 rounded-full bg-[#3E7B42] dark:bg-[#5CA661]" />
            )}
          </span>
          <span>Enquêtes</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTable(activeTable)}
          aria-current={activeView === 'database' ? 'page' : undefined}
          className={`flex min-h-[44px] flex-1 flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-medium transition-colors duration-100 ${
            activeView === 'database'
              ? 'text-[#3E7B42] dark:text-[#5CA661] font-semibold'
              : 'text-[#647078] dark:text-[#94A39B]'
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
