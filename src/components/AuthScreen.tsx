import React from 'react';
import { BookOpen, ShieldAlert, KeyRound, Cloud } from 'lucide-react';

interface AuthScreenProps {
  onLogin: () => void;
  isLoggingIn: boolean;
  error?: string;
}

export default function AuthScreen({ onLogin, isLoggingIn, error }: AuthScreenProps) {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8 font-sans">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <div className="mx-auto h-16 w-16 bg-primary-container text-primary rounded-xl flex items-center justify-center shadow-sm">
          <BookOpen className="h-8 w-8 text-on-primary-container" />
        </div>
        <h2 className="mt-6 text-3xl font-display font-bold text-[#002046] tracking-tight">
          ITIL Knowledge Manager
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          Gerencie e automatize seus Artigos de Conhecimento ITIL v4 com Inteligência Artificial.
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-4 shadow-sm border border-slate-200 rounded-lg sm:px-10">
          <div className="space-y-6">
            <div>
              <h3 className="text-sm font-semibold text-slate-800 uppercase tracking-wider mb-3">
                Integrações Ativas na Sessão
              </h3>
              <div className="grid grid-cols-1 gap-3">
                <div className="flex items-center gap-3 p-3 bg-slate-50 border border-slate-200 rounded-md">
                  <div className="h-8 w-8 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center flex-shrink-0">
                    <Cloud className="h-4 w-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-semibold text-slate-800">Google Drive</h4>
                    <p className="text-[10px] text-slate-500">Salvar KBs automaticamente em formato PDF, DOC ou PPT.</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 p-3 bg-slate-50 border border-slate-200 rounded-md">
                  <div className="h-8 w-8 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center flex-shrink-0">
                    <BookOpen className="h-4 w-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-semibold text-slate-800">Google Sheets</h4>
                    <p className="text-[10px] text-slate-500">Log de auditoria e sincronização de status de KBs técnicos.</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 p-3 bg-slate-50 border border-slate-200 rounded-md">
                  <div className="h-8 w-8 bg-amber-100 text-amber-600 rounded-full flex items-center justify-center flex-shrink-0">
                    <KeyRound className="h-4 w-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-semibold text-slate-800">Google Calendar</h4>
                    <p className="text-[10px] text-slate-500">Agendamento de janelas de implantação de mudanças.</p>
                  </div>
                </div>
              </div>
            </div>

            {error && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-md flex items-start gap-2 text-xs">
                <ShieldAlert className="h-4 w-4 flex-shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="border-t border-slate-200 pt-6">
              <button
                id="gsi-login-button"
                onClick={onLogin}
                disabled={isLoggingIn}
                className="w-full flex justify-center items-center gap-3 px-4 py-2.5 border border-slate-300 rounded-md shadow-sm bg-white hover:bg-slate-50 text-slate-700 font-medium text-sm transition-all focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50"
              >
                {isLoggingIn ? (
                  <div className="flex items-center gap-2">
                    <svg className="animate-spin h-5 w-5 text-slate-500" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    <span>Conectando...</span>
                  </div>
                ) : (
                  <>
                    <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" className="h-5 w-5 block flex-shrink-0">
                      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"></path>
                      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"></path>
                      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"></path>
                      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"></path>
                    </svg>
                    <span>Conectar com Google Workspace</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
        <p className="mt-4 text-center text-xs text-slate-500">
          Suas informações e tokens são protegidos e retidos em memória apenas durante a navegação.
        </p>
      </div>
    </div>
  );
}
