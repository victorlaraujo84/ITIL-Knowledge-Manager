# Documentação de Ambiente — ITIL Knowledge Manager

Este documento registra a arquitetura, versões de stack, serviços Google integrados, variáveis de ambiente, regras de segurança e procedimentos operacionais do **ITIL Knowledge Manager**.

## 1. Stack e Versões

| Camada | Tecnologia / Pacote | Versão (`package.json`) |
| :--- | :--- | :--- |
| Linguagem | TypeScript | `~5.8.2` |
| Frontend | React / React DOM | `^19.0.1` |
| Bundler | Vite / `@vitejs/plugin-react` | `^6.2.3` / `^5.0.4` |
| Estilização | Tailwind CSS / `@tailwindcss/vite` | `^4.1.14` |
| Ícones | `lucide-react` | `^0.546.0` |
| Backend HTTP | Express | `^4.21.2` |
| SDK de IA | `@google/genai` | `^2.4.0` |
| Extração de Documentos | `mammoth` / `pdf-parse` / `word-extractor` | `^1.13.0` / `^2.4.5` / `^1.0.4` |
| Cliente HTTP | `axios` | `^1.18.1` |
| Firebase Client | `firebase` | `^12.15.0` |
| Runtime Dev / Build | `tsx` / `esbuild` | `^4.21.0` / `^0.25.0` |
| Lint de Regras | `eslint` / `@firebase/eslint-plugin-security-rules` | `^10.16.0` / `^0.0.2` |
| Node Types | `@types/node` | `^22.14.0` |

## 2. Serviços Google Utilizados

- **Firebase Authentication**: Autenticação federada com Google (`GoogleAuthProvider`), exigindo e-mail verificado (`email_verified == true`) e validação de tokens ID RS256 no servidor Express.
- **Cloud Firestore**: Banco de dados NoSQL em nuvem com instância nomeada configurada em `firebase-applet-config.json`, persistindo artigos, histórico de mensagens por artigo e logs de sincronização por usuário.
- **Gemini API (`@google/genai`)**: Geração de respostas estruturadas em JSON para o assistente ITIL 4 (modelo principal `gemini-4-hydrogen` com retentativa transitória para `gemini-3.1-flash-lite`).
- **Google Drive API v3 (Client-side OAuth)**: Criação da pasta privada `ITIL_Knowledge_Base` e exportação privada de documentos (PDF via Google Docs, DOC, PPT e HTML).
- **Google Sheets API v4 (Client-side OAuth)**: Registro de auditoria e metadados na planilha `Controle de Artigos ITIL`.
- **Google Calendar API v3 (Client-side OAuth)**: Agendamento de janelas de implantação no calendário primário do usuário.
- **Cloud Run**: Ambiente de hospedagem gerenciada do servidor Express + SPA compilada na porta `3000`.

## 3. Variáveis de Ambiente e Segredos

Nenhuma chave ou credencial deve ser versionada no código ou em arquivos Markdown. Utilize apenas injeção em tempo de execução (Secret Manager / AI Studio Secrets / `.env` local ignorado no Git):

- `GEMINI_API_KEY`: Chave de API do Google Gemini utilizada exclusivamente no backend (`server.ts`).
- `APP_URL`: URL pública da aplicação em execução.
- `EXTERNAL_AI_API_KEY`: Chave opcional de servidor para execução de templates de IA externa.
- `EXTERNAL_TEMPLATE_URL`: URL HTTPS opcional padrão para execução do template externo.

> **Segurança no Cliente**: Chaves informadas pelo usuário na interface de IA externa ficam armazenadas estritamente em memória de execução React e nunca são gravadas em `localStorage` ou `sessionStorage`. Tokens OAuth do Google Workspace também são mantidos exclusivamente em memória.

## 4. Resumo das Regras de Segurança do Firestore (`firestore.rules`)

As regras seguem `rules_version = '2'` com negação padrão global (`allow read, write: if false;` em `/{document=**}`):

- **Isolamento por Usuário e E-mail Verificado**: Todas as operações exigem `request.auth != null && request.auth.uid == userId && request.auth.token.email_verified == true` e correspondência explícita de `authorUid == request.auth.uid`.
- **Coleções Permitidas**:
  - `/users/{userId}/articles/{articleId}`: Validação estrita de chaves (`hasAll`/`hasOnly`), limites de tamanho de string/lista, enum de categorias ITIL 4 em português e timestamps de servidor (`request.time`).
  - **Transições de Estado (`update`)**:
    1. Edição de conteúdo permitida apenas quando `existing().status == 'Draft'` e `incoming().status == 'Draft'`.
    2. Publicação (`Draft -> Published`) restringe alteração aos campos `status`, links de sincronização e `updatedAt`.
    3. Reabertura (`Published -> Draft`) permite nova revisão alterando apenas `status`, `version` e `updatedAt`.
  - `/users/{userId}/articles/{articleId}/messages/{messageId}`: Validação de esquema de mensagem e *Master Gate* verificando existência e propriedade do documento pai (`articles/{articleId}`).
  - `/users/{userId}/syncLogs/{logId}`: Registro imutável (`create`, `get`, `list`, `delete`) de eventos de sincronização por usuário.

## 5. Comandos para Execução Local

```bash
# 1. Instalar dependências
npm install

# 2. Verificar tipos TypeScript
npm run lint

# 3. Validar regras de segurança do Firestore
npx eslint firestore.rules

# 4. Rodar servidor de desenvolvimento (porta 3000)
npm run dev
```

## 6. Passos para Implantação

1. Garantir que todas as variáveis de ambiente/segredos (`GEMINI_API_KEY`, `APP_URL`, e opcionais de IA externa) estejam configuradas no Secret Manager / ambiente de destino.
2. Validar e publicar as regras do Firestore (`firestore.rules`) para o projeto Firebase alvo.
3. Gerar o bundle de produção (frontend Vite em `dist/` + servidor Node em `dist/server.cjs`):
   ```bash
   npm run build
   ```
4. Iniciar a aplicação em modo produção (`NODE_ENV=production`) na porta `3000`:
   ```bash
   npm start
   ```

## 7. Decisões de Arquitetura

- **Autenticação em Duas Camadas no Backend**: Endpoints `/api/chat` e `/api/execute-external-template` validam assinatura RS256, audiência (`aud`), emissor (`iss`), expiração (`exp`) e `email_verified` do Firebase ID Token contra os certificados públicos x509 do Google antes de acionar qualquer provedor de IA.
- **Proteção contra SSRF no Proxy Externo**: Endpoints externos informados pelo usuário passam por validação `https:` obrigatória, bloqueio de credenciais embutidas, bloqueio de hostnames locais/internos, resolução DNS com rejeição de faixas IPv4/IPv6 privadas, loopback e link-local (`169.254.0.0/16`) e `maxRedirects: 0`.
- **Política Zero Mock / Zero Fallback Simulado**: Ausência de `GEMINI_API_KEY` ou erros transitórios (`429`, `503`) após retentativas retornam códigos HTTP reais e mensagens explícitas na interface, sem dados fictícios.
- **Sanitização contra XSS e Privacidade no Drive**: Todo texto renderizado via Markdown ou exportado em HTML/DOC/PPT passa por `escapeHtml` antes da injeção no DOM/Blob. Pastas e arquivos enviados ao Google Drive permanecem privados ao proprietário.
