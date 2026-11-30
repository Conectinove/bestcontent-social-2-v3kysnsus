import React, { useEffect, useRef, useState } from 'react'
import { Bot, Send, X, Loader2, ClipboardCheck, Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { toast } from '@/hooks/use-toast'
import { sendCourseAgentChat } from '@/services/course-agent'

interface CourseAgentMessage {
  id: string
  role: 'user' | 'agent'
  text: string
}

interface ActionProposal {
  operacao: string
  body: string
  confirmed: boolean
}

/** Extrai blocos [AÇÃO] ... [/AÇÃO] do texto do agente (padrão goodbarber-skills). */
export function parseActionBlocks(text: string): {
  cleanText: string
  proposals: ActionProposal[]
} {
  const proposals: ActionProposal[] = []
  const cleanText = text.replace(/\[AÇÃO\]([\s\S]*?)\[\/AÇÃO\]/g, (_m, body: string) => {
    const operacao = /operacao:\s*(\S+)/.exec(body)?.[1] || 'acao'
    proposals.push({ operacao, body: body.trim(), confirmed: false })
    return ''
  })
  return { cleanText: cleanText.trim(), proposals }
}

interface CourseAgentPanelProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Contexto opcional (curso aberto no editor) enviado ao agente. */
  context?: string
}

export const CourseAgentPanel: React.FC<CourseAgentPanelProps> = ({
  open,
  onOpenChange,
  context,
}) => {
  const [messages, setMessages] = useState<CourseAgentMessage[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [conversationId, setConversationId] = useState<string | null>(null)
  const [confirmedOps, setConfirmedOps] = useState<Record<string, boolean>>({})
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight })
  }, [messages, loading])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onOpenChange(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onOpenChange])

  const handleSubmit = async () => {
    const text = input.trim()
    if (!text || loading) return
    setInput('')
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text }])
    setLoading(true)
    try {
      const res = await sendCourseAgentChat(text, conversationId, context || undefined)
      if (res.conversation_id) setConversationId(res.conversation_id)
      setMessages((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, role: 'agent', text: res.content || '' },
      ])
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Falha ao falar com o agente de cursos.'
      toast({ title: 'Agente de Cursos', description: message, variant: 'destructive' })
    } finally {
      setLoading(false)
    }
  }

  const lastAgentMessage = [...messages].reverse().find((m) => m.role === 'agent')
  const lastParsed =
    lastAgentMessage && !loading
      ? parseActionBlocks(lastAgentMessage.text)
      : { cleanText: '', proposals: [] as ActionProposal[] }

  const handleConfirm = (proposal: ActionProposal) => {
    setConfirmedOps((prev) => ({ ...prev, [proposal.operacao + proposal.body]: true }))
    toast({
      title: 'Ação confirmada',
      description: `Proposta "${proposal.operacao}" registrada. O agente pedirá a leitura de volta após a aplicação.`,
    })
  }

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Agente de Cursos (IA)"
        className="flex h-full w-full max-w-md flex-col border-l border-purple-500/30 bg-slate-950 text-slate-100 shadow-2xl"
      >
        <div className="flex items-center gap-2 border-b border-slate-800 px-4 py-3">
          <Bot className="h-5 w-5 text-purple-400" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold">Agente de Cursos (IA)</p>
            <p className="truncate text-[11px] text-slate-400">
              Propostas de escrita em bloco [AÇÃO], com confirmação
            </p>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-slate-400 hover:text-white"
            onClick={() => onOpenChange(false)}
            aria-label="Fechar painel do agente"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
          {messages.length === 0 && !loading && (
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 text-xs leading-relaxed text-slate-300">
              <p className="mb-2 font-bold text-purple-300">Como funciona</p>
              <p>
                Peça para criar, editar, duplicar, publicar ou estruturar um curso. Toda escrita
                chega como <b>proposta</b> em bloco [AÇÃO] — nada é aplicado sem sua confirmação.
              </p>
            </div>
          )}

          {messages.map((m) => {
            const parsed = m.role === 'agent' ? parseActionBlocks(m.text) : null
            return (
              <div
                key={m.id}
                className={
                  m.role === 'user'
                    ? 'ml-8 rounded-2xl rounded-br-sm bg-purple-600 px-4 py-2.5 text-sm whitespace-pre-wrap'
                    : 'mr-8 rounded-2xl rounded-bl-sm bg-slate-900 px-4 py-2.5 text-sm whitespace-pre-wrap'
                }
              >
                {parsed ? parsed.cleanText : m.text}
                {parsed && parsed.proposals.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {parsed.proposals.map((p) => {
                      const key = p.operacao + p.body
                      const isConfirmed = confirmedOps[key]
                      return (
                        <div
                          key={key}
                          className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3"
                        >
                          <p className="mb-1 flex items-center gap-1.5 text-[11px] font-bold text-amber-300">
                            <ClipboardCheck className="h-3.5 w-3.5" />
                            Proposta: {p.operacao}
                          </p>
                          <pre className="mb-2 max-h-40 overflow-auto whitespace-pre-wrap text-[11px] leading-snug text-amber-100/90">
                            {p.body}
                          </pre>
                          <Button
                            size="sm"
                            disabled={isConfirmed}
                            onClick={() => handleConfirm(p)}
                            className="h-7 bg-amber-500 text-xs font-bold text-slate-950 hover:bg-amber-400"
                          >
                            {isConfirmed ? (
                              <>
                                <Check className="mr-1 h-3 w-3" /> Confirmada
                              </>
                            ) : (
                              'Confirmar aplicação'
                            )}
                          </Button>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}

          {loading && (
            <div className="mr-8 flex items-center gap-2 rounded-2xl bg-slate-900 px-4 py-2.5 text-sm text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin" />
              Pensando...
            </div>
          )}

          {!loading &&
            lastParsed.proposals.length > 0 &&
            lastAgentMessage === messages[messages.length - 1] && (
              <p className="text-center text-[10px] text-slate-500">
                Confirme a proposta acima para registrá-la como aprovada nesta conversa.
              </p>
            )}
        </div>

        <form
          className="flex items-center gap-2 border-t border-slate-800 p-3"
          onSubmit={(e) => {
            e.preventDefault()
            handleSubmit()
          }}
        >
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ex.: crie um curso de Instagram para iniciantes"
            disabled={loading}
            className="bg-slate-900 border-slate-700 text-sm"
            aria-label="Mensagem para o agente de cursos"
          />
          <Button
            type="submit"
            size="icon"
            disabled={loading || !input.trim()}
            className="h-9 w-9 shrink-0 bg-purple-600 hover:bg-purple-500"
            aria-label="Enviar mensagem"
          >
            <Send className="h-4 w-4" />
          </Button>
        </form>
      </div>
    </div>
  )
}

export default CourseAgentPanel
