import React, { useState } from 'react';
import { ExternalLink, X } from 'lucide-react';
import {
  AlerteRecord,
  AnyRecord,
  CropName,
  DataSettings,
  DatabaseState,
  DictionnaireRecord,
  FormationRecord,
  JournalRecord,
  OrganisationRecord,
  PertePratiques,
  PerteRecord,
  PrixRecord,
  ProductionRecord,
  SiteRecord,
  TableKey,
} from '../../types/database';
import { MONTHS_FR } from '../../data/databaseSeed';
import {
  TABLE_META,
  TABLE_ORDER,
  fmtNum,
  getRecordCode,
  getRecordTitle,
} from '../../utils/tableConfig';

interface RecordFormModalProps {
  open: boolean;
  table: TableKey;
  db: DatabaseState;
  settings: DataSettings;
  presetSiteId?: string;
  onClose: () => void;
  onCreate: (table: TableKey, record: AnyRecord) => void;
}

const todayIso = () => new Date().toISOString().slice(0, 10);

export const RecordFormModal: React.FC<RecordFormModalProps> = ({
  open,
  table,
  db,
  settings,
  presetSiteId,
  onClose,
  onCreate,
}) => {
  const defaultSite =
    db.sites.find((s) => s.id === presetSiteId) ?? db.sites[0];

  const [siteId, setSiteId] = useState(defaultSite?.id ?? '');
  const [culture, setCulture] = useState<CropName>(
    settings.lists.cultures[0] ?? 'Oignon'
  );

  // Sites fields
  const [nom, setNom] = useState('');
  const [region, setRegion] = useState('Saint-Louis');
  const [departement, setDepartement] = useState('');
  const [commune, setCommune] = useState('');
  const [lat, setLat] = useState('15.5000');
  const [lng, setLng] = useState('-16.1000');
  const [accessibilite, setAccessibilite] =
    useState<SiteRecord['accessibilite']>('Bitume direct');
  const [foncier, setFoncier] =
    useState<SiteRecord['foncier']>('Délibération communale');
  const [eau, setEau] = useState<SiteRecord['eau']>('Forage dédié');
  const [electricite, setElectricite] =
    useState<SiteRecord['electricite']>('Senelec + Solaire');
  const [infrastructures, setInfrastructures] = useState('');
  const [chambreFroide, setChambreFroide] =
    useState<SiteRecord['chambre_froide']>('En installation');
  const [capaciteFroid, setCapaciteFroid] = useState('100');
  const [coordinateur, setCoordinateur] = useState('');

  // Productions fields
  const [campagne, setCampagne] = useState(
    settings.lists.campagnes[0] ?? '2026 (Contre-saison)'
  );
  const [superficie, setSuperficie] = useState('25');
  const [rendement, setRendement] = useState('24');
  const [volume, setVolume] = useState('600');
  const [moisRecolte, setMoisRecolte] = useState<string[]>(['Mars', 'Avril']);

  // Organisations fields
  const [orgType, setOrgType] = useState<OrganisationRecord['type']>(
    settings.lists.types_op[0] ?? 'Coopérative'
  );
  const [membres, setMembres] = useState('120');
  const [femmes, setFemmes] = useState('65');
  const [jeunes, setJeunes] = useState('40');
  const [contact, setContact] = useState('+221 77 ');
  const [responsable, setResponsable] = useState('');
  const [orgFilieres, setOrgFilieres] = useState<string[]>([
    settings.lists.cultures[0] ?? 'Oignon',
  ]);

  // Custom dropdown fields + validation error
  const tableCustomLists = (settings.customLists ?? []).filter(
    (l) => l.table === table
  );
  const [customValues, setCustomValues] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  // Pertes fields
  const [taux, setTaux] = useState('15');
  const [etape, setEtape] = useState<PerteRecord['etape']>(
    settings.lists.etapes_perte[3] ?? settings.lists.etapes_perte[0] ?? 'Stockage'
  );
  const [sechage, setSechage] = useState<PertePratiques['sechage']>(
    settings.lists.pratiques_sechage[0] ?? 'Claies ventilées'
  );
  const [tri, setTri] = useState<PertePratiques['tri']>(
    settings.lists.pratiques_tri[0] ?? 'Tri systématique'
  );
  const [calibrage, setCalibrage] = useState<PertePratiques['calibrage']>(
    settings.lists.pratiques_calibrage[0] ?? 'Calibrage 3 calibres'
  );
  const [conditionnement, setConditionnement] =
    useState<PertePratiques['conditionnement']>(
      settings.lists.pratiques_conditionnement[0] ?? 'Sacs filet 25 kg'
    );
  const [cause, setCause] = useState('');
  const [definition, setDefinition] = useState('');
  const [source, setSource] = useState('Enquêtes terrain');

  // Prix fields
  const [prixSaison, setPrixSaison] = useState('215');
  const [prixHorsSaison, setPrixHorsSaison] = useState('420');
  const [circuits, setCircuits] = useState('Coopérative groupée, Marchés urbains');
  const [marches, setMarches] = useState('Dakar, Thiès');
  const [acteurs, setActeurs] = useState('Coopérative locale, Grossistes');

  // Formations fields
  const [theme, setTheme] = useState('');
  const [domaine, setDomaine] = useState<FormationRecord['domaine']>(
    settings.lists.domaines_formation[0] ?? 'Post-récolte'
  );
  const [priorite, setPriorite] = useState<FormationRecord['priorite']>('Haute');
  const [profil, setProfil] = useState('Producteurs et responsables OP');
  const [effectif, setEffectif] = useState('50');
  const [partFemmes, setPartFemmes] = useState('55');

  // Alertes / Journal / Dictionnaire fields
  const [targetTable, setTargetTable] = useState<TableKey>('productions');
  const [ligneCode, setLigneCode] = useState('');
  const [alerteType, setAlerteType] =
    useState<AlerteRecord['type']>('Seuil critique');
  const [severite, setSeverite] = useState<AlerteRecord['severite']>('Majeure');
  const [message, setMessage] = useState('');
  const [champ, setChamp] = useState('');
  const [ancienneVal, setAncienneVal] = useState('');
  const [nouvelleVal, setNouvelleVal] = useState('');
  const [motif, setMotif] = useState('');
  const [format, setFormat] = useState<DictionnaireRecord['format']>('Texte');
  const [regle, setRegle] = useState('');

  if (!open) return null;

  const meta = TABLE_META[table];
  const selectedSite = db.sites.find((s) => s.id === siteId) ?? db.sites[0];
  const seq = String(db[table].length + 1).padStart(2, '0');
  const id = `${table}-${Date.now()}`;

  const toggleMonth = (m: string) => {
    setMoisRecolte((prev) =>
      prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m]
    );
  };

  const splitTags = (s: string) =>
    s
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    // Build custom_fields map if any custom dropdowns exist for this table
    const cleanedCustomFields: Record<string, string> = {};
    for (const def of tableCustomLists) {
      const val = customValues[def.id] ?? def.options[0] ?? '';
      if (val) cleanedCustomFields[def.id] = val;
    }
    const customFieldsPatch =
      Object.keys(cleanedCustomFields).length > 0
        ? { custom_fields: cleanedCustomFields }
        : {};

    // Strict coherence & non-empty validation before saving
    if (table === 'sites') {
      if (!nom.trim() || !region.trim()) {
        setFormError('Le nom du site et la région sont obligatoires.');
        return;
      }
      if (Number(capaciteFroid) < 0) {
        setFormError('La capacité froid ne peut pas être négative.');
        return;
      }
    }
    if (table === 'productions') {
      if (!selectedSite) {
        setFormError('Sélectionnez un site valide.');
        return;
      }
      if (Number(superficie) <= 0 || Number(rendement) <= 0 || Number(volume) <= 0) {
        setFormError('La superficie, le rendement et le volume doivent être strictement supérieurs à 0.');
        return;
      }
    }
    if (table === 'organisations') {
      const m = Number(membres);
      const f = Number(femmes);
      const j = Number(jeunes);
      if (!nom.trim()) {
        setFormError('Le nom de l’organisation est obligatoire.');
        return;
      }
      if (m <= 0 || f < 0 || j < 0) {
        setFormError('Les effectifs doivent être des nombres positifs (membres > 0).');
        return;
      }
      if (f > m) {
        setFormError(`Incohérence : le nombre de femmes (${f}) dépasse le total des membres (${m}).`);
        return;
      }
      if (j > m) {
        setFormError(`Incohérence : le nombre de jeunes (${j}) dépasse le total des membres (${m}).`);
        return;
      }
    }
    if (table === 'pertes') {
      const t = Number(taux);
      if (Number.isNaN(t) || t < 0 || t > 100) {
        setFormError('Le taux de pertes doit être compris entre 0 % et 100 %.');
        return;
      }
    }
    if (table === 'prix') {
      if (Number(prixSaison) <= 0 || Number(prixHorsSaison) <= 0) {
        setFormError('Les prix saison et hors-saison doivent être supérieurs à 0 FCFA/kg.');
        return;
      }
    }
    if (table === 'formations') {
      if (!theme.trim()) {
        setFormError('Le thème de la formation est obligatoire.');
        return;
      }
      if (Number(effectif) <= 0) {
        setFormError('L’effectif prévu doit être supérieur à 0.');
        return;
      }
      if (Number(partFemmes) < 0 || Number(partFemmes) > 100) {
        setFormError('La part de femmes doit être comprise entre 0 % et 100 %.');
        return;
      }
    }

    let rec: AnyRecord;

    switch (table) {
      case 'sites':
        rec = {
          id,
          code: `SITE-${seq}`,
          nom: nom.trim(),
          region: region.trim(),
          departement: departement.trim() || region.trim(),
          commune: commune.trim() || nom.trim(),
          gps_lat: Number(lat) || 15.0,
          gps_lng: Number(lng) || -16.0,
          accessibilite,
          foncier,
          eau,
          electricite,
          infrastructures: infrastructures.trim() || 'Hangar de stockage en préparation',
          chambre_froide: chambreFroide,
          capacite_froid_t: Math.max(0, Number(capaciteFroid) || 0),
          coordinateur: coordinateur.trim() || 'Coordinateur régional',
          date_maj: todayIso(),
          observations: '',
          photos: [],
          ...customFieldsPatch,
        } as SiteRecord;
        break;

      case 'productions':
        rec = {
          id,
          code: `PROD-2026-${seq}`,
          site_id: selectedSite?.id ?? '',
          site_nom: selectedSite?.nom ?? '',
          campagne,
          culture,
          superficie: Number(superficie) || 0,
          rendement: Number(rendement) || 0,
          volume: Number(volume) || 0,
          mois_recolte: moisRecolte.length > 0 ? moisRecolte : ['Mars'],
          source: 'Saisie directe base',
          date_releve: todayIso(),
          ...customFieldsPatch,
        } as ProductionRecord;
        break;

      case 'organisations':
        rec = {
          id,
          code: `OP-${seq}`,
          site_id: selectedSite?.id ?? '',
          site_nom: selectedSite?.nom ?? '',
          type: orgType,
          nom: nom.trim(),
          membres: Number(membres) || 0,
          femmes: Number(femmes) || 0,
          jeunes: Number(jeunes) || 0,
          contact: contact.trim(),
          responsable: responsable.trim() || 'Responsable OP',
          filieres:
            orgFilieres.length > 0
              ? orgFilieres
              : [settings.lists.cultures[0] ?? 'Oignon'],
          date_maj: todayIso(),
          ...customFieldsPatch,
        } as OrganisationRecord;
        break;

      case 'pertes':
        rec = {
          id,
          code: `PR-2026-${seq}`,
          site_id: selectedSite?.id ?? '',
          site_nom: selectedSite?.nom ?? '',
          culture,
          taux: Number(taux) || 0,
          etape,
          pratiques: { sechage, tri, calibrage, conditionnement },
          cause_principale: cause.trim() || 'Observation terrain',
          date_observation: todayIso(),
          ...customFieldsPatch,
        } as PerteRecord;
        break;

      case 'prix':
        rec = {
          id,
          code: `PRX-2026-${seq}`,
          site_id: selectedSite?.id ?? '',
          site_nom: selectedSite?.nom ?? '',
          culture,
          prix_saison: Number(prixSaison) || 0,
          prix_hors_saison: Number(prixHorsSaison) || 0,
          circuits: splitTags(circuits),
          marches: splitTags(marches),
          acteurs: splitTags(acteurs),
          date_releve: todayIso(),
          ...customFieldsPatch,
        } as PrixRecord;
        break;

      case 'formations':
        rec = {
          id,
          code: `FRM-2026-${seq}`,
          site_id: selectedSite?.id ?? '',
          site_nom: selectedSite?.nom ?? '',
          theme: theme.trim(),
          domaine,
          priorite,
          profil: profil.trim() || 'Producteurs',
          effectif: Number(effectif) || 0,
          part_femmes_pct: Number(partFemmes) || 50,
          date_recensement: todayIso(),
          ...customFieldsPatch,
        } as FormationRecord;
        break;

      case 'alertes':
        rec = {
          id,
          code: `ALR-2026-${seq}`,
          table: targetTable,
          ligne: ligneCode.trim() || 'GENERAL',
          type: alerteType,
          severite,
          message: message.trim() || 'Anomalie signalée pour vérification.',
          etat: 'Ouverte',
          date: todayIso(),
          responsable: responsable.trim() || 'Analyste de données',
        } as AlerteRecord;
        break;

      case 'journal':
        rec = {
          id,
          table: targetTable,
          ligne: ligneCode.trim() || 'MANUEL',
          champ: champ.trim() || 'champ',
          ancienne_valeur: ancienneVal.trim() || '—',
          nouvelle_valeur: nouvelleVal.trim() || '—',
          motif: motif.trim() || 'Entrée consignée manuellement.',
          auteur: 'Analyste de données',
          date: `${todayIso()} ${new Date().toTimeString().slice(0, 5)}`,
        } as JournalRecord;
        break;

      case 'dictionnaire':
        rec = {
          id,
          table: targetTable,
          champ: champ.trim() || 'nouvelle_variable',
          definition: definition.trim() || 'Définition de la variable',
          format,
          source: source.trim() || 'Terrain',
          regle: regle.trim() || 'Champ requis',
          frequence: 'Mensuelle',
          obligatoire: true,
        } as DictionnaireRecord;
        break;
    }

    onCreate(table, rec);
    onClose();
  };

  const inputCls =
    'w-full rounded-lg border border-[#CBD4CF] bg-white px-3 py-2 text-[13px] text-[#1A2620] focus:border-[#0D5C46] focus:outline-none';
  const labelCls = 'block mb-1 text-[12px] font-semibold text-[#3C4E44]';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#141A17]/50 p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#DCE3DF] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#E7ECE9] px-5 py-3.5">
          <div>
            <p className="text-[11.5px] font-semibold text-[#0D5C46]">
              {meta.label}
            </p>
            <h3 className="font-display text-[17px] font-bold text-[#1A2620]">
              {meta.addButtonLabel}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="rounded-lg p-1.5 text-[#728279] hover:bg-[#F3F5F4]"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-4 crm-scroll">
          {table === 'sites' && (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label className={labelCls}>Nom du site *</label>
                <input required value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Ex. Podor-Fanaye" className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Région *</label>
                <input required value={region} onChange={(e) => setRegion(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Département</label>
                <input value={departement} onChange={(e) => setDepartement(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Commune</label>
                <input value={commune} onChange={(e) => setCommune(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>GPS Latitude</label>
                <input type="number" step="any" value={lat} onChange={(e) => setLat(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>GPS Longitude</label>
                <input type="number" step="any" value={lng} onChange={(e) => setLng(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Accessibilité</label>
                <select value={accessibilite} onChange={(e) => setAccessibilite(e.target.value as SiteRecord['accessibilite'])} className={inputCls}>
                  <option>Bitume direct</option>
                  <option>Piste praticable toute saison</option>
                  <option>Piste saisonnière</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Statut foncier</label>
                <select value={foncier} onChange={(e) => setFoncier(e.target.value as SiteRecord['foncier'])} className={inputCls}>
                  <option>Titre foncier</option>
                  <option>Délibération communale</option>
                  <option>Bail emphytéotique</option>
                  <option>En cours de régularisation</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Eau</label>
                <select value={eau} onChange={(e) => setEau(e.target.value as SiteRecord['eau'])} className={inputCls}>
                  <option>Forage + réseau</option>
                  <option>Forage dédié</option>
                  <option>Réseau SDE/SONES</option>
                  <option>Limitée</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Électricité</label>
                <select value={electricite} onChange={(e) => setElectricite(e.target.value as SiteRecord['electricite'])} className={inputCls}>
                  <option>Senelec + Solaire</option>
                  <option>Solaire autonome</option>
                  <option>Senelec seul</option>
                  <option>En raccordement</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Chambre froide</label>
                <select value={chambreFroide} onChange={(e) => setChambreFroide(e.target.value as SiteRecord['chambre_froide'])} className={inputCls}>
                  <option>Opérationnelle (solaire)</option>
                  <option>En installation</option>
                  <option>Planifiée</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Capacité froid (t)</label>
                <input type="number" value={capaciteFroid} onChange={(e) => setCapaciteFroid(e.target.value)} className={inputCls} />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls}>Infrastructures</label>
                <input value={infrastructures} onChange={(e) => setInfrastructures(e.target.value)} placeholder="Hangar, chambre froide, quai de pesée…" className={inputCls} />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls}>Coordinateur</label>
                <input value={coordinateur} onChange={(e) => setCoordinateur(e.target.value)} placeholder="Nom du coordinateur" className={inputCls} />
              </div>
            </div>
          )}

          {table === 'productions' && (
            <div className="space-y-3.5">
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className={labelCls}>Site *</label>
                  <select value={siteId} onChange={(e) => setSiteId(e.target.value)} className={inputCls}>
                    {db.sites.map((s) => (
                      <option key={s.id} value={s.id}>{s.nom}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Culture *</label>
                  <select value={culture} onChange={(e) => setCulture(e.target.value as CropName)} className={inputCls}>
                    {settings.lists.cultures.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Superficie (ha) *</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={superficie}
                    onChange={(e) => {
                      setSuperficie(e.target.value);
                      const v = (Number(e.target.value) || 0) * (Number(rendement) || 0);
                      setVolume(String(Math.round(v * 10) / 10));
                    }}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Rendement (t/ha) *</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={rendement}
                    onChange={(e) => {
                      setRendement(e.target.value);
                      const v = (Number(superficie) || 0) * (Number(e.target.value) || 0);
                      setVolume(String(Math.round(v * 10) / 10));
                    }}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Volume (t) *</label>
                  <input type="number" step="any" required value={volume} onChange={(e) => setVolume(e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label className={labelCls}>Campagne</label>
                  <select value={campagne} onChange={(e) => setCampagne(e.target.value)} className={inputCls}>
                    {settings.lists.campagnes.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className={labelCls}>Mois de récolte (sélection multiple)</label>
                <div className="flex flex-wrap gap-1.5">
                  {MONTHS_FR.map((m) => {
                    const active = moisRecolte.includes(m);
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => toggleMonth(m)}
                        className={`rounded-md border px-2.5 py-1 text-[12px] font-medium transition-colors ${
                          active
                            ? 'border-[#0D5C46] bg-[#D6F0E5] text-[#0B4635]'
                            : 'border-[#D7DFDA] bg-white text-[#4D5E55] hover:border-[#0D5C46]'
                        }`}
                      >
                        {m}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {table === 'organisations' && (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className={labelCls}>Nom de l’organisation *</label>
                <input required value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Ex. Coopérative Maraîchère…" className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Type *</label>
                <select value={orgType} onChange={(e) => setOrgType(e.target.value)} className={inputCls}>
                  {settings.lists.types_op.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Site *</label>
                <select value={siteId} onChange={(e) => setSiteId(e.target.value)} className={inputCls}>
                  {db.sites.map((s) => (
                    <option key={s.id} value={s.id}>{s.nom}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Membres *</label>
                <input type="number" required value={membres} onChange={(e) => setMembres(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Femmes *</label>
                <input type="number" required value={femmes} onChange={(e) => setFemmes(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Jeunes (&lt; 35 ans) *</label>
                <input type="number" required value={jeunes} onChange={(e) => setJeunes(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Contact (Téléphone) *</label>
                <input required value={contact} onChange={(e) => setContact(e.target.value)} className={inputCls} />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls}>Responsable</label>
                <input value={responsable} onChange={(e) => setResponsable(e.target.value)} className={inputCls} />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls}>Filières concernées (sélection multiple)</label>
                <div className="flex flex-wrap gap-1.5">
                  {settings.lists.cultures.map((c) => {
                    const active = orgFilieres.includes(c);
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() =>
                          setOrgFilieres((prev) =>
                            prev.includes(c)
                              ? prev.length > 1
                                ? prev.filter((x) => x !== c)
                                : prev
                              : [...prev, c]
                          )
                        }
                        className={`rounded-md border px-2.5 py-1 text-[12px] font-medium transition-colors ${
                          active
                            ? 'border-[#0D5C46] bg-[#D6F0E5] text-[#0B4635]'
                            : 'border-[#D7DFDA] bg-white text-[#4D5E55] hover:border-[#0D5C46]'
                        }`}
                      >
                        {c}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {table === 'pertes' && (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label className={labelCls}>Site *</label>
                <select value={siteId} onChange={(e) => setSiteId(e.target.value)} className={inputCls}>
                  {db.sites.map((s) => (
                    <option key={s.id} value={s.id}>{s.nom}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Culture *</label>
                <select value={culture} onChange={(e) => setCulture(e.target.value as CropName)} className={inputCls}>
                  {settings.lists.cultures.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Taux de pertes (%) *</label>
                <input type="number" step="any" required value={taux} onChange={(e) => setTaux(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Étape *</label>
                <select value={etape} onChange={(e) => setEtape(e.target.value)} className={inputCls}>
                  {settings.lists.etapes_perte.map((e) => (
                    <option key={e} value={e}>{e}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Pratique · Séchage</label>
                <select value={sechage} onChange={(e) => setSechage(e.target.value)} className={inputCls}>
                  {settings.lists.pratiques_sechage.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Pratique · Tri</label>
                <select value={tri} onChange={(e) => setTri(e.target.value)} className={inputCls}>
                  {settings.lists.pratiques_tri.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Pratique · Calibrage</label>
                <select value={calibrage} onChange={(e) => setCalibrage(e.target.value)} className={inputCls}>
                  {settings.lists.pratiques_calibrage.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Pratique · Conditionnement</label>
                <select value={conditionnement} onChange={(e) => setConditionnement(e.target.value)} className={inputCls}>
                  {settings.lists.pratiques_conditionnement.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls}>Cause principale</label>
                <input value={cause} onChange={(e) => setCause(e.target.value)} placeholder="Observation terrain…" className={inputCls} />
              </div>
            </div>
          )}

          {table === 'prix' && (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label className={labelCls}>Site *</label>
                <select value={siteId} onChange={(e) => setSiteId(e.target.value)} className={inputCls}>
                  {db.sites.map((s) => (
                    <option key={s.id} value={s.id}>{s.nom}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Culture *</label>
                <select value={culture} onChange={(e) => setCulture(e.target.value as CropName)} className={inputCls}>
                  {settings.lists.cultures.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Prix saison (FCFA/kg) *</label>
                <input type="number" required value={prixSaison} onChange={(e) => setPrixSaison(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Prix hors-saison (FCFA/kg) *</label>
                <input type="number" required value={prixHorsSaison} onChange={(e) => setPrixHorsSaison(e.target.value)} className={inputCls} />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls}>Circuits (cliquez ou saisissez séparés par virgules)</label>
                <input value={circuits} onChange={(e) => setCircuits(e.target.value)} className={inputCls} />
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {settings.lists.circuits_vente.map((c) => {
                    const selected = splitTags(circuits).includes(c);
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() => {
                          const list = splitTags(circuits);
                          const next = selected
                            ? list.filter((x) => x !== c)
                            : [...list, c];
                          setCircuits(next.join(', '));
                        }}
                        className={`rounded-md border px-2 py-0.5 text-[11.5px] font-medium transition-colors ${
                          selected
                            ? 'border-[#0D5C46] bg-[#D6F0E5] text-[#0B4635]'
                            : 'border-[#DCE3DF] bg-[#F8FAF9] text-[#55665D] hover:border-[#0D5C46]'
                        }`}
                      >
                        {c}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls}>Marchés (cliquez ou saisissez séparés par virgules)</label>
                <input value={marches} onChange={(e) => setMarches(e.target.value)} className={inputCls} />
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {settings.lists.marches_destination.map((m) => {
                    const selected = splitTags(marches).includes(m);
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          const list = splitTags(marches);
                          const next = selected
                            ? list.filter((x) => x !== m)
                            : [...list, m];
                          setMarches(next.join(', '));
                        }}
                        className={`rounded-md border px-2 py-0.5 text-[11.5px] font-medium transition-colors ${
                          selected
                            ? 'border-[#0D5C46] bg-[#D6F0E5] text-[#0B4635]'
                            : 'border-[#DCE3DF] bg-[#F8FAF9] text-[#55665D] hover:border-[#0D5C46]'
                        }`}
                      >
                        {m}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls}>Acteurs (séparés par virgules)</label>
                <input value={acteurs} onChange={(e) => setActeurs(e.target.value)} className={inputCls} />
              </div>
            </div>
          )}

          {table === 'formations' && (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className={labelCls}>Thème *</label>
                <input required value={theme} onChange={(e) => setTheme(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Site *</label>
                <select value={siteId} onChange={(e) => setSiteId(e.target.value)} className={inputCls}>
                  {db.sites.map((s) => (
                    <option key={s.id} value={s.id}>{s.nom}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Domaine</label>
                <select value={domaine} onChange={(e) => setDomaine(e.target.value)} className={inputCls}>
                  {settings.lists.domaines_formation.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Priorité</label>
                <select value={priorite} onChange={(e) => setPriorite(e.target.value as FormationRecord['priorite'])} className={inputCls}>
                  <option>Haute</option>
                  <option>Moyenne</option>
                  <option>Normale</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Effectif prévu *</label>
                <input type="number" required value={effectif} onChange={(e) => setEffectif(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Profil bénéficiaires *</label>
                <input required value={profil} onChange={(e) => setProfil(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Part femmes estimée (%)</label>
                <input type="number" value={partFemmes} onChange={(e) => setPartFemmes(e.target.value)} className={inputCls} />
              </div>
            </div>
          )}

          {table === 'alertes' && (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label className={labelCls}>Table concernée</label>
                <select value={targetTable} onChange={(e) => setTargetTable(e.target.value as TableKey)} className={inputCls}>
                  {TABLE_ORDER.map((k) => (
                    <option key={k} value={k}>{TABLE_META[k].label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Code ligne *</label>
                <input required value={ligneCode} onChange={(e) => setLigneCode(e.target.value)} placeholder="Ex. PROD-2026-07" className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Type d’alerte</label>
                <select value={alerteType} onChange={(e) => setAlerteType(e.target.value as AlerteRecord['type'])} className={inputCls}>
                  <option>Seuil critique</option>
                  <option>Cohérence</option>
                  <option>Complétude</option>
                  <option>Doublon</option>
                  <option>Écart cible</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Gravité</label>
                <select value={severite} onChange={(e) => setSeverite(e.target.value as AlerteRecord['severite'])} className={inputCls}>
                  <option>Critique</option>
                  <option>Majeure</option>
                  <option>Mineure</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls}>Message *</label>
                <textarea required rows={3} value={message} onChange={(e) => setMessage(e.target.value)} className={inputCls} />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls}>Responsable</label>
                <input value={responsable} onChange={(e) => setResponsable(e.target.value)} className={inputCls} />
              </div>
            </div>
          )}

          {table === 'journal' && (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label className={labelCls}>Table</label>
                <select value={targetTable} onChange={(e) => setTargetTable(e.target.value as TableKey)} className={inputCls}>
                  {TABLE_ORDER.map((k) => (
                    <option key={k} value={k}>{TABLE_META[k].label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Code ligne *</label>
                <input required value={ligneCode} onChange={(e) => setLigneCode(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Champ *</label>
                <input required value={champ} onChange={(e) => setChamp(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Ancienne valeur</label>
                <input value={ancienneVal} onChange={(e) => setAncienneVal(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Nouvelle valeur *</label>
                <input required value={nouvelleVal} onChange={(e) => setNouvelleVal(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Motif *</label>
                <input required value={motif} onChange={(e) => setMotif(e.target.value)} className={inputCls} />
              </div>
            </div>
          )}

          {table === 'dictionnaire' && (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label className={labelCls}>Table</label>
                <select value={targetTable} onChange={(e) => setTargetTable(e.target.value as TableKey)} className={inputCls}>
                  {TABLE_ORDER.map((k) => (
                    <option key={k} value={k}>{TABLE_META[k].label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Nom du champ *</label>
                <input required value={champ} onChange={(e) => setChamp(e.target.value)} className={inputCls} />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls}>Définition *</label>
                <input required value={definition} onChange={(e) => setDefinition(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Format</label>
                <select value={format} onChange={(e) => setFormat(e.target.value as DictionnaireRecord['format'])} className={inputCls}>
                  <option>Texte</option>
                  <option>Entier</option>
                  <option>Décimal</option>
                  <option>Date</option>
                  <option>Liste</option>
                  <option>GPS</option>
                  <option>Objet</option>
                  <option>Tableau</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Source</label>
                <input value={source} onChange={(e) => setSource(e.target.value)} className={inputCls} />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls}>Règle de validation *</label>
                <input required value={regle} onChange={(e) => setRegle(e.target.value)} className={inputCls} />
              </div>
            </div>
          )}

          {/* Custom User-Defined Dropdown Lists for this module */}
          {tableCustomLists.length > 0 && (
            <div className="space-y-3 rounded-xl border border-[#DCE6E1] bg-[#F8FBF9] p-4">
              <p className="text-[12px] font-bold text-[#0D5C46]">
                Listes personnalisées ({tableCustomLists.length})
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {tableCustomLists.map((def) => (
                  <div key={def.id}>
                    <label className={labelCls}>{def.label}</label>
                    <select
                      value={customValues[def.id] ?? def.options[0] ?? ''}
                      onChange={(e) =>
                        setCustomValues((prev) => ({
                          ...prev,
                          [def.id]: e.target.value,
                        }))
                      }
                      className={inputCls}
                    >
                      {def.options.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}

          {formError && (
            <div
              role="alert"
              className="rounded-lg border border-[#F5C2C7] bg-[#FEF2F2] px-3.5 py-2.5 text-[12.5px] font-medium text-[#B91C1C]"
            >
              {formError}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-[#E7ECE9] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#CBD4CF] bg-white px-4 py-2 text-[12.5px] font-semibold text-[#4D5E55] hover:bg-[#F3F5F4]"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#0D5C46] px-4 py-2 text-[12.5px] font-semibold text-white hover:bg-[#0A4A38]"
            >
              Enregistrer
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface QuickPreviewDrawerProps {
  preview: { table: TableKey; record: AnyRecord } | null;
  onClose: () => void;
  onOpenDetail: (table: TableKey, recordId: string) => void;
}

export const QuickPreviewDrawer: React.FC<QuickPreviewDrawerProps> = ({
  preview,
  onClose,
  onOpenDetail,
}) => {
  if (!preview) return null;
  const { table, record } = preview;
  const title = getRecordTitle(table, record);
  const code = getRecordCode(table, record);

  const entries = Object.entries(record as unknown as Record<string, unknown>).filter(
    ([k]) => k !== 'id' && k !== 'site_id' && k !== 'record_id' && k !== 'photos'
  );

  const sitePhotos =
    table === 'sites' ? (record as SiteRecord).photos : [];

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#141A17]/35"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#E5EAE7] px-5 py-4">
          <div className="min-w-0">
            <p className="font-mono text-[11px] font-semibold text-[#0D5C46]">
              {TABLE_META[table].label} · {code}
            </p>
            <h3 className="mt-0.5 font-display text-[17px] font-bold text-[#1A2620] truncate">
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer l’aperçu"
            className="rounded-lg p-1.5 text-[#728279] hover:bg-[#F3F5F4]"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 crm-scroll">
          {sitePhotos.length > 0 && (
            <div className="grid grid-cols-2 gap-2">
              {sitePhotos.slice(0, 2).map((ph) => (
                <img
                  key={ph.id}
                  src={ph.url}
                  alt={ph.caption}
                  referrerPolicy="no-referrer"
                  className="h-28 w-full rounded-lg object-cover border border-[#E3E8E5]"
                />
              ))}
            </div>
          )}

          <div className="divide-y divide-[#EFF3F1]">
            {entries.map(([key, val]) => {
              let display = '—';
              if (Array.isArray(val)) {
                display = val.length > 0 ? val.join(', ') : '—';
              } else if (val && typeof val === 'object') {
                display = Object.entries(val as Record<string, unknown>)
                  .map(([sk, sv]) => `${sk} : ${sv}`)
                  .join(' · ');
              } else if (typeof val === 'number') {
                display = fmtNum(val, 4);
              } else if (typeof val === 'boolean') {
                display = val ? 'Oui' : 'Non';
              } else if (val !== undefined && val !== null && String(val).trim() !== '') {
                display = String(val);
              }
              return (
                <div key={key} className="py-2.5">
                  <p className="text-[11px] font-medium text-[#728279]">{key}</p>
                  <p className="mt-0.5 text-[13px] font-medium text-[#1A2620] break-words">
                    {display}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[#E5EAE7] px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#CBD4CF] px-3.5 py-2 text-[12.5px] font-semibold text-[#4D5E55] hover:bg-[#F3F5F4]"
          >
            Fermer
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenDetail(table, record.id);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D5C46] px-4 py-2 text-[12.5px] font-semibold text-white hover:bg-[#0A4A38]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>Ouvrir la fiche complète</span>
          </button>
        </div>
      </div>
    </div>
  );
};
