import React, { useState, useEffect, useRef, useCallback } from 'react';
import { User } from 'firebase/auth';
import {
  initAuth,
  googleSignIn,
  logout,
  clearWorkspaceToken,
  getFirebaseIdToken
} from './firebase';
import {
  subscribeToArticles,
  createArticleInDb,
  updateDraftArticleInDb,
  publishArticleInDb,
  reopenArticleAsDraftInDb,
  deleteArticleInDb,
  subscribeToMessages,
  saveMessageToDb,
  subscribeToSyncLogs,
  saveSyncLogToDb,
  normalizeItilCategory
} from './db';
import { KBArticle, Message, SyncLog, ToastMessage } from './types';
import {
  exportToGoogleDrive,
  syncToGoogleSheet,
  scheduleOnGoogleCalendar,
  downloadFileLocally,
  WorkspaceTokenExpiredError
} from './workspace';

import AuthScreen from './components/AuthScreen';
import Sidebar from './components/Sidebar';
import ChatSection from './components/ChatSection';
import PreviewSection from './components/PreviewSection';
import Dashboard from './components/Dashboard';

import {
  Bell,
  Settings,
  Plus,
  BookOpen,
  AlertCircle,
  Network,
  Globe,
  Key,
  Check,
  X,
  PlugZap,
  CheckCircle2,
  AlertTriangle,
  Info,
  RefreshCw,
  MessageSquare,
  Eye
} from 'lucide-react';

const createEmptyArticle = (ownerName?: string): KBArticle => ({
  id: `kb_${Date.now().toString(36)}_${Math.floor(1000 + Math.random() * 9000)}`,
  title: 'Novo Artigo de Conhecimento',
  category: 'PENDENTE',
  owner: ownerName?.trim() || 'Não Definido',
  version: 'V0.1',
  audience: [],
  scope: '',
  introduction: '',
  audienceScopeText: '',
  deploymentProcedure: '',
  status: 'Draft'
});

const createWelcomeMessage = (): Message => ({
  id: `msg_init_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
  sender: 'ai',
  text: 'Olá! Sou o seu Assistente de Conhecimento ITIL 4. Descreva o procedimento técnico, cole um rascunho ou anexe um arquivo de log para começarmos a estruturar este artigo.',
  timestamp: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
  options: [
    'Quero criar um artigo de Gerenciamento de Mudanças.',
    'Quero documentar um procedimento de Incidentes.'
  ]
});

const DEFAULT_SUGGESTIONS = [
  'Definir título e categoria ITIL',
  'Definir público-alvo e escopo'
];

function bumpDraftVersion(currentVersion: string): string {
  const match = currentVersion.match(/^(V?)(\d+)\.(\d+)$/i);
  if (match) {
    const prefix = match[1] || 'V';
    const major = match[2];
    const minor = parseInt(match[3], 10) + 1;
    return `${prefix}${major}.${minor}`;
  }
  return `${currentVersion || 'V0'}.1`;
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authError, setAuthError] = useState('');

  // Tab & Session states
  const [activeTab, setActiveTab] = useState<'dashboard' | 'interview' | 'library' | 'reports'>('interview');
  const [mobilePane, setMobilePane] = useState<'chat' | 'preview'>('chat');
  const [articles, setArticles] = useState<KBArticle[]>([]);
  const [activeArticleId, setActiveArticleId] = useState<string | null>(null);
  const [currentKB, setCurrentKB] = useState<KBArticle>(() => createEmptyArticle());
  const [syncLogs, setSyncLogs] = useState<SyncLog[]>([]);

  // Chat messaging states
  const [messages, setMessages] = useState<Message[]>([createWelcomeMessage()]);
  const [suggestions, setSuggestions] = useState<string[]>(DEFAULT_SUGGESTIONS);
  const [isLoadingChat, setIsLoadingChat] = useState(false);
  const [currentStep, setCurrentStep] = useState<'Presentation' | 'Data Collection' | 'Validation' | 'Final Generation'>('Presentation');

  // Publishing & Notifications
  const [isPublishing, setIsPublishing] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // External AI Integration States (API keys are kept strictly in memory, never in localStorage)
  const [showExternalAiModal, setShowExternalAiModal] = useState(false);
  const [useExternalAi, setUseExternalAi] = useState<boolean>(false);
  const [externalAiUrl, setExternalAiUrl] = useState<string>('');
  const [externalAiKey, setExternalAiKey] = useState<string>('');
  const [userExternalApiKey, setUserExternalApiKey] = useState<string>('');
  const [templateCustomUrl, setTemplateCustomUrl] = useState<string>('');
  const [solicitacao, setSolicitacao] = useState(
    'Solicito os parâmetros e credenciais para conectar a Inteligência Artificial externa de governança de TI.'
  );
  const [isRequestingTemplate, setIsRequestingTemplate] = useState(false);
  const [templateResponse, setTemplateResponse] = useState<unknown>(null);
  const [templateError, setTemplateError] = useState('');

  const activeArticleIdRef = useRef<string | null>(null);
  const initialDraftCreatedRef = useRef(false);

  useEffect(() => {
    activeArticleIdRef.current = activeArticleId;
  }, [activeArticleId]);

  // Remove any legacy API keys previously persisted in browser storage
  useEffect(() => {
    try {
      localStorage.removeItem('itil_external_api_key');
      localStorage.removeItem('itil_external_ai_key');
      localStorage.removeItem('itil_use_external_ai');
      localStorage.removeItem('itil_external_ai_url');
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const addToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = `toast_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5500);
  }, []);

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const addLog = useCallback(
    async (type: 'drive' | 'sheet' | 'calendar', description: string, status: 'success' | 'error', targetUid?: string) => {
      const uid = targetUid || user?.uid;
      const newLog: SyncLog = {
        id: `log_${Date.now()}_${Math.floor(Math.random() * 1000000)}`,
        type,
        description,
        timestamp: new Date().toLocaleTimeString('pt-BR', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit'
        }),
        status
      };

      setUnreadNotifications((prev) => prev + 1);

      if (uid) {
        try {
          await saveSyncLogToDb(uid, newLog);
        } catch (err) {
          console.error('Falha ao persistir log no Firestore:', err);
        }
      } else {
        setSyncLogs((prev) => [newLog, ...prev]);
      }
    },
    [user?.uid]
  );

  // Initialize Firebase Auth
  useEffect(() => {
    const unsubscribe = initAuth(
      (firebaseUser, accessToken) => {
        setUser(firebaseUser);
        setToken(accessToken);
        setNeedsAuth(false);
        setIsLoggingIn(false);
      },
      () => {
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
        setIsLoggingIn(false);
        initialDraftCreatedRef.current = false;
      }
    );
    return () => unsubscribe();
  }, []);

  // Subscribe to Firestore articles and syncLogs for signed-in user
  useEffect(() => {
    if (!user?.uid) return;

    const uid = user.uid;
    const unsubArticles = subscribeToArticles(
      uid,
      async (fetchedArticles) => {
        setArticles(fetchedArticles);

        if (fetchedArticles.length === 0) {
          if (!initialDraftCreatedRef.current) {
            initialDraftCreatedRef.current = true;
            const firstDraft = createEmptyArticle(user.displayName || undefined);
            setActiveArticleId(firstDraft.id);
            setCurrentKB(firstDraft);
            try {
              await createArticleInDb(uid, firstDraft);
              await saveMessageToDb(uid, firstDraft.id, createWelcomeMessage());
            } catch (err) {
              console.error('Erro ao criar rascunho inicial no Firestore:', err);
              addToast({
                type: 'error',
                title: 'Erro ao inicializar rascunho na nuvem',
                description: 'Verifique sua conexão e permissões do Firestore.'
              });
            }
          }
          return;
        }

        const currentSelectedId = activeArticleIdRef.current;
        const matched = currentSelectedId
          ? fetchedArticles.find((a) => a.id === currentSelectedId)
          : undefined;

        if (matched) {
          setCurrentKB(matched);
        } else {
          const topArticle = fetchedArticles[0];
          setActiveArticleId(topArticle.id);
          setCurrentKB(topArticle);
        }
      },
      (err) => {
        console.error('Erro na assinatura de artigos:', err);
        addToast({
          type: 'error',
          title: 'Erro ao carregar artigos do Firestore',
          description: 'Não foi possível sincronizar seus artigos salvos.'
        });
      }
    );

    const unsubLogs = subscribeToSyncLogs(
      uid,
      (fetchedLogs) => {
        setSyncLogs(fetchedLogs);
      },
      (err) => {
        console.error('Erro na assinatura de logs:', err);
      }
    );

    return () => {
      unsubArticles();
      unsubLogs();
    };
  }, [user?.uid, user?.displayName, addToast]);

  // Subscribe to chat messages for active article
  useEffect(() => {
    if (!user?.uid || !activeArticleId) return;

    const unsubMessages = subscribeToMessages(
      user.uid,
      activeArticleId,
      (fetchedMessages) => {
        if (fetchedMessages.length > 0) {
          setMessages(fetchedMessages);
        } else {
          setMessages([createWelcomeMessage()]);
        }
      },
      (err) => {
        console.error('Erro ao carregar histórico do chat:', err);
      }
    );

    return () => unsubMessages();
  }, [user?.uid, activeArticleId]);

  // Update progress stepper cleanly from article state
  useEffect(() => {
    if (currentKB.status === 'Published' || currentKB.deploymentProcedure) {
      setCurrentStep('Final Generation');
    } else if (currentKB.audience.length > 0 || currentKB.audienceScopeText || currentKB.scope) {
      setCurrentStep('Validation');
    } else if (currentKB.title !== 'Novo Artigo de Conhecimento' || currentKB.introduction) {
      setCurrentStep('Data Collection');
    } else {
      setCurrentStep('Presentation');
    }
  }, [currentKB]);

  // Google Sign-In / Re-authorization trigger
  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthError('');
    try {
      const res = await googleSignIn();
      if (res) {
        setUser(res.user);
        setToken(res.accessToken);
        setNeedsAuth(false);
        await addLog('drive', `Sessão Google Workspace autorizada por ${res.user.email}`, 'success', res.user.uid);
        addToast({
          type: 'success',
          title: 'Google Workspace conectado',
          description: 'Drive, Sheets e Calendar autorizados para esta sessão.'
        });
      }
    } catch (err: any) {
      console.error(err);
      const msg = err?.message || 'Falha ao autenticar com sua conta do Google Workspace.';
      setAuthError(msg);
      addToast({
        type: 'error',
        title: 'Falha na autenticação Google',
        description: msg
      });
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleReconnectWorkspace = async () => {
    try {
      const res = await googleSignIn();
      if (res) {
        setUser(res.user);
        setToken(res.accessToken);
        addToast({
          type: 'success',
          title: 'Google Workspace reautorizado',
          description: 'Suas integrações com Drive, Sheets e Calendar estão ativas.'
        });
      }
    } catch (err: any) {
      addToast({
        type: 'error',
        title: 'Não foi possível reconectar',
        description: err?.message || 'Tente autorizar o popup do Google novamente.'
      });
    }
  };

  const handleLogoutClick = async () => {
    await logout();
    setUser(null);
    setToken(null);
    setNeedsAuth(true);
    setArticles([]);
    setSyncLogs([]);
    setActiveArticleId(null);
    setMessages([createWelcomeMessage()]);
    setCurrentKB(createEmptyArticle());
    initialDraftCreatedRef.current = false;
  };

  const handleUpdateArticle = async (updated: KBArticle) => {
    if (!user?.uid) return;
    if (updated.status === 'Published') {
      addToast({
        type: 'info',
        title: 'Artigo publicado está bloqueado',
        description: 'Reabra o artigo como rascunho para fazer alterações.'
      });
      return;
    }

    setCurrentKB(updated);
    setArticles((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));

    try {
      await updateDraftArticleInDb(user.uid, updated);
    } catch (err: any) {
      console.error('Erro ao salvar alterações do artigo:', err);
      addToast({
        type: 'error',
        title: 'Erro ao salvar no Firestore',
        description: 'As alterações não puderam ser persistidas.'
      });
    }
  };

  const handleReopenDraft = async () => {
    if (!user?.uid || currentKB.status !== 'Published') return;
    const nextVersion = bumpDraftVersion(currentKB.version);
    try {
      await reopenArticleAsDraftInDb(user.uid, currentKB.id, nextVersion);
      addToast({
        type: 'success',
        title: `Artigo reaberto (${nextVersion})`,
        description: 'Agora você pode editar campos, checklist e conversar com o assistente.'
      });
    } catch (err: any) {
      console.error('Erro ao reabrir rascunho:', err);
      addToast({
        type: 'error',
        title: 'Falha ao reabrir artigo',
        description: err?.message || 'Não foi possível alterar o status para rascunho.'
      });
    }
  };

  const handleDeleteArticle = async (articleId: string) => {
    if (!user?.uid) return;
    try {
      await deleteArticleInDb(user.uid, articleId);
      addToast({
        type: 'success',
        title: 'Artigo excluído',
        description: 'O artigo e seu histórico foram removidos do Firestore.'
      });
      if (activeArticleId === articleId) {
        setActiveArticleId(null);
      }
    } catch (err: any) {
      console.error('Erro ao excluir artigo:', err);
      addToast({
        type: 'error',
        title: 'Falha ao excluir artigo',
        description: err?.message || 'Erro ao remover registro do Firestore.'
      });
    }
  };

  // Chat Submission handler
  const handleSendMessage = async (text: string, fileContent?: string, fileName?: string) => {
    if (!user?.uid) return;
    if (!text && !fileContent) return;
    if (currentKB.status === 'Published') {
      addToast({
        type: 'info',
        title: 'Artigo bloqueado para edição',
        description: 'Clique em "Reabrir como Rascunho para Editar" antes de enviar alterações.'
      });
      return;
    }

    const timestamp = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const userMsg: Message = {
      id: `msg_${Date.now()}_u_${Math.floor(Math.random() * 1000000)}`,
      sender: 'user',
      text: text || `Arquivo anexado para análise técnica: ${fileName}`,
      timestamp,
      attachment: fileName
    };

    const updatedMessages = [...messages, userMsg];
    setMessages(updatedMessages);
    setIsLoadingChat(true);

    try {
      await saveMessageToDb(user.uid, currentKB.id, userMsg);

      const idToken = await getFirebaseIdToken();
      if (!idToken) {
        throw new Error('Sessão Firebase inválida. Faça login novamente.');
      }

      const attachedLogsSummary = fileName && fileContent
        ? `${fileName}:\n${fileContent}`.slice(0, 48000)
        : currentKB.logsAttached;

      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`
        },
        body: JSON.stringify({
          messages: updatedMessages,
          currentKB: {
            ...currentKB,
            logsAttached: attachedLogsSummary
          },
          useExternalAi,
          externalAiUrl,
          externalAiKey
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data?.error || `Erro HTTP ${response.status} ao comunicar com o servidor de IA.`);
      }

      const aiMsg: Message = {
        id: `msg_${Date.now()}_ai_${Math.floor(Math.random() * 1000000)}`,
        sender: 'ai',
        text: data.text || 'Resposta recebida sem conteúdo textual.',
        timestamp: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
        options: Array.isArray(data.options) ? data.options : []
      };

      setMessages((prev) => [...prev, aiMsg]);
      await saveMessageToDb(user.uid, currentKB.id, aiMsg);
      setSuggestions(aiMsg.options || []);

      if (data.nextStep) {
        setCurrentStep(data.nextStep);
      }

      if (data.updatedFields || attachedLogsSummary !== currentKB.logsAttached) {
        const uf = data.updatedFields || {};
        const mergedKB: KBArticle = {
          ...currentKB,
          title: uf.title || currentKB.title,
          category: uf.category ? normalizeItilCategory(uf.category) : currentKB.category,
          owner: uf.owner || currentKB.owner,
          audience: Array.isArray(uf.audience) && uf.audience.length > 0 ? uf.audience : currentKB.audience,
          scope: uf.scope || currentKB.scope,
          introduction: uf.introduction || currentKB.introduction,
          audienceScopeText: uf.audienceScopeText || currentKB.audienceScopeText,
          deploymentProcedure: uf.deploymentProcedure || currentKB.deploymentProcedure,
          logsAttached: attachedLogsSummary
        };

        setCurrentKB(mergedKB);
        setArticles((prev) => prev.map((a) => (a.id === mergedKB.id ? mergedKB : a)));
        await updateDraftArticleInDb(user.uid, mergedKB);
      }
    } catch (err: any) {
      console.error('Erro no chat:', err);
      const errMsgText = err?.message || 'Erro ao comunicar com o serviço de Inteligência Artificial.';
      addToast({
        type: 'error',
        title: 'Falha na resposta da IA',
        description: errMsgText
      });

      const errAiMsg: Message = {
        id: `msg_err_${Date.now()}_${Math.floor(Math.random() * 1000000)}`,
        sender: 'ai',
        text: `Não foi possível processar esta solicitação no momento: ${errMsgText}`,
        timestamp: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
      };
      setMessages((prev) => [...prev, errAiMsg]);
    } finally {
      setIsLoadingChat(false);
    }
  };

  // Publish and Sync Documents via Google Drive, Sheets and Calendar API
  const handlePublishDocument = async (
    format: 'pdf' | 'doc' | 'ppt',
    syncOptions: { drive: boolean; sheet: boolean; calendar: boolean; calendarDate?: string; calendarTime?: string }
  ) => {
    if (!user?.uid) return;

    const wantsCloudSync = syncOptions.drive || syncOptions.sheet || syncOptions.calendar;
    if (wantsCloudSync && !token) {
      addToast({
        type: 'warning',
        title: 'Autorização do Google Workspace necessária',
        description: 'Clique em "Reconectar Google Workspace" antes de exportar para Drive, Sheets ou Calendar.'
      });
      return;
    }

    setIsPublishing(true);
    let driveUrl = currentKB.syncDriveId;
    let sheetUrl = currentKB.syncSheetUrl;
    let calendarUrl = currentKB.syncCalendarEventId;
    let hadWorkspaceError = false;
    let tokenExpired = false;

    try {
      if (syncOptions.drive && token) {
        try {
          const res = await exportToGoogleDrive(token, currentKB, format);
          driveUrl = res.webViewLink;
          await addLog('drive', `Artigo exportado de forma privada para o Google Drive (${format.toUpperCase()}): ${res.webViewLink}`, 'success');
        } catch (err: any) {
          hadWorkspaceError = true;
          if (err instanceof WorkspaceTokenExpiredError) {
            tokenExpired = true;
            clearWorkspaceToken();
            setToken(null);
          }
          await addLog('drive', `Erro ao salvar no Google Drive: ${err.message}`, 'error');
        }
      }

      if (syncOptions.sheet && token && !tokenExpired) {
        try {
          const res = await syncToGoogleSheet(token, currentKB);
          sheetUrl = res.sheetUrl;
          await addLog('sheet', `Metadados registrados no Google Sheets: ${res.sheetUrl}`, 'success');
        } catch (err: any) {
          hadWorkspaceError = true;
          if (err instanceof WorkspaceTokenExpiredError) {
            tokenExpired = true;
            clearWorkspaceToken();
            setToken(null);
          }
          await addLog('sheet', `Erro ao sincronizar com Google Sheets: ${err.message}`, 'error');
        }
      }

      if (syncOptions.calendar && syncOptions.calendarDate && syncOptions.calendarTime && token && !tokenExpired) {
        try {
          const res = await scheduleOnGoogleCalendar(
            token,
            currentKB,
            syncOptions.calendarDate,
            syncOptions.calendarTime
          );
          calendarUrl = res.htmlLink;
          await addLog('calendar', `Janela agendada no Google Calendar: ${res.htmlLink}`, 'success');
        } catch (err: any) {
          hadWorkspaceError = true;
          if (err instanceof WorkspaceTokenExpiredError) {
            tokenExpired = true;
            clearWorkspaceToken();
            setToken(null);
          }
          await addLog('calendar', `Erro ao agendar no Google Calendar: ${err.message}`, 'error');
        }
      }

      if (currentKB.status === 'Draft') {
        await publishArticleInDb(user.uid, currentKB.id, {
          syncDriveId: driveUrl,
          syncSheetUrl: sheetUrl,
          syncCalendarEventId: calendarUrl
        });
      }

      downloadFileLocally(currentKB, format);

      if (tokenExpired) {
        addToast({
          type: 'warning',
          title: 'Token do Google Workspace expirado',
          description: 'Cópia local baixada. Reconecte o Google Workspace para concluir a sincronização em nuvem.'
        });
      } else if (hadWorkspaceError) {
        addToast({
          type: 'warning',
          title: 'Publicado com alertas de sincronização',
          description: 'Verifique o histórico de sincronização no Dashboard para detalhes.'
        });
      } else {
        addToast({
          type: 'success',
          title: 'Artigo publicado e sincronizado',
          description: 'Arquivo salvo localmente e atualizado nos canais selecionados.'
        });
      }
    } catch (err: any) {
      console.error(err);
      addToast({
        type: 'error',
        title: 'Erro durante a publicação',
        description: err?.message || 'Não foi possível concluir a publicação.'
      });
    } finally {
      setIsPublishing(false);
    }
  };

  // External AI Template execution handler (authenticated + SSRF-checked on server)
  const handleExecuteTemplate = async () => {
    setIsRequestingTemplate(true);
    setTemplateError('');
    setTemplateResponse(null);
    try {
      const idToken = await getFirebaseIdToken();
      if (!idToken) {
        throw new Error('Autenticação Firebase obrigatória.');
      }

      const response = await fetch('/api/execute-external-template', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`
        },
        body: JSON.stringify({
          solicitacao,
          customApiKey: userExternalApiKey || undefined,
          customUrl: templateCustomUrl || undefined
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || 'Falha ao executar o template de IA externa.');
      }

      setTemplateResponse(data);

      const output = data?.output || data;
      const searchObj = typeof output === 'object' && output !== null ? output : data;

      const findVal = (obj: Record<string, unknown>, keys: string[]): string => {
        for (const k of keys) {
          if (typeof obj[k] === 'string' && obj[k]) return obj[k] as string;
        }
        for (const k of Object.keys(obj)) {
          const val = obj[k];
          if (typeof val === 'object' && val !== null && !Array.isArray(val)) {
            const res = findVal(val as Record<string, unknown>, keys);
            if (res) return res;
          }
        }
        return '';
      };

      let extractedUrl = typeof searchObj === 'object' && searchObj !== null
        ? findVal(searchObj as Record<string, unknown>, ['url', 'endpoint', 'apiUrl', 'api_url', 'link'])
        : '';
      let extractedKey = typeof searchObj === 'object' && searchObj !== null
        ? findVal(searchObj as Record<string, unknown>, ['apiKey', 'api_key', 'key', 'token', 'pass'])
        : '';

      const stringified = JSON.stringify(searchObj || {});
      if (!extractedUrl) {
        const urlMatch = stringified.match(/https:\/\/[^\s"'<>\\]+/);
        if (urlMatch) extractedUrl = urlMatch[0];
      }
      if (!extractedKey) {
        const keyMatch = stringified.match(/[a-zA-Z0-9]{32,64}/);
        if (keyMatch) extractedKey = keyMatch[0];
      }

      if (extractedUrl) {
        setExternalAiUrl(extractedUrl);
      }
      if (extractedKey) {
        setExternalAiKey(extractedKey);
      }
      if (extractedUrl && extractedUrl.startsWith('https://')) {
        setUseExternalAi(true);
      }

      addToast({
        type: 'success',
        title: 'Template externo executado',
        description: 'Resposta recebida e mantida apenas em memória.'
      });
    } catch (err: any) {
      console.error(err);
      setTemplateError(err?.message || 'Erro inesperado ao conectar com o endpoint externo.');
    } finally {
      setIsRequestingTemplate(false);
    }
  };

  // Create new KB article in Firestore
  const handleNewDocument = async () => {
    if (!user?.uid) return;
    const freshKB = createEmptyArticle(user.displayName || undefined);
    setCurrentKB(freshKB);
    setActiveArticleId(freshKB.id);
    setMessages([createWelcomeMessage()]);
    setSuggestions(DEFAULT_SUGGESTIONS);
    setCurrentStep('Presentation');
    setActiveTab('interview');
    setMobilePane('chat');

    try {
      await createArticleInDb(user.uid, freshKB);
      await saveMessageToDb(user.uid, freshKB.id, createWelcomeMessage());
      addToast({
        type: 'success',
        title: 'Novo rascunho criado',
        description: `Artigo ${freshKB.id} salvo no Cloud Firestore.`
      });
    } catch (err: any) {
      console.error('Erro ao criar novo artigo:', err);
      addToast({
        type: 'error',
        title: 'Erro ao criar artigo no Firestore',
        description: err?.message || 'Verifique sua conexão.'
      });
    }
  };

  const handleSelectArticle = (art: KBArticle) => {
    setActiveArticleId(art.id);
    setCurrentKB(art);
    setSuggestions([
      'Revisar introdução e objetivos',
      'Atualizar procedimento de implantação',
      'Verificar checklist de validação'
    ]);
    setActiveTab('interview');
    setMobilePane('chat');
  };

  if (needsAuth) {
    return (
      <AuthScreen
        onLogin={handleLogin}
        isLoggingIn={isLoggingIn}
        error={authError}
      />
    );
  }

  return (
    <div className="bg-slate-50 text-slate-950 font-sans overflow-hidden h-screen flex flex-col">
      {/* Top Navigation Bar */}
      <header className="bg-white border-b border-slate-200 flex justify-between items-center w-full px-4 md:px-8 py-3 z-50 gap-3">
        <div className="flex items-center gap-4 md:gap-6 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="bg-[#1b365d] text-white p-1.5 rounded-lg flex-shrink-0">
              <BookOpen className="h-5 w-5 text-[#87a0cd]" />
            </div>
            <span className="font-display text-base md:text-lg font-bold text-[#002046] truncate">
              ITIL Knowledge Manager
            </span>
          </div>

          <nav className="flex items-center gap-1 md:gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('dashboard')}
              className={`font-display text-xs md:text-sm font-semibold py-1.5 px-2.5 rounded transition-all cursor-pointer ${
                activeTab === 'dashboard'
                  ? 'text-[#002046] bg-slate-100'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Dashboard
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('interview')}
              className={`font-display text-xs md:text-sm font-semibold py-1.5 px-2.5 rounded transition-all cursor-pointer ${
                activeTab === 'interview'
                  ? 'text-[#002046] bg-slate-100'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Documentos
            </button>
          </nav>
        </div>

        <div className="flex items-center gap-2 md:gap-3 flex-shrink-0 relative">
          {!token && (
            <button
              type="button"
              onClick={handleReconnectWorkspace}
              title="Reautorizar Google Drive, Sheets e Calendar"
              className="hidden sm:inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1.5 rounded-lg bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100 transition-colors cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Reconectar Workspace</span>
            </button>
          )}

          <button
            type="button"
            title="Notificações de Sincronização"
            onClick={() => {
              setShowNotifications((prev) => !prev);
              setUnreadNotifications(0);
            }}
            className="relative p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-full transition-all cursor-pointer"
          >
            <Bell className="h-4.5 w-4.5" />
            {unreadNotifications > 0 && (
              <span className="absolute -top-0.5 -right-0.5 bg-emerald-600 text-white text-[9px] font-bold px-1 rounded-full min-w-[16px] h-4 flex items-center justify-center tabular-nums">
                {unreadNotifications > 9 ? '9+' : unreadNotifications}
              </span>
            )}
          </button>

          <button
            type="button"
            title="Configurações de IA e Integrações"
            onClick={() => setShowExternalAiModal(true)}
            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-full transition-all cursor-pointer"
          >
            <Settings className="h-4.5 w-4.5" />
          </button>

          <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-slate-200">
            <div className="h-8 w-8 rounded-full bg-slate-200 overflow-hidden flex-shrink-0">
              {user?.photoURL ? (
                <img referrerPolicy="no-referrer" src={user.photoURL} alt="Avatar" className="w-full h-full object-cover" />
              ) : (
                <div className="h-full w-full bg-[#1b365d] text-white flex items-center justify-center font-bold text-xs">
                  {user?.displayName ? user.displayName.slice(0, 1) : 'U'}
                </div>
              )}
            </div>
            <span className="hidden lg:block text-xs font-bold text-slate-700 truncate max-w-[130px]">
              {user?.displayName || 'Técnico de TI'}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setShowExternalAiModal(true)}
            className={`hidden md:flex text-xs font-bold px-3 py-2 rounded-lg transition-all items-center gap-1.5 cursor-pointer border ${
              useExternalAi
                ? 'bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            <PlugZap className={`h-3.5 w-3.5 ${useExternalAi ? 'text-emerald-600' : 'text-slate-500'}`} />
            <span>{useExternalAi ? 'IA Externa Ativa' : 'Conectar Outra IA'}</span>
          </button>

          <button
            type="button"
            onClick={handleNewDocument}
            className="bg-[#1b365d] text-white text-xs font-bold px-3 py-2 rounded-lg hover:bg-blue-900 transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Novo Documento</span>
          </button>

          {/* Notifications Popover */}
          {showNotifications && (
            <div className="absolute right-0 top-12 w-80 bg-white rounded-xl shadow-xl border border-slate-200 z-[900] overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between bg-slate-50">
                <span className="text-xs font-bold text-[#002046]">Eventos Recentes</span>
                <button
                  type="button"
                  onClick={() => setShowNotifications(false)}
                  className="text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                {syncLogs.length === 0 ? (
                  <p className="p-4 text-xs text-slate-400 text-center">
                    Nenhum evento de sincronização registrado ainda.
                  </p>
                ) : (
                  syncLogs.slice(0, 8).map((log) => (
                    <div key={log.id} className="p-3 flex gap-2.5 text-xs">
                      {log.status === 'success' ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-500 flex-shrink-0 mt-0.5" />
                      ) : (
                        <AlertCircle className="h-4 w-4 text-rose-500 flex-shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex justify-between gap-2">
                          <span className="font-bold text-slate-800 capitalize">Google {log.type}</span>
                          <span className="text-[10px] text-slate-400 font-mono tabular-nums">{log.timestamp}</span>
                        </div>
                        <p className="text-[11px] text-slate-600 break-words mt-0.5">{log.description}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </header>

      {/* Mobile Interview Pane Switcher */}
      {activeTab === 'interview' && (
        <div className="lg:hidden flex border-b border-slate-200 bg-white">
          <button
            type="button"
            onClick={() => setMobilePane('chat')}
            className={`flex-1 py-2 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
              mobilePane === 'chat'
                ? 'text-[#1b365d] border-b-2 border-[#1b365d] bg-slate-50'
                : 'text-slate-500'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>Assistente IA</span>
          </button>
          <button
            type="button"
            onClick={() => setMobilePane('preview')}
            className={`flex-1 py-2 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
              mobilePane === 'preview'
                ? 'text-[#1b365d] border-b-2 border-[#1b365d] bg-slate-50'
                : 'text-slate-500'
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            <span>Visualização</span>
          </button>
        </div>
      )}

      {/* Main Container Workspace */}
      <div className="flex flex-1 overflow-hidden">
        <Sidebar
          currentStep={currentStep}
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          onLogout={handleLogoutClick}
          userEmail={user?.email || undefined}
          onDownloadLocal={(fmt) => downloadFileLocally(currentKB, fmt)}
          hasArticleData={!!currentKB.title}
        />

        {activeTab === 'dashboard' ? (
          <Dashboard
            syncLogs={syncLogs}
            articles={articles}
            userDisplayName={user?.displayName || undefined}
            onNewDocument={handleNewDocument}
            onSelectArticle={handleSelectArticle}
            onDeleteArticle={handleDeleteArticle}
            onReconnectWorkspace={handleReconnectWorkspace}
            connectionStatus={{
              drive: !!token,
              sheets: !!token,
              calendar: !!token
            }}
          />
        ) : (
          <main className="flex-1 flex overflow-hidden bg-slate-50">
            <div className={`${mobilePane === 'chat' ? 'flex' : 'hidden'} lg:flex flex-1 min-w-0 h-full`}>
              <ChatSection
                messages={messages}
                onSendMessage={handleSendMessage}
                isLoading={isLoadingChat}
                suggestions={suggestions}
                onNotify={addToast}
                isLocked={currentKB.status === 'Published'}
                onReopenDraft={handleReopenDraft}
              />
            </div>

            <div className={`${mobilePane === 'preview' ? 'flex' : 'hidden'} lg:flex w-full lg:w-auto h-full`}>
              <PreviewSection
                article={currentKB}
                onPublish={handlePublishDocument}
                isPublishing={isPublishing}
                onUpdateArticle={handleUpdateArticle}
                onReopenDraft={handleReopenDraft}
                hasWorkspaceToken={!!token}
                onReconnectWorkspace={handleReconnectWorkspace}
                syncStatus={{
                  driveUrl: currentKB.syncDriveId,
                  sheetUrl: currentKB.syncSheetUrl,
                  calendarUrl: currentKB.syncCalendarEventId
                }}
              />
            </div>
          </main>
        )}
      </div>

      {/* Modal de Configurações & Conexão com Outra IA */}
      {showExternalAiModal && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-[999] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/80">
              <div className="flex items-center gap-3">
                <div className="bg-[#1b365d] text-white p-2 rounded-xl">
                  <Network className="h-6 w-6 text-[#87a0cd]" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#002046] tracking-tight">
                    Configurações de IA e Integrações
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Gerencie a conexão Google Workspace e parâmetros de IA externa (retidos apenas em memória).
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowExternalAiModal(false)}
                className="p-1.5 rounded-full hover:bg-slate-200 text-slate-400 hover:text-slate-600 transition-all cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Google Workspace Session Status */}
              <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h4 className="text-xs font-bold text-[#002046] uppercase tracking-wide">
                    Autorização Google Workspace
                  </h4>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {token
                      ? 'Token OAuth em memória ativo para Drive privado, Sheets e Calendar.'
                      : 'Token OAuth ausente após recarregamento da página. Reconecte para exportar.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleReconnectWorkspace}
                  className="inline-flex items-center gap-1.5 bg-white border border-slate-300 hover:bg-slate-100 text-[#002046] px-3 py-2 rounded-lg text-xs font-bold cursor-pointer flex-shrink-0"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>{token ? 'Renovar Token' : 'Conectar Workspace'}</span>
                </button>
              </div>

              {/* Step 1: Request Credentials via External Template API */}
              <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 space-y-4">
                <div className="flex items-center gap-2">
                  <span className="flex items-center justify-center bg-[#1b365d] text-white text-[10px] font-bold h-5 w-5 rounded-full">
                    1
                  </span>
                  <h4 className="text-xs font-bold text-[#002046] uppercase tracking-wide">
                    Executar Template Externo (HTTPS Obrigatório)
                  </h4>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide block mb-1">
                      URL do Template Externo (Opcional se EXTERNAL_TEMPLATE_URL estiver no servidor)
                    </label>
                    <input
                      type="url"
                      placeholder="https://..."
                      value={templateCustomUrl}
                      onChange={(e) => setTemplateCustomUrl(e.target.value)}
                      className="w-full text-xs px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#1b365d] bg-white text-slate-800 placeholder-slate-400"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide block mb-1">
                      Chave de API Externa (X-Api-Key / Bearer)
                    </label>
                    <input
                      type="password"
                      placeholder="Insira a chave de API se não configurada no servidor"
                      value={userExternalApiKey}
                      onChange={(e) => setUserExternalApiKey(e.target.value)}
                      className="w-full text-xs px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#1b365d] bg-white text-slate-800 placeholder-slate-400"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide block mb-1">
                      Texto da Solicitação
                    </label>
                    <textarea
                      rows={2}
                      value={solicitacao}
                      onChange={(e) => setSolicitacao(e.target.value)}
                      className="w-full text-xs px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#1b365d] bg-white text-slate-800"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={handleExecuteTemplate}
                    disabled={isRequestingTemplate}
                    className="w-full bg-[#1b365d] text-white text-xs font-bold py-2 px-4 rounded-lg hover:bg-blue-900 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {isRequestingTemplate ? (
                      <>
                        <div className="h-3 w-3 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>Solicitando via proxy seguro...</span>
                      </>
                    ) : (
                      <>
                        <PlugZap className="h-4 w-4" />
                        <span>Executar Template Externo</span>
                      </>
                    )}
                  </button>
                </div>

                {templateError && (
                  <div className="bg-rose-50 text-rose-800 border border-rose-200 p-3 rounded-lg text-xs flex items-start gap-2 mt-2">
                    <AlertCircle className="h-4 w-4 text-rose-600 mt-0.5 flex-shrink-0" />
                    <span>{templateError}</span>
                  </div>
                )}

                {templateResponse !== null && (
                  <div className="bg-emerald-50 text-emerald-900 border border-emerald-200 p-3 rounded-lg text-xs space-y-2 mt-2">
                    <div className="flex items-center gap-2">
                      <Check className="h-4 w-4 text-emerald-600" />
                      <span className="font-bold">Template Executado com Sucesso</span>
                    </div>
                    <pre className="text-[11px] text-slate-700 leading-relaxed font-mono bg-white p-2 rounded border border-emerald-100 max-h-32 overflow-y-auto whitespace-pre-wrap">
                      {JSON.stringify(templateResponse, null, 2)}
                    </pre>
                  </div>
                )}
              </div>

              {/* Step 2: Manage Active Connection */}
              <div className="bg-white rounded-xl p-4 border border-slate-200 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="flex items-center justify-center bg-[#1b365d] text-white text-[10px] font-bold h-5 w-5 rounded-full">
                      2
                    </span>
                    <h4 className="text-xs font-bold text-[#002046] uppercase tracking-wide">
                      Roteamento para IA Externa
                    </h4>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-slate-600">Roteamento Ativo</span>
                    <button
                      type="button"
                      onClick={() => {
                        if (!useExternalAi && !externalAiUrl.startsWith('https://')) {
                          addToast({
                            type: 'warning',
                            title: 'Endpoint HTTPS obrigatório',
                            description: 'Informe uma URL válida começando com https:// antes de ativar.'
                          });
                          return;
                        }
                        setUseExternalAi(!useExternalAi);
                      }}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none cursor-pointer ${
                        useExternalAi ? 'bg-emerald-600' : 'bg-slate-200'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                          useExternalAi ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide block mb-1">
                      Endpoint URL da IA Externa (apenas HTTPS público)
                    </label>
                    <div className="relative">
                      <Globe className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                      <input
                        type="url"
                        placeholder="https://seu-endpoint-seguro.exemplo.com/v1/chat"
                        value={externalAiUrl}
                        onChange={(e) => setExternalAiUrl(e.target.value)}
                        className="w-full text-xs pl-9 pr-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#1b365d] bg-white text-slate-800 placeholder-slate-400"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide block mb-1">
                      Chave de API / Bearer Token (retida apenas em memória)
                    </label>
                    <div className="relative">
                      <Key className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                      <input
                        type="password"
                        placeholder="Insira a chave de autenticação para a IA externa"
                        value={externalAiKey}
                        onChange={(e) => setExternalAiKey(e.target.value)}
                        className="w-full text-xs pl-9 pr-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#1b365d] bg-white text-slate-800 placeholder-slate-400"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-slate-100 bg-slate-50 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowExternalAiModal(false)}
                className="bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold py-2 px-4 rounded-lg border border-slate-200 transition-all cursor-pointer"
              >
                Fechar
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!externalAiUrl.trim().startsWith('https://')) {
                    addToast({
                      type: 'warning',
                      title: 'URL externa inválida',
                      description: 'Informe um endpoint HTTPS público válido antes de ativar.'
                    });
                    return;
                  }
                  setUseExternalAi(true);
                  setShowExternalAiModal(false);
                  addToast({
                    type: 'success',
                    title: 'IA Externa ativada',
                    description: 'As próximas mensagens serão encaminhadas via proxy seguro.'
                  });
                }}
                className="bg-[#1b365d] hover:bg-blue-900 text-white text-xs font-bold py-2 px-4 rounded-lg shadow-xs transition-all cursor-pointer"
              >
                Salvar e Ativar Conexão
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Non-blocking Toast Stack */}
      {toasts.length > 0 && (
        <div className="fixed bottom-4 right-4 z-[1000] flex flex-col gap-2 w-full max-w-sm pointer-events-none px-4 sm:px-0">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`pointer-events-auto p-3.5 rounded-xl shadow-lg border bg-white flex items-start gap-3 ${
                toast.type === 'success'
                  ? 'border-emerald-200'
                  : toast.type === 'error'
                  ? 'border-rose-200'
                  : toast.type === 'warning'
                  ? 'border-amber-200'
                  : 'border-blue-200'
              }`}
            >
              {toast.type === 'success' && <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600 flex-shrink-0 mt-0.5" />}
              {toast.type === 'error' && <AlertCircle className="h-4.5 w-4.5 text-rose-600 flex-shrink-0 mt-0.5" />}
              {toast.type === 'warning' && <AlertTriangle className="h-4.5 w-4.5 text-amber-600 flex-shrink-0 mt-0.5" />}
              {toast.type === 'info' && <Info className="h-4.5 w-4.5 text-blue-600 flex-shrink-0 mt-0.5" />}
              <div className="flex-1 min-w-0">
                <h5 className="text-xs font-bold text-slate-900">{toast.title}</h5>
                {toast.description && (
                  <p className="text-[11px] text-slate-600 mt-0.5 leading-snug break-words">{toast.description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                className="text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer flex-shrink-0"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
