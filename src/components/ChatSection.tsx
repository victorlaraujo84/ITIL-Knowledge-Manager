import React, { useState, useRef, useEffect } from 'react';
import {
  Send,
  Paperclip,
  Mic,
  MicOff,
  Sparkles,
  X,
  Brain,
  User,
  CornerDownLeft,
  Volume2,
  Lock,
  RotateCcw,
  FileText,
  Loader2
} from 'lucide-react';
import { Message, ToastMessage } from '../types';
import { renderMarkdownToHtml } from '../workspace';
import { getFirebaseIdToken } from '../firebase';

interface ChatSectionProps {
  messages: Message[];
  onSendMessage: (text: string, fileContent?: string, fileName?: string) => void;
  isLoading: boolean;
  suggestions: string[];
  onNotify?: (toast: Omit<ToastMessage, 'id'>) => void;
  isLocked?: boolean;
  onReopenDraft?: () => void;
}

const MAX_TEXT_FILE_SIZE_BYTES = 512 * 1024; // 512 KB for plain text/logs
const MAX_DOC_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB for Word & PDF
const MAX_FILE_CHARS = 50000;
const PLAIN_TEXT_EXTENSIONS = ['.txt', '.log', '.json', '.md', '.csv'];
const DOCUMENT_EXTENSIONS = ['.pdf', '.doc', '.docx'];
const ALL_ALLOWED_EXTENSIONS = [...PLAIN_TEXT_EXTENSIONS, ...DOCUMENT_EXTENSIONS];

export default function ChatSection({
  messages,
  onSendMessage,
  isLoading,
  suggestions,
  onNotify,
  isLocked = false,
  onReopenDraft
}: ChatSectionProps) {
  const [inputText, setInputText] = useState('');
  const [attachedFile, setAttachedFile] = useState<{ name: string; content: string; size: number } | null>(null);
  const [extractingFileName, setExtractingFileName] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);

  const chatEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // Ignore cleanup errors
        }
      }
    };
  }, []);

  const handleSend = () => {
    if (isLocked || isLoading || extractingFileName) return;
    if (!inputText.trim() && !attachedFile) return;

    if (isListening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors
      }
      setIsListening(false);
    }

    onSendMessage(
      inputText.trim(),
      attachedFile ? attachedFile.content : undefined,
      attachedFile ? attachedFile.name : undefined
    );

    setInputText('');
    setAttachedFile(null);
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleTriggerFilePicker = () => {
    if (isLocked || extractingFileName) return;
    fileInputRef.current?.click();
  };

  const handleDocumentExtraction = async (file: File) => {
    if (file.size > MAX_DOC_FILE_SIZE_BYTES) {
      onNotify?.({
        type: 'warning',
        title: 'Arquivo excede o limite de 5 MB',
        description: 'Envie documentos Word (.doc/.docx) ou PDF com até 5 MB.'
      });
      return;
    }

    setExtractingFileName(file.name);
    try {
      const idToken = await getFirebaseIdToken();
      if (!idToken) {
        throw new Error('Sessão expirada. Faça login novamente para enviar documentos.');
      }

      const response = await fetch('/api/extract-document', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'Content-Type': 'application/octet-stream',
          'X-File-Name': encodeURIComponent(file.name),
        },
        body: file,
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data?.error || `Erro HTTP ${response.status} ao extrair texto de "${file.name}".`);
      }

      if (data.truncated) {
        onNotify?.({
          type: 'info',
          title: 'Documento truncado para análise',
          description: `Foram extraídos os primeiros ${MAX_FILE_CHARS.toLocaleString('pt-BR')} caracteres de "${file.name}".`
        });
      }

      setAttachedFile({
        name: file.name,
        content: data.text,
        size: file.size,
      });
    } catch (err: any) {
      onNotify?.({
        type: 'error',
        title: 'Falha ao ler documento Word/PDF',
        description: err?.message || `Não foi possível processar "${file.name}".`
      });
    } finally {
      setExtractingFileName(null);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const lowerName = file.name.toLowerCase();
    const isDocument = DOCUMENT_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
    const isPlainText = PLAIN_TEXT_EXTENSIONS.some((ext) => lowerName.endsWith(ext));

    if (!isDocument && !isPlainText) {
      onNotify?.({
        type: 'warning',
        title: 'Formato de arquivo não suportado',
        description: `Selecione um arquivo ${ALL_ALLOWED_EXTENSIONS.join(', ')}.`
      });
      return;
    }

    if (isDocument) {
      void handleDocumentExtraction(file);
      return;
    }

    if (file.size > MAX_TEXT_FILE_SIZE_BYTES) {
      onNotify?.({
        type: 'warning',
        title: 'Arquivo de texto excede o limite de 512 KB',
        description: 'Reduza o tamanho do log ou cole apenas os trechos relevantes.'
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const rawContent = typeof reader.result === 'string' ? reader.result : '';
      if (!rawContent || rawContent.includes('\u0000')) {
        onNotify?.({
          type: 'error',
          title: 'Arquivo inválido ou binário',
          description: 'O arquivo selecionado não contém texto legível em UTF-8.'
        });
        return;
      }

      let processedContent = rawContent;
      if (rawContent.length > MAX_FILE_CHARS) {
        processedContent = rawContent.slice(0, MAX_FILE_CHARS);
        onNotify?.({
          type: 'info',
          title: 'Arquivo truncado para análise',
          description: `Foram carregados os primeiros ${MAX_FILE_CHARS.toLocaleString('pt-BR')} caracteres de "${file.name}".`
        });
      }

      setAttachedFile({
        name: file.name,
        content: processedContent,
        size: file.size
      });
    };

    reader.onerror = () => {
      onNotify?.({
        type: 'error',
        title: 'Falha ao ler o arquivo',
        description: `Não foi possível ler "${file.name}". Verifique as permissões do arquivo.`
      });
    };

    reader.readAsText(file, 'utf-8');
  };

  const handleToggleVoice = () => {
    if (isLocked) return;

    if (isListening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors
      }
      setIsListening(false);
      return;
    }

    const SpeechRecognitionClass =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognitionClass) {
      onNotify?.({
        type: 'warning',
        title: 'Ditado por voz indisponível',
        description: 'Seu navegador não suporta a Web Speech API. Utilize Chrome ou Edge atualizados.'
      });
      return;
    }

    try {
      const recognition = new SpeechRecognitionClass();
      recognition.lang = 'pt-BR';
      recognition.continuous = true;
      recognition.interimResults = false;

      recognition.onstart = () => {
        setIsListening(true);
      };

      recognition.onresult = (event: any) => {
        let transcriptChunk = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          if (event.results[i].isFinal) {
            transcriptChunk += event.results[i][0].transcript + ' ';
          }
        }
        const cleaned = transcriptChunk.trim();
        if (cleaned) {
          setInputText((prev) => (prev ? `${prev.trimEnd()} ${cleaned}` : cleaned));
        }
      };

      recognition.onerror = (event: any) => {
        setIsListening(false);
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          onNotify?.({
            type: 'error',
            title: 'Permissão de microfone negada',
            description: 'Autorize o acesso ao microfone nas configurações do navegador para ditar por voz.'
          });
        } else if (event.error === 'no-speech') {
          onNotify?.({
            type: 'info',
            title: 'Nenhuma fala detectada',
            description: 'Tente falar novamente próximo ao microfone.'
          });
        } else if (event.error !== 'aborted') {
          onNotify?.({
            type: 'error',
            title: 'Erro no reconhecimento de voz',
            description: `Detalhe: ${event.error}`
          });
        }
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setIsListening(false);
      onNotify?.({
        type: 'error',
        title: 'Falha ao iniciar o microfone',
        description: 'Verifique se outro aplicativo está utilizando o dispositivo de áudio.'
      });
    }
  };

  const handleSuggestionClick = (option: string) => {
    if (isLocked || isLoading || extractingFileName) return;
    onSendMessage(option);
  };

  return (
    <section className="flex-1 flex flex-col h-full border-r border-slate-200 relative bg-slate-50 font-sans min-w-0">
      <input
        ref={fileInputRef}
        type="file"
        accept=".txt,.log,.json,.md,.csv,.pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        onChange={handleFileChange}
        className="hidden"
      />

      {/* Voice recording banner */}
      {isListening && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-40 bg-[#1b365d] text-white px-4 py-2 rounded-full shadow-lg flex items-center gap-2.5 text-xs font-semibold border border-blue-400/30">
          <Volume2 className="h-4 w-4 text-emerald-400" />
          <span>Ouvindo microfone (pt-BR)... clique em "Parar Ditado" ao concluir</span>
          <button
            type="button"
            onClick={handleToggleVoice}
            className="ml-1 bg-white/15 hover:bg-white/25 px-2 py-0.5 rounded text-[10px] cursor-pointer"
          >
            Parar
          </button>
        </div>
      )}

      {/* Messages area */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {messages.map((msg) => {
          const isAI = msg.sender === 'ai';
          return (
            <div
              key={msg.id}
              className={`flex items-start gap-3 max-w-2xl ${isAI ? '' : 'ml-auto flex-row-reverse'}`}
            >
              <div
                className={`w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 shadow-xs ${
                  isAI ? 'bg-[#1b365d] text-white' : 'bg-blue-100 text-[#002046]'
                }`}
              >
                {isAI ? <Brain className="h-4.5 w-4.5 text-[#87a0cd]" /> : <User className="h-4.5 w-4.5" />}
              </div>
              <div className="space-y-1.5 min-w-0 flex-1">
                <div
                  className={`p-4 rounded-xl shadow-xs border ${
                    isAI
                      ? 'bg-white text-slate-800 border-slate-200 rounded-tl-none'
                      : 'bg-[#1b365d] text-white border-[#1b365d] rounded-tr-none'
                  }`}
                >
                  {isAI ? (
                    <div
                      className="text-sm space-y-1.5 leading-relaxed"
                      dangerouslySetInnerHTML={{ __html: renderMarkdownToHtml(msg.text) }}
                    />
                  ) : (
                    <p className="text-sm whitespace-pre-line leading-relaxed">{msg.text}</p>
                  )}

                  {msg.attachment && (
                    <div className="mt-3 px-3 py-2 bg-slate-100 border border-slate-200 text-slate-700 rounded-lg text-xs font-mono flex items-center gap-2">
                      <FileText className="h-3.5 w-3.5 text-[#1b365d] flex-shrink-0" />
                      <span className="font-semibold text-slate-900 truncate">{msg.attachment}</span>
                      <span className="text-[10px] text-slate-500 ml-auto flex-shrink-0">Anexado</span>
                    </div>
                  )}

                  {isAI && msg.options && msg.options.length > 0 && (
                    <div className="grid grid-cols-1 gap-2 mt-4">
                      {msg.options.map((opt, i) => (
                        <button
                          key={i}
                          type="button"
                          disabled={isLocked || isLoading}
                          onClick={() => handleSuggestionClick(opt)}
                          className="text-left text-xs p-2.5 border border-slate-200 rounded-lg hover:border-[#1b365d] hover:bg-blue-50/40 text-[#1b365d] font-semibold transition-all flex items-center gap-2 group cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <span className="w-1.5 h-1.5 bg-[#1b365d] rounded-full flex-shrink-0" />
                          <span>{opt}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <span className={`text-[10px] text-slate-400 tabular-nums block px-1 ${!isAI ? 'text-right' : ''}`}>
                  {msg.timestamp}
                </span>
              </div>
            </div>
          );
        })}

        {isLoading && (
          <div className="flex items-start gap-3 max-w-2xl">
            <div className="w-9 h-9 rounded-full bg-[#1b365d] text-white flex items-center justify-center flex-shrink-0">
              <Brain className="h-4.5 w-4.5 text-[#87a0cd]" />
            </div>
            <div className="bg-white px-4 py-3 rounded-xl border border-slate-200 shadow-xs flex gap-1.5 items-center">
              <div className="w-2 h-2 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
              <div className="w-2 h-2 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
              <div className="w-2 h-2 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
            </div>
          </div>
        )}
        <div ref={chatEndRef} />
      </div>

      {/* Suggestion Chips */}
      {!isLoading && !isLocked && suggestions && suggestions.length > 0 && (
        <div className="px-6 py-2 bg-slate-100/80 border-t border-slate-200 flex flex-wrap gap-2">
          {suggestions.map((sug, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => handleSuggestionClick(sug)}
              className="bg-white border border-slate-300 hover:border-[#1b365d] hover:bg-blue-50/40 text-slate-700 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all shadow-xs cursor-pointer"
            >
              {sug}
            </button>
          ))}
        </div>
      )}

      {/* Published lock banner */}
      {isLocked && (
        <div className="px-4 py-3 bg-amber-50 border-t border-amber-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-amber-900">
            <Lock className="h-4 w-4 text-amber-700 flex-shrink-0" />
            <span>
              Este artigo está <strong>Publicado</strong> e bloqueado contra alterações diretas.
            </span>
          </div>
          {onReopenDraft && (
            <button
              type="button"
              onClick={onReopenDraft}
              className="inline-flex items-center gap-1.5 bg-white border border-amber-300 hover:bg-amber-100 text-amber-900 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reabrir como Rascunho para Editar</span>
            </button>
          )}
        </div>
      )}

      {/* Chat input form */}
      <div className="p-4 bg-white border-t border-slate-200">
        <div className="max-w-4xl mx-auto flex flex-col gap-2">
          {extractingFileName && (
            <div className="flex items-center gap-2 bg-slate-100 border border-slate-200 rounded-lg px-3 py-1.5 text-xs text-slate-700 w-fit">
              <Loader2 className="h-3.5 w-3.5 text-[#1b365d] animate-spin" />
              <span>Extraindo conteúdo de <strong className="font-mono">{extractingFileName}</strong>...</span>
            </div>
          )}

          {attachedFile && !extractingFileName && (
            <div className="flex items-center gap-2 bg-blue-50 border border-blue-200 rounded-lg px-3 py-1.5 text-xs text-[#1b365d] w-fit">
              <Paperclip className="h-3.5 w-3.5 text-blue-600" />
              <span className="font-semibold font-mono">{attachedFile.name}</span>
              <span className="text-[10px] text-slate-500 tabular-nums">
                ({Math.max(1, Math.round(attachedFile.size / 1024))} KB)
              </span>
              <button
                type="button"
                onClick={() => setAttachedFile(null)}
                className="hover:text-rose-600 text-slate-400 p-0.5 ml-1 transition-colors cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div className="flex items-end gap-3">
            <div className="flex-1 relative">
              <textarea
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={handleKeyPress}
                disabled={isLocked}
                placeholder={
                  isLocked
                    ? 'Reabra o artigo como rascunho para enviar novas mensagens...'
                    : 'Descreva o procedimento, cole um rascunho ou anexe Word (.doc/.docx), PDF ou log...'
                }
                rows={2}
                className="w-full bg-slate-50 p-3 pr-10 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#1b365d] focus:bg-white transition-all text-sm resize-none font-sans disabled:opacity-60 disabled:cursor-not-allowed"
              />
              <button
                type="button"
                disabled={isLocked || !!extractingFileName}
                onClick={handleTriggerFilePicker}
                title="Anexar documento Word (.doc/.docx), PDF (.pdf) ou texto (.txt, .log, .json, .md, .csv)"
                className="absolute right-3 bottom-3 text-slate-400 hover:text-[#1b365d] p-1 rounded-md transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Paperclip className="h-5 w-5" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleSend}
              disabled={isLocked || isLoading || !!extractingFileName || (!inputText.trim() && !attachedFile)}
              className="bg-[#1b365d] text-white w-12 h-12 rounded-xl flex items-center justify-center hover:bg-blue-900 transition-all flex-shrink-0 disabled:opacity-50 disabled:cursor-not-allowed shadow-xs cursor-pointer"
            >
              <Send className="h-5 w-5" />
            </button>
          </div>

          <div className="flex justify-between items-center text-xs text-slate-500 px-1 mt-1">
            <div className="flex gap-4">
              <button
                type="button"
                disabled={isLocked}
                onClick={handleToggleVoice}
                className={`flex items-center gap-1.5 font-semibold transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  isListening ? 'text-rose-600' : 'hover:text-[#1b365d]'
                }`}
              >
                {isListening ? (
                  <>
                    <MicOff className="h-4 w-4 text-rose-600" />
                    <span>Parar Ditado</span>
                  </>
                ) : (
                  <>
                    <Mic className="h-4 w-4 text-[#1b365d]" />
                    <span>Ditado por Voz</span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={isLocked}
                onClick={() => setInputText('Analise as melhores práticas ITIL 4 para estruturar este artigo.')}
                className="hover:text-[#1b365d] flex items-center gap-1.5 font-semibold transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Sparkles className="h-4 w-4 text-[#10b981]" />
                <span>Sugestão ITIL 4</span>
              </button>
            </div>

            <span className="hidden md:flex items-center gap-1 text-[10px] text-slate-400">
              Word, PDF ou texto · Pressione <CornerDownLeft className="h-3 w-3 inline" /> para enviar
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
