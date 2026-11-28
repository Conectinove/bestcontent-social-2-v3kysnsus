import pb, { pb as pbNamed } from '@/lib/pocketbase/client'
import type { SectionStyle } from '@/components/pages/section-style'
// GUARDA: manter o duplo export (default + nomeado pb) — regressão já ocorreu 17+ vezes.
void pbNamed
const client = pbNamed || pb

export type PortalBlockType =
  | 'title'
  | 'text'
  | 'image'
  | 'cta'
  | 'spacer'
  | 'gallery'
  | 'video'
  | 'divider'
  | 'quote'
  | 'embed'
  | 'html'
  | 'mapa'
  | 'audio'
  | 'form'

/** Um bloco arrastável de página de portal — campos extras por tipo. */
export interface PortalBlock {
  id: string
  type: PortalBlockType
  text?: string
  /** URL da imagem (image), do vídeo (video) ou do link (cta). */
  url?: string
  /** Galeria: lista de URLs de imagens. */
  urls?: string[]
  /** Citação: autor. */
  author?: string
  height?: number
  /** Vídeo próprio: id do record em portal_media (a URL pública é resolvida pelo backend). */
  mediaId?: string
  /** Vídeo próprio: nome do arquivo enviado (só para exibição no editor). */
  mediaName?: string
  /** Vídeo próprio: URL completa do arquivo no backend (montada pelo hook público GET). */
  mediaUrl?: string
  /** Embed: URL de origem (YouTube/Vimeo/maps/https genérico) — editor e render
   * público convertem para src de iframe via toVideoEmbedUrl(). */
  url_embed?: string
  /** HTML: código colado pelo usuário (sanitizado no render público). */
  html?: string
  /** Mapa: endereço em texto livre, resolvido em lat/lng no servidor
   * (rota POST /backend/v1/portals/geocode — hook portal_geocode.js). */
  address?: string
  lat?: number
  lng?: number
  /** Mapa: rótulo devolvido pela geocodificação (exibição no editor). */
  mapLabel?: string
  /** Estilo avançado do bloco — mesmo tipo das landings (fonte única: section-style.ts). */
  style?: SectionStyle
  /** Bloco form: título/texto de apoio/e-mail de destino (informativo). */
  formTitle?: string
  formHelpText?: string
  formEmail?: string
}

export interface PageSeo {
  /** Título SEO — vai para document.title na página pública. */
  title?: string
  /** Descrição — vai para <meta name="description">. */
  description?: string
  /** true = <meta name="robots" content="noindex,nofollow">. */
  robotsNoindex?: boolean
}

export interface PortalPageContent {
  text?: string
  blocks?: PortalBlock[]
  sections?: { title: string; body: string }[]
  contact?: { email?: string; phone?: string; whatsapp?: string; address?: string }
  /** SEO da página (título/descrição/robots) — persistido no próprio content. */
  seo?: PageSeo
  [key: string]: unknown
}

export interface PortalPage {
  id: string
  title: string
  slug: string
  content: PortalPageContent
  sort_order: number
  is_visible: boolean
  /** Publicação agendada (ISO ou "YYYY-MM-DD HH:MM:SS"); vazio = publicada imediatamente. */
  publish_at: string
  created: string
  updated: string
}

/** Lista as páginas internas do portal de uma marca (uso no painel, autenticado). */
export async function listPortalPages(brandId: string): Promise<PortalPage[]> {
  return pb.collection('portal_pages').getFullList({
    filter: `brand = "${brandId}"`,
    sort: 'sort_order,created',
  })
}

export async function createPortalPage(data: {
  user: string
  brand: string
  title: string
  slug: string
  content?: PortalPageContent
  sort_order?: number
  is_visible?: boolean
  publish_at?: string
}): Promise<PortalPage> {
  return client.collection('portal_pages').create(data)
}

export async function updatePortalPage(id: string, data: Partial<PortalPage>) {
  return client.collection('portal_pages').update(id, data)
}

export async function deletePortalPage(id: string) {
  return client.collection('portal_pages').delete(id)
}

/** Indica se a página está agendada para o futuro (ainda não visível na pública). */
export function isPageScheduled(page: Pick<PortalPage, 'publish_at'>): boolean {
  const raw = (page.publish_at || '').trim()
  if (!raw) return false
  const ms = new Date(raw.replace(' ', 'T')).getTime()
  return !isNaN(ms) && ms > Date.now()
}

/** Gera slug simples a partir do título (ex: "Sobre Nós" -> "sobre-nos"). */
export function slugifyTitle(title: string): string {
  return title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100)
}

/** Busca pública (sem auth) das páginas internas de um portal por token. */
export async function fetchPublicPortalPages(
  token: string,
): Promise<{ id: string; title: string; slug: string; content: PortalPageContent }[]> {
  const res = await pb.send(`/backend/v1/portals/pages/${encodeURIComponent(token)}`, {
    method: 'GET',
  })
  return res?.pages ?? []
}

/* ------------------------------------------------------------------ */
/* Bloco Form: envio público + lista autenticada de mensagens          */
/* (hook portal_contact.js — migration 0135, coleção portal_contact_messages) */
/* ------------------------------------------------------------------ */

export interface PortalContactMessage {
  id: string
  page: string
  name: string
  email: string
  message: string
  created: string
}

/** Envio público do formulário de contato (POST /backend/v1/portals/contact/{token}). */
export async function submitPortalContactForm(
  token: string,
  data: { pageId: string; name: string; email: string; message: string },
): Promise<void> {
  await pb.send(`/backend/v1/portals/contact/${encodeURIComponent(token)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
}

/** Lista as mensagens recebidas de uma página (GET autenticado do dono). */
export async function listPortalContactMessages(pageId: string): Promise<PortalContactMessage[]> {
  const res = await client.send<{ messages?: Record<string, unknown>[] }>(
    `/backend/v1/portals/contact/messages?page=${encodeURIComponent(pageId)}`,
    { method: 'GET' },
  )
  return (res?.messages || []).map((m) => ({
    id: String(m.id || ''),
    page: String(m.page || ''),
    name: String(m.name || ''),
    email: String(m.email || ''),
    message: String(m.message || ''),
    created: String(m.created || ''),
  }))
}

/** Registra visita pública (sem dados pessoais) — chamado pela página /portal/:token. */
export async function recordPortalVisit(token: string, pageSlug: string) {
  try {
    await pb.send(`/backend/v1/portals/visits/${encodeURIComponent(token)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        pageSlug,
        referrer: typeof document !== 'undefined' ? document.referrer : '',
      }),
    })
  } catch {
    /* visita é best-effort — nunca bloqueia a renderização do portal */
  }
}

/* ------------------------------------------------------------------ */
/* Bloco Mapa: geocodificação server-side + embed do OpenStreetMap     */
/* ------------------------------------------------------------------ */

export interface GeocodeResult {
  lat: number
  lng: number
  label: string
}

/** Resolve um endereço em lat/lng via rota autenticada do hook portal_geocode
 * (Nominatim no servidor — nunca fetch hand-rolled no cliente).
 * Lança erro pt-BR quando o endereço não resolve. */
export async function geocodeAddress(address: string): Promise<GeocodeResult> {
  try {
    const res = await client.send<Record<string, unknown>>('/backend/v1/portals/geocode', {
      method: 'POST',
      body: { address },
    })
    return { lat: Number(res?.lat), lng: Number(res?.lng), label: String(res?.label || '') }
  } catch (err) {
    const response = (err as { response?: { error?: string } } | null)?.response
    throw new Error(
      response?.error ||
        'Não encontramos esse endereço. Tente incluir cidade/estado ou cole o link do OpenStreetMap.',
    )
  }
}

/** Monta o src do iframe do OpenStreetMap (embed + marcador) para o bloco de mapa. */
export function buildOsmEmbedUrl(lat: number, lng: number): string {
  const dLat = 0.007
  const dLng = 0.01
  const bbox = [
    (lng - dLng).toFixed(5),
    (lat - dLat).toFixed(5),
    (lng + dLng).toFixed(5),
    (lat + dLat).toFixed(5),
  ].join(',')
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat},${lng}`
}

/* ------------------------------------------------------------------ */
/* Bloco Áudio: URL de arquivo mp3/wav/ogg com validação de extensão   */
/* ------------------------------------------------------------------ */

const AUDIO_EXTENSIONS = ['mp3', 'wav', 'ogg']

/** null = URL ok; string = mensagem de erro pt-BR (validação inline do editor). */
export function validateAudioUrl(url: string): string | null {
  const raw = (url || '').trim()
  if (!raw) return null // vazio = ainda não configurado
  if (!/^https?:\/\//i.test(raw)) return 'A URL do áudio deve começar com http:// ou https://.'
  const path = raw.split(/[?#]/)[0]
  const ext = path.slice(path.lastIndexOf('.') + 1).toLowerCase()
  if (!AUDIO_EXTENSIONS.includes(ext)) {
    return 'Formato não suportado — use um arquivo .mp3, .wav ou .ogg.'
  }
  return null
}
