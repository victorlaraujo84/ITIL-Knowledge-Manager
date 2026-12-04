import React, { useState } from 'react';
import {
  Plus,
  Clock,
  CloudCheck,
  BookOpen,
  Calendar,
  CheckCircle2,
  AlertCircle,
  FileText,
  Activity,
  ArrowRight,
  Search,
  X,
  Trash2,
  RefreshCw,
  AlertTriangle
} from 'lucide-react';
import { SyncLog, KBArticle } from '../types';

interface DashboardProps {
  syncLogs: SyncLog[];
  articles: KBArticle[];
  userDisplayName?: string;
  onNewDocument: () => void;
  onSelectArticle: (article: KBArticle) => void;
  onDeleteArticle: (articleId: string) => void;
  onReconnectWorkspace: () => void;
  connectionStatus: {
    drive: boolean;
    sheets: boolean;
    calendar: boolean;
  };
}

export default function Dashboard({
  syncLogs,
  articles,
  userDisplayName,
  onNewDocument,
  onSelectArticle,
  onDeleteArticle,
  onReconnectWorkspace,
  connectionStatus
}: DashboardProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [articlePendingDelete, setArticlePendingDelete] = useState<KBArticle | null>(null);

  const publishedCount = articles.filter((a) => a.status === 'Published').length;
  const draftCount = articles.filter((a) => a.status === 'Draft').length;
  const workspaceConnected = connectionStatus.drive && connectionStatus.sheets && connectionStatus.calendar;

  const filteredArticles = articles.filter((art) => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      art.title.toLowerCase().includes(q) ||
      art.id.toLowerCase().includes(q) ||
      art.category.toLowerCase().includes(q)
    );
  });

  const confirmDelete = () => {
    if (!articlePendingDelete) return;
    onDeleteArticle(articlePendingDelete.id);
    setArticlePendingDelete(null);
  };

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50 p-6 md:p-8 font-sans">
      <div className="max-w-5xl mx-auto space-y-7">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <h1 className="text-2xl font-display font-bold text-[#002046]">
              Olá, {userDisplayName || 'Profissional de TI'}
            </h1>
            <p className="text-sm text-slate-500">
              Painel central do ITIL Knowledge Manager com persistência em nuvem no Cloud Firestore.
            </p>
          </div>
          <button
            type="button"
            onClick={onNewDocument}
            className="inline-flex items-center gap-2 bg-[#1b365d] text-white px-4 py-2.5 rounded-lg text-xs font-bold hover:bg-blue-900 transition-all shadow-xs cursor-pointer w-fit"
          >
            <Plus className="h-4 w-4" />
            <span>Novo Artigo Técnico</span>
          </button>
        </div>

        {/* Workspace reconnection notice when session restored from Firebase but OAuth token is absent */}
        {!workspaceConnected && (
          <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-amber-600 flex-shrink-0 mt-0.5" />
              <div>
                <h3 className="text-xs font-bold text-amber-950">
                  Google Workspace precisa ser reautorizado nesta aba
                </h3>
                <p className="text-xs text-amber-800 mt-0.5">
                  Seus artigos no Firestore estão disponíveis normalmente. Para exportar no Drive, Sheets ou Calendar, reconecte a autorização OAuth em memória.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onReconnectWorkspace}
              className="inline-flex items-center gap-1.5 bg-white border border-amber-300 hover:bg-amber-100 text-amber-950 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer flex-shrink-0"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Reconectar Google Workspace</span>
            </button>
          </div>
        )}

        {/* Integration Status Widgets */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 bg-white border border-slate-200 rounded-xl flex items-center gap-4 shadow-xs">
            <div
              className={`p-3 rounded-lg flex-shrink-0 ${
                connectionStatus.drive ? 'bg-blue-50 text-blue-600' : 'bg-slate-100 text-slate-400'
              }`}
            >
              <CloudCheck className="h-6 w-6" />
            </div>
            <div>
              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wide block">
                Google Drive
              </span>
              <span className="text-xs font-semibold text-slate-800">
                {connectionStatus.drive ? 'Conectado (Privado)' : 'Aguardando autorização'}
              </span>
              <span className="text-[10px] text-slate-400 block mt-0.5">
                Exportação privada de PDF, DOC e PPT
              </span>
            </div>
          </div>

          <div className="p-4 bg-white border border-slate-200 rounded-xl flex items-center gap-4 shadow-xs">
            <div
              className={`p-3 rounded-lg flex-shrink-0 ${
                connectionStatus.sheets ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-400'
              }`}
            >
              <BookOpen className="h-6 w-6" />
            </div>
            <div>
              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wide block">
                Google Sheets
              </span>
              <span className="text-xs font-semibold text-slate-800">
                {connectionStatus.sheets ? 'Conectado' : 'Aguardando autorização'}
              </span>
              <span className="text-[10px] text-slate-400 block mt-0.5">
                Planilha de controle e auditoria
              </span>
            </div>
          </div>

          <div className="p-4 bg-white border border-slate-200 rounded-xl flex items-center gap-4 shadow-xs">
            <div
              className={`p-3 rounded-lg flex-shrink-0 ${
                connectionStatus.calendar ? 'bg-amber-50 text-amber-600' : 'bg-slate-100 text-slate-400'
              }`}
            >
              <Calendar className="h-6 w-6" />
            </div>
            <div>
              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wide block">
                Google Calendar
              </span>
              <span className="text-xs font-semibold text-slate-800">
                {connectionStatus.calendar ? 'Conectado' : 'Aguardando autorização'}
              </span>
              <span className="text-[10px] text-slate-400 block mt-0.5">
                Agendamento de janelas de implantação
              </span>
            </div>
          </div>
        </div>

        {/* Metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-5 bg-[#1b365d] text-white rounded-xl shadow-xs">
            <span className="text-[10px] text-blue-200 font-bold uppercase tracking-wider block">
              Artigos Salvos
            </span>
            <span className="text-3xl font-display font-bold mt-1 block tabular-nums">
              {articles.length}
            </span>
            <span className="text-[10px] text-blue-200/80 block mt-1">
              Persistidos no Cloud Firestore
            </span>
          </div>

          <div className="p-5 bg-emerald-50 border border-emerald-200 text-emerald-950 rounded-xl shadow-xs">
            <span className="text-[10px] text-emerald-700 font-bold uppercase tracking-wider block">
              Publicados
            </span>
            <span className="text-3xl font-display font-bold text-emerald-900 mt-1 block tabular-nums">
              {publishedCount}
            </span>
            <span className="text-[10px] text-emerald-700/80 block mt-1">
              Prontos e sincronizados
            </span>
          </div>

          <div className="p-5 bg-white border border-slate-200 text-slate-800 rounded-xl shadow-xs">
            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">
              Rascunhos Ativos
            </span>
            <span className="text-3xl font-display font-bold text-slate-900 mt-1 block tabular-nums">
              {draftCount}
            </span>
            <span className="text-[10px] text-slate-500 block mt-1">
              Em elaboração assistida
            </span>
          </div>

          <div className="p-5 bg-white border border-slate-200 text-slate-800 rounded-xl shadow-xs">
            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">
              Logs de Integração
            </span>
            <span className="text-3xl font-display font-bold text-slate-900 mt-1 block tabular-nums">
              {syncLogs.length}
            </span>
            <span className="text-[10px] text-slate-500 block mt-1">
              Eventos registrados em nuvem
            </span>
          </div>
        </div>

        {/* Articles List & Sync Logs */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Articles List */}
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden flex flex-col">
            <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-50/50">
              <h3 className="font-display font-bold text-sm text-[#002046] flex items-center gap-2">
                <FileText className="h-4 w-4 text-[#10b981]" />
                <span>Artigos de Conhecimento</span>
              </h3>
              <div className="flex items-center gap-3">
                <div className="relative w-full sm:w-64">
                  <span className="absolute inset-y-0 left-0 flex items-center pl-2.5 pointer-events-none">
                    <Search className="h-3.5 w-3.5 text-slate-400" />
                  </span>
                  <input
                    type="text"
                    placeholder="Buscar por título, ID ou prática..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-8 pr-7 py-1.5 bg-white border border-slate-200 rounded-md text-xs focus:outline-none focus:ring-1 focus:ring-[#1b365d] focus:border-[#1b365d] placeholder-slate-400 text-slate-700"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute inset-y-0 right-0 flex items-center pr-2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
                <span className="text-xs text-slate-400 font-semibold flex-shrink-0 tabular-nums">
                  {filteredArticles.length} / {articles.length}
                </span>
              </div>
            </div>

            <div className="p-4 divide-y divide-slate-100 overflow-y-auto max-h-[380px] flex-1">
              {articles.length === 0 ? (
                <div className="text-center py-8 text-slate-400 space-y-2">
                  <FileText className="h-10 w-10 mx-auto text-slate-300" />
                  <p className="text-sm">Nenhum artigo salvo ainda.</p>
                  <button
                    type="button"
                    onClick={onNewDocument}
                    className="text-xs text-[#1b365d] font-bold hover:underline font-sans cursor-pointer"
                  >
                    Criar primeiro rascunho de artigo
                  </button>
                </div>
              ) : filteredArticles.length === 0 ? (
                <div className="text-center py-8 text-slate-400 space-y-2">
                  <Search className="h-10 w-10 mx-auto text-slate-300" />
                  <p className="text-xs">Nenhum artigo encontrado para "{searchQuery}".</p>
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="text-xs text-[#1b365d] font-bold hover:underline font-sans cursor-pointer"
                  >
                    Limpar pesquisa
                  </button>
                </div>
              ) : (
                filteredArticles.map((art) => (
                  <div
                    key={art.id}
                    onClick={() => onSelectArticle(art)}
                    className="py-3 flex items-center justify-between hover:bg-slate-50/80 px-2 rounded-lg cursor-pointer transition-colors group"
                  >
                    <div className="space-y-1 min-w-0 pr-4">
                      <h4 className="text-xs font-bold text-slate-800 group-hover:text-[#1b365d] transition-colors truncate">
                        {art.title}
                      </h4>
                      <p className="text-[11px] text-slate-500 truncate">
                        <span className="font-mono text-slate-400 tabular-nums">{art.id}</span>
                        {' · '}
                        <span className="font-medium text-slate-600">{art.category}</span>
                        {' · '}
                        <span>{art.owner}</span>
                        {' · '}
                        <span className="tabular-nums">{art.version}</span>
                      </p>
                    </div>

                    <div className="flex items-center gap-2.5 flex-shrink-0">
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase tracking-wider ${
                          art.status === 'Published'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                        }`}
                      >
                        {art.status === 'Published' ? 'Publicado' : 'Rascunho'}
                      </span>
                      <button
                        type="button"
                        title="Excluir artigo"
                        onClick={(e) => {
                          e.stopPropagation();
                          setArticlePendingDelete(art);
                        }}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                      <ArrowRight className="h-4 w-4 text-slate-300 group-hover:text-[#1b365d] group-hover:translate-x-0.5 transition-all" />
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Sync Logs */}
          <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden flex flex-col">
            <div className="p-5 border-b border-slate-200 flex items-center gap-2 bg-slate-50/50">
              <Activity className="h-4 w-4 text-[#10b981]" />
              <h3 className="font-display font-bold text-sm text-[#002046]">
                Histórico de Sincronização
              </h3>
            </div>

            <div className="p-4 overflow-y-auto max-h-[380px] flex-1 space-y-3">
              {syncLogs.length === 0 ? (
                <div className="text-center py-12 text-slate-400 space-y-1">
                  <Clock className="h-8 w-8 mx-auto text-slate-300" />
                  <p className="text-xs">Nenhum evento registrado ainda.</p>
                  <p className="text-[10px] text-slate-400">
                    Publique um artigo para registrar eventos do Drive, Sheets e Calendar.
                  </p>
                </div>
              ) : (
                syncLogs.map((log) => {
                  const isSuccess = log.status === 'success';
                  return (
                    <div
                      key={log.id}
                      className="p-3 bg-slate-50 border border-slate-100 rounded-lg flex gap-3 text-xs"
                    >
                      <div className="mt-0.5">
                        {isSuccess ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-500 flex-shrink-0" />
                        ) : (
                          <AlertCircle className="h-4 w-4 text-rose-500 flex-shrink-0" />
                        )}
                      </div>
                      <div className="space-y-0.5 flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-700 capitalize">
                            Google {log.type}
                          </span>
                          <span className="text-[10px] text-slate-400 flex-shrink-0 tabular-nums font-mono">
                            {log.timestamp}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 leading-relaxed break-words">
                          {log.description}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Inline Delete Confirmation Modal */}
      {articlePendingDelete && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-[999] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-rose-50 text-rose-600 flex-shrink-0">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-sm font-bold text-[#002046]">
                  Excluir artigo de conhecimento?
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  O artigo <strong>"{articlePendingDelete.title}"</strong> e todo o histórico de mensagens associado serão removidos permanentemente do Cloud Firestore.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setArticlePendingDelete(null)}
                className="px-4 py-2 text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-lg cursor-pointer"
              >
                Excluir Permanentemente
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
