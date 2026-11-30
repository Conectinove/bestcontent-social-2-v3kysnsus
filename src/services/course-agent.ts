// Cliente do agente nativo de CURSOS (slug: course-agent) — rota fina do hook
// pocketbase/hooks/course_agent.js, mesmo padrão de studio-agent.ts.
import pb from '@/lib/pocketbase/client'

export interface CourseAgentChatResult {
  conversation_id: string
  content: string
  message_id: string
  citations?: unknown[]
}

export const sendCourseAgentChat = (
  message: string,
  conversationId?: string | null,
  context?: string,
) =>
  pb.send<CourseAgentChatResult>('/backend/v1/ai/course-chat', {
    method: 'POST',
    body: JSON.stringify({
      message,
      conversation_id: conversationId,
      context: context ?? undefined,
    }),
    headers: { 'Content-Type': 'application/json' },
  })
