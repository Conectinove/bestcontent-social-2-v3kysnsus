// Cliente do agente nativo de CURSOS (slug: course-agent) — rota fina do hook
// pocketbase/hooks/course_agent.js, mesmo padrão de studio-agent.ts.
import pb from '@/lib/pocketbase/client'

export interface CourseAgentChatResult {
  conversation_id: string
  content: string
  message_id: string
  citations?: unknown[]
}

export interface CourseAgentChatInput {
  message: string
  conversationId?: string | null
  /** Contexto do curso/módulo/aula abertos no estúdio (texto curto). */
  context?: string
}

export const sendCourseAgentChat = ({ message, conversationId, context }: CourseAgentChatInput) =>
  pb.send<CourseAgentChatResult>('/backend/v1/ai/course-chat', {
    method: 'POST',
    body: JSON.stringify({ message, conversation_id: conversationId, context }),
    headers: { 'Content-Type': 'application/json' },
  })

// ---------------------------------------------------------------------------
// Ação proposta pelo agente (bloco [AÇÃO] do systemPrompt) e aplicação REAL
// nos registros de ctlabs_courses — o admin confirma na UI antes de aplicar.
// ---------------------------------------------------------------------------

export type CourseAgentActionOp = 'criar_curso' | 'atualizar_curso' | 'publicar' | 'despublicar'

export interface CourseAgentAction {
  op: CourseAgentActionOp
  title?: string
  description?: string
  category?: string
  lessons: string[]
}

/** Extrai o bloco [AÇÃO] da resposta do agente, se houver (e o remove do texto). */
export function parseCourseAgentAction(raw: string): {
  text: string
  action: CourseAgentAction | null
} {
  const marker = '[AÇÃO]'
  const idx = raw.indexOf(marker)
  if (idx === -1) return { text: raw.trim(), action: null }

  const text = raw.slice(0, idx).trim()
  const block = raw
    .slice(idx + marker.length)
    .split(/\n(?=[a-zA-Z_]+:)/)
    .map((l) => l.trim())
    .filter(Boolean)

  const get = (key: string) => {
    const line = block.find((l) => l.toLowerCase().startsWith(`${key}:`))
    return line ? line.slice(key.length + 1).trim() : ''
  }

  const opRaw = get('op').toLowerCase().replace(/\s+/g, '_')
  const validOps: CourseAgentActionOp[] = [
    'criar_curso',
    'atualizar_curso',
    'publicar',
    'despublicar',
  ]
  if (!validOps.includes(opRaw as CourseAgentActionOp)) return { text, action: null }

  const lessons = get('aulas')
    .split(';')
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 20)

  return {
    text,
    action: {
      op: opRaw as CourseAgentActionOp,
      title: get('titulo') || undefined,
      description: get('descricao') || undefined,
      category: get('categoria') || undefined,
      lessons,
    },
  }
}
