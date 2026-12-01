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
    <div className="flex flex-1 flex-col bg-white sm:rounded-2xl sm:border sm:border-[#DCE3DF] lg:h-full lg:min-h-0 lg:overflow-y-auto crm-scroll">
      <div className="mx-auto w-full max-w-[1280px] space-y-6 sm:space-y-8 px-4 py-5 sm:px-8 sm:py-8">
        {/* 1. Grand bandeau bleu */}
        <section
          aria-label="État général de la banque de données"
          className="rounded-2xl bg-gradient-to-br from-[#1D4ED8] via-[#1B45B8] to-[#173A99] px-5 py-6 sm:px-10 sm:py-10 text-white"
        >
          <p className="text-[13px] sm:text-[14px] font-medium text-[#BFDBFE]">
            Plateforme AgriStock
          </p>
          <h1 className="mt-2 max-w-4xl font-display text-[22px] sm:text-[32px] font-bold leading-[1.24] tracking-tight text-white">
            La banque de données est complète à{' '}
            <span className="tabular-nums">{completeness.pct} %</span>.{' '}
            {verificationPhrase}
          </h1>
          <div className="mt-4 sm:mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13.5px] sm:text-[14.5px] text-[#DBEAFE]">
            <CalendarClock className="h-4 w-4 shrink-0 text-[#93C5FD]" />
            <span>
              Dernière mise à jour :{' '}
              <strong className="font-semibold text-white">
                {formatFrenchDate(lastUpdatedDate)}
              </strong>
            </span>
          </div>
        </section>

        {/* 2. Trois grosses tuiles actionnables */}
        <section aria-label="Indicateurs de synthèse">
          <div className="grid grid-cols-1 gap-3.5 sm:gap-5 md:grid-cols-3">
            {/* Tuile 1 : Complétude -> ouvre le détail exact de ce qui reste à compléter */}
            <button
              type="button"
              onClick={onOpenCompletenessDrawer}
              className="group flex flex-col justify-between rounded-2xl border border-[#DCE3DF] bg-white p-4 sm:p-6 text-left transition-colors hover:border-[#1D4ED8] hover:bg-[#FAFBFD]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[15px] sm:text-[15.5px] font-semibold text-[#4D5E55]">
                  Complétude
                </span>
                <ArrowRight className="h-4.5 w-4.5 text-[#8FA096] transition-transform group-hover:translate-x-0.5 group-hover:text-[#1D4ED8]" />
              </div>

              <div className="mt-3.5 sm:mt-5">
                <p className="font-display text-[32px] sm:text-[40px] font-bold leading-none tracking-tight text-[#1A2620] tabular-nums">
                  {completeness.pct} %
                </p>

                <div
                  role="progressbar"
                  aria-valuenow={completeness.pct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Taux de complétude de la banque de données"
                  className="mt-4 h-3 w-full overflow-hidden rounded-full bg-[#E8EEF5]"
                >
                  <div
                    className="h-full rounded-full bg-[#1D4ED8] transition-[width] duration-300"
                    style={{ width: `${completeness.pct}%` }}
                  />
                </div>

                <p className="mt-3 text-[14px] text-[#64756C] tabular-nums">
                  {completeness.missingCount > 0 ? (
                    <>
                      <strong className="font-semibold text-[#1D4ED8]">
                        {completeness.missingCount} élément
                        {completeness.missingCount > 1 ? 's' : ''} à compléter
                      </strong>{' '}
                      · {completeness.filled}/{completeness.total} renseignés
                    </>
                  ) : (
                    <>
                      Tous les critères ({completeness.total}/{completeness.total}) sont renseignés
                    </>
                  )}
                </p>
              </div>
            </button>

            {/* Tuile 2 : À vérifier -> ouvre le tiroir de vérification avec zones exactes */}
            <button
              type="button"
              onClick={onOpenAlertsDrawer}
              className="group flex flex-col justify-between rounded-2xl border border-[#DCE3DF] bg-white p-4 sm:p-6 text-left transition-colors hover:border-[#1D4ED8] hover:bg-[#FAFBFD]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[15px] sm:text-[15.5px] font-semibold text-[#4D5E55]">
                  À vérifier
                </span>
                <ArrowRight className="h-4.5 w-4.5 text-[#8FA096] transition-transform group-hover:translate-x-0.5 group-hover:text-[#1D4ED8]" />
              </div>

              <div className="mt-3.5 sm:mt-5">
                <p
                  className={`font-display text-[32px] sm:text-[40px] font-bold leading-none tracking-tight tabular-nums ${
                    toVerifyCount > 0 ? 'text-[#B45309]' : 'text-[#0D5C46]'
                  }`}
                >
                  {toVerifyCount}
                </p>
                <p className="mt-3 sm:mt-4 text-[14px] sm:text-[14.5px] text-[#64756C]">
                  {toVerifyCount === 0
                    ? 'Toutes les valeurs ont été contrôlées'
                    : toVerifyCount === 1
                    ? 'Valeur à vérifier — voir la zone concernée'
                    : 'Valeurs à vérifier — voir les zones concernées'}
                </p>
              </div>
            </button>

            {/* Tuile 3 : Nouveautés -> ouvre directement l'onglet Depuis hier */}
            <button
              type="button"
              onClick={() =>
                onOpenActivityDrawer(newSinceYesterday > 0 ? 'recent' : 'all')
              }
              className="group flex flex-col justify-between rounded-2xl border border-[#DCE3DF] bg-white p-4 sm:p-6 text-left transition-colors hover:border-[#1D4ED8] hover:bg-[#FAFBFD]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[15px] sm:text-[15.5px] font-semibold text-[#4D5E55]">
                  Nouveautés
                </span>
                <ArrowRight className="h-4.5 w-4.5 text-[#8FA096] transition-transform group-hover:translate-x-0.5 group-hover:text-[#1D4ED8]" />
              </div>

              <div className="mt-3.5 sm:mt-5">
                <p className="font-display text-[32px] sm:text-[40px] font-bold leading-none tracking-tight text-[#1A2620] tabular-nums">
                  {newSinceYesterday}
                </p>
                <p className="mt-3 sm:mt-4 text-[14px] sm:text-[14.5px] text-[#64756C]">
                  {newSinceYesterday === 0
                    ? 'Aucune nouvelle saisie depuis hier'
                    : newSinceYesterday === 1
                    ? 'Saisie reçue depuis hier — voir le détail'
                    : 'Saisies reçues depuis hier — voir le détail'}
                </p>
              </div>
            </button>
          </div>
        </section>

        {/* 3. Choisissez un site : quatre portes d'entrée, sans classement */}
        <section aria-labelledby="home-sites-heading" className="space-y-4 pb-2">
          <div>
            <h2
              id="home-sites-heading"
              className="font-display text-[22px] font-bold tracking-tight text-[#1A2620]"
            >
              Choisissez un site
            </h2>
            <p className="mt-1 text-[14.5px] text-[#64756C]">
              Accédez directement à la fiche et aux données terrain de chaque site pilote.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
            {siteCards.map(({ site, daysAgo, isUpToDate }) => {
              const photo = site.photos[0]?.url;

              return (
                <button
                  key={site.id}
                  type="button"
                  onClick={() => onOpenSite(site.id)}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-[#DCE3DF] bg-white text-left transition-colors hover:border-[#1D4ED8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                >
                  {/* Site Photo */}
                  <div className="h-36 w-full overflow-hidden bg-[#EEF3F7]">
                    {photo ? (
                      <img
                        src={photo}
                        alt={site.nom}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-[#728279]">
                        <MapPin className="h-7 w-7" />
                      </div>
                    )}
                  </div>

                  {/* Site Identity + Freshness + Status */}
                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div>
                      <h3 className="font-display text-[19px] font-bold text-[#1A2620] group-hover:text-[#1D4ED8] transition-colors">
                        {site.nom}
                      </h3>
                      <p className="mt-1 text-[13.5px] text-[#64756C]">
                        {site.region} · {site.departement}
                      </p>
                    </div>

                    <div className="mt-5 flex items-center justify-between gap-2 border-t border-[#EDF1EE] pt-3.5">
                      <span className="text-[13.5px] text-[#5F7067] tabular-nums">
                        {formatDaysAgoLabel(daysAgo)}
                      </span>

                      <span
                        className={`text-[12.5px] font-semibold whitespace-nowrap shrink-0 ${
                          isUpToDate ? 'text-[#0D5C46]' : 'text-[#B45309]'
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
