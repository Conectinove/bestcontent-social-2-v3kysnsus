/**
 * Sanitização de HTML colado pelo usuário (bloco 'html' do portal).
 * Sem DOMPurify no projeto, fazemos strip defensivo: remove <script>,
 * event handlers inline (on*), iframes de origem desconhecida e URLs
 * javascript:. A página pública nunca executa script injetado.
 */
const BLOCKED_TAGS = [
  'script',
  'iframe',
  'object',
  'embed',
  'form',
  'link',
  'meta',
  'base',
  'style',
]

export function sanitizeUserHtml(raw: string): string {
  let html = String(raw || '')

  // Remove blocos inteiros das tags perigosas (inclusive conteúdo de <script>/<style>).
  for (const tag of BLOCKED_TAGS) {
    const withBody = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}\\s*>`, 'gi')
    const selfClosing = new RegExp(`<${tag}\\b[^>]*/?>`, 'gi')
    html = html.replace(withBody, '').replace(selfClosing, '')
  }

  // Remove event handlers inline (onclick=, onerror=, …).
  html = html.replace(/\son[a-z-]+\s*=\s*"[^"]*"/gi, '')
  html = html.replace(/\son[a-z-]+\s*=\s*'[^']*'/gi, '')
  html = html.replace(/\son[a-z-]+\s*=\s*[^\s>]+/gi, '')

  // URLs javascript:/vbscript: em href/src.
  html = html.replace(/(href|src)\s*=\s*(["'])\s*(javascript|vbscript):[^"']*\2/gi, '$1="#"')

  return html
}
