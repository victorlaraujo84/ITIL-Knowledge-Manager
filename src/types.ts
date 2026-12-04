export type KBStatus = 'Draft' | 'Published';

export interface ITILCategoryOption {
  value: string;
  label: string;
  dotColor: string;
  description: string;
}

export const ITIL_CATEGORIES: ITILCategoryOption[] = [
  {
    value: 'PENDENTE',
    label: 'PENDENTE',
    dotColor: 'bg-slate-400',
    description: 'Aguardando classificação formal das práticas de serviço.',
  },
  {
    value: 'Gerenciamento de Incidentes',
    label: 'Gerenciamento de Incidentes',
    dotColor: 'bg-rose-500',
    description: 'Restaurar a operação normal do serviço o mais rápido possível e minimizar o impacto.',
  },
  {
    value: 'Gerenciamento de Problemas',
    label: 'Gerenciamento de Problemas',
    dotColor: 'bg-amber-500',
    description: 'Reduzir a probabilidade e o impacto de incidentes identificando causas reais e potenciais.',
  },
  {
    value: 'Gerenciamento de Mudanças',
    label: 'Gerenciamento de Mudanças',
    dotColor: 'bg-purple-500',
    description: 'Maximizar o número de mudanças de TI bem-sucedidas, garantindo avaliação de riscos.',
  },
  {
    value: 'Gerenciamento de Configuração',
    label: 'Gerenciamento de Configuração',
    dotColor: 'bg-blue-500',
    description: 'Garantir informações precisas sobre os ativos de serviços e itens de configuração (CIs).',
  },
  {
    value: 'Gerenciamento de Liberação',
    label: 'Gerenciamento de Liberação',
    dotColor: 'bg-emerald-500',
    description: 'Disponibilizar serviços e recursos novos ou modificados para uso de forma segura e controlada.',
  },
  {
    value: 'Central de Serviços',
    label: 'Central de Serviços',
    dotColor: 'bg-cyan-500',
    description: 'Ponto único de contato para capturar demandas, incidentes e solicitações de usuários.',
  },
  {
    value: 'Gerenciamento de Nível de Serviço',
    label: 'Gerenciamento de Nível de Serviço',
    dotColor: 'bg-indigo-500',
    description: 'Definir metas de desempenho e monitorar métricas alinhadas ao negócio (SLAs).',
  },
  {
    value: 'Melhoria Contínua',
    label: 'Melhoria Contínua',
    dotColor: 'bg-teal-500',
    description: 'Garantir evolução constante dos serviços de TI alinhados com os objetivos organizacionais.',
  },
];

export const VALID_ITIL_CATEGORY_VALUES = ITIL_CATEGORIES.map((c) => c.value);

export interface KBArticle {
  id: string;
  authorUid?: string;
  title: string;
  category: string;
  owner: string;
  version: string;
  audience: string[];
  scope: string;
  introduction: string;
  audienceScopeText: string;
  deploymentProcedure: string;
  status: KBStatus;
  logsAttached?: string;
  syncDriveId?: string;
  syncSheetUrl?: string;
  syncCalendarEventId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Message {
  id: string;
  authorUid?: string;
  articleId?: string;
  sender: 'ai' | 'user';
  text: string;
  timestamp: string;
  options?: string[];
  attachment?: string;
  createdAt?: unknown;
}

export interface SyncLog {
  id: string;
  authorUid?: string;
  type: 'drive' | 'sheet' | 'calendar';
  description: string;
  timestamp: string;
  status: 'success' | 'error';
  createdAt?: unknown;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  title: string;
  description?: string;
}

export interface UserSession {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  accessToken: string;
}
