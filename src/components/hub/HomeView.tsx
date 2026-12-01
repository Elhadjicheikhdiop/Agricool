import React, { useMemo } from 'react';
import { ArrowRight, CalendarClock, MapPin } from 'lucide-react';
import { DatabaseState } from '../../types/database';
import {
  computeCompletenessReport,
  getDatabaseLatestDate,
  getRecentJournalEntries,
  getSiteLatestDate,
} from '../../utils/dataIntegrity';

interface HomeViewProps {
  db: DatabaseState;
  onOpenSite: (siteId: string) => void;
  onOpenCompletenessDrawer: () => void;
  onOpenAlertsDrawer: () => void;
  onOpenActivityDrawer: (mode?: 'recent' | 'all') => void;
}

const FRENCH_MONTHS = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
];

const SMALL_FRENCH_NUMBERS: Record<number, string> = {
  1: 'Une',
  2: 'Deux',
  3: 'Trois',
  4: 'Quatre',
  5: 'Cinq',
  6: 'Six',
  7: 'Sept',
  8: 'Huit',
  9: 'Neuf',
  10: 'Dix',
};

function formatFrenchDate(dt: Date): string {
  return `${dt.getDate()} ${FRENCH_MONTHS[dt.getMonth()]} ${dt.getFullYear()}`;
}

function daysBetween(older: Date, newer: Date): number {
  const a = new Date(older.getFullYear(), older.getMonth(), older.getDate()).getTime();
  const b = new Date(newer.getFullYear(), newer.getMonth(), newer.getDate()).getTime();
  return Math.max(0, Math.round((b - a) / 86400000));
}

function formatDaysAgoLabel(days: number): string {
  if (days === 0) return 'Mis à jour aujourd’hui';
  if (days === 1) return 'Mis à jour il y a 1 jour';
  return `Mis à jour il y a ${days} jours`;
}

export const HomeView: React.FC<HomeViewProps> = ({
  db,
  onOpenSite,
  onOpenCompletenessDrawer,
  onOpenAlertsDrawer,
  onOpenActivityDrawer,
}) => {
  const today = useMemo(() => new Date(), []);

  const completeness = useMemo(() => computeCompletenessReport(db), [db]);

  const toVerifyCount = useMemo(
    () => db.alertes.filter((a) => a.etat !== 'Résolue').length,
    [db.alertes]
  );

  const recentEntries = useMemo(
    () => getRecentJournalEntries(db, today),
    [db, today]
  );
  const newSinceYesterday = recentEntries.length;

  const lastUpdatedDate = useMemo(
    () => getDatabaseLatestDate(db, today),
    [db, today]
  );

  const totalColdCapacity = useMemo(
    () =>
      db.sites.reduce((acc, s) => acc + (Number(s.capacite_froid_t) || 0), 0),
    [db.sites]
  );

  const siteCards = useMemo(() => {
    return db.sites.map((site) => {
      const latest = getSiteLatestDate(site, db);
      const daysAgo = daysBetween(latest, today);
      const isUpToDate = daysAgo <= 7;
      return {
        site,
        daysAgo,
        isUpToDate,
      };
    });
  }, [db, today]);

  const verificationPhrase = useMemo(() => {
    if (toVerifyCount === 0) {
      return 'Aucune valeur n’attend de vérification.';
    }
    if (toVerifyCount === 1) {
      return 'Une valeur attend votre vérification.';
    }
    const countWord = SMALL_FRENCH_NUMBERS[toVerifyCount] ?? String(toVerifyCount);
    return `${countWord} valeurs attendent votre vérification.`;
  }, [toVerifyCount]);

  return (
    <div className="flex flex-1 flex-col bg-[#F7F9FA] dark:bg-[#0F1412] lg:h-full lg:min-h-0 lg:overflow-y-auto crm-scroll">
      <div className="mx-auto w-full max-w-[1320px] px-4 py-5 sm:px-6 sm:py-6">
        {/* 1. Executive Synthesis Header (30% Neutral Surface — 10% Brand Green strictly on single Primary CTA) */}
        <section
          aria-label="État général de la banque de données"
          className="rounded-xl border border-[#DCE3E8] dark:border-[#24302A] bg-white dark:bg-[#18201C] p-5 sm:p-7 card-layered reveal-mask"
        >
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-3xl text-left">
              <div className="flex items-center gap-2 text-[12.5px] font-normal text-[#647078] dark:text-[#94A39B]">
                <CalendarClock className="h-3.5 w-3.5 shrink-0 text-[#8C9196]" />
                <span>
                  Dernière mise à jour :{' '}
                  <strong className="font-medium text-[#2A3136] dark:text-[#E6ECE8]">
                    {formatFrenchDate(lastUpdatedDate)}
                  </strong>
                </span>
              </div>

              <h1 className="mt-2.5 font-display text-[22px] sm:text-[28px] font-bold leading-[1.18] tracking-tight text-[#2A3136] dark:text-[#E6ECE8]">
                La banque de données est complète à{' '}
                <span className="tabular-nums">{completeness.pct} %</span>.
              </h1>

              <p className="mt-2 text-[14.5px] font-normal leading-[1.5] text-[#647078] dark:text-[#94A39B]">
                {verificationPhrase} Consultez les indicateurs clés ci-dessous ou
                sélectionnez un site pilote pour inspecter les données terrain.
              </p>
            </div>

            <div className="shrink-0">
              <button
                type="button"
                onClick={
                  completeness.missingCount > 0
                    ? onOpenCompletenessDrawer
                    : onOpenAlertsDrawer
                }
                className="inline-flex h-11 w-full sm:w-auto items-center justify-center gap-2 rounded-lg bg-[#3E7B42] dark:bg-[#5CA661] px-5 py-2.5 text-[14px] font-semibold text-white dark:text-[#0F1412] hover:bg-[#326636] dark:hover:bg-[#4E9653] transition-colors duration-100 cursor-pointer whitespace-nowrap"
              >
                <span>
                  {completeness.missingCount > 0
                    ? 'Compléter les données manquantes'
                    : 'Contrôler les alertes qualité'}
                </span>
                <ArrowRight className="h-4 w-4 shrink-0" />
              </button>
            </div>
          </div>
        </section>

        {/* 2. 4-Column Responsive KPI Grid (4 cols Desktop / 2x2 Tablet / 1 col Mobile) */}
        <section aria-label="Indicateurs de synthèse" className="mt-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {/* KPI 1: Complétude */}
            <button
              type="button"
              onClick={onOpenCompletenessDrawer}
              className="group flex flex-col justify-between rounded-xl border border-[#DCE3E8] dark:border-[#24302A] bg-white dark:bg-[#18201C] p-5 text-left card-layered reveal-mask transition-colors duration-100 hover:border-[#3E7B42] dark:hover:border-[#5CA661]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12.5px] font-normal text-[#647078] dark:text-[#94A39B]">
                  Taux de complétude
                </span>
                <ArrowRight className="h-4 w-4 text-[#8C9196] transition-transform duration-100 group-hover:translate-x-0.5 group-hover:text-[#3E7B42] dark:group-hover:text-[#5CA661]" />
              </div>

              <div className="mt-3">
                <div className="flex items-baseline gap-1.5">
                  <span className="font-display text-[30px] font-bold leading-[1.15] tracking-tight text-[#2A3136] dark:text-[#E6ECE8] tabular-nums">
                    {completeness.pct}
                  </span>
                  <span className="text-[14px] font-normal text-[#647078] dark:text-[#94A39B]">
                    %
                  </span>
                </div>

                <div
                  role="progressbar"
                  aria-valuenow={completeness.pct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Taux de complétude de la banque de données"
                  className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#EDF1F3] dark:bg-[#24302A]"
                >
                  <div
                    className="h-full rounded-full bg-[#3E7B42] dark:bg-[#5CA661] transition-[width] duration-300"
                    style={{ width: `${completeness.pct}%` }}
                  />
                </div>

                <p className="mt-2.5 text-[12.5px] font-normal text-[#647078] dark:text-[#94A39B] tabular-nums">
                  {completeness.filled}/{completeness.total} critères renseignés
                </p>
              </div>
            </button>

            {/* KPI 2: À vérifier */}
            <button
              type="button"
              onClick={onOpenAlertsDrawer}
              className="group flex flex-col justify-between rounded-xl border border-[#DCE3E8] dark:border-[#24302A] bg-white dark:bg-[#18201C] p-5 text-left card-layered reveal-mask transition-colors duration-100 hover:border-[#3E7B42] dark:hover:border-[#5CA661]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12.5px] font-normal text-[#647078] dark:text-[#94A39B]">
                  Valeurs à vérifier
                </span>
                <ArrowRight className="h-4 w-4 text-[#8C9196] transition-transform duration-100 group-hover:translate-x-0.5 group-hover:text-[#3E7B42] dark:group-hover:text-[#5CA661]" />
              </div>

              <div className="mt-3">
                <div className="flex items-baseline gap-1.5">
                  <span
                    className={`font-display text-[30px] font-bold leading-[1.15] tracking-tight tabular-nums ${
                      toVerifyCount > 0
                        ? 'text-[#C2410C] dark:text-[#F59E0B]'
                        : 'text-[#2A3136] dark:text-[#E6ECE8]'
                    }`}
                  >
                    {toVerifyCount}
                  </span>
                  <span className="text-[13.5px] font-normal text-[#647078] dark:text-[#94A39B]">
                    {toVerifyCount <= 1 ? 'alerte' : 'alertes'}
                  </span>
                </div>

                <p className="mt-3 text-[12.5px] font-normal text-[#647078] dark:text-[#94A39B]">
                  {toVerifyCount === 0
                    ? 'Toutes les valeurs sont conformes'
                    : 'Voir les zones concernées'}
                </p>
              </div>
            </button>

            {/* KPI 3: Nouveautés */}
            <button
              type="button"
              onClick={() =>
                onOpenActivityDrawer(newSinceYesterday > 0 ? 'recent' : 'all')
              }
              className="group flex flex-col justify-between rounded-xl border border-[#DCE3E8] dark:border-[#24302A] bg-white dark:bg-[#18201C] p-5 text-left card-layered reveal-mask transition-colors duration-100 hover:border-[#3E7B42] dark:hover:border-[#5CA661]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12.5px] font-normal text-[#647078] dark:text-[#94A39B]">
                  Activité récente
                </span>
                <ArrowRight className="h-4 w-4 text-[#8C9196] transition-transform duration-100 group-hover:translate-x-0.5 group-hover:text-[#3E7B42] dark:group-hover:text-[#5CA661]" />
              </div>

              <div className="mt-3">
                <div className="flex items-baseline gap-1.5">
                  <span className="font-display text-[30px] font-bold leading-[1.15] tracking-tight text-[#2A3136] dark:text-[#E6ECE8] tabular-nums">
                    {newSinceYesterday}
                  </span>
                  <span className="text-[13.5px] font-normal text-[#647078] dark:text-[#94A39B]">
                    {newSinceYesterday <= 1 ? 'saisie' : 'saisies'}
                  </span>
                </div>

                <p className="mt-3 text-[12.5px] font-normal text-[#647078] dark:text-[#94A39B]">
                  {newSinceYesterday === 0
                    ? 'Aucune saisie depuis hier'
                    : 'Reçues depuis hier'}
                </p>
              </div>
            </button>

            {/* KPI 4: Capacité frigorifique */}
            <div className="flex flex-col justify-between rounded-xl border border-[#DCE3E8] dark:border-[#24302A] bg-white dark:bg-[#18201C] p-5 text-left card-layered reveal-mask">
              <span className="text-[12.5px] font-normal text-[#647078] dark:text-[#94A39B]">
                Capacité chaîne du froid
              </span>

              <div className="mt-3">
                <div className="flex items-baseline gap-1.5">
                  <span className="font-display text-[30px] font-bold leading-[1.15] tracking-tight text-[#2A3136] dark:text-[#E6ECE8] tabular-nums">
                    {totalColdCapacity}
                  </span>
                  <span className="text-[13.5px] font-normal text-[#647078] dark:text-[#94A39B]">
                    tonnes
                  </span>
                </div>

                <p className="mt-3 text-[12.5px] font-normal text-[#647078] dark:text-[#94A39B] tabular-nums">
                  Réparties sur {db.sites.length} site
                  {db.sites.length > 1 ? 's' : ''} pilote
                  {db.sites.length > 1 ? 's' : ''}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Choisissez un site (More space above title: mt-7 mb-3) */}
        <section aria-labelledby="home-sites-heading" className="mt-7 pb-4">
          <div className="mb-3 text-left">
            <h2
              id="home-sites-heading"
              className="font-display text-[20px] font-bold leading-[1.2] tracking-tight text-[#2A3136] dark:text-[#E6ECE8]"
            >
              Sites pilotes suivis
            </h2>
            <p className="mt-1 text-[13.5px] font-normal text-[#647078] dark:text-[#94A39B]">
              Sélectionnez un site pour consulter sa fiche complète et ses relevés terrain.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {siteCards.map(({ site, daysAgo, isUpToDate }) => {
              const photo = site.photos[0]?.url;

              return (
                <button
                  key={site.id}
                  type="button"
                  onClick={() => onOpenSite(site.id)}
                  className="group flex flex-col overflow-hidden rounded-xl border border-[#DCE3E8] dark:border-[#24302A] bg-white dark:bg-[#18201C] text-left card-layered transition-colors duration-100 hover:border-[#3E7B42] dark:hover:border-[#5CA661] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3E7B42]"
                >
                  {/* Site Photo */}
                  <div className="h-36 w-full overflow-hidden bg-[#EDF1F3] dark:bg-[#131916]">
                    {photo ? (
                      <img
                        src={photo}
                        alt={site.nom}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-[#8C9196]">
                        <MapPin className="h-7 w-7" />
                      </div>
                    )}
                  </div>

                  {/* Site Identity + Freshness + Status */}
                  <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
                    <div className="text-left">
                      <h3 className="font-display text-[17px] font-bold leading-[1.2] text-[#2A3136] dark:text-[#E6ECE8] group-hover:text-[#3E7B42] dark:group-hover:text-[#5CA661] transition-colors duration-100">
                        {site.nom}
                      </h3>
                      <p className="mt-1 text-[13px] font-normal text-[#647078] dark:text-[#94A39B]">
                        {site.region} · {site.departement}
                      </p>
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#EDF1F3] dark:border-[#24302A] pt-3">
                      <span className="text-[12.5px] font-normal text-[#647078] dark:text-[#94A39B] tabular-nums">
                        {formatDaysAgoLabel(daysAgo)}
                      </span>

                      <span
                        className={`text-[12px] font-semibold whitespace-nowrap shrink-0 ${
                          isUpToDate
                            ? 'text-[#1A3D1D] dark:text-[#A3D9A6]'
                            : 'text-[#C2410C] dark:text-[#F59E0B]'
                        }`}
                      >
                        {isUpToDate ? 'À jour' : 'À actualiser'}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
