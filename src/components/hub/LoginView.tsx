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
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#3E7B42] text-white shadow-sm ring-1 ring-white/15">
              <Box className="h-5 w-5" />
            </div>
            <span className="font-display text-[19px] font-bold tracking-tight whitespace-nowrap">
              AgriStock
            </span>
          </div>

          <div className="mt-5 lg:mt-0 space-y-3 sm:space-y-4 text-left">
            <h1 className="font-display text-[26px] sm:text-[42px] font-bold leading-[1.15] tracking-tight text-white [text-wrap:balance]">
              Suivi post-récolte et chaîne du froid.
            </h1>
            <p className="max-w-[46ch] text-[14px] sm:text-[15.5px] font-normal leading-[1.5] text-[#D8E2E7]">
              Base centrale de pilotage des sites frigorifiques, productions,
              organisations de producteurs, pertes post-récolte et enquêtes
              terrain.
            </p>
          </div>

          <div className="hidden lg:flex items-center gap-3 border-t border-white/15 pt-5 text-[12.5px] font-normal text-[#CBD7DE] tabular-nums">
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
        <section className="w-full max-w-[456px] self-center lg:self-auto">
          <form
            onSubmit={handleSubmit}
            className="rounded-2xl border border-[#DCE3E8]/60 bg-white/[0.98] p-6 sm:p-8 card-layered backdrop-blur-md text-left"
          >
            <header className="space-y-1">
              <h2 className="font-display text-[22px] font-bold leading-[1.18] tracking-tight text-[#2A3136]">
                Connexion
              </h2>
              <p className="text-[13.5px] font-normal text-[#647078]">
                Sélectionnez votre profil pour accéder à votre espace de travail.
              </p>
            </header>

            {/* Role Segmented Switch */}
            <div className="mt-6">
              <p className="mb-2 text-[12px] font-medium text-[#647078]">
                Profil d’accès
              </p>
              <div
                role="tablist"
                aria-label="Choix du rôle"
                className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#EDF1F3] p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={selectedRole === 'directeur_projet'}
                  onClick={() => setSelectedRole('directeur_projet')}
                  className={`flex h-10 items-center justify-center gap-2 rounded-lg px-3 text-[13px] font-semibold transition-all duration-100 whitespace-nowrap ${
                    selectedRole === 'directeur_projet'
                      ? 'bg-white text-[#2A3136] shadow-xs'
                      : 'text-[#647078] hover:text-[#2A3136]'
                  }`}
                >
                  <Shield className="h-4 w-4 shrink-0 text-[#3E7B42]" />
                  <span>Directeur</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={selectedRole === 'responsable_zone'}
                  onClick={() => setSelectedRole('responsable_zone')}
                  className={`flex h-10 items-center justify-center gap-2 rounded-lg px-3 text-[13px] font-semibold transition-all duration-100 whitespace-nowrap ${
                    selectedRole === 'responsable_zone'
                      ? 'bg-white text-[#2A3136] shadow-xs'
                      : 'text-[#647078] hover:text-[#2A3136]'
                  }`}
                >
                  <MapPin className="h-4 w-4 shrink-0 text-[#3E7B42]" />
                  <span>Responsable zone</span>
                </button>
              </div>
            </div>

            {/* Dynamic Role Scope Content */}
            <div className="mt-5">
              {selectedRole === 'directeur_projet' ? (
                <div className="rounded-xl border border-[#DCE3E8] bg-[#F7F9FA] px-4 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-display text-[15px] font-bold text-[#2A3136]">
                        Directeur de projet
                      </p>
                      <p className="mt-0.5 text-[12.5px] font-normal text-[#647078]">
                        Direction AgriStock · Périmètre national ({sites.length}{' '}
                        sites)
                      </p>
                    </div>
                    <Building2 className="h-4.5 w-4.5 text-[#3E7B42] shrink-0 mt-0.5" />
                  </div>

                  <div className="mt-3.5 border-t border-[#DCE3E8] pt-3 space-y-1.5 text-[12.5px] font-normal text-[#2A3136]">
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
                  <p className="text-[12px] font-medium text-[#647078]">
                    Zone de rattachement
                  </p>
                  <div className="divide-y divide-[#DCE3E8] overflow-hidden rounded-xl border border-[#DCE3E8] bg-white">
                    {zoneProfiles.map((profile) => {
                      const isSelected = activeSession.id === profile.id;
                      return (
                        <button
                          key={profile.id}
                          type="button"
                          onClick={() => setSelectedZoneId(profile.id)}
                          className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors duration-100 ${
                            isSelected
                              ? 'bg-[#EBF4EC]'
                              : 'bg-white hover:bg-[#F7F9FA]'
                          }`}
                        >
                          <div className="min-w-0">
                            <p
                              className={`text-[13.5px] font-semibold truncate ${
                                isSelected ? 'text-[#1A3D1D]' : 'text-[#2A3136]'
                              }`}
                            >
                              {profile.assignedSiteName}
                            </p>
                            <p className="text-[12px] font-normal text-[#647078] truncate">
                              {profile.displayName} · {profile.assignedRegion}
                            </p>
                          </div>
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors duration-100 ${
                              isSelected
                                ? 'border-[#3E7B42] bg-[#3E7B42] text-white'
                                : 'border-[#C9D2D7] bg-white'
                            }`}
                          >
                            {isSelected && <Check className="h-3 w-3" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="border-t border-[#EDF1F3] pt-3 space-y-1 text-[12px] font-normal text-[#647078]">
                    <p>
                      · Accès dédié aux données, KPIs et résultats d’enquêtes de{' '}
                      <strong className="font-semibold text-[#2A3136]">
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

            {/* Oversized Landing Primary CTA (Detail #16: 54px height, 16px text, forest green #3E7B42) */}
            <button
              type="submit"
              className="mt-6 flex h-[54px] w-full items-center justify-center gap-2.5 rounded-xl bg-[#3E7B42] px-6 text-[16px] font-semibold text-white transition-colors duration-100 hover:bg-[#326636] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3E7B42] cursor-pointer"
            >
              <span className="truncate">
                Accéder au tableau de bord
              </span>
              <ArrowRight className="h-4.5 w-4.5 shrink-0" />
            </button>
          </form>
        </section>
      </div>
    </div>
  );
};
