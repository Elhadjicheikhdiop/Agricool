import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  FileText,
  History,
  MapPin,
  PanelRightClose,
  PanelRightOpen,
  Paperclip,
  Plus,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlerteRecord,
  AnyRecord,
  DataSettings,
  DatabaseState,
  DetailFocusContext,
  OrganisationRecord,
  PerteRecord,
  PrixRecord,
  ProductionRecord,
  RecordAttachment,
  RecordNote,
  SitePhoto,
  SiteRecord,
  TableKey,
} from '../../types/database';
import { MONTHS_FR } from '../../data/databaseSeed';
import {
  TABLE_META,
  exportTableCsv,
  fmtNum,
  getRecordCode,
  getRecordInitials,
  getRecordTitle,
} from '../../utils/tableConfig';

interface RecordDetailViewProps {
  table: TableKey;
  recordId: string;
  db: DatabaseState;
  settings: DataSettings;
  focusContext?: DetailFocusContext | null;
  onDismissFocus?: () => void;
  notes: RecordNote[];
  attachments: RecordAttachment[];
  onBack: () => void;
  onNavigateRecord: (table: TableKey, recordId: string) => void;
  onUpdateField: (payload: {
    table: TableKey;
    recordId: string;
    field: string;
    newValue: unknown;
    motif: string;
  }) => void;
  onDeleteRecord: (table: TableKey, recordId: string) => void;
  onAddNote: (table: TableKey, recordId: string, content: string) => void;
  onAddAttachment: (att: Omit<RecordAttachment, 'id'>) => void;
  onRemoveAttachment: (attId: string) => void;
  onAddSitePhoto: (siteId: string, photo: Omit<SitePhoto, 'id'>) => void;
  onOpenCreateLinked: (targetTable: TableKey, preset: { siteId?: string }) => void;
  onCreateAlertForRecord: (table: TableKey, recordId: string, ligne: string, siteId?: string) => void;
  onNotify: (msg: string) => void;
}

const PROPERTY_LABELS: Record<string, string> = {
  code: 'Code',
  nom: 'Nom',
  region: 'Région',
  departement: 'Département',
  commune: 'Commune',
  gps_lat: 'Latitude GPS',
  gps_lng: 'Longitude GPS',
  accessibilite: 'Accessibilité',
  foncier: 'Statut foncier',
  eau: 'Eau',
  electricite: 'Électricité',
  infrastructures: 'Infrastructures',
  chambre_froide: 'Chambre froide',
  capacite_froid_t: 'Capacité froid (t)',
  coordinateur: 'Coordinateur',
  date_maj: 'Mise à jour',
  observations: 'Observations',
  site_nom: 'Site',
  campagne: 'Campagne',
  culture: 'Culture',
  superficie: 'Superficie (ha)',
  rendement: 'Rendement (t/ha)',
  volume: 'Volume (t)',
  mois_recolte: 'Mois de récolte',
  source: 'Source',
  date_releve: 'Date relevé',
  type: 'Type',
  membres: 'Membres',
  femmes: 'Femmes',
  jeunes: 'Jeunes (< 35 ans)',
  contact: 'Contact',
  responsable: 'Responsable',
  filieres: 'Filières',
  taux: 'Taux de pertes (%)',
  etape: 'Étape',
  cause_principale: 'Cause principale',
  date_observation: 'Date observation',
  categorie: 'Catégorie',
  definition: 'Définition',
  formule: 'Formule',
  frequence: 'Fréquence',
  unite: 'Unité',
  base: 'Base',
  cible: 'Cible',
  desagregations: 'Désagrégations',
  indicateur_nom: 'Indicateur',
  valeur: 'Valeur mesurée',
  date: 'Date',
  genre: 'Genre',
  zone: 'Zone',
  filiere: 'Filière',
  commentaire: 'Commentaire',
  prix_saison: 'Prix saison (FCFA/kg)',
  prix_hors_saison: 'Prix hors-saison (FCFA/kg)',
  circuits: 'Circuits',
  marches: 'Marchés',
  acteurs: 'Acteurs',
  theme: 'Thème',
  domaine: 'Domaine',
  priorite: 'Priorité',
  profil: 'Profil bénéficiaires',
  effectif: 'Effectif',
  part_femmes_pct: 'Part femmes (%)',
  date_recensement: 'Date recensement',
  table: 'Table',
  ligne: 'Ligne',
  severite: 'Gravité',
  message: 'Message',
  etat: 'État',
  champ: 'Champ',
  ancienne_valeur: 'Ancienne valeur',
  nouvelle_valeur: 'Nouvelle valeur',
  motif: 'Motif',
  auteur: 'Auteur',
  format: 'Format',
  regle: 'Règle de contrôle',
  obligatoire: 'Obligatoire',
};

const NUMERIC_KEYS = new Set([
  'gps_lat',
  'gps_lng',
  'capacite_froid_t',
  'superficie',
  'rendement',
  'volume',
  'membres',
  'femmes',
  'jeunes',
  'taux',
  'base',
  'cible',
  'valeur',
  'prix_saison',
  'prix_hors_saison',
  'effectif',
  'part_femmes_pct',
]);

const ARRAY_KEYS = new Set([
  'mois_recolte',
  'filieres',
  'desagregations',
  'circuits',
  'marches',
  'acteurs',
]);

const STATIC_SELECT_OPTIONS: Record<string, string[]> = {
  accessibilite: ['Bitume direct', 'Piste praticable toute saison', 'Piste saisonnière'],
  foncier: ['Titre foncier', 'Délibération communale', 'Bail emphytéotique', 'En cours de régularisation'],
  eau: ['Forage + réseau', 'Forage dédié', 'Réseau SDE/SONES', 'Limitée'],
  electricite: ['Senelec + Solaire', 'Solaire autonome', 'Senelec seul', 'En raccordement'],
  chambre_froide: ['Opérationnelle (solaire)', 'En installation', 'Planifiée'],
  priorite: ['Haute', 'Moyenne', 'Normale'],
  etat: ['Ouverte', 'En cours', 'Résolue'],
  severite: ['Critique', 'Majeure', 'Mineure'],
  frequence: ['Mensuelle', 'Trimestrielle', 'Semestrielle', 'Annuelle'],
};

export const RecordDetailView: React.FC<RecordDetailViewProps> = ({
  table,
  recordId,
  db,
  settings,
  focusContext,
  onDismissFocus,
  notes,
  attachments,
  onBack,
  onNavigateRecord,
  onUpdateField,
  onDeleteRecord,
  onAddNote,
  onAddAttachment,
  onRemoveAttachment,
  onAddSitePhoto,
  onOpenCreateLinked,
  onCreateAlertForRecord,
  onNotify,
}) => {
  const [centerTab, setCenterTab] = useState<'overview' | 'activities' | 'media'>(
    focusContext?.tab ?? 'overview'
  );
  const [aboutExpanded, setAboutExpanded] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false);

  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [editMotif, setEditMotif] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  const [noteOpen, setNoteOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const photoUploadRef = useRef<HTMLInputElement>(null);
  const fileUploadRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (focusContext?.tab) {
      setCenterTab(focusContext.tab);
    } else {
      setCenterTab('overview');
    }
    if (focusContext?.field) {
      setAboutExpanded(true);
    }
    setEditingKey(null);
    setEditError(null);
  }, [recordId, table, focusContext]);

  const getDynamicSelectOptions = (key: string, currentVal: unknown): string[] | null => {
    let base: string[] | null = null;
    if (key === 'culture') base = settings.lists.cultures;
    else if (key === 'campagne') base = settings.lists.campagnes;
    else if (key === 'type' && table === 'organisations') base = settings.lists.types_op;
    else if (key === 'etape') base = settings.lists.etapes_perte;
    else if (key === 'domaine') base = settings.lists.domaines_formation;
    else if (STATIC_SELECT_OPTIONS[key]) base = STATIC_SELECT_OPTIONS[key];

    if (!base) return null;
    const curStr = typeof currentVal === 'string' ? currentVal : '';
    return curStr && !base.includes(curStr) ? [curStr, ...base] : base;
  };

  const record = (db[table] as AnyRecord[]).find((r) => r.id === recordId);

  const meta = TABLE_META[table];
  const recordCode = record ? getRecordCode(table, record) : recordId;
  const recordTitle = record ? getRecordTitle(table, record) : 'Introuvable';

  const recordSiteId = useMemo(() => {
    if (!record) return undefined;
    if (table === 'sites') return record.id;
    const raw = (record as unknown as Record<string, unknown>)['site_id'];
    return typeof raw === 'string' && raw ? raw : undefined;
  }, [record, table]);

  const linkedSite = recordSiteId
    ? db.sites.find((s) => s.id === recordSiteId)
    : undefined;

  const recordNotes = useMemo(
    () => notes.filter((n) => n.table === table && n.recordId === recordId),
    [notes, table, recordId]
  );

  const recordJournal = useMemo(
    () =>
      db.journal.filter(
        (j) =>
          (j.table === table && (j.record_id === recordId || j.ligne === recordCode))
      ),
    [db.journal, table, recordId, recordCode]
  );

  const recordAlerts = useMemo(
    () =>
      db.alertes.filter(
        (a) =>
          (a.table === table && (a.record_id === recordId || a.ligne === recordCode)) ||
          (table === 'sites' && a.site_id === recordId)
      ),
    [db.alertes, table, recordId, recordCode]
  );

  const recordAttachments = useMemo(
    () => attachments.filter((a) => a.table === table && a.recordId === recordId),
    [attachments, table, recordId]
  );

  if (!record) {
    return (
      <div className="flex h-full flex-col items-center justify-center rounded-2xl border border-[#DCE3DF] bg-white p-10 text-center">
        <p className="font-display text-[17px] font-bold text-[#1A2620]">
          Enregistrement introuvable
        </p>
        <button
          type="button"
          onClick={onBack}
          className="mt-4 rounded-full bg-[#0D5C46] px-4 py-2 text-[12.5px] font-semibold text-white"
        >
          Retour à {meta.label}
        </button>
      </div>
    );
  }

  const startEdit = (key: string, current: unknown) => {
    setEditingKey(key);
    setEditError(null);
    if (Array.isArray(current)) {
      setEditDraft(current.join(', '));
    } else if (current && typeof current === 'object') {
      setEditDraft(JSON.stringify(current));
    } else {
      setEditDraft(String(current ?? ''));
    }
    setEditMotif('');
  };

  const commitEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingKey) return;
    setEditError(null);

    let parsed: unknown = editDraft;
    if (NUMERIC_KEYS.has(editingKey)) {
      const n = Number(editDraft);
      if (Number.isNaN(n)) {
        setEditError('Veuillez saisir un nombre valide.');
        return;
      }
      if (
        editingKey !== 'gps_lat' &&
        editingKey !== 'gps_lng' &&
        n < 0
      ) {
        setEditError('Cette valeur ne peut pas être négative.');
        return;
      }
      if ((editingKey === 'taux' || editingKey === 'part_femmes_pct') && n > 100) {
        setEditError('Un pourcentage doit être compris entre 0 et 100 %.');
        return;
      }
      if (table === 'organisations') {
        const o = record as OrganisationRecord;
        const nextMembres = editingKey === 'membres' ? n : o.membres;
        const nextFemmes = editingKey === 'femmes' ? n : o.femmes;
        const nextJeunes = editingKey === 'jeunes' ? n : o.jeunes;
        if (nextMembres <= 0) {
          setEditError('Le nombre total de membres doit être supérieur à 0.');
          return;
        }
        if (nextFemmes > nextMembres) {
          setEditError(`Le nombre de femmes (${nextFemmes}) ne peut pas dépasser les membres (${nextMembres}).`);
          return;
        }
        if (nextJeunes > nextMembres) {
          setEditError(`Le nombre de jeunes (${nextJeunes}) ne peut pas dépasser les membres (${nextMembres}).`);
          return;
        }
      }
      parsed = n;
    } else if (ARRAY_KEYS.has(editingKey)) {
      parsed = editDraft
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    } else if (
      (editingKey === 'nom' || editingKey === 'theme' || editingKey === 'region') &&
      !editDraft.trim()
    ) {
      setEditError('Ce champ ne peut pas être vide.');
      return;
    }

    onUpdateField({
      table,
      recordId,
      field: editingKey,
      newValue: parsed,
      motif: editMotif.trim() || 'Mise à jour directe depuis la fiche détaillée.',
    });
    setEditingKey(null);
    setEditError(null);
  };

  const handleUploadFile = (
    e: React.ChangeEvent<HTMLInputElement>,
    asSitePhoto: boolean
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const url = typeof reader.result === 'string' ? reader.result : '';
      const today = new Date().toISOString().slice(0, 10);
      if (asSitePhoto && table === 'sites') {
        onAddSitePhoto(recordId, {
          url,
          caption: file.name.replace(/\.[^.]+$/, ''),
          date: today,
        });
      } else {
        onAddAttachment({
          table,
          recordId,
          name: file.name,
          type: file.type.startsWith('image/') ? 'image' : 'document',
          url,
          sizeLabel: `${Math.max(1, Math.round(file.size / 1024))} Ko`,
          uploadedAt: today,
        });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const editableFields = Object.entries(
    record as unknown as Record<string, unknown>
  ).filter(
    ([k]) =>
      k !== 'id' &&
      k !== 'site_id' &&
      k !== 'record_id' &&
      k !== 'photos' &&
      k !== 'pratiques' &&
      k !== 'custom_fields'
  );

  const tableCustomLists = (settings.customLists ?? []).filter(
    (l) => l.table === table
  );
  const recordCustomFields =
    ((record as unknown as { custom_fields?: Record<string, string> })
      .custom_fields ?? {});

  // Site-specific linked datasets
  const siteProds =
    table === 'sites' ? db.productions.filter((p) => p.site_id === recordId) : [];
  const siteOrgs =
    table === 'sites' ? db.organisations.filter((o) => o.site_id === recordId) : [];
  const sitePertes =
    table === 'sites' ? db.pertes.filter((p) => p.site_id === recordId) : [];
  const sitePrix =
    table === 'sites' ? db.prix.filter((p) => p.site_id === recordId) : [];
  const siteForms =
    table === 'sites' ? db.formations.filter((f) => f.site_id === recordId) : [];

  const siteRecord = table === 'sites' ? (record as SiteRecord) : null;

  /* ============================================================================
   * CENTER STAGE / TRACKER CARD (Tailored per table, Screenshot 3 style)
   * ========================================================================== */
  const renderPrimaryTrackerCard = () => {
    if (table === 'sites') {
      const s = record as SiteRecord;
      const stages: SiteRecord['chambre_froide'][] = [
        'Planifiée',
        'En installation',
        'Opérationnelle (solaire)',
      ];
      const stageIdx = Math.max(0, stages.indexOf(s.chambre_froide));

      return (
        <div className="rounded-xl border border-[#E3E8E5] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-[15px] font-bold text-[#1A2620]">
              Avancement infrastructure & froid solaire
            </h3>
            <span className="text-[12px] text-[#4D5E55]">
              Phase actuelle :{' '}
              <strong className="text-[#0D5C46]">{s.chambre_froide}</strong>
            </span>
          </div>

          {/* 3-segment clickable stage bar (exact Screenshot 3 pattern) */}
          <div className="grid grid-cols-3 gap-1.5">
            {stages.map((st, i) => {
              const reached = i <= stageIdx;
              const isCurrent = i === stageIdx;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() =>
                    onUpdateField({
                      table: 'sites',
                      recordId: s.id,
                      field: 'chambre_froide',
                      newValue: st,
                      motif: `Passage du site en phase « ${st} ».`,
                    })
                  }
                  className={`group flex flex-col gap-1.5 text-left`}
                >
                  <div
                    className={`h-3 w-full rounded-full border transition-colors ${
                      isCurrent
                        ? 'border-[#1A2620] bg-[#D6F0E5]'
                        : reached
                        ? 'border-[#0D5C46] bg-[#0D5C46]'
                        : 'border-transparent bg-[#EEF1EF] group-hover:bg-[#DCE4DF]'
                    }`}
                  />
                  <span
                    className={`text-[11.5px] font-medium ${
                      isCurrent ? 'text-[#1A2620] font-semibold' : 'text-[#728279]'
                    }`}
                  >
                    {st}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-4 border-t border-[#EFF3F1] pt-3.5 sm:grid-cols-4 text-[12.5px]">
            <div>
              <p className="text-[11px] text-[#728279]">Capacité froid</p>
              <p className="mt-0.5 font-mono font-bold text-[#1A2620] tabular-nums">
                {s.capacite_froid_t} t
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#728279]">Coordonnées GPS</p>
              <p className="mt-0.5 font-mono text-[12px] font-medium text-[#1A2620] tabular-nums">
                {s.gps_lat.toFixed(4)}, {s.gps_lng.toFixed(4)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#728279]">Foncier</p>
              <p className="mt-0.5 font-medium text-[#1A2620] truncate">
                {s.foncier}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#728279]">Eau · Électricité</p>
              <p className="mt-0.5 font-medium text-[#1A2620] truncate">
                {s.eau} · {s.electricite}
              </p>
            </div>
          </div>
        </div>
      );
    }

    if (table === 'productions') {
      const p = record as ProductionRecord;
      const expected = Math.round(p.superficie * p.rendement * 10) / 10;
      const diffPct = expected > 0 ? ((p.volume - expected) / expected) * 100 : 0;
      const tolPct = settings.thresholds.volumeTolerancePct;
      const hasMismatch = expected > 0 && Math.abs(diffPct) > tolPct;

      return (
        <div className="rounded-xl border border-[#E3E8E5] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-[15px] font-bold text-[#1A2620]">
              Calendrier de récolte & cohérence volume
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`font-mono text-[12px] tabular-nums ${
                  hasMismatch ? 'font-semibold text-[#B45309]' : 'text-[#4D5E55]'
                }`}
              >
                Théorique : {fmtNum(expected, 1)} t ({diffPct >= 0 ? '+' : ''}
                {fmtNum(diffPct, 1)} %)
              </span>
              {hasMismatch && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateField({
                      table: 'productions',
                      recordId: p.id,
                      field: 'volume',
                      newValue: expected,
                      motif: `Recalcul automatique du volume (superficie × rendement = ${expected} t).`,
                    })
                  }
                  className="rounded-lg bg-[#0D5C46] px-2.5 py-1 text-[11.5px] font-semibold text-white hover:bg-[#0A4A38]"
                >
                  Aligner sur {fmtNum(expected, 1)} t
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
            {MONTHS_FR.map((m) => {
              const active = p.mois_recolte.includes(m);
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    const next = active
                      ? p.mois_recolte.filter((x) => x !== m)
                      : [...p.mois_recolte, m];
                    if (next.length === 0) return;
                    onUpdateField({
                      table: 'productions',
                      recordId: p.id,
                      field: 'mois_recolte',
                      newValue: next,
                      motif: `Mise à jour du calendrier de récolte (${m}).`,
                    });
                  }}
                  className={`rounded-lg border py-1.5 text-center text-[11.5px] font-semibold transition-colors ${
                    active
                      ? 'border-[#0D5C46] bg-[#D6F0E5] text-[#0B4635]'
                      : 'border-[#E6ECE8] bg-[#FAFDFB] text-[#728279] hover:border-[#0D5C46]'
                  }`}
                >
                  {m.slice(0, 4)}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-3 gap-4 border-t border-[#EFF3F1] pt-3.5 text-[12.5px]">
            <div>
              <p className="text-[11px] text-[#728279]">Superficie</p>
              <p className="mt-0.5 font-mono text-[16px] font-bold tabular-nums">
                {fmtNum(p.superficie, 1)} ha
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#728279]">Rendement</p>
              <p className="mt-0.5 font-mono text-[16px] font-bold tabular-nums">
                {fmtNum(p.rendement, 1)} t/ha
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#728279]">Volume produit</p>
              <p
                className={`mt-0.5 font-mono text-[16px] font-bold tabular-nums ${
                  hasMismatch ? 'text-[#B45309]' : 'text-[#0D5C46]'
                }`}
              >
                {fmtNum(p.volume, 1)} t
              </p>
            </div>
          </div>
        </div>
      );
    }

    if (table === 'pertes') {
      const p = record as PerteRecord;
      const crit = settings.thresholds.criticalLossPct;
      const pctBar = Math.min(100, Math.max(4, (p.taux / 40) * 100));
      const critPos = Math.min(95, Math.max(5, (crit / 40) * 100));

      const updatePratique = (
        subKey: keyof PerteRecord['pratiques'],
        val: string
      ) => {
        onUpdateField({
          table: 'pertes',
          recordId: p.id,
          field: 'pratiques',
          newValue: { ...p.pratiques, [subKey]: val },
          motif: `Mise à jour de la pratique post-récolte (${subKey} → ${val}).`,
        });
      };

      const mergeOpt = (opts: string[], cur: string) =>
        cur && !opts.includes(cur) ? [cur, ...opts] : opts;

      return (
        <div className="rounded-xl border border-[#E3E8E5] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-[15px] font-bold text-[#1A2620]">
              Diagnostic des pertes & pratiques post-récolte
            </h3>
            <span
              className={`font-mono text-[14px] font-bold tabular-nums ${
                p.taux > crit ? 'text-[#DC2626]' : 'text-[#0D5C46]'
              }`}
            >
              {fmtNum(p.taux, 1)} % ({p.etape})
            </span>
          </div>

          <div>
            <div className="flex justify-between text-[11px] text-[#728279] mb-1">
              <span>0 %</span>
              <span>Seuil critique : {crit} %</span>
              <span>40 %+</span>
            </div>
            <div className="relative h-3 w-full overflow-hidden rounded-full bg-[#EEF1EF]">
              <div
                className={`h-full rounded-full ${
                  p.taux > crit ? 'bg-[#DC2626]' : 'bg-[#0D5C46]'
                }`}
                style={{ width: `${pctBar}%` }}
              />
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-[#1A2620]/45"
                style={{ left: `${critPos}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-[#EFF3F1] pt-3.5 text-[12.5px]">
            <div className="rounded-lg bg-[#F7FAF8] p-3">
              <label className="block text-[11px] text-[#728279]">Séchage</label>
              <select
                value={p.pratiques.sechage}
                onChange={(e) => updatePratique('sechage', e.target.value)}
                className="mt-1 w-full rounded-md border border-[#DCE4E0] bg-white px-2 py-1 text-[12.5px] font-semibold text-[#1A2620] focus:border-[#0D5C46] focus:outline-none"
              >
                {mergeOpt(settings.lists.pratiques_sechage, p.pratiques.sechage).map((o) => (
                  <option key={o} value={o}>{o}</option>
                ))}
              </select>
            </div>
            <div className="rounded-lg bg-[#F7FAF8] p-3">
              <label className="block text-[11px] text-[#728279]">Tri</label>
              <select
                value={p.pratiques.tri}
                onChange={(e) => updatePratique('tri', e.target.value)}
                className="mt-1 w-full rounded-md border border-[#DCE4E0] bg-white px-2 py-1 text-[12.5px] font-semibold text-[#1A2620] focus:border-[#0D5C46] focus:outline-none"
              >
                {mergeOpt(settings.lists.pratiques_tri, p.pratiques.tri).map((o) => (
                  <option key={o} value={o}>{o}</option>
                ))}
              </select>
            </div>
            <div className="rounded-lg bg-[#F7FAF8] p-3">
              <label className="block text-[11px] text-[#728279]">Calibrage</label>
              <select
                value={p.pratiques.calibrage}
                onChange={(e) => updatePratique('calibrage', e.target.value)}
                className="mt-1 w-full rounded-md border border-[#DCE4E0] bg-white px-2 py-1 text-[12.5px] font-semibold text-[#1A2620] focus:border-[#0D5C46] focus:outline-none"
              >
                {mergeOpt(settings.lists.pratiques_calibrage, p.pratiques.calibrage).map((o) => (
                  <option key={o} value={o}>{o}</option>
                ))}
              </select>
            </div>
            <div className="rounded-lg bg-[#F7FAF8] p-3">
              <label className="block text-[11px] text-[#728279]">Conditionnement</label>
              <select
                value={p.pratiques.conditionnement}
                onChange={(e) => updatePratique('conditionnement', e.target.value)}
                className="mt-1 w-full rounded-md border border-[#DCE4E0] bg-white px-2 py-1 text-[12.5px] font-semibold text-[#1A2620] focus:border-[#0D5C46] focus:outline-none"
              >
                {mergeOpt(settings.lists.pratiques_conditionnement, p.pratiques.conditionnement).map((o) => (
                  <option key={o} value={o}>{o}</option>
                ))}
              </select>
            </div>
          </div>
        </div>
      );
    }

    if (table === 'alertes') {
      const a = record as AlerteRecord;
      const states: AlerteRecord['etat'][] = ['Ouverte', 'En cours', 'Résolue'];
      const curIdx = states.indexOf(a.etat);
      return (
        <div className="rounded-xl border border-[#E3E8E5] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-[15px] font-bold text-[#1A2620]">
              Statut de traitement de l’alerte
            </h3>
            <span className="font-mono text-[12px] font-semibold text-[#DC2626]">
              {a.severite} · {a.type}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {states.map((st, idx) => (
              <button
                key={st}
                type="button"
                onClick={() =>
                  onUpdateField({
                    table: 'alertes',
                    recordId: a.id,
                    field: 'etat',
                    newValue: st,
                    motif: `Changement d’état de l’alerte vers « ${st} ».`,
                  })
                }
                className="flex flex-col gap-1.5 text-left"
              >
                <div
                  className={`h-3 w-full rounded-full border ${
                    idx === curIdx
                      ? 'border-[#1A2620] bg-[#D6F0E5]'
                      : idx < curIdx
                      ? 'border-[#0D5C46] bg-[#0D5C46]'
                      : 'border-transparent bg-[#EEF1EF]'
                  }`}
                />
                <span className="text-[11.5px] font-semibold text-[#1A2620]">{st}</span>
              </button>
            ))}
          </div>

          <p className="border-t border-[#EFF3F1] pt-3 text-[13.5px] text-[#1A2620]">
            {a.message}
          </p>
        </div>
      );
    }

    if (table === 'organisations') {
      const o = record as OrganisationRecord;
      const pctF = o.membres > 0 ? (o.femmes / o.membres) * 100 : 0;
      const pctJ = o.membres > 0 ? (o.jeunes / o.membres) * 100 : 0;
      return (
        <div className="rounded-xl border border-[#E3E8E5] bg-white p-5 space-y-4">
          <h3 className="font-display text-[15px] font-bold text-[#1A2620]">
            Inclusion & gouvernance ({o.type})
          </h3>
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-lg bg-[#F7FAF8] p-3">
              <p className="text-[11px] text-[#728279]">Membres</p>
              <p className="mt-0.5 font-mono text-[20px] font-bold tabular-nums">
                {fmtNum(o.membres)}
              </p>
            </div>
            <div className="rounded-lg bg-[#ECF8F3] p-3">
              <p className="text-[11px] text-[#0D5C46]">Femmes</p>
              <p className="mt-0.5 font-mono text-[20px] font-bold text-[#0D5C46] tabular-nums">
                {fmtNum(pctF, 1)} %
              </p>
              <p className="font-mono text-[11px] text-[#4D5E55]">{fmtNum(o.femmes)} pers.</p>
            </div>
            <div className="rounded-lg bg-[#F7FAF8] p-3">
              <p className="text-[11px] text-[#728279]">Jeunes (&lt; 35)</p>
              <p className="mt-0.5 font-mono text-[20px] font-bold tabular-nums">
                {fmtNum(pctJ, 1)} %
              </p>
              <p className="font-mono text-[11px] text-[#4D5E55]">{fmtNum(o.jeunes)} pers.</p>
            </div>
          </div>
        </div>
      );
    }

    if (table === 'prix') {
      const pr = record as PrixRecord;
      const diff = pr.prix_hors_saison - pr.prix_saison;
      const gainPct = pr.prix_saison > 0 ? (diff / pr.prix_saison) * 100 : 0;
      return (
        <div className="rounded-xl border border-[#E3E8E5] bg-white p-5 space-y-4">
          <h3 className="font-display text-[15px] font-bold text-[#1A2620]">
            Valorisation saison vs hors-saison ({pr.culture})
          </h3>
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-lg bg-[#F7FAF8] p-3">
              <p className="text-[11px] text-[#728279]">Prix saison</p>
              <p className="mt-0.5 font-mono text-[18px] font-bold tabular-nums">
                {fmtNum(pr.prix_saison)} F/kg
              </p>
            </div>
            <div className="rounded-lg bg-[#ECF8F3] p-3">
              <p className="text-[11px] text-[#0D5C46]">Prix hors-saison</p>
              <p className="mt-0.5 font-mono text-[18px] font-bold text-[#0D5C46] tabular-nums">
                {fmtNum(pr.prix_hors_saison)} F/kg
              </p>
            </div>
            <div className="rounded-lg bg-[#F7FAF8] p-3">
              <p className="text-[11px] text-[#728279]">Gain stockage</p>
              <p className="mt-0.5 font-mono text-[18px] font-bold text-[#0D5C46] tabular-nums">
                +{fmtNum(gainPct, 0)} %
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-2 border-t border-[#EFF3F1] pt-3 sm:grid-cols-3 text-[12px]">
            <div>
              <p className="text-[#728279]">Circuits</p>
              <p className="font-medium text-[#1A2620]">{pr.circuits.join(' · ')}</p>
            </div>
            <div>
              <p className="text-[#728279]">Marchés</p>
              <p className="font-medium text-[#1A2620]">{pr.marches.join(' · ')}</p>
            </div>
            <div>
              <p className="text-[#728279]">Acteurs</p>
              <p className="font-medium text-[#1A2620]">{pr.acteurs.join(' · ')}</p>
            </div>
          </div>
        </div>
      );
    }

    // Default clean overview card for mesures, formations, journal, dictionnaire
    return (
      <div className="rounded-xl border border-[#E3E8E5] bg-white p-5 space-y-3">
        <h3 className="font-display text-[15px] font-bold text-[#1A2620]">
          Synthèse · {meta.singular}
        </h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 text-[12.5px]">
          {editableFields.slice(0, 6).map(([k, v]) => (
            <div key={k} className="rounded-lg bg-[#F7FAF8] p-3">
              <p className="text-[11px] text-[#728279]">{PROPERTY_LABELS[k] ?? k}</p>
              <p className="mt-0.5 font-semibold text-[#1A2620] break-words">
                {Array.isArray(v) ? v.join(' · ') : String(v ?? '—')}
              </p>
            </div>
          ))}
        </div>
      </div>
    );
  };

  /* ============================================================================
   * CENTER ACTIVITY TOTALS CARD (Screenshot 3 bottom center pattern)
   * ========================================================================== */
  const renderTotalsCard = () => {
    const items =
      table === 'sites'
        ? [
            { label: 'Productions', value: siteProds.length },
            { label: 'Organisations', value: siteOrgs.length },
            { label: 'Pertes suivies', value: sitePertes.length },
            { label: 'Formations', value: siteForms.length },
          ]
        : [
            { label: 'Notes', value: recordNotes.length },
            { label: 'Modifications journal', value: recordJournal.length },
            { label: 'Alertes liées', value: recordAlerts.length },
            { label: 'Pièces jointes', value: recordAttachments.length },
          ];

    return (
      <div className="rounded-xl border border-[#E3E8E5] bg-white p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-[15px] font-bold text-[#1A2620]">
            Totaux d’activité & enregistrements liés
          </h3>
          <button
            type="button"
            onClick={() => setCenterTab('activities')}
            className="text-[12px] font-semibold text-[#0F6D54] hover:underline"
          >
            Voir l’historique
          </button>
        </div>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {items.map((it) => (
            <div key={it.label} className="text-center py-2">
              <p className="text-[11px] font-semibold text-[#728279]">
                {it.label}
              </p>
              <p className="mt-1 font-mono text-[26px] font-bold text-[#1A2620] tabular-nums">
                {it.value}
              </p>
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-1 flex-col bg-[#F5F7F6] sm:rounded-2xl sm:border sm:border-[#DCE3DF] lg:h-full lg:min-h-0 lg:overflow-hidden">
      <input
        ref={photoUploadRef}
        type="file"
        accept="image/*"
        onChange={(e) => handleUploadFile(e, true)}
        className="hidden"
      />
      <input
        ref={fileUploadRef}
        type="file"
        onChange={(e) => handleUploadFile(e, false)}
        className="hidden"
      />

      {/* Contextual Focus Banner when arriving from Complétude / À vérifier / Nouveautés */}
      {focusContext && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 text-[13px] ${
            focusContext.source === 'verification'
              ? 'border-[#F3D9A4] bg-[#FFFBEB] text-[#78350F]'
              : 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1E3A8A]'
          }`}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="min-w-0">
              <p className="font-semibold">
                {focusContext.zoneName ? `${focusContext.zoneName} · ` : ''}
                {focusContext.title}
              </p>
              <p className="mt-0.5 text-[12.5px] opacity-90">
                {focusContext.detail}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {focusContext.field &&
              editableFields.some(([k]) => k === focusContext.field) && (
                <button
                  type="button"
                  onClick={() => {
                    const found = editableFields.find(
                      ([k]) => k === focusContext.field
                    );
                    if (found) {
                      setAboutExpanded(true);
                      startEdit(found[0], found[1]);
                    }
                  }}
                  className={`rounded-lg px-3 py-1.5 text-[12px] font-semibold text-white ${
                    focusContext.source === 'verification'
                      ? 'bg-[#B45309] hover:bg-[#92400E]'
                      : 'bg-[#1D4ED8] hover:bg-[#173A99]'
                  }`}
                >
                  Modifier « {PROPERTY_LABELS[focusContext.field] ?? focusContext.field} »
                </button>
              )}
            {focusContext.tab === 'media' && table === 'sites' && (
              <button
                type="button"
                onClick={() => photoUploadRef.current?.click()}
                className="rounded-lg bg-[#1D4ED8] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#173A99]"
              >
                Ajouter une photo
              </button>
            )}
            {onDismissFocus && (
              <button
                type="button"
                onClick={onDismissFocus}
                aria-label="Fermer le bandeau de repère"
                className="rounded-md p-1 hover:bg-black/5"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* 3-Column Responsive Workspace Layout */}
      <div className="relative flex flex-1 flex-col lg:flex-row lg:min-h-0 lg:overflow-hidden">
        {/* ================= LEFT COLUMN: Identity + Quick Actions + Properties ================= */}
        <aside className="w-full lg:w-[310px] shrink-0 border-b lg:border-b-0 lg:border-r border-[#E3E8E5] bg-[#F5F7F6] p-3 space-y-3 lg:overflow-y-auto crm-scroll">
          {/* Identity Card */}
          <div className="rounded-xl border border-[#E3E8E5] bg-white p-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#0F6D54] hover:underline"
              >
                <ChevronLeft className="h-4 w-4" />
                <span>{meta.label}</span>
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setActionsMenuOpen((o) => !o)}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[12px] font-semibold text-[#4D5E55] hover:bg-[#F3F5F4]"
                >
                  <span>Actions</span>
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>
                {actionsMenuOpen && (
                  <div className="absolute right-0 top-8 z-40 w-48 rounded-xl border border-[#D7DFDA] bg-white py-1 shadow-xl">
                    <button
                      type="button"
                      onClick={() => {
                        setActionsMenuOpen(false);
                        exportTableCsv(table, [record]);
                        onNotify('Fiche exportée (.csv).');
                      }}
                      className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12.5px] text-[#1A2620] hover:bg-[#F3F8F5]"
                    >
                      <Download className="h-3.5 w-3.5 text-[#0D5C46]" />
                      <span>Exporter la fiche</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActionsMenuOpen(false);
                        onDeleteRecord(table, recordId);
                      }}
                      className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12.5px] text-[#DC2626] hover:bg-[#FEF2F2]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Supprimer</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Avatar / Photo + Title */}
            <div className="flex items-start gap-3">
              {siteRecord?.photos[0] ? (
                <img
                  src={siteRecord.photos[0].url}
                  alt={recordTitle}
                  referrerPolicy="no-referrer"
                  className="h-11 w-11 shrink-0 rounded-full object-cover border border-[#DCE3DF]"
                />
              ) : (
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#EDF3F0] font-display text-[14px] font-bold text-[#0D5C46]">
                  {getRecordInitials(recordTitle)}
                </div>
              )}
              <div className="min-w-0">
                <h2 className="font-display text-[19px] font-bold leading-snug text-[#1A2620] break-words">
                  {recordTitle}
                </h2>
                <p className="mt-0.5 font-mono text-[12.5px] text-[#728279]">
                  {recordCode}
                </p>
              </div>
            </div>

            {/* Key Quick Summary Lines */}
            <div className="space-y-1.5 text-[13.5px] text-[#4D5E55]">
              {siteRecord && (
                <>
                  <p>
                    Région : <strong className="text-[#1A2620]">{siteRecord.region} · {siteRecord.commune}</strong>
                  </p>
                  <p>
                    Capacité froid : <strong className="font-mono text-[#1A2620]">{siteRecord.capacite_froid_t} t</strong>
                  </p>
                  <p>
                    Coordinateur : <strong className="text-[#1A2620]">{siteRecord.coordinateur}</strong>
                  </p>
                </>
              )}
              {!siteRecord && linkedSite && (
                <p>
                  Site :{' '}
                  <button
                    type="button"
                    onClick={() => onNavigateRecord('sites', linkedSite.id)}
                    className="font-semibold text-[#0F6D54] hover:underline"
                  >
                    {linkedSite.nom}
                  </button>
                </p>
              )}
            </div>

            {/* Circular Quick Action Buttons (Screenshot 3 exact pattern) */}
            <div className="flex items-center justify-between gap-1 border-t border-[#EFF3F1] pt-3">
              <button
                type="button"
                onClick={() => {
                  setCenterTab('activities');
                  setNoteOpen(true);
                }}
                className="flex flex-col items-center gap-1 text-[11px] font-medium text-[#4D5E55] hover:text-[#0D5C46]"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-full border border-[#CBD4CF] bg-white hover:border-[#0D5C46]">
                  <StickyNote className="h-4 w-4" />
                </span>
                <span>Note</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (editableFields[0]) {
                    startEdit(editableFields[0][0], editableFields[0][1]);
                    setAboutExpanded(true);
                  }
                }}
                className="flex flex-col items-center gap-1 text-[11px] font-medium text-[#4D5E55] hover:text-[#0D5C46]"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-full border border-[#CBD4CF] bg-white hover:border-[#0D5C46]">
                  <Edit3 className="h-4 w-4" />
                </span>
                <span>Éditer</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  table === 'sites'
                    ? photoUploadRef.current?.click()
                    : fileUploadRef.current?.click()
                }
                className="flex flex-col items-center gap-1 text-[11px] font-medium text-[#4D5E55] hover:text-[#0D5C46]"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-full border border-[#CBD4CF] bg-white hover:border-[#0D5C46]">
                  {table === 'sites' ? (
                    <Camera className="h-4 w-4" />
                  ) : (
                    <Paperclip className="h-4 w-4" />
                  )}
                </span>
                <span>{table === 'sites' ? 'Photo' : 'Fichier'}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onCreateAlertForRecord(table, recordId, recordCode, recordSiteId)
                }
                className="flex flex-col items-center gap-1 text-[11px] font-medium text-[#4D5E55] hover:text-[#DC2626]"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-full border border-[#CBD4CF] bg-white hover:border-[#DC2626]">
                  <AlertTriangle className="h-4 w-4" />
                </span>
                <span>Alerte</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  exportTableCsv(table, [record]);
                  onNotify('Fiche exportée (.csv).');
                }}
                className="flex flex-col items-center gap-1 text-[11px] font-medium text-[#4D5E55] hover:text-[#0D5C46]"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-full border border-[#CBD4CF] bg-white hover:border-[#0D5C46]">
                  <Download className="h-4 w-4" />
                </span>
                <span>CSV</span>
              </button>
            </div>
          </div>

          {/* About This Object Accordion Card (Inline Editable Fields) */}
          <div className="rounded-xl border border-[#E3E8E5] bg-white p-4">
            <button
              type="button"
              onClick={() => setAboutExpanded((e) => !e)}
              className="flex w-full items-center justify-between text-left"
            >
              <span className="flex items-center gap-1.5 font-display text-[15px] font-bold text-[#1A2620]">
                {aboutExpanded ? (
                  <ChevronDown className="h-4 w-4 text-[#0D5C46]" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-[#728279]" />
                )}
                <span>À propos de cet enregistrement</span>
              </span>
            </button>

            {aboutExpanded && (
              <div className="mt-3 divide-y divide-[#EFF3F1]">
                {editableFields.map(([key, val]) => {
                  const isEditing = editingKey === key;
                  const isFocusedField = focusContext?.field === key;
                  const dynOptions = getDynamicSelectOptions(key, val);
                  const displayVal = Array.isArray(val)
                    ? val.join(', ')
                    : typeof val === 'boolean'
                    ? val
                      ? 'Oui'
                      : 'Non'
                    : val === '' || val === null || val === undefined
                    ? '—'
                    : String(val);

                  return (
                    <div
                      key={key}
                      className={`group py-3 transition-colors ${
                        isFocusedField
                          ? focusContext?.source === 'verification'
                            ? '-mx-2 rounded-lg bg-[#FFFBEB] px-2 ring-1 ring-[#F59E0B]/60'
                            : '-mx-2 rounded-lg bg-[#EFF6FF] px-2 ring-1 ring-[#3B82F6]/50'
                          : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[12.5px] font-medium text-[#728279]">
                          {PROPERTY_LABELS[key] ?? key}
                          {isFocusedField && (
                            <span
                              className={`ml-1.5 font-semibold ${
                                focusContext?.source === 'verification'
                                  ? 'text-[#B45309]'
                                  : 'text-[#1D4ED8]'
                              }`}
                            >
                              · Zone concernée
                            </span>
                          )}
                        </p>
                        {!isEditing && key !== 'code' && (
                          <button
                            type="button"
                            onClick={() => startEdit(key, val)}
                            className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 rounded p-1 text-[#0F6D54] hover:bg-[#ECF8F3] transition-opacity"
                            title="Modifier ce champ"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      {isEditing ? (
                        <form onSubmit={commitEdit} className="mt-1.5 space-y-1.5">
                          {dynOptions ? (
                            <select
                              value={editDraft}
                              onChange={(e) => setEditDraft(e.target.value)}
                              className="w-full rounded-md border border-[#0D5C46] bg-white px-2 py-1 text-[12.5px]"
                            >
                              {dynOptions.map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              autoFocus
                              type={NUMERIC_KEYS.has(key) ? 'number' : 'text'}
                              step="any"
                              value={editDraft}
                              onChange={(e) => setEditDraft(e.target.value)}
                              className="w-full rounded-md border border-[#0D5C46] px-2 py-1 text-[12.5px]"
                            />
                          )}
                          <input
                            type="text"
                            value={editMotif}
                            onChange={(e) => setEditMotif(e.target.value)}
                            placeholder="Motif pour le journal (optionnel)"
                            className="w-full rounded-md border border-[#CBD4CF] px-2 py-1 text-[11.5px]"
                          />
                          {editError && (
                            <p className="text-[11.5px] font-medium text-[#C81E1E]">
                              {editError}
                            </p>
                          )}
                          <div className="flex items-center gap-1.5">
                            <button
                              type="submit"
                              className="inline-flex items-center gap-1 rounded-md bg-[#0D5C46] px-2.5 py-1 text-[11.5px] font-semibold text-white"
                            >
                              <Check className="h-3 w-3" />
                              <span>Enregistrer</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingKey(null);
                                setEditError(null);
                              }}
                              className="rounded-md border border-[#CBD4CF] px-2 py-1 text-[11.5px] text-[#4D5E55]"
                            >
                              Annuler
                            </button>
                          </div>
                        </form>
                      ) : (
                        <p
                          onClick={() => key !== 'code' && startEdit(key, val)}
                          className="mt-0.5 text-[14.5px] font-medium text-[#1A2620] break-words cursor-pointer hover:text-[#0F6D54]"
                        >
                          {displayVal}
                        </p>
                      )}
                    </div>
                  );
                })}

                {/* Custom Dropdown Fields configured in Paramètres de données */}
                {tableCustomLists.length > 0 && (
                  <div className="pt-3 space-y-2.5">
                    <p className="text-[11.5px] font-bold uppercase tracking-wider text-[#0D5C46]">
                      Listes personnalisées
                    </p>
                    {tableCustomLists.map((def) => {
                      const currentVal = recordCustomFields[def.id] ?? '';
                      const opts =
                        currentVal && !def.options.includes(currentVal)
                          ? [currentVal, ...def.options]
                          : def.options;
                      return (
                        <div key={def.id}>
                          <label className="block text-[12px] font-medium text-[#728279]">
                            {def.label}
                          </label>
                          <select
                            value={currentVal}
                            onChange={(e) => {
                              const nextMap = {
                                ...recordCustomFields,
                                [def.id]: e.target.value,
                              };
                              if (!e.target.value) delete nextMap[def.id];
                              onUpdateField({
                                table,
                                recordId,
                                field: 'custom_fields',
                                newValue: nextMap,
                                motif: `Mise à jour « ${def.label} » → ${e.target.value || 'Non défini'}.`,
                              });
                            }}
                            className="mt-1 w-full rounded-md border border-[#D4DCD7] bg-white px-2.5 py-1.5 text-[13px] font-medium text-[#1A2620] focus:border-[#0D5C46] focus:outline-none"
                          >
                            <option value="">— Non renseigné —</option>
                            {opts.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>

        {/* ================= CENTER COLUMN: Tabbed Workspace ================= */}
        <section className="flex-1 min-w-0 flex flex-col lg:overflow-hidden">
          {/* Center Top Tabs (wraps cleanly on mobile & tablet — zero horizontal scroll) */}
          <div className="flex items-center justify-between gap-2 border-b border-[#DCE3E8] dark:border-[#24302A] bg-white dark:bg-[#18201C] px-2 sm:px-4">
            <div className="flex flex-wrap items-center gap-x-1">
              {(
                [
                  { id: 'overview', label: 'Vue d’ensemble' },
                  {
                    id: 'activities',
                    label: `Activités & Journal (${recordNotes.length + recordJournal.length})`,
                  },
                  {
                    id: 'media',
                    label:
                      table === 'sites'
                        ? `Photos & Terrain (${siteRecord?.photos.length ?? 0})`
                        : 'Données liées',
                  },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setCenterTab(t.id)}
                  className={`relative px-3 sm:px-4 py-3 text-[13.5px] sm:text-[14px] font-semibold transition-colors duration-100 ${
                    centerTab === t.id
                      ? 'text-[#1A3D1D] dark:text-[#A3D9A6] after:absolute after:bottom-0 after:left-0 after:right-0 after:h-[2.5px] after:bg-[#3E7B42] dark:after:bg-[#5CA661]'
                      : 'text-[#647078] dark:text-[#94A39B] hover:text-[#2A3136] dark:hover:text-[#E6ECE8]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setRightOpen((o) => !o)}
              title={rightOpen ? 'Masquer le panneau droit' : 'Afficher le panneau droit'}
              className="hidden lg:flex h-8 w-8 items-center justify-center rounded-full border border-[#CBD4CF] bg-white text-[#4D5E55] hover:border-[#0D5C46] hover:text-[#0D5C46]"
            >
              {rightOpen ? (
                <PanelRightClose className="h-4 w-4" />
              ) : (
                <PanelRightOpen className="h-4 w-4" />
              )}
            </button>
          </div>

          <div className="flex-1 p-4 space-y-4 lg:overflow-y-auto crm-scroll">
            {centerTab === 'overview' && (
              <>
                {renderPrimaryTrackerCard()}
                {renderTotalsCard()}

                {/* If Site: Quick inline photo strip preview */}
                {siteRecord && siteRecord.photos.length > 0 && (
                  <div className="rounded-xl border border-[#E3E8E5] bg-white p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-display text-[15px] font-bold text-[#1A2620]">
                        Aperçu terrain ({siteRecord.photos.length} photos)
                      </h3>
                      <button
                        type="button"
                        onClick={() => setCenterTab('media')}
                        className="text-[12px] font-semibold text-[#0F6D54] hover:underline"
                      >
                        Ouvrir la galerie
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                      {siteRecord.photos.slice(0, 3).map((ph) => (
                        <button
                          key={ph.id}
                          type="button"
                          onClick={() => setLightboxUrl(ph.url)}
                          className="group relative overflow-hidden rounded-lg border border-[#E3E8E5] text-left"
                        >
                          <img
                            src={ph.url}
                            alt={ph.caption}
                            referrerPolicy="no-referrer"
                            className="h-32 w-full object-cover group-hover:scale-[1.03] transition-transform"
                          />
                          <div className="bg-white px-2.5 py-1.5">
                            <p className="truncate text-[11.5px] font-medium text-[#1A2620]">
                              {ph.caption}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}

            {centerTab === 'activities' && (
              <div className="space-y-4">
                {/* Quick Note Composer */}
                <div className="rounded-xl border border-[#E3E8E5] bg-white p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-[14px] font-bold text-[#1A2620]">
                      Consigner une note de suivi
                    </h3>
                    {!noteOpen && (
                      <button
                        type="button"
                        onClick={() => setNoteOpen(true)}
                        className="text-[12px] font-semibold text-[#0F6D54] hover:underline"
                      >
                        + Nouvelle note
                      </button>
                    )}
                  </div>
                  {(noteOpen || noteDraft) && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!noteDraft.trim()) return;
                        onAddNote(table, recordId, noteDraft.trim());
                        setNoteDraft('');
                        setNoteOpen(false);
                      }}
                      className="space-y-2"
                    >
                      <textarea
                        rows={3}
                        value={noteDraft}
                        onChange={(e) => setNoteDraft(e.target.value)}
                        placeholder="Observation terrain, décision de suivi, compte-rendu d’échange…"
                        className="w-full rounded-lg border border-[#CBD4CF] p-2.5 text-[13px] focus:border-[#0D5C46] focus:outline-none"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setNoteDraft('');
                            setNoteOpen(false);
                          }}
                          className="rounded-lg border border-[#CBD4CF] px-3 py-1.5 text-[12px] text-[#4D5E55]"
                        >
                          Annuler
                        </button>
                        <button
                          type="submit"
                          className="rounded-lg bg-[#0D5C46] px-3.5 py-1.5 text-[12px] font-semibold text-white hover:bg-[#0A4A38]"
                        >
                          Enregistrer la note
                        </button>
                      </div>
                    </form>
                  )}
                </div>

                {/* Chronological Activity Feed */}
                <div className="rounded-xl border border-[#E3E8E5] bg-white p-5 space-y-4">
                  <h3 className="font-display text-[14.5px] font-bold text-[#1A2620]">
                    Notes & journal des modifications
                  </h3>

                  {recordNotes.length === 0 && recordJournal.length === 0 ? (
                    <p className="py-6 text-center text-[13px] text-[#728279]">
                      Aucune activité consignée sur cette fiche.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#EFF3F1]">
                      {recordNotes.map((n) => (
                        <div key={n.id} className="py-3 space-y-1">
                          <div className="flex items-center justify-between text-[11.5px] text-[#728279]">
                            <span className="font-semibold text-[#0D5C46]">
                              Note · {n.author}
                            </span>
                            <span className="font-mono tabular-nums">{n.date}</span>
                          </div>
                          <p className="text-[13px] text-[#1A2620]">{n.content}</p>
                        </div>
                      ))}

                      {recordJournal.map((j) => (
                        <div key={j.id} className="py-3 space-y-1">
                          <div className="flex items-center justify-between text-[11.5px] text-[#728279]">
                            <span className="inline-flex items-center gap-1 font-semibold text-[#1A2620]">
                              <History className="h-3.5 w-3.5 text-[#0D5C46]" />
                              Modification · {j.champ} ({j.auteur})
                            </span>
                            <span className="font-mono tabular-nums">{j.date}</span>
                          </div>
                          <p className="font-mono text-[12px] text-[#4D5E55]">
                            {j.ancienne_valeur} →{' '}
                            <strong className="text-[#0D5C46]">{j.nouvelle_valeur}</strong>
                          </p>
                          <p className="text-[12.5px] text-[#4D5E55]">{j.motif}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {centerTab === 'media' && (
              <div className="space-y-4">
                {siteRecord ? (
                  <div className="rounded-xl border border-[#E3E8E5] bg-white p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-display text-[15px] font-bold text-[#1A2620]">
                          Photos du site ({siteRecord.photos.length})
                        </h3>
                        <p className="text-[12px] text-[#728279] font-mono">
                          GPS : {siteRecord.gps_lat.toFixed(4)}, {siteRecord.gps_lng.toFixed(4)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => photoUploadRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#0D5C46] px-3.5 py-1.5 text-[12px] font-semibold text-white hover:bg-[#0A4A38]"
                      >
                        <Camera className="h-3.5 w-3.5" />
                        <span>Ajouter une photo</span>
                      </button>
                    </div>

                    {siteRecord.photos.length === 0 ? (
                      <p className="py-8 text-center text-[13px] text-[#728279]">
                        Aucune photo enregistrée pour ce site.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                        {siteRecord.photos.map((ph) => (
                          <div
                            key={ph.id}
                            onClick={() => setLightboxUrl(ph.url)}
                            className="overflow-hidden rounded-xl border border-[#E3E8E5] cursor-pointer hover:border-[#0D5C46]"
                          >
                            <img
                              src={ph.url}
                              alt={ph.caption}
                              referrerPolicy="no-referrer"
                              className="h-44 w-full object-cover"
                            />
                            <div className="p-3">
                              <p className="text-[13px] font-semibold text-[#1A2620]">
                                {ph.caption}
                              </p>
                              <p className="font-mono text-[11px] text-[#728279]">
                                {ph.date}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="rounded-xl border border-[#E3E8E5] bg-white p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-[15px] font-bold text-[#1A2620]">
                        Enregistrements liés
                      </h3>
                    </div>
                    {linkedSite && (
                      <button
                        type="button"
                        onClick={() => onNavigateRecord('sites', linkedSite.id)}
                        className="flex w-full items-center justify-between rounded-lg border border-[#E3E8E5] p-3.5 text-left hover:border-[#0D5C46]"
                      >
                        <div className="flex items-center gap-2.5">
                          <MapPin className="h-4 w-4 text-[#0D5C46]" />
                          <div>
                            <p className="text-[13.5px] font-semibold text-[#0F6D54]">
                              {linkedSite.nom}
                            </p>
                            <p className="text-[12px] text-[#728279]">
                              {linkedSite.region} · {linkedSite.chambre_froide}
                            </p>
                          </div>
                        </div>
                        <ChevronRight className="h-4 w-4 text-[#728279]" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* ================= RIGHT COLUMN: Associated Records & Attachments (Screenshot 3) ================= */}
        {rightOpen && (
          <aside className="w-full lg:w-[300px] shrink-0 border-t lg:border-t-0 lg:border-l border-[#E3E8E5] bg-[#F5F7F6] p-3 space-y-3 lg:overflow-y-auto crm-scroll">
            {/* Site Associations */}
            {table === 'sites' && (
              <>
                <AssociationCard
                  title={`Productions (${siteProds.length})`}
                  onAdd={() =>
                    onOpenCreateLinked('productions', { siteId: recordId })
                  }
                  emptyText="Aucune production associée à ce site."
                >
                  {siteProds.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onNavigateRecord('productions', p.id)}
                      className="flex w-full items-center justify-between rounded-lg border border-[#E8EEEA] bg-[#FAFDFB] px-3 py-2 text-left hover:border-[#0D5C46]"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[12.5px] font-semibold text-[#0F6D54]">
                          {p.culture}
                        </p>
                        <p className="font-mono text-[11px] text-[#728279]">
                          {fmtNum(p.volume, 1)} t · {fmtNum(p.superficie, 1)} ha
                        </p>
                      </div>
                      <ChevronRight className="h-3.5 w-3.5 text-[#728279] shrink-0" />
                    </button>
                  ))}
                </AssociationCard>

                <AssociationCard
                  title={`Organisations (${siteOrgs.length})`}
                  onAdd={() =>
                    onOpenCreateLinked('organisations', { siteId: recordId })
                  }
                  emptyText="Aucune organisation associée."
                >
                  {siteOrgs.map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => onNavigateRecord('organisations', o.id)}
                      className="flex w-full items-center justify-between rounded-lg border border-[#E8EEEA] bg-[#FAFDFB] px-3 py-2 text-left hover:border-[#0D5C46]"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[12.5px] font-semibold text-[#0F6D54]">
                          {o.nom}
                        </p>
                        <p className="text-[11px] text-[#728279]">
                          {o.type} · {o.membres} membres
                        </p>
                      </div>
                      <ChevronRight className="h-3.5 w-3.5 text-[#728279] shrink-0" />
                    </button>
                  ))}
                </AssociationCard>

                <AssociationCard
                  title={`Pertes & Prix (${sitePertes.length + sitePrix.length})`}
                  onAdd={() =>
                    onOpenCreateLinked('pertes', { siteId: recordId })
                  }
                  emptyText="Aucun relevé de perte ou prix."
                >
                  {sitePertes.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onNavigateRecord('pertes', p.id)}
                      className="flex w-full items-center justify-between rounded-lg border border-[#E8EEEA] bg-[#FAFDFB] px-3 py-2 text-left hover:border-[#0D5C46]"
                    >
                      <span className="text-[12.5px] font-medium text-[#1A2620]">
                        Perte · {p.culture}
                      </span>
                      <span
                        className={`font-mono text-[12px] font-bold ${
                          p.taux > 20 ? 'text-[#DC2626]' : 'text-[#0D5C46]'
                        }`}
                      >
                        {p.taux} %
                      </span>
                    </button>
                  ))}
                  {sitePrix.map((pr) => (
                    <button
                      key={pr.id}
                      type="button"
                      onClick={() => onNavigateRecord('prix', pr.id)}
                      className="flex w-full items-center justify-between rounded-lg border border-[#E8EEEA] bg-[#FAFDFB] px-3 py-2 text-left hover:border-[#0D5C46]"
                    >
                      <span className="text-[12.5px] font-medium text-[#1A2620]">
                        Prix · {pr.culture}
                      </span>
                      <span className="font-mono text-[11.5px] font-semibold text-[#0F6D54]">
                        {pr.prix_saison} → {pr.prix_hors_saison} F
                      </span>
                    </button>
                  ))}
                </AssociationCard>
              </>
            )}

            {/* Non-site: Parent Site Card */}
            {table !== 'sites' && linkedSite && (
              <AssociationCard title="Site associé">
                <button
                  type="button"
                  onClick={() => onNavigateRecord('sites', linkedSite.id)}
                  className="flex w-full items-center gap-2.5 rounded-lg border border-[#E8EEEA] bg-[#FAFDFB] p-2.5 text-left hover:border-[#0D5C46]"
                >
                  {linkedSite.photos[0] && (
                    <img
                      src={linkedSite.photos[0].url}
                      alt={linkedSite.nom}
                      referrerPolicy="no-referrer"
                      className="h-9 w-9 shrink-0 rounded-lg object-cover"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold text-[#0F6D54]">
                      {linkedSite.nom}
                    </p>
                    <p className="truncate text-[11.5px] text-[#728279]">
                      {linkedSite.region} · {linkedSite.capacite_froid_t} t
                    </p>
                  </div>
                </button>
              </AssociationCard>
            )}

            {/* Points à vérifier associés */}
            {table !== 'alertes' && (
              <AssociationCard
                title={`À vérifier (${recordAlerts.length})`}
                onAdd={() =>
                  onCreateAlertForRecord(table, recordId, recordCode, recordSiteId)
                }
                emptyText="Aucun point de vigilance sur cette fiche."
              >
                {recordAlerts.map((a) => (
                  <div
                    key={a.id}
                    className="w-full rounded-lg border border-[#E8EEEA] bg-[#FAFDFB] p-2.5 text-left"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11.5px] font-semibold text-[#B45309]">
                        {a.type} · {a.etat}
                      </p>
                      {a.etat !== 'Résolue' && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateField({
                              table: 'alertes',
                              recordId: a.id,
                              field: 'etat',
                              newValue: 'Résolue',
                              motif: 'Marquée vérifiée depuis la fiche.',
                            })
                          }
                          className="text-[11.5px] font-semibold text-[#0D5C46] hover:underline"
                        >
                          Vérifier
                        </button>
                      )}
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[12px] text-[#1A2620]">
                      {a.message}
                    </p>
                  </div>
                ))}
              </AssociationCard>
            )}

            {/* Pièces jointes Card (Screenshot 3 bottom-right exact pattern) */}
            <AssociationCard
              title={`Pièces jointes (${recordAttachments.length})`}
              onAdd={() => fileUploadRef.current?.click()}
              addLabel="Ajouter"
              emptyText="Affichez les fichiers ou photos chargés sur cette fiche."
            >
              {recordAttachments.map((att) => (
                <div
                  key={att.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[#E8EEEA] bg-[#FAFDFB] px-2.5 py-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {att.type === 'image' ? (
                      <img
                        src={att.url}
                        alt={att.name}
                        onClick={() => setLightboxUrl(att.url)}
                        className="h-8 w-8 shrink-0 rounded object-cover cursor-pointer"
                      />
                    ) : (
                      <FileText className="h-4 w-4 shrink-0 text-[#0D5C46]" />
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-[12px] font-medium text-[#1A2620]">
                        {att.name}
                      </p>
                      <p className="text-[10.5px] text-[#728279]">
                        {att.sizeLabel} · {att.uploadedAt}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveAttachment(att.id)}
                    aria-label="Retirer la pièce jointe"
                    className="rounded p-1 text-[#728279] hover:text-[#DC2626]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </AssociationCard>
          </aside>
        )}
      </div>

      {/* Image Lightbox */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <div className="relative max-w-4xl w-full" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setLightboxUrl(null)}
              aria-label="Fermer l’image"
              className="absolute -top-10 right-0 rounded-full bg-white/15 p-2 text-white hover:bg-white/25"
            >
              <X className="h-5 w-5" />
            </button>
            <img
              src={lightboxUrl}
              alt="Aperçu photo"
              referrerPolicy="no-referrer"
              className="max-h-[82vh] w-full rounded-xl object-contain bg-black"
            />
          </div>
        </div>
      )}
    </div>
  );
};

interface AssociationCardProps {
  title: string;
  onAdd?: () => void;
  addLabel?: string;
  emptyText?: string;
  children: React.ReactNode;
}

const AssociationCard: React.FC<AssociationCardProps> = ({
  title,
  onAdd,
  addLabel = '+ Ajouter',
  emptyText,
  children,
}) => {
  const [open, setOpen] = useState(true);
  const hasChildren = React.Children.count(children) > 0;

  return (
    <div className="rounded-xl border border-[#E3E8E5] bg-white p-3.5">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="flex items-center gap-1.5 text-left font-display text-[13px] font-bold text-[#1A2620] min-w-0"
        >
          {open ? (
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#0D5C46]" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#728279]" />
          )}
          <span className="truncate">{title}</span>
        </button>

        {onAdd && (
          <button
            type="button"
            onClick={onAdd}
            className="text-[12px] font-semibold text-[#0F6D54] hover:underline whitespace-nowrap shrink-0"
          >
            {addLabel}
          </button>
        )}
      </div>

      {open && (
        <div className="mt-2.5 space-y-2">
          {hasChildren ? (
            children
          ) : (
            <p className="py-2 text-center text-[12px] text-[#728279]">
              {emptyText}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
