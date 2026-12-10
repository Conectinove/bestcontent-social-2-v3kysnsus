import { useCallback, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, FileEdit, Lightbulb, PenLine, Sparkles, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { StudioAgentPanel, type StudioInjectedPrompt } from '@/components/StudioAgentPanel'
import { cn } from '@/lib/utils'

/**
 * Dock da criação avançada com agente IA em /app/criar.
 * Reusa o painel nativo do Studio Agent (rota /backend/v1/studio-agent/chat)
 * e permite levar a saída do agente direto para o editor de post.
 */

interface AgentSuggestion {
  label: string
  prompt: string
}

const AGENT_SUGGESTIONS: AgentSuggestion[] = [
  {
    label: 'Ideias de post',
    prompt:
      'Me dê 3 ideias de post para as redes da MidiaViva.ai esta semana, com ângulo e formato sugerido para cada uma.',
  },
  {
    label: 'Legenda pronta',
    prompt:
      'Escreva uma legenda pronta para publicar sobre o nosso diferencial de atendimento, com gancho forte nas primeiras linhas e CTA no final.',
  },
  {
    label: 'Roteiro de Reels',
    prompt:
      'Crie um roteiro de Reels de 30 segundos com gancho, desenvolvimento e CTA sobre bastidores do nosso trabalho.',
  },
  {
    label: 'Calendário da semana',
    prompt:
      'Monte um mini calendário editorial de 5 dias para Instagram e LinkedIn com tema, formato e CTA de cada post.',
  },
]

export function CreateAgentDock({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate()
  const [injectedPrompt, setInjectedPrompt] = useState<StudioInjectedPrompt | null>(null)
  const [lastAssistantText, setLastAssistantText] = useState<string | null>(null)

  const handleAssistantMessage = useCallback((content: string) => {
    if (content?.trim()) setLastAssistantText(content)
  }, [])

  const injectSuggestion = useCallback((prompt: string) => {
    setInjectedPrompt({ id: Date.now(), text: prompt })
  }, [])

  const draftFromAgent = useMemo(() => {
    if (!lastAssistantText?.trim()) return null
    const text = lastAssistantText.trim()
    const cut = text.length > 220 ? `${text.slice(0, 220).trimEnd()}…` : text
    return { caption: text, prompt: cut }
  }, [lastAssistantText])

  const sendToEditor = useCallback(() => {
    if (!draftFromAgent) return
    navigate('/app/content/new', {
      state: {
        caption: draftFromAgent.caption,
        // O texto do agente JÁ é a copy: impedir a regeneração automática por cima.
        skipAutoCaption: true,
      },
    })
  }, [draftFromAgent, navigate])

  return (
    <aside
      className="fixed z-40 bottom-0 right-0 w-full sm:w-[400px] sm:bottom-4 sm:right-4 sm:rounded-2xl overflow-hidden border border-border bg-card text-card-foreground shadow-2xl animate-in slide-in-from-bottom-4 fade-in duration-200 motion-reduce:animate-none"
      aria-label="Criação avançada com agente de IA"
    >
      <div className="flex items-center justify-between gap-2 px-3 pt-2 pb-1 bg-gradient-to-r from-purple-600/10 via-purple-600/5 to-transparent">
        <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300">
          <Sparkles className="h-3 w-3" /> Criação avançada · MidiaViva.ai
        </p>
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7 text-muted-foreground"
          onClick={onClose}
          aria-label="Fechar criação avançada com agente de IA"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      <div className="px-3 pb-2">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Sugestões para o agente">
          {AGENT_SUGGESTIONS.map((s) => (
            <button
              key={s.label}
              type="button"
              onClick={() => injectSuggestion(s.prompt)}
              className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/60 px-2.5 py-1 text-[11px] font-semibold text-foreground transition-colors hover:border-primary/50 hover:bg-primary/10 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <Lightbulb className="h-3 w-3 shrink-0" />
              {s.label}
            </button>
          ))}
        </div>
      </div>

      <div className="h-[min(56dvh,480px)] sm:h-[480px]">
        <StudioAgentPanel
          className="h-full rounded-none border-0 sm:rounded-b-2xl"
          contextHint="Copiloto de criação · MidiaViva.ai"
          injectedPrompt={injectedPrompt}
          onInjectConsumed={() => setInjectedPrompt(null)}
          onAssistantMessage={handleAssistantMessage}
        />
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-border bg-muted/30 px-3 py-2">
        <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground min-w-0">
          <PenLine className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">
            {draftFromAgent
              ? 'Última resposta do agente pronta para virar rascunho.'
              : 'Converse com o agente e leve o texto para o editor.'}
          </span>
        </p>
        <Button
          size="sm"
          onClick={sendToEditor}
          disabled={!draftFromAgent}
          className={cn(
            'shrink-0 h-8 rounded-xl gap-1.5 text-xs font-bold',
            'bg-purple-600 hover:bg-purple-700 text-white',
          )}
        >
          <FileEdit className="h-3.5 w-3.5" />
          Usar no editor
          {draftFromAgent && <ArrowRight className="h-3.5 w-3.5" />}
        </Button>
      </div>
    </aside>
  )
}
