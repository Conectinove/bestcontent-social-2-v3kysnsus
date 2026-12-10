import { useState } from 'react'
import { Loader2, Share2, Sparkles, CalendarDays, Hash } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { sendBrandAgentChat, type BrandAgentArea } from '@/services/brand-agent'

interface BrandSocialAreaProps {
  onAskAgent: (prompt: string, area?: BrandAgentArea) => void
}

interface PostIdea {
  title: string
  body: string
}

const NETWORKS = [
  { id: 'instagram', label: 'Instagram' },
  { id: 'tiktok', label: 'TikTok' },
  { id: 'linkedin', label: 'LinkedIn' },
  { id: 'x', label: 'X / Twitter' },
]

const GOALS = [
  { id: 'engajamento', label: 'Engajamento' },
  { id: 'lancamento', label: 'Lançamento' },
  { id: 'autoriade', label: 'Autoridade' },
]

const parseIdeas = (raw: string): PostIdea[] => {
  const blocks = raw
    .split(/\n(?=\d+[.)\-:]\s|\*\*\s?(?:Post|Ideia|Dia|Semana)|###\s)/i)
    .map((b) => b.trim())
    .filter(Boolean)
  return blocks.map((block, i) => {
    const firstLine = block.split('\n')[0].replace(/[#*_]/g, '').trim()
    return {
      title: firstLine.slice(0, 90) || `Ideia ${i + 1}`,
      body: block.replace(/[#*]/g, '').trim(),
    }
  })
}

export function BrandSocialArea({ onAskAgent }: BrandSocialAreaProps) {
  const [network, setNetwork] = useState('instagram')
  const [goal, setGoal] = useState('engajamento')
  const [brief, setBrief] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [ideas, setIdeas] = useState<PostIdea[]>([])
  const [raw, setRaw] = useState<string | null>(null)

  const canGenerate = brief.trim().length >= 5

  const generate = async (mode: 'ideas' | 'calendar' | 'hashtags') => {
    if (loading) return
    const promptBase = brief.trim() || 'a minha marca em geral'
    const prompts: Record<typeof mode, string> = {
      ideas: `Gere 5 ideias de post para ${network} com objetivo de ${goal}, sobre ${promptBase}. Numere cada ideia (1. a 5.) com formato sugerido, gancho e CTA.`,
      calendar: `Monte um calendário de posts para 1 semana em ${network} sobre ${promptBase}, objetivo ${goal}. Numere por dia (1. Segunda …) com tema e formato.`,
      hashtags: `Sugira 15 hashtags relevantes para ${network} sobre ${promptBase}, separadas em amplas, nichadas e de marca.`,
    }
    setLoading(true)
    setError(null)
    try {
      const res = await sendBrandAgentChat(
        prompts[mode],
        null,
        `Área: Redes sociais avançadas (${network}/${goal})`,
      )
      setRaw(res.content || '')
      setIdeas(parseIdeas(res.content || ''))
    } catch (err: unknown) {
      setError(
        (err as { data?: { error?: string } })?.data?.error ||
          (err as Error)?.message ||
          'Falha ao gerar o conteúdo. Tente novamente.',
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      <Card className="p-5 rounded-2xl border-border/70 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-bold text-foreground flex items-center gap-2">
              <Share2 className="h-4 w-4 text-primary" /> Estrategista de redes sociais
            </h3>
            <p className="text-xs text-muted-foreground mt-1">
              Ideias de post, calendário semanal e trilhas de hashtag alinhadas à marca.
            </p>
          </div>
          <Badge variant="outline" className="text-[10px] border-primary/40 text-primary shrink-0">
            brand-agent
          </Badge>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label>Rede</Label>
            <div className="flex flex-wrap gap-2">
              {NETWORKS.map((n) => {
                const active = network === n.id
                return (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => setNetwork(n.id)}
                    aria-pressed={active}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-primary text-primary-foreground'
                        : 'border border-border bg-background text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {n.label}
                  </button>
                )
              })}
            </div>
          </div>
          <div className="space-y-2">
            <Label>Objetivo</Label>
            <div className="flex flex-wrap gap-2">
              {GOALS.map((g) => {
                const active = goal === g.id
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setGoal(g.id)}
                    aria-pressed={active}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-primary text-primary-foreground'
                        : 'border border-border bg-background text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {g.label}
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="social-brief">Sobre o que falar</Label>
          <Textarea
            id="social-brief"
            value={brief}
            onChange={(e) => setBrief(e.target.value)}
            placeholder="Ex.: novo curso de edição de vídeo, turma de fevereiro…"
            className="min-h-[64px] text-sm resize-none"
          />
        </div>

        {error && (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void generate('ideas')} disabled={loading} className="gap-2">
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            5 ideias de post
          </Button>
          <Button
            variant="outline"
            onClick={() => void generate('calendar')}
            disabled={loading}
            className="gap-2"
          >
            <CalendarDays className="h-4 w-4 text-primary" /> Calendário semanal
          </Button>
          <Button
            variant="outline"
            onClick={() => void generate('hashtags')}
            disabled={loading}
            className="gap-2"
          >
            <Hash className="h-4 w-4 text-primary" /> Trilha de hashtags
          </Button>
          <Button
            variant="outline"
            onClick={() =>
              onAskAgent(
                brief.trim() || 'Como aumentar o engajamento da minha marca nas redes sociais?',
                'redes',
              )
            }
            className="gap-2"
          >
            Perguntar ao agente
          </Button>
        </div>
      </Card>

      {loading && (
        <Card className="p-8 rounded-2xl border-dashed text-center space-y-2">
          <Loader2 className="h-6 w-6 animate-spin text-primary mx-auto" />
          <p className="text-sm text-muted-foreground">Preparando a estratégia de conteúdo…</p>
        </Card>
      )}

      {!loading && ideas.length === 0 && !raw && (
        <Card className="p-8 rounded-2xl border-dashed text-center space-y-2">
          <Share2 className="h-8 w-8 text-muted-foreground/50 mx-auto" />
          <p className="text-sm font-medium text-foreground">Sua estratégia aparece aqui</p>
          <p className="text-xs text-muted-foreground max-w-sm mx-auto">
            Escolha a rede e o objetivo, digite o tema e gere ideias de post, um calendário semanal
            ou uma trilha de hashtags.
          </p>
        </Card>
      )}

      {ideas.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          {ideas.map((idea, i) => (
            <Card key={i} className="p-4 rounded-2xl border-border/70 space-y-1.5">
              <p className="text-sm font-bold text-foreground line-clamp-1">{idea.title}</p>
              <p className="text-xs text-muted-foreground whitespace-pre-line leading-relaxed">
                {idea.body}
              </p>
            </Card>
          ))}
        </div>
      )}

      {ideas.length === 0 && raw && !loading && (
        <Card className="p-4 rounded-2xl border-border/70">
          <p className="text-xs whitespace-pre-line text-muted-foreground">{raw}</p>
        </Card>
      )}
    </div>
  )
}
