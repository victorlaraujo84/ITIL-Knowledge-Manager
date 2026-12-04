import { initializeApp } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

// Initialize Firebase App, Firestore (with named database ID) and Auth
const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

// Validate connection to Firestore on startup
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Erro de conectividade com o Firestore: verifique a configuração do Firebase.');
    }
  }
}
testConnection();

// Configure Google Auth Provider with minimum Google Workspace Scopes
export const provider = new GoogleAuthProvider();
provider.addScope('https://www.googleapis.com/auth/drive.file');
provider.addScope('https://www.googleapis.com/auth/spreadsheets');
provider.addScope('https://www.googleapis.com/auth/calendar');

// In-memory Workspace OAuth token cache (never stored in localStorage/sessionStorage)
let cachedAccessToken: string | null = null;
let isSigningIn = false;

// Initialize auth state listener (preserves Firebase session across reloads)
export const initAuth = (
  onAuthSuccess?: (user: User, workspaceToken: string | null) => void,
  onSignedOut?: () => void
) => {
  return onAuthStateChanged(auth, async (user: User | null) => {
    if (user) {
      if (!isSigningIn && onAuthSuccess) {
        onAuthSuccess(user, cachedAccessToken);
      }
    } else {
      cachedAccessToken = null;
      if (onSignedOut) onSignedOut();
    }
  });
};

// Handle Google Sign-In / Workspace Re-authorization with popup
export const googleSignIn = async (): Promise<{ user: User; accessToken: string } | null> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Falha ao obter o token de acesso do Google Workspace.');
    }

    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (error: any) {
    console.error('Erro de Login:', error);
    throw error;
  } finally {
    isSigningIn = false;
  }
};

// Retrieve cached Google Workspace OAuth access token
export const getAccessToken = async (): Promise<string | null> => {
  return cachedAccessToken;
};

// Clear cached Workspace token when expired/rejected by Google API
export const clearWorkspaceToken = () => {
  cachedAccessToken = null;
};

// Retrieve current Firebase Auth ID Token for backend API verification
export const getFirebaseIdToken = async (): Promise<string | null> => {
  if (!auth.currentUser) return null;
  try {
    return await auth.currentUser.getIdToken();
  } catch (err) {
    console.error('Erro ao obter ID token do Firebase:', err);
    return null;
  }
};

// Handle Log Out
export const logout = async () => {
  await auth.signOut();
  cachedAccessToken = null;
};
