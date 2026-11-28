// Diálogo de briefing para gerar a landing com IA (agente nativo studio-agent).
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Sparkles } from 'lucide-react'
import { generateLandingStructure } from '@/services/landing-ai'
import type { LandingSection } from '@/services/landing-pages'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  onGenerated: (title: string, sections: LandingSection[]) => void
}

const TONES = ['Profissional', 'Descontraído', 'Inspirador', 'Urgente', 'Premium']

export function LandingAiDialog({ open, onOpenChange, onGenerated }: Props) {
  const [product, setProduct] = useState('')
  const [audience, setAudience] = useState('')
  const [tone, setTone] = useState('Profissional')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleGenerate = async () => {
    setError('')
    if (!product.trim()) {
      setError('Descreva o produto ou a oferta que a landing vai divulgar.')
      return
    }
    setLoading(true)
    try {
      const result = await generateLandingStructure({
        product: product.trim(),
        audience: audience.trim(),
        tone,
      })
      onGenerated(result.title, result.sections)
      onOpenChange(false)
    } catch (err) {
      const msg = (err as { message?: string })?.message || ''
      setError(msg || 'Falha ao gerar a landing. Tente novamente.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!loading) onOpenChange(o)
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" aria-hidden />
            Gerar landing com IA
          </DialogTitle>
          <DialogDescription>
            Descreva a oferta e a IA monta todas as seções da página de alta conversão.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="ai-product">Produto / oferta *</Label>
            <Textarea
              id="ai-product"
              value={product}
              onChange={(e) => setProduct(e.target.value)}
              placeholder="Ex: mentoria online de 8 semanas para donos de pequenos negócios multiplicarem o faturamento com Instagram"
              rows={3}
              maxLength={600}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ai-audience">Público-alvo</Label>
            <Input
              id="ai-audience"
              value={audience}
              onChange={(e) => setAudience(e.target.value)}
              placeholder="Ex: empreendedoras de 25 a 45 anos que já vendem online"
              maxLength={300}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ai-tone">Tom de voz</Label>
            <div className="flex flex-wrap gap-2">
              {TONES.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTone(t)}
                  aria-pressed={tone === t}
                  className={`rounded-full border px-3 py-1.5 text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                    tone === t
                      ? 'border-primary bg-primary/10 text-primary font-medium'
                      : 'text-muted-foreground hover:bg-muted'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
              {error}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={loading}
          >
            Cancelar
          </Button>
          <Button type="button" onClick={handleGenerate} disabled={loading}>
            {loading ? 'Gerando…' : 'Gerar landing'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
