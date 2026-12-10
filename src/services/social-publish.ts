/**
 * Publicação via contas conectadas POR-USUÁRIO (toolkits instagram/facebook).
 * A resposta do conector é o ConnectorResult de src/lib/skipConnectors.ts:
 *   { successful: boolean, data: unknown, error: string | null }
 * Toda leitura é defensiva (o formato exato de `data` varia por tool).
 * Instagram: 2 passos (container → publish). Facebook: 1 passo (photo post na
 * página). TikTok não tem conector — o pacote é para upload manual.
 */
import pb from '@/lib/pocketbase/client'
import { extractHashtags } from '@/services/hashtags'
import type { ConnectorResult } from '@/lib/skipConnectors'

/** Assinatura do execute injetado (src/lib/skipConnectors.ts → ConnectorResult). */
export type ConnectorExecute = (
  tool: string,
  args?: Record<string, unknown>,
) => Promise<ConnectorResult>

export interface SocialPublishInput {
  caption: string
  imageUrl?: string
}

export interface SocialPublishOutput {
  network: 'instagram' | 'facebook'
  externalId: string
}

export interface TikTokPackageInput {
  caption: string
  mediaUrl?: string
}

// ---------- helpers defensivos sobre ConnectorResult.data (unknown) ----------

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

function asString(value: unknown): string {
  if (typeof value === 'string') return value
  if (typeof value === 'number') return String(value)
  return ''
}

function firstNonEmpty(obj: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const v = asString(obj[key])
    if (v) return v
  }
  return ''
}

function assertOk(result: { successful: boolean; error: string | null }, tool: string) {
  if (!result.successful) {
    throw new Error(result.error || `Falha no conector (${tool}).`)
  }
}

// --------------------------------- Instagram --------------------------------

/** Passo 1: cria o container de mídia. Passo 2: publica o container. */
export async function publishToInstagram(
  execute: ConnectorExecute,
  input: SocialPublishInput,
): Promise<SocialPublishOutput> {
  if (!input.imageUrl) throw new Error('É preciso uma imagem para publicar no Instagram.')

  const igUser = await resolveIgUserId(execute)

  const container = await execute('INSTAGRAM_POST_IG_USER_MEDIA', {
    ig_user_id: igUser,
    media_type: 'IMAGE',
    image_url: input.imageUrl,
    caption: input.caption,
  })
  assertOk(container, 'container Instagram')
  const containerData = asRecord(container.data)
  const creationId = firstNonEmpty(containerData, ['id', 'creation_id', 'container_id'])
  if (!creationId) throw new Error('Container de mídia do Instagram sem ID.')

  const publish = await execute('INSTAGRAM_POST_IG_USER_MEDIA_PUBLISH', {
    ig_user_id: igUser,
    creation_id: creationId,
  })
  assertOk(publish, 'publish Instagram')
  const publishData = asRecord(publish.data)
  return { network: 'instagram', externalId: firstNonEmpty(publishData, ['id', 'post_id']) }
}

/** Descobre o ig_user_id via GET_USER_INFO('me') — somente leitura, sem efeito colateral. */
async function resolveIgUserId(execute: ConnectorExecute): Promise<string> {
  const info = await execute('INSTAGRAM_GET_USER_INFO', { ig_user_id: 'me' })
  assertOk(info, 'Instagram GET_USER_INFO')
  const infoData = asRecord(info.data)
  const igId = firstNonEmpty(infoData, ['id', 'ig_id', 'user_id'])
  if (!igId) throw new Error('Não foi possível descobrir o ID da conta Instagram conectada.')
  return igId
}

// --------------------------------- Facebook ---------------------------------

/** Publica a foto na página: resolve page_id (1 registro) e cria o photo post. */
export async function publishToFacebook(
  execute: ConnectorExecute,
  input: SocialPublishInput,
): Promise<SocialPublishOutput> {
  if (!input.imageUrl) throw new Error('É preciso uma imagem para publicar no Facebook.')

  const pages = await execute('FACEBOOK_LIST_PAGES', {})
  assertOk(pages, 'Facebook LIST_PAGES')
  const pagesData = asRecord(pages.data)
  const rawPages = Array.isArray(pagesData.data)
    ? pagesData.data
    : Array.isArray(pages.data)
      ? pages.data
      : []
  let pageId = ''
  for (let i = 0; i < rawPages.length; i++) {
    const p = asRecord(rawPages[i])
    const id = firstNonEmpty(p, ['id', 'page_id'])
    if (id) {
      pageId = id
      break
    }
  }
  if (!pageId) {
    throw new Error('Nenhuma página do Facebook encontrada na conta conectada.')
  }

  const photo = await execute('FACEBOOK_CREATE_PHOTO_POST', {
    page_id: pageId,
    url: input.imageUrl,
    message: input.caption,
    published: true,
  })
  assertOk(photo, 'Facebook CREATE_PHOTO_POST')
  const photoData = asRecord(photo.data)
  return { network: 'facebook', externalId: firstNonEmpty(photoData, ['post_id', 'id']) }
}

// ---------------------------- Pacote TikTok (manual) -------------------------

/**
 * Pacote TikTok: .txt com legenda + hashtags e download da mídia (quando há URL).
 * O upload final é MANUAL no app do TikTok (não existe conector TikTok).
 */
export async function buildTikTokPackage(input: TikTokPackageInput): Promise<void> {
  const hashtags = extractHashtags(input.caption)
  const lines = [
    '=== PACOTE TIKTOK (upload manual) ===',
    '',
    '--- LEGENDA ---',
    input.caption.trim(),
    '',
  ]
  if (hashtags.length > 0) {
    lines.push('--- HASHTAGS ---', hashtags.map((h) => `#${h}`.replace(/^##/, '#')).join(' '), '')
  }
  lines.push(
    '--- COMO USAR ---',
    '1. Abra o app do TikTok e faça o upload da mídia baixada abaixo.',
    '2. Cole a legenda e as hashtags acima.',
    '3. Publique.',
  )
  const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'pacote-tiktok.txt'
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)

  if (input.mediaUrl) {
    try {
      const response = await fetch(input.mediaUrl, { credentials: 'include' })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const mediaBlob = await response.blob()
      const mediaUrl = URL.createObjectURL(mediaBlob)
      const mediaA = document.createElement('a')
      mediaA.href = mediaUrl
      mediaA.download = input.mediaUrl.split('/').pop()?.split('?')[0] || 'midia-tiktok'
      document.body.appendChild(mediaA)
      mediaA.click()
      mediaA.remove()
      URL.revokeObjectURL(mediaUrl)
    } catch (err) {
      console.warn('[social-publish] mídia do pacote TikTok não baixou', err)
      window.open(input.mediaUrl, '_blank', 'noopener,noreferrer')
    }
  }
}

/** Registra o resultado da publicação (coleção social_publishes, migration 0206) — best effort. */
export async function recordSocialPublish(input: {
  network: 'instagram' | 'facebook' | 'tiktok'
  externalId?: string
  postId?: string
}): Promise<void> {
  if (!pb.authStore.record?.id) return
  try {
    await pb.collection('social_publishes').create({
      user: pb.authStore.record.id,
      post: input.postId || '',
      network: input.network,
      external_id: input.externalId || '',
      status: input.externalId ? 'published' : 'failed',
    })
  } catch (err) {
    console.warn('[social-publish] registro de publicação falhou (best effort)', err)
  }
}
