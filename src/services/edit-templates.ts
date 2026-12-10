/**
 * Biblioteca de templates de edição (coleção edit_templates, migration 0208).
 * Template = estrutura de legenda por tipo de post (feed, story, reels…)
 * com hashtags sugeridas. O usuário aplica ao rascunho no CreatePost e salva
 * o próprio rascunho como template. Serviço client-side.
 */
import pb from '@/lib/pocketbase/client'

export const EDIT_TEMPLATE_TYPES = ['feed', 'story', 'reels', 'carrossel', 'shorts'] as const
export type EditTemplateType = (typeof EDIT_TEMPLATE_TYPES)[number]

export interface EditTemplate {
  id: string
  user: string
  name: string
  type: EditTemplateType | string
  structure: string
  hashtags: string
  created?: string
}

function normalizeType(value: unknown): EditTemplateType | string {
  const v = String(value || '')
    .toLowerCase()
    .trim()
  return (EDIT_TEMPLATE_TYPES as readonly string[]).includes(v) ? v : 'feed'
}

/** Aplica a estrutura do template sobre o rascunho (não sobrescreve o que o usuário já escreveu). */
export function applyEditTemplateToDraft(
  tpl: EditTemplate,
  draft: { content?: string; caption?: string },
): { content: string; caption: string } {
  const structure = String(tpl.structure || '')
  const hashtagLine = String(tpl.hashtags || '')
  const captionLines = structure.split('\n').filter(Boolean)
  const content = draft.content?.trim() ? draft.content : captionLines[0] || ''
  let caption = draft.caption?.trim() ? draft.caption : structure
  if (hashtagLine && !caption.includes(hashtagLine.split(' ')[0])) {
    caption = caption.trim() ? `${caption}\n\n${hashtagLine}` : hashtagLine
  }
  return { content, caption }
}

/** Lista os templates do usuário + os seeds do sistema (user = seedUserId). */
export async function listMyEditTemplates(): Promise<EditTemplate[]> {
  if (!pb.authStore.record?.id) return []
  const recs = await pb.collection('edit_templates').getList<EditTemplate>(1, 60, {
    filter: pb.filter('user = {:user}', { user: pb.authStore.record.id }),
    sort: '-created',
  })
  return recs.items.map((r) => ({ ...r, type: normalizeType(r.type) }))
}

/** Salva o rascunho atual como template do usuário. */
export async function saveDraftAsEditTemplate(input: {
  name: string
  type: EditTemplateType | string
  structure: string
  hashtags?: string
}): Promise<EditTemplate> {
  if (!pb.authStore.record?.id) throw new Error('Faça login para salvar um template.')
  if (!input.name.trim()) throw new Error('Dê um nome ao template.')
  if (!input.structure.trim()) throw new Error('O template precisa de uma estrutura de legenda.')
  const rec = await pb.collection('edit_templates').create({
    user: pb.authStore.record.id,
    name: input.name.trim(),
    type: normalizeType(input.type),
    structure: input.structure,
    hashtags: input.hashtags || '',
  })
  return { ...(rec as unknown as EditTemplate), type: normalizeType(input.type) }
}

/** Apaga um template (só do dono). */
export async function deleteEditTemplate(id: string): Promise<void> {
  await pb.collection('edit_templates').delete(id)
}
