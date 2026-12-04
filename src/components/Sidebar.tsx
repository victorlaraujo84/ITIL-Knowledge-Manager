import React from 'react';
import {
  Edit3,
  Database,
  CheckSquare,
  FileText,
  LogOut,
  BookOpen,
  LayoutDashboard
} from 'lucide-react';

interface SidebarProps {
  currentStep: 'Presentation' | 'Data Collection' | 'Validation' | 'Final Generation';
  activeTab: 'dashboard' | 'interview' | 'library' | 'reports';
  setActiveTab: (tab: 'dashboard' | 'interview' | 'library' | 'reports') => void;
  onLogout: () => void;
  userEmail?: string;
  onDownloadLocal: (format: 'pdf' | 'doc' | 'ppt') => void;
  hasArticleData: boolean;
}

export default function Sidebar({
  currentStep,
  activeTab,
  setActiveTab,
  onLogout,
  userEmail,
  onDownloadLocal,
  hasArticleData
}: SidebarProps) {
  const steps = [
    { id: 'Presentation', label: 'Apresentação', icon: Edit3 },
    { id: 'Data Collection', label: 'Coleta de Dados', icon: Database },
    { id: 'Validation', label: 'Validação', icon: CheckSquare },
    { id: 'Final Generation', label: 'Geração Final', icon: FileText },
  ];

  return (
    <aside className="hidden md:flex w-64 bg-slate-100 border-r border-slate-200 flex-col p-4 gap-4 select-none flex-shrink-0 font-sans">
      <div className="mb-2 px-2">
        <h2 className="font-display text-lg font-bold text-[#002046] flex items-center gap-2">
          <BookOpen className="h-5 w-5 text-[#1b365d]" />
          <span>Menu de Criação</span>
        </h2>
        <p className="text-xs text-slate-500">Progresso da Entrevista ITIL</p>
      </div>

      <nav className="space-y-1">
        <button
          type="button"
          onClick={() => setActiveTab('dashboard')}
          className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm font-medium transition-all cursor-pointer ${
            activeTab === 'dashboard'
              ? 'bg-[#1b365d] text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-200 hover:text-slate-900'
          }`}
        >
          <LayoutDashboard className="h-4 w-4" />
          <span>Painel Geral</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('interview')}
          className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm font-medium transition-all cursor-pointer ${
            activeTab === 'interview'
              ? 'bg-[#1b365d] text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-200 hover:text-slate-900'
          }`}
        >
          <Edit3 className="h-4 w-4" />
          <span>Editor Assistido</span>
        </button>
      </nav>

      {/* Progress Stepper */}
      <div className="mt-2 border-t border-slate-200 pt-4">
        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-2 px-2">
          Status do Artigo Atual
        </span>
        <div className="space-y-2">
          {steps.map((step) => {
            const Icon = step.icon;
            const isCompleted =
              (currentStep === 'Data Collection' && step.id === 'Presentation') ||
              (currentStep === 'Validation' && (step.id === 'Presentation' || step.id === 'Data Collection')) ||
              (currentStep === 'Final Generation' && step.id !== 'Final Generation');
            const isActive = currentStep === step.id;

            return (
              <div
                key={step.id}
                className={`flex items-center gap-3 px-4 py-2 rounded-lg text-xs font-semibold ${
                  isActive
                    ? 'bg-blue-100/80 text-blue-950 border border-blue-200'
                    : isCompleted
                    ? 'text-emerald-700 bg-emerald-50/50'
                    : 'text-slate-400 opacity-60'
                }`}
              >
                <Icon className={`h-4 w-4 ${isActive ? 'text-[#1b365d]' : isCompleted ? 'text-emerald-600' : ''}`} />
                <span>{step.label}</span>
                {isCompleted && (
                  <span className="ml-auto text-[9px] bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded uppercase">
                    OK
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-auto border-t border-slate-200 pt-4 space-y-2">
        <div className="px-3 py-1 text-[10px] text-slate-500 flex flex-col">
          <span className="truncate max-w-[200px] font-medium" title={userEmail}>
            {userEmail || 'Usuário Conectado'}
          </span>
          <span className="text-[10px] text-emerald-700 font-semibold">
            Persistido no Firestore
          </span>
        </div>

        {hasArticleData && (
          <div className="py-2 border-b border-slate-200">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5 px-2">
              Exportar Cópia Local
            </span>
            <div className="grid grid-cols-3 gap-1 px-1">
              <button
                type="button"
                onClick={() => onDownloadLocal('pdf')}
                className="text-[10px] bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 py-1.5 rounded text-center transition-all font-semibold cursor-pointer"
              >
                HTML/PDF
              </button>
              <button
                type="button"
                onClick={() => onDownloadLocal('doc')}
                className="text-[10px] bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 py-1.5 rounded text-center transition-all font-semibold cursor-pointer"
              >
                WORD
              </button>
              <button
                type="button"
                onClick={() => onDownloadLocal('ppt')}
                className="text-[10px] bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 py-1.5 rounded text-center transition-all font-semibold cursor-pointer"
              >
                SLIDES
              </button>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center gap-3 px-4 py-2 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 hover:text-rose-900 transition-all cursor-pointer"
        >
          <LogOut className="h-4 w-4" />
          <span>Sair da Conta</span>
        </button>
      </div>
    </aside>
  );
}
