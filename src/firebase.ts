import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  User,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  Firestore,
  getFirestore,
  initializeFirestore,
  setLogLevel,
} from 'firebase/firestore';
import {
  doc as docLite,
  getDoc as getDocLite,
  getFirestore as getFirestoreLite,
  setLogLevel as setLiteLogLevel,
} from 'firebase/firestore/lite';
import firebaseConfig from '../firebase-applet-config.json';

setLogLevel('silent');
setLiteLogLevel('silent');

export const firebaseApp =
  getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

function createFirestoreInstance(): Firestore {
  const databaseId = firebaseConfig.firestoreDatabaseId;
  try {
    return initializeFirestore(
      firebaseApp,
      {
        experimentalForceLongPolling: true,
        experimentalLongPollingOptions: { timeoutSeconds: 15 },
        ignoreUndefinedProperties: true,
      },
      databaseId
    );
  } catch {
    return getFirestore(firebaseApp, databaseId);
  }
}

export const firestoreDb = createFirestoreInstance();
export const firestoreLiteDb = getFirestoreLite(
  firebaseApp,
  firebaseConfig.firestoreDatabaseId
);
export const firebaseAuth = getAuth(firebaseApp);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: firebaseAuth.currentUser?.uid,
      email: firebaseAuth.currentUser?.email,
      emailVerified: firebaseAuth.currentUser?.emailVerified,
      isAnonymous: firebaseAuth.currentUser?.isAnonymous,
      tenantId: firebaseAuth.currentUser?.tenantId,
      providerInfo:
        firebaseAuth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export interface ConnectionTestResult {
  reachable: boolean;
  offline: boolean;
  latencyMs: number;
  checkedAt: string;
  message: string;
}

export async function testConnection(): Promise<ConnectionTestResult> {
  const started = performance.now();
  if (
    !firebaseConfig.projectId ||
    firebaseConfig.projectId === 'remixed-project-id'
  ) {
    return {
      reachable: false,
      offline: false,
      latencyMs: 0,
      checkedAt: new Date().toISOString(),
      message: 'Configuration de base de données absente.',
    };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      reachable: false,
      offline: true,
      latencyMs: 0,
      checkedAt: new Date().toISOString(),
      message: 'Appareil hors ligne : fonctionnement local actif.',
    };
  }
  try {
    await getDocLite(docLite(firestoreLiteDb, 'test', 'connection'));
    return {
      reachable: true,
      offline: false,
      latencyMs: Math.round(performance.now() - started),
      checkedAt: new Date().toISOString(),
      message: 'Connexion Firestore vérifiée.',
    };
  } catch (error) {
    const latencyMs = Math.round(performance.now() - started);
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    const msg = error instanceof Error ? error.message : String(error);
    // A permission-denied response on the probe doc confirms live server reachability
    if (
      code === 'permission-denied' ||
      msg.toLowerCase().includes('permission') ||
      msg.toLowerCase().includes('insufficient')
    ) {
      return {
        reachable: true,
        offline: false,
        latencyMs,
        checkedAt: new Date().toISOString(),
        message: 'Serveur Firestore joignable et règles de sécurité actives.',
      };
    }
    if (
      code === 'unavailable' ||
      msg.includes('the client is offline') ||
      msg.toLowerCase().includes('failed to fetch')
    ) {
      return {
        reachable: false,
        offline: true,
        latencyMs,
        checkedAt: new Date().toISOString(),
        message: 'Mode local actif : serveur temporairement inaccessible.',
      };
    }
    return {
      reachable: false,
      offline: false,
      latencyMs,
      checkedAt: new Date().toISOString(),
      message: msg,
    };
  }
}

// Startup stateless REST connectivity probe
void testConnection();

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(firebaseAuth, googleProvider);
  return result.user;
}

export async function signOutFirebase(): Promise<void> {
  await signOut(firebaseAuth);
}

export function subscribeAuth(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(firebaseAuth, cb);
}

export interface ProvisionedFirebaseMetadata {
  projectId: string;
  firestoreDatabaseId: string;
  authDomain: string;
  appId: string;
  storageBucket: string;
  messagingSenderId: string;
  maskedApiKey: string;
  apiKeyPrefix: string;
  isProvisioned: boolean;
}

export function getProvisionedFirebaseMetadata(): ProvisionedFirebaseMetadata {
  const rawKey = firebaseConfig.apiKey || '';
  const maskedApiKey =
    rawKey.length > 10
      ? `${rawKey.slice(0, 6)}${'•'.repeat(Math.max(8, rawKey.length - 10))}${rawKey.slice(-4)}`
      : 'Non configurée';

  return {
    projectId: firebaseConfig.projectId || '',
    firestoreDatabaseId: firebaseConfig.firestoreDatabaseId || '(default)',
    authDomain: firebaseConfig.authDomain || '',
    appId: firebaseConfig.appId || '',
    storageBucket: firebaseConfig.storageBucket || '',
    messagingSenderId: firebaseConfig.messagingSenderId || '',
    maskedApiKey,
    apiKeyPrefix: rawKey.slice(0, 6),
    isProvisioned:
      Boolean(firebaseConfig.projectId) &&
      firebaseConfig.projectId !== 'remixed-project-id',
  };
}
