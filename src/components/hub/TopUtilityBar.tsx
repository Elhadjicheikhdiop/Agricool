import React from 'react';
import { Bell, Box, LogOut, Menu } from 'lucide-react';
import { DatabaseState, TableKey } from '../../types/database';
import { AppUserSession } from '../../types/auth';

interface TopUtilityBarProps {
  db: DatabaseState;
  isDemoData: boolean;
  openAlertsCount: number;
  currentPageTitle?: string;
  session: AppUserSession;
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
  onSignOut,
  onOpenAlertsDrawer,
  onToggleMobileNav,
  onGoHome,
}) => {
  return (
    <header className="sticky top-0 z-30 flex h-[52px] shrink-0 items-center justify-between gap-2 border-b border-[#EAECF0] bg-white px-3 sm:px-5 text-[#101828]">
      {/* Left: mobile drawer toggle + mobile brand mark + current page title */}
      <div className="flex flex-1 items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onToggleMobileNav}
          aria-label="Ouvrir le menu de navigation"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#475467] hover:bg-[#F2F4F7] hover:text-[#101828] lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>

        <button
          type="button"
          onClick={onGoHome}
          title="AgriStock — Accueil"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#1546C7] text-white hover:bg-[#1139A6] transition-colors lg:hidden"
        >
          <Box className="h-4 w-4 stroke-[2.2]" />
        </button>

        <span className="font-display text-[15px] font-semibold tracking-tight text-[#101828] truncate">
          {currentPageTitle || 'AgriStock'}
        </span>
      </div>

      {/* Right utility controls: clean role identity + alerts + sign out */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
        <div className="hidden sm:flex items-center gap-2 text-[12.5px] text-[#667085] whitespace-nowrap">
          <span className="font-semibold text-[#101828]">
            {session.role === 'directeur_projet'
              ? 'Directeur de projet'
              : session.assignedSiteName}
          </span>
          <span aria-hidden="true" className="text-[#D0D5DD]">
            ·
          </span>
          <span>
            {session.role === 'directeur_projet'
              ? 'Tous les sites'
              : session.displayName}
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenAlertsDrawer}
          title="Valeurs à vérifier"
          aria-label="Ouvrir le panneau À vérifier"
          className="relative flex h-10 w-10 items-center justify-center rounded-lg text-[#475467] hover:bg-[#F2F4F7] hover:text-[#101828] transition-colors"
        >
          <Bell className="h-4.5 w-4.5" />
          {openAlertsCount > 0 && (
            <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#DC2626] px-1 font-mono text-[10px] font-bold text-white tabular-nums">
              {openAlertsCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onSignOut}
          title="Changer de profil ou se déconnecter"
          aria-label="Se déconnecter"
          className="inline-flex h-10 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] font-medium text-[#475467] hover:bg-[#F2F4F7] hover:text-[#101828] transition-colors whitespace-nowrap"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          <span className="hidden md:inline">Déconnexion</span>
        </button>
      </div>
    </header>
  );
};
