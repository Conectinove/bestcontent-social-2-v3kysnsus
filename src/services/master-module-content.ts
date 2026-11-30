import { pb } from '@/lib/pocketbase/client'
import { toSafeUrl } from '@/lib/safe-url'
import { sanitizeUserHtml } from '@/lib/sanitize-html'
import type {
  MasterModuleContentType as SharedContentType,
  MasterModule as SharedMasterModule,
  MasterModuleInput as SharedMasterModuleInput,
} from '@/services/master-modules'

export { toSafeUrl }

export type MasterModuleContentType = SharedContentType
export type MasterModule = SharedMasterModule
export type MasterModuleInput = SharedMasterModuleInput

/**
 * Conteúdo de páginas nativas dos módulos do Usuário Master (migration 0152).
 *
 * Um módulo pode ser:
 *  - de ROTA (content_type vazio): aponta para uma tela real do app (link);
 *  - de CONTEÚDO (content_type = 'embed' | 'html' | 'json'): abre como PÁGINA
 *    NATIVA em /app/module/:key, renderizando o conteúdo colado.
 *
 * O campo `link` do módulo de conteúdo é mantido automaticamente apontando
 * para /app/module/:key (a "Rota 'Abrir módulo'" do módulo).
 */

export type MasterModuleWithContent = SharedMasterModule

export interface MasterModuleContentBlock {
  title?: string
  text?: string
  image?: string
  /** Links/botões de ação do bloco (JSON). */
  actions?: Array<{ label?: string; url?: string }>
  /** Campos extras preservados na renderização (JSON flexível). */
  [extra: string]: unknown
}

export interface PageDefinition {
  title?: string
  description?: string
  blocks: MasterModuleContentBlock[]
}

const COLLECTION = 'master_modules'

export const CONTENT_TYPE_LABELS: Record<Exclude<MasterModuleContentType, ''>, string> = {
  embed: 'Embed (URL ou iframe)',
  html: 'HTML + CSS',
  json: 'JSON de página',
}

export const moduleRoute = (key: string): string => `/app/module/${key}`

/** true quando o módulo tem conteúdo próprio (página nativa), não é atalho de rota. */
export function isContentModule(
  mod: Pick<MasterModuleWithContent, 'content_type' | 'content'>,
): mod is MasterModuleWithContent {
  return !!mod.content_type && !!String(mod.content || '').trim()
}

/** Detecta se o texto colado é uma URL http(s) simples (modo embed por URL). */
export function isEmbedUrl(raw: string): boolean {
  const t = String(raw || '').trim()
  if (/\s/.test(t) || t.length > 2000) return false
  return /^https?:\/\//i.test(t)
}

/** Extrai o src de um <iframe> colado (embed por código). */
export function extractIframeSrc(raw: string): string | null {
  const match = String(raw || '').match(/<iframe[^>]*\ssrc\s*=\s*["']([^"']+)["'][^>]*>/i)
  return match ? match[1] : null
}

export function extractEmbedSrc(raw: string): string | null {
  const t = String(raw || '').trim()
  if (!t) return null
  if (isEmbedUrl(t)) return t
  const src = extractIframeSrc(t)
  return src && /^https?:\/\//i.test(src) ? src : null
}

/**
 * Converte URLs PÚBLICAS comuns em URL de embed — opção rápida do importador:
 *  - YouTube (watch, youtu.be, shorts, embed) → https://www.youtube.com/embed/ID
 *  - Vimeo (vimeo.com/ID) → https://player.vimeo.com/video/ID
 *  - Google Drive arquivo público → /preview ; Docs/Sheets/Slides → /preview
 * Qualquer outra URL http(s) volta como está (embed genérico).
 */
export function resolveEmbedUrl(raw: string): string | null {
  const t = String(raw || '').trim()
  if (!/^https?:\/\//i.test(t)) return null
  let url: URL
  try {
    url = new URL(t)
  } catch {
    return null
  }

  const host = url.hostname.replace(/^www\./i, '').toLowerCase()

  // YouTube: watch?v=ID, youtu.be/ID, /shorts/ID, /embed/ID, /live/ID
  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtu.be') {
    let id = ''
    if (host === 'youtu.be') id = url.pathname.slice(1)
    else if (url.searchParams.get('v')) id = url.searchParams.get('v') || ''
    else id = (url.pathname.match(/\/(?:embed|shorts|live)\/([^/?#]+)/) || [])[1] || ''
    id = id.split('/')[0]
    if (id) return `https://www.youtube.com/embed/${id}`
  }

  // Vimeo: vimeo.com/ID ou player.vimeo.com/video/ID
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const id = (url.pathname.match(/(\d{6,})/) || [])[1]
    if (id) return `https://player.vimeo.com/video/${id}`
  }

  // Google Drive: arquivo público → modo preview
  if (host === 'drive.google.com') {
    const id = (url.pathname.match(/\/d\/([^/]+)/) || url.pathname.match(/\/id=([^/&]+)/) || [])[1]
    if (id) return `https://drive.google.com/file/d/${id}/preview`
    return t
  }

  // Google Docs/Sheets/Slides públicos → /preview embutível
  if (/^(docs|sheets|slides)\.google\.com$/.test(host)) {
    if (url.pathname.includes('/preview')) return t
    return `${t.replace(/\/(edit|view)(\/.*)?$/i, '')}/preview`
  }

  return t
}

/**
 * Extrai a URL de embed FINAL a partir do que foi colado (URL http(s), código
 * <iframe> completo ou link de YouTube/Vimeo/Drive/Docs): passa por
 * extractEmbedSrc e depois normaliza com resolveEmbedUrl.
 */
export function resolveEmbedSrc(raw: string): string | null {
  const base = extractEmbedSrc(raw)
  return base ? resolveEmbedUrl(base) : null
}

/**
 * Faz o parse do JSON de definição de página. Formatos aceitos:
 *  - { title?, description?, blocks: [...] }
 *  - array direto de blocos
 *  - array/objeto com "sections" em vez de "blocks"
 * Campos aceitos por bloco: título, texto/conteúdo, imagem, ações [{label, url}].
 */
export function parsePageDefinition(raw: string): { page: PageDefinition | null; error?: string } {
  const text = String(raw || '').trim()
  if (!text) return { page: null, error: 'Cole o JSON da página.' }
  let parsed: any
  try {
    parsed = JSON.parse(text)
  } catch {
    return { page: null, error: 'JSON inválido: verifique vírgulas, aspas e colchetes.' }
  }

  const rawBlocks: any[] = Array.isArray(parsed)
    ? parsed
    : (parsed?.blocks ?? parsed?.sections ?? [])
  if (!Array.isArray(rawBlocks) || rawBlocks.length === 0) {
    return {
      page: null,
      error: 'O JSON precisa ser um array de blocos ou { "blocks": [...] } com ao menos 1 bloco.',
    }
  }

  const blocks: MasterModuleContentBlock[] = []
  rawBlocks.forEach((b, i) => {
    if (typeof b === 'string') {
      blocks.push({ text: b })
      return
    }
    const title = String(b?.title || b?.titulo || '').trim()
    const textVal = String(b?.text || b?.texto || b?.content || b?.conteudo || '').trim()
    const image = String(b?.image || b?.imagem || b?.img || '').trim()
    const rawActions = b?.actions || b?.acoes || b?.links
    const actions = Array.isArray(rawActions)
      ? rawActions
          .map((a: any) => ({
            label: String(a?.label || a?.rotulo || a?.text || '').trim(),
            url: String(a?.url || a?.link || '').trim(),
          }))
          .filter((a: { label: string; url: string }) => a.url)
      : []
    if (!title && !textVal && !image && actions.length === 0) {
      // Bloco vazio: ignora com aviso leve — não falha a importação toda.
      console.warn(`[master-module-content] Bloco ${i + 1} vazio foi ignorado.`)
      return
    }
    blocks.push({
      ...(title ? { title } : {}),
      ...(textVal ? { text: textVal } : {}),
      ...(image ? { image } : {}),
      ...(actions.length ? { actions } : {}),
    })
  })

  if (blocks.length === 0) {
    return { page: null, error: 'Nenhum bloco com título, texto ou imagem foi encontrado no JSON.' }
  }

  const page: PageDefinition = {
    ...(parsed && !Array.isArray(parsed) && parsed?.title ? { title: String(parsed.title) } : {}),
    ...(parsed && !Array.isArray(parsed) && parsed?.description
      ? { description: String(parsed.description) }
      : {}),
    blocks,
  }
  return { page }
}

/** HTML de módulo: sanitizado (sem script/event handlers) — nunca raw. */
export function sanitizeModuleHtml(raw: string): string {
  return sanitizeUserHtml(raw)
}

function mapRecord(rec: any): MasterModuleWithContent {
  return {
    id: rec.id,
    user: rec.user,
    key: rec.key || '',
    title: rec.title || '',
    description: rec.description || '',
    badge: rec.badge || '',
    link: rec.link || '',
    category: (rec.category || 'sistema') as MasterModuleWithContent['category'],
    enabled: Boolean(rec.enabled),
    sort_order: typeof rec.sort_order === 'number' ? rec.sort_order : 999,
    content_type: (rec.content_type || '') as MasterModuleContentType,
    content: rec.content || '',
    created: rec.created,
    updated: rec.updated,
  }
}

/** Carrega um módulo com conteúdo pela chave (página /app/module/:key). */
export async function getMasterModuleByKey(key: string): Promise<MasterModuleWithContent | null> {
  const userId = pb.authStore.record?.id
  if (!userId || !key) return null
  const safeKey = key.replace(/"/g, '\\"')
  try {
    const rec = await pb
      .collection(COLLECTION)
      .getFirstListItem(`user = "${userId}" && key = "${safeKey}"`)
    return mapRecord(rec)
  } catch {
    return null
  }
}

export interface SaveContentModuleInput {
  key?: string
  title: string
  description?: string
  badge?: string
  category: MasterModuleWithContent['category']
  content_type: Exclude<MasterModuleContentType, ''>
  content: string
  enabled?: boolean
}

/**
 * Cria (ou atualiza, quando `id`) um módulo de CONTEÚDO — o tipo de conteúdo é
 * inferido do payload pelo dialog (embed/html/json) e persistido no banco.
 * O `link` fica automático: /app/module/:key (rota nativa no app).
 */
export async function saveContentModule(
  input: SaveContentModuleInput,
  id?: string,
): Promise<MasterModuleWithContent> {
  const userId = pb.authStore.record?.id
  if (!userId) throw new Error('Sessão expirada. Faça login novamente.')

  const key = (
    input.key ||
    input.title
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 100) ||
    `pagina_${Date.now()}`
  ).slice(0, 120)

  const payload: Record<string, any> = {
    user: userId,
    key,
    title: input.title,
    description: input.description || '',
    badge: input.badge || '',
    category: input.category,
    content_type: input.content_type,
    content: input.content,
    enabled: input.enabled !== false,
    // Rota nativa do app — SEMPRE automática para módulos de conteúdo.
    link: moduleRoute(key),
  }

  if (id) {
    const updated = await pb.collection(COLLECTION).update(id, payload)
    return mapRecord(updated)
  }

  // Chave duplicada para o usuário → erro claro em pt-BR.
  try {
    await pb
      .collection(COLLECTION)
      .getFirstListItem(`user = "${userId}" && key = "${key.replace(/"/g, '\\"')}"`)
    throw new Error(`Já existe um módulo com a chave "${key}". Escolha outro nome/rota.`)
  } catch (err: any) {
    if (err?.message?.includes('Já existe')) throw err
    // 404 → chave livre, pode criar
  }

  const created = await pb.collection(COLLECTION).create(payload)
  return mapRecord(created)
}
