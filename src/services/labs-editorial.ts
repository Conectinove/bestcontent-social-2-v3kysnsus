import { pb } from '@/lib/pocketbase/client'

/**
 * Conteúdo editorial da página /app/labs (MidiaViva Labs).
 *
 * Coleção `labs_editorial_content` (migration 0196): registro único `key =
 * 'default'` com o JSON `sections` — leitura pública, escrita só admin
 * (checada server-side no hook labs_editorial.js). Sem registro salvo, a
 * página usa o conteúdo embutido (fallback em LabsPage).
 */

export type LabsSectionKey =
  | 'hero'
  | 'laboratorio'
  | 'destaques'
  | 'artigos'
  | 'brandkit'
  | 'seo'
  | 'footer'

export interface LabsEditorialSection {
  title?: string
  subtitle?: string
  description?: string
  visible?: boolean
  items?: LabsEditorialItem[]
}

/** Item editorial ("Esta Semana nos Labs" e "Artigos & Ensaios"). */
export interface LabsEditorialItem {
  id?: string
  date?: string
  title?: string
  summary?: string
  image?: string
  url?: string
  category?: string
  author?: string
  readTime?: string
  targetRoute?: string
  featured?: boolean
}

export type LabsEditorialSections = Partial<Record<LabsSectionKey, LabsEditorialSection>>

/** Alias consumido pelo hook use-labs-editorial (mesma forma de seção). */
export type LabsSectionOverride = LabsEditorialSection

/** Chaves de seção editoriais, na ordem de exibição na página. */
export const LABS_SECTION_KEYS: LabsSectionKey[] = [
  'hero',
  'laboratorio',
  'destaques',
  'artigos',
  'brandkit',
  'seo',
  'footer',
]

const ENDPOINT = '/backend/v1/labs/editorial'
const MAX_SECTIONS = 50

/** Copia campos por lista escrita de nomes (nunca espalhar JSON vindo de fora). */
const ITEM_FIELDS = [
  'id',
  'date',
  'title',
  'summary',
  'image',
  'url',
  'category',
  'author',
  'readTime',
  'targetRoute',
  'featured',
] as const

export function sanitizeSections(raw: unknown): LabsEditorialSections {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: LabsEditorialSections = {}
  for (const key of LABS_SECTION_KEYS) {
    const s = (raw as Record<string, unknown>)[key]
    if (!s || typeof s !== 'object' || Array.isArray(s)) continue
    const src = s as Record<string, unknown>
    const entry: LabsEditorialSection = {}
    if (typeof src.title === 'string') entry.title = src.title.slice(0, 500)
    if (typeof src.subtitle === 'string') entry.subtitle = src.subtitle.slice(0, 500)
    if (typeof src.description === 'string') entry.description = src.description.slice(0, 2000)
    if (typeof src.visible === 'boolean') entry.visible = src.visible
    if (Array.isArray(src.items)) {
      entry.items = src.items.slice(0, 100).map((it) => {
        const item: LabsEditorialItem = {}
        if (it && typeof it === 'object') {
          for (const f of ITEM_FIELDS) {
            const v = (it as Record<string, unknown>)[f]
            if (f === 'featured') {
              if (v === true) item.featured = true
            } else if (typeof v === 'string') {
              item[f] = v.slice(0, 2000)
            }
          }
        }
        return item
      })
    }
    out[key] = entry
  }
  return out
}

/** Busca o conteúdo editorial salvo (público). null = nunca editado, usa fallback. */
export async function fetchLabsEditorial(): Promise<{
  sections: LabsEditorialSections | null
  updated?: string
}> {
  const res = await pb.send<{ sections: unknown; updated?: string }>(ENDPOINT, { method: 'GET' })
  return {
    sections: res.sections ? sanitizeSections(res.sections) : null,
    updated: res.updated,
  }
}

/** Salva o conteúdo editorial (só admin — o hook recusa quem não é). */
export async function saveLabsEditorial(
  sections: LabsEditorialSections,
): Promise<{ success: boolean; sections: LabsEditorialSections }> {
  const keys = Object.keys(sections)
  if (keys.length > MAX_SECTIONS) {
    throw new Error('Conteúdo editorial muito grande.')
  }
  const res = await pb.send<{ success: boolean; sections: unknown }>(ENDPOINT, {
    method: 'POST',
    body: { sections },
  })
  return { success: res.success === true, sections: sanitizeSections(res.sections) }
}
