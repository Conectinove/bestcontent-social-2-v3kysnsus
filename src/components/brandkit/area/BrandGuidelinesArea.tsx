import { useState } from 'react'
import { Loader2, BookOpen, Palette, Type, Sparkles, FileText } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { sendBrandAgentChat, type BrandAgentArea } from '@/services/brand-agent'

interface BrandGuidelinesAreaProps {
  onAskAgent: (prompt: string, area?: BrandAgentArea) => void
}

interface GuidelineSection {
  title: string
  body: string
}

const STARTERS = [
  {
    id: 'completo',
    label: 'Guia completo',
    icon: BookOpen,
    prompt: 'Monte um guia de marca completo em 6 seções para a minha marca',
  },
  {
    id: 'paleta',
    label: 'Paleta',
    icon: Palette,
    prompt: 'Sugira uma paleta de 5 cores com hex, nome e uso recomendado para cada',
  },
  {
    id: 'tipografia',
    label: 'Tipografia',
    icon: Type,
    prompt: 'Recomende uma escala tipográfica (display, título, corpo) com boas práticas',
  },
  {
    id: 'voz',
    label: 'Voz e tom',
    icon: FileText,
    prompt: 'Defina a voz e o tom de voz da marca com exemplos de como falar e como não falar',
  },
]

const splitSections = (raw: string): GuidelineSection[] => {
  const lines = raw.replace(/\r/g, '').split('\n')
  const sections: GuidelineSection[] = []
  let current: GuidelineSection | null = null
  for (const line of lines) {
    const heading = line.match(
      /^\s*(?:#{1,4}\s|\*\*)?\s*(?:\d+[.)]\s*)?([A-ZÀ-Ü][^#*_\n]{2,70}?)(?:\*\*)?\s*:?\s*$/,
    )
    if (heading && heading[1].trim().length > 2) {
      if (current) sections.push(current)
      current = { title: heading[1].replace(/[*#]/g, '').trim(), body: '' }
    } else if (current) {
      current.body += line + '\n'
    }
  }
  if (current) sections.push(current)
  return sections.filter((s) => s.body.trim()).length
    ? sections
    : [{ title: 'Resposta do agente', body: raw.replace(/[#*]/g, '') }]
}

export function BrandGuidelinesArea({ onAskAgent }: BrandGuidelinesAreaProps) {
  const [brandName, setBrandName] = useState('')
  const [brief, setBrief] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sections, setSections] = useState<GuidelineSection[]>([])

  const canGenerate = brief.trim().length >= 5

  const generate = async (starterPrompt?: string) => {
    const base = starterPrompt || brief.trim()
    if (!base || loading) return
    setLoading(true)
    setError(null)
    try {
      const who = brandName.trim() ? `A marca se chama "${brandName.trim()}". ` : ''
      const res = await sendBrandAgentChat(
        `${who}${base}. Organize a resposta em seções com títulos claros (uma linha cada), em português.`,
        null,
        'Área: Guias de marca',
      )
      setSections(splitSections(res.content || ''))
    } catch (err: unknown) {
      setError(
        (err as { data?: { error?: string } })?.data?.error ||
          (err as Error)?.message ||
          'Falha ao gerar o guia. Tente novamente.',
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
              <BookOpen className="h-4 w-4 text-primary" /> Construtor de guia de marca
            </h3>
            <p className="text-xs text-muted-foreground mt-1">
              Paleta, tipografia, voz e regras — o agente organiza tudo em seções.
            </p>
          </div>
          <Badge variant="outline" className="text-[10px] border-primary/40 text-primary shrink-0">
            brand-agent
          </Badge>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="guide-brand">Nome da marca (opcional)</Label>
            <input
              id="guide-brand"
              value={brandName}
              onChange={(e) => setBrandName(e.target.value)}
              placeholder="Ex.: MidiaViva"
              className="h-10 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground"
              autoComplete="off"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="guide-brief">Contexto / instruções</Label>
            <Textarea
              id="guide-brief"
              value={brief}
              onChange={(e) => setBrief(e.target.value)}
              placeholder="Ex.: marca de tecnologia educacional, tom acessível e inspirador…"
              className="min-h-[64px] text-sm resize-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {STARTERS.map((s) => {
            const Icon = s.icon
            return (
              <Button
                key={s.id}
                variant="outline"
                size="sm"
                onClick={() => void generate(s.prompt)}
                disabled={loading}
                className="gap-1.5 rounded-full text-xs"
              >
                <Icon className="h-3.5 w-3.5 text-primary" /> {s.label}
              </Button>
            )
          })}
        </div>

        {error && (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        )}

        <Button
          onClick={() => void generate()}
          disabled={!canGenerate || loading}
          className="gap-2"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="h-4 w-4" />
          )}
          Gerar guia a partir do contexto
        </Button>
      </Card>

      {loading && (
        <Card className="p-8 rounded-2xl border-dashed text-center space-y-2">
          <Loader2 className="h-6 w-6 animate-spin text-primary mx-auto" />
          <p className="text-sm text-muted-foreground">Montando as seções do guia…</p>
        </Card>
      )}

      {!loading && sections.length === 0 && (
        <Card className="p-8 rounded-2xl border-dashed text-center space-y-2">
          <BookOpen className="h-8 w-8 text-muted-foreground/50 mx-auto" />
          <p className="text-sm font-medium text-foreground">Seu guia aparece aqui</p>
          <p className="text-xs text-muted-foreground max-w-sm mx-auto">
            Escolha um atalho (paleta, tipografia, voz) ou escreva um contexto e gere o guia
            completo. Também é só pedir ao agente no dock lateral.
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              onAskAgent('Monte um guia de marca em 5 seções para a minha marca', 'guias')
            }
            className="rounded-full mt-1"
          >
            Abrir no agente
          </Button>
        </Card>
      )}

      {!loading && sections.length > 0 && (
        <div className="space-y-3">
          {sections.map((s, i) => (
            <Card key={i} className="p-4 rounded-2xl border-border/70 space-y-1.5">
              <p className="text-sm font-bold text-foreground flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-primary/10 text-primary text-[11px] font-mono">
                  {i + 1}
                </span>
                {s.title}
              </p>
              <p className="text-xs text-muted-foreground whitespace-pre-line leading-relaxed pl-8">
                {s.body.trim()}
              </p>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
