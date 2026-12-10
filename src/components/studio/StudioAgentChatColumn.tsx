/**
 * Coluna do agente avançado de designer em /app/studio: envelopa o
 * StudioAgentPanel existente (agente nativo "studio-agent") com contexto da
 * página e sugestões rápidas de briefing — o envio acontece no composer do
 * próprio painel (chips apenas preenchem o campo, via injectedPrompt).
 */
import { Sparkles } from 'lucide-react'
import { StudioAgentPanel, type StudioInjectedPrompt } from '@/components/StudioAgentPanel'

const QUICK_PROMPTS = [
  'Crie um briefing de vídeo cinematográfico para lançamento de produto',
  'Sugira 3 prompts de imagem minimalista para post de Instagram',
  'Monte a copy e hashtags de um carrossel sobre novidades da marca',
  'Como deixar uma cena 3D com iluminação de estúdio?',
]

export interface StudioAgentChatColumnProps {
  /** Prompt digitado no gerador, mostrado como contexto. */
  generatorPrompt?: string
  /** Aba ativa do Studio (vídeo/imagem/áudio/3D). */
  activeTab?: string
  /** Modelo selecionado (nome + provider). */
  modelName?: string
  /** Texto a preencher no composer do painel (chips / "usar prompt"). */
  injectedPrompt?: StudioInjectedPrompt | null
  /** Coloca um texto no composer do painel. */
  onInjectPrompt: (text: string) => void
  /** Chamado após o texto injetado ser colocado no composer. */
  onInjectConsumed?: () => void
  /** Fecha a coluna (mobile, Sheet). */
  onClose?: () => void
  className?: string
}

export function StudioAgentChatColumn({
  generatorPrompt,
  activeTab,
  modelName,
  injectedPrompt,
  onInjectPrompt,
  onInjectConsumed,
  onClose,
  className,
}: StudioAgentChatColumnProps) {
  const contextHint = [
    'Agente avançado de designer',
    activeTab && activeTab !== 'geral' ? `aba ${activeTab}` : undefined,
    modelName ? `modelo ${modelName}` : undefined,
    generatorPrompt ? `briefing: “${generatorPrompt.slice(0, 60)}”` : undefined,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <div className={`flex h-full min-h-0 flex-col gap-3 ${className || ''}`}>
      <div className="min-h-0 flex-1">
        <StudioAgentPanel
          className="h-full"
          contextHint={contextHint}
          injectedPrompt={injectedPrompt}
          onInjectConsumed={onInjectConsumed}
          onClose={onClose}
        />
      </div>

      <div className="space-y-1.5">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
          <Sparkles className="h-3 w-3 text-primary" aria-hidden />
          Sugestões rápidas
        </p>
        <div className="flex flex-wrap gap-1.5">
          {QUICK_PROMPTS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => onInjectPrompt(q)}
              className="max-w-full truncate rounded-full border border-border bg-card px-2.5 py-1 text-left text-[10px] text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
            >
              {q}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

export default StudioAgentChatColumn
