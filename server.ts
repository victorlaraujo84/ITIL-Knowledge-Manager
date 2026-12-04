import express, { Request, Response, NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import dns from 'dns/promises';
import net from 'net';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import axios from 'axios';
import mammoth from 'mammoth';
import WordExtractor from 'word-extractor';
import { PDFParse } from 'pdf-parse';

// Load environment variables
dotenv.config();

const app = express();
app.use(express.json({ limit: '1mb' }));

const PORT = 3000;

// Load Firebase projectId for ID token verification
let firebaseProjectId = '';
try {
  const configPath = path.join(process.cwd(), 'firebase-applet-config.json');
  const rawConfig = fs.readFileSync(configPath, 'utf8');
  const parsedConfig = JSON.parse(rawConfig);
  firebaseProjectId = parsedConfig.projectId || '';
} catch (err) {
  console.warn('Aviso: Não foi possível carregar firebase-applet-config.json no servidor.', err);
}

// Cache Google public x509 certificates for Firebase Auth ID token verification
let cachedCerts: Record<string, string> = {};
let certsExpireAt = 0;

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (now < certsExpireAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }

  const resp = await axios.get<Record<string, string>>(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',
    { timeout: 5000 }
  );
  const cacheControlHeader = resp.headers['cache-control'];
  const cacheControl = Array.isArray(cacheControlHeader)
    ? cacheControlHeader.join(',')
    : String(cacheControlHeader || '');
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const maxAgeSec = maxAgeMatch ? parseInt(maxAgeMatch[1], 10) : 3600;

  cachedCerts = resp.data;
  certsExpireAt = now + maxAgeSec * 1000;
  return cachedCerts;
}

function decodeBase64Url(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4;
  const padded = pad ? normalized + '='.repeat(4 - pad) : normalized;
  return Buffer.from(padded, 'base64');
}

interface VerifiedFirebaseUser {
  uid: string;
  email?: string;
}

async function verifyFirebaseIdToken(token: string): Promise<VerifiedFirebaseUser> {
  if (!firebaseProjectId) {
    throw new Error('Configuração do projeto Firebase ausente no servidor.');
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Formato de token inválido.');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = JSON.parse(decodeBase64Url(headerB64).toString('utf8'));
  const payload = JSON.parse(decodeBase64Url(payloadB64).toString('utf8'));

  if (header.alg !== 'RS256' || typeof header.kid !== 'string') {
    throw new Error('Algoritmo ou identificador de chave do token inválido.');
  }

  const certs = await getFirebasePublicCerts();
  const cert = certs[header.kid];
  if (!cert) {
    throw new Error('Certificado de assinatura do token não encontrado.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  const signature = decodeBase64Url(signatureB64);
  const isValidSignature = verifier.verify(cert, signature);
  if (!isValidSignature) {
    throw new Error('Assinatura do token inválida.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Sessão expirada. Reconecte sua conta.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    throw new Error('Token com timestamp inválido.');
  }
  if (payload.aud !== firebaseProjectId) {
    throw new Error('Audiência do token incompatível.');
  }
  if (payload.iss !== `https://securetoken.google.com/${firebaseProjectId}`) {
    throw new Error('Emissor do token incompatível.');
  }
  if (typeof payload.sub !== 'string' || !payload.sub.trim()) {
    throw new Error('Identificador de usuário ausente no token.');
  }
  if (payload.email_verified !== true) {
    throw new Error('E-mail do usuário não verificado.');
  }

  return { uid: payload.sub, email: payload.email };
}

interface AuthenticatedRequest extends Request {
  user?: VerifiedFirebaseUser;
}

const requireFirebaseAuth = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Autenticação obrigatória. Faça login novamente.' });
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return res.status(401).json({ error: 'Token de autenticação vazio.' });
  }

  try {
    req.user = await verifyFirebaseIdToken(token);
    next();
  } catch (err: any) {
    return res.status(401).json({ error: err?.message || 'Sessão inválida ou expirada.' });
  }
};

// SSRF protection: validate HTTPS URL and block private/loopback/link-local IPs
function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((n) => parseInt(n, 10));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 0 && parts[2] === 0) return true; // 192.0.0.0/24
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15
  if (a >= 224) return true; // Multicast / reserved
  return false;
}

function isPrivateOrReservedIp(ip: string): boolean {
  const normalized = ip.toLowerCase();
  if (net.isIPv4(normalized)) {
    return isPrivateOrReservedIpv4(normalized);
  }
  if (net.isIPv6(normalized)) {
    if (normalized === '::1' || normalized === '::') return true;
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // ULA fc00::/7
    if (normalized.startsWith('fe8') || normalized.startsWith('fe9') || normalized.startsWith('fea') || normalized.startsWith('feb')) {
      return true; // fe80::/10 link-local
    }
    if (normalized.startsWith('::ffff:')) {
      const mappedV4 = normalized.slice('::ffff:'.length);
      if (net.isIPv4(mappedV4)) {
        return isPrivateOrReservedIpv4(mappedV4);
      }
    }
    return false;
  }
  return true;
}

async function validateExternalHttpsUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('URL externa inválida.');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Apenas endpoints HTTPS são permitidos para conexões externas.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Credenciais embutidas na URL não são permitidas.');
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    !hostname ||
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname === 'metadata.google.internal'
  ) {
    throw new Error('Endereços locais ou internos não são permitidos.');
  }

  if (net.isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new Error('Endereços IP privados ou reservados não são permitidos.');
    }
    return parsed;
  }

  const records = await dns.lookup(hostname, { all: true });
  if (!records || records.length === 0) {
    throw new Error('Não foi possível resolver o host externo informado.');
  }
  for (const record of records) {
    if (isPrivateOrReservedIp(record.address)) {
      throw new Error('O host informado aponta para uma rede interna não permitida.');
    }
  }

  return parsed;
}

// Initialize Google Gen AI client only when GEMINI_API_KEY is present
const getAIClient = (): GoogleGenAI | null => {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
};

// System prompt aligned strictly with UI ITIL 4 categories and structured JSON schema
const systemPrompt = `Você é o "Assistente de Conhecimento ITIL", um especialista sênior em gerenciamento de conhecimento ITIL V4 que ajuda o usuário a criar artigos de Base de Conhecimento (KB) estruturados, profissionais e de alta qualidade em português-br.
Seu objetivo é conduzir uma entrevista amigável, clara e direcionada para ajudar o usuário a preencher os detalhes do artigo.

O artigo possui a seguinte estrutura e campos:
- title: O título formal do artigo (ex: "Guia de Implantação de Patch de Segurança")
- category: A prática ITIL 4 exata do artigo. Você DEVE escolher estritamente um destes valores:
  "PENDENTE" | "Gerenciamento de Incidentes" | "Gerenciamento de Problemas" | "Gerenciamento de Mudanças" | "Gerenciamento de Configuração" | "Gerenciamento de Liberação" | "Central de Serviços" | "Gerenciamento de Nível de Serviço" | "Melhoria Contínua"
- owner: O proprietário ou time responsável (ex: "Operações de Rede" ou "Service Desk Nível 2")
- audience: Um array contendo o público-alvo (ex: ["Service Desk Nível 1", "NOC"])
- scope: O escopo técnico e de negócios resumido
- introduction: Seção 1: "Introdução & Objetivos" (Uma introdução técnica clara e objetivos para a melhoria ou correção)
- audienceScopeText: Seção 2: "Público-Alvo & Escopo" (Texto formal definindo o público e o alcance deste documento)
- deploymentProcedure: Seção 3: "Procedimento de Implantação" (Passo a passo técnico detalhado, comandos, checklist com "[ ]" e rollback)

Instruções importantes:
1. Conduza o usuário em fases/etapas. As etapas de progresso do ITIL Knowledge Manager são:
   - "Presentation" (Introdução do assistente, definição de título, categoria, proprietário)
   - "Data Collection" (Definição de Público-alvo, Escopo e conteúdo técnico)
   - "Validation" (Revisão das informações inseridas ou processamento de arquivos de log anexados)
   - "Final Generation" (Geração final do documento para exportação)

2. Se o usuário fornecer ou anexar um arquivo de log ou colar logs técnicos, analise-os cuidadosamente para extrair passos técnicos e preencher ou detalhar a seção "deploymentProcedure" e incluir um checklist de validação com itens "[ ]".

3. Suas respostas textuais devem ser elegantes, profissionais, em português do Brasil e alinhadas com as diretrizes do ITIL 4 de geração de valor para o cliente. Nunca invente informações técnicas não fornecidas pelo usuário ou pelos logs.

4. **Processamento de Artigos Completos Colados**: Se o usuário colar ou fornecer um artigo de conhecimento completo, rascunho estruturado ou texto longo com múltiplas seções, realize o parser automático do texto e preencha os campos do JSON:
   - Extraia o título principal do documento para o campo 'title'.
   - Mapeie a prática ITIL para um dos valores exatos permitidos em 'category'.
   - Mapeie o público-alvo para o array 'audience' e monte uma seção detalhada para 'audienceScopeText'.
   - Preencha 'introduction' estruturando sintomas, contexto e causa raiz com subtítulos (###) e listas.
   - Preencha 'deploymentProcedure' mantendo os itens de checklist com "[ ]" ou "[x]" e usando formatação Markdown limpa.

5. Você DEVE responder estritamente em formato JSON estruturado com o seguinte esquema:
{
  "text": "Sua resposta em texto ou instrução amigável e profissional para o usuário em pt-BR...",
  "options": ["Sugestão de resposta rápida 1", "Sugestão de resposta rápida 2", "Opção 3..."],
  "updatedFields": {
    "title": "...",
    "category": "...",
    "owner": "...",
    "audience": ["..."],
    "scope": "...",
    "introduction": "...",
    "audienceScopeText": "...",
    "deploymentProcedure": "..."
  },
  "nextStep": "Presentation" | "Data Collection" | "Validation" | "Final Generation"
}

Se você não tiver dados suficientes para preencher algum dos campos de "updatedFields", mantenha o valor anterior ou envie como uma string vazia (ou array vazio para audience). Não apague campos que já foram preenchidos anteriormente na conversa.`;

// Health check endpoints for infrastructure and testing
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.get('/healthz', (_req, res) => {
  res.json({ status: 'ok' });
});

function extractTextFromHtmlDocument(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<(br|\/p|\/div|\/h[1-6]|\/li|\/tr)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const MAX_EXTRACTED_CHARS = 50000;

// Endpoint to extract text from Word (.doc, .docx) and PDF (.pdf) files
app.post(
  '/api/extract-document',
  requireFirebaseAuth,
  express.raw({ type: 'application/octet-stream', limit: '6mb' }),
  async (req: AuthenticatedRequest, res) => {
    try {
      const rawFileName = req.headers['x-file-name'];
      const fileName = decodeURIComponent(
        Array.isArray(rawFileName) ? rawFileName[0] || '' : String(rawFileName || '')
      ).trim();

      if (!fileName) {
        return res.status(400).json({ error: 'Nome do arquivo ausente na requisição.' });
      }

      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        return res.status(400).json({ error: 'Conteúdo do arquivo vazio ou inválido.' });
      }

      const buffer = req.body as Buffer;
      if (buffer.length > 5 * 1024 * 1024) {
        return res.status(413).json({ error: 'O arquivo excede o limite máximo de 5 MB.' });
      }

      const lowerName = fileName.toLowerCase();
      let extractedText = '';

      if (lowerName.endsWith('.pdf')) {
        if (buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
          return res.status(400).json({ error: 'O arquivo enviado não possui cabeçalho PDF válido.' });
        }

        const parser = new PDFParse({ data: buffer });
        try {
          const pdfResult = await parser.getText();
          extractedText = (pdfResult?.text || '').trim();
        } finally {
          await parser.destroy().catch(() => {});
        }

        // Fallback to Gemini multimodal OCR when PDF contains scanned pages without selectable text
        if (!extractedText) {
          const ai = getAIClient();
          if (ai && buffer.length <= 4 * 1024 * 1024) {
            const ocrResp = await ai.models.generateContent({
              model: 'gemini-4-hydrogen',
              contents: {
                parts: [
                  {
                    inlineData: {
                      mimeType: 'application/pdf',
                      data: buffer.toString('base64'),
                    },
                  },
                  {
                    text: 'Extraia integralmente todo o texto, títulos, tabelas e listas deste documento PDF, mantendo a organização lógica sem inventar conteúdo.',
                  },
                ],
              },
            });
            extractedText = (ocrResp.text || '').trim();
          }
        }
      } else if (lowerName.endsWith('.docx')) {
        const result = await mammoth.extractRawText({ buffer });
        extractedText = (result?.value || '').trim();
      } else if (lowerName.endsWith('.doc')) {
        const headText = buffer.subarray(0, 512).toString('utf8').trimStart().toLowerCase();
        if (
          headText.startsWith('<!doctype') ||
          headText.startsWith('<html') ||
          headText.startsWith('<head') ||
          headText.startsWith('<?xml')
        ) {
          extractedText = extractTextFromHtmlDocument(buffer.toString('utf8'));
        } else {
          const extractor = new WordExtractor();
          const doc = await extractor.extract(buffer);
          const parts = [
            doc.getHeaders({ includeFooters: false }),
            doc.getBody(),
            doc.getFooters(),
          ]
            .map((p) => (p || '').trim())
            .filter(Boolean);
          extractedText = parts.join('\n\n').trim();
        }
      } else {
        return res.status(400).json({
          error: 'Formato não suportado para extração. Envie arquivos .pdf, .doc ou .docx.',
        });
      }

      const normalizedText = extractedText
        .replace(/\r\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();

      if (!normalizedText) {
        return res.status(422).json({
          error: `Não foi possível extrair texto legível de "${fileName}". Verifique se o arquivo não está protegido por senha ou vazio.`,
        });
      }

      const truncated = normalizedText.length > MAX_EXTRACTED_CHARS;
      const finalText = truncated
        ? normalizedText.slice(0, MAX_EXTRACTED_CHARS)
        : normalizedText;

      return res.json({
        fileName,
        text: finalText,
        truncated,
        originalLength: normalizedText.length,
      });
    } catch (err: any) {
      console.error('Erro ao extrair conteúdo do documento:', err);
      return res.status(422).json({
        error: `Falha ao processar o documento: ${err?.message || 'arquivo corrompido ou formato incompatível.'}`,
      });
    }
  }
);

// Endpoint to execute external AI templates (authenticated + SSRF-protected)
app.post('/api/execute-external-template', requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
  const { solicitacao, customApiKey, customUrl } = req.body || {};

  if (typeof solicitacao !== 'string' || !solicitacao.trim()) {
    return res.status(400).json({ error: 'A solicitação é obrigatória e deve ser um texto válido.' });
  }

  const apiKey =
    (typeof customApiKey === 'string' && customApiKey.trim()) ||
    process.env.EXTERNAL_AI_API_KEY?.trim();
  const rawTargetUrl =
    (typeof customUrl === 'string' && customUrl.trim()) ||
    process.env.EXTERNAL_TEMPLATE_URL?.trim();

  if (!rawTargetUrl) {
    return res.status(400).json({
      error: 'Endpoint do template externo não informado. Forneça uma URL HTTPS válida ou configure EXTERNAL_TEMPLATE_URL no servidor.',
    });
  }

  if (!apiKey) {
    return res.status(401).json({
      error: 'Chave de API externa não configurada. Forneça a chave no formulário ou configure EXTERNAL_AI_API_KEY no servidor.',
    });
  }

  let validatedUrl: URL;
  try {
    validatedUrl = await validateExternalHttpsUrl(rawTargetUrl);
  } catch (urlErr: any) {
    return res.status(400).json({ error: urlErr?.message || 'URL externa rejeitada pela política de segurança.' });
  }

  try {
    const response = await axios({
      method: 'post',
      url: validatedUrl.toString(),
      headers: {
        'X-Api-Key': apiKey,
        Authorization: `Bearer ${apiKey}`,
      },
      data: {
        inputs: {
          solicitacao: solicitacao.slice(0, 4000),
        },
      },
      timeout: 15000,
      maxRedirects: 0,
    });

    res.json(response.data);
  } catch (error: any) {
    console.error('Erro ao conectar com API de IA externa:', error.message);
    res.status(502).json({
      error: `Falha ao comunicar com o serviço externo de IA: ${error.message}`,
    });
  }
});

// API endpoint for chatbot (authenticated + real Gemini / validated external AI)
app.post('/api/chat', requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
  const { messages, currentKB, useExternalAi, externalAiUrl, externalAiKey } = req.body || {};
  try {
    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: 'Mensagens inválidas ou não fornecidas.' });
    }

    const sanitizedMessages = messages
      .filter((m: any) => m && typeof m.text === 'string' && (m.sender === 'ai' || m.sender === 'user'))
      .slice(-40);

    if (sanitizedMessages.length === 0) {
      return res.status(400).json({ error: 'Nenhuma mensagem válida encontrada na requisição.' });
    }

    // Direct proxy to external AI if activated (strictly SSRF-validated)
    if (useExternalAi === true) {
      if (typeof externalAiUrl !== 'string' || !externalAiUrl.trim()) {
        return res.status(400).json({ error: 'URL da IA externa não informada.' });
      }

      let validatedUrl: URL;
      try {
        validatedUrl = await validateExternalHttpsUrl(externalAiUrl);
      } catch (urlErr: any) {
        return res.status(400).json({ error: urlErr?.message || 'URL externa inválida.' });
      }

      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
        };
        if (typeof externalAiKey === 'string' && externalAiKey.trim()) {
          const cleanKey = externalAiKey.trim();
          headers['Authorization'] = `Bearer ${cleanKey}`;
          headers['X-Api-Key'] = cleanKey;
          headers['api-key'] = cleanKey;
        }

        const externalResponse = await axios.post(
          validatedUrl.toString(),
          {
            messages: sanitizedMessages,
            currentKB: currentKB || {},
            systemPrompt,
          },
          { headers, timeout: 15000, maxRedirects: 0 }
        );

        let textResult = '';
        if (externalResponse.data?.choices?.[0]?.message?.content) {
          textResult = externalResponse.data.choices[0].message.content;
        } else if (externalResponse.data?.text) {
          textResult = externalResponse.data.text;
        } else if (externalResponse.data?.response) {
          textResult = externalResponse.data.response;
        } else if (typeof externalResponse.data === 'string') {
          textResult = externalResponse.data;
        } else {
          textResult = JSON.stringify(externalResponse.data);
        }

        try {
          const parsed = JSON.parse(textResult);
          return res.json(parsed);
        } catch {
          return res.json({
            text: textResult,
            options: ['Continuar', 'Refinar artigo'],
            updatedFields: currentKB || {},
            nextStep: 'Data Collection',
          });
        }
      } catch (err: any) {
        console.error('Erro na IA externa conectada:', err.message);
        return res.status(502).json({
          error: `Erro na IA externa conectada: ${err.message}. Verifique a URL HTTPS e a chave fornecida.`,
        });
      }
    }

    // Require real Gemini API Key (never return simulated/mocked responses)
    const ai = getAIClient();
    if (!ai) {
      return res.status(503).json({
        error: 'A chave GEMINI_API_KEY não está configurada no servidor. Configure a variável de ambiente para utilizar o assistente de IA.',
      });
    }

    // Build model query contents
    const geminiMessages: any[] = [
      { role: 'user', parts: [{ text: systemPrompt }] },
      {
        role: 'model',
        parts: [
          {
            text: 'Entendido. Estou pronto para ajudar o usuário a preencher e refinar seu Artigo de Conhecimento ITIL, retornando sempre o JSON estruturado.',
          },
        ],
      },
      {
        role: 'user',
        parts: [
          {
            text: `Estado atual do artigo de conhecimento (KB) sendo editado:
${JSON.stringify(currentKB || {}, null, 2)}
Por favor, considere esse estado atual antes de processar as próximas mensagens do usuário.`,
          },
        ],
      },
    ];

    sanitizedMessages.forEach((msg: any) => {
      const role = msg.sender === 'ai' ? 'model' : 'user';
      geminiMessages.push({
        role,
        parts: [
          {
            text:
              msg.text +
              (msg.attachment ? `\n[Anexo de arquivo contendo o log: ${msg.attachment}]` : ''),
          },
        ],
      });
    });

    // Call Gemini 4 Hydrogen with automatic retries and fallback to gemini-3.1-flash-lite
    let response;
    let attempt = 0;
    const maxRetries = 3;
    let delay = 1000;
    let currentModel = 'gemini-4-hydrogen';

    while (true) {
      try {
        response = await ai.models.generateContent({
          model: currentModel,
          contents: geminiMessages,
          config: {
            responseMimeType: 'application/json',
          },
        });
        break;
      } catch (error: any) {
        attempt++;
        const errorMessage = error?.message || '';
        const isTransient =
          errorMessage.includes('503') ||
          errorMessage.includes('UNAVAILABLE') ||
          errorMessage.includes('high demand') ||
          errorMessage.includes('429') ||
          errorMessage.includes('RESOURCE_EXHAUSTED') ||
          error?.status === 503 ||
          error?.status === 429;

        if (isTransient && attempt < maxRetries) {
          if (currentModel === 'gemini-4-hydrogen') {
            console.warn(
              '[Gemini API] Alta demanda detectada. Tentando fallback temporário para gemini-3.1-flash-lite.'
            );
            currentModel = 'gemini-3.1-flash-lite';
          }
          await new Promise((resolve) => setTimeout(resolve, delay));
          delay *= 2;
          continue;
        }
        throw error;
      }
    }

    const contentText = response.text;
    if (!contentText) {
      return res.status(502).json({ error: 'A API de IA retornou uma resposta vazia. Tente novamente.' });
    }

    try {
      const parsed = JSON.parse(contentText);
      res.json(parsed);
    } catch {
      const match = contentText.match(/```json\s*([\s\S]*?)\s*```/) || contentText.match(/\{[\s\S]*\}/);
      if (match) {
        const extracted = JSON.parse(match[1] || match[0]);
        res.json(extracted);
      } else {
        res.json({
          text: contentText,
          options: ['Prosseguir', 'Tentar novamente'],
          updatedFields: currentKB || {},
          nextStep: 'Data Collection',
        });
      }
    }
  } catch (error: any) {
    console.error('Erro na API /api/chat:', error);

    const errorMessage = error?.message || '';
    const isQuota =
      errorMessage.includes('429') ||
      errorMessage.includes('RESOURCE_EXHAUSTED') ||
      error?.status === 429;
    const isUnavailable =
      errorMessage.includes('503') ||
      errorMessage.includes('UNAVAILABLE') ||
      errorMessage.includes('high demand') ||
      error?.status === 503;

    if (isQuota) {
      return res.status(429).json({
        error: 'Limite de cota da API de Inteligência Artificial atingido (429 RESOURCE_EXHAUSTED). Aguarde alguns instantes antes de tentar novamente.',
      });
    }

    if (isUnavailable) {
      return res.status(503).json({
        error: 'O serviço de Inteligência Artificial está temporariamente sobrecarregado (503). Tente novamente em alguns segundos.',
      });
    }

    res.status(500).json({ error: 'Erro ao processar sua requisição de IA no servidor.' });
  }
});

// Setup dev server with Vite or production build server
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
