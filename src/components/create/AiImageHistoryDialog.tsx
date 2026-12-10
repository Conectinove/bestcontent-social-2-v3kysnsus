import { useState } from 'react'
import { Loader2, RefreshCw, Sparkles } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { useToast } from '@/hooks/use-toast'
import { listMyAiImages, type AiImageGeneration as AiImageRecord } from '@/services/ai-images'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  onPick: (url: string) => void
}

/** Histórico das imagens geradas (ai_image_generations, migration 0204). */
export default function AiImageHistoryDialog({ open, onOpenChange, onPick }: Props) {
  const { toast } = useToast()
  const [loading, setLoading] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [items, setItems] = useState<AiImageRecord[]>([])
  const [pickingId, setPickingId] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    try {
      const recs = await listMyAiImages(30)
      setItems(recs)
      setLoaded(true)
    } catch (err) {
      console.warn('[ai-images-history] falha ao listar', err)
      toast({
        title: 'Não foi possível carregar o histórico',
        description: 'Tente novamente em instantes.',
      })
      setLoaded(true)
    } finally {
      setLoading(false)
    }
  }

  const handleOpen = (next: boolean) => {
    onOpenChange(next)
    if (next && !loaded && !loading) load()
  }

  const handlePick = (item: AiImageRecord) => {
    setPickingId(item.id)
    try {
      onPick(item.url)
      toast({ title: 'Imagem aplicada ao post!' })
      onOpenChange(false)
    } catch (err) {
      console.warn('[ai-images-history] falha ao aplicar', err)
      toast({ title: 'Não foi possível aplicar a imagem', variant: 'destructive' })
    } finally {
      setPickingId(null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpen}>
      <DialogContent className="max-w-2xl max-h-[80dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Sparkles className="w-4 h-4 text-purple-600" />
            Meu histórico de imagens geradas
          </DialogTitle>
          <DialogDescription>
            Passe o mouse (ou toque) numa imagem para ver o prompt e a data. Clique em reusar para
            aplicá-la à mídia do post.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="aspect-square rounded-xl" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="text-sm text-muted-foreground py-8 text-center">
            Você ainda não gerou imagens — use o botão <strong>Gerar com IA</strong> no editor.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {items.map((item) => (
              <figure
                key={item.id}
                className="group relative rounded-xl overflow-hidden border border-border bg-muted/30"
              >
                <img
                  src={item.url}
                  alt={item.prompt || 'Imagem gerada com IA'}
                  width={512}
                  height={512}
                  loading="lazy"
                  className="w-full aspect-square object-cover"
                />
                <figcaption
                  title={`${item.prompt || 'Sem prompt'} · ${item.created ? new Date(item.created).toLocaleString('pt-BR') : ''}`}
                  className="absolute inset-x-0 bottom-0 bg-black/60 text-white text-[10px] px-2 py-1 truncate"
                >
                  {item.prompt || 'Sem prompt'}
                </figcaption>
                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => handlePick(item)}
                    disabled={pickingId === item.id}
                    className="h-8 text-xs rounded-lg"
                  >
                    {pickingId === item.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <>
                        <RefreshCw className="w-3.5 h-3.5" /> Reusar
                      </>
                    )}
                  </Button>
                </div>
                <Badge
                  className="absolute top-1.5 right-1.5 text-[9px] px-1.5 py-0"
                  variant="secondary"
                >
                  {item.created ? new Date(item.created).toLocaleDateString('pt-BR') : ''}
                </Badge>
              </figure>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
