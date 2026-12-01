import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { FirestoreErrorInfo } from '../../firebase';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  firestoreDetail: FirestoreErrorInfo | null;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      message: '',
      firestoreDetail: null,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let firestoreDetail: FirestoreErrorInfo | null = null;
    try {
      const parsed = JSON.parse(error.message) as Partial<FirestoreErrorInfo>;
      if (parsed && typeof parsed.error === 'string' && parsed.operationType) {
        firestoreDetail = parsed as FirestoreErrorInfo;
      }
    } catch {
      // non-JSON runtime error
    }

    return {
      hasError: true,
      message: firestoreDetail
        ? firestoreDetail.error
        : error.message || 'Une erreur inattendue est survenue.',
      firestoreDetail,
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  handleReset = () => {
    this.setState({
      hasError: false,
      message: '',
      firestoreDetail: null,
    });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const { firestoreDetail, message } = this.state;

    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F6F5] p-6 text-[#111927]">
        <div className="w-full max-w-lg rounded-2xl border border-[#DFE6E2] bg-white p-6 shadow-sm">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FEF2F2] text-[#DC2626]">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="font-display text-[17px] font-bold text-[#111927]">
                {firestoreDetail
                  ? 'Accès Firestore refusé ou interrompu'
                  : 'Interruption de l’interface'}
              </h1>
              <p className="mt-1 text-[13px] text-[#55665D] leading-relaxed">
                {message}
              </p>
            </div>
          </div>

          {firestoreDetail && (
            <div className="mt-4 rounded-xl border border-[#E5ECE8] bg-[#F8FAF9] p-3.5 text-[12px] text-[#334155] space-y-1 font-mono">
              <div>Opération : {firestoreDetail.operationType}</div>
              <div>Chemin : {firestoreDetail.path ?? '—'}</div>
              <div>
                Session :{' '}
                {firestoreDetail.authInfo?.email || 'Non authentifié'}
              </div>
            </div>
          )}

          <div className="mt-5 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={this.handleReset}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#CBD5D0] bg-white px-3.5 text-[12.5px] font-semibold text-[#1E2E26] hover:bg-[#F3F6F4]"
            >
              <span>Continuer</span>
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#111927] px-4 text-[12.5px] font-semibold text-white hover:bg-[#1E293B]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Recharger l’application</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
