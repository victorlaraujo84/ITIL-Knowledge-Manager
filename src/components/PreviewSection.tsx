import React, { useState } from 'react';
import {
  Eye,
  CheckCircle,
  Edit3,
  Lock,
  FileEdit,
  Calendar,
  Cloud,
  ListPlus,
  BookOpen,
  X,
  Sparkles,
  Check,
  Search,
  Sliders,
  RotateCcw,
  RefreshCw
} from 'lucide-react';
import { KBArticle, ITIL_CATEGORIES } from '../types';
import { renderMarkdownToHtml } from '../workspace';

interface PreviewSectionProps {
  article: KBArticle;
  onPublish: (
    format: 'pdf' | 'doc' | 'ppt',
    syncOptions: { drive: boolean; sheet: boolean; calendar: boolean; calendarDate?: string; calendarTime?: string }
  ) => void;
  isPublishing: boolean;
  syncStatus: {
    driveUrl?: string;
    sheetUrl?: string;
    calendarUrl?: string;
  };
  onUpdateArticle?: (updated: KBArticle) => void;
  onReopenDraft?: () => void;
  hasWorkspaceToken?: boolean;
  onReconnectWorkspace?: () => void;
}

export default function PreviewSection({
  article,
  onPublish,
  isPublishing,
  syncStatus,
  onUpdateArticle,
  onReopenDraft,
  hasWorkspaceToken = true,
  onReconnectWorkspace
}: PreviewSectionProps) {
  const [showPublishModal, setShowPublishModal] = useState(false);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [categorySearch, setCategorySearch] = useState('');
  const [selectedFormat, setSelectedFormat] = useState<'pdf' | 'doc' | 'ppt'>('pdf');
  const [syncDrive, setSyncDrive] = useState(true);
  const [syncSheet, setSyncSheet] = useState(true);
  const [syncCalendar, setSyncCalendar] = useState(false);

  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const defaultDateStr = tomorrow.toISOString().split('T')[0];

  const [calendarDate, setCalendarDate] = useState(defaultDateStr);
  const [calendarTime, setCalendarTime] = useState('22:00');

  const isPublished = article.status === 'Published';

  const handlePublishClick = () => {
    onPublish(selectedFormat, {
      drive: syncDrive,
      sheet: syncSheet,
      calendar: syncCalendar,
      calendarDate,
      calendarTime
    });
    setShowPublishModal(false);
  };

  const parseChecklistItems = () => {
    if (!article.deploymentProcedure) return [];
    const lines = article.deploymentProcedure.split('\n');
    const items: Array<{ id: number; lineIndex: number; checked: boolean; text: string }> = [];
    let matchedCount = 0;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const match = line.match(/^(\s*(?:[-*]\s+)?\[)([ xX])(\]\s*(.*))$/);
      if (match) {
        items.push({
          id: matchedCount,
          lineIndex: i,
          checked: match[2].toLowerCase() === 'x',
          text: match[4].trim(),
        });
        matchedCount++;
      }
    }
    return items;
  };

  const handleToggleChecklistItem = (lineIndex: number) => {
    if (isPublished || !onUpdateArticle || !article.deploymentProcedure) return;
    const lines = article.deploymentProcedure.split('\n');
    const line = lines[lineIndex];
    const match = line.match(/^(\s*(?:[-*]\s+)?\[)([ xX])(\]\s*(.*))$/);
    if (match) {
      const currentVal = match[2];
      const newVal = currentVal === ' ' ? 'x' : ' ';
      lines[lineIndex] = `${match[1]}${newVal}${match[3]}`;

      onUpdateArticle({
        ...article,
        deploymentProcedure: lines.join('\n')
      });
    }
  };

  const checklistItems = parseChecklistItems();
  const totalItems = checklistItems.length;
  const completedItems = checklistItems.filter((item) => item.checked).length;
  const progressPercent = totalItems > 0 ? Math.round((completedItems / totalItems) * 100) : 0;

  const requiredFields = [
    {
      name: 'Título',
      completed: !!(article.title && article.title.trim() && article.title !== 'Novo Artigo de Conhecimento')
    },
    {
      name: 'Categoria',
      completed: !!(article.category && article.category.trim() && article.category !== 'PENDENTE')
    },
    {
      name: 'Proprietário',
      completed: !!(article.owner && article.owner.trim() && article.owner !== 'Não Definido')
    },
    {
      name: 'Público-Alvo',
      completed: !!(article.audience && article.audience.length > 0)
    },
    {
      name: 'Introdução & Objetivos',
      completed: !!(article.introduction && article.introduction.trim())
    },
    {
      name: 'Escopo do Público',
      completed: !!((article.audienceScopeText || article.scope) && (article.audienceScopeText || article.scope).trim())
    },
    {
      name: 'Procedimento & Validação',
      completed: !!(article.deploymentProcedure && article.deploymentProcedure.trim())
    }
  ];

  const completedFieldsCount = requiredFields.filter((f) => f.completed).length;
  const totalFieldsCount = requiredFields.length;
  const dataCompletionPercent = Math.round((completedFieldsCount / totalFieldsCount) * 100);
  const missingFields = requiredFields.filter((f) => !f.completed);

  return (
    <section className="w-full lg:w-[450px] bg-white h-full flex flex-col shadow-[-4px_0_12px_rgba(0,0,0,0.03)] relative overflow-hidden flex-shrink-0 font-sans">
      {/* Live Preview Header */}
      <div className="p-4 border-b border-slate-200 flex justify-between items-center bg-slate-50 select-none">
        <div className="flex items-center gap-2">
          <Eye className="h-5 w-5 text-[#1b365d]" />
          <h3 className="font-display font-bold text-xs uppercase tracking-wider text-[#002046]">
            Visualização Ao Vivo
          </h3>
        </div>
        <span
          className={`px-2.5 py-1 rounded-md text-[10px] font-bold tracking-wider uppercase tabular-nums border ${
            isPublished
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-amber-50 text-amber-800 border-amber-200'
          }`}
        >
          {isPublished ? `PUBLICADO · ${article.version}` : `RASCUNHO · ${article.version}`}
        </span>
      </div>

      {/* Published notice bar */}
      {isPublished && (
        <div className="bg-emerald-50/70 border-b border-emerald-200 px-4 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[11px] text-emerald-900 font-medium">
            <Lock className="h-3.5 w-3.5 text-emerald-700 flex-shrink-0" />
            <span>Documento publicado e protegido.</span>
          </div>
          {onReopenDraft && (
            <button
              type="button"
              onClick={onReopenDraft}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1b365d] bg-white border border-slate-300 hover:bg-slate-50 px-2.5 py-1 rounded-md transition-colors cursor-pointer flex-shrink-0"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reabrir Rascunho</span>
            </button>
          )}
        </div>
      )}

      {/* Progress of Data Collection */}
      <div className="bg-[#f8fafc] border-b border-slate-200 px-4 py-3 select-none flex flex-col gap-2">
        <div className="flex justify-between items-center">
          <div className="flex items-center gap-1.5">
            <ListPlus className="h-4 w-4 text-[#1b365d]" />
            <span className="text-[11px] font-bold text-[#002046] uppercase tracking-wider">
              Coleta de Dados (ITIL 4)
            </span>
          </div>
          <span className="text-[10px] font-mono font-bold text-slate-600 bg-slate-200/60 px-2 py-0.5 rounded tabular-nums">
            {completedFieldsCount}/{totalFieldsCount} campos ({dataCompletionPercent}%)
          </span>
        </div>

        <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
          <div
            className={`h-full transition-all duration-500 ease-out ${
              dataCompletionPercent < 40
                ? 'bg-amber-500'
                : dataCompletionPercent < 100
                ? 'bg-[#1b365d]'
                : 'bg-emerald-500'
            }`}
            style={{ width: `${dataCompletionPercent}%` }}
          />
        </div>

        <div className="flex justify-between items-center text-[10px] text-slate-500">
          <span>
            {missingFields.length > 0 ? (
              <span className="flex items-center gap-1.5">
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-amber-500" />
                Pendente: <strong className="text-slate-700">{missingFields[0].name}</strong>
              </span>
            ) : (
              <span className="flex items-center gap-1.5 text-emerald-700 font-medium">
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Artigo estruturado e pronto para publicação
              </span>
            )}
          </span>
          <div className="flex gap-1">
            {requiredFields.map((f, i) => (
              <span
                key={i}
                title={`${f.name}: ${f.completed ? 'Preenchido' : 'Pendente'}`}
                className={`w-1.5 h-1.5 rounded-full transition-all ${
                  f.completed ? 'bg-emerald-500' : 'bg-slate-300'
                }`}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Document content */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        <div className="border-b-2 border-[#1b365d] pb-4">
          <div className="flex justify-between items-start mb-2">
            <span className="font-mono text-[9px] text-[#002046] tracking-[0.2em] uppercase font-bold">
              Artigo de Conhecimento ITIL
            </span>
            <CheckCircle
              className={`h-5 w-5 ${
                dataCompletionPercent === 100
                  ? 'text-emerald-500 fill-emerald-500/20'
                  : 'text-slate-300'
              }`}
            />
          </div>
          <h1 className="font-display text-xl font-bold text-[#002046] leading-tight">
            {article.title || 'Novo Artigo de Conhecimento'}
          </h1>
        </div>

        {/* Metadata cards */}
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={isPublished}
            onClick={() => !isPublished && setShowCategoryModal(true)}
            className={`p-3 bg-slate-50 rounded-lg border border-slate-200 text-left flex flex-col justify-between select-none transition-all ${
              isPublished
                ? 'opacity-80 cursor-not-allowed'
                : 'hover:border-[#1b365d] hover:bg-white cursor-pointer group'
            }`}
          >
            <div className="flex justify-between items-center w-full mb-1">
              <span className="text-[10px] text-slate-500 font-semibold uppercase tracking-wide">
                Categoria ITIL
              </span>
              {isPublished ? (
                <Lock className="h-3 w-3 text-slate-400" />
              ) : (
                <span className="text-[9px] text-blue-800 opacity-0 group-hover:opacity-100 transition-opacity font-bold">
                  Alterar
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span
                className={`w-2 h-2 rounded-full flex-shrink-0 ${
                  ITIL_CATEGORIES.find((c) => c.value === (article.category || 'PENDENTE'))?.dotColor ||
                  'bg-slate-400'
                }`}
              />
              <span className="font-sans text-xs font-bold text-[#1b365d] truncate">
                {article.category || 'PENDENTE'}
              </span>
            </div>
          </button>

          <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
            <span className="text-[10px] text-slate-500 block mb-1 font-semibold uppercase tracking-wide">
              Proprietário
            </span>
            <span className="font-mono text-xs font-bold text-[#1b365d] block truncate">
              {article.owner || 'Não Definido'}
            </span>
          </div>
        </div>

        {/* Sections */}
        <div className="space-y-4">
          {/* Section 1: Introduction */}
          <div className="group relative p-4 border border-slate-200 rounded-xl hover:border-slate-300 transition-all bg-white">
            <div
              className={`absolute -left-3 top-4 w-6 h-6 bg-white border-2 rounded-full flex items-center justify-center shadow-xs ${
                article.introduction ? 'border-emerald-500 text-emerald-600' : 'border-slate-300 text-slate-400'
              }`}
            >
              {article.introduction ? (
                <span className="text-xs font-bold">✓</span>
              ) : (
                <Edit3 className="h-3 w-3" />
              )}
            </div>
            <div className="flex justify-between items-start gap-2 mb-2 pl-1">
              <h4 className="font-display text-sm font-bold text-[#002046]">
                1. Introdução & Objetivos
              </h4>
              <span className="bg-slate-100 text-[#1b365d] px-2 py-0.5 rounded text-[9px] font-bold uppercase truncate max-w-[140px]">
                {article.category && article.category !== 'PENDENTE' ? article.category : 'GERAL'}
              </span>
            </div>
            {article.introduction ? (
              <div
                className="text-xs text-slate-600 leading-relaxed pl-1 space-y-1.5 prose-sm"
                dangerouslySetInnerHTML={{ __html: renderMarkdownToHtml(article.introduction) }}
              />
            ) : (
              <p className="text-xs text-slate-400 italic leading-relaxed pl-1">
                Defina o título, objetivo e contexto técnico no assistente para preencher esta seção.
              </p>
            )}
          </div>

          {/* Section 2: Audience & Scope */}
          <div
            className={`group relative p-4 border rounded-xl transition-all bg-white ${
              article.audience.length > 0 || article.audienceScopeText || article.scope
                ? 'border-slate-200 hover:border-slate-300'
                : 'border-dashed border-slate-300'
            }`}
          >
            <div
              className={`absolute -left-3 top-4 w-6 h-6 rounded-full flex items-center justify-center shadow-xs ${
                article.audience.length > 0
                  ? 'bg-white border-2 border-emerald-500 text-emerald-600 font-bold text-xs'
                  : 'bg-slate-100 border-2 border-slate-300 text-slate-500'
              }`}
            >
              {article.audience.length > 0 ? '✓' : <Edit3 className="h-3 w-3" />}
            </div>
            <div className="pl-1">
              <h4 className="font-display text-sm font-bold text-[#002046] mb-2">
                2. Público-Alvo & Escopo
              </h4>
              {article.audience.length > 0 || article.audienceScopeText || article.scope ? (
                <div className="space-y-2">
                  {article.audience.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {article.audience.map((aud, i) => (
                        <span
                          key={i}
                          className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded text-[10px] font-semibold"
                        >
                          {aud}
                        </span>
                      ))}
                    </div>
                  )}
                  <div
                    className="text-xs text-slate-600 leading-relaxed space-y-1.5 prose-sm"
                    dangerouslySetInnerHTML={{
                      __html: renderMarkdownToHtml(article.audienceScopeText || article.scope)
                    }}
                  />
                </div>
              ) : (
                <p className="text-xs text-slate-400 italic leading-relaxed">
                  Aguardando definição das equipes impactadas e escopo operacional via chat.
                </p>
              )}
            </div>
          </div>

          {/* Section 3: Deployment Procedure */}
          <div
            className={`group relative p-4 border rounded-xl transition-all bg-white ${
              article.deploymentProcedure
                ? 'border-slate-200 hover:border-slate-300'
                : 'border-dashed border-slate-300 opacity-75'
            }`}
          >
            <div className="absolute -left-3 top-4 w-6 h-6 bg-slate-100 border border-slate-300 rounded-full flex items-center justify-center shadow-xs">
              {article.deploymentProcedure ? (
                <span className="text-xs font-bold text-emerald-600">✓</span>
              ) : (
                <Lock className="h-3 w-3 text-slate-400" />
              )}
            </div>
            <div className="pl-1">
              <h4 className="font-display text-sm font-bold text-[#002046] mb-2">
                3. Procedimento de Implantação
              </h4>
              {article.deploymentProcedure ? (
                <div className="space-y-4">
                  <div
                    className="text-xs text-slate-800 leading-relaxed bg-slate-50 border border-slate-200 p-4 rounded-xl space-y-1.5 max-h-[350px] overflow-y-auto prose-sm"
                    dangerouslySetInnerHTML={{ __html: renderMarkdownToHtml(article.deploymentProcedure) }}
                  />

                  {checklistItems.length > 0 && (
                    <div className="mt-4 p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                      <div className="flex justify-between items-center">
                        <div className="flex items-center gap-1.5">
                          <CheckCircle className="h-4 w-4 text-emerald-600" />
                          <h5 className="text-[11px] font-bold text-[#002046] uppercase tracking-wider">
                            Checklist de Validação
                          </h5>
                        </div>
                        <span className="text-[10px] font-mono font-bold text-slate-600 bg-slate-200/60 px-2 py-0.5 rounded tabular-nums">
                          {completedItems}/{totalItems} ({progressPercent}%)
                        </span>
                      </div>

                      <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-emerald-500 transition-all duration-300"
                          style={{ width: `${progressPercent}%` }}
                        />
                      </div>

                      <div className="space-y-2 pt-1 max-h-[250px] overflow-y-auto pr-1">
                        {checklistItems.map((item) => (
                          <div
                            key={item.id}
                            onClick={() => handleToggleChecklistItem(item.lineIndex)}
                            className={`flex items-start gap-2.5 p-2 bg-white border border-slate-200 rounded-lg transition-all select-none ${
                              isPublished
                                ? 'opacity-80 cursor-not-allowed'
                                : 'hover:border-slate-300 cursor-pointer group'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={item.checked}
                              disabled={isPublished}
                              readOnly
                              className="mt-0.5 rounded border-slate-300 text-[#1b365d] focus:ring-[#1b365d] h-3.5 w-3.5 accent-[#1b365d]"
                            />
                            <span
                              className={`text-xs leading-tight transition-colors ${
                                item.checked
                                  ? 'text-slate-400 line-through'
                                  : 'text-slate-700 group-hover:text-slate-900'
                              }`}
                            >
                              {item.text}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-[11px] text-slate-400 italic">
                  Aguardando preenchimento técnico ou análise de arquivos de log anexados no assistente.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Sync Status Banners */}
      {(syncStatus.driveUrl || syncStatus.sheetUrl || syncStatus.calendarUrl) && (
        <div className="px-6 py-2.5 bg-emerald-50 border-t border-emerald-200 space-y-1">
          <span className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider block">
            Publicações Ativas do Documento
          </span>
          <div className="flex flex-wrap gap-3">
            {syncStatus.driveUrl && (
              <a
                href={syncStatus.driveUrl}
                target="_blank"
                rel="noreferrer"
                className="text-[11px] text-emerald-700 underline flex items-center gap-1 hover:text-emerald-900 font-medium"
              >
                <Cloud className="h-3 w-3" /> Drive (Privado)
              </a>
            )}
            {syncStatus.sheetUrl && (
              <a
                href={syncStatus.sheetUrl}
                target="_blank"
                rel="noreferrer"
                className="text-[11px] text-emerald-700 underline flex items-center gap-1 hover:text-emerald-900 font-medium"
              >
                <BookOpen className="h-3 w-3" /> Sheets
              </a>
            )}
            {syncStatus.calendarUrl && (
              <a
                href={syncStatus.calendarUrl}
                target="_blank"
                rel="noreferrer"
                className="text-[11px] text-emerald-700 underline flex items-center gap-1 hover:text-emerald-900 font-medium"
              >
                <Calendar className="h-3 w-3" /> Calendar
              </a>
            )}
          </div>
        </div>
      )}

      {/* Action Buttons */}
      <div className="p-4 border-t border-slate-200 bg-slate-50 flex gap-2.5 select-none">
        {isPublished && onReopenDraft && (
          <button
            type="button"
            onClick={onReopenDraft}
            className="bg-white border border-slate-300 text-[#002046] px-3 py-2.5 rounded-lg text-xs font-bold hover:bg-slate-100 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Nova Revisão</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => setShowPublishModal(true)}
          disabled={isPublishing}
          className="flex-1 bg-[#1b365d] text-white px-4 py-2.5 rounded-lg text-xs font-bold hover:bg-blue-900 transition-all flex items-center justify-center gap-2 shadow-xs cursor-pointer disabled:opacity-50"
        >
          <Sparkles className="h-4 w-4 text-[#87a0cd]" />
          <span>
            {isPublishing
              ? 'Publicando...'
              : isPublished
              ? 'Exportar / Sincronizar Novamente'
              : 'Publicar KB'}
          </span>
        </button>
      </div>

      {/* Publishing Modal */}
      {showPublishModal && (
        <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-end justify-center">
          <div className="bg-white w-full rounded-t-2xl p-6 space-y-5 shadow-2xl border-t border-slate-200">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <FileEdit className="h-5 w-5 text-[#1b365d]" />
                <h3 className="font-display font-bold text-sm text-[#002046]">
                  Publicar e Exportar Artigo ITIL
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowPublishModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {!hasWorkspaceToken && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 space-y-2">
                <p className="font-semibold">
                  Token do Google Workspace ausente nesta sessão.
                </p>
                <p className="text-[11px] text-amber-800">
                  Reconecte sua conta Google para enviar arquivos para o Drive, Sheets e Calendar, ou desmarque as opções acima para baixar apenas localmente.
                </p>
                {onReconnectWorkspace && (
                  <button
                    type="button"
                    onClick={onReconnectWorkspace}
                    className="inline-flex items-center gap-1.5 bg-white border border-amber-300 hover:bg-amber-100 text-amber-900 px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Reconectar Google Workspace</span>
                  </button>
                )}
              </div>
            )}

            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700 block">
                Escolha o Formato do Arquivo
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['pdf', 'doc', 'ppt'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setSelectedFormat(fmt)}
                    className={`px-3 py-2 border rounded-lg text-xs font-bold text-center transition-all cursor-pointer ${
                      selectedFormat === fmt
                        ? 'bg-blue-50 border-[#1b365d] text-[#002046]'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {fmt === 'pdf' ? 'PDF/HTML' : fmt === 'doc' ? 'Word (DOC)' : 'Slides (PPT)'}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700 block">
                Opções de Sincronização Privada (Google Workspace)
              </label>

              <label className="flex items-start gap-3 p-2.5 border border-slate-100 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncDrive}
                  onChange={(e) => setSyncDrive(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#1b365d] focus:ring-[#1b365d]"
                />
                <div>
                  <span className="text-xs font-bold text-slate-800 block">
                    Exportar para Google Drive (Privado)
                  </span>
                  <span className="text-[10px] text-slate-500">
                    Salva o documento na pasta privada "ITIL_Knowledge_Base" do seu Drive.
                  </span>
                </div>
              </label>

              <label className="flex items-start gap-3 p-2.5 border border-slate-100 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncSheet}
                  onChange={(e) => setSyncSheet(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#1b365d] focus:ring-[#1b365d]"
                />
                <div>
                  <span className="text-xs font-bold text-slate-800 block">
                    Registrar na Planilha de Controle
                  </span>
                  <span className="text-[10px] text-slate-500">
                    Adiciona metadados do artigo na planilha "Controle de Artigos ITIL".
                  </span>
                </div>
              </label>

              <label className="flex items-start gap-3 p-2.5 border border-slate-100 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncCalendar}
                  onChange={(e) => setSyncCalendar(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#1b365d] focus:ring-[#1b365d]"
                />
                <div>
                  <span className="text-xs font-bold text-slate-800 block">
                    Agendar Janela no Google Calendar
                  </span>
                  <span className="text-[10px] text-slate-500">
                    Cria evento de implantação usando o escopo do artigo.
                  </span>
                </div>
              </label>
            </div>

            {syncCalendar && (
              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 border border-slate-200 rounded-lg">
                <div>
                  <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
                    Data da Janela
                  </label>
                  <input
                    type="date"
                    value={calendarDate}
                    onChange={(e) => setCalendarDate(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
                    Hora de Início (BRT)
                  </label>
                  <input
                    type="time"
                    value={calendarTime}
                    onChange={(e) => setCalendarTime(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={handlePublishClick}
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs py-3 rounded-xl transition-all shadow-sm cursor-pointer"
            >
              Confirmar Publicação & Sincronizar
            </button>
          </div>
        </div>
      )}

      {/* ITIL Category Selection Modal */}
      {showCategoryModal && (
        <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex flex-col justify-end">
          <div className="absolute inset-0 cursor-pointer" onClick={() => setShowCategoryModal(false)} />

          <div className="relative bg-white rounded-t-2xl shadow-2xl border-t border-slate-200 max-h-[85%] flex flex-col overflow-hidden z-10">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/80">
              <div>
                <h3 className="text-xs font-bold text-[#002046] uppercase tracking-wider flex items-center gap-1.5">
                  <Sliders className="h-4 w-4 text-[#1b365d]" />
                  Selecionar Prática ITIL 4
                </h3>
                <p className="text-[10px] text-slate-500 mt-0.5">
                  Categorize o artigo para alinhar com os processos de governança.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCategoryModal(false)}
                className="p-1 rounded-full hover:bg-slate-200 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-3 border-b border-slate-100 bg-white">
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Buscar prática ITIL..."
                  value={categorySearch}
                  onChange={(e) => setCategorySearch(e.target.value)}
                  className="w-full pl-8 pr-7 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-[#1b365d] focus:border-[#1b365d] text-slate-700 placeholder-slate-400"
                />
                {categorySearch && (
                  <button
                    type="button"
                    onClick={() => setCategorySearch('')}
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2 bg-slate-50/50">
              {ITIL_CATEGORIES.filter(
                (cat) =>
                  cat.label.toLowerCase().includes(categorySearch.toLowerCase()) ||
                  cat.description.toLowerCase().includes(categorySearch.toLowerCase())
              ).map((cat) => {
                const isSelected = (article.category || 'PENDENTE') === cat.value;
                return (
                  <div
                    key={cat.value}
                    onClick={() => {
                      if (onUpdateArticle) {
                        onUpdateArticle({
                          ...article,
                          category: cat.value
                        });
                      }
                      setShowCategoryModal(false);
                    }}
                    className={`p-3 rounded-xl border transition-all cursor-pointer flex items-start gap-3 select-none text-left bg-white ${
                      isSelected
                        ? 'border-[#1b365d] ring-1 ring-[#1b365d]/20 shadow-xs'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full mt-1.5 flex-shrink-0 ${cat.dotColor}`} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-[#002046]">{cat.label}</span>
                        {isSelected && (
                          <span className="bg-blue-50 text-[#1b365d] border border-blue-200 text-[9px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider">
                            Ativo
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-500 leading-normal mt-1">
                        {cat.description}
                      </p>
                    </div>
                    {isSelected ? (
                      <div className="p-1 rounded-full bg-emerald-50 text-emerald-600 border border-emerald-100 flex-shrink-0">
                        <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                      </div>
                    ) : (
                      <div className="w-5 h-5 rounded-full border border-slate-200 flex-shrink-0" />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
