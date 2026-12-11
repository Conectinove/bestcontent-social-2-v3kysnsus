// Cliente da geração avançada de estrutura de curso (frente 2).
// Passa pelo agente nativo "studio-agent" (Skip Cloud) — rota fina
// /backend/v1/ai/studio-chat em pocketbase/hooks/studio_agent.js.
// NADA de endpoint hand-rolled novo e NADA de conectores no frontend.
import pb from '@/lib/pocketbase/client'
import { sendStudioAgentChat } from '@/services/studio-agent'
import type { SecondBrainBlock, SecondBrainModule } from '@/services/second-brain'
import { DEFAULT_LESSON_META } from '@/components/studio/lesson-advanced'

export interface CourseGenerationRequest {
  /** Tema/objetivo do curso, em palavras do usuário. */
  topic: string
  /** Público-alvo opcional (ex.: "iniciantes absolutos"). */
  audience?: string
  /** Quantidade desejada de módulos (2–8). */
  moduleCount?: number
}

export interface CourseGenerationProgress {
  stage: 'topic' | 'modules' | 'lessons' | 'done'
  /** Rótulo exibido na UI ("Gerando módulos…"). */
  label: string
  /** Módulos já confirmados (para progresso incremental na UI). */
  modulesDone: number
  modulesTotal: number
}

export interface GeneratedLesson {
  title: string
  description: string
  duration_min: number
}

export interface GeneratedModule {
  title: string
  description: string
  lessons: GeneratedLesson[]
}

export interface CourseGenerationResult {
  title: string
  description: string
  modules: GeneratedModule[]
}

const MAX_MODULES = 8
const MAX_LESSONS_PER_MODULE = 8

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = Math.round(Number(value))
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, n))
}

/** Extrai o primeiro objeto JSON de um texto (tolera ```json fences e prosa). */
export function extractJson(text: string): unknown {
  const cleaned = String(text || '')
    .replace(/```json/gi, '```')
    .trim()
  const fenced = cleaned.match(/```([\s\S]*?)```/)
  const candidates = [fenced?.[1], cleaned].filter(Boolean) as string[]
  for (const candidate of candidates) {
    const start = candidate.indexOf('{')
    if (start === -1) continue
    for (let end = candidate.length; end > start; end--) {
      if (candidate[end - 1] !== '}') continue
      try {
        return JSON.parse(candidate.slice(start, end))
      } catch {
        /* tenta janela menor */
      }
    }
  }
  return null
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback
}

function parseModules(payload: unknown): GeneratedModule[] {
  const root = (payload || {}) as Record<string, unknown>
  const rawModules = Array.isArray(root.modules) ? root.modules : []
  const out: GeneratedModule[] = []
  for (const raw of rawModules.slice(0, MAX_MODULES)) {
    const m = (raw || {}) as Record<string, unknown>
    const rawLessons = Array.isArray(m.lessons) ? m.lessons : []
    const lessons: GeneratedLesson[] = []
    for (const rawLesson of rawLessons.slice(0, MAX_LESSONS_PER_MODULE)) {
      const l = (rawLesson || {}) as Record<string, unknown>
      const title = asString(l.title || l.titulo)
      if (!title) continue
      lessons.push({
        title: title.slice(0, 200),
        description: asString(l.description || l.descricao).slice(0, 600),
        duration_min: clampInt(l.duration_min, 0, 600, 0),
      })
    }
    const title = asString(m.title || m.titulo)
    if (!title && lessons.length === 0) continue
    out.push({
      title: title.slice(0, 200) || `Módulo ${out.length + 1}`,
      description: asString(m.description || m.descricao).slice(0, 600),
      lessons,
    })
  }
  return out
}

function buildPrompt(request: CourseGenerationRequest): string {
  const moduleCount = clampInt(request.moduleCount, 2, MAX_MODULES, 4)
  const audience = asString(request.audience)
  return [
    'Você é o planejador pedagógico do MudarCurso. Gere a ESTRUTURA COMPLETA de um curso.',
    'Responda SOMENTE com um objeto JSON válido, sem texto fora dele, neste formato:',
    '{"title":"...","description":"...","modules":[{"title":"...","description":"...","lessons":[{"title":"...","description":"...","duration_min":40}]}]}',
    `- Tema/objetivo do curso: ${request.topic}`,
    audience ? `- Público-alvo: ${audience}` : '- Público-alvo: adultos em transição de carreira.',
    `- Quantidade de módulos: ${moduleCount}`,
    '- Cada módulo: 3 a 6 aulas com títulos objetivos e descrição de 1 frase.',
    '- duration_min = duração estimada da aula em minutos (20 a 90).',
    '- Linguagem: português do Brasil, tom prático e acessível.',
    '- Não invente campos além do formato informado.',
  ].join('\n')
}

/** Gera a estrutura completa (módulos + aulas) com progresso por estágio. */
export async function generateCourseStructure(
  request: CourseGenerationRequest,
  onProgress?: (progress: CourseGenerationProgress) => void,
): Promise<CourseGenerationResult> {
  onProgress?.({
    stage: 'topic',
    label: 'Interpretando o tema do curso…',
    modulesDone: 0,
    modulesTotal: 0,
  })

  const res = await sendStudioAgentChat(buildPrompt(request))
  const parsed = extractJson(res?.content || '')
  const modules = parseModules(parsed)

  onProgress?.({
    stage: 'modules',
    label: 'Estruturando módulos e aulas…',
    modulesDone: Math.min(modules.length, 3),
    modulesTotal: modules.length,
  })

  if (modules.length === 0) {
    throw new Error('A IA não retornou uma estrutura válida. Tente reformular o tema.')
  }

  onProgress?.({
    stage: 'lessons',
    label: `Organizando aulas de ${modules.length} módulos…`,
    modulesDone: modules.length,
    modulesTotal: modules.length,
  })

  return {
    title: asString((parsed as Record<string, unknown>)?.title, request.topic).slice(0, 200),
    description: asString((parsed as Record<string, unknown>)?.description).slice(0, 600),
    modules,
  }
}

/**
 * Converte UM módulo gerado pela IA nos blocos de aula do editor MagicAuthor
 * (cada aula = bloco título com metadata.lesson; 1ª aula já vem publicada).
 */
export function generatedModuleToBlocks(mod: GeneratedModule): SecondBrainBlock[] {
  const now = Date.now()
  return mod.lessons.map((lesson, lIdx): SecondBrainBlock => {
    const lessonMeta = {
      ...DEFAULT_LESSON_META,
      status: lIdx === 0 ? ('publicada' as const) : ('rascunho' as const),
      duration_min: lesson.duration_min,
    }
    return {
      id: `gen-les-${now}-${lIdx}`,
      type: 'title' as const,
      level: 2 as const,
      content: lesson.title,
      caption: lesson.description,
      metadata: { lesson: lessonMeta },
      aiGenerated: true,
    }
  })
}

/** Converte a estrutura gerada em módulos/blocos editáveis do editor. */
export function generatedToModules(result: CourseGenerationResult): SecondBrainModule[] {
  return result.modules.map((mod, mIdx) => ({
    id: `gen-mod-${Date.now()}-${mIdx}`,
    title: mod.title,
    description: mod.description,
    blocks: generatedModuleToBlocks(mod),
  }))
}

/** Regera UM módulo isolado, mantendo o restante da estrutura. */
export async function regenerateModule(
  moduleTitle: string,
  courseTopic: string,
): Promise<GeneratedModule> {
  const prompt = [
    'Você é o planejador pedagógico do MudarCurso. Regera APENAS UM módulo de curso.',
    'Responda SOMENTE com um objeto JSON válido:',
    '{"title":"...","description":"...","lessons":[{"title":"...","description":"...","duration_min":40}]}',
    `- Tema geral do curso: ${courseTopic}`,
    `- Módulo a regerar: ${moduleTitle}`,
    '- 3 a 6 aulas, títulos objetivos, descrição de 1 frase, duration_min entre 20 e 90.',
    '- Português do Brasil, tom prático.',
  ].join('\n')
  const res = await sendStudioAgentChat(prompt)
  const parsed = extractJson(String(res?.content || ''))
  const root = (parsed || {}) as Record<string, unknown>
  const single = parseModules({ modules: [root] })
  if (single.length === 0) {
    throw new Error('A IA não retornou um módulo válido. Tente novamente.')
  }
  return single[0]
}
