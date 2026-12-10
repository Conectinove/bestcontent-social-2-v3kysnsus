/**
 * Recursos de colaboração do Studio (/app/studio):
 * - variações: gera novas versões a partir de uma criação existente
 * - compartilhamento: publica no feed da comunidade (rota server-side) e
 *   salva na biblioteca via coleção posts com origin='studio' (padrão 0077)
 * - agendamento de compartilhamento: rota server-side + cron, com e-mail ao dono
 * - histórico de versões: lista, visualiza e restaura versões anteriores
 * - comentários ao vivo: realtime do PocketBase sobre studio_creation_comments
 * - projetos de colaboração: studio_projects (canvas compartilhado com a equipe)
 */
import pb from '@/lib/pocketbase/client'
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

export interface StudioProject {
  id: string
  user: string
  title: string
  description?: string
  current_type: string
  prompt: string
  model_id: string
  quality_tier?: string
  attached_assets?: unknown[]
  collaborator_names?: string[]
  /** Ids (ou objetos) de colaboradores usados por versões/notificações — não persistido */
  collaborators?: unknown[]
  comments?: { id: string; userName: string; text: string; created: string }[]
  status?: string
  created?: string
  updated?: string
}

function currentUserId(): string {
  const id = pb.authStore.record?.id
  if (!id) throw new Error('Usuário não autenticado')
  return id
}

function isLocalCreation(creation: StudioCreationRecord): boolean {
  return creation.id.startsWith('studio-local-')
}

// ---------------------------------------------------------------- variações

export async function generateStudioVariations(creation: StudioCreationRecord) {
  if (isLocalCreation(creation)) {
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
    userId: pb.authStore.record?.id || creation.user,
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
    expand: 'user',
  })
  return list as unknown as StudioCreationVersion[]
}

export async function restoreStudioCreationVersion(
  creation: StudioCreationRecord,
  version: StudioCreationVersion,
) {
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
    aspect_ratio: creation.aspect_ratio,
    style_preset: version.style_preset ?? creation.style_preset,
  })
}

export async function snapshotStudioCreation(
  creation: StudioCreationRecord,
  label: string,
): Promise<void> {
  if (isLocalCreation(creation)) return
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

/**
 * Publica a criação no feed da comunidade. Passa pela rota server-side
 * /backend/v1/studio/share-to-feed porque community_topics só aceita criação do
 * admin pelo cliente (regra da coleção) — o hook valida o dono da criação
 * e cria o tópico com o usuário autenticado.
 */
export async function shareStudioCreationToFeed(creation: StudioCreationRecord, comment?: string) {
  if (isLocalCreation(creation)) {
    throw new Error('Criação local ainda não sincronizada — compartilhe mais tarde.')
  }
  const res = await pb.send('/backend/v1/studio/share-to-feed', {
    method: 'POST',
    body: JSON.stringify({ creationId: creation.id, comment: comment?.trim() || '' }),
  })
  return res as { topicId: string; alreadyShared: boolean }
}

/**
 * Agendar o compartilhamento para uma data/hora futura. A rota server-side
 * valida a data, grava share_status='scheduled' + scheduled_share_at +
 * share_targets na própria criação e o cron process_studio_scheduled_shares
 * (hooks/studio_scheduled_shares.js) executa feed/biblioteca no horário.
 */
export type StudioShareRecurrence = '' | 'weekly' | 'monthly'

export async function scheduleStudioShare(
  creation: StudioCreationRecord,
  when: Date,
  targets: { toFeed: boolean; toLibrary: boolean },
  comment?: string,
  recurrence: StudioShareRecurrence = '',
) {
  if (isLocalCreation(creation)) {
    throw new Error('Criação local ainda não sincronizada — compartilhe mais tarde.')
  }
  if (!targets.toFeed && !targets.toLibrary) {
    throw new Error('Escolha ao menos um destino (feed ou biblioteca).')
  }
  if (when.getTime() <= Date.now()) {
    throw new Error('Escolha uma data e hora futuras para agendar.')
  }
  const res = await pb.send('/backend/v1/studio/share-to-feed', {
    method: 'POST',
    body: JSON.stringify({
      creationId: creation.id,
      scheduleAt: when.toISOString(),
      targets: { toFeed: targets.toFeed, toLibrary: targets.toLibrary },
      comment: comment?.trim() || '',
      recurrence: recurrence,
    }),
  })
  notifyStudioShareEvent(creation.id, 'scheduled', {
    scheduleAt: when,
    targets: targets,
    recurrence: recurrence,
  })
  return res as { scheduled: boolean; scheduledAt: string; message: string }
}

/**
 * Notificação por e-mail ao dono sobre o agendamento do compartilhamento.
 * Chama a rota server-side /backend/v1/studio/share-notify (hook
 * pocketbase/hooks/studio_share_notify.js) em FIRE-AND-FORGET: qualquer erro
 * é silencioso e NUNCA derruba o agendamento que acabou de ser gravado —
 * e-mail é um extra, não parte da transação.
 */
export type StudioShareNotifyEvent = 'scheduled' | 'rescheduled' | 'canceled'

export function notifyStudioShareEvent(
  creationId: string,
  event: StudioShareNotifyEvent,
  data?: {
    scheduleAt?: Date
    targets?: { toFeed: boolean; toLibrary: boolean }
    recurrence?: StudioShareRecurrence
  },
): void {
  try {
    void pb
      .send('/backend/v1/studio/share-notify', {
        method: 'POST',
        body: JSON.stringify({
          creationId,
          event,
          scheduleAt: data?.scheduleAt ? data.scheduleAt.toISOString() : '',
          targets: data?.targets,
          recurrence: data?.recurrence || '',
        }),
      })
      .catch(() => {
        /* e-mail é best-effort — falha silenciosa */
      })
  } catch {
    /* idem — nunca propaga */
  }
}

/**
 * Edita ou cancela um compartilhamento agendado. Sempre pela rota server-side
 * /backend/v1/studio/share-schedule-update (hooks/studio_share_schedule_update.js):
 * valida o dono, grava a nova data/hora/alvos/recorrência ou limpa o
 * agendamento atomicamente. Ao sair com sucesso, dispara o e-mail de
 * notificação (reagendado ou cancelado) em fire-and-forget.
 */
export async function updateScheduledStudioShare(
  creationId: string,
  data: {
    scheduleAt?: Date
    targets?: { toFeed: boolean; toLibrary: boolean }
    comment?: string
    recurrence?: StudioShareRecurrence
    cancel?: boolean
  },
) {
  const res = await pb.send('/backend/v1/studio/share-schedule-update', {
    method: 'POST',
    body: JSON.stringify({
      creationId,
      cancel: data.cancel === true,
      scheduleAt: data.scheduleAt ? data.scheduleAt.toISOString() : '',
      targets: data.targets,
      comment: data.comment?.trim() || '',
      recurrence: data.recurrence || '',
    }),
  })
  const isCanceled = data.cancel === true
  const wasRescheduled = !isCanceled && !!data.scheduleAt
  notifyStudioShareEvent(
    creationId,
    isCanceled ? 'canceled' : wasRescheduled ? 'rescheduled' : 'scheduled',
    {
      scheduleAt: data.scheduleAt,
      targets: data.targets,
      recurrence: data.recurrence,
    },
  )
  return res as { scheduled?: boolean; canceled?: boolean; message: string }
}

/** Cancela um compartilhamento agendado (rota server-side, dono apenas). */
export async function cancelScheduledStudioShare(creationId: string) {
  await updateScheduledStudioShare(creationId, { cancel: true })
  notifyStudioShareEvent(creationId, 'canceled')
}

/**
 * Bug 1 corrigido: salva na coleção posts com origin='studio' (padrão da
 * migration 0077 e do createStudioCreation em ai-studio.ts) — library_posts
 * NÃO existe no schema. posts.brand é relation obrigatória: usa a primeira
 * marca do usuário.
 */
export async function saveStudioCreationToLibrary(creation: StudioCreationRecord) {
  if (isLocalCreation(creation)) {
    throw new Error('Criação local ainda não sincronizada — salve mais tarde.')
  }
  const userId = currentUserId()
  let brand = null
  try {
    brand = await pb
      .collection('brands')
      .getFirstListItem(pb.filter('user = {:u}', { u: userId }), {
        sort: 'created',
        requestKey: null,
      })
  } catch {
    throw new Error('Nenhuma marca encontrada — crie uma marca antes de salvar na biblioteca.')
  }
  const post = await pb.collection('posts').create({
    user: userId,
    brand: brand.id,
    content: creation.prompt || creation.title || 'Criação do Studio',
    caption: creation.title || 'Criação do Studio',
    platform: 'Instagram',
    status: 'draft',
    origin: 'studio',
    tags: ['studio', creation.type],
    studio_metadata: {
      studio_creation_id: creation.id,
      preview_url: creation.preview_url,
      model_name: creation.model_name,
      aspect_ratio: creation.aspect_ratio,
      style_preset: creation.style_preset,
    },
    target_networks: [],
  })
  return post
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

// ------------------------------------------------ projetos de colaboração

export async function getStudioProjects(): Promise<StudioProject[]> {
  const list = await pb.collection('studio_projects').getFullList({
    filter: pb.filter('user = {:u}', { u: currentUserId() }),
    sort: '-created',
  })
  return list as unknown as StudioProject[]
}

export async function saveStudioProject(data: {
  title: string
  current_type: string
  prompt: string
  model_id: string
  attached_assets?: unknown[]
  collaborator_names?: string[]
  status?: string
}): Promise<StudioProject> {
  const created = await pb.collection('studio_projects').create({
    user: currentUserId(),
    title: data.title.trim(),
    current_type: data.current_type,
    prompt: data.prompt,
    model_id: data.model_id,
    attached_assets: data.attached_assets ?? [],
    collaborator_names: data.collaborator_names ?? ['Você (Criador)'],
    comments: [],
    status: data.status || 'em_andamento',
  })
  return created as unknown as StudioProject
}

export async function addCollaboratorToStudioProject(
  projectId: string,
  _collaboratorId: string,
  name: string,
): Promise<void> {
  const project = (await pb
    .collection('studio_projects')
    .getOne(projectId)) as unknown as StudioProject
  const names = project.collaborator_names ?? []
  if (names.includes(name)) return
  await pb.collection('studio_projects').update(projectId, {
    collaborator_names: [...names, name],
  })
}

export async function addCommentToStudioProject(
  projectId: string,
  comment: { userName: string; text: string },
): Promise<{ id: string; userName: string; text: string; created: string }> {
  const project = (await pb
    .collection('studio_projects')
    .getOne(projectId)) as unknown as StudioProject
  const comments = project.comments ?? []
  const newComment = {
    id: `c-${Date.now()}`,
    userName: comment.userName,
    text: comment.text,
    created: new Date().toISOString(),
  }
  await pb.collection('studio_projects').update(projectId, {
    comments: [...comments, newComment],
  })
  return newComment
}
