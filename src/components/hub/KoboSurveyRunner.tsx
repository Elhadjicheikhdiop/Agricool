import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Calculator,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Crosshair,
  Eraser,
  FileText,
  Film,
  Globe,
  HelpCircle,
  LayoutGrid,
  Layers,
  ListChecks,
  MapPin,
  Mic,
  Paperclip,
  Plus,
  RotateCcw,
  Route,
  Save,
  Send,
  Shapes,
  Square,
  Star,
  Table2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  KoboAuditEntry,
  KoboDraftRecord,
  KoboFormNode,
  KoboFormValues,
  KoboGeoPointValue,
  KoboGeoShapeValue,
  KoboGeoTraceValue,
  KoboImportedForm,
  KoboMediaFileValue,
  KoboPhotoValue,
  KoboQuestionNode,
  KoboRepeatNode,
  KoboSubmissionRecord,
  KoboValidationIssue,
} from '../../types/kobo';
import {
  buildInitialKoboValues,
  buildInitialRepeatRow,
  buildSubmissionFlatCells,
  buildSubmissionRawCells,
  computeGeoShapeAreaHa,
  computeGeoTraceMeters,
  evaluateInstanceName,
  filterChoicesForField,
  findDuplicateSubmissions,
  generateUuidV4,
  getLocalizedText,
  interpolateXlsText,
  isAutoCalculatedField,
  isNodeRelevant,
  recomputeKoboCalculations,
  stripXlsMarkdown,
  validateKoboForm,
  validateKoboNodes,
} from '../../utils/xlsformEngine';

interface KoboSurveyRunnerProps {
  form: KoboImportedForm;
  editingSubmission?: KoboSubmissionRecord | null;
  initialDraft?: KoboDraftRecord | null;
  embedded?: boolean;
  onBack: () => void;
  onOpenData: () => void;
  onCancelEdit?: () => void;
  onSaveDraft: (draft: KoboDraftRecord) => void;
  onDeleteDraft?: (draftId: string) => void;
  onSubmit: (
    submission: KoboSubmissionRecord,
    isEdit: boolean,
    draftIdToClear?: string
  ) => void;
}

// ============================================================================
// SAFE RICH XLSFORM MARKDOWN RENDERER (**bold**, *italic*, \n line breaks)
// ============================================================================
function renderInlineMarkdown(line: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      parts.push(line.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={key++} className="font-semibold text-[#1A2620]">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(
        <em key={key++} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < line.length) {
    parts.push(line.slice(lastIndex));
  }
  return parts.length > 0 ? parts : [line];
}

const RichXlsText: React.FC<{
  text: string;
  className?: string;
  stripWarningSymbol?: boolean;
}> = ({ text, className = '', stripWarningSymbol = false }) => {
  const cleaned = stripWarningSymbol ? text.replace(/^\s*⚠\s*/g, '') : text;
  const lines = cleaned.split(/\r?\n/);

  if (lines.length === 1) {
    return <span className={className}>{renderInlineMarkdown(lines[0])}</span>;
  }

  return (
    <span className={`block space-y-1.5 ${className}`}>
      {lines.map((line, i) => (
        <span key={i} className="block">
          {renderInlineMarkdown(line)}
        </span>
      ))}
    </span>
  );
};

function cleanSectionTitle(raw: string): string {
  const plain = stripXlsMarkdown(raw);
  return plain.replace(/^\d+[\.\)\-]\s+/, '').trim() || plain;
}

function summarizeValForAudit(v: unknown): string {
  if (v === undefined || v === null || v === '') return '';
  if (typeof v === 'boolean') return v ? 'Oui' : 'Non';
  if (Array.isArray(v)) return v.map(String).join(', ');
  if (typeof v === 'object') {
    const obj = v as Record<string, unknown>;
    if ('lat' in obj && 'lng' in obj) return `${obj.lat},${obj.lng}`;
    if ('name' in obj) return String(obj.name);
    if ('areaHa' in obj) return `${obj.areaHa} ha`;
    if ('lengthMeters' in obj) return `${obj.lengthMeters} m`;
    return JSON.stringify(v).slice(0, 80);
  }
  const s = String(v);
  if (s.startsWith('data:')) return '[média]';
  return s.slice(0, 120);
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 o';
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
}

// ============================================================================
// TACTILE SIGNATURE PAD (Touch + Mouse)
// ============================================================================
const SignaturePad: React.FC<{
  value: string;
  onChange: (dataUrl: string) => void;
}> = ({ value, onChange }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (value && value.startsWith('data:image/')) {
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      };
      img.src = value;
    }
  }, [value]);

  const getCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    };
  };

  const handleDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCoords(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#1A2620';
  };

  const handleMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handleUp = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const canvas = canvasRef.current;
    if (canvas) onChange(canvas.toDataURL('image/png'));
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    onChange('');
  };

  return (
    <div className="space-y-2">
      <div className="relative overflow-hidden rounded-xl border border-[#D4DCD7] bg-[#FAFBFB]">
        <canvas
          ref={canvasRef}
          width={560}
          height={150}
          onPointerDown={handleDown}
          onPointerMove={handleMove}
          onPointerUp={handleUp}
          onPointerCancel={handleUp}
          className="h-36 w-full touch-none cursor-crosshair"
        />
        {!value && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-[13px] text-[#84948B]">
            Signez au doigt ou à la souris
          </div>
        )}
      </div>
      <div className="flex items-center justify-between text-[12.5px] text-[#5F7067]">
        <span>{value ? 'Signature enregistrée' : 'En attente de signature'}</span>
        {value && (
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center gap-1 font-semibold text-[#B91C1C] hover:underline"
          >
            <Eraser className="h-3.5 w-3.5" />
            <span>Effacer</span>
          </button>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// AUDIO RECORDER & FILE PICKER WIDGET
// ============================================================================
const AudioCaptureWidget: React.FC<{
  value?: KoboMediaFileValue;
  readOnly?: boolean;
  onChange: (val: KoboMediaFileValue | undefined) => void;
}> = ({ value, readOnly, onChange }) => {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
    };
  }, []);

  const startRecording = async () => {
    setMicError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setMicError('Microphone non disponible sur ce navigateur. Importez un fichier audio.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      chunksRef.current = [];
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      mr.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onload = () => {
          onChange({
            name: `audio_${Date.now()}.webm`,
            mimeType: blob.type || 'audio/webm',
            sizeBytes: blob.size,
            dataUrl: String(reader.result),
            capturedAt: new Date().toLocaleTimeString('fr-FR', {
              hour: '2-digit',
              minute: '2-digit',
            }),
          });
        };
        reader.readAsDataURL(blob);
      };
      recorderRef.current = mr;
      mr.start();
      setRecording(true);
      setSeconds(0);
      timerRef.current = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    } catch {
      setMicError('Accès au microphone refusé. Vous pouvez importer un fichier audio.');
    }
  };

  const stopRecording = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    setRecording(false);
  };

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      onChange({
        name: file.name,
        mimeType: file.type || 'audio/mpeg',
        sizeBytes: file.size,
        dataUrl: String(reader.result),
        capturedAt: new Date().toLocaleTimeString('fr-FR', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      });
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="rounded-xl border border-[#D4DCD7] bg-[#FAFBFB] p-4 space-y-3">
      <div className="flex flex-wrap items-center gap-2.5">
        {!readOnly && (
          <>
            {!recording ? (
              <button
                type="button"
                onClick={startRecording}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#0D5C46] px-4 text-[13.5px] font-semibold text-white hover:bg-[#0A4A38]"
              >
                <Mic className="h-4 w-4" />
                <span>Enregistrer un audio</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={stopRecording}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#DC2626] px-4 text-[13.5px] font-semibold text-white hover:bg-[#B91C1C]"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                <span>
                  Arrêter ({String(Math.floor(seconds / 60)).padStart(2, '0')}:
                  {String(seconds % 60).padStart(2, '0')})
                </span>
              </button>
            )}
            <label className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl border border-[#D4DCD7] bg-white px-3.5 text-[13.5px] font-semibold text-[#1A2620] hover:bg-[#F5F7F6]">
              <Upload className="h-4 w-4 text-[#0D5C46]" />
              <span>Importer un fichier audio</span>
              <input
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={(e) => {
                  handleFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>
          </>
        )}
      </div>
      {micError && <p className="text-[12.5px] text-[#B45309]">{micError}</p>}
      {value?.dataUrl && (
        <div className="rounded-lg border border-[#E4E9E6] bg-white p-3 space-y-2">
          <div className="flex items-center justify-between gap-2 text-[12.5px]">
            <span className="font-medium text-[#1A2620] truncate">
              {value.name} · {formatBytes(value.sizeBytes)}
            </span>
            {!readOnly && (
              <button
                type="button"
                onClick={() => onChange(undefined)}
                className="font-semibold text-[#B91C1C] hover:underline shrink-0"
              >
                Supprimer
              </button>
            )}
          </div>
          <audio controls src={value.dataUrl} className="w-full h-9" />
        </div>
      )}
    </div>
  );
};

// ============================================================================
// IMAGE COMPRESSOR (Respects XLSForm parameters: max-pixels)
// ============================================================================
async function compressImage(
  file: File,
  maxDim = 960
): Promise<KoboPhotoValue> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const limit = Math.max(240, Math.min(2400, maxDim));
        let w = img.width;
        let h = img.height;
        if (w > limit || h > limit) {
          if (w > h) {
            h = Math.round((h * limit) / w);
            w = limit;
          } else {
            w = Math.round((w * limit) / h);
            h = limit;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d')?.drawImage(img, 0, 0, w, h);
        resolve({
          name: file.name || 'photo.jpg',
          dataUrl: canvas.toDataURL('image/jpeg', 0.74),
          capturedAt: new Date().toLocaleTimeString('fr-FR', {
            hour: '2-digit',
            minute: '2-digit',
          }),
        });
      };
      img.onerror = reject;
      img.src = String(reader.result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function readFileAsMedia(file: File): Promise<KoboMediaFileValue> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve({
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
        dataUrl: String(reader.result),
        capturedAt: new Date().toLocaleTimeString('fr-FR', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      });
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function nowStamp(): string {
  const d = new Date();
  return `${d.toISOString().slice(0, 10)} ${String(d.getHours()).padStart(
    2,
    '0'
  )}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function hasStartGeopointMeta(nodes: KoboFormNode[]): boolean {
  for (const n of nodes) {
    if (n.kind === 'group') {
      if (hasStartGeopointMeta(n.children)) return true;
    } else if (n.kind === 'field' && n.metaKind === 'start-geopoint') {
      return true;
    }
  }
  return false;
}

interface SurveyStep {
  id: string;
  title: string;
  hint?: string;
  nodes: KoboFormNode[];
}

export const KoboSurveyRunner: React.FC<KoboSurveyRunnerProps> = ({
  form,
  editingSubmission,
  initialDraft,
  embedded = false,
  onBack,
  onOpenData,
  onCancelEdit,
  onSaveDraft,
  onDeleteDraft,
  onSubmit,
}) => {
  const defaultLayout: 'steps' | 'grid' | 'all' = useMemo(() => {
    const st = (form.style ?? '').toLowerCase();
    if (st.includes('theme-grid')) return 'grid';
    return 'steps';
  }, [form.style]);

  const [activeLanguage, setActiveLanguage] = useState<string>(
    () => form.defaultLanguage || form.languages?.[0] || ''
  );
  const [values, setValues] = useState<KoboFormValues>(() => {
    if (editingSubmission) {
      return recomputeKoboCalculations(form, { ...editingSubmission.values });
    }
    if (initialDraft) {
      return recomputeKoboCalculations(form, { ...initialDraft.values });
    }
    return buildInitialKoboValues(form);
  });
  const [draftId, setDraftId] = useState<string>(
    () => initialDraft?.id || `draft-${form.id}-${Date.now()}`
  );
  const [lastDraftSavedAt, setLastDraftSavedAt] = useState<string | null>(
    initialDraft?.savedAt ?? null
  );
  const [auditEntries, setAuditEntries] = useState<KoboAuditEntry[]>(
    () => editingSubmission?.auditLog ?? []
  );
  const [layoutMode, setLayoutMode] = useState<'steps' | 'grid' | 'all'>(
    defaultLayout
  );
  const [activeStepIndex, setActiveStepIndex] = useState(
    () => initialDraft?.activeStepIndex ?? 0
  );
  const [showMobileStepsMenu, setShowMobileStepsMenu] = useState(false);
  const [touchedSteps, setTouchedSteps] = useState<Record<string, boolean>>({});
  const [showAllErrors, setShowAllErrors] = useState(false);
  const [gpsBusyKey, setGpsBusyKey] = useState<string | null>(null);
  const [gpsNotice, setGpsNotice] = useState<string | null>(null);
  const [submittedCode, setSubmittedCode] = useState<string | null>(null);
  const [wasEditSubmit, setWasEditSubmit] = useState(false);
  const [openGuidanceIds, setOpenGuidanceIds] = useState<Record<string, boolean>>(
    {}
  );
  const [manualGeoInputs, setManualGeoInputs] = useState<
    Record<string, { lat: string; lng: string }>
  >({});

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const userInteractedRef = useRef(false);

  // Reset when form, editingSubmission, or initialDraft switches
  useEffect(() => {
    setActiveLanguage(form.defaultLanguage || form.languages?.[0] || '');
    setLayoutMode(
      (form.style ?? '').toLowerCase().includes('theme-grid') ? 'grid' : 'steps'
    );
    if (editingSubmission) {
      setValues(recomputeKoboCalculations(form, { ...editingSubmission.values }));
      setAuditEntries(editingSubmission.auditLog ?? []);
      setActiveStepIndex(0);
      setLastDraftSavedAt(null);
    } else if (initialDraft) {
      setValues(recomputeKoboCalculations(form, { ...initialDraft.values }));
      setDraftId(initialDraft.id);
      setActiveStepIndex(initialDraft.activeStepIndex ?? 0);
      setLastDraftSavedAt(initialDraft.savedAt);
      setAuditEntries([]);
    } else {
      setValues(buildInitialKoboValues(form));
      setDraftId(`draft-${form.id}-${Date.now()}`);
      setActiveStepIndex(0);
      setLastDraftSavedAt(null);
      setAuditEntries([]);
    }
    userInteractedRef.current = false;
    setTouchedSteps({});
    setShowAllErrors(false);
    setSubmittedCode(null);
    setWasEditSubmit(false);
    setGpsNotice(null);
    setShowMobileStepsMenu(false);
  }, [form.id, form.version, editingSubmission?.id, initialDraft?.id]);

  // Silent start-geopoint capture when declared in survey meta
  useEffect(() => {
    if (editingSubmission || initialDraft) return;
    if (!hasStartGeopointMeta(form.nodes)) return;
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setValues((prev) => ({
          ...prev,
          'start-geopoint': `${pos.coords.latitude.toFixed(6)} ${pos.coords.longitude.toFixed(6)} ${Math.round(pos.coords.altitude ?? 0)} ${Math.round(pos.coords.accuracy)}`,
        }));
      },
      () => {
        // Silent failure if permission denied
      },
      { enableHighAccuracy: false, timeout: 6000 }
    );
  }, [form.id, editingSubmission?.id, initialDraft?.id]);

  // Build visible dynamic steps
  const steps: SurveyStep[] = useMemo(() => {
    const out: SurveyStep[] = [];
    let looseFields: KoboFormNode[] = [];
    let looseCount = 0;

    const flushLoose = () => {
      if (looseFields.length === 0) return;
      looseCount += 1;
      out.push({
        id: `loose-${looseCount}`,
        title:
          looseCount === 1 ? 'Informations générales' : `Suite (${looseCount})`,
        nodes: looseFields,
      });
      looseFields = [];
    };

    for (const node of form.nodes) {
      if (
        node.kind === 'group' &&
        (node.bodyless || node.name.toLowerCase() === 'meta')
      ) {
        continue;
      }
      if (!isNodeRelevant(node.relevant, values, undefined, form)) {
        continue;
      }
      if (node.kind === 'group') {
        flushLoose();
        const rawTitle = getLocalizedText(
          node.label,
          node.labels,
          activeLanguage
        );
        const rawHint = getLocalizedText(node.hint, node.hints, activeLanguage);
        out.push({
          id: node.id,
          title: cleanSectionTitle(
            interpolateXlsText(rawTitle, values, undefined, form, activeLanguage)
          ),
          hint: rawHint
            ? interpolateXlsText(rawHint, values, undefined, form, activeLanguage)
            : undefined,
          nodes: node.children,
        });
      } else if (node.kind === 'repeat') {
        flushLoose();
        const rawTitle = getLocalizedText(
          node.label,
          node.labels,
          activeLanguage
        );
        const rawHint = getLocalizedText(node.hint, node.hints, activeLanguage);
        out.push({
          id: node.id,
          title: cleanSectionTitle(
            interpolateXlsText(rawTitle, values, undefined, form, activeLanguage)
          ),
          hint: rawHint
            ? interpolateXlsText(rawHint, values, undefined, form, activeLanguage)
            : undefined,
          nodes: [node],
        });
      } else if (node.type !== 'meta' && node.type !== 'hidden') {
        looseFields.push(node);
      }
    }
    flushLoose();
    return out;
  }, [form, values, activeLanguage]);

  const safeStepIdx = Math.min(activeStepIndex, Math.max(0, steps.length - 1));
  const currentStep = steps[safeStepIdx] ?? null;

  useEffect(() => {
    if (activeStepIndex !== safeStepIdx) {
      setActiveStepIndex(safeStepIdx);
    }
  }, [activeStepIndex, safeStepIdx]);

  // Validation per step + overall
  const stepIssuesMap = useMemo(() => {
    const map: Record<string, KoboValidationIssue[]> = {};
    for (const st of steps) {
      map[st.id] = validateKoboNodes(st.nodes, values, form, activeLanguage);
    }
    return map;
  }, [steps, values, form, activeLanguage]);

  const allIssues: KoboValidationIssue[] = useMemo(
    () => validateKoboForm(form, values, activeLanguage),
    [form, values, activeLanguage]
  );

  // Duplicate detection warning
  const duplicateMatches = useMemo(
    () => findDuplicateSubmissions(form, values, editingSubmission?.id),
    [form, values, editingSubmission?.id]
  );

  // Live progress computation
  const progress = useMemo(() => {
    let total = 0;
    let answered = 0;

    const countList = (
      list: KoboFormNode[],
      rowVals?: KoboFormValues,
      repeatIndex?: number
    ) => {
      for (const n of list) {
        if (
          n.kind === 'group' &&
          (n.bodyless || n.name.toLowerCase() === 'meta')
        ) {
          continue;
        }
        if (!isNodeRelevant(n.relevant, values, rowVals, form, repeatIndex)) {
          continue;
        }
        if (n.kind === 'group') {
          countList(n.children, rowVals, repeatIndex);
        } else if (n.kind === 'repeat') {
          const rows = Array.isArray(values[n.name])
            ? (values[n.name] as KoboFormValues[])
            : [];
          rows.forEach((r, idx) => countList(n.children, r, idx));
        } else if (
          n.type !== 'note' &&
          !isAutoCalculatedField(n) &&
          n.type !== 'meta' &&
          n.type !== 'hidden'
        ) {
          total += 1;
          const v = rowVals ? rowVals[n.name] : values[n.name];
          const filled =
            n.type === 'boolean'
              ? v === true || v === false
              : n.type === 'acknowledge'
                ? v === true
                : Array.isArray(v)
                  ? v.length > 0
                  : n.type === 'geopoint'
                    ? Boolean(
                        v &&
                          typeof v === 'object' &&
                          'lat' in (v as Record<string, unknown>)
                      )
                    : n.type === 'geotrace'
                      ? Boolean(
                          v &&
                            typeof v === 'object' &&
                            Array.isArray((v as KoboGeoTraceValue).points) &&
                            (v as KoboGeoTraceValue).points.length >= 2
                        )
                      : n.type === 'geoshape'
                        ? Boolean(
                            v &&
                              typeof v === 'object' &&
                              Array.isArray((v as KoboGeoShapeValue).points) &&
                              (v as KoboGeoShapeValue).points.length >= 3
                          )
                        : n.type === 'image' ||
                            n.type === 'audio' ||
                            n.type === 'video' ||
                            n.type === 'file'
                          ? Boolean(
                              v &&
                                typeof v === 'object' &&
                                'dataUrl' in (v as Record<string, unknown>)
                            )
                          : v !== undefined &&
                            v !== null &&
                            String(v).trim() !== '';
          if (filled) answered += 1;
        }
      }
    };

    countList(form.nodes);
    const pct = total > 0 ? Math.round((answered / total) * 100) : 0;
    return { total, answered, pct };
  }, [form, values]);

  // Debounced auto-save draft (new submissions only, after user starts typing)
  useEffect(() => {
    if (editingSubmission || submittedCode) return;
    if (!userInteractedRef.current || progress.answered === 0) return;
    const handle = window.setTimeout(() => {
      const stamp = nowStamp();
      const label =
        evaluateInstanceName(form, values, activeLanguage) ||
        `Brouillon du ${stamp}`;
      onSaveDraft({
        id: draftId,
        label,
        savedAt: stamp,
        activeStepIndex: safeStepIdx,
        values,
        answeredCount: progress.answered,
        totalCount: progress.total,
      });
      setLastDraftSavedAt(stamp);
    }, 1500);
    return () => window.clearTimeout(handle);
  }, [
    values,
    safeStepIdx,
    editingSubmission,
    submittedCode,
    progress.answered,
    progress.total,
  ]);

  const scrollToTop = () => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const recordAudit = (fieldName: string, oldVal: unknown, newVal: unknown) => {
    const oldS = summarizeValForAudit(oldVal);
    const newS = summarizeValForAudit(newVal);
    if (oldS === newS) return;
    setAuditEntries((prev) => [
      ...prev.slice(-199),
      {
        timestamp: new Date().toISOString(),
        fieldName,
        oldValue: oldS,
        newValue: newS,
      },
    ]);
  };

  const setFieldValue = (name: string, nextVal: unknown) => {
    userInteractedRef.current = true;
    setValues((prev) => {
      recordAudit(name, prev[name], nextVal);
      return recomputeKoboCalculations(
        form,
        { ...prev, [name]: nextVal },
        name,
        activeLanguage
      );
    });
  };

  const setRepeatFieldValue = (
    repeatName: string,
    rowIndex: number,
    fieldName: string,
    nextVal: unknown
  ) => {
    userInteractedRef.current = true;
    setValues((prev) => {
      const arr = Array.isArray(prev[repeatName])
        ? [...(prev[repeatName] as KoboFormValues[])]
        : [];
      const prevVal = arr[rowIndex]?.[fieldName];
      recordAudit(`${repeatName}[${rowIndex + 1}].${fieldName}`, prevVal, nextVal);
      arr[rowIndex] = { ...(arr[rowIndex] ?? {}), [fieldName]: nextVal };
      return recomputeKoboCalculations(
        form,
        { ...prev, [repeatName]: arr },
        fieldName,
        activeLanguage
      );
    });
  };

  const addRepeatRow = (repeatNode: KoboRepeatNode) => {
    userInteractedRef.current = true;
    setValues((prev) => {
      const arr = Array.isArray(prev[repeatNode.name])
        ? [...(prev[repeatNode.name] as KoboFormValues[])]
        : [];
      arr.push(buildInitialRepeatRow(repeatNode.children));
      return recomputeKoboCalculations(
        form,
        { ...prev, [repeatNode.name]: arr },
        repeatNode.name,
        activeLanguage
      );
    });
  };

  const duplicateRepeatRow = (repeatNode: KoboRepeatNode, rowIndex: number) => {
    userInteractedRef.current = true;
    setValues((prev) => {
      const arr = Array.isArray(prev[repeatNode.name])
        ? [...(prev[repeatNode.name] as KoboFormValues[])]
        : [];
      arr.splice(rowIndex + 1, 0, { ...arr[rowIndex] });
      return recomputeKoboCalculations(
        form,
        { ...prev, [repeatNode.name]: arr },
        repeatNode.name,
        activeLanguage
      );
    });
  };

  const removeRepeatRow = (repeatNode: KoboRepeatNode, rowIndex: number) => {
    userInteractedRef.current = true;
    setValues((prev) => {
      const arr = Array.isArray(prev[repeatNode.name])
        ? [...(prev[repeatNode.name] as KoboFormValues[])]
        : [];
      if (arr.length <= 1) return prev;
      arr.splice(rowIndex, 1);
      return recomputeKoboCalculations(
        form,
        { ...prev, [repeatNode.name]: arr },
        repeatNode.name,
        activeLanguage
      );
    });
  };

  const captureGps = (
    key: string,
    onSet: (gp: KoboGeoPointValue) => void
  ) => {
    setGpsNotice(null);
    if (!navigator.geolocation) {
      setGpsNotice(
        'Géolocalisation indisponible : saisissez latitude et longitude manuellement.'
      );
      return;
    }
    setGpsBusyKey(key);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsBusyKey(null);
        onSet({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          alt:
            pos.coords.altitude !== null
              ? Math.round(pos.coords.altitude)
              : undefined,
          accuracy: Math.round(pos.coords.accuracy),
          capturedAt: new Date().toLocaleTimeString('fr-FR', {
            hour: '2-digit',
            minute: '2-digit',
          }),
        });
      },
      () => {
        setGpsBusyKey(null);
        setGpsNotice(
          'Signal GPS indisponible : vous pouvez saisir les coordonnées manuellement.'
        );
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleManualDraftSave = () => {
    if (editingSubmission) return;
    const stamp = nowStamp();
    const label =
      evaluateInstanceName(form, values, activeLanguage) ||
      `Brouillon du ${stamp}`;
    onSaveDraft({
      id: draftId,
      label,
      savedAt: stamp,
      activeStepIndex: safeStepIdx,
      values,
      answeredCount: progress.answered,
      totalCount: progress.total,
    });
    setLastDraftSavedAt(stamp);
  };

  const handleReset = () => {
    if (editingSubmission && onCancelEdit) {
      onCancelEdit();
      return;
    }
    if (lastDraftSavedAt && onDeleteDraft) {
      onDeleteDraft(draftId);
    }
    setValues(buildInitialKoboValues(form));
    setDraftId(`draft-${form.id}-${Date.now()}`);
    setLastDraftSavedAt(null);
    setAuditEntries([]);
    userInteractedRef.current = false;
    setActiveStepIndex(0);
    setTouchedSteps({});
    setShowAllErrors(false);
    setSubmittedCode(null);
    setWasEditSubmit(false);
    setGpsNotice(null);
    scrollToTop();
  };

  const goToStep = (idx: number) => {
    setActiveStepIndex(idx);
    setShowMobileStepsMenu(false);
    scrollToTop();
  };

  const handleNextStep = () => {
    if (!currentStep) return;
    const stepErrs = stepIssuesMap[currentStep.id] ?? [];
    setTouchedSteps((prev) => ({ ...prev, [currentStep.id]: true }));
    if (stepErrs.length > 0) {
      scrollToTop();
      return;
    }
    if (safeStepIdx < steps.length - 1) {
      goToStep(safeStepIdx + 1);
    }
  };

  const handlePrevStep = () => {
    if (safeStepIdx > 0) {
      goToStep(safeStepIdx - 1);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setShowAllErrors(true);

    if (allIssues.length > 0) {
      if (layoutMode === 'steps') {
        const firstErrStepIdx = steps.findIndex(
          (st) => (stepIssuesMap[st.id]?.length ?? 0) > 0
        );
        if (firstErrStepIdx !== -1) {
          setTouchedSteps((prev) => ({
            ...prev,
            [steps[firstErrStepIdx].id]: true,
          }));
          setActiveStepIndex(firstErrStepIdx);
        }
      }
      scrollToTop();
      return;
    }

    const finalValues = recomputeKoboCalculations(
      form,
      {
        ...values,
        end: new Date().toISOString(),
      },
      undefined,
      activeLanguage
    );

    const instanceName = evaluateInstanceName(
      form,
      finalValues,
      activeLanguage
    );
    const flatCells = buildSubmissionFlatCells(form, finalValues);
    const rawCells = buildSubmissionRawCells(form, finalValues);

    let submission: KoboSubmissionRecord;
    const isEdit = Boolean(editingSubmission);

    if (editingSubmission) {
      const prevUuid = editingSubmission.uuid || editingSubmission.id;
      submission = {
        ...editingSubmission,
        uuid: generateUuidV4(),
        instanceName: instanceName || editingSubmission.instanceName,
        updatedAt: nowStamp(),
        deprecatedIds: [
          ...(editingSubmission.deprecatedIds ?? []),
          prevUuid,
        ],
        auditLog: auditEntries,
        values: finalValues,
        flatCells,
        rawCells,
      };
    } else {
      const nextNum = form.submissions.length + 1;
      const code = `REP-${String(nextNum).padStart(3, '0')}`;
      submission = {
        id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        uuid: generateUuidV4(),
        code,
        instanceName,
        submittedAt: nowStamp(),
        submittedBy: String(finalValues.username || 'enqueteur_terrain'),
        formVersion: form.version,
        status: 'en_attente',
        auditLog: auditEntries,
        values: finalValues,
        flatCells,
        rawCells,
      };
    }

    // Optional REST Webhook forwarding (non-blocking)
    if (form.webhookUrl && /^https?:\/\//i.test(form.webhookUrl.trim())) {
      fetch(form.webhookUrl.trim(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event: isEdit ? 'submission.updated' : 'submission.created',
          formId: form.formId,
          formTitle: form.title,
          formVersion: form.version,
          submission,
        }),
      }).catch(() => {
        // Non-blocking: local record is always preserved
      });
    }

    onSubmit(
      submission,
      isEdit,
      !isEdit && lastDraftSavedAt ? draftId : undefined
    );
    setSubmittedCode(submission.code);
    setWasEditSubmit(isEdit);
    scrollToTop();
  };

  const getFieldErrors = (
    stepId: string,
    fieldName: string,
    repeatCtx?: { name: string; index: number }
  ) => {
    if (!showAllErrors && !touchedSteps[stepId]) return [];
    const list = stepIssuesMap[stepId] ?? allIssues;
    return list.filter((iss) => {
      if (repeatCtx) {
        return (
          iss.fieldName === fieldName &&
          iss.repeatName === repeatCtx.name &&
          iss.repeatIndex === repeatCtx.index
        );
      }
      return iss.fieldName === fieldName && !iss.repeatName;
    });
  };

  // ============================================================================
  // FIELD RENDERER (Complete XLSForm Specification)
  // ============================================================================
  const renderField = (
    stepId: string,
    field: KoboQuestionNode,
    val: unknown,
    onChange: (next: unknown) => void,
    rowVals?: KoboFormValues,
    repeatCtx?: { name: string; index: number }
  ) => {
    if (field.type === 'meta' || field.type === 'hidden') return null;
    if (!isNodeRelevant(field.relevant, values, rowVals, form, repeatCtx?.index)) {
      return null;
    }

    const localizedLabel = getLocalizedText(
      field.label,
      field.labels,
      activeLanguage
    );
    const localizedHint = getLocalizedText(
      field.hint,
      field.hints,
      activeLanguage
    );
    const localizedGuidance = getLocalizedText(
      field.guidanceHint,
      field.guidanceHints,
      activeLanguage
    );

    const label = interpolateXlsText(
      localizedLabel,
      values,
      rowVals,
      form,
      activeLanguage
    );
    const hint = interpolateXlsText(
      localizedHint,
      values,
      rowVals,
      form,
      activeLanguage
    );
    const guidance = interpolateXlsText(
      localizedGuidance,
      values,
      rowVals,
      form,
      activeLanguage
    );

    // Auto-calculated fields (type=calculate OR read_only with calculation)
    // Never render as fake inputs inside the form; computed values appear
    // in the compact live summary strip once inputs are filled and in Results.
    if (isAutoCalculatedField(field)) {
      return null;
    }

    // Notes & Dynamic Alerts
    if (field.type === 'note') {
      const trimmed = label.trim();
      const lower = trimmed.toLowerCase();
      const isAlert =
        trimmed.startsWith('⚠') ||
        lower.includes('attention') ||
        lower.includes('alerte') ||
        lower.includes('erreur') ||
        lower.includes('sans accord');

      return (
        <div
          key={field.id}
          className={`rounded-xl border px-4 py-3.5 text-[14px] leading-relaxed ${
            layoutMode === 'grid' ? 'md:col-span-2' : ''
          } ${
            isAlert
              ? 'border-[#F5D08A] bg-[#FFFBEB] text-[#78350F]'
              : 'border-[#E2E8E4] bg-[#F7FAF8] text-[#2C3A33]'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {isAlert && (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" />
            )}
            <div className="min-w-0 flex-1 space-y-2">
              <RichXlsText text={label} stripWarningSymbol={isAlert} />
              {hint && (
                <p className="text-[12.5px] text-[#5F7067]">
                  <RichXlsText text={hint} />
                </p>
              )}
              {field.media?.image && (
                <img
                  src={field.media.image}
                  alt={stripXlsMarkdown(label)}
                  referrerPolicy="no-referrer"
                  className="max-h-56 rounded-lg border border-[#DCE3DF] object-contain"
                />
              )}
            </div>
          </div>
        </div>
      );
    }

    const fieldErrors = getFieldErrors(stepId, field.name, repeatCtx);
    const hasErr = fieldErrors.length > 0;
    const fieldId = repeatCtx
      ? `kobo-${repeatCtx.name}-${repeatCtx.index}-${field.name}`
      : `kobo-${field.name}`;

    const inputCls = `min-h-[46px] sm:h-11 sm:min-h-0 w-full rounded-xl border bg-white px-3.5 text-[15px] sm:text-[14.5px] text-[#1A2620] placeholder:text-[#8A9A91] focus:outline-none transition-colors ${
      hasErr
        ? 'border-[#DC2626] bg-[#FEF2F2]/40 focus:border-[#DC2626]'
        : 'border-[#D4DCD7] focus:border-[#0D5C46] focus:ring-2 focus:ring-[#0D5C46]/10'
    } ${field.readOnly ? 'bg-[#F5F7F6] text-[#5F7067] cursor-not-allowed' : ''}`;

    const isSelectOne =
      field.type === 'select_one' || field.type === 'select_one_from_file';
    const isSelectMultiple =
      field.type === 'select_multiple' ||
      field.type === 'select_multiple_from_file';
    const isRank = field.type === 'rank';

    const choices =
      isSelectOne || isSelectMultiple || isRank
        ? filterChoicesForField(
            field,
            form.choices,
            values,
            rowVals,
            form,
            repeatCtx?.index,
            activeLanguage
          )
        : [];

    const appLower = (field.appearance ?? '').toLowerCase();
    const isMultiline = appLower.includes('multiline');
    const isHorizontalCompact =
      appLower.includes('horizontal-compact') || appLower.includes('horizontal');
    const isColumns4 =
      appLower.includes('columns-4') || appLower.includes('columns-3');
    const isMinimal =
      appLower.includes('minimal') ||
      (!isHorizontalCompact && !isColumns4 && choices.length > 7);

    const isWideGridField =
      isMultiline ||
      field.type === 'geotrace' ||
      field.type === 'geoshape' ||
      field.type === 'signature' ||
      field.type === 'audio' ||
      field.type === 'video' ||
      field.type === 'rank' ||
      (isSelectMultiple && choices.length > 4);

    const guidanceOpen = Boolean(openGuidanceIds[fieldId]);

    return (
      <div
        key={field.id}
        className={`space-y-2 ${
          layoutMode === 'grid' && isWideGridField ? 'md:col-span-2' : ''
        }`}
      >
        {field.type !== 'acknowledge' && (
          <div className="flex items-start justify-between gap-2">
            <label
              htmlFor={fieldId}
              className="block text-[14.5px] font-medium leading-snug text-[#1A2620]"
            >
              <RichXlsText text={label} />
              {field.required && (
                <span className="ml-1 text-[#DC2626]" aria-hidden="true">
                  *
                </span>
              )}
            </label>
            {guidance && (
              <button
                type="button"
                onClick={() =>
                  setOpenGuidanceIds((p) => ({ ...p, [fieldId]: !p[fieldId] }))
                }
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#DCE3DF] bg-[#FAFBFB] px-2 py-1 text-[11.5px] font-semibold text-[#0D5C46] hover:bg-[#ECF8F3]"
              >
                <HelpCircle className="h-3.5 w-3.5" />
                <span>Consigne</span>
              </button>
            )}
          </div>
        )}

        {hint && field.type !== 'acknowledge' && (
          <p className="text-[13px] leading-relaxed text-[#5F7067]">
            <RichXlsText text={hint} />
          </p>
        )}

        {guidance && guidanceOpen && (
          <div className="rounded-xl border border-[#CBE4D7] bg-[#F2FAF6] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-[#1E4B3B]">
            <RichXlsText text={guidance} />
          </div>
        )}

        {/* Question Reference Media (media::image / audio / video) */}
        {field.media && (
          <div className="space-y-2">
            {field.media.image && (
              <img
                src={field.media.image}
                alt={stripXlsMarkdown(label)}
                referrerPolicy="no-referrer"
                className="max-h-52 rounded-xl border border-[#DCE3DF] object-contain"
              />
            )}
            {field.media.audio && (
              <audio controls src={field.media.audio} className="w-full h-9" />
            )}
            {field.media.video && (
              <video
                controls
                src={field.media.video}
                className="max-h-56 w-full rounded-xl border border-[#DCE3DF]"
              />
            )}
          </div>
        )}

        {/* TEXT & MULTILINE */}
        {field.type === 'text' &&
          (isMultiline ? (
            <textarea
              id={fieldId}
              rows={3}
              readOnly={field.readOnly}
              value={String(val ?? '')}
              onChange={(e) => onChange(e.target.value)}
              placeholder={field.readOnly ? '' : 'Saisissez votre réponse…'}
              className={`w-full rounded-xl border bg-white px-3.5 py-3 text-[15px] sm:text-[14.5px] text-[#1A2620] placeholder:text-[#8A9A91] focus:outline-none transition-colors ${
                hasErr
                  ? 'border-[#DC2626] bg-[#FEF2F2]/40'
                  : 'border-[#D4DCD7] focus:border-[#0D5C46] focus:ring-2 focus:ring-[#0D5C46]/10'
              }`}
            />
          ) : (
            <input
              id={fieldId}
              type="text"
              readOnly={field.readOnly}
              value={String(val ?? '')}
              onChange={(e) => onChange(e.target.value)}
              placeholder={field.readOnly ? '' : 'Saisissez votre réponse…'}
              className={inputCls}
            />
          ))}

        {/* INTEGER & DECIMAL */}
        {(field.type === 'integer' || field.type === 'decimal') && (
          <input
            id={fieldId}
            type="text"
            readOnly={field.readOnly}
            inputMode={field.type === 'integer' ? 'numeric' : 'decimal'}
            value={val === undefined || val === null ? '' : String(val)}
            onChange={(e) => onChange(e.target.value)}
            placeholder={
              field.readOnly
                ? ''
                : field.type === 'integer'
                  ? 'Ex. 25'
                  : 'Ex. 12,5'
            }
            className={`${inputCls} font-mono tabular-nums`}
          />
        )}

        {/* RANGE */}
        {field.type === 'range' && (() => {
          const rp = field.rangeParams ?? { start: 0, end: 100, step: 1 };
          const numVal =
            Number.isFinite(Number(val)) && val !== '' ? Number(val) : rp.start;
          return (
            <div className="space-y-2 rounded-xl border border-[#E4E9E6] bg-[#FAFBFB] px-4 py-3.5">
              <div className="flex items-center gap-3">
                <input
                  id={fieldId}
                  type="range"
                  disabled={field.readOnly}
                  min={rp.start}
                  max={rp.end}
                  step={rp.step}
                  value={numVal}
                  onChange={(e) => onChange(Number(e.target.value))}
                  className="h-2.5 flex-1 accent-[#0D5C46] cursor-pointer"
                />
                <span className="min-w-[54px] text-right font-mono text-[17px] font-bold tabular-nums text-[#0D5C46]">
                  {numVal}
                </span>
              </div>
              <div className="flex items-center justify-between font-mono text-[11.5px] tabular-nums text-[#728279]">
                <span>{rp.start}</span>
                <span>{rp.end}</span>
              </div>
            </div>
          );
        })()}

        {/* DATE, TIME, DATETIME */}
        {(field.type === 'date' ||
          field.type === 'time' ||
          field.type === 'datetime') && (
          <input
            id={fieldId}
            type={field.type === 'datetime' ? 'datetime-local' : field.type}
            readOnly={field.readOnly}
            value={String(val ?? '')}
            onChange={(e) => onChange(e.target.value)}
            className={inputCls}
          />
        )}

        {/* SELECT ONE & SELECT ONE FROM FILE */}
        {isSelectOne && (() => {
          const current = String(val ?? '');
          const isOtherSelected =
            field.orOther &&
            current !== '' &&
            !choices.some((c) => c.name === current);

          if (choices.length === 1 && !field.orOther) {
            const c = choices[0];
            const selected = current === c.name;
            return (
              <button
                type="button"
                disabled={field.readOnly}
                onClick={() => onChange(selected ? '' : c.name)}
                className={`flex min-h-[50px] w-full items-start gap-3 rounded-xl border px-4 py-3.5 text-left transition-colors ${
                  selected
                    ? 'border-[#0D5C46] bg-[#ECF8F3] text-[#1A2620]'
                    : hasErr
                      ? 'border-[#DC2626] bg-[#FEF2F2]/40 text-[#1A2620]'
                      : 'border-[#D4DCD7] bg-white text-[#1A2620] hover:border-[#0D5C46]/50'
                }`}
              >
                <span
                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                    selected
                      ? 'border-[#0D5C46] bg-[#0D5C46] text-white'
                      : 'border-[#B8C5BE] bg-white'
                  }`}
                >
                  {selected && <Check className="h-3.5 w-3.5" />}
                </span>
                <span className="text-[14px] font-medium leading-snug">
                  {c.label}
                </span>
              </button>
            );
          }

          return (
            <div className="space-y-2.5">
              {choices.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[#D4DCD7] bg-[#FAFBFB] px-4 py-3 text-[13px] text-[#728279]">
                  {field.type === 'select_one_from_file' && field.fileSource
                    ? `Fichier externe requis : joignez « ${field.fileSource} » dans l’onglet Structure & Paramètres → Fichiers CSV.`
                    : field.choiceFilter
                      ? 'Sélectionnez d’abord la question précédente pour afficher les options disponibles.'
                      : 'Aucune option disponible.'}
                </p>
              ) : isMinimal ? (
                <div className="relative">
                  <select
                    id={fieldId}
                    disabled={field.readOnly}
                    value={isOtherSelected ? '__other__' : current}
                    onChange={(e) => {
                      const v = e.target.value;
                      onChange(v === '__other__' ? 'autre' : v);
                    }}
                    className={`${inputCls} appearance-none pr-10 cursor-pointer`}
                  >
                    <option value="">Sélectionner une option…</option>
                    {choices.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.label}
                      </option>
                    ))}
                    {field.orOther && (
                      <option value="__other__">Autre (préciser)…</option>
                    )}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5F7067]" />
                </div>
              ) : isHorizontalCompact && choices.length <= 4 ? (
                <div
                  className="grid gap-2"
                  style={{
                    gridTemplateColumns: `repeat(${choices.length}, minmax(0, 1fr))`,
                  }}
                >
                  {choices.map((c) => {
                    const selected = current === c.name;
                    return (
                      <button
                        key={c.name}
                        type="button"
                        disabled={field.readOnly}
                        onClick={() => onChange(c.name)}
                        className={`min-h-[46px] flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-center text-[14px] font-semibold transition-all ${
                          selected
                            ? 'border-[#0D5C46] bg-[#0D5C46] text-white shadow-xs'
                            : 'border-[#D4DCD7] bg-white text-[#1A2620] hover:border-[#0D5C46]/50 hover:bg-[#F7FAF8]'
                        }`}
                      >
                        {selected && <Check className="h-4 w-4 shrink-0" />}
                        <span className="truncate">{c.label}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {choices.map((c) => {
                    const selected = current === c.name;
                    return (
                      <button
                        key={c.name}
                        type="button"
                        disabled={field.readOnly}
                        onClick={() => onChange(c.name)}
                        className={`min-h-[46px] flex items-center justify-between gap-2.5 rounded-xl border px-4 py-2.5 text-left text-[14px] transition-colors ${
                          selected
                            ? 'border-[#0D5C46] bg-[#ECF8F3] font-semibold text-[#0D5C46]'
                            : 'border-[#D4DCD7] bg-white font-medium text-[#1A2620] hover:border-[#0D5C46]/40 hover:bg-[#FAFBFB]'
                        }`}
                      >
                        <span className="leading-snug">{c.label}</span>
                        <span
                          className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full border ${
                            selected
                              ? 'border-[#0D5C46] bg-[#0D5C46] text-white'
                              : 'border-[#C5D0CA]'
                          }`}
                        >
                          {selected && <Check className="h-3 w-3" />}
                        </span>
                      </button>
                    );
                  })}
                  {field.orOther && (
                    <button
                      type="button"
                      disabled={field.readOnly}
                      onClick={() => onChange('autre')}
                      className={`min-h-[46px] flex items-center justify-between gap-2.5 rounded-xl border px-4 py-2.5 text-left text-[14px] transition-colors ${
                        isOtherSelected
                          ? 'border-[#0D5C46] bg-[#ECF8F3] font-semibold text-[#0D5C46]'
                          : 'border-[#D4DCD7] bg-white font-medium text-[#5F7067] hover:bg-[#FAFBFB]'
                      }`}
                    >
                      <span>Autre (préciser)</span>
                      {isOtherSelected && (
                        <Check className="h-4 w-4 shrink-0 text-[#0D5C46]" />
                      )}
                    </button>
                  )}
                </div>
              )}

              {field.orOther && isOtherSelected && (
                <input
                  type="text"
                  value={current === 'autre' ? '' : current}
                  onChange={(e) => onChange(e.target.value || 'autre')}
                  placeholder="Précisez votre réponse…"
                  className={inputCls}
                />
              )}
            </div>
          );
        })()}

        {/* SELECT MULTIPLE & SELECT MULTIPLE FROM FILE */}
        {isSelectMultiple && (() => {
          const selectedArr = Array.isArray(val) ? (val as string[]) : [];
          return choices.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#D4DCD7] bg-[#FAFBFB] px-4 py-3 text-[13px] text-[#728279]">
              {field.type === 'select_multiple_from_file' && field.fileSource
                ? `Fichier externe requis : joignez « ${field.fileSource} » dans Structure & Paramètres → Fichiers CSV.`
                : field.choiceFilter
                  ? 'Sélectionnez d’abord la question précédente pour afficher les options.'
                  : 'Aucune option disponible.'}
            </p>
          ) : (
            <div
              className={
                isColumns4
                  ? 'grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4'
                  : 'grid grid-cols-1 gap-2 sm:grid-cols-2'
              }
            >
              {choices.map((c) => {
                const active = selectedArr.includes(c.name);
                return (
                  <button
                    key={c.name}
                    type="button"
                    disabled={field.readOnly}
                    onClick={() => {
                      const next = active
                        ? selectedArr.filter((x) => x !== c.name)
                        : [...selectedArr, c.name];
                      onChange(next);
                    }}
                    className={`min-h-[44px] flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-[13.5px] font-medium transition-colors ${
                      active
                        ? 'border-[#0D5C46] bg-[#ECF8F3] text-[#0D5C46] font-semibold'
                        : 'border-[#D4DCD7] bg-white text-[#2C3A33] hover:border-[#0D5C46]/50 hover:bg-[#FAFBFB]'
                    }`}
                  >
                    <span
                      className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border transition-colors ${
                        active
                          ? 'border-[#0D5C46] bg-[#0D5C46] text-white'
                          : 'border-[#C1CCC6] bg-white'
                      }`}
                    >
                      {active && <Check className="h-3 w-3" />}
                    </span>
                    <span className="leading-snug">{c.label}</span>
                  </button>
                );
              })}
            </div>
          );
        })()}

        {/* RANK (Ordered Priority Ranking) */}
        {isRank && (() => {
          const ranked = Array.isArray(val) ? (val as string[]) : [];
          const unranked = choices.filter((c) => !ranked.includes(c.name));
          const choiceMap = new Map(choices.map((c) => [c.name, c.label]));

          const moveRank = (idx: number, delta: -1 | 1) => {
            const target = idx + delta;
            if (target < 0 || target >= ranked.length) return;
            const copy = [...ranked];
            [copy[idx], copy[target]] = [copy[target], copy[idx]];
            onChange(copy);
          };

          return (
            <div className="space-y-3 rounded-xl border border-[#DCE3DF] bg-[#FAFBFB] p-3.5">
              {ranked.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11.5px] font-semibold uppercase tracking-wider text-[#0D5C46]">
                    Ordre sélectionné ({ranked.length}/{choices.length})
                  </p>
                  {ranked.map((code, idx) => (
                    <div
                      key={code}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[#CBE4D7] bg-white px-3 py-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#0D5C46] font-mono text-[12px] font-bold text-white">
                          {idx + 1}
                        </span>
                        <span className="text-[13.5px] font-medium text-[#1A2620] truncate">
                          {choiceMap.get(code) ?? code}
                        </span>
                      </div>
                      {!field.readOnly && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveRank(idx, -1)}
                            aria-label="Monter"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#DCE3DF] text-[#4D5E55] hover:bg-[#F5F7F6] disabled:opacity-30"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === ranked.length - 1}
                            onClick={() => moveRank(idx, 1)}
                            aria-label="Descendre"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#DCE3DF] text-[#4D5E55] hover:bg-[#F5F7F6] disabled:opacity-30"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onChange(ranked.filter((x) => x !== code))
                            }
                            aria-label="Retirer"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#B91C1C] hover:bg-[#FEF2F2]"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {unranked.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11.5px] font-semibold uppercase tracking-wider text-[#5F7067]">
                    Cliquez pour classer
                  </p>
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {unranked.map((c) => (
                      <button
                        key={c.name}
                        type="button"
                        disabled={field.readOnly}
                        onClick={() => onChange([...ranked, c.name])}
                        className="flex min-h-[40px] items-center justify-between gap-2 rounded-lg border border-[#D4DCD7] bg-white px-3 py-2 text-left text-[13.5px] font-medium text-[#1A2620] hover:border-[#0D5C46]"
                      >
                        <span>{c.label}</span>
                        <Plus className="h-3.5 w-3.5 text-[#0D5C46] shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {/* BOOLEAN */}
        {field.type === 'boolean' && (
          <div className="grid grid-cols-2 gap-2.5">
            {[
              { v: true, label: 'Oui' },
              { v: false, label: 'Non' },
            ].map((item) => {
              const active = val === item.v;
              return (
                <button
                  key={item.label}
                  type="button"
                  disabled={field.readOnly}
                  onClick={() => onChange(item.v)}
                  className={`min-h-[46px] flex items-center justify-center gap-2 rounded-xl border text-[14.5px] font-semibold transition-colors ${
                    active
                      ? 'border-[#0D5C46] bg-[#0D5C46] text-white'
                      : 'border-[#D4DCD7] bg-white text-[#1A2620] hover:bg-[#FAFBFB]'
                  }`}
                >
                  {active && <Check className="h-4 w-4" />}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* ACKNOWLEDGE */}
        {field.type === 'acknowledge' && (
          <label
            htmlFor={fieldId}
            className={`flex min-h-[50px] cursor-pointer items-start gap-3 rounded-xl border px-4 py-3.5 transition-colors ${
              val === true
                ? 'border-[#0D5C46] bg-[#ECF8F3]'
                : hasErr
                  ? 'border-[#DC2626] bg-[#FEF2F2]/40'
                  : 'border-[#D4DCD7] bg-white hover:bg-[#FAFBFB]'
            }`}
          >
            <input
              id={fieldId}
              type="checkbox"
              checked={val === true}
              onChange={(e) => onChange(e.target.checked)}
              className="mt-0.5 h-5 w-5 rounded accent-[#0D5C46]"
            />
            <div className="min-w-0">
              <span className="block text-[14px] font-medium text-[#1A2620]">
                <RichXlsText text={label} />
                {field.required && <span className="ml-1 text-[#DC2626]">*</span>}
              </span>
              {hint && (
                <span className="mt-0.5 block text-[12.5px] text-[#5F7067]">
                  <RichXlsText text={hint} />
                </span>
              )}
            </div>
          </label>
        )}

        {/* RATING */}
        {field.type === 'rating' && (
          <div className="flex items-center gap-2">
            {[1, 2, 3, 4, 5].map((n) => {
              const active = Number(val) >= n;
              return (
                <button
                  key={n}
                  type="button"
                  onClick={() => onChange(n)}
                  className={`min-h-[46px] flex-1 flex items-center justify-center gap-1 rounded-xl border text-[14px] font-semibold transition-colors ${
                    active
                      ? 'border-[#0D5C46] bg-[#ECF8F3] text-[#0D5C46]'
                      : 'border-[#D4DCD7] bg-white text-[#5F7067] hover:bg-[#FAFBFB]'
                  }`}
                >
                  <Star
                    className={`h-4 w-4 ${active ? 'fill-[#0D5C46] text-[#0D5C46]' : ''}`}
                  />
                  <span className="font-mono tabular-nums">{n}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* GEOPOINT */}
        {field.type === 'geopoint' && (() => {
          const gp = val as KoboGeoPointValue | undefined;
          const busy = gpsBusyKey === fieldId;
          const warnAcc = field.warningAccuracy ?? field.captureAccuracy;
          const poorAccuracy =
            gp?.accuracy !== undefined &&
            warnAcc !== undefined &&
            gp.accuracy > warnAcc;

          return (
            <div className="rounded-xl border border-[#D4DCD7] bg-[#FAFBFB] p-4 space-y-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={busy || field.readOnly}
                  onClick={() => captureGps(fieldId, (g) => onChange(g))}
                  className="inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#0D5C46] px-4 text-[13.5px] font-semibold text-white hover:bg-[#0A4A38] disabled:opacity-50"
                >
                  <Crosshair className="h-4 w-4" />
                  <span>
                    {busy ? 'Localisation en cours…' : 'Capturer ma position GPS'}
                  </span>
                </button>
                {gp && !field.readOnly && (
                  <button
                    type="button"
                    onClick={() => onChange(undefined)}
                    className="inline-flex h-9 items-center gap-1 rounded-lg border border-[#D4DCD7] bg-white px-3 text-[12.5px] font-semibold text-[#5F7067] hover:text-[#B91C1C]"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>Effacer</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <span className="mb-1 block text-[12px] font-medium text-[#5F7067]">
                    Latitude
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    readOnly={field.readOnly}
                    value={gp?.lat !== undefined ? String(gp.lat) : ''}
                    onChange={(e) => {
                      if (!e.target.value.trim()) {
                        onChange(undefined);
                        return;
                      }
                      const lat = Number(e.target.value.replace(',', '.'));
                      if (Number.isFinite(lat)) {
                        onChange({
                          lat,
                          lng: gp?.lng ?? -17.4677,
                          accuracy: gp?.accuracy ?? 5,
                          capturedAt: 'Saisie manuelle',
                        });
                      }
                    }}
                    placeholder="14.7167"
                    className="h-10 w-full rounded-lg border border-[#D4DCD7] bg-white px-3 font-mono text-[13.5px] tabular-nums text-[#1A2620] focus:border-[#0D5C46] focus:outline-none"
                  />
                </div>
                <div>
                  <span className="mb-1 block text-[12px] font-medium text-[#5F7067]">
                    Longitude
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    readOnly={field.readOnly}
                    value={gp?.lng !== undefined ? String(gp.lng) : ''}
                    onChange={(e) => {
                      if (!e.target.value.trim()) {
                        onChange(undefined);
                        return;
                      }
                      const lng = Number(e.target.value.replace(',', '.'));
                      if (Number.isFinite(lng)) {
                        onChange({
                          lat: gp?.lat ?? 14.7167,
                          lng,
                          accuracy: gp?.accuracy ?? 5,
                          capturedAt: 'Saisie manuelle',
                        });
                      }
                    }}
                    placeholder="-17.4677"
                    className="h-10 w-full rounded-lg border border-[#D4DCD7] bg-white px-3 font-mono text-[13.5px] tabular-nums text-[#1A2620] focus:border-[#0D5C46] focus:outline-none"
                  />
                </div>
              </div>

              {gp && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
                  <span className="font-mono text-[#0D5C46] tabular-nums">
                    Position : {gp.lat.toFixed(5)}, {gp.lng.toFixed(5)}
                    {gp.accuracy !== undefined ? ` (±${gp.accuracy} m)` : ''}
                  </span>
                  {poorAccuracy && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-[#FFFBEB] px-2 py-0.5 text-[12px] font-semibold text-[#B45309] border border-[#FDE68A]">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Précision supérieure au seuil ({warnAcc} m)
                    </span>
                  )}
                </div>
              )}
              {gpsNotice && (
                <p className="text-[12.5px] text-[#B45309]">{gpsNotice}</p>
              )}
            </div>
          );
        })()}

        {/* GEOTRACE & GEOSHAPE */}
        {(field.type === 'geotrace' || field.type === 'geoshape') && (() => {
          const isShape = field.type === 'geoshape';
          const currentPoints: KoboGeoPointValue[] =
            val && typeof val === 'object' && 'points' in (val as Record<string, unknown>)
              ? ((val as KoboGeoTraceValue | KoboGeoShapeValue).points ?? [])
              : [];
          const manual = manualGeoInputs[fieldId] ?? { lat: '', lng: '' };
          const busy = gpsBusyKey === fieldId;

          const updatePoints = (pts: KoboGeoPointValue[]) => {
            if (pts.length === 0) {
              onChange(undefined);
              return;
            }
            if (isShape) {
              onChange({
                points: pts,
                areaHa: computeGeoShapeAreaHa(pts),
              } as KoboGeoShapeValue);
            } else {
              onChange({
                points: pts,
                lengthMeters: computeGeoTraceMeters(pts),
              } as KoboGeoTraceValue);
            }
          };

          const lengthM = computeGeoTraceMeters(currentPoints);
          const areaHa = computeGeoShapeAreaHa(currentPoints);

          return (
            <div className="rounded-xl border border-[#D4DCD7] bg-[#FAFBFB] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[13px] font-semibold text-[#0D5C46]">
                  {isShape ? (
                    <Shapes className="h-4 w-4" />
                  ) : (
                    <Route className="h-4 w-4" />
                  )}
                  <span>
                    {currentPoints.length} sommet
                    {currentPoints.length > 1 ? 's' : ''}
                    {isShape
                      ? currentPoints.length >= 3
                        ? ` · Surface : ${areaHa} ha`
                        : ' (min. 3 points pour fermer le polygone)'
                      : currentPoints.length >= 2
                        ? ` · Distance : ${lengthM >= 1000 ? `${(lengthM / 1000).toFixed(2)} km` : `${lengthM} m`}`
                        : ' (min. 2 points pour un tracé)'}
                  </span>
                </div>
                {!field.readOnly && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      captureGps(fieldId, (g) =>
                        updatePoints([...currentPoints, g])
                      )
                    }
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0D5C46] px-3 text-[12.5px] font-semibold text-white hover:bg-[#0A4A38] disabled:opacity-50"
                  >
                    <Crosshair className="h-3.5 w-3.5" />
                    <span>
                      {busy ? 'Capture…' : 'Ajouter point GPS'}
                    </span>
                  </button>
                )}
              </div>

              {!field.readOnly && (
                <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2">
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="Latitude (ex. 14.7167)"
                    value={manual.lat}
                    onChange={(e) =>
                      setManualGeoInputs((p) => ({
                        ...p,
                        [fieldId]: { ...manual, lat: e.target.value },
                      }))
                    }
                    className="h-9 rounded-lg border border-[#D4DCD7] bg-white px-3 font-mono text-[13px]"
                  />
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="Longitude (ex. -17.4677)"
                    value={manual.lng}
                    onChange={(e) =>
                      setManualGeoInputs((p) => ({
                        ...p,
                        [fieldId]: { ...manual, lng: e.target.value },
                      }))
                    }
                    className="h-9 rounded-lg border border-[#D4DCD7] bg-white px-3 font-mono text-[13px]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const lat = Number(manual.lat.replace(',', '.'));
                      const lng = Number(manual.lng.replace(',', '.'));
                      if (Number.isFinite(lat) && Number.isFinite(lng)) {
                        updatePoints([
                          ...currentPoints,
                          { lat, lng, capturedAt: 'Manuel' },
                        ]);
                        setManualGeoInputs((p) => ({
                          ...p,
                          [fieldId]: { lat: '', lng: '' },
                        }));
                      }
                    }}
                    className="inline-flex h-9 items-center justify-center gap-1 rounded-lg border border-[#D4DCD7] bg-white px-3 text-[12.5px] font-semibold text-[#1A2620] hover:bg-[#F2FAF6]"
                  >
                    <Plus className="h-3.5 w-3.5 text-[#0D5C46]" />
                    <span>Ajouter</span>
                  </button>
                </div>
              )}

              {currentPoints.length > 0 && (
                <div className="max-h-40 overflow-y-auto divide-y divide-[#EAEEEC] rounded-lg border border-[#E4E9E6] bg-white text-[12.5px]">
                  {currentPoints.map((pt, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between px-3 py-1.5"
                    >
                      <span className="font-mono text-[#1A2620] tabular-nums">
                        <MapPin className="mr-1 inline h-3.5 w-3.5 text-[#0D5C46]" />
                        #{idx + 1} · {pt.lat.toFixed(5)}, {pt.lng.toFixed(5)}
                      </span>
                      {!field.readOnly && (
                        <button
                          type="button"
                          onClick={() =>
                            updatePoints(
                              currentPoints.filter((_, i) => i !== idx)
                            )
                          }
                          className="text-[#B91C1C] hover:underline text-[12px]"
                        >
                          Retirer
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })()}

        {/* IMAGE */}
        {field.type === 'image' && (() => {
          const ph = val as KoboPhotoValue | undefined;
          return (
            <div className="rounded-xl border border-[#D4DCD7] bg-[#FAFBFB] p-4 space-y-3">
              {ph?.dataUrl ? (
                <div className="space-y-2.5">
                  <img
                    src={ph.dataUrl}
                    alt={ph.name}
                    referrerPolicy="no-referrer"
                    className="max-h-60 w-full rounded-lg border border-[#E4E9E6] object-cover"
                  />
                  <div className="flex items-center justify-between text-[12.5px]">
                    <span className="text-[#5F7067] truncate">
                      {ph.name} · {ph.capturedAt}
                    </span>
                    {!field.readOnly && (
                      <button
                        type="button"
                        onClick={() => onChange(undefined)}
                        className="font-semibold text-[#B91C1C] hover:underline"
                      >
                        Supprimer
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <label className="flex min-h-[52px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#B9C6BF] bg-white px-4 py-3 text-[13.5px] font-semibold text-[#0D5C46] hover:border-[#0D5C46] hover:bg-[#F4FAF7]">
                  <Camera className="h-4.5 w-4.5" />
                  <span>
                    Prendre ou choisir une photo
                    {field.maxPixels ? ` (max ${field.maxPixels}px)` : ''}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    disabled={field.readOnly}
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const compressed = await compressImage(
                        f,
                        field.maxPixels ?? 960
                      );
                      onChange(compressed);
                      e.target.value = '';
                    }}
                  />
                </label>
              )}
            </div>
          );
        })()}

        {/* AUDIO */}
        {field.type === 'audio' && (
          <AudioCaptureWidget
            value={val as KoboMediaFileValue | undefined}
            readOnly={field.readOnly}
            onChange={(next) => onChange(next)}
          />
        )}

        {/* VIDEO */}
        {field.type === 'video' && (() => {
          const vid = val as KoboMediaFileValue | undefined;
          return (
            <div className="rounded-xl border border-[#D4DCD7] bg-[#FAFBFB] p-4 space-y-3">
              {vid?.dataUrl ? (
                <div className="space-y-2">
                  <video
                    controls
                    src={vid.dataUrl}
                    className="max-h-60 w-full rounded-lg border border-[#E4E9E6] bg-black"
                  />
                  <div className="flex items-center justify-between text-[12.5px]">
                    <span className="text-[#5F7067] truncate">
                      {vid.name} · {formatBytes(vid.sizeBytes)}
                    </span>
                    {!field.readOnly && (
                      <button
                        type="button"
                        onClick={() => onChange(undefined)}
                        className="font-semibold text-[#B91C1C] hover:underline"
                      >
                        Supprimer
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <label className="flex min-h-[52px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#B9C6BF] bg-white px-4 py-3 text-[13.5px] font-semibold text-[#0D5C46] hover:border-[#0D5C46]">
                  <Film className="h-4.5 w-4.5" />
                  <span>Enregistrer ou choisir une vidéo</span>
                  <input
                    type="file"
                    accept="video/*"
                    capture="environment"
                    disabled={field.readOnly}
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      onChange(await readFileAsMedia(f));
                      e.target.value = '';
                    }}
                  />
                </label>
              )}
            </div>
          );
        })()}

        {/* FILE */}
        {field.type === 'file' && (() => {
          const mf = val as KoboMediaFileValue | undefined;
          return (
            <div className="rounded-xl border border-[#D4DCD7] bg-[#FAFBFB] p-4 space-y-2.5">
              {mf?.dataUrl ? (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-[#E4E9E6] bg-white px-3.5 py-2.5 text-[13px]">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="h-4 w-4 shrink-0 text-[#0D5C46]" />
                    <span className="font-medium text-[#1A2620] truncate">
                      {mf.name}
                    </span>
                    <span className="font-mono text-[11.5px] text-[#728279] shrink-0">
                      {formatBytes(mf.sizeBytes)}
                    </span>
                  </div>
                  {!field.readOnly && (
                    <button
                      type="button"
                      onClick={() => onChange(undefined)}
                      className="text-[12.5px] font-semibold text-[#B91C1C] hover:underline shrink-0"
                    >
                      Supprimer
                    </button>
                  )}
                </div>
              ) : (
                <label className="flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#B9C6BF] bg-white px-4 py-2.5 text-[13.5px] font-semibold text-[#0D5C46] hover:border-[#0D5C46]">
                  <Paperclip className="h-4 w-4" />
                  <span>Joindre un document (PDF, CSV, Excel…)</span>
                  <input
                    type="file"
                    disabled={field.readOnly}
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      onChange(await readFileAsMedia(f));
                      e.target.value = '';
                    }}
                  />
                </label>
              )}
            </div>
          );
        })()}

        {/* SIGNATURE */}
        {field.type === 'signature' && (
          <SignaturePad
            value={String(val ?? '')}
            onChange={(next) => onChange(next)}
          />
        )}

        {/* Inline Validation Errors */}
        {fieldErrors.map((err, i) => (
          <p
            key={i}
            className="flex items-center gap-1.5 text-[12.5px] font-medium text-[#DC2626]"
          >
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span>{err.message}</span>
          </p>
        ))}
      </div>
    );
  };

  // Recursive Group / Repeat / Field renderer
  const renderNodes = (
    stepId: string,
    nodes: KoboFormNode[],
    rowVals?: KoboFormValues,
    repeatCtx?: { name: string; index: number }
  ): React.ReactNode => {
    return (
      <>
        {nodes.map((node) => {
      if (
        node.kind === 'group' &&
        (node.bodyless || node.name.toLowerCase() === 'meta')
      ) {
        return null;
      }
      if (!isNodeRelevant(node.relevant, values, rowVals, form, repeatCtx?.index)) {
        return null;
      }

      if (node.kind === 'group') {
        const groupTitle = cleanSectionTitle(
          interpolateXlsText(
            getLocalizedText(node.label, node.labels, activeLanguage),
            values,
            rowVals,
            form,
            activeLanguage
          )
        );
        const groupHint = interpolateXlsText(
          getLocalizedText(node.hint, node.hints, activeLanguage),
          values,
          rowVals,
          form,
          activeLanguage
        );

        return (
          <div
            key={node.id}
            className={`rounded-2xl border border-[#E4E9E6] bg-[#FAFBFB]/70 p-4 sm:p-5 space-y-4 ${
              layoutMode === 'grid' ? 'md:col-span-2' : ''
            }`}
          >
            <div className="border-b border-[#E8EDEA] pb-2.5">
              <h4 className="font-display text-[15px] font-bold text-[#1A2620]">
                {groupTitle}
              </h4>
              {groupHint && (
                <p className="mt-0.5 text-[12.5px] text-[#5F7067]">
                  <RichXlsText text={groupHint} />
                </p>
              )}
            </div>
            <div
              className={
                layoutMode === 'grid'
                  ? 'grid grid-cols-1 md:grid-cols-2 gap-4'
                  : 'space-y-4'
              }
            >
              {renderNodes(stepId, node.children, rowVals, repeatCtx)}
            </div>
          </div>
        );
      }

      if (node.kind === 'repeat') {
        const rows = Array.isArray(values[node.name])
          ? (values[node.name] as KoboFormValues[])
          : [];
        const fixedCount = Boolean(node.repeatCount && node.repeatCount.trim());
        const repLabel = cleanSectionTitle(
          interpolateXlsText(
            getLocalizedText(node.label, node.labels, activeLanguage),
            values,
            undefined,
            form,
            activeLanguage
          )
        );

        return (
          <div
            key={node.id}
            className={`space-y-3.5 ${
              layoutMode === 'grid' ? 'md:col-span-2' : ''
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-[#0D5C46]" />
                <h4 className="font-display text-[15px] font-bold text-[#1A2620]">
                  {repLabel}
                </h4>
                <span className="rounded-md bg-[#ECF8F3] px-2 py-0.5 font-mono text-[11.5px] font-bold text-[#0D5C46] tabular-nums">
                  {rows.length} fiche{rows.length > 1 ? 's' : ''}
                </span>
              </div>
              {!fixedCount && (
                <button
                  type="button"
                  onClick={() => addRepeatRow(node)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0D5C46] px-3 text-[12.5px] font-semibold text-white hover:bg-[#0A4A38]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Ajouter une fiche</span>
                </button>
              )}
            </div>

            {rows.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#D4DCD7] bg-[#FAFBFB] p-5 text-center text-[13px] text-[#5F7067]">
                {fixedCount
                  ? 'Le nombre de fiches dépend de la question précédente.'
                  : 'Aucune fiche ajoutée pour le moment.'}
              </div>
            ) : (
              <div className="space-y-3">
                {rows.map((row, idx) => (
                  <div
                    key={idx}
                    className="rounded-2xl border border-[#DCE3DF] bg-white p-4 sm:p-5 space-y-4"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-[#EAEEEC] pb-2.5">
                      <span className="font-display text-[14px] font-bold text-[#0D5C46]">
                        {repLabel} — #{idx + 1}
                      </span>
                      {!fixedCount && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => duplicateRepeatRow(node, idx)}
                            title="Dupliquer cette fiche"
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#D4DCD7] bg-white px-2.5 text-[12px] font-medium text-[#5F7067] hover:bg-[#F5F7F6]"
                          >
                            <Copy className="h-3.5 w-3.5" />
                            <span className="hidden sm:inline">Dupliquer</span>
                          </button>
                          {rows.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeRepeatRow(node, idx)}
                              title="Supprimer cette fiche"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#B91C1C] hover:bg-[#FEF2F2]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                    <div
                      className={
                        layoutMode === 'grid'
                          ? 'grid grid-cols-1 md:grid-cols-2 gap-4'
                          : 'space-y-4'
                      }
                    >
                      {renderNodes(stepId, node.children, row, {
                        name: node.name,
                        index: idx,
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      }

      const val = rowVals ? rowVals[node.name] : values[node.name];
      const onChange = (next: unknown) => {
        if (repeatCtx) {
          setRepeatFieldValue(repeatCtx.name, repeatCtx.index, node.name, next);
        } else {
          setFieldValue(node.name, next);
        }
      };

      return renderField(stepId, node, val, onChange, rowVals, repeatCtx);
    })}
        {renderAutoCalcStrip(nodes, rowVals, repeatCtx)}
      </>
    );
  };

  // Compact live readout strip for auto-calculated indicators belonging to a list of nodes
  const renderAutoCalcStrip = (
    nodes: KoboFormNode[],
    rowVals?: KoboFormValues,
    repeatCtx?: { name: string; index: number }
  ): React.ReactNode => {
    const computedItems: {
      id: string;
      label: string;
      displayVal: string;
      isNegative: boolean;
    }[] = [];

    for (const node of nodes) {
      if (node.kind !== 'field' || !isAutoCalculatedField(node)) continue;
      if (!isNodeRelevant(node.relevant, values, rowVals, form, repeatCtx?.index)) {
        continue;
      }
      const locLabel = getLocalizedText(node.label, node.labels, activeLanguage);
      if (!locLabel || locLabel === node.name) continue;
      const rawVal = rowVals ? rowVals[node.name] : values[node.name];
      if (rawVal === undefined || rawVal === null || String(rawVal).trim() === '') {
        continue;
      }
      const numVal =
        typeof rawVal === 'number'
          ? rawVal
          : Number(String(rawVal).replace(',', '.'));
      const isNum = Number.isFinite(numVal);
      const displayVal = isNum
        ? numVal.toLocaleString('fr-FR', { maximumFractionDigits: 2 })
        : String(rawVal);

      computedItems.push({
        id: node.id,
        label: stripXlsMarkdown(
          interpolateXlsText(locLabel, values, rowVals, form, activeLanguage)
        ),
        displayVal,
        isNegative: isNum && numVal < 0,
      });
    }

    if (computedItems.length === 0) return null;

    return (
      <div
        className={`rounded-xl border border-[#CFE5DA] bg-[#F3FAF6] px-4 py-3 space-y-2.5 ${
          layoutMode === 'grid' ? 'md:col-span-2' : ''
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11.5px] font-bold uppercase tracking-[0.06em] text-[#0D5C46]">
            <Calculator className="h-3.5 w-3.5" />
            <span>Calculs automatiques · Enregistrés dans les résultats</span>
          </div>
          <span className="text-[11px] font-medium text-[#5F7067]">
            Aucune saisie requise
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {computedItems.map((item) => (
            <div
              key={item.id}
              className={`flex items-center justify-between gap-3 rounded-lg border px-3 py-2 bg-white ${
                item.isNegative
                  ? 'border-[#F5C2C2] bg-[#FEF7F7]'
                  : 'border-[#DCEAE2]'
              }`}
            >
              <span className="text-[12px] font-medium leading-snug text-[#46574E]">
                {item.label}
              </span>
              <span
                className={`shrink-0 font-mono text-[14.5px] font-bold tabular-nums ${
                  item.isNegative ? 'text-[#B91C1C]' : 'text-[#0D5C46]'
                }`}
              >
                {item.displayVal}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  };

  // ============================================================================
  // RENDER SHELL
  // ============================================================================
  const containerCls = embedded
    ? 'flex flex-1 flex-col bg-white lg:min-h-0 lg:overflow-hidden'
    : 'flex flex-1 flex-col bg-white sm:rounded-2xl sm:border sm:border-[#DCE3DF] lg:h-full lg:min-h-0 lg:overflow-hidden';

  const currentStepErrors = currentStep
    ? stepIssuesMap[currentStep.id] ?? []
    : [];

  return (
    <div className={containerCls}>
      {/* Sub-header / Controls Bar */}
      <div className="border-b border-[#EAEEEC] bg-[#FAFBFB] px-4 sm:px-6 py-3 shrink-0 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {!embedded ? (
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={onBack}
                className="inline-flex h-9 w-9 sm:w-auto sm:px-3 items-center justify-center gap-1.5 rounded-lg border border-[#D4DCD7] bg-white text-[13px] font-semibold text-[#1A2620] hover:bg-[#F6F8F7] shrink-0"
              >
                <ArrowLeft className="h-4 w-4" />
                <span className="hidden sm:inline">Formulaires</span>
              </button>
              <div className="min-w-0">
                <h1 className="font-display text-[17px] sm:text-[19px] font-bold text-[#1A2620] truncate">
                  {form.title}
                </h1>
                <p className="text-[12px] text-[#5F7067]">
                  v{form.version} · {progress.answered}/{progress.total} réponses ({progress.pct}%)
                </p>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2.5 text-[12.5px] text-[#5F7067]">
              <span className="font-mono font-semibold text-[#0D5C46] tabular-nums">
                {progress.answered}/{progress.total} questions ({progress.pct}%)
              </span>
              {lastDraftSavedAt && !editingSubmission && (
                <span className="inline-flex items-center gap-1 text-[12px] text-[#5F7067]">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#0D5C46]" />
                  <span>Brouillon enregistré ({lastDraftSavedAt.slice(11)})</span>
                </span>
              )}
            </div>
          )}

          {/* Right Controls: Language Switcher + Layout Switcher + Draft Save + Reset */}
          <div className="flex flex-wrap items-center gap-2">
            {(form.languages?.length ?? 0) > 1 && (
              <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4DCD7] bg-white px-2.5 h-8.5">
                <Globe className="h-3.5 w-3.5 text-[#0D5C46]" />
                <select
                  aria-label="Langue du formulaire"
                  value={activeLanguage}
                  onChange={(e) => setActiveLanguage(e.target.value)}
                  className="bg-transparent text-[12.5px] font-semibold text-[#1A2620] focus:outline-none cursor-pointer"
                >
                  {form.languages!.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="inline-flex items-center rounded-lg bg-[#ECEFED] p-0.5 text-[12px]">
              {(
                [
                  { id: 'steps', label: 'Étapes', icon: ListChecks },
                  { id: 'grid', label: 'Grille', icon: LayoutGrid },
                  { id: 'all', label: 'Tout', icon: Layers },
                ] as const
              ).map((m) => {
                const Icon = m.icon;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setLayoutMode(m.id)}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-colors ${
                      layoutMode === m.id
                        ? 'bg-white font-semibold text-[#1A2620] shadow-2xs'
                        : 'text-[#5F7067] hover:text-[#1A2620]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">{m.label}</span>
                  </button>
                );
              })}
            </div>

            {!editingSubmission && (
              <button
                type="button"
                onClick={handleManualDraftSave}
                className="inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-[#D4DCD7] bg-white px-2.5 text-[12.5px] font-semibold text-[#1A2620] hover:bg-[#F5F7F6]"
              >
                <Save className="h-3.5 w-3.5 text-[#0D5C46]" />
                <span className="hidden sm:inline">Brouillon</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleReset}
              title={editingSubmission ? 'Annuler la modification' : 'Réinitialiser'}
              className="inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-[#D4DCD7] bg-white px-2.5 text-[12.5px] font-semibold text-[#5F7067] hover:text-[#1A2620]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {editingSubmission ? 'Annuler' : 'Réinitialiser'}
              </span>
            </button>
          </div>
        </div>

        {/* Thin Emerald Progress Bar */}
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E4E9E6]">
          <div
            className="h-full rounded-full bg-[#0D5C46] transition-all duration-300"
            style={{ width: `${progress.pct}%` }}
          />
        </div>

        {/* Edit Mode Banner */}
        {editingSubmission && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F5D08A] bg-[#FFFBEB] px-3.5 py-2.5 text-[13px] text-[#78350F]">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-[#B45309]" />
              <span>
                Modification de la réponse{' '}
                <strong className="font-mono">{editingSubmission.code}</strong>{' '}
                · L’ancien identifiant sera conservé dans{' '}
                <span className="font-mono">meta/deprecatedID</span>.
              </span>
            </div>
            {onCancelEdit && (
              <button
                type="button"
                onClick={onCancelEdit}
                className="font-semibold text-[#92400E] hover:underline"
              >
                Annuler la modification
              </button>
            )}
          </div>
        )}
      </div>

      {/* Main Content Area */}
      <div className="flex flex-1 min-h-0 flex-col lg:flex-row">
        {/* Desktop Step Sidebar (in steps mode with > 1 step) */}
        {layoutMode === 'steps' && steps.length > 1 && !submittedCode && (
          <aside className="hidden lg:flex w-64 shrink-0 flex-col border-r border-[#EAEEEC] bg-[#FAFBFB] overflow-y-auto crm-scroll p-3 space-y-1">
            <p className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#728279]">
              Sections ({steps.length})
            </p>
            {steps.map((st, idx) => {
              const isActive = idx === safeStepIdx;
              const errs = stepIssuesMap[st.id]?.length ?? 0;
              const showErrDot = (showAllErrors || touchedSteps[st.id]) && errs > 0;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => goToStep(idx)}
                  className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-[13px] transition-colors ${
                    isActive
                      ? 'bg-[#0D5C46] font-semibold text-white'
                      : 'text-[#2C3A33] hover:bg-[#EDF2EF]'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md font-mono text-[11px] font-bold ${
                        isActive
                          ? 'bg-white/20 text-white'
                          : 'bg-[#E4E9E6] text-[#4D5E55]'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <span className="truncate">{st.title}</span>
                  </span>
                  {showErrDot && (
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        isActive ? 'bg-[#FDE68A]' : 'bg-[#DC2626]'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </aside>
        )}

        {/* Survey Form Body */}
        <div
          ref={scrollContainerRef}
          className="flex-1 overflow-y-auto crm-scroll px-4 sm:px-6 lg:px-8 py-5 sm:py-6"
        >
          {submittedCode ? (
            <div className="mx-auto max-w-lg rounded-2xl border border-[#CBE4D7] bg-[#F4FAF7] p-6 sm:p-8 text-center space-y-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#0D5C46] text-white">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <h2 className="font-display text-[20px] font-bold text-[#1A2620]">
                  {wasEditSubmit
                    ? `Réponse ${submittedCode} mise à jour`
                    : `Réponse ${submittedCode} enregistrée`}
                </h2>
                <p className="text-[13.5px] text-[#4D5E55]">
                  {wasEditSubmit
                    ? 'Les modifications ont été enregistrées et tracées dans le journal d’audit.'
                    : 'La fiche complète a été ajoutée au tableau des résultats.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={onOpenData}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#0D5C46] px-4 text-[13.5px] font-semibold text-white hover:bg-[#0A4A38]"
                >
                  <Table2 className="h-4 w-4" />
                  <span>Voir dans les résultats</span>
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#D4DCD7] bg-white px-4 text-[13.5px] font-semibold text-[#1A2620] hover:bg-[#FAFBFB]"
                >
                  <Plus className="h-4 w-4 text-[#0D5C46]" />
                  <span>Nouvelle enquête</span>
                </button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleFormSubmit}
              className="mx-auto max-w-3xl space-y-6 pb-8"
            >
              {/* Mobile Step Selector Dropdown */}
              {layoutMode === 'steps' && steps.length > 1 && currentStep && (
                <div className="lg:hidden relative">
                  <button
                    type="button"
                    onClick={() => setShowMobileStepsMenu((v) => !v)}
                    className="flex w-full items-center justify-between gap-2 rounded-xl border border-[#DCE3DF] bg-[#FAFBFB] px-4 py-3 text-left"
                  >
                    <div className="min-w-0">
                      <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#0D5C46]">
                        Étape {safeStepIdx + 1} sur {steps.length}
                      </span>
                      <span className="block font-display text-[15px] font-bold text-[#1A2620] truncate">
                        {currentStep.title}
                      </span>
                    </div>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#5F7067] transition-transform ${
                        showMobileStepsMenu ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {showMobileStepsMenu && (
                    <div className="mt-1.5 rounded-xl border border-[#DCE3DF] bg-white p-1.5 shadow-lg space-y-0.5">
                      {steps.map((st, idx) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => goToStep(idx)}
                          className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[13.5px] ${
                            idx === safeStepIdx
                              ? 'bg-[#ECF8F3] font-semibold text-[#0D5C46]'
                              : 'text-[#1A2620] hover:bg-[#F5F7F6]'
                          }`}
                        >
                          <span className="font-mono text-[11.5px] font-bold">
                            {idx + 1}.
                          </span>
                          <span className="truncate">{st.title}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Duplicate Detection Warning */}
              {duplicateMatches.length > 0 && (
                <div className="rounded-xl border border-[#F5D08A] bg-[#FFFBEB] px-4 py-3 text-[13px] text-[#78350F] flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" />
                  <div>
                    <p className="font-semibold">
                      Doublon potentiel détecté ({duplicateMatches.length} fiche
                      {duplicateMatches.length > 1 ? 's' : ''} existante
                      {duplicateMatches.length > 1 ? 's' : ''})
                    </p>
                    <p className="mt-0.5 text-[12.5px]">
                      Une réponse avec la même clé d’unicité ou le même nom existe déjà :{' '}
                      <span className="font-mono font-semibold">
                        {duplicateMatches.map((d) => d.code).join(', ')}
                      </span>
                      . Vérifiez avant d’enregistrer.
                    </p>
                  </div>
                </div>
              )}

              {/* Validation Error Summary Banner */}
              {(showAllErrors && allIssues.length > 0) ||
              (currentStep &&
                touchedSteps[currentStep.id] &&
                currentStepErrors.length > 0) ? (
                <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-[13px] text-[#991B1B] space-y-1">
                  <div className="flex items-center gap-2 font-semibold">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>
                      Veuillez corriger{' '}
                      {showAllErrors
                        ? `${allIssues.length} champ${allIssues.length > 1 ? 's' : ''}`
                        : `${currentStepErrors.length} champ${currentStepErrors.length > 1 ? 's' : ''} sur cette étape`}
                    </span>
                  </div>
                  <ul className="pl-6 list-disc space-y-0.5 text-[12.5px]">
                    {(showAllErrors ? allIssues : currentStepErrors)
                      .slice(0, 5)
                      .map((iss, i) => (
                        <li key={i}>
                          <strong>{iss.label}</strong> : {iss.message}
                        </li>
                      ))}
                  </ul>
                </div>
              ) : null}

              {/* STEPS VIEW vs ALL / GRID VIEW */}
              {layoutMode === 'steps' && currentStep ? (
                <section className="space-y-5">
                  <div className="border-b border-[#EAEEEC] pb-3">
                    <p className="font-mono text-[11.5px] font-semibold uppercase tracking-wider text-[#0D5C46]">
                      Étape {safeStepIdx + 1} / {steps.length}
                    </p>
                    <h2 className="mt-0.5 font-display text-[20px] font-bold text-[#1A2620]">
                      {currentStep.title}
                    </h2>
                    {currentStep.hint && (
                      <p className="mt-1 text-[13.5px] text-[#5F7067]">
                        <RichXlsText text={currentStep.hint} />
                      </p>
                    )}
                  </div>
                  <div className="space-y-5">
                    {renderNodes(currentStep.id, currentStep.nodes)}
                  </div>
                </section>
              ) : (
                <div className="space-y-7">
                  {steps.map((st, idx) => (
                    <section
                      key={st.id}
                      className="rounded-2xl border border-[#DCE3DF] bg-white p-4 sm:p-6 space-y-5"
                    >
                      <div className="border-b border-[#EAEEEC] pb-3">
                        <p className="font-mono text-[11.5px] font-semibold uppercase tracking-wider text-[#0D5C46]">
                          Section {idx + 1}
                        </p>
                        <h2 className="mt-0.5 font-display text-[18px] font-bold text-[#1A2620]">
                          {st.title}
                        </h2>
                        {st.hint && (
                          <p className="mt-1 text-[13px] text-[#5F7067]">
                            <RichXlsText text={st.hint} />
                          </p>
                        )}
                      </div>
                      <div
                        className={
                          layoutMode === 'grid'
                            ? 'grid grid-cols-1 md:grid-cols-2 gap-4'
                            : 'space-y-5'
                        }
                      >
                        {renderNodes(st.id, st.nodes)}
                      </div>
                    </section>
                  ))}
                </div>
              )}

              {/* Bottom Navigation & Submit Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EAEEEC] pt-5">
                {layoutMode === 'steps' && safeStepIdx > 0 ? (
                  <button
                    type="button"
                    onClick={handlePrevStep}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#D4DCD7] bg-white px-4 text-[14px] font-semibold text-[#1A2620] hover:bg-[#F5F7F6]"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    <span>Précédent</span>
                  </button>
                ) : (
                  <div />
                )}

                {layoutMode === 'steps' && safeStepIdx < steps.length - 1 ? (
                  <button
                    type="button"
                    onClick={handleNextStep}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0D5C46] px-5 text-[14px] font-semibold text-white hover:bg-[#0A4A38]"
                  >
                    <span>Suivant</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0D5C46] px-6 text-[14px] font-semibold text-white hover:bg-[#0A4A38] shadow-xs"
                  >
                    <Send className="h-4 w-4" />
                    <span>
                      {editingSubmission
                        ? 'Enregistrer les modifications'
                        : 'Soumettre l’enquête'}
                    </span>
                  </button>
                )}
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
