/**
 * Recursos de colaboração do Studio (/app/studio):
 * - variações: gera novas versões a partir de uma criação existente
 * - compartilhamento: publica no feed da comunidade e/ou salva na biblioteca
 * - histórico de versões: lista, visualiza e restaura versões anteriores
 * - comentários ao vivo: realtime do PocketBase sobre studio_creation_comments
 */
import { pb } from '@/lib/pocketbase/client'
import { createStudioMedia, type StudioCreationRecord } from './ai-studio'
import type { StudioModelOption } from './ai-studio'

export interface StudioCreationVersion {
  id: string
  creation: string
  user: string
  prompt?: string
  preview_url?: string
  output_content?: string
  model_id?: string
  model_name?: string
  aspect_ratio?: string
  style_preset?: string
  label?: string
  version_number?: number
  is_original?: boolean
  created?: string
  expand?: { user?: { name?: string; avatar?: string } }
}

export interface StudioCreationComment {
  id: string
  creation: string
  user: string
  content: string
  created?: string
  expand?: { user?: { name?: string; avatar?: string } }
}

// ---------------------------------------------------------------- variações

export async function generateStudioVariations(creation: StudioCreationRecord) {
  if (creation.id.startsWith('studio-local-')) {
    throw new Error('Criação local ainda não sincronizada — gere variações mais tarde.')
  }
  const model: StudioModelOption = {
    id: creation.model_id,
    name: creation.model_name,
    provider: creation.model_name || 'Studio',
    relativeCost: creation.relative_cost ?? 1,
    description: '',
  }
  const created = await createStudioMedia({
    userId: creation.user,
    type: creation.type,
    prompt: creation.prompt,
    model,
    aspectRatio: creation.aspect_ratio,
    stylePreset: creation.style_preset,
    cameraAngle: creation.camera_angle,
  })
  return created
}

// ------------------------------------------------------- histórico de versões

export async function getStudioCreationVersions(creationId: string) {
  const list = await pb.collection('studio_creation_versions').getFullList({
    filter: pb.filter('creation = {:id}', { id: creationId }),
    sort: '-created',
  })
  return list as unknown as StudioCreationVersion[]
}

export async function restoreStudioCreationVersion(
  creation: StudioCreationRecord,
  version: StudioCreationVersion,
) {
  const now = new Date().toISOString()
  // Snapshot do estado atual como nova versão antes de sobrescrever
  await pb.collection('studio_creation_versions').create({
    user: creation.user,
    creation: creation.id,
    prompt: creation.prompt,
    preview_url: creation.preview_url,
    output_content: creation.output_content,
    model_id: creation.model_id,
    model_name: creation.model_name,
    aspect_ratio: creation.aspect_ratio,
    style_preset: creation.style_preset,
    label: 'antes da restauração',
    version_number: Date.now() % 100000,
    is_original: false,
  })
  await pb.collection('studio_creations').update(creation.id, {
    prompt: version.prompt ?? creation.prompt,
    preview_url: version.preview_url ?? creation.preview_url,
    output_content: version.output_content ?? creation.output_content,
    model_id: version.model_id ?? creation.model_id,
    model_name: version.model_name ?? creation.model_name,
    aspect_ratio: version.aspect_ratio ?? creation.aspect_ratio,
    style_preset: version.style_preset ?? creation.style_preset,
    updated: now,
  })
}

export async function snapshotStudioCreation(
  creation: StudioCreationRecord,
  label: string,
): Promise<void> {
  if (creation.id.startsWith('studio-local-')) return
  await pb.collection('studio_creation_versions').create({
    user: creation.user,
    creation: creation.id,
    prompt: creation.prompt,
    preview_url: creation.preview_url,
    output_content: creation.output_content,
    model_id: creation.model_id,
    model_name: creation.model_name,
    aspect_ratio: creation.aspect_ratio,
    style_preset: creation.style_preset,
    label,
    version_number: Date.now() % 100000,
    is_original: false,
  })
}

// ------------------------------------------------------------ compartilhar

export async function shareStudioCreationToFeed(creation: StudioCreationRecord, comment?: string) {
  if (creation.id.startsWith('studio-local-')) {
    throw new Error('Criação local ainda não sincronizada — compartilhe mais tarde.')
  }
  const topic = await pb.collection('community_topics').create({
    user: creation.user,
    category: getCommunityCategoryId(),
    title: creation.title || 'Criação do Studio',
    content:
      comment?.trim() ||
      `${creation.prompt}\n\n— compartilhado do AI Media Studio (${creation.model_name || ''})`,
    tags: ['studio', creation.type],
  })
  await pb.collection('studio_creations').update(creation.id, {
    shared_to_feed: true,
    feed_topic_id: topic.id,
  })
  return topic
}

// categoryId resolvido lazy porque a coleção pode nem existir em ambientes velhos
let cachedCategoryId: string | null = null
function getCommunityCategoryId(): string {
  if (cachedCategoryId) return cachedCategoryId
  // primeiros registros de categoria: pega qualquer uma existente
  try {
    const first = pb.collection('community_categories').getFirstListItem('', { requestKey: null })
    if (first && first.id) {
      cachedCategoryId = first.id
      return first.id
    }
  } catch {
    /* cai no fallback */
  }
  throw new Error('Nenhuma categoria da comunidade disponível.')
}

export async function saveStudioCreationToLibrary(creation: StudioCreationRecord) {
  if (creation.id.startsWith('studio-local-')) {
    throw new Error('Criação local ainda não sincronizada — salve mais tarde.')
  }
  const item = await pb.collection('library_posts').create({
    user: creation.user,
    title: creation.title || 'Criação do Studio',
    content: creation.prompt,
    image_url: creation.preview_url,
    tags: ['studio', creation.type],
    studio_origin_creation_id: creation.id,
  })
  await pb.collection('studio_creations').update(creation.id, {
    synced_to_library: true,
    library_post_id: item.id,
  })
  return item
}

// --------------------------------------------------- comentários ao vivo

export async function getStudioCreationComments(creationId: string) {
  const list = await pb.collection('studio_creation_comments').getFullList({
    filter: pb.filter('creation = {:id}', { id: creationId }),
    sort: 'created',
    expand: 'user',
  })
  return list as unknown as StudioCreationComment[]
}

export async function createStudioCreationComment(
  creationId: string,
  userId: string,
  content: string,
) {
  return (await pb.collection('studio_creation_comments').create({
    creation: creationId,
    user: userId,
    content: content.trim(),
  })) as unknown as StudioCreationComment
}

export async function deleteStudioCreationComment(commentId: string) {
  await pb.collection('studio_creation_comments').delete(commentId)
}
