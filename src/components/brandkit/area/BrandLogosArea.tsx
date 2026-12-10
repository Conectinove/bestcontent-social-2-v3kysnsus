import { useMemo, useState } from 'react'
import { Loader2, Palette, Type, Sparkles, ImageIcon, Shapes, Wand2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { sendBrandAgentChat, type BrandAgentArea } from '@/services/brand-agent'

interface BrandLogosAreaProps {
  onAskAgent: (prompt: string, area?: BrandAgentArea) => void
}

interface LogoConcept {
  name: string
  tagline: string
  rationale: string
  palette: string[]
  fontHint: string
  usage: string[]
}

const SHAPE_HINTS = [
  { id: 'geometrico', label: 'Geométrico', icon: Shapes },
  { id: 'monograma', label: 'Monograma', icon: Type },
  { id: 'abstrato', label: 'Abstrato', icon: Sparkles },
  { id: 'emblema', label: 'Emblema', icon: ImageIcon },
]

const parseConcepts = (raw: string): LogoConcept[] => {
  const blocks = raw
    .split(/\n(?=\d+[.)\-:]\s|\*\*\s?Conceito|###\s?Conceito)/i)
    .map((b) => b.trim())
    .filter(Boolean)
  return blocks.map((block, i) => {
    const nameMatch = block.match(/(?:\d+[.)\-:]\s+)?\*{0,2}Conceito\s?\d*\*{0,2}[::]?\s*(.+)/i)
    const name = (nameMatch?.[1] || `Conceito ${i + 1}`).replace(/\*/g, '').trim().slice(0, 60)
    const palette = Array.from(block.matchAll(/#[0-9a-fA-F]{6}/g))
      .slice(0, 5)
      .map((m) => m[0])
    return {
      name,
      tagline: block.split('\n')[0].replace(/[#*_]/g, '').trim().slice(0, 100),
      rationale: block.replace(/[#*]/g, '').trim(),
      palette,
      fontHint: (block.match(/(?:fonte|tipografia)\s*:\s*([^\n]+)/i)?.[1] || '').trim(),
      usage: Array.from(block.matchAll(/[-•]\s([^\n]+)/g))
        .slice(0, 3)
        .map((m) => m[1].trim()),
    }
  })
}

export function BrandLogosArea({ onAskAgent }: BrandLogosAreaProps) {
  const [brief, setBrief] = useState('')
  const [shape, setShape] = useState('geometrico')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [concepts, setConcepts] = useState<LogoConcept[]>([])
  const [rawResponse, setRawResponse] = useState<string | null>(null)

  const canGenerate = brief.trim().length >= 10

  const generate = async () => {
    if (!canGenerate || loading) return
    setLoading(true)
    setError(null)
    try {
      const prompt = [
        `Crie exatamente 3 conceitos de logo numerados (1., 2., 3.) para o briefing: "${brief.trim()}".`,
        `Estilo visual preferido: ${shape}.`,
        'Para cada conceito inclua: nome do conceito, racional curto, paleta com hex (#RRGGBB), sugestão de tipografia (linha começando com "Fonte:") e 3 regras de uso em bullets.',
      ].join(' ')
      const res = await sendBrandAgentChat(prompt, null, 'Área: Logos (criação de conceitos)')
      setRawResponse(res.content || '')
      setConcepts(parseConcepts(res.content || ''))
    } catch (err: unknown) {
      setError(
        (err as { data?: { error?: string } })?.data?.error ||
          (err as Error)?.message ||
          'Falha ao gerar conceitos. Tente novamente.',
      )
    } finally {
      setLoading(false)
    }
  }

  const emptyState = useMemo(() => !concepts.length && !rawResponse, [concepts, rawResponse])

  return (
    <div className="space-y-6">
      <Card className="p-5 rounded-2xl border-border/70 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-bold text-foreground flex items-center gap-2">
              <Wand2 className="h-4 w-4 text-primary" /> Criação assistida de logos
            </h3>
            <p className="text-xs text-muted-foreground mt-1">
              Descreva a marca e receba 3 conceitos com paleta, tipografia e regras de uso.
            </p>
          </div>
          <Badge variant="outline" className="text-[10px] border-primary/40 text-primary shrink-0">
            brand-agent
          </Badge>
        </div>

        <div className="space-y-2">
          <Label htmlFor="logo-brief">Briefing da marca</Label>
          <Textarea
            id="logo-brief"
            value={brief}
            onChange={(e) => setBrief(e.target.value)}
            placeholder="Ex.: cafeteria artesanal de bairro, público jovem adulto, tom acolhedor e premium…"
            className="min-h-[80px] text-sm resize-none"
          />
        </div>

        <div className="space-y-2">
          <Label>Estilo visual</Label>
          <div className="flex flex-wrap gap-2">
            {SHAPE_HINTS.map((s) => {
              const Icon = s.icon
              const active = shape === s.id
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setShape(s.id)}
                  aria-pressed={active}
                  className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-primary text-primary-foreground'
                      : 'border border-border bg-background text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {s.label}
                </button>
              )
            })}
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
              <Sparkles className="h-4 w-4" />
            )}
            Gerar 3 conceitos
          </Button>
          <Button
            variant="outline"
            onClick={() =>
              onAskAgent(
                brief.trim()
                  ? `Revise meu briefing de logo: "${brief.trim()}". O que está faltando?`
                  : 'Me ajude a escrever um briefing para criação de logo',
                'logos',
              )
            }
            className="gap-2"
          >
            <Sparkles className="h-4 w-4 text-primary" /> Perguntar ao agente
          </Button>
        </div>
      </Card>

      {loading && (
        <Card className="p-8 rounded-2xl border-dashed text-center space-y-2">
          <Loader2 className="h-6 w-6 animate-spin text-primary mx-auto" />
          <p className="text-sm text-muted-foreground">O agente está desenhando os conceitos…</p>
        </Card>
      )}

      {emptyState && !loading && (
        <Card className="p-8 rounded-2xl border-dashed text-center space-y-2">
          <Palette className="h-8 w-8 text-muted-foreground/50 mx-auto" />
          <p className="text-sm font-medium text-foreground">Nenhum conceito gerado ainda</p>
          <p className="text-xs text-muted-foreground max-w-sm mx-auto">
            Preencha o briefing acima e clique em "Gerar 3 conceitos" — o agente propõe paleta,
            tipografia e regras de uso para cada direção.
          </p>
        </Card>
      )}

      {concepts.length > 0 && (
        <div className="grid gap-4 md:grid-cols-3">
          {concepts.map((c, i) => (
            <Card key={i} className="p-4 rounded-2xl border-border/70 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-bold text-foreground line-clamp-1">{c.name}</p>
                <Badge variant="outline" className="text-[10px]">
                  #{i + 1}
                </Badge>
              </div>
              {c.palette.length > 0 && (
                <div className="flex gap-1.5" aria-label={`Paleta: ${c.palette.join(', ')}`}>
                  {c.palette.map((hex) => (
                    <span
                      key={hex}
                      title={hex}
                      className="h-6 w-6 rounded-md border border-border/60"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              )}
              {c.fontHint && (
                <p className="text-xs text-muted-foreground flex items-center gap-1">
                  <Type className="h-3 w-3 shrink-0" /> {c.fontHint}
                </p>
              )}
              <p className="text-xs text-muted-foreground line-clamp-4 leading-relaxed whitespace-pre-line">
                {c.usage.length ? c.usage.join('\n') : c.rationale}
              </p>
            </Card>
          ))}
        </div>
      )}

      {concepts.length === 0 && rawResponse && !loading && (
        <Card className="p-4 rounded-2xl border-border/70">
          <p className="text-xs whitespace-pre-line text-muted-foreground">{rawResponse}</p>
        </Card>
      )}
    </div>
  )
}
