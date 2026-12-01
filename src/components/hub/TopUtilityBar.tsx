import React, { useState } from 'react';
import { Bell, Box, Check, Download, LogOut, Menu, Moon, Sun } from 'lucide-react';
import { DatabaseState, TableKey } from '../../types/database';
import { AppUserSession } from '../../types/auth';

interface TopUtilityBarProps {
  db: DatabaseState;
  isDemoData: boolean;
  openAlertsCount: number;
  currentPageTitle?: string;
  session: AppUserSession;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onSignOut: () => void;
  onSelectRecord: (table: TableKey, recordId: string) => void;
  onSelectTable: (table: TableKey) => void;
  onQuickCreate: (table: TableKey) => void;
  onOpenAlertsDrawer: () => void;
  onOpenActivityDrawer: () => void;
  onExportAll: () => void;
  onRequestBlank: () => void;
  onRequestResetDemo: () => void;
  onToggleMobileNav: () => void;
  onGoHome: () => void;
}

export const TopUtilityBar: React.FC<TopUtilityBarProps> = ({
  openAlertsCount,
  currentPageTitle,
  session,
  theme,
  onToggleTheme,
  onSignOut,
  onOpenAlertsDrawer,
  onExportAll,
  onToggleMobileNav,
  onGoHome,
}) => {
  const [exportConfirmed, setExportConfirmed] = useState(false);

  const handleExportClick = () => {
    onExportAll();
    setExportConfirmed(true);
    window.setTimeout(() => setExportConfirmed(false), 1600);
  };

  return (
    <header className="sticky top-0 z-30 flex h-[54px] shrink-0 items-center justify-between gap-3 border-b border-[#DCE3E8] dark:border-[#24302A] bg-white dark:bg-[#18201C] px-3 sm:px-5 text-[#2A3136] dark:text-[#E6ECE8] transition-colors duration-100">
      {/* Left: mobile drawer toggle + mobile brand mark + current page title */}
      <div className="flex flex-1 items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onToggleMobileNav}
          aria-label="Ouvrir le menu de navigation"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#647078] dark:text-[#94A39B] hover:bg-[#EDF1F3] dark:hover:bg-[#131916] hover:text-[#2A3136] dark:hover:text-[#E6ECE8] md:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>

        <button
          type="button"
          onClick={onGoHome}
          title="AgriStock — Tableau de bord"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#3E7B42] dark:bg-[#5CA661] text-white hover:bg-[#326636] dark:hover:bg-[#4E9653] transition-colors duration-100 md:hidden"
        >
          <Box className="h-4 w-4 stroke-[2.2]" />
        </button>

        <span className="font-display text-[15px] font-semibold tracking-tight text-[#2A3136] dark:text-[#E6ECE8] truncate">
          {currentPageTitle || 'AgriStock'}
        </span>
      </div>

      {/* Right utility controls: role summary, Light/Dark morph toggle, primary green Export CTA, alerts, logout */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <div className="hidden xl:flex items-center gap-2 mr-1 text-[12.5px] text-[#647078] dark:text-[#94A39B] whitespace-nowrap">
          <span className="font-medium text-[#2A3136] dark:text-[#E6ECE8]">
            {session.role === 'directeur_projet'
              ? 'Directeur de projet'
              : session.assignedSiteName}
          </span>
          <span aria-hidden="true" className="text-[#DCE3E8] dark:text-[#24302A]">
            ·
          </span>
          <span>
            {session.role === 'directeur_projet'
              ? 'Tous les sites'
              : session.displayName}
          </span>
        </div>

        {/* Light / Dark Mode Switch with 120ms blur(2px) icon morph */}
        <button
          type="button"
          onClick={onToggleTheme}
          title={
            theme === 'light'
              ? 'Passer en mode sombre'
              : 'Passer en mode clair'
          }
          aria-label={
            theme === 'light'
              ? 'Passer en mode sombre'
              : 'Passer en mode clair'
          }
          className="flex h-10 w-10 items-center justify-center rounded-lg text-[#647078] dark:text-[#94A39B] hover:bg-[#EDF1F3] dark:hover:bg-[#131916] hover:text-[#2A3136] dark:hover:text-[#E6ECE8] transition-colors duration-100"
        >
          {theme === 'light' ? (
            <Moon key="moon" className="h-4.5 w-4.5 icon-morph" />
          ) : (
            <Sun key="sun" className="h-4.5 w-4.5 icon-morph" />
          )}
        </button>

        {/* Alerts Drawer Trigger */}
        <button
          type="button"
          onClick={onOpenAlertsDrawer}
          title="Valeurs à vérifier"
          aria-label="Ouvrir le panneau À vérifier"
          className="relative flex h-10 w-10 items-center justify-center rounded-lg text-[#647078] dark:text-[#94A39B] hover:bg-[#EDF1F3] dark:hover:bg-[#131916] hover:text-[#2A3136] dark:hover:text-[#E6ECE8] transition-colors duration-100"
        >
          <Bell className="h-4.5 w-4.5" />
          {openAlertsCount > 0 && (
            <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#C2410C] dark:bg-[#D97706] px-1 font-mono text-[10px] font-bold text-white tabular-nums">
              {openAlertsCount}
            </span>
          )}
        </button>

        {/* Primary Brand CTA (10% Brand Green #3E7B42 / #5CA661, 2:1 horizontal padding, confirmation pulse) */}
        <button
          type="button"
          onClick={handleExportClick}
          className={`hidden sm:inline-flex h-10 items-center gap-2 rounded-lg bg-[#3E7B42] dark:bg-[#5CA661] px-4 py-2 text-[13.5px] font-semibold text-white dark:text-[#0F1412] hover:bg-[#326636] dark:hover:bg-[#4E9653] transition-colors duration-100 whitespace-nowrap shrink-0 cursor-pointer ${
            exportConfirmed ? 'confirm-pulse' : ''
          }`}
        >
          {exportConfirmed ? (
            <Check key="ok" className="h-4 w-4 shrink-0 icon-morph" />
          ) : (
            <Download key="dl" className="h-4 w-4 shrink-0 icon-morph" />
          )}
          <span>{exportConfirmed ? 'Exporté en Excel' : 'Exporter en Excel'}</span>
        </button>

        {/* Sign Out */}
        <button
          type="button"
          onClick={onSignOut}
          title="Se déconnecter"
          aria-label="Se déconnecter"
          className="inline-flex h-10 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-normal text-[#647078] dark:text-[#94A39B] hover:bg-[#EDF1F3] dark:hover:bg-[#131916] hover:text-[#2A3136] dark:hover:text-[#E6ECE8] transition-colors duration-100 whitespace-nowrap"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          <span className="hidden lg:inline">Déconnexion</span>
        </button>
      </div>
    </header>
  );
};
