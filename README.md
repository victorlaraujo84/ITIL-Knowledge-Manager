# ITIL Knowledge Manager

Plataforma assistida por Inteligência Artificial para criação, revisão, governança e publicação de Artigos de Conhecimento alinhados às práticas do ITIL 4, com persistência em nuvem no Cloud Firestore e integração privada com Google Workspace.

## Funcionalidades

- **Assistente de Entrevista ITIL 4**: Chat estruturado que conduz a coleta de dados, normaliza categorias ITIL e preenche automaticamente título, público-alvo, escopo, introdução e procedimento de implantação.
- **Upload Real de Documentos, Logs e Ditado por Voz**: Análise de documentos Word (`.doc`, `.docx`), PDF (`.pdf` até 5 MB) e arquivos de texto/logs (`.txt`, `.log`, `.json`, `.md`, `.csv` até 512 KB), além de ditado em português (`pt-BR`) via Web Speech API do navegador.
- **Visualização Ao Vivo & Checklist Interativo**: Acompanhamento de preenchimento de campos obrigatórios, seleção de prática ITIL 4, checklist interativo de validação e bloqueio seguro após publicação (com suporte a reabertura de revisão).
- **Persistência no Cloud Firestore**: Artigos, histórico de mensagens por artigo e logs de sincronização armazenados por usuário autenticado em tempo real.
- **Integração Privada com Google Workspace**:
  - **Google Drive**: Exportação privada em PDF (via conversão Google Docs), Word (`.doc`), Slides (`.ppt`) ou HTML na pasta `ITIL_Knowledge_Base` sem compartilhamento público.
  - **Google Sheets**: Registro automático de auditoria na planilha `Controle de Artigos ITIL`.
  - **Google Calendar**: Agendamento de janelas de implantação com base no escopo do artigo.
- **Proxy Seguro para IA Externa**: Roteamento opcional para endpoints HTTPS externos protegidos contra SSRF e autenticados via Firebase ID Token.

## Stack Tecnológica

- **Frontend**: React 19, TypeScript, Vite 6, Tailwind CSS v4, Lucide React
- **Backend**: Node.js, Express 4, `@google/genai` (Gemini API), Axios
- **Autenticação & Banco de Dados**: Firebase Authentication (Google OAuth), Cloud Firestore
- **Qualidade & Segurança**: ESLint + `@firebase/eslint-plugin-security-rules`, TypeScript (`tsc --noEmit`)

## Execução Local

1. Instale as dependências:
   ```bash
   npm install
   ```
2. Configure as variáveis de ambiente no runtime ou em um arquivo `.env` local (consulte `.env.example` e `AMBIENTE.md`).
3. Inicie o servidor de desenvolvimento (Express + Vite na porta 3000):
   ```bash
   npm run dev
   ```
4. Acesse `http://localhost:3000`.

## Verificação e Build de Produção

```bash
npm run lint
npm run build
npm start
```

## Licença

Este projeto é distribuído sob a licença MIT. Consulte o arquivo [LICENSE](./LICENSE).
