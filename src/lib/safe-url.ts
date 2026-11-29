/**
 * URLs vindas de dados (banco, formulário, JSON colado) passam por aqui antes
 * de virar href/src — bloqueia javascript:, data: e outros esquemas perigosos
 * (guia web/security, seção 2). Padrão do guia, adaptado ao projeto.
 */
const SAFE_PROTOCOLS = new Set(['https:', 'http:', 'mailto:', 'tel:'])

export function toSafeUrl(raw: string | null | undefined): string | undefined {
  if (!raw) return undefined
  try {
    const url = new URL(raw, window.location.origin)
    return SAFE_PROTOCOLS.has(url.protocol) ? url.href : undefined
  } catch {
    return undefined
  }
}

export function toSafeRedirect(raw: string | null, fallback = '/'): string {
  if (!raw) return fallback
  try {
    const url = new URL(raw, window.location.origin)
    if (url.origin !== window.location.origin) return fallback
    // "/.//evil.com" parseia com path "//evil.com" (lido como outro host).
    return url.pathname.replace(/^[/\\]+/, '/') + url.search + url.hash
  } catch {
    return fallback
  }
}
