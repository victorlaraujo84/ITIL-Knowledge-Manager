import { KBArticle } from './types';

export class WorkspaceTokenExpiredError extends Error {
  constructor(message = 'Token do Google Workspace expirado ou revogado.') {
    super(message);
    this.name = 'WorkspaceTokenExpiredError';
  }
}

export const escapeHtml = (raw: string): string => {
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

// Process inline markdown elements safely after escaping HTML characters
const processInlineMarkdown = (text: string): string => {
  let result = escapeHtml(text);

  // Render checked checkboxes: [x] or [X]
  result = result.replace(
    /\[[xX]\]/g,
    `<span style="display: inline-block; width: 14px; height: 14px; border: 1.5px solid #10b981; border-radius: 3px; margin-right: 6px; vertical-align: middle; background-color: #e6f4ea; text-align: center; line-height: 11px; color: #10b981; font-size: 10px; font-weight: bold; font-family: sans-serif;">✓</span>`
  );

  // Render empty checkboxes: [ ]
  result = result.replace(
    /\[\s*\]/g,
    `<span style="display: inline-block; width: 14px; height: 14px; border: 1.5px solid #64748b; border-radius: 3px; margin-right: 6px; vertical-align: middle; background-color: #ffffff; font-family: sans-serif;"></span>`
  );

  // Bold **text**
  result = result.replace(/\*\*(.*?)\*\*/g, '<strong style="color: #0f172a; font-weight: 700;">$1</strong>');

  // Italics *text*
  result = result.replace(/\*(.*?)\*/g, '<em style="color: #475569;">$1</em>');

  // Backticks for inline code `code`
  result = result.replace(
    /`(.*?)`/g,
    '<code style="font-family: monospace; background-color: #f1f5f9; color: #002046; padding: 2px 5px; border-radius: 4px; font-size: 12px; border: 1px solid #cbd5e1;">$1</code>'
  );

  return result;
};

// Render full markdown content to structured inline-styled HTML (XSS-safe)
export const renderMarkdownToHtml = (markdown: string): string => {
  if (!markdown) return '';

  const lines = markdown.split('\n');
  let inList = false;
  let inCodeBlock = false;
  let codeLines: string[] = [];
  const htmlLines: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();

    // Code Block Toggle
    if (trimmed.startsWith('```')) {
      if (inCodeBlock) {
        const codeContent = escapeHtml(codeLines.join('\n'));
        htmlLines.push(
          `<pre style="font-family: 'JetBrains Mono', 'Courier New', monospace; background-color: #0f172a; color: #38bdf8; padding: 12px 16px; border-radius: 6px; font-size: 12px; border: 1px solid #1e293b; overflow-x: auto; white-space: pre-wrap; margin: 8px 0; line-height: 1.5;">${codeContent}</pre>`
        );
        codeLines = [];
        inCodeBlock = false;
      } else {
        if (inList) {
          htmlLines.push('</ul>');
          inList = false;
        }
        inCodeBlock = true;
      }
      continue;
    }

    if (inCodeBlock) {
      codeLines.push(line);
      continue;
    }

    // Headers (# to ######)
    if (trimmed.startsWith('#')) {
      if (inList) {
        htmlLines.push('</ul>');
        inList = false;
      }
      const headerMatch = trimmed.match(/^(#+)\s+(.*)$/);
      if (headerMatch) {
        const level = Math.min(headerMatch[1].length, 6);
        const content = processInlineMarkdown(headerMatch[2]);
        let fontSize = '14px';
        let borderStyle = '';
        let color = '#002046';
        let marginY = '10px';

        if (level === 1) {
          fontSize = '20px';
          borderStyle = 'border-bottom: 2px solid #1b365d; padding-bottom: 5px;';
          color = '#1b365d';
          marginY = '18px';
        } else if (level === 2) {
          fontSize = '17px';
          borderStyle = 'border-bottom: 1.5px solid #1b365d; padding-bottom: 4px;';
          color = '#1b365d';
          marginY = '15px';
        } else if (level === 3) {
          fontSize = '15px';
          borderStyle = 'border-bottom: 1px solid #e2e8f0; padding-bottom: 3px;';
          color = '#1b365d';
          marginY = '12px';
        } else if (level === 4) {
          fontSize = '13.5px';
          color = '#002046';
          marginY = '10px';
        } else {
          fontSize = '12px';
          color = '#475569';
          marginY = '8px';
        }

        htmlLines.push(
          `<h${level} style="color: ${color}; font-size: ${fontSize}; font-weight: bold; margin-top: ${marginY}; margin-bottom: 6px; ${borderStyle} font-family: 'DM Sans', 'Arial', sans-serif;">${content}</h${level}>`
        );
        continue;
      }
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      if (inList) {
        htmlLines.push('</ul>');
        inList = false;
      }
      const content = processInlineMarkdown(trimmed.replace(/^>\s*/, ''));
      htmlLines.push(
        `<div style="background-color: #f8fafc; border-left: 2px solid #cbd5e1; padding: 10px 14px; margin: 10px 0; border-radius: 4px; font-size: 13px; color: #1e293b; font-style: italic; font-family: 'DM Sans', 'Arial', sans-serif;">${content}</div>`
      );
      continue;
    }

    // Bullet lists starting with * or - or •
    const listMatch = trimmed.match(/^[\*\-\u2022]\s+(.*)$/);
    if (listMatch) {
      if (!inList) {
        htmlLines.push('<ul style="margin-top: 6px; margin-bottom: 12px; padding-left: 0; list-style: none;">');
        inList = true;
      }
      const itemContent = processInlineMarkdown(listMatch[1]);
      htmlLines.push(
        `<li style="margin-left: 0; margin-bottom: 6px; position: relative; padding-left: 18px; font-size: 13.5px; color: #334155; line-height: 1.5; font-family: 'DM Sans', 'Arial', sans-serif;"><span style="position: absolute; left: 0; color: #1b365d; font-weight: bold; font-size: 15px; top: -1px;">•</span> ${itemContent}</li>`
      );
      continue;
    }

    // Numbered lists
    const numListMatch = trimmed.match(/^(\d+)\.\s+(.*)$/);
    if (numListMatch) {
      if (inList) {
        htmlLines.push('</ul>');
        inList = false;
      }
      const num = escapeHtml(numListMatch[1]);
      const itemContent = processInlineMarkdown(numListMatch[2]);
      htmlLines.push(
        `<p style="font-size: 13.5px; color: #334155; line-height: 1.5; margin-top: 4px; margin-bottom: 6px; font-family: 'DM Sans', 'Arial', sans-serif; padding-left: 4px;"><strong style="color: #1b365d;">${num}.</strong> ${itemContent}</p>`
      );
      continue;
    }

    if (trimmed === '') {
      if (inList) {
        htmlLines.push('</ul>');
        inList = false;
      }
      htmlLines.push('<div style="height: 6px;"></div>');
      continue;
    }

    // Standard text paragraph
    if (inList) {
      htmlLines.push('</ul>');
      inList = false;
    }

    const pContent = processInlineMarkdown(trimmed);
    htmlLines.push(
      `<p style="font-size: 13.5px; color: #334155; line-height: 1.6; margin-top: 0; margin-bottom: 10px; text-align: justify; font-family: 'DM Sans', 'Arial', sans-serif;">${pContent}</p>`
    );
  }

  if (inCodeBlock) {
    const codeContent = escapeHtml(codeLines.join('\n'));
    htmlLines.push(
      `<pre style="font-family: 'JetBrains Mono', 'Courier New', monospace; background-color: #0f172a; color: #38bdf8; padding: 12px 16px; border-radius: 6px; font-size: 12px; border: 1px solid #1e293b; overflow-x: auto; white-space: pre-wrap; margin: 8px 0; line-height: 1.5;">${codeContent}</pre>`
    );
  }

  if (inList) {
    htmlLines.push('</ul>');
  }

  return htmlLines.join('\n');
};

// Helper to convert HTML content into a safe Blob
const generateContentBlob = (article: KBArticle, format: 'pdf' | 'doc' | 'ppt'): Blob => {
  let content = '';
  let mimeType = '';

  const safeTitle = escapeHtml(article.title || 'Novo Artigo de Conhecimento');
  const safeCategory = escapeHtml(article.category || 'PENDENTE');
  const safeOwner = escapeHtml(article.owner || 'Não Definido');
  const safeVersion = escapeHtml(article.version || 'V0.1');
  const safeAudience = escapeHtml(article.audience.join(', ') || 'Não especificado.');

  if (format === 'doc') {
    mimeType = 'application/msword';
    content = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
      <head>
        <meta charset="utf-8">
        <title>${safeTitle}</title>
        <style>
          body { font-family: 'Arial', sans-serif; line-height: 1.6; color: #1e293b; padding: 20px; }
          h1 { color: #1b365d; font-size: 24pt; border-bottom: 2px solid #1b365d; padding-bottom: 10px; }
          h2 { color: #1e293b; font-size: 16pt; margin-top: 20px; }
          .metadata { background: #f1f5f9; padding: 15px; border-radius: 5px; margin-bottom: 20px; border: 1px solid #cbd5e1; }
          .section { margin-bottom: 25px; }
          .section-title { font-weight: bold; font-size: 14pt; color: #1b365d; border-bottom: 1px solid #cbd5e1; margin-bottom: 10px; }
        </style>
      </head>
      <body>
        <h1>${safeTitle}</h1>
        <div class="metadata">
          <p><strong>Categoria:</strong> ${safeCategory}</p>
          <p><strong>Proprietário:</strong> ${safeOwner}</p>
          <p><strong>Versão:</strong> ${safeVersion}</p>
        </div>

        <div class="section">
          <div class="section-title">1. Introdução &amp; Objetivos</div>
          <div>${renderMarkdownToHtml(article.introduction) || 'Não fornecido.'}</div>
        </div>

        <div class="section">
          <div class="section-title">2. Público-Alvo &amp; Escopo</div>
          <p><strong>Público:</strong> ${safeAudience}</p>
          <div>${renderMarkdownToHtml(article.audienceScopeText || article.scope) || 'Não fornecido.'}</div>
        </div>

        <div class="section">
          <div class="section-title">3. Procedimento de Implantação</div>
          <div>${renderMarkdownToHtml(article.deploymentProcedure) || 'Aguardando análises.'}</div>
        </div>
      </body>
      </html>
    `;
  } else if (format === 'ppt') {
    mimeType = 'application/vnd.ms-powerpoint';
    content = `
      <html>
      <head>
        <meta charset="utf-8">
        <title>${safeTitle}</title>
        <style>
          body { background: #1b365d; color: #ffffff; font-family: 'Arial', sans-serif; text-align: center; }
          .slide { height: 100vh; display: flex; flex-direction: column; justify-content: center; align-items: center; padding: 40px; page-break-after: always; }
          h1 { font-size: 32pt; margin-bottom: 10px; }
          h2 { font-size: 24pt; color: #10b981; }
          p { font-size: 16pt; max-width: 800px; margin: 0 auto; color: #e2e8f0; }
        </style>
      </head>
      <body>
        <div class="slide">
          <h1>${safeTitle}</h1>
          <h2>Apresentação de Base de Conhecimento ITIL</h2>
          <p>Autor: ${safeOwner} | Versão: ${safeVersion} | Categoria: ${safeCategory}</p>
        </div>
        <div class="slide" style="background: #ffffff; color: #1e293b;">
          <h1 style="color: #1b365d;">1. Introdução &amp; Objetivos</h1>
          <div style="color: #475569; text-align: left;">${renderMarkdownToHtml(article.introduction) || 'Sem introdução.'}</div>
        </div>
        <div class="slide" style="background: #ffffff; color: #1e293b;">
          <h1 style="color: #1b365d;">2. Público &amp; Escopo</h1>
          <div style="color: #475569; text-align: left;">${renderMarkdownToHtml(article.audienceScopeText || article.scope) || 'Sem escopo definido.'}</div>
        </div>
        <div class="slide" style="background: #ffffff; color: #1e293b;">
          <h1 style="color: #1b365d;">3. Procedimento Técnico</h1>
          <div style="color: #475569; text-align: left;">${renderMarkdownToHtml(article.deploymentProcedure) || 'Sem procedimento.'}</div>
        </div>
      </body>
      </html>
    `;
  } else {
    mimeType = 'text/html';
    content = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>${safeTitle}</title>
        <style>
          @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap');

          body {
            font-family: 'DM Sans', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            max-width: 820px;
            margin: 40px auto;
            padding: 40px;
            background: #ffffff;
            color: #1e293b;
            line-height: 1.6;
          }
          .header {
            border-bottom: 2px solid #1b365d;
            padding-bottom: 24px;
            margin-bottom: 30px;
          }
          .title {
            font-family: 'Plus Jakarta Sans', sans-serif;
            font-size: 28px;
            font-weight: 700;
            color: #1b365d;
            margin: 12px 0 6px 0;
            line-height: 1.25;
            letter-spacing: -0.02em;
          }
          .subtitle {
            font-size: 11px;
            font-family: 'JetBrains Mono', monospace;
            text-transform: uppercase;
            letter-spacing: 0.15em;
            color: #10b981;
            font-weight: 600;
          }
          .meta-grid {
            display: grid;
            grid-template-cols: repeat(4, 1fr);
            gap: 15px;
            background: #f8fafc;
            padding: 18px;
            border-radius: 8px;
            margin-bottom: 35px;
            border: 1px solid #e2e8f0;
          }
          .meta-item { font-size: 13px; }
          .meta-label {
            color: #64748b;
            font-weight: 500;
            display: block;
            font-size: 11px;
            text-transform: uppercase;
            letter-spacing: 0.05em;
            margin-bottom: 4px;
          }
          .meta-value {
            font-weight: 600;
            color: #1b365d;
          }
          .section { margin-bottom: 40px; }
          .section-title {
            font-family: 'Plus Jakarta Sans', sans-serif;
            font-size: 18px;
            font-weight: 700;
            color: #1b365d;
            border-bottom: 1.5px solid #e2e8f0;
            padding-bottom: 8px;
            margin-bottom: 20px;
            display: flex;
            align-items: center;
          }
          .section-num {
            background: #1b365d;
            color: white;
            border-radius: 50%;
            width: 26px;
            height: 26px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            font-size: 12px;
            font-weight: bold;
            margin-right: 12px;
          }
          .content-block {
            font-size: 14px;
            color: #334155;
          }
          .content-block p {
            margin-top: 0;
            margin-bottom: 14px;
            line-height: 1.6;
            text-align: justify;
          }
          .content-block ul {
            margin-top: 6px;
            margin-bottom: 14px;
            padding-left: 24px;
            list-style-type: disc;
          }
          .content-block ol {
            margin-top: 6px;
            margin-bottom: 14px;
            padding-left: 24px;
            list-style-type: decimal;
          }
          .content-block li {
            margin-bottom: 6px;
            line-height: 1.5;
          }
          .content-block pre {
            font-family: 'JetBrains Mono', 'Courier New', monospace;
            background-color: #0f172a;
            color: #38bdf8;
            padding: 14px 18px;
            border-radius: 8px;
            font-size: 12px;
            border: 1px solid #1e293b;
            overflow-x: auto;
            white-space: pre-wrap;
            margin: 16px 0;
            line-height: 1.5;
          }
        </style>
      </head>
      <body>
        <div class="header">
          <span class="subtitle">Artigo de Conhecimento ITIL</span>
          <h1 class="title">${safeTitle}</h1>
          <p style="font-size: 14px; color: #64748b; margin: 0;">Gerado via ITIL Knowledge Manager</p>
        </div>

        <div class="meta-grid">
          <div class="meta-item">
            <span class="meta-label">Categoria</span>
            <span class="meta-value">${safeCategory}</span>
          </div>
          <div class="meta-item">
            <span class="meta-label">Proprietário</span>
            <span class="meta-value">${safeOwner}</span>
          </div>
          <div class="meta-item">
            <span class="meta-label">Versão</span>
            <span class="meta-value">${safeVersion}</span>
          </div>
          <div class="meta-item">
            <span class="meta-label">Data de Sincronização</span>
            <span class="meta-value">${new Date().toLocaleDateString('pt-BR')}</span>
          </div>
        </div>

        <div class="section">
          <div class="section-title">
            <span class="section-num">1</span> Introdução &amp; Objetivos
          </div>
          <div class="content-block">${renderMarkdownToHtml(article.introduction) || 'Não especificado.'}</div>
        </div>

        <div class="section">
          <div class="section-title">
            <span class="section-num">2</span> Público-Alvo &amp; Escopo
          </div>
          <p class="content-block" style="margin-bottom: 12px;"><strong>Público Autorizado:</strong> ${safeAudience}</p>
          <div class="content-block">${renderMarkdownToHtml(article.audienceScopeText || article.scope) || 'Não especificado.'}</div>
        </div>

        <div class="section">
          <div class="section-title">
            <span class="section-num">3</span> Procedimento Técnico de Implantação
          </div>
          <div class="content-block" style="border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; background: #f8fafc;">
            ${renderMarkdownToHtml(article.deploymentProcedure) || 'Aguardando preenchimento ou análise técnica.'}
          </div>
        </div>
      </body>
      </html>
    `;
  }

  return new Blob([content], { type: mimeType });
};

// Trigger localized client download
export const downloadFileLocally = (article: KBArticle, format: 'pdf' | 'doc' | 'ppt') => {
  const blob = generateContentBlob(article, format);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;

  const ext = format === 'pdf' ? 'html' : format;
  const safeSlug = (article.title || 'artigo_itil')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'artigo_itil';
  const fileName = `${safeSlug}_published.${ext}`;

  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

async function assertWorkspaceResponse(response: globalThis.Response, errorPrefix: string) {
  if (response.status === 401) {
    throw new WorkspaceTokenExpiredError();
  }
  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`${errorPrefix}: ${errText}`);
  }
}

// Private folder isolation in user's Google Drive (strictly private to owner)
const getOrCreateFolder = async (accessToken: string, folderName: string): Promise<string> => {
  const safeFolderName = folderName.replace(/'/g, "\\'");
  const searchQuery = encodeURIComponent(
    `name = '${safeFolderName}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`
  );
  const searchResponse = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${searchQuery}&fields=files(id,name)`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (searchResponse.status === 401) {
    throw new WorkspaceTokenExpiredError();
  }

  if (searchResponse.ok) {
    const searchResult = await searchResponse.json();
    if (searchResult.files && searchResult.files.length > 0) {
      return searchResult.files[0].id;
    }
  }

  const createResponse = await fetch('https://www.googleapis.com/drive/v3/files', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: folderName,
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });

  await assertWorkspaceResponse(createResponse, 'Erro ao criar pasta no Drive');
  const folderData = await createResponse.json();
  return folderData.id;
};

// 1. Export file privately to Google Drive (with native PDF rendering)
export const exportToGoogleDrive = async (
  accessToken: string,
  article: KBArticle,
  format: 'pdf' | 'doc' | 'ppt'
): Promise<{ fileId: string; webViewLink: string }> => {
  const folderName = 'ITIL_Knowledge_Base';
  const folderId = await getOrCreateFolder(accessToken, folderName);
  const blob = generateContentBlob(article, format);

  if (format === 'pdf') {
    let tempFileId: string | null = null;
    try {
      const tempDocMetadata = {
        name: `${article.title}_KB_TempDoc`,
        mimeType: 'application/vnd.google-apps.document',
        parents: folderId ? [folderId] : undefined,
      };

      const tempDocForm = new FormData();
      tempDocForm.append(
        'metadata',
        new Blob([JSON.stringify(tempDocMetadata)], { type: 'application/json' })
      );
      tempDocForm.append('file', blob);

      const tempDocResponse = await fetch(
        'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${accessToken}` },
          body: tempDocForm,
        }
      );

      await assertWorkspaceResponse(tempDocResponse, 'Falha ao criar arquivo de conversão temporário');
      const tempDocData = await tempDocResponse.json();
      tempFileId = tempDocData.id;

      const exportResponse = await fetch(
        `https://www.googleapis.com/drive/v3/files/${tempFileId}/export?mimeType=application/pdf`,
        {
          headers: { Authorization: `Bearer ${accessToken}` },
        }
      );

      await assertWorkspaceResponse(exportResponse, 'Falha ao renderizar PDF a partir da API de exportação');
      const pdfBlob = await exportResponse.blob();

      const finalPdfMetadata = {
        name: `${article.title}_KB_PDF.pdf`,
        mimeType: 'application/pdf',
        parents: folderId ? [folderId] : undefined,
      };

      const finalPdfForm = new FormData();
      finalPdfForm.append(
        'metadata',
        new Blob([JSON.stringify(finalPdfMetadata)], { type: 'application/json' })
      );
      finalPdfForm.append('file', pdfBlob);

      const finalResponse = await fetch(
        'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink',
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${accessToken}` },
          body: finalPdfForm,
        }
      );

      await assertWorkspaceResponse(finalResponse, 'Falha ao registrar PDF definitivo na pasta');
      const finalData = await finalResponse.json();
      const finalFileId = finalData.id;

      return {
        fileId: finalFileId,
        webViewLink: finalData.webViewLink || `https://drive.google.com/file/d/${finalFileId}/view`,
      };
    } catch (err) {
      if (err instanceof WorkspaceTokenExpiredError) throw err;
      console.warn('Conversão nativa para PDF falhou, utilizando upload HTML privado:', err);
    } finally {
      if (tempFileId) {
        try {
          await fetch(`https://www.googleapis.com/drive/v3/files/${tempFileId}`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${accessToken}` },
          });
        } catch (deleteErr) {
          console.warn('Não foi possível remover arquivo temporário após conversão:', deleteErr);
        }
      }
    }
  }

  // Standard private upload for DOC/PPT or HTML fallback
  const ext = format === 'pdf' ? 'html' : format;
  const fileName = `${article.title}_KB_${format.toUpperCase()}.${ext}`;
  const metadata = {
    name: fileName,
    mimeType:
      format === 'pdf'
        ? 'text/html'
        : format === 'doc'
        ? 'application/msword'
        : 'application/vnd.ms-powerpoint',
    parents: folderId ? [folderId] : undefined,
  };

  const form = new FormData();
  form.append(
    'metadata',
    new Blob([JSON.stringify(metadata)], { type: 'application/json' })
  );
  form.append('file', blob);

  const response = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      body: form,
    }
  );

  await assertWorkspaceResponse(response, 'Falha ao exportar para o Google Drive');
  const data = await response.json();

  return {
    fileId: data.id,
    webViewLink: data.webViewLink || `https://drive.google.com/file/d/${data.id}/view`,
  };
};

// 2. Sync / Audit log to Google Sheets
export const syncToGoogleSheet = async (
  accessToken: string,
  article: KBArticle
): Promise<{ spreadsheetId: string; sheetUrl: string }> => {
  const searchQuery = encodeURIComponent(
    "name = 'Controle de Artigos ITIL' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false"
  );
  const searchResponse = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${searchQuery}&fields=files(id,name,webViewLink)`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (searchResponse.status === 401) {
    throw new WorkspaceTokenExpiredError();
  }

  let spreadsheetId = '';
  let sheetUrl = '';

  if (searchResponse.ok) {
    const searchResult = await searchResponse.json();
    if (searchResult.files && searchResult.files.length > 0) {
      spreadsheetId = searchResult.files[0].id;
      sheetUrl = searchResult.files[0].webViewLink;
    }
  }

  if (!spreadsheetId) {
    const createResponse = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        properties: {
          title: 'Controle de Artigos ITIL',
        },
        sheets: [
          {
            properties: {
              title: 'Sheet1',
            },
          },
        ],
      }),
    });

    await assertWorkspaceResponse(createResponse, 'Falha ao criar planilha no Google Sheets');
    const createdSheet = await createResponse.json();
    spreadsheetId = createdSheet.spreadsheetId;
    sheetUrl = createdSheet.spreadsheetUrl;
  }

  let sheetName = 'Sheet1';
  try {
    const getResponse = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets.properties.title`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );
    if (getResponse.status === 401) {
      throw new WorkspaceTokenExpiredError();
    }
    if (getResponse.ok) {
      const sheetData = await getResponse.json();
      if (sheetData.sheets && sheetData.sheets.length > 0) {
        sheetName = sheetData.sheets[0].properties.title;
      }
    }
  } catch (err) {
    if (err instanceof WorkspaceTokenExpiredError) throw err;
    console.warn('Não foi possível recuperar o nome dinâmico da aba, utilizando "Sheet1":', err);
  }

  let shouldInitializeHeaders = true;
  try {
    const checkResponse = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(sheetName + '!A1:A1')}`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );
    if (checkResponse.status === 401) {
      throw new WorkspaceTokenExpiredError();
    }
    if (checkResponse.ok) {
      const checkData = await checkResponse.json();
      if (checkData.values && checkData.values.length > 0 && checkData.values[0][0]) {
        shouldInitializeHeaders = false;
      }
    }
  } catch (err) {
    if (err instanceof WorkspaceTokenExpiredError) throw err;
    console.warn('Erro ao verificar cabeçalhos da planilha:', err);
  }

  if (shouldInitializeHeaders) {
    const headerRange = `${sheetName}!A1:H1`;
    const headerRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(headerRange)}:append?valueInputOption=RAW`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          values: [
            [
              'ID do Artigo',
              'Título',
              'Categoria',
              'Proprietário',
              'Versão',
              'Status',
              'Público-Alvo',
              'Data de Sincronização',
            ],
          ],
        }),
      }
    );
    if (headerRes.status === 401) {
      throw new WorkspaceTokenExpiredError();
    }
  }

  const appendRange = `${sheetName}!A1`;
  const appendResponse = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(appendRange)}:append?valueInputOption=USER_ENTERED`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        values: [
          [
            article.id,
            article.title,
            article.category,
            article.owner,
            article.version,
            'Published',
            article.audience.join(', '),
            new Date().toLocaleString('pt-BR'),
          ],
        ],
      }),
    }
  );

  await assertWorkspaceResponse(appendResponse, 'Falha ao registrar dados na planilha');
  return { spreadsheetId, sheetUrl };
};

// 3. Schedule maintenance/deployment on Google Calendar
export const scheduleOnGoogleCalendar = async (
  accessToken: string,
  article: KBArticle,
  dateStr: string,
  timeStr: string
): Promise<{ eventId: string; htmlLink: string }> => {
  const startDateTime = new Date(`${dateStr}T${timeStr}:00`);
  const endDateTime = new Date(startDateTime.getTime() + 60 * 60 * 1000);

  const eventPayload = {
    summary: `[Implantação ITIL] ${article.title}`,
    location: article.scope?.trim() || article.category || 'Ambiente de Produção',
    description: `Procedimento de implantação de conhecimento ITIL para o artigo: ${article.title}.
Categoria: ${article.category}
Proprietário: ${article.owner}

-- ESCOPO DA MUDANÇA --
${article.audienceScopeText || article.scope || 'Não especificado.'}

-- PROCEDIMENTO DE IMPLANTAÇÃO --
${article.deploymentProcedure || 'Consultar artigo completo.'}

Gerado automaticamente via ITIL Knowledge Manager.`,
    start: {
      dateTime: startDateTime.toISOString(),
      timeZone: 'America/Sao_Paulo',
    },
    end: {
      dateTime: endDateTime.toISOString(),
      timeZone: 'America/Sao_Paulo',
    },
    reminders: {
      useDefault: true,
    },
  };

  const response = await fetch(
    'https://www.googleapis.com/calendar/v3/calendars/primary/events',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(eventPayload),
    }
  );

  await assertWorkspaceResponse(response, 'Falha ao agendar evento no Google Calendar');
  const createdEvent = await response.json();
  return {
    eventId: createdEvent.id,
    htmlLink: createdEvent.htmlLink || `https://calendar.google.com/calendar/r/event/${createdEvent.id}`,
  };
};
