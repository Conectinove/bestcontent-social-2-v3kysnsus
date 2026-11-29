import { pb } from '@/lib/pocketbase/client'

/**
 * Catálogo editável de módulos do Usuário Master (Controle Global em /app/settings).
 * Cada módulo é um record da coleção `master_modules` (migration 0136) — criar,
 * importar, refinar (editar), excluir e os toggles ficam TODOS no banco.
 */

export type MasterModuleCategory = 'criacao' | 'negocio' | 'engajamento' | 'sistema'

export type MasterModuleContentType = '' | 'embed' | 'html' | 'json'

export interface MasterModule {
  id: string
  user: string
  key: string
  title: string
  description: string
  badge: string
  link: string
  category: MasterModuleCategory
  enabled: boolean
  sort_order: number
  /** Conteúdo importado (0152): tipo + payload bruto. Vazio = módulo clássico. */
  content_type?: MasterModuleContentType
  content?: string
  created?: string
  updated?: string
}

export interface MasterModuleInput {
  key?: string
  title: string
  description?: string
  badge?: string
  link?: string
  category: MasterModuleCategory
  enabled?: boolean
  sort_order?: number
  content_type?: MasterModuleContentType
  content?: string
}

const COLLECTION = 'master_modules'

/** Fallback offline: os 12 módulos semeados pela migration 0136. */
export const SEED_MODULE_FALLBACK: MasterModule[] = [
  {
    id: 'seed_ai_media_studio',
    user: '',
    key: 'ai_media_studio',
    title: 'AI Media Studio & Criação de Mídia',
    description: 'Gerador inteligente de imagens, vídeos, áudios e templates de IA.',
    badge: 'Core IA',
    link: '/app/ai-studio',
    category: 'criacao',
    enabled: true,
    sort_order: 1,
  },
  {
    id: 'seed_second_brain',
    user: '',
    key: 'second_brain',
    title: 'Segundo Cérebro & Documentação',
    description: 'Gestor de conhecimento, notas estruturadas, bases de conteúdo e conectores.',
    badge: 'IA & Docs',
    link: '/app/second-brain',
    category: 'criacao',
    enabled: true,
    sort_order: 2,
  },
  {
    id: 'seed_analytics_performance',
    user: '',
    key: 'analytics_performance',
    title: 'Analytics & Performance Avançada',
    description:
      'Painel com métricas consolidadas, relatórios customizados, taxa de engajamento e exportação CSV.',
    badge: 'Métricas',
    link: '/app/performance',
    category: 'negocio',
    enabled: true,
    sort_order: 3,
  },
  {
    id: 'seed_crm_pipeline',
    user: '',
    key: 'crm_pipeline',
    title: 'CRM, Funil de Vendas & Contatos',
    description:
      'Gestão de leads, etapas de funil configuráveis, automações e histórico de interações.',
    badge: 'Vendas',
    link: '/app/crm',
    category: 'negocio',
    enabled: true,
    sort_order: 4,
  },
  {
    id: 'seed_calendar_scheduler',
    user: '',
    key: 'calendar_scheduler',
    title: 'Calendário & Agendamento em Massa',
    description: 'Planejamento editorial, agendamento de posts com recorrência e fila inteligente.',
    badge: 'Automação',
    link: '/app/calendar',
    category: 'negocio',
    enabled: true,
    sort_order: 5,
  },
  {
    id: 'seed_ads_manager',
    user: '',
    key: 'ads_manager',
    title: 'Gestor de Anúncios Multirede (Ads)',
    description:
      'Metas, campanhas de tráfego, orçamentos e conversões de Meta, Google, TikTok e LinkedIn Ads.',
    badge: 'Tráfego',
    link: '/app/ads',
    category: 'negocio',
    enabled: true,
    sort_order: 6,
  },
  {
    id: 'seed_client_portal',
    user: '',
    key: 'client_portal',
    title: 'Portal do Cliente & Aprovações',
    description:
      'Área externa para clientes revisarem e aprovarem publicações com histórico auditado.',
    badge: 'Agência',
    link: '/app/portal-cliente',
    category: 'negocio',
    enabled: true,
    sort_order: 7,
  },
  {
    id: 'seed_community',
    user: '',
    key: 'community',
    title: 'Comunidade de Criadores',
    description: 'Fórum de criadores, tópicos compartilhados, curtidas e trocas de experiências.',
    badge: 'Social',
    link: '/app/comunidade',
    category: 'engajamento',
    enabled: true,
    sort_order: 8,
  },
  {
    id: 'seed_academy',
    user: '',
    key: 'academy',
    title: 'Academy & Módulos de Aprendizado',
    description: 'Aulas, treinamentos, trilhas de crescimento e materiais educativos.',
    badge: 'Educação',
    link: '/app/students',
    category: 'engajamento',
    enabled: true,
    sort_order: 9,
  },
  {
    id: 'seed_journey_gamification',
    user: '',
    key: 'journey_gamification',
    title: 'Jornada, Níveis & Conquistas',
    description: 'Gamificação, badges, pontos de experiência (XP), missões diárias e ranking.',
    badge: 'XP & Badges',
    link: '/app/jornada',
    category: 'engajamento',
    enabled: true,
    sort_order: 10,
  },
  {
    id: 'seed_seo_tools',
    user: '',
    key: 'seo_tools',
    title: 'Ferramentas de SEO e Auditoria de Posts',
    description: 'Análise de gancho, densidade de hashtags, legibilidade e score de busca.',
    badge: 'SEO',
    link: '/app/seo',
    category: 'criacao',
    enabled: true,
    sort_order: 11,
  },
  {
    id: 'seed_notifications_center',
    user: '',
    key: 'notifications_center',
    title: 'Central de Notificações Inteligente',
    description:
      'Avisos em tempo real de aprovações, conquistas, comentários e alertas do sistema.',
    badge: 'Realtime',
    link: '',
    category: 'sistema',
    enabled: true,
    sort_order: 12,
  },
]

/** Chaves dos 12 módulos semeados pela migration 0136 (aviso ao excluir). */
export const SEED_MODULE_KEYS = new Set(SEED_MODULE_FALLBACK.map((m) => m.key))

export function isSeedModule(mod: Pick<MasterModule, 'key'>): boolean {
  return SEED_MODULE_KEYS.has(mod.key)
}

export function slugifyModuleKey(title: string): string {
  return title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 100)
}

function mapRecord(rec: any): MasterModule {
  return {
    id: rec.id,
    user: rec.user,
    key: rec.key || '',
    title: rec.title || '',
    description: rec.description || '',
    badge: rec.badge || '',
    link: rec.link || '',
    category: (rec.category || 'sistema') as MasterModuleCategory,
    enabled: Boolean(rec.enabled),
    sort_order: typeof rec.sort_order === 'number' ? rec.sort_order : 999,
    content_type: rec.content_type || undefined,
    content: rec.content || '',
    created: rec.created,
    updated: rec.updated,
  }
}

/**
 * Lista os módulos do usuário autenticado, ordenados. Novos usuários (sem seed
 * da migration 0136) recebem o catálogo dos 12 módulos criado no primeiro load.
 * Em caso de falha de rede/backend, devolve o fallback dos 12 seed (marcado com
 * ids `seed_*`) para o painel não quebrar — toggles neles não são persistidos.
 */
export async function listMasterModules(): Promise<MasterModule[]> {
  const userId = pb.authStore.record?.id
  if (!userId) return SEED_MODULE_FALLBACK
  try {
    const fetchRecords = () =>
      pb.collection(COLLECTION).getFullList({
        filter: `user = "${userId}"`,
        sort: 'sort_order,created',
      })
    let records = await fetchRecords()
    if (!records || records.length === 0) {
      // Primeiro acesso deste usuário: semeia o catálogo padrão no banco.
      for (const seedItem of SEED_MODULE_FALLBACK) {
        const { id: _ignored, user: _u, ...payload } = seedItem
        try {
          await pb.collection(COLLECTION).create({ ...payload, user: userId })
        } catch {
          // Seed concorrente/registro já criado — segue.
        }
      }
      records = await fetchRecords()
    }
    if (records && records.length > 0) return records.map(mapRecord)
  } catch (err) {
    console.warn('[master-modules] Falha ao carregar do banco, usando fallback seed:', err)
  }
  return SEED_MODULE_FALLBACK
}

export async function createMasterModule(input: MasterModuleInput): Promise<MasterModule> {
  const userId = pb.authStore.record?.id
  if (!userId) throw new Error('Sessão expirada. Faça login novamente.')

  const key = (input.key || slugifyModuleKey(input.title) || `modulo_${Date.now()}`).slice(0, 120)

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

  const created = await pb.collection(COLLECTION).create({
    user: userId,
    key,
    title: input.title,
    description: input.description || '',
    badge: input.badge || '',
    link: input.link || '',
    category: input.category,
    enabled: input.enabled !== false,
    sort_order: typeof input.sort_order === 'number' ? input.sort_order : 999,
    ...(input as { content_type?: string; content?: string }),
  })
  return mapRecord(created)
}

export async function updateMasterModule(
  id: string,
  input: Partial<MasterModuleInput>,
): Promise<MasterModule> {
  const payload: Record<string, any> = {}
  if (input.key !== undefined) payload.key = input.key.slice(0, 120)
  if (input.title !== undefined) payload.title = input.title
  if (input.description !== undefined) payload.description = input.description
  if (input.badge !== undefined) payload.badge = input.badge
  if (input.link !== undefined) payload.link = input.link
  if (input.category !== undefined) payload.category = input.category
  if (input.enabled !== undefined) payload.enabled = input.enabled
  if (input.sort_order !== undefined) payload.sort_order = input.sort_order
  if (input.content_type !== undefined) payload.content_type = input.content_type
  if (input.content !== undefined) payload.content = input.content

  const updated = await pb.collection(COLLECTION).update(id, payload)
  return mapRecord(updated)
}

/** Ligar/desligar um módulo — grava direto no banco (persiste ao recarregar). */
export async function toggleMasterModule(id: string, enabled: boolean): Promise<MasterModule> {
  const updated = await pb.collection(COLLECTION).update(id, { enabled })
  return mapRecord(updated)
}

export async function deleteMasterModule(id: string): Promise<void> {
  await pb.collection(COLLECTION).delete(id)
}

export interface ImportResult {
  imported: number
  errors: string[]
}

/**
 * Importação em massa: aceita JSON (array de objetos, ou {modules:[...]}) ou
 * texto simples, um módulo por linha, campos separados por "|" na ordem
 * nome | categoria | tag | rota — categoria, tag e rota são opcionais
 * (categoria faltante vira "sistema").
 */
export function parseModulesInput(raw: string): { items: MasterModuleInput[]; errors: string[] } {
  const text = (raw || '').trim()
  const errors: string[] = []
  const items: MasterModuleInput[] = []
  if (!text) {
    return { items, errors: ['Cole ao menos um módulo antes de importar.'] }
  }

  let parsed: any = null
  if (text.startsWith('[') || text.startsWith('{')) {
    try {
      parsed = JSON.parse(text)
    } catch {
      errors.push('JSON inválido: verifique vírgulas, aspas e colchetes.')
      return { items, errors }
    }
    const arr: any[] = Array.isArray(parsed) ? parsed : (parsed?.modules ?? [])
    if (!Array.isArray(arr) || arr.length === 0) {
      errors.push('O JSON precisa ser um array de módulos (ou { "modules": [...] }).')
      return { items, errors }
    }
    arr.forEach((entry, i) => {
      const obj = typeof entry === 'string' ? { title: entry } : entry
      const title = String(obj?.title || obj?.nome || '').trim()
      if (!title) {
        errors.push(`Item ${i + 1}: nome (title) é obrigatório.`)
        return
      }
      const category = normalizeCategory(obj?.category || obj?.categoria)
      if (!category) {
        errors.push(
          `Item ${i + 1} (${title}): categoria "${
            obj?.category || obj?.categoria || ''
          }" inválida (use criacao, negocio, engajamento ou sistema).`,
        )
        return
      }
      items.push({
        key: obj?.key ? String(obj.key) : undefined,
        title,
        description: String(obj?.description || obj?.descricao || ''),
        badge: String(obj?.badge || obj?.tag || ''),
        link: String(obj?.link || obj?.rota || ''),
        category,
      })
    })
    return { items, errors }
  }

  // Texto simples: uma linha por módulo
  const lines = text.split(/\r?\n/)
  lines.forEach((line, i) => {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) return
    const parts = trimmed.split('|').map((p) => p.trim())
    const title = parts[0]
    if (!title) {
      errors.push(`Linha ${i + 1}: nome vazio.`)
      return
    }
    items.push({
      title,
      description: '',
      badge: parts[2] || '',
      link: parts[3] || '',
      category: normalizeCategory(parts[1]) || 'sistema',
    })
  })

  if (items.length === 0 && errors.length === 0) {
    errors.push('Nenhuma linha válida encontrada.')
  }
  return { items, errors }
}

function normalizeCategory(value: any): MasterModuleCategory | null {
  const v = String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z]/g, '')
  if (['criacao', 'estudio', 'criacaoia'].includes(v)) return 'criacao'
  if (['negocio', 'gestao', 'vendas', 'clientes'].includes(v)) return 'negocio'
  if (['engajamento', 'comunidade', 'aprendizado'].includes(v)) return 'engajamento'
  if (['sistema', 'comunicacao'].includes(v)) return 'sistema'
  return null
}

/** Importa de fato: cria os módulos válidos no banco, um por um. */
export async function importMasterModules(
  raw: string,
  existing: MasterModule[],
): Promise<ImportResult> {
  const { items, errors } = parseModulesInput(raw)
  const existingKeys = new Set(existing.map((m) => m.key))
  let imported = 0

  for (const item of items) {
    const key = (item.key || slugifyModuleKey(item.title) || '').slice(0, 120)
    if (key && existingKeys.has(key)) {
      errors.push(`"${item.title}": já existe um módulo com a chave "${key}" — ignorado.`)
      continue
    }
    try {
      const created = await createMasterModule({ ...item, key: key || undefined })
      existingKeys.add(created.key)
      imported += 1
    } catch (err: any) {
      errors.push(`"${item.title}": ${err?.message || 'falha ao criar'}`)
    }
  }

  return { imported, errors }
}
