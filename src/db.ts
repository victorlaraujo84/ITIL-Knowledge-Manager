import {
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  getDocs,
  onSnapshot,
  query,
  where,
  serverTimestamp,
  Timestamp,
  Unsubscribe,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { KBArticle, Message, SyncLog, VALID_ITIL_CATEGORY_VALUES } from './types';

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
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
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

// Defensive helpers to align payloads strictly with firebase-blueprint.json limits
const clampString = (val: unknown, maxLen: number, fallback = ''): string => {
  if (typeof val !== 'string') return fallback;
  return val.slice(0, maxLen);
};

export const normalizeItilCategory = (rawCategory: unknown): string => {
  if (typeof rawCategory !== 'string') return 'PENDENTE';
  const trimmed = rawCategory.trim();
  if (VALID_ITIL_CATEGORY_VALUES.includes(trimmed)) {
    return trimmed;
  }

  const normalized = trimmed.toUpperCase();
  const legacyMap: Record<string, string> = {
    INCIDENT: 'Gerenciamento de Incidentes',
    INCIDENT_MANAGEMENT: 'Gerenciamento de Incidentes',
    PROBLEM: 'Gerenciamento de Problemas',
    PROBLEM_MANAGEMENT: 'Gerenciamento de Problemas',
    CHANGE: 'Gerenciamento de Mudanças',
    CHANGE_MANAGEMENT: 'Gerenciamento de Mudanças',
    CONFIGURATION: 'Gerenciamento de Configuração',
    CONFIGURATION_MANAGEMENT: 'Gerenciamento de Configuração',
    RELEASE: 'Gerenciamento de Liberação',
    RELEASE_MANAGEMENT: 'Gerenciamento de Liberação',
    SERVICE_DESK: 'Central de Serviços',
    SERVICE_REQUEST: 'Central de Serviços',
    SLA: 'Gerenciamento de Nível de Serviço',
    SERVICE_LEVEL_MANAGEMENT: 'Gerenciamento de Nível de Serviço',
    CONTINUAL_IMPROVEMENT: 'Melhoria Contínua',
    IMPROVEMENT: 'Melhoria Contínua',
  };

  return legacyMap[normalized] || 'PENDENTE';
};

const sanitizeAudience = (audience: unknown): string[] => {
  if (!Array.isArray(audience)) return [];
  return audience
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .slice(0, 20)
    .map((item) => item.trim().slice(0, 120));
};

const toMillis = (ts: unknown): number => {
  if (!ts) return 0;
  if (ts instanceof Timestamp) return ts.toMillis();
  if (typeof ts === 'object' && ts !== null && 'seconds' in ts) {
    return Number((ts as { seconds: number }).seconds) * 1000;
  }
  return 0;
};

export const subscribeToArticles = (
  userId: string,
  onData: (articles: KBArticle[]) => void,
  onError: (err: Error) => void
): Unsubscribe => {
  const path = `users/${userId}/articles`;
  const q = query(collection(db, path), where('authorUid', '==', userId));

  return onSnapshot(
    q,
    (snapshot) => {
      const list: KBArticle[] = snapshot.docs.map((d) => {
        const data = d.data() as KBArticle;
        return {
          ...data,
          id: d.id,
          category: normalizeItilCategory(data.category),
          audience: Array.isArray(data.audience) ? data.audience : [],
        };
      });
      list.sort((a, b) => toMillis(b.updatedAt) - toMillis(a.updatedAt));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
};

export const createArticleInDb = async (userId: string, article: KBArticle): Promise<void> => {
  const path = `users/${userId}/articles/${article.id}`;
  try {
    const payload: Record<string, unknown> = {
      id: clampString(article.id, 128),
      authorUid: userId,
      title: clampString(article.title || 'Novo Artigo de Conhecimento', 300),
      category: normalizeItilCategory(article.category),
      owner: clampString(article.owner || 'Não Definido', 200),
      version: clampString(article.version || 'V0.1', 40),
      audience: sanitizeAudience(article.audience),
      scope: clampString(article.scope, 2000),
      introduction: clampString(article.introduction, 20000),
      audienceScopeText: clampString(article.audienceScopeText, 10000),
      deploymentProcedure: clampString(article.deploymentProcedure, 50000),
      status: 'Draft',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (article.logsAttached) {
      payload.logsAttached = clampString(article.logsAttached, 50000);
    }

    await setDoc(doc(db, 'users', userId, 'articles', article.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
};

export const updateDraftArticleInDb = async (userId: string, article: KBArticle): Promise<void> => {
  const path = `users/${userId}/articles/${article.id}`;
  try {
    const payload: Record<string, unknown> = {
      title: clampString(article.title || 'Novo Artigo de Conhecimento', 300),
      category: normalizeItilCategory(article.category),
      owner: clampString(article.owner || 'Não Definido', 200),
      version: clampString(article.version || 'V0.1', 40),
      audience: sanitizeAudience(article.audience),
      scope: clampString(article.scope, 2000),
      introduction: clampString(article.introduction, 20000),
      audienceScopeText: clampString(article.audienceScopeText, 10000),
      deploymentProcedure: clampString(article.deploymentProcedure, 50000),
      updatedAt: serverTimestamp(),
    };
    if (typeof article.logsAttached === 'string') {
      payload.logsAttached = clampString(article.logsAttached, 50000);
    }

    await updateDoc(doc(db, 'users', userId, 'articles', article.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
};

export const publishArticleInDb = async (
  userId: string,
  articleId: string,
  links: { syncDriveId?: string; syncSheetUrl?: string; syncCalendarEventId?: string }
): Promise<void> => {
  const path = `users/${userId}/articles/${articleId}`;
  try {
    const payload: Record<string, unknown> = {
      status: 'Published',
      updatedAt: serverTimestamp(),
    };
    if (links.syncDriveId) payload.syncDriveId = clampString(links.syncDriveId, 500);
    if (links.syncSheetUrl) payload.syncSheetUrl = clampString(links.syncSheetUrl, 500);
    if (links.syncCalendarEventId) {
      payload.syncCalendarEventId = clampString(links.syncCalendarEventId, 500);
    }

    await updateDoc(doc(db, 'users', userId, 'articles', articleId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
};

export const reopenArticleAsDraftInDb = async (
  userId: string,
  articleId: string,
  nextVersion: string
): Promise<void> => {
  const path = `users/${userId}/articles/${articleId}`;
  try {
    await updateDoc(doc(db, 'users', userId, 'articles', articleId), {
      status: 'Draft',
      version: clampString(nextVersion, 40),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
};

export const deleteArticleInDb = async (userId: string, articleId: string): Promise<void> => {
  const messagesPath = `users/${userId}/articles/${articleId}/messages`;
  const articlePath = `users/${userId}/articles/${articleId}`;
  try {
    const msgSnap = await getDocs(
      query(collection(db, messagesPath), where('authorUid', '==', userId))
    );
    await Promise.all(
      msgSnap.docs.map((m) =>
        deleteDoc(doc(db, 'users', userId, 'articles', articleId, 'messages', m.id))
      )
    );
    await deleteDoc(doc(db, 'users', userId, 'articles', articleId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, articlePath);
  }
};

export const subscribeToMessages = (
  userId: string,
  articleId: string,
  onData: (messages: Message[]) => void,
  onError: (err: Error) => void
): Unsubscribe => {
  const path = `users/${userId}/articles/${articleId}/messages`;
  const q = query(collection(db, path), where('authorUid', '==', userId));

  return onSnapshot(
    q,
    (snapshot) => {
      const list: Message[] = snapshot.docs.map((d) => d.data() as Message);
      list.sort((a, b) => toMillis(a.createdAt) - toMillis(b.createdAt));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
};

export const saveMessageToDb = async (
  userId: string,
  articleId: string,
  message: Message
): Promise<void> => {
  const path = `users/${userId}/articles/${articleId}/messages/${message.id}`;
  try {
    const text = clampString(message.text, 30000).trim() || '...';
    const payload: Record<string, unknown> = {
      id: clampString(message.id, 128),
      authorUid: userId,
      articleId: clampString(articleId, 128),
      sender: message.sender === 'ai' ? 'ai' : 'user',
      text,
      timestamp: clampString(message.timestamp, 32),
      createdAt: serverTimestamp(),
    };

    if (Array.isArray(message.options) && message.options.length > 0) {
      payload.options = message.options
        .filter((o): o is string => typeof o === 'string' && o.trim().length > 0)
        .slice(0, 10)
        .map((o) => o.slice(0, 300));
    }

    if (message.attachment) {
      payload.attachment = clampString(message.attachment, 300);
    }

    await setDoc(doc(db, 'users', userId, 'articles', articleId, 'messages', message.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
};

export const subscribeToSyncLogs = (
  userId: string,
  onData: (logs: SyncLog[]) => void,
  onError: (err: Error) => void
): Unsubscribe => {
  const path = `users/${userId}/syncLogs`;
  const q = query(collection(db, path), where('authorUid', '==', userId));

  return onSnapshot(
    q,
    (snapshot) => {
      const list: SyncLog[] = snapshot.docs.map((d) => d.data() as SyncLog);
      list.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
};

export const saveSyncLogToDb = async (userId: string, log: SyncLog): Promise<void> => {
  const path = `users/${userId}/syncLogs/${log.id}`;
  try {
    await setDoc(doc(db, 'users', userId, 'syncLogs', log.id), {
      id: clampString(log.id, 128),
      authorUid: userId,
      type: log.type,
      description: clampString(log.description, 1000) || 'Operação registrada.',
      timestamp: clampString(log.timestamp, 32),
      status: log.status,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
};
