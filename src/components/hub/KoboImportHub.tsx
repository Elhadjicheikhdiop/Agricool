import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Code2,
  Database,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  Link2,
  Pencil,
  Play,
  Plus,
  Search,
  Table2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  KoboDraftRecord,
  KoboImportedForm,
  KoboParseResult,
  KoboSubmissionRecord,
  KoboSubmissionStatus,
} from '../../types/kobo';
import {
  buildAgriStockAutoCsvAttachments,
  downloadStarterJsonForm,
  downloadStarterXlsForm,
  mergeFormCsvAttachments,
  parseCsvAttachmentFile,
  parseImportedFormFile,
  stripXlsMarkdown,
} from '../../utils/xlsformEngine';
import { DataSettings, DatabaseState } from '../../types/database';
import { resolveSubmissionEntityLinks } from '../../utils/dataLinkage';
import { KoboDataResultsView } from './KoboDataResultsView';
import { KoboSurveyRunner } from './KoboSurveyRunner';

interface KoboImportHubProps {
  forms: KoboImportedForm[];
  db?: DatabaseState;
  dataSettings?: DataSettings;
  initialMode?: 'library' | 'data';
  canManageForms?: boolean;
  onRegisterForm: (form: KoboImportedForm) => void;
  onUpdateForm: (form: KoboImportedForm) => void;
  onDeleteForm: (formId: string) => void;
  onNotify: (msg: string) => void;
}

type HubViewMode = 'library' | 'summary' | 'collect' | 'data' | 'schema';
type SchemaSubTab = 'survey' | 'choices' | 'csv' | 'settings';

export const KoboImportHub: React.FC<KoboImportHubProps> = ({
  forms,
  db,
  dataSettings,
  initialMode = 'library',
  canManageForms = true,
  onRegisterForm,
  onUpdateForm,
  onDeleteForm,
  onNotify,
}) => {
  const defaultSelectedForm = useMemo(
    () =>
      forms.find((f) => f.submissions.length > 0) ?? forms[0] ?? null,
    [forms]
  );

  const [viewMode, setViewMode] = useState<HubViewMode>(() =>
    initialMode === 'data' && defaultSelectedForm ? 'data' : 'library'
  );
  const [activeFormId, setActiveFormId] = useState<string | null>(() =>
    initialMode === 'data' && defaultSelectedForm
      ? defaultSelectedForm.id
      : null
  );
  const [showImportPanel, setShowImportPanel] = useState<boolean>(
    forms.length === 0
  );

  // Import staging state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const csvInputRef = useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [parseResult, setParseResult] = useState<KoboParseResult | null>(null);
  const [customTitle, setCustomTitle] = useState('');
  const [customDescription, setCustomDescription] = useState('');
  const [updatingExistingId, setUpdatingExistingId] = useState<string | null>(
    null
  );

  // Active form editing / draft / settings / survey picker state
  const [editingSubmission, setEditingSubmission] =
    useState<KoboSubmissionRecord | null>(null);
  const [activeDraft, setActiveDraft] = useState<KoboDraftRecord | null>(null);
  const [libraryQuery, setLibraryQuery] = useState('');
  const [schemaTab, setSchemaTab] = useState<SchemaSubTab>('survey');
  const [webhookInput, setWebhookInput] = useState('');
  const [surveyPickerOpen, setSurveyPickerOpen] = useState(false);
  const [surveyPickerQuery, setSurveyPickerQuery] = useState('');

  // Respond when user switches between "Enquêtes KoBo" and "Résultats d'enquêtes" in sidebar
  useEffect(() => {
    if (initialMode === 'data') {
      const target =
        forms.find((f) => f.id === activeFormId) ??
        forms.find((f) => f.submissions.length > 0) ??
        forms[0] ??
        null;
      if (target) {
        setActiveFormId(target.id);
        setWebhookInput(target.webhookUrl ?? '');
        setEditingSubmission(null);
        setActiveDraft(null);
        setViewMode('data');
      } else {
        setViewMode('library');
        setShowImportPanel(true);
      }
    } else {
      setViewMode('library');
      setEditingSubmission(null);
      setActiveDraft(null);
    }
  }, [initialMode]);

  const autoCsvAttachments = useMemo(
    () => buildAgriStockAutoCsvAttachments(db, dataSettings),
    [db, dataSettings]
  );

  const activeForm = useMemo(
    () => forms.find((f) => f.id === activeFormId) ?? null,
    [forms, activeFormId]
  );

  const effectiveActiveForm = useMemo(
    () =>
      activeForm
        ? mergeFormCsvAttachments(activeForm, autoCsvAttachments)
        : null,
    [activeForm, autoCsvAttachments]
  );

  const filteredForms = useMemo(() => {
    const q = libraryQuery.trim().toLowerCase();
    if (!q) return forms;
    return forms.filter(
      (f) =>
        f.title.toLowerCase().includes(q) ||
        f.formId.toLowerCase().includes(q) ||
        f.sourceFileName.toLowerCase().includes(q)
    );
  }, [forms, libraryQuery]);

  const openFormWorkspace = (form: KoboImportedForm, tab: HubViewMode) => {
    setActiveFormId(form.id);
    setWebhookInput(form.webhookUrl ?? '');
    setEditingSubmission(null);
    setActiveDraft(null);
    setSurveyPickerOpen(false);
    setSurveyPickerQuery('');
    setViewMode(tab);
  };

  const [autoSavedFormId, setAutoSavedFormId] = useState<string | null>(null);

  const handleFilePicked = async (file: File | undefined) => {
    if (!file) return;
    setIsParsing(true);
    setParseResult(null);
    setAutoSavedFormId(null);
    const res = await parseImportedFormFile(file);
    setIsParsing(false);
    setParseResult(res);
    if (res.form) {
      const base = res.form;
      setCustomTitle(base.title);
      setCustomDescription(base.description ?? '');

      // Immediately save the imported form so it is persisted across desktop & mobile
      if (updatingExistingId) {
        const prev = forms.find((f) => f.id === updatingExistingId);
        if (prev) {
          const mergedSubs =
            base.submissions && base.submissions.length > 0
              ? [...base.submissions, ...prev.submissions]
              : prev.submissions;
          const updated: KoboImportedForm = {
            ...base,
            id: prev.id,
            title: base.title || prev.title,
            description: base.description ?? prev.description,
            submissions: mergedSubs,
            csvAttachments: prev.csvAttachments,
            drafts: prev.drafts,
            webhookUrl: prev.webhookUrl,
            importedAt: prev.importedAt,
          };
          onUpdateForm(updated);
          setAutoSavedFormId(updated.id);
          setActiveFormId(updated.id);
          onNotify(
            `Formulaire « ${updated.title} » mis à jour et enregistré automatiquement.`
          );
        }
      } else {
        onRegisterForm(base);
        setAutoSavedFormId(base.id);
        setActiveFormId(base.id);
        setWebhookInput(base.webhookUrl ?? '');
        onNotify(
          `Formulaire « ${base.title} » importé et enregistré automatiquement.`
        );
      }
    }
  };

  const handleConfirmRegister = (openAfter = false) => {
    if (!parseResult?.form) return;
    const base = parseResult.form;
    const finalTitle = customTitle.trim() || base.title;
    const finalDesc = customDescription.trim() || undefined;
    const targetId = autoSavedFormId ?? updatingExistingId ?? base.id;
    const existing = forms.find((f) => f.id === targetId);

    const finalized: KoboImportedForm = existing
      ? {
          ...existing,
          title: finalTitle,
          description: finalDesc,
        }
      : {
          ...base,
          id: targetId,
          title: finalTitle,
          description: finalDesc,
        };

    if (existing || autoSavedFormId) {
      onUpdateForm(finalized);
    } else {
      onRegisterForm(finalized);
    }

    setActiveFormId(finalized.id);
    setWebhookInput(finalized.webhookUrl ?? '');
    onNotify(`Formulaire « ${finalTitle} » enregistré et prêt pour l’enquête.`);

    setParseResult(null);
    setAutoSavedFormId(null);
    setUpdatingExistingId(null);
    setCustomTitle('');
    setCustomDescription('');
    setShowImportPanel(false);

    if (openAfter) {
      openFormWorkspace(
        finalized,
        finalized.submissions.length > 0 ? 'data' : 'collect'
      );
    }
  };

  const handleExportFormJson = (form: KoboImportedForm) => {
    const payload = {
      settings: {
        form_title: form.title,
        form_id: form.formId,
        version: form.version,
        default_language: form.defaultLanguage,
        style: form.style,
        instance_name: form.instanceName,
        description: form.description,
      },
      survey: form.rawSurveyRows,
      choices: Object.entries(form.choices).flatMap(([listName, items]) =>
        items.map((item) => ({
          list_name: listName,
          name: item.name,
          label: item.label,
          ...(item.filters ?? {}),
        }))
      ),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${form.formId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // ============================================================================
  // ACTIVE FORM WORKSPACE (4-TAB KOBOTOOLBOX-STYLE SHELL)
  // ============================================================================
  if (viewMode !== 'library' && activeForm && effectiveActiveForm) {
    const totalSubs = activeForm.submissions.length;
    const approvedCount = activeForm.submissions.filter(
      (s) => s.status === 'valide'
    ).length;
    const pendingCount = activeForm.submissions.filter(
      (s) => s.status === 'en_attente'
    ).length;
    const rejectedCount = activeForm.submissions.filter(
      (s) => s.status === 'a_revoir'
    ).length;
    const drafts = activeForm.drafts ?? [];
    const csvAttachments = activeForm.csvAttachments ?? [];
    const allCsvAttachments = effectiveActiveForm.csvAttachments ?? [];

    const handleSaveDraft = (draft: KoboDraftRecord) => {
      const existing = activeForm.drafts ?? [];
      const idx = existing.findIndex((d) => d.id === draft.id);
      const nextDrafts =
        idx >= 0
          ? existing.map((d) => (d.id === draft.id ? draft : d))
          : [draft, ...existing];
      onUpdateForm({
        ...activeForm,
        drafts: nextDrafts,
      });
    };

    const handleDeleteDraft = (draftId: string) => {
      onUpdateForm({
        ...activeForm,
        drafts: (activeForm.drafts ?? []).filter((d) => d.id !== draftId),
      });
    };

    const handleSubmissionCommit = (
      submission: KoboSubmissionRecord,
      isEdit: boolean,
      draftIdToClear?: string
    ) => {
      const enrichedSub: KoboSubmissionRecord = {
        ...submission,
        ...resolveSubmissionEntityLinks(effectiveActiveForm, submission, db),
      };
      const nextDrafts = draftIdToClear
        ? (activeForm.drafts ?? []).filter((d) => d.id !== draftIdToClear)
        : activeForm.drafts;

      const nextSubmissions = isEdit
        ? activeForm.submissions.map((s) =>
            s.id === enrichedSub.id ? enrichedSub : s
          )
        : [enrichedSub, ...activeForm.submissions];

      onUpdateForm({
        ...activeForm,
        updatedAt: submission.updatedAt || submission.submittedAt,
        submissions: nextSubmissions,
        drafts: nextDrafts,
      });
      setEditingSubmission(null);
      setActiveDraft(null);
      onNotify(
        isEdit
          ? `Réponse ${submission.code} mise à jour.`
          : `Réponse ${submission.code} enregistrée.`
      );
    };

    const handleUpdateSingleSubmission = (
      subId: string,
      patch: Partial<Pick<KoboSubmissionRecord, 'status' | 'validationComment'>>
    ) => {
      onUpdateForm({
        ...activeForm,
        submissions: activeForm.submissions.map((s) =>
          s.id === subId ? { ...s, ...patch } : s
        ),
      });
    };

    const handleBulkStatus = (
      subIds: string[],
      status: KoboSubmissionStatus
    ) => {
      const idSet = new Set(subIds);
      onUpdateForm({
        ...activeForm,
        submissions: activeForm.submissions.map((s) =>
          idSet.has(s.id) ? { ...s, status } : s
        ),
      });
      onNotify(
        `Statut mis à jour pour ${subIds.length} réponse${subIds.length > 1 ? 's' : ''}.`
      );
    };

    const handleBulkDelete = (subIds: string[]) => {
      const idSet = new Set(subIds);
      onUpdateForm({
        ...activeForm,
        submissions: activeForm.submissions.filter((s) => !idSet.has(s.id)),
      });
      onNotify(
        `${subIds.length} réponse${subIds.length > 1 ? 's' : ''} supprimée${subIds.length > 1 ? 's' : ''}.`
      );
    };

    const handleUploadCsv = async (file: File | undefined) => {
      if (!file) return;
      const parsed = await parseCsvAttachmentFile(file);
      const prev = activeForm.csvAttachments ?? [];
      const filtered = prev.filter(
        (c) => c.fileName.toLowerCase() !== parsed.fileName.toLowerCase()
      );
      onUpdateForm({
        ...activeForm,
        csvAttachments: [parsed, ...filtered],
      });
      onNotify(
        `Fichier CSV « ${parsed.fileName} » joint (${parsed.rows.length} lignes).`
      );
    };

    const handleSaveWebhook = () => {
      onUpdateForm({
        ...activeForm,
        webhookUrl: webhookInput.trim() || undefined,
      });
      onNotify(
        webhookInput.trim()
          ? 'URL Webhook REST enregistrée.'
          : 'Webhook REST désactivé.'
      );
    };

    const tabs: {
      id: HubViewMode;
      label: string;
    }[] = [
      { id: 'summary', label: 'SYNTHÈSE' },
      {
        id: 'collect',
        label: editingSubmission
          ? `MODIFICATION (${editingSubmission.code})`
          : 'FORMULAIRE',
      },
      { id: 'data', label: 'DONNÉES' },
      { id: 'schema', label: 'PARAMÈTRES' },
    ];

    const matchingPickerForms = forms.filter((f) => {
      const q = surveyPickerQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        f.title.toLowerCase().includes(q) ||
        f.formId.toLowerCase().includes(q)
      );
    });

    return (
      <div className="flex flex-1 flex-col bg-white sm:rounded-2xl sm:border sm:border-[#D4DDE4] lg:h-full lg:min-h-0 lg:overflow-hidden shadow-xs">
        {/* DARK SLATE HEADER BAR (Screenshot-Grade French Design + Survey Name Switcher) */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-[#2C3643] px-4 sm:px-5 py-2.5 text-white shrink-0">
          {/* Left: Back to library + Brand + Survey Name Switcher */}
          <div className="flex items-center gap-3 sm:gap-5 min-w-0 flex-1">
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setEditingSubmission(null);
                  setActiveDraft(null);
                  setSurveyPickerOpen(false);
                  setViewMode('library');
                }}
                title="Retour à la liste des formulaires"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#B8C6D4] hover:bg-white/10 hover:text-white transition-colors"
              >
                <ArrowLeft className="h-4.5 w-4.5" />
              </button>
              <span className="hidden md:inline-flex items-center gap-1.5 font-display text-[15px] font-bold tracking-tight text-[#8FC5E8] whitespace-nowrap">
                <ClipboardList className="h-4.5 w-4.5 text-[#5AB2E6]" />
                <span>AgriStock</span>
              </span>
            </div>

            <span
              className="hidden md:inline-block h-5 w-px bg-white/15 shrink-0"
              aria-hidden="true"
            />

            {/* Interactive Survey Switcher by Survey Name (par enquête / nom d'enquête) */}
            <div className="relative min-w-0 max-w-md flex-1 sm:flex-initial">
              <button
                type="button"
                onClick={() => setSurveyPickerOpen((v) => !v)}
                className="group flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left hover:bg-white/10 transition-colors"
                title="Changer d’enquête par nom"
              >
                <FileText className="h-4.5 w-4.5 shrink-0 text-[#9FB2C5]" />
                <span className="truncate font-display text-[14.5px] sm:text-[16px] font-semibold text-white">
                  {activeForm.title}
                </span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-[#9FB2C5] transition-transform ${
                    surveyPickerOpen ? 'rotate-180 text-white' : ''
                  }`}
                />
              </button>

              {surveyPickerOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setSurveyPickerOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="fixed inset-x-3 top-24 sm:absolute sm:inset-x-auto sm:left-0 sm:top-11 z-40 w-auto sm:w-96 rounded-xl border border-[#D4DDE4] bg-white text-[#253240] shadow-2xl overflow-hidden">
                    <div className="border-b border-[#E7EDF2] bg-[#F7F9FB] p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[12px] font-bold uppercase tracking-wider text-[#5E6E7D]">
                          Afficher par enquête ({forms.length})
                        </span>
                        <button
                          type="button"
                          onClick={() => setSurveyPickerOpen(false)}
                          className="text-[#6F7E8D] hover:text-[#253240]"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="relative">
                        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#7B8B99]" />
                        <input
                          type="text"
                          value={surveyPickerQuery}
                          onChange={(e) => setSurveyPickerQuery(e.target.value)}
                          placeholder="Filtrer par nom d’enquête…"
                          className="h-8.5 w-full rounded-md border border-[#D2DBE2] bg-white pl-8 pr-3 text-[12.5px] text-[#253240] focus:border-[#0D5C46] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="max-h-72 overflow-y-auto crm-scroll divide-y divide-[#EEF2F6]">
                      {matchingPickerForms.length === 0 ? (
                        <p className="p-4 text-center text-[12.5px] text-[#6F7E8D]">
                          Aucune enquête trouvée pour ce nom.
                        </p>
                      ) : (
                        matchingPickerForms.map((f) => {
                          const isCurrent = f.id === activeForm.id;
                          return (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() => openFormWorkspace(f, viewMode)}
                              className={`flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors ${
                                isCurrent
                                  ? 'bg-[#EAF5F2]'
                                  : 'hover:bg-[#F7F9FB]'
                              }`}
                            >
                              <div className="min-w-0">
                                <p
                                  className={`text-[13.5px] font-semibold truncate ${
                                    isCurrent
                                      ? 'text-[#0D5C46]'
                                      : 'text-[#253240]'
                                  }`}
                                >
                                  {f.title}
                                </p>
                                <p className="font-mono text-[11px] text-[#6F7E8D]">
                                  v{f.version} · {f.stats.totalQuestions} questions
                                </p>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="rounded bg-[#EEF2F6] px-2 py-0.5 font-mono text-[11.5px] font-semibold text-[#344250] tabular-nums">
                                  {f.submissions.length} rép.
                                </span>
                                {isCurrent && (
                                  <Check className="h-4 w-4 text-[#0D5C46]" />
                                )}
                              </div>
                            </button>
                          );
                        })
                      )}
                    </div>

                    <div className="border-t border-[#E7EDF2] bg-[#F7F9FB] p-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSurveyPickerOpen(false);
                          setViewMode('library');
                          setShowImportPanel(true);
                        }}
                        className="flex w-full items-center justify-center gap-1.5 rounded-md py-1.5 text-[12.5px] font-semibold text-[#0D5C46] hover:bg-[#E7F4EF]"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        <span>Importer une autre enquête</span>
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Right: Submission counter + Quick New + Avatar */}
          <div className="flex items-center gap-3 shrink-0">
            <span className="text-[13px] font-medium text-[#C5D1DD] tabular-nums whitespace-nowrap">
              <strong className="font-mono font-semibold text-white">
                {totalSubs}
              </strong>{' '}
              soumission{totalSubs > 1 ? 's' : ''}
            </span>
            {viewMode !== 'collect' && (
              <button
                type="button"
                onClick={() => {
                  setEditingSubmission(null);
                  setActiveDraft(null);
                  setViewMode('collect');
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#0E8A78] px-3 text-[12.5px] font-semibold text-white hover:bg-[#0B7162] transition-colors whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Nouvelle réponse</span>
              </button>
            )}
            <span
              className="hidden sm:flex h-8 w-8 items-center justify-center rounded-full bg-[#3898EC] text-[13px] font-bold text-white select-none"
              aria-hidden="true"
            >
              A
            </span>
          </div>
        </div>

        {/* CENTERED WHITE 4-TAB BAR (wraps cleanly on mobile/tablet — zero horizontal scroll) */}
        <div className="flex flex-wrap items-center justify-center gap-x-4 sm:gap-x-8 gap-y-1 border-b border-[#DCE3E8] dark:border-[#24302A] bg-white dark:bg-[#18201C] px-3 sm:px-4 shrink-0">
          {tabs.map((tab) => {
            const active = viewMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  if (tab.id !== 'collect') {
                    setEditingSubmission(null);
                  }
                  setViewMode(tab.id);
                }}
                className={`relative py-3.5 text-[12.5px] font-semibold tracking-[0.06em] whitespace-nowrap transition-colors ${
                  active
                    ? 'text-[#1D2834]'
                    : 'text-[#617180] hover:text-[#1D2834]'
                }`}
              >
                <span>{tab.label}</span>
                {active && (
                  <span className="absolute inset-x-0 bottom-0 h-[3px] rounded-t bg-[#0E8A78]" />
                )}
              </button>
            );
          })}
        </div>

        {/* TAB 1: SYNTHÈSE (SUMMARY) */}
        {viewMode === 'summary' && (
          <div className="flex-1 min-h-0 overflow-y-auto crm-scroll p-4 sm:p-6 space-y-6">
            {/* KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
              <div className="rounded-xl border border-[#E4E9E6] bg-[#FAFBFB] p-4">
                <p className="text-[12px] font-medium text-[#5F7067]">
                  Total soumissions
                </p>
                <p className="mt-1 font-mono text-[24px] font-bold tabular-nums text-[#1A2620]">
                  {totalSubs}
                </p>
              </div>
              <div className="rounded-xl border border-[#CBE4D7] bg-[#F2FAF6] p-4">
                <p className="text-[12px] font-medium text-[#0D5C46]">
                  Approuvées
                </p>
                <p className="mt-1 font-mono text-[24px] font-bold tabular-nums text-[#0D5C46]">
                  {approvedCount}
                </p>
              </div>
              <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-4">
                <p className="text-[12px] font-medium text-[#B45309]">
                  En attente
                </p>
                <p className="mt-1 font-mono text-[24px] font-bold tabular-nums text-[#B45309]">
                  {pendingCount}
                </p>
              </div>
              <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4">
                <p className="text-[12px] font-medium text-[#B91C1C]">
                  Non approuvées
                </p>
                <p className="mt-1 font-mono text-[24px] font-bold tabular-nums text-[#B91C1C]">
                  {rejectedCount}
                </p>
              </div>
              <div className="col-span-2 lg:col-span-1 rounded-xl border border-[#E4E9E6] bg-white p-4">
                <p className="text-[12px] font-medium text-[#5F7067]">
                  Brouillons en cours
                </p>
                <p className="mt-1 font-mono text-[24px] font-bold tabular-nums text-[#1A2620]">
                  {drafts.length}
                </p>
              </div>
            </div>

            {/* Validation Progress Bar */}
            {totalSubs > 0 && (
              <div className="rounded-xl border border-[#E4E9E6] bg-white p-4 space-y-2.5">
                <div className="flex items-center justify-between text-[13px]">
                  <span className="font-semibold text-[#1A2620]">
                    Avancement de la validation
                  </span>
                  <span className="font-mono text-[12.5px] font-bold text-[#0D5C46] tabular-nums">
                    {Math.round((approvedCount / totalSubs) * 100)}% approuvées
                  </span>
                </div>
                <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#ECEFED]">
                  <div
                    className="bg-[#0D5C46]"
                    style={{ width: `${(approvedCount / totalSubs) * 100}%` }}
                  />
                  <div
                    className="bg-[#F59E0B]"
                    style={{ width: `${(pendingCount / totalSubs) * 100}%` }}
                  />
                  <div
                    className="bg-[#DC2626]"
                    style={{ width: `${(rejectedCount / totalSubs) * 100}%` }}
                  />
                </div>
              </div>
            )}

            {/* Saved Drafts Section */}
            {drafts.length > 0 && (
              <section className="rounded-2xl border border-[#DCE3DF] bg-white overflow-hidden">
                <div className="flex items-center justify-between border-b border-[#EAEEEC] bg-[#FAFBFB] px-4 py-3">
                  <h2 className="font-display text-[15px] font-bold text-[#1A2620]">
                    Brouillons sauvegardés ({drafts.length})
                  </h2>
                </div>
                <div className="divide-y divide-[#EEF2F0]">
                  {drafts.map((dr) => (
                    <div
                      key={dr.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="text-[14px] font-semibold text-[#1A2620] truncate">
                          {dr.label}
                        </p>
                        <p className="font-mono text-[12px] text-[#5F7067]">
                          Sauvegardé le {dr.savedAt} · {dr.answeredCount}/
                          {dr.totalCount} réponses
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSubmission(null);
                            setActiveDraft(dr);
                            setViewMode('collect');
                          }}
                          className="inline-flex h-8.5 items-center gap-1.5 rounded-lg bg-[#0D5C46] px-3 text-[12.5px] font-semibold text-white hover:bg-[#0A4A38]"
                        >
                          <Play className="h-3.5 w-3.5" />
                          <span>Reprendre</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteDraft(dr.id)}
                          aria-label="Supprimer le brouillon"
                          className="inline-flex h-8.5 w-8.5 items-center justify-center rounded-lg text-[#728279] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Recent Submissions + Engine Capabilities Summary */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <section className="lg:col-span-2 rounded-2xl border border-[#DCE3DF] bg-white overflow-hidden">
                <div className="flex items-center justify-between border-b border-[#EAEEEC] bg-[#FAFBFB] px-4 py-3">
                  <h2 className="font-display text-[15px] font-bold text-[#1A2620]">
                    Dernières réponses reçues
                  </h2>
                  {totalSubs > 0 && (
                    <button
                      type="button"
                      onClick={() => setViewMode('data')}
                      className="text-[12.5px] font-semibold text-[#0D5C46] hover:underline"
                    >
                      Ouvrir le tableau complet →
                    </button>
                  )}
                </div>
                {totalSubs === 0 ? (
                  <div className="p-8 text-center space-y-2.5">
                    <p className="text-[14px] font-medium text-[#5F7067]">
                      Aucune réponse encore collectée.
                    </p>
                    <button
                      type="button"
                      onClick={() => setViewMode('collect')}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0D5C46] px-3.5 text-[13px] font-semibold text-white hover:bg-[#0A4A38]"
                    >
                      <Play className="h-3.5 w-3.5" />
                      <span>Collecter une réponse</span>
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-[#EEF2F0]">
                    {activeForm.submissions.slice(0, 6).map((sub) => (
                      <div
                        key={sub.id}
                        className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-[#FAFBFB]"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[13px] font-bold text-[#0D5C46]">
                              {sub.code}
                            </span>
                            {sub.instanceName && (
                              <span className="text-[13px] font-medium text-[#1A2620] truncate">
                                {sub.instanceName}
                              </span>
                            )}
                          </div>
                          <p className="font-mono text-[11.5px] text-[#728279]">
                            {sub.submittedAt}
                            {sub.updatedAt
                              ? ` · Modifié ${sub.updatedAt}`
                              : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingSubmission(sub);
                              setActiveDraft(null);
                              setViewMode('collect');
                            }}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#D4DCD7] bg-white px-2.5 text-[12px] font-semibold text-[#1A2620] hover:bg-[#ECF8F3] hover:text-[#0D5C46]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            <span>Modifier</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Form Structure Overview */}
              <section className="rounded-2xl border border-[#DCE3DF] bg-[#FAFBFB] p-4 space-y-3">
                <h2 className="font-display text-[15px] font-bold text-[#1A2620]">
                  Fiche technique XLSForm
                </h2>
                <dl className="space-y-2 text-[13px]">
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#5F7067]">Identifiant</dt>
                    <dd className="font-mono font-semibold text-[#1A2620] truncate">
                      {activeForm.formId}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#5F7067]">Questions / Obligatoires</dt>
                    <dd className="font-mono font-semibold text-[#1A2620]">
                      {activeForm.stats.totalQuestions} /{' '}
                      {activeForm.stats.requiredCount}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#5F7067]">Groupes / Répétitions</dt>
                    <dd className="font-mono font-semibold text-[#1A2620]">
                      {activeForm.stats.groupsCount} /{' '}
                      {activeForm.stats.repeatsCount}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#5F7067]">Conditions (relevant)</dt>
                    <dd className="font-mono font-semibold text-[#0D5C46]">
                      {activeForm.stats.relevantRulesCount}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#5F7067]">Contraintes (constraint)</dt>
                    <dd className="font-mono font-semibold text-[#0D5C46]">
                      {activeForm.stats.constraintRulesCount}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#5F7067]">Calculs automatiques</dt>
                    <dd className="font-mono font-semibold text-[#0D5C46]">
                      {activeForm.stats.calculationsCount}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#5F7067]">Filtres en cascade</dt>
                    <dd className="font-mono font-semibold text-[#0D5C46]">
                      {activeForm.stats.choiceFiltersCount}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#5F7067]">Fichiers CSV liés</dt>
                    <dd className="font-mono font-semibold text-[#1A2620]">
                      {allCsvAttachments.length}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#5F7067]">Webhook REST</dt>
                    <dd className="font-semibold text-[#0D5C46]">
                      {activeForm.webhookUrl ? 'Actif' : 'Non configuré'}
                    </dd>
                  </div>
                </dl>
              </section>
            </div>
          </div>
        )}

        {/* TAB 2: ENQUÊTE (COLLECT / EDIT / RESUME DRAFT) */}
        {viewMode === 'collect' && (
          <KoboSurveyRunner
            embedded
            form={effectiveActiveForm}
            editingSubmission={editingSubmission}
            initialDraft={activeDraft}
            onBack={() => setViewMode('library')}
            onOpenData={() => {
              setEditingSubmission(null);
              setActiveDraft(null);
              setViewMode('data');
            }}
            onCancelEdit={() => {
              setEditingSubmission(null);
              setViewMode('data');
            }}
            onSaveDraft={handleSaveDraft}
            onDeleteDraft={handleDeleteDraft}
            onSubmit={handleSubmissionCommit}
          />
        )}

        {/* TAB 3: DONNÉES (KOBO-GRADE RESULTS TABLE) */}
        {viewMode === 'data' && (
          <KoboDataResultsView
            key={activeForm.id}
            form={effectiveActiveForm}
            db={db}
            onStartNew={() => {
              setEditingSubmission(null);
              setActiveDraft(null);
              setViewMode('collect');
            }}
            onEditSubmission={(sub) => {
              setEditingSubmission(sub);
              setActiveDraft(null);
              setViewMode('collect');
            }}
            onUpdateSubmission={handleUpdateSingleSubmission}
            onBulkStatusChange={handleBulkStatus}
            onBulkDelete={handleBulkDelete}
            onNotify={onNotify}
          />
        )}

        {/* TAB 4: STRUCTURE & PARAMÈTRES (Survey, Choices, CSV Attachments, REST Webhook) */}
        {viewMode === 'schema' && (
          <div className="flex flex-1 flex-col min-h-0 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EAEEEC] bg-[#FAFBFB] px-4 sm:px-6 py-2.5 shrink-0">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    {
                      id: 'survey',
                      label: `Feuille survey (${activeForm.rawSurveyRows.length})`,
                    },
                    {
                      id: 'choices',
                      label: `Feuille choices (${Object.keys(activeForm.choices).length})`,
                    },
                    {
                      id: 'csv',
                      label: `Fichiers CSV (${allCsvAttachments.length})`,
                    },
                    { id: 'settings', label: 'Paramètres & Webhook' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSchemaTab(t.id)}
                    className={`rounded-lg px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${
                      schemaTab === t.id
                        ? 'bg-[#0D5C46] text-white'
                        : 'text-[#5F7067] hover:bg-[#EAEEEC]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  setUpdatingExistingId(activeForm.id);
                  setShowImportPanel(true);
                  setViewMode('library');
                }}
                className="inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-[#D4DCD7] bg-white px-3 text-[12.5px] font-semibold text-[#1A2620] hover:bg-[#F6F8F7]"
              >
                <Upload className="h-3.5 w-3.5 text-[#0D5C46]" />
                <span>Remplacer par nouvel import</span>
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto xl:overflow-auto crm-scroll">
              {/* Sub-tab: survey */}
              {schemaTab === 'survey' && (
                <>
                  {/* Mobile & Tablet Card Stack (< xl) — zero horizontal scroll */}
                  <div className="xl:hidden p-3.5 sm:p-4 grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {activeForm.rawSurveyRows.map((row, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-[#DCE3E8] dark:border-[#24302A] bg-white dark:bg-[#18201C] p-3 text-[12px] space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-semibold text-[#3E7B42] dark:text-[#5CA661] truncate">
                            {row.type}
                          </span>
                          {row.required && (
                            <span className="rounded bg-[#EBF4EC] dark:bg-[#5CA661]/15 px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-[#1A3D1D] dark:text-[#A3D9A6]">
                              requis
                            </span>
                          )}
                        </div>
                        <p className="font-semibold text-[#2A3136] dark:text-[#E6ECE8] break-words">
                          {stripXlsMarkdown(row.label) || '—'}
                        </p>
                        <p className="font-mono text-[11px] text-[#647078] dark:text-[#94A39B] truncate">
                          {row.name || '—'}
                        </p>
                        {(row.relevant || row.constraint || row.calculation) && (
                          <div className="pt-1 border-t border-[#EDF1F3] dark:border-[#24302A] space-y-0.5 font-mono text-[11px] text-[#647078] dark:text-[#94A39B] break-all">
                            {row.relevant && <p>relevant: {row.relevant}</p>}
                            {row.constraint && <p>constraint: {row.constraint}</p>}
                            {row.calculation && <p>calc: {row.calculation}</p>}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Desktop Full Schema Table (>= xl) */}
                  <table className="hidden xl:table w-full border-collapse text-left text-[12px]">
                  <thead className="sticky top-0 bg-[#FAFBFB] shadow-[inset_0_-1px_0_#E4E9E6]">
                    <tr className="font-mono text-[11px] font-semibold text-[#5F7067]">
                      <th className="px-3 py-2.5">type</th>
                      <th className="px-3 py-2.5">name</th>
                      <th className="px-3 py-2.5">label</th>
                      <th className="px-3 py-2.5">required</th>
                      <th className="px-3 py-2.5">relevant</th>
                      <th className="px-3 py-2.5">constraint</th>
                      <th className="px-3 py-2.5">calculation</th>
                      <th className="px-3 py-2.5">trigger</th>
                      <th className="px-3 py-2.5">choice_filter</th>
                      <th className="px-3 py-2.5">parameters</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2F0]">
                    {activeForm.rawSurveyRows.map((row, idx) => (
                      <tr key={idx} className="hover:bg-[#F9FBFA]">
                        <td className="px-3 py-2 font-mono font-semibold text-[#0D5C46] whitespace-nowrap">
                          {row.type}
                        </td>
                        <td className="px-3 py-2 font-mono text-[#1A2620] whitespace-nowrap">
                          {row.name || '—'}
                        </td>
                        <td className="px-3 py-2 text-[#1A2620] max-w-[240px] truncate">
                          {stripXlsMarkdown(row.label) || '—'}
                        </td>
                        <td className="px-3 py-2 font-mono text-[#5F7067]">
                          {row.required || ''}
                        </td>
                        <td className="px-3 py-2 font-mono text-[#4D5E55] whitespace-nowrap">
                          {row.relevant || ''}
                        </td>
                        <td className="px-3 py-2 font-mono text-[#4D5E55] whitespace-nowrap">
                          {row.constraint || ''}
                        </td>
                        <td className="px-3 py-2 font-mono text-[#0D5C46] whitespace-nowrap">
                          {row.calculation || ''}
                        </td>
                        <td className="px-3 py-2 font-mono text-[#4D5E55] whitespace-nowrap">
                          {row.trigger || ''}
                        </td>
                        <td className="px-3 py-2 font-mono text-[#4D5E55] whitespace-nowrap">
                          {row.choice_filter || ''}
                        </td>
                        <td className="px-3 py-2 font-mono text-[#5F7067] whitespace-nowrap">
                          {row.parameters || ''}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  </table>
                </>
              )}

              {/* Sub-tab: choices */}
              {schemaTab === 'choices' && (
                <div className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {Object.entries(activeForm.choices).length === 0 ? (
                    <p className="text-[13.5px] text-[#5F7067]">
                      Aucune liste de choix définie dans ce formulaire.
                    </p>
                  ) : (
                    Object.entries(activeForm.choices).map(
                      ([listName, items]) => (
                        <div
                          key={listName}
                          className="rounded-xl border border-[#E4E9E6] bg-white overflow-hidden"
                        >
                          <div className="flex items-center justify-between border-b border-[#EAEEEC] bg-[#FAFBFB] px-3.5 py-2.5">
                            <span className="font-mono text-[12.5px] font-bold text-[#0D5C46]">
                              {listName}
                            </span>
                            <span className="font-mono text-[11.5px] tabular-nums text-[#728279]">
                              {items.length} options
                            </span>
                          </div>
                          <ul className="max-h-64 overflow-y-auto divide-y divide-[#F0F4F2] text-[12.5px]">
                            {items.map((item) => (
                              <li
                                key={item.name}
                                className="flex items-center justify-between gap-2 px-3.5 py-2"
                              >
                                <span className="text-[#1A2620]">
                                  {item.label}
                                </span>
                                <span className="font-mono text-[11px] text-[#728279]">
                                  {item.name}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )
                    )
                  )}
                </div>
              )}

              {/* Sub-tab: CSV Attachments for pulldata() & select_one_from_file */}
              {schemaTab === 'csv' && (
                <div className="p-5 max-w-3xl space-y-5">
                  <div className="rounded-xl border border-[#DCE3DF] bg-[#FAFBFB] p-4 sm:p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h3 className="font-display text-[15.5px] font-bold text-[#1A2620]">
                          Pièces jointes CSV (pulldata & listes externes)
                        </h3>
                        <p className="mt-1 text-[13px] text-[#5F7067]">
                          Joignez des fichiers <span className="font-mono">.csv</span> pour alimenter les fonctions{' '}
                          <span className="font-mono text-[#0D5C46]">pulldata('fichier', ...)</span> et les questions{' '}
                          <span className="font-mono text-[#0D5C46]">select_one_from_file</span>.
                        </p>
                      </div>
                      <input
                        ref={csvInputRef}
                        type="file"
                        accept=".csv,text/csv"
                        className="hidden"
                        onChange={(e) => {
                          handleUploadCsv(e.target.files?.[0]);
                          e.target.value = '';
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => csvInputRef.current?.click()}
                        className="inline-flex h-9.5 items-center gap-1.5 rounded-lg bg-[#0D5C46] px-3.5 text-[13px] font-semibold text-white hover:bg-[#0A4A38]"
                      >
                        <Upload className="h-4 w-4" />
                        <span>Ajouter un CSV</span>
                      </button>
                    </div>
                  </div>

                  {allCsvAttachments.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#D4DCD7] p-8 text-center text-[13.5px] text-[#5F7067]">
                      Aucun fichier CSV joint pour ce formulaire.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {allCsvAttachments.map((csv) => (
                        <div
                          key={csv.id}
                          className={`rounded-xl border p-4 space-y-2.5 ${
                            csv.autoLinked
                              ? 'border-[#CBE4D7] bg-[#F4FBF7]'
                              : 'border-[#DCE3DF] bg-white'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2 min-w-0">
                              <Database className="h-4 w-4 text-[#0D5C46] shrink-0" />
                              <span className="font-mono text-[13.5px] font-bold text-[#1A2620] truncate">
                                {csv.fileName}
                              </span>
                              <span className="rounded bg-[#ECF8F3] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#0D5C46]">
                                {csv.rows.length} lignes
                              </span>
                              {csv.autoLinked && (
                                <span className="rounded bg-[#0D5C46] px-2 py-0.5 text-[11px] font-semibold text-white">
                                  Connecté automatiquement à AgriStock
                                </span>
                              )}
                            </div>
                            {!csv.autoLinked && (
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateForm({
                                    ...activeForm,
                                    csvAttachments: csvAttachments.filter(
                                      (c) => c.id !== csv.id
                                    ),
                                  })
                                }
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#728279] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                          {csv.sourceLabel && (
                            <p className="text-[12px] font-medium text-[#0D5C46]">
                              {csv.sourceLabel} — vous pouvez remplacer cette liste en important un fichier {csv.fileName} personnalisé.
                            </p>
                          )}
                          <p className="font-mono text-[11.5px] text-[#5F7067]">
                            Colonnes : {csv.headers.join(', ') || '—'}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Sub-tab: Settings & REST Webhook */}
              {schemaTab === 'settings' && (
                <div className="p-5 max-w-3xl space-y-5">
                  {/* REST Webhook Service */}
                  <section className="rounded-xl border border-[#DCE3DF] bg-white p-5 space-y-3">
                    <div className="flex items-center gap-2">
                      <Link2 className="h-4.5 w-4.5 text-[#0D5C46]" />
                      <h3 className="font-display text-[15.5px] font-bold text-[#1A2620]">
                        Service REST / Webhook automatique
                      </h3>
                    </div>
                    <p className="text-[13px] text-[#5F7067]">
                      Chaque soumission (création ou modification) peut être envoyée automatiquement en JSON (<span className="font-mono">POST</span>) vers votre serveur ou webhook externe.
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="url"
                        value={webhookInput}
                        onChange={(e) => setWebhookInput(e.target.value)}
                        placeholder="https://api.votre-domaine.com/enquetes-webhook"
                        className="h-10 flex-1 rounded-lg border border-[#D4DCD7] bg-white px-3 font-mono text-[13px] text-[#1A2620] focus:border-[#0D5C46] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleSaveWebhook}
                        className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-[#0D5C46] px-4 text-[13px] font-semibold text-white hover:bg-[#0A4A38]"
                      >
                        <Check className="h-4 w-4" />
                        <span>Enregistrer</span>
                      </button>
                    </div>
                  </section>

                  {/* XLSForm Settings Metadata */}
                  <section className="rounded-xl border border-[#DCE3DF] bg-[#FAFBFB] p-5 space-y-3">
                    <h3 className="font-display text-[15.5px] font-bold text-[#1A2620]">
                      Propriétés de la feuille settings
                    </h3>
                    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px]">
                      <div>
                        <dt className="text-[11.5px] text-[#728279]">form_id</dt>
                        <dd className="font-mono font-semibold text-[#1A2620]">
                          {activeForm.formId}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[11.5px] text-[#728279]">version</dt>
                        <dd className="font-mono font-semibold text-[#1A2620]">
                          {activeForm.version}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[11.5px] text-[#728279]">
                          default_language / langues
                        </dt>
                        <dd className="font-medium text-[#1A2620]">
                          {activeForm.defaultLanguage || 'Français'}
                          {(activeForm.languages?.length ?? 0) > 1
                            ? ` (${activeForm.languages!.join(', ')})`
                            : ''}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[11.5px] text-[#728279]">style</dt>
                        <dd className="font-mono text-[#1A2620]">
                          {activeForm.style || 'standard'}
                        </dd>
                      </div>
                      <div className="sm:col-span-2">
                        <dt className="text-[11.5px] text-[#728279]">
                          instance_name
                        </dt>
                        <dd className="font-mono text-[#0D5C46] break-all">
                          {activeForm.instanceName || '—'}
                        </dd>
                      </div>
                      {activeForm.submissionUrl && (
                        <div className="sm:col-span-2">
                          <dt className="text-[11.5px] text-[#728279]">
                            submission_url
                          </dt>
                          <dd className="font-mono text-[#1A2620] break-all">
                            {activeForm.submissionUrl}
                          </dd>
                        </div>
                      )}
                      {activeForm.publicKey && (
                        <div className="sm:col-span-2">
                          <dt className="text-[11.5px] text-[#728279]">
                            public_key (chiffrement)
                          </dt>
                          <dd className="font-mono text-[11.5px] text-[#5F7067] truncate">
                            {activeForm.publicKey}
                          </dd>
                        </div>
                      )}
                    </dl>
                    <div className="pt-2 border-t border-[#E4E9E6] flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleExportFormJson(activeForm)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#D4DCD7] bg-white px-3 text-[12.5px] font-semibold text-[#1A2620] hover:bg-[#F5F7F6]"
                      >
                        <Download className="h-3.5 w-3.5 text-[#0D5C46]" />
                        <span>Exporter la définition JSON</span>
                      </button>
                    </div>
                  </section>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ============================================================================
  // MAIN LIBRARY & XLSFORM / JSON IMPORTER
  // ============================================================================
  const parseErrors =
    parseResult?.diagnostics.filter((d) => d.severity === 'error') ?? [];
  const parseWarnings =
    parseResult?.diagnostics.filter((d) => d.severity === 'warning') ?? [];

  return (
    <div className="flex flex-1 flex-col bg-white sm:rounded-2xl sm:border sm:border-[#DCE3DF] lg:h-full lg:min-h-0 lg:overflow-hidden">
      {/* Top Header */}
      <div className="flex flex-col gap-3 border-b border-[#EAEEEC] px-4 sm:px-6 py-4 shrink-0 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-[21px] sm:text-[25px] font-bold tracking-tight text-[#1A2620]">
            Enquêtes terrain
          </h1>
          <p className="mt-0.5 text-[13.5px] text-[#5F7067]">
            Importez vos formulaires Excel (.xlsx) ou JSON, collectez sur mobile ou ordinateur, puis lisez, validez et modifiez chaque réponse.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setUpdatingExistingId(null);
            setParseResult(null);
            setShowImportPanel((v) => !v);
          }}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#0D5C46] px-4 text-[13.5px] font-semibold text-white hover:bg-[#0A4A38] transition-colors whitespace-nowrap shrink-0"
        >
          <Upload className="h-4 w-4" />
          <span>Importer un formulaire</span>
        </button>
      </div>

      {/* Scrollable Workspace */}
      <div className="p-4 sm:p-6 space-y-6 lg:flex-1 lg:min-h-0 lg:overflow-y-auto crm-scroll">
        {/* IMPORT PANEL */}
        {(showImportPanel || forms.length === 0) && (
          <section className="rounded-2xl border border-[#DCE3DF] bg-[#FAFBFB] p-4 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-[17px] font-bold text-[#1A2620]">
                  {updatingExistingId
                    ? 'Mettre à jour le formulaire par nouvel import'
                    : 'Importer un formulaire Excel ou JSON'}
                </h2>
                <p className="mt-1 text-[13.5px] text-[#5F7067]">
                  Compatible formulaires Excel XLSForm standards :{' '}
                  <span className="font-mono text-[#1A2620]">survey</span>,{' '}
                  <span className="font-mono text-[#1A2620]">choices</span>,{' '}
                  <span className="font-mono text-[#1A2620]">settings</span>,
                  multilingue,{' '}
                  <span className="font-mono text-[#1A2620]">relevant</span>,{' '}
                  <span className="font-mono text-[#1A2620]">constraint</span>,{' '}
                  <span className="font-mono text-[#1A2620]">calculation</span>,{' '}
                  <span className="font-mono text-[#1A2620]">pulldata()</span>,{' '}
                  <span className="font-mono text-[#1A2620]">trigger</span> et{' '}
                  <span className="font-mono text-[#1A2620]">begin_repeat</span>.
                </p>
              </div>
              {forms.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setShowImportPanel(false);
                    setParseResult(null);
                    setUpdatingExistingId(null);
                  }}
                  aria-label="Fermer l’importateur"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#D4DCD7] bg-white text-[#5F7067] hover:text-[#1A2620] shrink-0 self-end sm:self-start"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Drag & Drop Zone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                handleFilePicked(e.dataTransfer.files?.[0]);
              }}
              className={`rounded-xl border-2 border-dashed bg-white px-5 py-8 text-center transition-colors ${
                dragActive
                  ? 'border-[#0D5C46] bg-[#ECF8F3]/40'
                  : 'border-[#CBD4CF] hover:border-[#0D5C46]'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv,.json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv,application/json"
                className="hidden"
                onChange={(e) => {
                  handleFilePicked(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-[#ECF8F3] text-[#0D5C46]">
                <Upload className="h-5 w-5" />
              </div>
              <p className="mt-3 font-display text-[15.5px] font-semibold text-[#1A2620]">
                {isParsing
                  ? 'Analyse et enregistrement du formulaire en cours…'
                  : 'Déposez votre fichier XLSForm (.xlsx, .csv) ou JSON (.json) ici'}
              </p>
              <p className="mt-1 text-[13px] text-[#5F7067]">
                Le formulaire est enregistré automatiquement dès la sélection du fichier (ordinateur & mobile)
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0D5C46] px-4 text-[13.5px] font-semibold text-white hover:bg-[#0A4A38]"
                >
                  <Upload className="h-4 w-4" />
                  <span>Choisir un fichier (.xlsx / .csv / .json)</span>
                </button>
              </div>
            </div>

            {/* Starter Templates */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-[#5F7067]">
              <span>Besoin d’un fichier modèle complet pour démarrer ?</span>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={downloadStarterXlsForm}
                  className="inline-flex items-center gap-1.5 font-semibold text-[#0D5C46] hover:underline"
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  <span>Télécharger modèle XLSForm (.xlsx)</span>
                </button>
                <span className="text-[#CBD4CF]" aria-hidden="true">
                  ·
                </span>
                <button
                  type="button"
                  onClick={downloadStarterJsonForm}
                  className="inline-flex items-center gap-1.5 font-semibold text-[#0D5C46] hover:underline"
                >
                  <FileJson className="h-4 w-4" />
                  <span>Télécharger modèle JSON (.json)</span>
                </button>
              </div>
            </div>

            {/* Parse Diagnostic & Registration */}
            {parseResult && (
              <div className="rounded-xl border border-[#DCE3DF] bg-white p-4 sm:p-5 space-y-4">
                {parseErrors.length > 0 ? (
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-2 text-[#B91C1C]">
                      <AlertTriangle className="h-4.5 w-4.5 shrink-0" />
                      <h3 className="font-display text-[15px] font-bold">
                        Import bloqué : {parseErrors.length} erreur
                        {parseErrors.length > 1 ? 's' : ''} détectée
                        {parseErrors.length > 1 ? 's' : ''}
                      </h3>
                    </div>
                    <ul className="space-y-1.5 text-[13px] text-[#991B1B]">
                      {parseErrors.map((err, i) => (
                        <li key={i}>
                          • {err.sheet ? `[${err.sheet}] ` : ''}
                          {err.message}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  parseResult.form && (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EAEEEC] pb-3">
                        <div className="flex items-center gap-2 text-[#0D5C46]">
                          <CheckCircle2 className="h-5 w-5 shrink-0" />
                          <h3 className="font-display text-[15.5px] font-bold text-[#1A2620]">
                            Formulaire importé et enregistré automatiquement
                          </h3>
                        </div>
                        <span className="font-mono text-[12px] text-[#5F7067]">
                          {parseResult.form.sourceFileName} ·{' '}
                          {parseResult.form.sourceFormat === 'xlsform'
                            ? 'XLSForm'
                            : 'JSON'}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-b border-[#EAEEEC] pb-4">
                        <div>
                          <p className="text-[12px] text-[#5F7067]">Questions</p>
                          <p className="mt-0.5 font-mono text-[20px] font-bold tabular-nums text-[#1A2620]">
                            {parseResult.form.stats.totalQuestions}
                          </p>
                        </div>
                        <div>
                          <p className="text-[12px] text-[#5F7067]">
                            Groupes / Répétables
                          </p>
                          <p className="mt-0.5 font-mono text-[20px] font-bold tabular-nums text-[#1A2620]">
                            {parseResult.form.stats.groupsCount} /{' '}
                            {parseResult.form.stats.repeatsCount}
                          </p>
                        </div>
                        <div>
                          <p className="text-[12px] text-[#5F7067]">
                            Règles (relevant / constraint)
                          </p>
                          <p className="mt-0.5 font-mono text-[20px] font-bold tabular-nums text-[#0D5C46]">
                            {parseResult.form.stats.relevantRulesCount +
                              parseResult.form.stats.constraintRulesCount +
                              parseResult.form.stats.choiceFiltersCount}
                          </p>
                        </div>
                        <div>
                          <p className="text-[12px] text-[#5F7067]">
                            Calculs & Listes
                          </p>
                          <p className="mt-0.5 font-mono text-[20px] font-bold tabular-nums text-[#1A2620]">
                            {parseResult.form.stats.calculationsCount} /{' '}
                            {parseResult.form.stats.choiceListsCount}
                          </p>
                        </div>
                      </div>

                      {parseWarnings.length > 0 && (
                        <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3 text-[12.5px] text-[#92400E] space-y-1">
                          <p className="font-semibold">
                            Avertissements ({parseWarnings.length}) :
                          </p>
                          {parseWarnings.map((w, i) => (
                            <p key={i}>• {w.message}</p>
                          ))}
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label className="mb-1 block text-[12.5px] font-medium text-[#4D5E55]">
                            Nom du formulaire enregistré
                          </label>
                          <input
                            type="text"
                            value={customTitle}
                            onChange={(e) => setCustomTitle(e.target.value)}
                            className="h-10 w-full rounded-lg border border-[#D4DCD7] bg-white px-3 text-[14px] text-[#1A2620] focus:border-[#0D5C46] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[12.5px] font-medium text-[#4D5E55]">
                            Description courte (optionnel)
                          </label>
                          <input
                            type="text"
                            value={customDescription}
                            onChange={(e) =>
                              setCustomDescription(e.target.value)
                            }
                            placeholder="Ex. Enquête campagne 2026 — Zone Niayes"
                            className="h-10 w-full rounded-lg border border-[#D4DCD7] bg-white px-3 text-[14px] text-[#1A2620] placeholder:text-[#84948B] focus:border-[#0D5C46] focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
                        <button
                          type="button"
                          onClick={() => handleConfirmRegister(false)}
                          className="inline-flex h-10 items-center rounded-xl border border-[#D4DCD7] bg-white px-4 text-[13.5px] font-semibold text-[#1A2620] hover:bg-[#F6F8F7]"
                        >
                          Valider le titre & fermer
                        </button>
                        <button
                          type="button"
                          onClick={() => handleConfirmRegister(true)}
                          className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#0D5C46] px-5 text-[13.5px] font-semibold text-white hover:bg-[#0A4A38]"
                        >
                          <Play className="h-4 w-4" />
                          <span>Ouvrir le formulaire maintenant</span>
                        </button>
                      </div>
                    </div>
                  )
                )}
              </div>
            )}
          </section>
        )}

        {/* REGISTERED FORMS LIBRARY */}
        {forms.length > 0 && (
          <section className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-[17px] font-bold text-[#1A2620]">
                  Formulaires enregistrés ({forms.length})
                </h2>
                <p className="text-[13px] text-[#5F7067]">
                  Ouvrez un formulaire pour démarrer la collecte ou gérer ses résultats.
                </p>
              </div>
              {forms.length > 2 && (
                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#728279]" />
                  <input
                    type="text"
                    value={libraryQuery}
                    onChange={(e) => setLibraryQuery(e.target.value)}
                    placeholder="Filtrer les formulaires…"
                    className="h-9.5 w-full rounded-lg border border-[#D4DCD7] bg-white pl-9 pr-3 text-[13.5px] text-[#1A2620] focus:border-[#0D5C46] focus:outline-none"
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredForms.map((form) => {
                const rulesTotal =
                  form.stats.relevantRulesCount +
                  form.stats.constraintRulesCount +
                  form.stats.calculationsCount +
                  form.stats.choiceFiltersCount;
                const draftsCount = form.drafts?.length ?? 0;
                return (
                  <article
                    key={form.id}
                    className="flex flex-col justify-between rounded-2xl border border-[#E4E9E6] bg-white p-5 space-y-4 hover:border-[#BFD0C7] transition-colors"
                  >
                    <div className="space-y-2">
                      <p className="text-[12px] text-[#5F7067]">
                        <span className="font-semibold text-[#0D5C46]">
                          {form.sourceFormat === 'xlsform' ? 'XLSForm' : 'JSON'}
                        </span>
                        <span className="mx-1.5 text-[#CBD4CF]">·</span>
                        <span className="font-mono">v{form.version}</span>
                        <span className="mx-1.5 text-[#CBD4CF]">·</span>
                        <span className="font-mono tabular-nums">
                          {form.stats.totalQuestions} questions
                        </span>
                        {rulesTotal > 0 && (
                          <>
                            <span className="mx-1.5 text-[#CBD4CF]">·</span>
                            <span className="font-mono tabular-nums">
                              {rulesTotal} règles
                            </span>
                          </>
                        )}
                      </p>

                      <button
                        type="button"
                        onClick={() => openFormWorkspace(form, 'summary')}
                        className="text-left group"
                      >
                        <h3 className="font-display text-[17px] font-bold text-[#1A2620] leading-snug group-hover:text-[#0D5C46]">
                          {form.title}
                        </h3>
                      </button>

                      {form.description && (
                        <p className="text-[13px] text-[#5F7067] line-clamp-2">
                          {form.description}
                        </p>
                      )}
                    </div>

                    <div className="space-y-3 pt-2 border-t border-[#F0F4F2]">
                      <div className="flex items-center justify-between text-[12.5px] text-[#5F7067]">
                        <span>
                          <strong className="font-mono font-bold tabular-nums text-[#1A2620]">
                            {form.submissions.length}
                          </strong>{' '}
                          réponse{form.submissions.length > 1 ? 's' : ''}
                          {draftsCount > 0 && (
                            <span className="ml-1.5 text-[#B45309]">
                              · {draftsCount} brouillon
                              {draftsCount > 1 ? 's' : ''}
                            </span>
                          )}
                        </span>
                        <span className="font-mono text-[11.5px] tabular-nums">
                          {form.importedAt.slice(0, 10)}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openFormWorkspace(form, 'collect')}
                          className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0D5C46] px-3.5 text-[13.5px] font-semibold text-white hover:bg-[#0A4A38] whitespace-nowrap"
                        >
                          <Play className="h-3.5 w-3.5" />
                          <span>Enquête</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => openFormWorkspace(form, 'data')}
                          title="Ouvrir le tableau des résultats"
                          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#D4DCD7] bg-white px-3 text-[13px] font-semibold text-[#1A2620] hover:bg-[#ECF8F3] hover:text-[#0D5C46] whitespace-nowrap"
                        >
                          <Table2 className="h-4 w-4 text-[#0D5C46]" />
                          <span>Résultats</span>
                          <span className="font-mono tabular-nums">
                            ({form.submissions.length})
                          </span>
                        </button>
                      </div>

                      <div className="flex items-center justify-between pt-1 text-[12px] text-[#5F7067]">
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => openFormWorkspace(form, 'summary')}
                            className="inline-flex items-center gap-1 font-medium hover:text-[#1A2620]"
                          >
                            <BarChart3 className="h-3.5 w-3.5" />
                            <span>Synthèse</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openFormWorkspace(form, 'schema')}
                            className="inline-flex items-center gap-1 font-medium hover:text-[#1A2620]"
                          >
                            <Code2 className="h-3.5 w-3.5" />
                            <span>Paramètres</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleExportFormJson(form)}
                            className="inline-flex items-center gap-1 font-medium hover:text-[#1A2620]"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            <span>JSON</span>
                          </button>
                        </div>
                        {canManageForms && (
                          <button
                            type="button"
                            onClick={() => onDeleteForm(form.id)}
                            title="Supprimer ce formulaire"
                            className="inline-flex items-center gap-1 font-medium text-[#728279] hover:text-[#B91C1C]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Supprimer</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* Empty state */}
        {forms.length === 0 && !showImportPanel && (
          <div className="py-12 text-center space-y-3">
            <ClipboardList className="mx-auto h-8 w-8 text-[#95A59D]" />
            <p className="font-display text-[17px] font-semibold text-[#1A2620]">
              Aucun formulaire enregistré
            </p>
            <button
              type="button"
              onClick={() => setShowImportPanel(true)}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#0D5C46] px-4 text-[13.5px] font-semibold text-white hover:bg-[#0A4A38]"
            >
              <Upload className="h-4 w-4" />
              <span>Importer un fichier XLSForm ou JSON</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
