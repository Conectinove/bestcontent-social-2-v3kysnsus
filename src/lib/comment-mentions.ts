/**
 * Menções @nome nos comentários do Studio (coleção studio_edit_comments —
 * migration 0108): autocomplete de membros da organização (listOrgMembers)
 * e renderização do trecho @Nome destacado na lista de comentários.
 *
 * Reutilizado pelo Feed (ReplyTree) — a menção resolve por NOME de usuário
 * (sem acento/caixa), e o backend (community_replies_notify.js) reproduz a
 * mesma regex ao detectar menções para notificar.
 */

export interface MentionCandidate {
  id: string
  name: string
  email?: string
  avatar?: string
}

/** Quebra o texto em segmentos; os que começam com @ ficam marcados. */
export interface MentionSegment {
  text: string
  mention: boolean
}

const MENTION_RE = /@([\p{L}\p{N}._-]+)/gu

/** Divide o corpo do comentário em segmentos, marcando os @Nome. */
export function splitMentionSegments(body: string): MentionSegment[] {
  const segments: MentionSegment[] = []
  let last = 0
  for (const match of body.matchAll(MENTION_RE)) {
    const idx = match.index ?? 0
    if (idx > last) segments.push({ text: body.slice(last, idx), mention: false })
    segments.push({ text: match[0], mention: true })
    last = idx + match[0].length
  }
  if (last < body.length) segments.push({ text: body.slice(last), mention: false })
  return segments
}

/** Minúsculas, sem acento — regra única de comparação de nomes de menção. */
export function normalizeMentionName(s: string): string {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

/** Nomes @mencionados no texto (sem o '@', únicos, na ordem em que aparecem). */
export function extractMentionNames(content: string): string[] {
  const out: string[] = []
  for (const match of content.matchAll(MENTION_RE)) {
    const name = (match[1] || '').trim()
    if (name && !out.includes(name)) out.push(name)
  }
  return out
}

/** Índice nome normalizado -> usuário (primeiro usuário com o nome ganha). */
export function buildMentionIndex(users: MentionCandidate[]): Map<string, MentionCandidate> {
  const map = new Map<string, MentionCandidate>()
  for (const u of users) {
    const key = normalizeMentionName(u.name)
    if (key && !map.has(key)) map.set(key, u)
  }
  return map
}

/** Escapa caracteres especiais de regex (padrão escapeRegExp). */
function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Extrai a palavra de menção em digitação a partir do cursor (até 32 chars,
 * sem espaços) — devolve o trecho SEM o @, ou null se não há menção aberta.
 */
export function extractActiveMention(
  text: string,
  cursor: number,
): { token: string; start: number; end: number } | null {
  const before = text.slice(0, cursor)
  const match = before.match(/(?:^|\s)@([^\s@]{0,32})$/)
  if (!match) return null
  const token = match[1] || ''
  return {
    token,
    start: cursor - token.length - 1,
    end: cursor,
  }
}

/** Filtra candidatos pelo token digitado (nome ou e-mail, sem acento). */
export function filterMentionCandidates(
  candidates: MentionCandidate[],
  token: string,
): MentionCandidate[] {
  const q = normalizeMentionName(token)
  if (!q) return candidates.slice(0, 6)
  return candidates
    .filter((c) => {
      const name = normalizeMentionName(c.name || '')
      const email = normalizeMentionName(c.email || '')
      return name.includes(q) || email.includes(q)
    })
    .slice(0, 6)
}

/** Substitui a menção aberta pelo nome completo escolhido ("@Nome"). */
export function applyMentionToDraft(
  draft: string,
  range: { start: number; end: number },
  name: string,
): string {
  const mention = `@${name.replace(/\s+/g, ' ').trim()}`
  return draft.slice(0, range.start) + mention + ' ' + draft.slice(range.end)
}

/** Regex de testes rápidos (exportada para uso pontual). */
export const mentionWordPattern = escapeRegExp

/** Regex de menção (@palavra) — mesma usada por splitMentionSegments/export. */
export const MENTION_REGEX = MENTION_RE
