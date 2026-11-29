import pb from '@/lib/pocketbase/client'

/**
 * Serviço dos templates compartilháveis de portal (coleção
 * ctlabs_portal_templates, migration 0151).
 *
 * Um template é um snapshot de settings (tema do editor avançado) com um scope:
 * 'ctlabs' | 'typing-lab' | 'lab-aulas' | 'shared'. Os labs consumidores listam
 * scope IN ('shared', <próprio>) — assim um modelo criado no Ctlabs como
 * "compartilhado" aparece nos demais labs.
 */

export type PortalTemplateScope = 'ctlabs' | 'typing-lab' | 'lab-aulas' | 'shared'

export const PORTAL_TEMPLATE_SCOPES: PortalTemplateScope[] = [
  'ctlabs',
  'typing-lab',
  'lab-aulas',
  'shared',
]

export interface PortalTemplate {
  id: string
  user: string
  name: string
  description: string
  scope: PortalTemplateScope
  settings: Record<string, unknown> | null
  is_public: boolean
  created?: string
  updated?: string
}

const COLLECTION = 'ctlabs_portal_templates'

function mapTemplate(rec: Record<string, unknown>): PortalTemplate {
  const scope = String(rec.scope || 'ctlabs')
  const settings = rec.settings
  return {
    id: String(rec.id || ''),
    user: String(rec.user || ''),
    name: String(rec.name || ''),
    description: String(rec.description || ''),
    scope: (PORTAL_TEMPLATE_SCOPES.includes(scope as PortalTemplateScope)
      ? scope
      : 'ctlabs') as PortalTemplateScope,
    settings:
      settings && typeof settings === 'object' ? (settings as Record<string, unknown>) : null,
    is_public: rec.is_public === true,
    created: String(rec.created || ''),
    updated: String(rec.updated || ''),
  }
}

/**
 * Lista os templates visíveis a um lab: os do próprio scope + os 'shared'
 * (galéria única sincronizada pelo backend).
 */
export async function listPortalTemplates(
  userId: string,
  scope: PortalTemplateScope,
): Promise<PortalTemplate[]> {
  const recs = await pb.collection(COLLECTION).getFullList({
    filter: `(scope = "${scope}" || scope = "shared") && (user = "${userId}" || is_public = true)`,
    sort: '-updated',
  })
  return recs.map(mapTemplate)
}

export interface PortalTemplatePayload {
  name: string
  description: string
  scope: PortalTemplateScope
  settings: Record<string, unknown> | null
  is_public: boolean
}

export async function createPortalTemplate(
  userId: string,
  data: PortalTemplatePayload,
): Promise<PortalTemplate> {
  const rec = await pb.collection(COLLECTION).create({
    user: userId,
    name: data.name.trim().slice(0, 200),
    description: (data.description || '').slice(0, 1000),
    scope: data.scope,
    settings: data.settings ?? {},
    is_public: data.is_public === true,
  })
  return mapTemplate(rec)
}

export async function updatePortalTemplate(
  id: string,
  data: Partial<PortalTemplatePayload>,
): Promise<PortalTemplate> {
  const payload: Record<string, unknown> = {}
  if (data.name !== undefined) payload.name = data.name.trim().slice(0, 200)
  if (data.description !== undefined) payload.description = (data.description || '').slice(0, 1000)
  if (data.scope !== undefined) payload.scope = data.scope
  if (data.settings !== undefined) payload.settings = data.settings ?? {}
  if (data.is_public !== undefined) payload.is_public = data.is_public === true
  const rec = await pb.collection(COLLECTION).update(id, payload)
  return mapTemplate(rec)
}

export async function deletePortalTemplate(id: string): Promise<void> {
  await pb.collection(COLLECTION).delete(id)
}
