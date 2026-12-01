/**
 * Dados e helpers da área de "Links de aprovação do cliente".
 *
 * Os links vivem em localStorage (chave `client_portal_links`) — a página
 * pública /review/:slug (ClientApprovalPage) lê a MESMA chave, então o formato
 * dos registros NÃO pode mudar.
 */

export interface ClientCalendarLink {
  id: string
  title: string
  clientName: string
  brandId?: string
  brandName?: string
  slug: string
  postsCount: number
  status: 'active' | 'draft' | 'archived'
  createdAt: string
  passwordProtected: boolean
  approvalRate?: string
  lastActivity?: string
}

export type LinksView = 'foco' | 'grid' | 'lista' | 'rascunhos' | 'arquivados'

export const LINKS_STORAGE_KEY = 'client_portal_links'

// As 8 dicas MAX, na ordem definida no briefing
export const DICAS_MAX = [
  'Cliente que recebe link com senha tem 2× mais engajamento na revisão',
  'Calendários enviados pela manhã têm 40% mais resposta no mesmo dia',
  'Comentários por post reduzem rodadas de ajuste pela metade',
  'Aprovação em lote acelera o fluxo em até 3×',
  'Lembretes automáticos diminuem o tempo médio de resposta',
  'Preview no celular é o mais usado — sempre revise no mobile antes de enviar',
  'Calendários quinzenais têm taxa de aprovação maior que mensais',
  'Capa do calendário com nome do cliente aumenta a sensação de cuidado',
]

export const INITIAL_LINKS: ClientCalendarLink[] = [
  {
    id: 'link-1',
    title: 'Campanha de Matrículas 2026',
    clientName: 'MidiaViva.ai',
    brandName: 'MidiaViva.ai',
    slug: 'mudarcurso-matriculas-2026',
    postsCount: 12,
    status: 'active',
    createdAt: 'Hoje',
    passwordProtected: true,
    approvalRate: '85%',
    lastActivity: 'Há 20 min',
  },
  {
    id: 'link-2',
    title: 'Divulgação 36ª Copa Rotary / Cresol',
    clientName: 'Comissão Central',
    brandName: '36 Copa Rotary/Cresol 2026',
    slug: 'copa-rotary-cresol-2026',
    postsCount: 8,
    status: 'active',
    createdAt: 'Ontem',
    passwordProtected: false,
    approvalRate: '100%',
    lastActivity: 'Ontem às 18:30',
  },
  {
    id: 'link-3',
    title: 'Semana das Profissões Lucrativas',
    clientName: 'Conectinove Franchising',
    brandName: 'Conectinove Profissões Lucrativas',
    slug: 'conectinove-profissoes-lucrativas',
    postsCount: 15,
    status: 'draft',
    createdAt: '3 dias atrás',
    passwordProtected: true,
    approvalRate: '0%',
    lastActivity: '3 dias atrás',
  },
]

/** Carrega os links salvos; cai no conjunto de exemplo quando não há nada válido. */
export function loadStoredLinks(): ClientCalendarLink[] {
  try {
    const saved = localStorage.getItem(LINKS_STORAGE_KEY)
    if (saved) {
      const parsed = JSON.parse(saved)
      if (Array.isArray(parsed) && parsed.length > 0) return parsed as ClientCalendarLink[]
    }
  } catch {
    /* JSON inválido — usa o exemplo */
  }
  return INITIAL_LINKS
}

/** Slug de link de aprovação a partir do título (ex: "Calendário Setembro" -> "calendario-setembro"). */
export function slugifyCalendarTitle(title: string): string {
  return title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
}

/** Persiste os links (best-effort: falha silenciosa não quebra a página). */
export function persistLinks(links: ClientCalendarLink[]): void {
  try {
    localStorage.setItem(LINKS_STORAGE_KEY, JSON.stringify(links))
  } catch {
    /* storage indisponível — segue sem persistir */
  }
}
