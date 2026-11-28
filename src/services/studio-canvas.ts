/**
 * Serviço de persistência do Canvas do Studio.
 *
 * O estado dos elementos do canvas (texto, imagem, formas) vive no snapshot de
 * versões de edição (studio_edit_versions), no campo text_layers — o mesmo
 * campo usado pelo editor avançado. Sem migration nova.
 */

import { pb, pb as pbNamed } from '@/lib/pocketbase/client'

// Guarda de regressão: mantém o export nomeado `pb` vivo (27× já perdido).
void pbNamed

import type { StudioCreationRecord } from './ai-studio'
import {
  buildTargetKey,
  listEditVersions,
  saveEditVersion,
  type StudioEditVersionRecord,
  type TextLayer,
} from './studio-edit-versions'

export * from './studio-edit-versions'

/**
 * Elemento de canvas: superfície do tipo Canva simplificado, com posição em %,
 * tamanho em %, rotação, cor e conteúdo por tipo (texto/imagem/forma).
 * Interface AUTÔNOMA (não estende TextLayer, que tem índice de assinatura
 * unknown e colapsaria os campos para unknown em um Omit/extends) — na borda
 * de salvamento é convertida explicitamente para TextLayer.
 */
export interface CanvasElement {
  id: string
  /** Posição do centro do elemento, em % da superfície. */
  x: number
  y: number
  /** Tipo do elemento. */
  type: 'text' | 'image' | 'rect' | 'circle'
  /** Conteúdo do texto (opcional: formas e imagens não têm texto). */
  text?: string
  /** Cor de fundo (formas) ou do texto. */
  color?: string
  /** Para elementos de imagem. */
  src?: string
  /** Para formas. */
  shape?: 'rect' | 'circle'
  /** Largura/altura em % da superfície. */
  w: number
  h: number
  /** Rotação em graus. */
  rot?: number
  align?: 'left' | 'center' | 'right'
  fontWeight?: string
  fontSize?: number
}

/** Converte um TextLayer/unknown em CanvasElement seguro (casts explícitos). */
function toCanvasElement(raw: unknown): CanvasElement | null {
  if (!raw || typeof raw !== 'object') return null
  const rec = raw as Record<string, unknown>
  const num = (v: unknown, d: number) => (typeof v === 'number' && !Number.isNaN(v) ? v : d)
  return {
    id:
      typeof rec.id === 'string'
        ? rec.id
        : `el-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    text: typeof rec.text === 'string' ? rec.text : undefined,
    x: num(rec.x, 50),
    y: num(rec.y, 50),
    w: num(rec.w, 20),
    h: num(rec.h, 10),
    rot: num(rec.rot, 0),
    fontSize: num(rec.fontSize, 24),
    color: typeof rec.color === 'string' ? rec.color : '#ffffff',
    shape: rec.shape === 'circle' ? 'circle' : rec.shape === 'rect' ? 'rect' : undefined,
    src: typeof rec.src === 'string' ? rec.src : undefined,
    align: rec.align === 'left' || rec.align === 'right' ? rec.align : 'center',
    fontWeight: typeof rec.fontWeight === 'string' ? rec.fontWeight : '700',
    type:
      rec.type === 'image' || rec.type === 'rect' || rec.type === 'circle'
        ? (rec.type as CanvasElement['type'])
        : 'text',
  }
}

/** Busca os elementos do canvas salvos para uma criação do Studio (última versão). */
export async function loadCanvasElements(creation: StudioCreationRecord): Promise<CanvasElement[]> {
  const targetKey = buildTargetKey('creation', creation.id || creation.title || 'sem-titulo')
  if (!targetKey) return []
  try {
    const versions = await listEditVersions(targetKey, 1)
    if (!versions.length) return []
    const layers = (versions[0]?.text_layers ?? []) as unknown[]
    return layers.map(toCanvasElement).filter((e): e is CanvasElement => e !== null)
  } catch (err) {
    console.warn('Erro ao carregar canvas do material:', err)
    return []
  }
}

/** Salva a composição atual do canvas como nova versão de edição. */
export async function saveCanvasComposition(
  creation: StudioCreationRecord,
  elements: CanvasElement[],
): Promise<StudioEditVersionRecord | null> {
  const targetKey = buildTargetKey('creation', creation.id || creation.title || 'sem-titulo')
  if (!targetKey) return null
  return saveEditVersion({
    targetKey,
    title: `Canvas — ${creation.title || 'material'}`,
    // Canvas não altera o AdvancedCustomizationState: settings vazio no snapshot
    settings: null as never,
    textLayers: elements as unknown as TextLayer[],
    aspectRatio: creation.aspect_ratio || '16:9',
    previewUrl: creation.preview_url,
  })
}
