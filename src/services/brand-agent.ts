// Cliente do agente nativo de MARCA (slug: brand-agent) — rota fina do hook
// pocketbase/hooks/brand_agent.js, mesmo padrão de studio-agent.ts / course-agent.ts.
import pb from '@/lib/pocketbase/client'

export interface BrandAgentChatResult {
  conversation_id: string
  content: string
  message_id: string
  citations?: unknown[]
}

export type BrandAgentArea = 'logos' | 'guias' | 'fashion' | 'redes'

export const sendBrandAgentChat = (
  message: string,
  conversationId?: string | null,
  context?: string,
) =>
  pb.send<BrandAgentChatResult>('/backend/v1/ai/brand-chat', {
    method: 'POST',
    body: JSON.stringify({
      message,
      conversation_id: conversationId,
      context: context ?? undefined,
    }),
    headers: { 'Content-Type': 'application/json' },
  })
