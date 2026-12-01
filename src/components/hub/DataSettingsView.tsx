import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ListChecks,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  AnyRecord,
  CustomDropdownDef,
  DataSettings,
  DataSettingsLists,
  DataSettingsThresholds,
  DatabaseState,
  DictionnaireRecord,
  TableKey,
} from '../../types/database';
import { DEFAULT_DATA_SETTINGS } from '../../data/databaseSeed';
import { PRIMARY_TABLES, TABLE_META } from '../../utils/tableConfig';

interface DataSettingsViewProps {
  db: DatabaseState;
  settings: DataSettings;
  onUpdateSettings: (next: DataSettings, toastMsg?: string) => void;
  onScanAlerts: () => void;
  onAddRule: (rule: DictionnaireRecord) => void;
}

type SettingsTab = 'lists' | 'thresholds' | 'rules';

interface ListMeta {
  key: keyof DataSettingsLists;
  title: string;
  usedIn: string;
  placeholder: string;
  group: 'filieres' | 'post_recolte' | 'marches' | 'op_form';
}

const LIST_DEFINITIONS: ListMeta[] = [
  {
    key: 'cultures',
    title: 'Cultures & filières',
    usedIn: 'Productions · Pertes · Commercialisation · Analyse',
    placeholder: 'Ex. Carotte, Chou, Patate douce…',
    group: 'filieres',
  },
  {
    key: 'campagnes',
    title: 'Campagnes agricoles',
    usedIn: 'Productions · Analyse Production',
    placeholder: 'Ex. 2027 (Contre-saison)…',
    group: 'filieres',
  },
  {
    key: 'etapes_perte',
    title: 'Étapes de perte post-récolte',
    usedIn: 'Pertes & post-récolte · Analyse Pertes',
    placeholder: 'Ex. Pré-refroidissement…',
    group: 'post_recolte',
  },
  {
    key: 'pratiques_sechage',
    title: 'Pratiques de séchage',
    usedIn: 'Pertes & post-récolte',
    placeholder: 'Ex. Séchoir solaire tunnel…',
    group: 'post_recolte',
  },
  {
    key: 'pratiques_tri',
    title: 'Pratiques de tri',
    usedIn: 'Pertes & post-récolte · Analyse Pertes',
    placeholder: 'Ex. Tri double contrôle…',
    group: 'post_recolte',
  },
  {
    key: 'pratiques_calibrage',
    title: 'Pratiques de calibrage',
    usedIn: 'Pertes & post-récolte',
    placeholder: 'Ex. Calibrage mécanique…',
    group: 'post_recolte',
  },
  {
    key: 'pratiques_conditionnement',
    title: 'Types de conditionnement',
    usedIn: 'Pertes & post-récolte',
    placeholder: 'Ex. Sacs filet 15 kg…',
    group: 'post_recolte',
  },
  {
    key: 'circuits_vente',
    title: 'Circuits de vente',
    usedIn: 'Commercialisation · Analyse Prix',
    placeholder: 'Ex. Export sous-régional, Hôtels…',
    group: 'marches',
  },
  {
    key: 'marches_destination',
    title: 'Marchés de destination',
    usedIn: 'Commercialisation · Analyse Prix',
    placeholder: 'Ex. Kaolack, Ziguinchor, Rufisque…',
    group: 'marches',
  },
  {
    key: 'types_op',
    title: 'Types d’organisations (OP)',
    usedIn: 'Organisations · Analyse Organisations',
    placeholder: 'Ex. Fédération, Réseau…',
    group: 'op_form',
  },
  {
    key: 'domaines_formation',
    title: 'Domaines de formation',
    usedIn: 'Formations · Analyse Formations',
    placeholder: 'Ex. Comptabilité simplifiée…',
    group: 'op_form',
  },
];

const LIST_GROUPS: { id: ListMeta['group']; title: string }[] = [
  { id: 'filieres', title: 'Filières & Campagnes' },
  { id: 'post_recolte', title: 'Pratiques post-récolte & Pertes' },
  { id: 'marches', title: 'Commercialisation & Marchés' },
  { id: 'op_form', title: 'Organisations & Formations' },
];

interface ThresholdMeta {
  key: keyof DataSettingsThresholds;
  label: string;
  unit: string;
  min: number;
  max: number;
  where: string;
  why: string;
}

const THRESHOLD_DEFINITIONS: ThresholdMeta[] = [
  {
    key: 'criticalLossPct',
    label: 'Seuil d’alerte pertes critiques',
    unit: '%',
    min: 5,
    max: 60,
    where: 'Vérification qualité (À vérifier)',
    why: 'Tout relevé de pertes supérieur à ce taux génère automatiquement une alerte critique à vérifier.',
  },
  {
    key: 'targetLossPct',
    label: 'Cible taux de pertes post-récolte',
    unit: '%',
    min: 5,
    max: 45,
    where: 'Analyse & KPIs → Pertes & Froid',
    why: 'Détermine si un site apparaît en vert (conforme) ou en rouge (écart à réduire).',
  },
  {
    key: 'targetWomenPct',
    label: 'Cible représentation des femmes',
    unit: '%',
    min: 10,
    max: 90,
    where: 'Analyse & KPIs → Organisations',
    why: 'Référence d’inclusion pour évaluer la place des productrices dans les OP accompagnées.',
  },
  {
    key: 'targetYouthPct',
    label: 'Cible représentation des jeunes (< 35 ans)',
    unit: '%',
    min: 10,
    max: 80,
    where: 'Analyse & KPIs → Organisations',
    why: 'Objectif d’intégration des jeunes producteurs dans les coopératives et GIE.',
  },
  {
    key: 'targetOffSeasonGainPct',
    label: 'Cible gain prix hors-saison',
    unit: '%',
    min: 15,
    max: 200,
    where: 'Analyse & KPIs → Commercialisation',
    why: 'Gain minimal attendu entre le prix bord champ en pleine récolte et la vente différée.',
  },
  {
    key: 'volumeTolerancePct',
    label: 'Tolérance cohérence volume récolté',
    unit: '%',
    min: 1,
    max: 25,
    where: 'Vérification qualité (Productions)',
    why: 'Écart maximal accepté entre le volume saisi et le produit Superficie × Rendement avant alerte.',
  },
];

function friendlyFormatLabel(fmt: DictionnaireRecord['format']): string {
  switch (fmt) {
    case 'Entier':
    case 'Décimal':
      return 'Nombre';
    case 'Liste':
      return 'Liste déroulante';
    case 'Tableau':
      return 'Choix multiple';
    case 'Objet':
      return 'Grille de pratiques';
    case 'GPS':
      return 'Coordonnées GPS';
    default:
      return fmt;
  }
}

export const DataSettingsView: React.FC<DataSettingsViewProps> = ({
  db,
  settings,
  onUpdateSettings,
  onScanAlerts,
  onAddRule,
}) => {
  const [tab, setTab] = useState<SettingsTab>('lists');
  const [draftInputs, setDraftInputs] = useState<Record<string, string>>({});
  const [ruleTableFilter, setRuleTableFilter] = useState<string>('ALL');
  const [ruleSearch, setRuleSearch] = useState('');

  // Custom dropdown list creator state
  const [showNewListForm, setShowNewListForm] = useState(false);
  const [newListLabel, setNewListLabel] = useState('');
  const [newListTable, setNewListTable] = useState<TableKey>('productions');
  const [newListOptionsRaw, setNewListOptionsRaw] = useState('');
  const [customDraftInputs, setCustomDraftInputs] = useState<Record<string, string>>({});

  // Inline add-rule drawer/form inside Rules tab
  const [showNewRuleForm, setShowNewRuleForm] = useState(false);
  const [newRuleTable, setNewRuleTable] = useState<TableKey>('productions');
  const [newRuleField, setNewRuleField] = useState('');
  const [newRuleDef, setNewRuleDef] = useState('');
  const [newRuleControl, setNewRuleControl] = useState('');
  const [newRuleSource, setNewRuleSource] = useState('Enquête terrain');

  // Count how many existing records use each dropdown value so users see real impact
  const usageCounts = useMemo(() => {
    const countMap = (values: string[]) => {
      const m = new Map<string, number>();
      for (const v of values) m.set(v, (m.get(v) ?? 0) + 1);
      return m;
    };

    return {
      cultures: countMap([
        ...db.productions.map((r) => r.culture),
        ...db.pertes.map((r) => r.culture),
        ...db.prix.map((r) => r.culture),
        ...db.organisations.flatMap((r) => r.filieres),
      ]),
      campagnes: countMap(db.productions.map((r) => r.campagne)),
      types_op: countMap(db.organisations.map((r) => r.type)),
      etapes_perte: countMap(db.pertes.map((r) => r.etape)),
      pratiques_sechage: countMap(db.pertes.map((r) => r.pratiques.sechage)),
      pratiques_tri: countMap(db.pertes.map((r) => r.pratiques.tri)),
      pratiques_calibrage: countMap(db.pertes.map((r) => r.pratiques.calibrage)),
      pratiques_conditionnement: countMap(
        db.pertes.map((r) => r.pratiques.conditionnement)
      ),
      circuits_vente: countMap(db.prix.flatMap((r) => r.circuits)),
      marches_destination: countMap(db.prix.flatMap((r) => r.marches)),
      domaines_formation: countMap(db.formations.map((r) => r.domaine)),
    } as Record<keyof DataSettingsLists, Map<string, number>>;
  }, [db]);

  const handleAddListValue = (listKey: keyof DataSettingsLists) => {
    const raw = (draftInputs[listKey] ?? '').trim();
    if (!raw) return;
    const current = settings.lists[listKey];
    const exists = current.some(
      (item) => item.toLowerCase() === raw.toLowerCase()
    );
    if (exists) {
      setDraftInputs((prev) => ({ ...prev, [listKey]: '' }));
      return;
    }
    onUpdateSettings(
      {
        ...settings,
        lists: {
          ...settings.lists,
          [listKey]: [...current, raw],
        },
      },
      `« ${raw} » ajouté à la liste déroulante.`
    );
    setDraftInputs((prev) => ({ ...prev, [listKey]: '' }));
  };

  const handleRemoveListValue = (
    listKey: keyof DataSettingsLists,
    value: string
  ) => {
    const current = settings.lists[listKey];
    if (current.length <= 1) return;
    onUpdateSettings(
      {
        ...settings,
        lists: {
          ...settings.lists,
          [listKey]: current.filter((v) => v !== value),
        },
      },
      `« ${value} » retiré de la liste.`
    );
  };

  const handleResetList = (listKey: keyof DataSettingsLists) => {
    onUpdateSettings(
      {
        ...settings,
        lists: {
          ...settings.lists,
          [listKey]: [...DEFAULT_DATA_SETTINGS.lists[listKey]],
        },
      },
      'Liste restaurée aux valeurs initiales.'
    );
  };

  const handleThresholdChange = (
    key: keyof DataSettingsThresholds,
    value: number
  ) => {
    if (!Number.isFinite(value)) return;
    onUpdateSettings({
      ...settings,
      thresholds: {
        ...settings.thresholds,
        [key]: value,
      },
    });
  };

  const handleResetThresholds = () => {
    onUpdateSettings(
      {
        ...settings,
        thresholds: { ...DEFAULT_DATA_SETTINGS.thresholds },
      },
      'Seuils et cibles restaurés par défaut.'
    );
  };

  const filteredRules = useMemo(() => {
    const primarySet = new Set<TableKey>(PRIMARY_TABLES);
    const q = ruleSearch.trim().toLowerCase();
    return db.dictionnaire.filter((r) => {
      if (!primarySet.has(r.table)) return false;
      if (ruleTableFilter !== 'ALL' && r.table !== ruleTableFilter) return false;
      if (q) {
        const hay = `${r.champ} ${r.definition} ${r.regle} ${r.source}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [db.dictionnaire, ruleTableFilter, ruleSearch]);

  const handleCreateRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRuleField.trim() || !newRuleDef.trim()) return;
    onAddRule({
      id: `dic-${Date.now()}`,
      table: newRuleTable,
      champ: newRuleField.trim(),
      definition: newRuleDef.trim(),
      format: 'Liste',
      source: newRuleSource.trim() || 'Enquête terrain',
      regle: newRuleControl.trim() || 'Valeur issue de la liste contrôlée.',
      frequence: 'Mensuelle',
      obligatoire: true,
    });
    setNewRuleField('');
    setNewRuleDef('');
    setNewRuleControl('');
    setShowNewRuleForm(false);
  };

  const customLists = settings.customLists ?? [];

  const customUsageCounts = useMemo(() => {
    const out = new Map<string, Map<string, number>>();
    for (const def of customLists) {
      const m = new Map<string, number>();
      const rows = db[def.table] as AnyRecord[];
      for (const row of rows) {
        const cf = (row as unknown as { custom_fields?: Record<string, string> })
          .custom_fields;
        const val = cf?.[def.id];
        if (val) m.set(val, (m.get(val) ?? 0) + 1);
      }
      out.set(def.id, m);
    }
    return out;
  }, [db, customLists]);

  const handleCreateCustomList = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newListLabel.trim();
    if (!label) return;
    const options = Array.from(
      new Set(
        newListOptionsRaw
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      )
    );
    if (options.length === 0) return;

    const created: CustomDropdownDef = {
      id: `clist-${Date.now()}`,
      label,
      table: newListTable,
      options,
    };
    onUpdateSettings(
      {
        ...settings,
        customLists: [...customLists, created],
      },
      `Nouvelle liste « ${label} » activée dans ${TABLE_META[newListTable].label}.`
    );
    setNewListLabel('');
    setNewListOptionsRaw('');
    setShowNewListForm(false);
  };

  const handleAddCustomOption = (listId: string) => {
    const raw = (customDraftInputs[listId] ?? '').trim();
    if (!raw) return;
    const target = customLists.find((l) => l.id === listId);
    if (!target) return;
    if (target.options.some((o) => o.toLowerCase() === raw.toLowerCase())) {
      setCustomDraftInputs((prev) => ({ ...prev, [listId]: '' }));
      return;
    }
    onUpdateSettings(
      {
        ...settings,
        customLists: customLists.map((l) =>
          l.id === listId ? { ...l, options: [...l.options, raw] } : l
        ),
      },
      `« ${raw} » ajouté à « ${target.label} ».`
    );
    setCustomDraftInputs((prev) => ({ ...prev, [listId]: '' }));
  };

  const handleRemoveCustomOption = (listId: string, option: string) => {
    const target = customLists.find((l) => l.id === listId);
    if (!target || target.options.length <= 1) return;
    onUpdateSettings(
      {
        ...settings,
        customLists: customLists.map((l) =>
          l.id === listId
            ? { ...l, options: l.options.filter((o) => o !== option) }
            : l
        ),
      },
      `« ${option} » retiré de « ${target.label} ».`
    );
  };

  const handleDeleteCustomList = (listId: string) => {
    const target = customLists.find((l) => l.id === listId);
    if (!target) return;
    onUpdateSettings(
      {
        ...settings,
        customLists: customLists.filter((l) => l.id !== listId),
      },
      `Liste personnalisée « ${target.label} » supprimée.`
    );
  };

  const totalListValues = useMemo(() => {
    const baseCount = Object.values(settings.lists).reduce(
      (sum, arr) => sum + arr.length,
      0
    );
    const customCount = customLists.reduce(
      (sum, l) => sum + l.options.length,
      0
    );
    return baseCount + customCount;
  }, [settings.lists, customLists]);

  return (
    <div className="flex-1 bg-[#F4F6F5] lg:overflow-y-auto crm-scroll">
      <div className="mx-auto max-w-[1440px] space-y-5 px-3.5 py-4 sm:px-6 sm:py-6">
        {/* Executive Dark Header Banner */}
        <header className="rounded-2xl bg-[#111927] px-4 py-4 sm:px-6 sm:py-5 text-white shadow-xs">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="font-display text-[19px] sm:text-[22px] font-bold tracking-tight">
                Paramètres de données
              </h1>
              <p className="mt-0.5 text-[12.5px] sm:text-[13px] text-[#9FB0C4]">
                Pilotez les listes déroulantes, les seuils d’alerte et les règles de saisie de toute l’application
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[12px] font-semibold">
              <span className="rounded-lg bg-[#1F2A3C] px-3 py-1.5 text-[#D2DCE8] tabular-nums">
                {LIST_DEFINITIONS.length + customLists.length} listes · {totalListValues} choix
              </span>
              <span className="rounded-lg bg-[#1F2A3C] px-3 py-1.5 text-[#86DFB9] tabular-nums">
                6 seuils actifs
              </span>
            </div>
          </div>
        </header>

        {/* 3 Clean Section Tabs */}
        <nav aria-label="Sections paramètres" className="overflow-x-auto -mx-3.5 px-3.5 sm:mx-0 sm:px-0">
          <div className="inline-flex sm:flex items-center gap-1.5 pb-1">
            <button
              type="button"
              onClick={() => setTab('lists')}
              className={`inline-flex h-9.5 shrink-0 items-center gap-2 rounded-xl px-4 text-[13px] font-semibold transition-colors ${
                tab === 'lists'
                  ? 'bg-[#111927] text-white'
                  : 'border border-[#DFE6E2] bg-white text-[#41534A] hover:bg-[#EDF2EF]'
              }`}
            >
              <ListChecks className="h-4 w-4" />
              <span>Listes déroulantes</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('thresholds')}
              className={`inline-flex h-9.5 shrink-0 items-center gap-2 rounded-xl px-4 text-[13px] font-semibold transition-colors ${
                tab === 'thresholds'
                  ? 'bg-[#111927] text-white'
                  : 'border border-[#DFE6E2] bg-white text-[#41534A] hover:bg-[#EDF2EF]'
              }`}
            >
              <SlidersHorizontal className="h-4 w-4" />
              <span>Seuils & Cibles</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('rules')}
              className={`inline-flex h-9.5 shrink-0 items-center gap-2 rounded-xl px-4 text-[13px] font-semibold transition-colors ${
                tab === 'rules'
                  ? 'bg-[#111927] text-white'
                  : 'border border-[#DFE6E2] bg-white text-[#41534A] hover:bg-[#EDF2EF]'
              }`}
            >
              <BookOpen className="h-4 w-4" />
              <span>Règles de saisie</span>
            </button>
          </div>
        </nav>

        {/* =============================================================== */}
        {/* TAB 1 — LISTES DÉROULANTES                                      */}
        {/* =============================================================== */}
        {tab === 'lists' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-[#CFE3DA] bg-[#EEF9F3] px-4 py-3 text-[13px] text-[#174636]">
              <p>
                <strong>Synchronisation immédiate :</strong> chaque choix ajouté ou retiré ici met automatiquement à jour les formulaires, les fiches et les filtres, sans modifier les formules de calcul.
              </p>
              <button
                type="button"
                onClick={() => setShowNewListForm((v) => !v)}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[#111927] px-3.5 text-[12.5px] font-semibold text-white hover:bg-[#1E293B]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Nouvelle liste déroulante</span>
              </button>
            </div>

            {/* New Custom Dropdown Builder */}
            {showNewListForm && (
              <form
                onSubmit={handleCreateCustomList}
                className="rounded-2xl border border-[#BFD7CC] bg-white p-5 space-y-4 shadow-xs"
              >
                <div>
                  <h2 className="font-display text-[15.5px] font-bold text-[#111927]">
                    Créer une nouvelle liste déroulante
                  </h2>
                  <p className="mt-0.5 text-[12.5px] text-[#5F7067]">
                    Elle apparaîtra automatiquement dans le formulaire de création, la fiche détaillée et les filtres du module choisi, sans toucher aux règles de calcul.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                  <div>
                    <label className="block mb-1 text-[12px] font-semibold text-[#3C4E44]">
                      Nom de la liste *
                    </label>
                    <input
                      required
                      value={newListLabel}
                      onChange={(e) => setNewListLabel(e.target.value)}
                      placeholder="Ex. Variété, Mode de transport…"
                      className="h-9.5 w-full rounded-lg border border-[#CBD4CF] bg-white px-3 text-[13px] focus:border-[#0D5C46] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block mb-1 text-[12px] font-semibold text-[#3C4E44]">
                      Module où l’afficher *
                    </label>
                    <select
                      value={newListTable}
                      onChange={(e) => setNewListTable(e.target.value as TableKey)}
                      className="h-9.5 w-full rounded-lg border border-[#CBD4CF] bg-white px-2.5 text-[13px] focus:border-[#0D5C46] focus:outline-none"
                    >
                      {PRIMARY_TABLES.map((t) => (
                        <option key={t} value={t}>
                          {TABLE_META[t].label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block mb-1 text-[12px] font-semibold text-[#3C4E44]">
                      Choix initiaux (séparés par virgules) *
                    </label>
                    <input
                      required
                      value={newListOptionsRaw}
                      onChange={(e) => setNewListOptionsRaw(e.target.value)}
                      placeholder="Ex. Violet de Galmi, Safari, Orient F1"
                      className="h-9.5 w-full rounded-lg border border-[#CBD4CF] bg-white px-3 text-[13px] focus:border-[#0D5C46] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowNewListForm(false)}
                    className="h-9 rounded-lg px-3.5 text-[12.5px] font-semibold text-[#55665D] hover:bg-[#EDF1EE]"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    className="h-9 rounded-lg bg-[#0D5C46] px-4 text-[12.5px] font-semibold text-white hover:bg-[#0A4A38]"
                  >
                    Créer la liste
                  </button>
                </div>
              </form>
            )}

            {/* User-created Custom Dropdown Lists */}
            {customLists.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-[12.5px] font-bold uppercase tracking-wider text-[#0D5C46] px-0.5">
                  Listes personnalisées ajoutées ({customLists.length})
                </h2>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {customLists.map((def) => {
                    const counts = customUsageCounts.get(def.id) ?? new Map<string, number>();
                    const draft = customDraftInputs[def.id] ?? '';
                    return (
                      <article
                        key={def.id}
                        className="flex flex-col justify-between rounded-2xl border border-[#C6DDD3] bg-white p-4 sm:p-5"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h3 className="font-display text-[15px] font-bold text-[#111927]">
                                {def.label}
                              </h3>
                              <p className="mt-0.5 text-[12px] text-[#64756C]">
                                Module : {TABLE_META[def.table]?.label ?? def.table} · Champ libre sans impact sur les formules
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleDeleteCustomList(def.id)}
                              title="Supprimer cette liste"
                              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] font-semibold text-[#C81E1E] hover:bg-[#FEF2F2] shrink-0"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Supprimer</span>
                            </button>
                          </div>

                          <div className="mt-3.5 flex flex-wrap gap-2">
                            {def.options.map((opt) => {
                              const used = counts.get(opt) ?? 0;
                              return (
                                <span
                                  key={opt}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE4E0] bg-[#F8FAF9] pl-2.5 pr-1.5 py-1 text-[12.5px] font-medium text-[#1E2E26]"
                                >
                                  <span>{opt}</span>
                                  {used > 0 && (
                                    <span
                                      title={`Utilisé dans ${used} fiche(s)`}
                                      className="rounded bg-[#E6EFEA] px-1.5 font-mono text-[10.5px] font-bold text-[#2F5948] tabular-nums"
                                    >
                                      {used}
                                    </span>
                                  )}
                                  {def.options.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleRemoveCustomOption(def.id, opt)
                                      }
                                      aria-label={`Retirer ${opt}`}
                                      className="ml-0.5 rounded p-0.5 text-[#7A8C83] hover:bg-[#FCE7EB] hover:text-[#D11943] transition-colors"
                                    >
                                      <X className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                </span>
                              );
                            })}
                          </div>
                        </div>

                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            handleAddCustomOption(def.id);
                          }}
                          className="mt-4 flex items-center gap-2 border-t border-[#EDF1EE] pt-3.5"
                        >
                          <input
                            type="text"
                            value={draft}
                            onChange={(e) =>
                              setCustomDraftInputs((prev) => ({
                                ...prev,
                                [def.id]: e.target.value,
                              }))
                            }
                            placeholder={`Ajouter un choix à « ${def.label} »…`}
                            className="h-9 flex-1 min-w-0 rounded-lg border border-[#D2DCD7] bg-white px-3 text-[13px] text-[#1A2620] placeholder:text-[#8B9B93] focus:border-[#0D5C46] focus:outline-none"
                          />
                          <button
                            type="submit"
                            disabled={!draft.trim()}
                            className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg bg-[#0D5C46] px-3 text-[12.5px] font-semibold text-white hover:bg-[#0A4A38] disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <span>Ajouter</span>
                          </button>
                        </form>
                      </article>
                    );
                  })}
                </div>
              </section>
            )}

            {LIST_GROUPS.map((group) => {
              const groupLists = LIST_DEFINITIONS.filter((l) => l.group === group.id);
              return (
                <section key={group.id} className="space-y-3">
                  <h2 className="text-[12.5px] font-bold uppercase tracking-wider text-[#55665D] px-0.5">
                    {group.title}
                  </h2>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {groupLists.map((meta) => {
                      const items = settings.lists[meta.key];
                      const defaults = DEFAULT_DATA_SETTINGS.lists[meta.key];
                      const isModified =
                        items.length !== defaults.length ||
                        items.some((v, i) => v !== defaults[i]);
                      const counts = usageCounts[meta.key];
                      const draft = draftInputs[meta.key] ?? '';

                      return (
                        <article
                          key={meta.key}
                          className="flex flex-col justify-between rounded-2xl border border-[#DFE6E2] bg-white p-4 sm:p-5"
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <h3 className="font-display text-[15px] font-bold text-[#111927]">
                                  {meta.title}
                                </h3>
                                <p className="mt-0.5 text-[12px] text-[#64756C]">
                                  Utilisé dans : {meta.usedIn}
                                </p>
                              </div>
                              {isModified && (
                                <button
                                  type="button"
                                  onClick={() => handleResetList(meta.key)}
                                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] font-semibold text-[#0D5C46] hover:bg-[#ECF8F3] shrink-0"
                                >
                                  <RotateCcw className="h-3 w-3" />
                                  <span>Défaut</span>
                                </button>
                              )}
                            </div>

                            {/* Values list */}
                            <div className="mt-3.5 flex flex-wrap gap-2">
                              {items.map((val) => {
                                const used = counts.get(val) ?? 0;
                                return (
                                  <span
                                    key={val}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE4E0] bg-[#F8FAF9] pl-2.5 pr-1.5 py-1 text-[12.5px] font-medium text-[#1E2E26]"
                                  >
                                    <span>{val}</span>
                                    {used > 0 && (
                                      <span
                                        title={`Utilisé dans ${used} fiche(s)`}
                                        className="rounded bg-[#E6EFEA] px-1.5 py-0.2 font-mono text-[10.5px] font-bold text-[#2F5948] tabular-nums"
                                      >
                                        {used}
                                      </span>
                                    )}
                                    {items.length > 1 && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleRemoveListValue(meta.key, val)
                                        }
                                        aria-label={`Retirer ${val}`}
                                        className="ml-0.5 rounded p-0.5 text-[#7A8C83] hover:bg-[#FCE7EB] hover:text-[#D11943] transition-colors"
                                      >
                                        <X className="h-3.5 w-3.5" />
                                      </button>
                                    )}
                                  </span>
                                );
                              })}
                            </div>
                          </div>

                          {/* Add new choice */}
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              handleAddListValue(meta.key);
                            }}
                            className="mt-4 flex items-center gap-2 border-t border-[#EDF1EE] pt-3.5"
                          >
                            <input
                              type="text"
                              value={draft}
                              onChange={(e) =>
                                setDraftInputs((prev) => ({
                                  ...prev,
                                  [meta.key]: e.target.value,
                                }))
                              }
                              placeholder={meta.placeholder}
                              className="h-9 flex-1 min-w-0 rounded-lg border border-[#D2DCD7] bg-white px-3 text-[13px] text-[#1A2620] placeholder:text-[#8B9B93] focus:border-[#0D5C46] focus:outline-none"
                            />
                            <button
                              type="submit"
                              disabled={!draft.trim()}
                              className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg bg-[#0D5C46] px-3 text-[12.5px] font-semibold text-white hover:bg-[#0A4A38] disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              <span>Ajouter</span>
                            </button>
                          </form>
                        </article>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        )}

        {/* =============================================================== */}
        {/* TAB 2 — SEUILS & CIBLES                                         */}
        {/* =============================================================== */}
        {tab === 'thresholds' && (
          <section className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {THRESHOLD_DEFINITIONS.map((item) => {
                const current = settings.thresholds[item.key];
                const defaultVal = DEFAULT_DATA_SETTINGS.thresholds[item.key];
                const isChanged = current !== defaultVal;

                return (
                  <article
                    key={item.key}
                    className="flex flex-col justify-between rounded-2xl border border-[#DFE6E2] bg-white p-4 sm:p-5"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <span className="text-[11px] font-bold uppercase tracking-wider text-[#0D5C46]">
                            {item.where}
                          </span>
                          <h3 className="mt-0.5 font-display text-[15.5px] font-bold text-[#111927]">
                            {item.label}
                          </h3>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <input
                            type="number"
                            min={item.min}
                            max={item.max}
                            step="1"
                            aria-label={item.label}
                            value={current}
                            onChange={(e) =>
                              handleThresholdChange(
                                item.key,
                                Math.max(
                                  item.min,
                                  Math.min(item.max, Number(e.target.value) || 0)
                                )
                              )
                            }
                            className="h-10 w-20 rounded-xl border border-[#CBD6D0] bg-[#FAFBFB] px-2.5 text-center font-mono text-[16px] font-extrabold text-[#111927] tabular-nums focus:border-[#0D5C46] focus:bg-white focus:outline-none"
                          />
                          <span className="text-[14px] font-bold text-[#5F7067]">
                            {item.unit}
                          </span>
                        </div>
                      </div>

                      <p className="mt-2.5 text-[13px] text-[#55665D] leading-relaxed">
                        {item.why}
                      </p>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-[#EDF1EE] pt-3 text-[12px] text-[#6E7F76]">
                      <span>
                        Valeur initiale : <strong className="text-[#24332C]">{defaultVal} {item.unit}</strong>
                      </span>
                      {isChanged && (
                        <span className="font-semibold text-[#0D5C46]">
                          Modifié
                        </span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#DFE6E2] bg-white px-5 py-4">
              <div className="flex items-center gap-2.5 text-[13px] text-[#41534A]">
                <CheckCircle2 className="h-4.5 w-4.5 text-[#0D8A4E] shrink-0" />
                <span>
                  Les modifications s’appliquent instantanément aux graphiques d’Analyse & KPIs et aux contrôles qualité.
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleResetThresholds}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#CBD5D0] bg-white px-3.5 text-[13px] font-semibold text-[#24332C] hover:bg-[#F5F7F6]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Seuils par défaut</span>
                </button>
                <button
                  type="button"
                  onClick={onScanAlerts}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0D5C46] px-4 text-[13px] font-semibold text-white hover:bg-[#0A4A38]"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>Relancer la vérification qualité</span>
                </button>
              </div>
            </div>
          </section>
        )}

        {/* =============================================================== */}
        {/* TAB 3 — RÈGLES DE SAISIE (GUIDE TERRAIN)                        */}
        {/* =============================================================== */}
        {tab === 'rules' && (
          <section className="overflow-hidden rounded-2xl border border-[#DFE6E2] bg-white">
            <div className="flex flex-col gap-3 border-b border-[#EDF1EE] px-4 py-4 sm:px-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-[16px] font-bold text-[#111927]">
                    Guide & Règles de saisie terrain
                  </h2>
                  <p className="mt-0.5 text-[12.5px] text-[#64756C]">
                    Définitions partagées et consignes de collecte pour garantir la cohérence entre les 4 sites
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setShowNewRuleForm((v) => !v)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#111927] px-3.5 text-[12.5px] font-semibold text-white hover:bg-[#1E293B]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Ajouter une règle</span>
                </button>
              </div>

              {showNewRuleForm && (
                <form
                  onSubmit={handleCreateRule}
                  className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 rounded-xl border border-[#D4E2DB] bg-[#F6FAF8] p-4"
                >
                  <div>
                    <label className="block text-[11.5px] font-semibold text-[#3C4E44] mb-1">
                      Module concerné
                    </label>
                    <select
                      value={newRuleTable}
                      onChange={(e) => setNewRuleTable(e.target.value as TableKey)}
                      className="h-9 w-full rounded-lg border border-[#CBD4CF] bg-white px-2.5 text-[13px]"
                    >
                      {PRIMARY_TABLES.map((t) => (
                        <option key={t} value={t}>
                          {TABLE_META[t].label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11.5px] font-semibold text-[#3C4E44] mb-1">
                      Champ / notion *
                    </label>
                    <input
                      required
                      value={newRuleField}
                      onChange={(e) => setNewRuleField(e.target.value)}
                      placeholder="Ex. Jeunes (< 35 ans)"
                      className="h-9 w-full rounded-lg border border-[#CBD4CF] bg-white px-3 text-[13px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11.5px] font-semibold text-[#3C4E44] mb-1">
                      Définition claire *
                    </label>
                    <input
                      required
                      value={newRuleDef}
                      onChange={(e) => setNewRuleDef(e.target.value)}
                      placeholder="Comment le renseigner…"
                      className="h-9 w-full rounded-lg border border-[#CBD4CF] bg-white px-3 text-[13px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11.5px] font-semibold text-[#3C4E44] mb-1">
                      Règle de contrôle
                    </label>
                    <input
                      value={newRuleControl}
                      onChange={(e) => setNewRuleControl(e.target.value)}
                      placeholder="Ex. Toujours ≤ total membres"
                      className="h-9 w-full rounded-lg border border-[#CBD4CF] bg-white px-3 text-[13px]"
                    />
                  </div>
                  <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap items-center justify-between gap-2 pt-1">
                    <input
                      value={newRuleSource}
                      onChange={(e) => setNewRuleSource(e.target.value)}
                      placeholder="Source (ex. Registre OP)"
                      className="h-8.5 w-full sm:w-64 rounded-lg border border-[#CBD4CF] bg-white px-3 text-[12.5px]"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowNewRuleForm(false)}
                        className="h-8.5 rounded-lg px-3 text-[12.5px] font-semibold text-[#55665D] hover:bg-[#E7ECE9]"
                      >
                        Annuler
                      </button>
                      <button
                        type="submit"
                        className="h-8.5 rounded-lg bg-[#0D5C46] px-4 text-[12.5px] font-semibold text-white hover:bg-[#0A4A38]"
                      >
                        Enregistrer
                      </button>
                    </div>
                  </div>
                </form>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[200px] max-w-sm">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A8C83]" />
                  <input
                    type="text"
                    value={ruleSearch}
                    onChange={(e) => setRuleSearch(e.target.value)}
                    placeholder="Rechercher une règle ou un champ…"
                    className="h-9 w-full rounded-lg border border-[#D5DDD9] bg-white pl-9 pr-3 text-[13px] text-[#1A2620] focus:border-[#0D5C46] focus:outline-none"
                  />
                </div>

                <select
                  aria-label="Filtrer par module"
                  value={ruleTableFilter}
                  onChange={(e) => setRuleTableFilter(e.target.value)}
                  className="h-9 rounded-lg border border-[#D5DDD9] bg-white px-3 text-[13px] font-medium text-[#24332C] focus:border-[#0D5C46] focus:outline-none"
                >
                  <option value="ALL">Tous les modules</option>
                  {PRIMARY_TABLES.map((t) => (
                    <option key={t} value={t}>
                      {TABLE_META[t].label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {filteredRules.length === 0 ? (
              <div className="px-6 py-10 text-center text-[13.5px] text-[#64756C]">
                Aucune règle ne correspond à cette recherche.
              </div>
            ) : (
              <div className="divide-y divide-[#EDF1EE]">
                {filteredRules.map((rule) => (
                  <div
                    key={rule.id}
                    className="flex flex-col gap-2 px-4 py-3.5 sm:px-5 lg:flex-row lg:items-start lg:justify-between lg:gap-6"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-[#EEF9F3] px-2 py-0.5 text-[11.5px] font-bold text-[#0B7443]">
                          {TABLE_META[rule.table]?.label ?? rule.table}
                        </span>
                        <span className="font-mono text-[13px] font-bold text-[#111927]">
                          {rule.champ}
                        </span>
                        <span className="rounded-md border border-[#DFE6E2] bg-[#F8FAF9] px-2 py-0.5 text-[11px] font-semibold text-[#55665D]">
                          {friendlyFormatLabel(rule.format)}
                        </span>
                      </div>
                      <p className="mt-1 text-[13.5px] text-[#24332C]">
                        {rule.definition}
                      </p>
                      <p className="mt-1 text-[12.5px] text-[#5F7067]">
                        <strong className="text-[#111927]">Règle :</strong> {rule.regle}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-[#64756C] lg:flex-col lg:items-end lg:shrink-0">
                      <span>Source : {rule.source}</span>
                      <span>Fréquence : {rule.frequence}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
};
