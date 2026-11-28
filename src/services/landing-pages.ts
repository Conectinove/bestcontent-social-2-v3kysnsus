// Tipos e operações das landing pages de alta conversão (/app/pages).
// Reusa a coleção portal_pages (blocos JSON de seção de conversão) —
// a coleção e as regras já existem (migration 0115); leads em landing_leads (0132).
import type { CSSProperties } from 'react'
import pb, { pb as pbNamed } from '@/lib/pocketbase/client'
// GUARDA: manter o duplo export (default + nomeado pb) — regressão recorrente.
void pbNamed

export type LandingSectionKind =
  | 'hero'
  | 'benefits'
  | 'social-proof'
  | 'testimonials'
  | 'faq'
  | 'cta'
  | 'capture-form'

export interface LandingSectionStyle {
  /** Tamanho do título da seção. */
  fontSize?: 'sm' | 'md' | 'lg' | 'xl'
  /** Peso da fonte do título. */
  fontWeight?: 'normal' | 'semibold' | 'bold' | 'extrabold'
  /** Espaçamento vertical (padding) em px. */
  paddingY?: number
  /** Alinhamento do conteúdo. */
  align?: 'left' | 'center'
  /** Cor de fundo própria da seção (hex). */
  bgColor?: string
  /** Cor do texto própria da seção (hex). */
  textColor?: string
}

export interface LandingSection {
  id: string
  type: LandingSectionKind
  heading: string
  subheading?: string
  items?: { title: string; text: string }[]
  stats?: { label: string; value: string }[]
  image?: string
  ctaLabel?: string
  ctaUrl?: string
  buttonColor?: string
  /** Ajustes avançados de estilo por seção (persistem no JSON de sections). */
  style?: LandingSectionStyle
}

export interface LandingPageRecord {
  id: string
  title: string
  slug: string
  is_visible: boolean
  brand: string
  sections: LandingSection[]
  created: string
  updated: string
}

/** Conta leads de uma página (coleção landing_leads, migration 0132). */
export async function countLandingLeads(pageId: string): Promise<number> {
  try {
    const res = await pb.collection('landing_leads').getList(1, 1, {
      filter: `portal_page = "${pageId}"`,
    })
    return res.totalItems
  } catch {
    return 0
  }
}

/** Submete um lead do formulário público da landing (rota pública, sem auth). */
export async function submitLandingLead(pageId: string, name: string, email: string) {
  return pb.send(`/backend/v1/landing/lead/${encodeURIComponent(pageId)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email }),
  })
}

/** Lista os leads de uma página do dono (rota autenticada do hook). */
export async function listLandingLeads(pageId: string): Promise<{
  count: number
  leads: { id: string; name: string; email: string; created: string }[]
}> {
  const res = await pb.send<{
    count: number
    leads: { id: string; name: string; email: string; created: string }[]
  }>(`/backend/v1/landing/leads/${encodeURIComponent(pageId)}`, { method: 'GET' })
  return { count: res?.count || 0, leads: res?.leads || [] }
}

/** Cria uma landing page nova (draft, não publicada). */
export async function createLandingPage(
  brandId: string,
  userId: string,
  title: string,
  sections: LandingSection[] = [],
): Promise<LandingPageRecord> {
  const slug = slugify(title) || `landing-${Date.now()}`
  const rec = (await pb.collection('portal_pages').create({
    user: userId,
    brand: brandId,
    title: title.slice(0, 120),
    slug,
    content: { kind: 'landing', sections },
    sort_order: 9999,
    is_visible: false,
  })) as Record<string, unknown>
  return mapLandingRecord(rec)
}

/** Atualiza título/seções/publicação de uma landing. */
export async function updateLandingPage(
  pageId: string,
  data: Partial<{ title: string; sections: LandingSection[]; is_visible: boolean }>,
): Promise<LandingPageRecord> {
  const rec = (await pb.collection('portal_pages').update(pageId, data)) as Record<string, unknown>
  return mapLandingRecord(rec)
}

/** Exclui a landing page (e leads apagam em cascata). */
export async function deleteLandingPage(pageId: string): Promise<void> {
  await pb.collection('portal_pages').delete(pageId)
}

/** Carrega uma landing page do usuário por id. */
export async function getLandingPage(pageId: string): Promise<LandingPageRecord | null> {
  try {
    const rec = (await pb.collection('portal_pages').getOne(pageId)) as Record<string, unknown>
    return mapLandingRecord(rec)
  } catch {
    return null
  }
}

/** Lista todas as landing pages (kind=landing) de uma marca. */
export async function listLandingPages(brandId: string): Promise<LandingPageRecord[]> {
  try {
    const recs = (await pb.collection('portal_pages').getFullList({
      filter: `brand = "${brandId}"`,
      sort: '-updated',
    })) as Record<string, unknown>[]
    return recs.map(mapLandingRecord).filter((r) => r.sections.length > 0 || true)
  } catch (err) {
    console.error('listLandingPages: falha ao carregar', err)
    throw err instanceof Error ? err : new Error('Erro ao carregar landing pages')
  }
}

export function sectionStyleToCss(style?: LandingSectionStyle): CSSProperties {
  return {
    backgroundColor: style?.bgColor || undefined,
    color: style?.textColor || undefined,
    paddingTop: style?.paddingY !== undefined ? `${style.paddingY}px` : undefined,
    paddingBottom: style?.paddingY !== undefined ? `${style.paddingY}px` : undefined,
    textAlign: style?.align || undefined,
  }
}

export function mapLandingRecord(rec: Record<string, unknown>): LandingPageRecord {
  let sections: LandingSection[] = []
  try {
    const raw = typeof rec.content === 'string' ? JSON.parse(rec.content) : rec.content
    if (raw && typeof raw === 'object' && Array.isArray(raw.sections)) sections = raw.sections
  } catch {
    sections = []
  }
  return {
    id: String(rec.id || ''),
    title: String(rec.title || ''),
    slug: String(rec.slug || ''),
    is_visible: Boolean(rec.is_visible),
    brand: String(rec.brand || ''),
    sections,
    created: String(rec.created || ''),
    updated: String(rec.updated || ''),
  }
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100)
}
