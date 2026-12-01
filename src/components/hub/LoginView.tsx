import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Box,
  Building2,
  Check,
  MapPin,
  Shield,
} from 'lucide-react';
import warehouseBackdrop from '../../assets/images/login_cold_storage_warehouse_1796046808708.jpg';
import { SiteRecord } from '../../types/database';
import {
  AppRole,
  AppUserSession,
  buildAvailableProfiles,
} from '../../types/auth';

interface LoginViewProps {
  sites: SiteRecord[];
  onSignIn: (session: AppUserSession) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({ sites, onSignIn }) => {
  const profiles = useMemo(() => buildAvailableProfiles(sites), [sites]);
  const directorProfile = profiles.find((p) => p.role === 'directeur_projet')!;
  const zoneProfiles = useMemo(
    () => profiles.filter((p) => p.role === 'responsable_zone'),
    [profiles]
  );

  const [selectedRole, setSelectedRole] = useState<AppRole>('directeur_projet');
  const [selectedZoneId, setSelectedZoneId] = useState<string>(
    zoneProfiles[0]?.id ?? ''
  );
  const [bgLoaded, setBgLoaded] = useState(true);

  const activeSession = useMemo(() => {
    if (selectedRole === 'directeur_projet') return directorProfile;
    return (
      zoneProfiles.find((z) => z.id === selectedZoneId) ??
      zoneProfiles[0] ??
      directorProfile
    );
  }, [selectedRole, selectedZoneId, directorProfile, zoneProfiles]);

  const totalColdCapacity = useMemo(
    () => sites.reduce((acc, s) => acc + (Number(s.capacite_froid_t) || 0), 0),
    [sites]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSignIn(activeSession);
  };

  return (
    <div className="relative min-h-dvh w-full overflow-hidden bg-[#0E171D] text-[#111927]">
      {/* Full-bleed cold storage warehouse photographic backdrop */}
      {bgLoaded ? (
        <img
          src={warehouseBackdrop}
          alt="Intérieur d’un entrepôt frigorifique agricole"
          referrerPolicy="no-referrer"
          onError={() => setBgLoaded(false)}
          className="absolute inset-0 h-full w-full object-cover object-center scale-[1.01]"
        />
      ) : (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-br from-[#0F1B22] via-[#132922] to-[#0B1217]"
        />
      )}

      {/* Measured architectural scrim preserving crisp warehouse clarity & text legibility */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-r from-[#0A1217]/82 via-[#0A1217]/54 to-[#0A1217]/36"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-[#0A1217]/75 via-transparent to-[#0A1217]/35"
      />

      {/* Main split architectural container */}
      <div className="relative z-10 mx-auto flex min-h-dvh max-w-[1440px] flex-col justify-center lg:justify-between gap-6 px-4 py-6 sm:px-10 sm:py-10 lg:flex-row lg:items-center lg:gap-16">
        {/* Left editorial brand column over warehouse photography */}
        <section className="flex flex-col justify-between lg:h-[600px] lg:max-w-[560px] text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-9.5 w-9.5 items-center justify-center rounded-xl bg-[#101828] text-white shadow-sm ring-1 ring-white/15">
              <Box className="h-5 w-5" />
            </div>
            <span className="font-display text-[19px] font-bold tracking-tight whitespace-nowrap">
              AgriStock
            </span>
          </div>

          <div className="mt-5 lg:mt-0 space-y-3 sm:space-y-4">
            <h1 className="font-display text-[26px] sm:text-[42px] font-bold leading-[1.12] tracking-tight text-white [text-wrap:balance]">
              Suivi post-récolte et chaîne du froid.
            </h1>
            <p className="max-w-[46ch] text-[14px] sm:text-[15.5px] leading-relaxed text-[#D8E2E7]">
              Base centrale de pilotage des sites frigorifiques, productions,
              organisations de producteurs, pertes post-récolte et enquêtes
              terrain.
            </p>
          </div>

          <div className="hidden lg:flex items-center gap-3 border-t border-white/15 pt-5 text-[12.5px] font-medium text-[#CBD7DE] tabular-nums">
            <span>{sites.length} sites pilotes</span>
            <span aria-hidden="true" className="text-white/35">
              ·
            </span>
            <span>{totalColdCapacity} t de capacité froide</span>
            <span aria-hidden="true" className="text-white/35">
              ·
            </span>
            <span>Saint-Louis · Thiès · Louga</span>
          </div>
        </section>

        {/* Right razor-thin architectural sign-in surface */}
        <section className="w-full max-w-[452px] self-center lg:self-auto">
          <form
            onSubmit={handleSubmit}
            className="rounded-2xl border border-white/20 bg-white/[0.97] p-6 sm:p-8 shadow-[0_24px_70px_-16px_rgba(7,15,20,0.55)] backdrop-blur-md"
          >
            <header className="space-y-1">
              <h2 className="font-display text-[22px] font-bold tracking-tight text-[#111927]">
                Connexion
              </h2>
              <p className="text-[13.5px] text-[#55665D]">
                Sélectionnez votre profil pour ouvrir votre espace de travail.
              </p>
            </header>

            {/* Role Segmented Switch */}
            <div className="mt-6">
              <p className="mb-2 text-[12px] font-semibold text-[#47584F]">
                Profil d’accès
              </p>
              <div
                role="tablist"
                aria-label="Choix du rôle"
                className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#EEF2F0] p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={selectedRole === 'directeur_projet'}
                  onClick={() => setSelectedRole('directeur_projet')}
                  className={`flex h-10 items-center justify-center gap-2 rounded-lg px-3 text-[13px] font-semibold transition-all duration-150 whitespace-nowrap ${
                    selectedRole === 'directeur_projet'
                      ? 'bg-white text-[#111927] shadow-xs'
                      : 'text-[#52645B] hover:text-[#111927]'
                  }`}
                >
                  <Shield className="h-4 w-4 shrink-0 text-[#0D5C46]" />
                  <span>Directeur</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={selectedRole === 'responsable_zone'}
                  onClick={() => setSelectedRole('responsable_zone')}
                  className={`flex h-10 items-center justify-center gap-2 rounded-lg px-3 text-[13px] font-semibold transition-all duration-150 whitespace-nowrap ${
                    selectedRole === 'responsable_zone'
                      ? 'bg-white text-[#111927] shadow-xs'
                      : 'text-[#52645B] hover:text-[#111927]'
                  }`}
                >
                  <MapPin className="h-4 w-4 shrink-0 text-[#0D5C46]" />
                  <span>Responsable zone</span>
                </button>
              </div>
            </div>

            {/* Dynamic Role Scope Content */}
            <div className="mt-5">
              {selectedRole === 'directeur_projet' ? (
                <div className="rounded-xl border border-[#DFE6E2] bg-[#F8FAF9] px-4 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-display text-[15px] font-bold text-[#111927]">
                        Directeur de projet
                      </p>
                      <p className="mt-0.5 text-[12.5px] text-[#55665D]">
                        Direction AgriStock · Périmètre national ({sites.length}{' '}
                        sites)
                      </p>
                    </div>
                    <Building2 className="h-4.5 w-4.5 text-[#0D5C46] shrink-0 mt-0.5" />
                  </div>

                  <div className="mt-3.5 border-t border-[#E4EBE7] pt-3 space-y-1.5 text-[12.5px] text-[#3B4C43]">
                    <p>· Consolidation multi-sites, KPIs et exports globaux</p>
                    <p>
                      · Validation des lots du Sas et gestion des formulaires
                      d’enquêtes
                    </p>
                    <p>
                      · Administration des listes, seuils d’alerte et règles de
                      saisie
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-[12px] font-semibold text-[#47584F]">
                    Zone de rattachement
                  </p>
                  <div className="divide-y divide-[#E7ECE9] overflow-hidden rounded-xl border border-[#DCE4DF] bg-white">
                    {zoneProfiles.map((profile) => {
                      const isSelected = activeSession.id === profile.id;
                      return (
                        <button
                          key={profile.id}
                          type="button"
                          onClick={() => setSelectedZoneId(profile.id)}
                          className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors duration-150 ${
                            isSelected
                              ? 'bg-[#EEF7F3]'
                              : 'bg-white hover:bg-[#F7FAF8]'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-[13.5px] font-semibold text-[#111927] truncate">
                              {profile.assignedSiteName}
                            </p>
                            <p className="text-[12px] text-[#5A6C63] truncate">
                              {profile.displayName} · {profile.assignedRegion}
                            </p>
                          </div>
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                              isSelected
                                ? 'border-[#0D5C46] bg-[#0D5C46] text-white'
                                : 'border-[#C8D3CD] bg-white'
                            }`}
                          >
                            {isSelected && <Check className="h-3 w-3" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="border-t border-[#E9EFEA] pt-3 space-y-1 text-[12px] text-[#52645B]">
                    <p>
                      · Accès dédié aux données, KPIs et résultats d’enquêtes de{' '}
                      <strong className="font-semibold text-[#111927]">
                        {activeSession.assignedSiteName}
                      </strong>
                    </p>
                    <p>
                      · Saisie terrain, collecte d’enquêtes et dépôt des lots au
                      Sas
                    </p>
                    <p>
                      · Validation finale et paramètres réservés au Directeur de
                      projet
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Single Dominant Primary CTA */}
            <button
              type="submit"
              className="mt-6 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#101828] px-4 py-2.5 text-[14px] font-semibold text-white transition-colors duration-150 hover:bg-[#1D2939] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#101828] cursor-pointer"
            >
              <span className="truncate">
                Se connecter ·{' '}
                {selectedRole === 'directeur_projet'
                  ? 'Directeur de projet'
                  : activeSession.assignedSiteName}
              </span>
              <ArrowRight className="h-4 w-4 shrink-0" />
            </button>
          </form>
        </section>
      </div>
    </div>
  );
};
