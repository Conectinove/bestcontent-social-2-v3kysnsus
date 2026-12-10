import { useState } from 'react'
import { Loader2, Shirt, Sparkles, TrendingUp } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { sendBrandAgentChat, type BrandAgentArea } from '@/services/brand-agent'

interface BrandFashionAreaProps {
  onAskAgent: (prompt: string, area?: BrandAgentArea) => void
}

interface LookIdea {
  title: string
  body: string
  colors: string[]
}

const parseLooks = (raw: string): LookIdea[] => {
  const blocks = raw
    .split(/\n(?=\d+[.)\-:]\s|\*\*\s?(?:Look|Ideia|Tendência)|###\s)/i)
    .map((b) => b.trim())
    .filter(Boolean)
  return blocks.map((block, i) => {
    const firstLine = block.split('\n')[0].replace(/[#*_]/g, '').trim()
    const colors = Array.from(block.matchAll(/#[0-9a-fA-F]{6}/g))
      .slice(0, 5)
      .map((m) => m[0])
    return {
      title: firstLine.slice(0, 90) || `Ideia ${i + 1}`,
      body: block.replace(/[#*]/g, '').trim(),
      colors,
    }
  })
}

const MOODS = [
  { id: 'streetwear', label: 'Streetwear' },
  { id: 'premium', label: 'Premium' },
  { id: 'minimal', label: 'Minimalista' },
  { id: 'verao', label: 'Verão / praia' },
  { id: 'corporativo', label: 'Corporativo' },
]

export function BrandFashionArea({ onAskAgent }: BrandFashionAreaProps) {
  const [niche, setNiche] = useState('')
  const [mood, setMood] = useState('streetwear')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [looks, setLooks] = useState<LookIdea[]>([])
  const [raw, setRaw] = useState<string | null>(null)

  const canGenerate = niche.trim().length >= 5

  const generate = async () => {
    if (!canGenerate || loading) return
    setLoading(true)
    setError(null)
    try {
      const res = await sendBrandAgentChat(
        `Para o nicho "${niche.trim()}" com clima ${mood}, liste 3 direções de estilo fashion (looks, materiais, paleta com hex) para produção de conteúdo da marca. Numere cada direção (1., 2., 3.).`,
        null,
        'Área: Fashion (direção de estilo e tendências)',
      )
      setRaw(res.content || '')
      setLooks(parseLooks(res.content || ''))
    } catch (err: unknown) {
      setError(
        (err as { data?: { error?: string } })?.data?.error ||
          (err as Error)?.message ||
          'Falha ao gerar direções. Tente novamente.',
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
              <Shirt className="h-4 w-4 text-primary" /> Direção fashion & tendências
            </h3>
            <p className="text-xs text-muted-foreground mt-1">
              Looks, materiais e paletas para ensaios, merchandising e conteúdo sazonal.
            </p>
          </div>
          <Badge variant="outline" className="text-[10px] border-primary/40 text-primary shrink-0">
            brand-agent
          </Badge>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="fashion-niche">Nicho / público</Label>
            <Textarea
              id="fashion-niche"
              value={niche}
              onChange={(e) => setNiche(e.target.value)}
              placeholder="Ex.: moda praia feminina tamanho real, verão brasileiro…"
              className="min-h-[64px] text-sm resize-none"
            />
          </div>
          <div className="space-y-2">
            <Label>Clima / estilo</Label>
            <div className="flex flex-wrap gap-2">
              {MOODS.map((m) => {
                const active = mood === m.id
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMood(m.id)}
                    aria-pressed={active}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-primary text-primary-foreground'
                        : 'border border-border bg-background text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {m.label}
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        {error && (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <Button onClick={generate} disabled={!canGenerate || loading} className="gap-2">
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <TrendingUp className="h-4 w-4" />
            )}
            Gerar 3 direções
          </Button>
          <Button
            variant="outline"
            className="gap-2"
            onClick={() =>
              onAskAgent(
                niche.trim()
                  ? `Quais tendências fashion relevantes para "${niche.trim()}" nesta estação?`
                  : 'Quais as tendências de cor e materiais para merchandising nesta estação?',
                'fashion',
              )
            }
          >
            <Sparkles className="h-4 w-4 text-primary" /> Perguntar ao agente
          </Button>
        </div>
      </Card>

      {loading && (
        <Card className="p-8 rounded-2xl border-dashed text-center space-y-2">
          <Loader2 className="h-6 w-6 animate-spin text-primary mx-auto" />
          <p className="text-sm text-muted-foreground">Pesquisando direções e tendências…</p>
        </Card>
      )}

      {!loading && looks.length === 0 && !raw && (
        <Card className="p-8 rounded-2xl border-dashed text-center space-y-2">
          <Shirt className="h-8 w-8 text-muted-foreground/50 mx-auto" />
          <p className="text-sm font-medium text-foreground">Nenhuma direção gerada ainda</p>
          <p className="text-xs text-muted-foreground max-w-sm mx-auto">
            Descreva o nicho e o clima para receber 3 direções de estilo com paleta — ideal para
            ensaios fotográficos e coleções de merchandising.
          </p>
        </Card>
      )}

      {looks.length > 0 && (
        <div className="grid gap-4 md:grid-cols-3">
          {looks.map((l, i) => (
            <Card key={i} className="p-4 rounded-2xl border-border/70 space-y-3">
              <p className="text-sm font-bold text-foreground line-clamp-2">{l.title}</p>
              {l.colors.length > 0 && (
                <div className="flex gap-1.5" aria-label={`Paleta: ${l.colors.join(', ')}`}>
                  {l.colors.map((hex) => (
                    <span
                      key={hex}
                      title={hex}
                      className="h-6 w-6 rounded-md border border-border/60"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              )}
              <p className="text-xs text-muted-foreground line-clamp-6 whitespace-pre-line leading-relaxed">
                {l.body}
              </p>
            </Card>
          ))}
        </div>
      )}

      {looks.length === 0 && raw && !loading && (
        <Card className="p-4 rounded-2xl border-border/70">
          <p className="text-xs whitespace-pre-line text-muted-foreground">{raw}</p>
        </Card>
      )}
    </div>
  )
}
