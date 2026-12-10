/**
 * Painel "Gerar imagem com IA" — usado no CreateHub (/app/criar) e no editor
 * de conteúdo (/app/content/new). Geração via rota protegida
 * /backend/v1/ai/image-generate (owner mode OpenAI, dono paga) com resultado
 * salvo na coleção ai_image_generations (leitura só do próprio usuário).
 */
import { useCallback, useEffect, useState } from 'react'
import { Loader2, Sparkles, Wand2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { generateAiImage, listMyAiImages, type AiImageGeneration } from '@/services/ai-images'
import { cn } from '@/lib/utils'
import { useToast } from '@/hooks/use-toast'

const STYLE_SUGGESTIONS = [
  'fotografia realista',
  'ilustração flat minimalista',
  '3D render suave',
  'aquarela colorida',
  'neon cyberpunk',
  'colagem retrô anos 90',
]

interface AiImagePanelProps {
  /** Chamado quando o usuário clica em "Usar no post". */
  onUseImage?: (url: string) => void
  className?: string
}

export function AiImagePanel({ onUseImage, className }: AiImagePanelProps) {
  const { toast } = useToast()
  const [prompt, setPrompt] = useState('')
  const [style, setStyle] = useState(STYLE_SUGGESTIONS[0])
  const [loading, setLoading] = useState(false)
  const [gallery, setGallery] = useState<AiImageGeneration[]>([])
  const [galleryLoading, setGalleryLoading] = useState(true)

  const effectivePrompt = prompt.trim() ? `${prompt.trim()}, estilo: ${style}` : ''

  const loadGallery = useCallback(async () => {
    try {
      const items = await listMyAiImages()
      setGallery(items)
    } catch {
      /* silencioso: galeria vazia */
    } finally {
      setGalleryLoading(false)
    }
  }, [])

  useEffect(() => {
    loadGallery()
  }, [loadGallery])

  const handleGenerate = useCallback(async () => {
    const p = prompt.trim()
    if (!p || loading) return
    setLoading(true)
    try {
      await generateAiImage({ prompt: effectivePrompt, styleHint: style })
      await loadGallery()
    } catch (err) {
      console.warn('[ai-image] falha na geração', err)
      toast({
        title: 'Falha na geração',
        description: 'Tente novamente em instantes — a IA pode estar ocupada.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }, [prompt, style, loading, effectivePrompt, loadGallery])

  return (
    <div className={cn('space-y-4', className)}>
      <div className="space-y-2">
        <Label htmlFor="ai-image-prompt">Descreva a imagem desejada</Label>
        <Input
          id="ai-image-prompt"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Ex: café da manhã acolhedor em mesa de madeira, luz natural"
          autoComplete="off"
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              handleGenerate()
            }
          }}
        />
        <div className="flex flex-wrap gap-1.5 pt-1">
          {STYLE_SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStyle(s)}
              className={cn(
                'text-[11px] px-2.5 py-1 rounded-full border transition-colors',
                style === s
                  ? 'bg-primary text-white border-primary'
                  : 'bg-muted/40 text-muted-foreground border-border/60 hover:text-foreground',
              )}
              aria-pressed={style === s}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      <Button
        type="button"
        onClick={handleGenerate}
        disabled={loading || !effectivePrompt}
        className="w-full gap-2 rounded-xl bg-primary hover:bg-primary/90 text-white"
      >
        {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
        {loading ? 'Gerando imagem…' : 'Gerar imagem com IA'}
      </Button>

      {/* Galeria do usuário (coleção ai_image_generations, leitura só do dono) */}
      <div className="space-y-2 pt-2 border-t border-border/60">
        <p className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-primary" /> Suas imagens geradas
        </p>
        {galleryLoading ? (
          <div className="grid grid-cols-3 gap-2">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="aspect-square rounded-xl" />
            ))}
          </div>
        ) : gallery.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            Nenhuma imagem ainda — gere a primeira com um prompt acima.
          </p>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            {gallery.map((img) => (
              <figure
                key={img.id}
                className="relative group overflow-hidden rounded-xl border border-border/60"
              >
                <img
                  src={img.url}
                  alt={img.prompt}
                  width={200}
                  height={200}
                  loading="lazy"
                  className="aspect-square object-cover w-full h-full group-hover:scale-105 transition-transform"
                />
                {onUseImage && (
                  <button
                    type="button"
                    onClick={() => onUseImage(img.url)}
                    className="absolute inset-x-1 bottom-1 rounded-lg bg-black/70 text-white text-[10px] font-bold py-1 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
                    aria-label={`Usar imagem no post: ${img.prompt}`}
                  >
                    Usar no post
                  </button>
                )}
              </figure>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
