import { useState, useEffect } from 'react'
import { Sparkles, Loader2, Send, User, Bot } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { ScrollArea } from '@/components/ui/scroll-area'
import { cn } from '@/lib/utils'
import { sendBrandAgentChat, type BrandAgentArea } from '@/services/brand-agent'

interface BrandAgentMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
}

export const BRAND_AGENT_AREA_LABEL: Record<BrandAgentArea, string> = {
  logos: 'Logos',
  guias: 'Guias de marca',
  fashion: 'Fashion',
  redes: 'Redes sociais',
}

const AREA_EXAMPLES: Record<BrandAgentArea, string[]> = {
  logos: [
    'Gere 3 conceitos de logo para uma marca de café artesanal',
    'Como aplicar minha logo em fundo violeta sem perder contraste?',
    'Liste as regras de área de proteção para o símbolo',
  ],
  guias: [
    'Monte um guia de marca em 5 seções',
    'Sugira uma paleta com 5 cores e hex',
    'Quais as boas práticas de tipografia para headlines?',
  ],
  fashion: [
    'Tendências de cor para camisetas neste semestre',
    'Combinações de material para merchandising premium',
    'Direção de estilo para ensaio fotográfico da marca',
  ],
  redes: [
    '3 ideias de post para lançamento (reels 9:16)',
    'Calendário de posts temático para 1 semana',
    'Hashtags para LinkedIn B2B',
  ],
}

export interface BrandAgentPanelProps {
  className?: string
  area: BrandAgentArea
  onAreaChange?: (area: BrandAgentArea) => void
  onClose?: () => void
  /** Prompt vindo de um painel de área (chip "Perguntar ao agente"). */
  seedPrompt?: string | null
  /** Chamado quando o seedPrompt foi consumido (limpa o estado no dono). */
  onSeedConsumed?: () => void
}

export function BrandAgentPanel({
  className,
  area,
  onAreaChange,
  onClose,
  seedPrompt,
  onSeedConsumed,
}: BrandAgentPanelProps) {
  const [messages, setMessages] = useState<BrandAgentMessage[]>([])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [conversationId, setConversationId] = useState<string | null>(null)
  const [scrollAnchor, setScrollAnchor] = useState<HTMLDivElement | null>(null)

  useEffect(() => {
    scrollAnchor?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, sending, scrollAnchor])

  // Chip de uma área deitou um prompt no painel: preenche o campo para envio.
  useEffect(() => {
    if (seedPrompt) {
      setInput(seedPrompt)
      onSeedConsumed?.()
    }
    // onSeedConsumed intencionalmente fora das deps: só reage ao seedPrompt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seedPrompt])

  const send = async (raw?: string) => {
    const text = (raw ?? input).trim()
    if (!text || sending) return
    setError(null)
    setInput('')
    const userMsg: BrandAgentMessage = { id: crypto.randomUUID(), role: 'user', content: text }
    setMessages((prev) => [...prev, userMsg])
    setSending(true)
    try {
      const res = await sendBrandAgentChat(text, conversationId)
      setConversationId(res.conversation_id)
      setMessages((prev) => [
        ...prev,
        {
          id: res.message_id || crypto.randomUUID(),
          role: 'assistant',
          content: res.content || '(resposta vazia)',
        },
      ])
    } catch (err: unknown) {
      const message =
        (err as { data?: { error?: string } })?.data?.error ||
        (err as Error)?.message ||
        'Não foi possível falar com o agente de marca agora. Tente novamente.'
      setError(message)
      setInput(text)
    } finally {
      setSending(false)
    }
  }

  return (
    <aside
      className={cn(
        'flex h-full flex-col bg-card border border-border rounded-2xl overflow-hidden',
        className,
      )}
      aria-label="Painel do Agente de Marca"
    >
      {/* Cabeçalho */}
      <header className="flex items-center gap-2 px-3 py-2.5 border-b border-border bg-muted/30">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Sparkles className="h-4 w-4" />
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold leading-tight">Agente de Marca</p>
          <p className="text-[11px] text-muted-foreground leading-tight truncate">
            {BRAND_AGENT_AREA_LABEL[area]} · conceitos, paletas, tendências e posts
          </p>
        </div>
        {onAreaChange && (
          <select
            aria-label="Selecionar área do agente"
            value={area}
            onChange={(e) => onAreaChange(e.target.value as BrandAgentArea)}
            className="text-[11px] rounded-md border border-border bg-background px-1.5 py-1 text-foreground"
          >
            {(Object.keys(BRAND_AGENT_AREA_LABEL) as BrandAgentArea[]).map((a) => (
              <option key={a} value={a}>
                {BRAND_AGENT_AREA_LABEL[a]}
              </option>
            ))}
          </select>
        )}
        {onClose && (
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-muted-foreground"
            onClick={onClose}
            aria-label="Fechar painel do agente"
          >
            ✕
          </Button>
        )}
      </header>

      {/* Corpo */}
      <div className="flex-1 min-h-0">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center gap-2 p-6 text-center">
            <Sparkles className="h-8 w-8 text-primary/50" />
            <p className="text-sm font-medium">
              {BRAND_AGENT_AREA_LABEL[area]} com o Agente de Marca
            </p>
            <p className="text-xs text-muted-foreground max-w-[240px]">
              Peça um conceito de logo, uma paleta, tendências fashion ou ideias de post — ele
              responde no contexto da sua marca.
            </p>
          </div>
        ) : (
          <ScrollArea className="h-full">
            <div className="flex flex-col gap-3 p-3">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={cn('flex gap-2', m.role === 'user' ? 'justify-end' : 'justify-start')}
                >
                  {m.role === 'assistant' && (
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                      <Bot className="h-3.5 w-3.5" />
                    </span>
                  )}
                  <div
                    className={cn(
                      'max-w-[85%] rounded-2xl px-3 py-2 text-xs leading-relaxed whitespace-pre-line',
                      m.role === 'user'
                        ? 'bg-primary text-primary-foreground rounded-br-sm'
                        : 'bg-muted text-foreground rounded-bl-sm',
                    )}
                  >
                    {m.content}
                  </div>
                  {m.role === 'user' && (
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                      <User className="h-3.5 w-3.5" />
                    </span>
                  )}
                </div>
              ))}
              {sending && (
                <div className="flex items-center gap-2 text-muted-foreground text-xs px-1">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Agente de Marca está pensando…
                </div>
              )}
              {error && (
                <p role="alert" className="text-xs text-destructive px-1">
                  {error}
                </p>
              )}
              <div ref={setScrollAnchor} />
            </div>
          </ScrollArea>
        )}
      </div>

      {/* Entrada */}
      <div className="p-3 border-t border-border bg-muted/30 space-y-2">
        {messages.length === 0 && (
          <div className="flex flex-wrap gap-1.5">
            {AREA_EXAMPLES[area].slice(0, 3).map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => void send(ex)}
                className="text-[11px] rounded-full border border-border bg-background px-2.5 py-1 text-muted-foreground hover:border-primary/50 hover:text-foreground transition-colors"
              >
                {ex}
              </button>
            ))}
          </div>
        )}
        <div className="flex items-end gap-2">
          <Textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                void send()
              }
            }}
            placeholder={`Peça algo sobre ${BRAND_AGENT_AREA_LABEL[area].toLowerCase()}…`}
            aria-label="Mensagem para o Agente de Marca"
            className="min-h-[44px] max-h-32 text-xs resize-none"
            disabled={sending}
          />
          <Button
            size="icon"
            onClick={() => void send()}
            disabled={sending || !input.trim()}
            aria-label="Enviar mensagem"
          >
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          </Button>
        </div>
        <p className="text-[10px] text-muted-foreground">Enter envia · Shift+Enter quebra linha</p>
      </div>
    </aside>
  )
}
