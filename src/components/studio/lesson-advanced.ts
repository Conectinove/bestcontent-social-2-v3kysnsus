import type { SecondBrainBlock } from '@/services/second-brain'

/**
 * lesson-advanced.ts — metadados de controle avançado de aula (frente 3).
 * Vivem DENTRO do json de módulos/blocos (second_brain_docs.modules e
 * ctlabs_courses.items não precisam de migration: metadata é campo json livre
 * do bloco). Uma "aula" aqui = bloco do tipo título com metadata.lesson.
 */

export type LessonStatus = 'rascunho' | 'publicada'

export interface LessonMeta {
  status: LessonStatus
  /** Duração estimada em minutos (0 = não informada). */
  duration_min: number
  /**
   * Pré-requisito em sequência: quando true, a aula só desbloqueia para o
   * aluno depois que a aula anterior for concluída (course_progress).
   */
  prerequisite: boolean
}

export const DEFAULT_LESSON_META: LessonMeta = {
  status: 'rascunho',
  duration_min: 0,
  prerequisite: true,
}

export function getLessonMeta(block?: SecondBrainBlock | null): LessonMeta {
  const raw = (block?.metadata as Record<string, unknown> | undefined)?.lesson as
    | Record<string, unknown>
    | undefined
  return {
    status: raw?.status === 'publicada' ? 'publicada' : 'rascunho',
    duration_min: Math.max(0, Math.round(Number(raw?.duration_min || 0))),
    prerequisite: raw?.prerequisite !== false,
  }
}

export function isLessonPublished(block?: SecondBrainBlock | null): boolean {
  return getLessonMeta(block).status === 'publicada'
}

/** Bloco é considerado "aula" quando tem metadados de aula (gerados/rotulados). */
export function isLessonBlock(block?: SecondBrainBlock | null): boolean {
  return !!block && !!(block.metadata as Record<string, unknown> | undefined)?.lesson
}

export function withLessonMeta(block: SecondBrainBlock, meta: LessonMeta): SecondBrainBlock {
  return {
    ...block,
    metadata: { ...(block.metadata || {}), lesson: meta },
  }
}

export interface LessonModuleSummaryInfo {
  total: number
  published: number
  drafts: number
  totalMinutes: number
  /** Quantas aulas estão travadas na sequência (anterior não publicada). */
  locked: number
}

export function summarizeModuleLessons(blocks: SecondBrainBlock[]): LessonModuleSummaryInfo {
  let published = 0
  let drafts = 0
  let totalMinutes = 0
  let locked = 0
  let prevPublished = true
  for (const block of blocks) {
    if (!isLessonBlock(block)) continue
    const meta = getLessonMeta(block)
    if (meta.status === 'publicada') published += 1
    else drafts += 1
    totalMinutes += meta.duration_min
    if (meta.prerequisite && !prevPublished) locked += 1
    prevPublished = meta.status === 'publicada'
  }
  const total = published + drafts
  return { total, published, drafts, totalMinutes, locked }
}

/** Rótulo curto de duração (ex.: "1h20" ou "45 min"). */
export function formatLessonDuration(minutes: number): string {
  if (!minutes) return '—'
  if (minutes < 60) return `${minutes} min`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`
}
