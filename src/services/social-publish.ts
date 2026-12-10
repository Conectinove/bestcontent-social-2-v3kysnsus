/**
 * Publicação direta no Instagram/Facebook — CONTA DO PRÓPRIO USUÁRIO
 * (app-connectors de usuário, nunca owner mode). O hook /publish não pode
 * chamar $connectors.executeAsOwner para essas redes: aqui é a conexão de
 * cada usuário, disparada pelo navegador via execute() (skipConnectors).
 *
 * Também monta o pacote TikTok (conteúdo pronto para upload MANUAL — TikTok
 * NÃO existe como conector nesta plataforma: sem publicação automática).
 */
import pb from '@/lib/pocketbase/client'
import { extractHashtags } from '@/services/hashtags'

export type PublishNetwork = 'instagram' | 'facebook' | 'tiktok'

export interface PublishPrepared {
  network: Exclude<PublishNetwork, 'tiktok'>
  caption: string
  imageUrl: string
}

export interface PublishResult {
  success: boolean
  error?: string
  /** Id devolvido pela rede (quando a publicação acontece). */
  externalId?: string
}

export interface TikTokPackage {
  caption: string
  hashtags: string[]
  coverUrl: string
  fileUrl: string
  instructions: string
}

const TIKTOK_INSTRUCTIONS =
  'TikTok não tem publicação automática no MidiaViva. Baixe a imagem/capa e copie a legenda ' +
  '(botão "Baixar pacote"), abra o TikTok, crie um novo post, faça o upload manual do arquivo e cole a legenda.'

/** Prepara o pacote TikTok (upload manual) a partir do post. */
export function buildTikTokPackage(post: {
  caption?: string
  content?: string
  media?: string | string[]
}): TikTokPackage {
  const caption = String(post.caption || post.content || '').trim()
  const mediaList = Array.isArray(post.media) ? post.media : post.media ? [post.media] : []
  let fileUrl = ''
  let coverUrl = ''
  if (mediaList.length > 0 && typeof mediaList[0] === 'string') {
    // Mesmo padrão dos outros services: um record "falso" só com id serve de
    // base para montar o URL público do arquivo do post (tokens desativados).
    const rec = { id: 'post' } as unknown as Record<string, unknown>
    const url = pb.files.getURL(rec, mediaList[0])
    fileUrl = url
    coverUrl = url
  }
  return {
    caption,
    hashtags: extractHashtags(caption),
    coverUrl,
    fileUrl,
    instructions: TIKTOK_INSTRUCTIONS,
  }
}

/**
 * Publica no Instagram/Facebook com a CONTA DO USUÁRIO LOGADO.
 * Fluxo (execute do skipConnectors, injetado pelo app-connectors):
 * 1. se o post tem mídia: download do arquivo do PocketBase (fetch do URL do
 *    próprio app, já autenticado pelo token da sessão nos query params);
 * 2. upload da mídia na rede via tool de criação de media container;
 * 3. publica o container.
 * Se o usuário NÃO conectou a rede, `isConnected` é falso: a UI mostra o
 * ConnectorButton no lugar do botão publicar (não chamamos nada aqui).
 */
export async function publishToUserAccount(
  network: Exclude<PublishNetwork, 'tiktok'>,
  post: PublishPrepared,
): Promise<PublishResult> {
  const { execute } = await import('@/lib/skipConnectors')
  try {
    if (!post.imageUrl) {
      return {
        success: false,
        error: 'O post não tem imagem para publicar. Gere uma imagem ou anexe uma mídia antes.',
      }
    }

    // 1. Baixa a imagem do PocketBase (mesma origem do app).
    const imgRes = await fetch(post.imageUrl)
    if (!imgRes.ok) {
      return { success: false, error: 'Falha ao baixar a imagem do post (' + imgRes.status + ').' }
    }
    const blob = await imgRes.blob()
    const file = new File([blob], 'post.' + (blob.type.split('/')[1] || 'png'), { type: blob.type })

    // 2. Upload/publicação na rede conectada do usuário.
    if (network === 'instagram') {
      const up = await execute('INSTAGRAM_UPLOAD_REEL_OR_PHOTO', {
        file,
        caption: post.caption,
      })
      const mediaId = String(up?.id || up?.media_id || up?.data?.id || '')
      if (!mediaId) {
        return {
          success: false,
          error: 'A rede aceitou o upload mas não devolveu a mídia. Tente novamente.',
        }
      }
      // Publica o container criado.
      await execute('INSTAGRAM_PUBLISH_MEDIA', { media_id: mediaId })
      return { success: true, externalId: mediaId }
    }

    const up = await execute('FACEBOOK_UPLOAD_PHOTO', { file, caption: post.caption })
    const postId = String(up?.id || up?.post_id || up?.data?.id || '')
    if (!postId) {
      return {
        success: false,
        error: 'O Facebook aceitou o upload mas não devolveu o post. Tente novamente.',
      }
    }
    return { success: true, externalId: postId }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return { success: false, error: 'Falha ao publicar no ' + network + ': ' + message }
  }
}
