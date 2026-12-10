/**
 * Galeria "Meus materiais" do Ai Media Studio: grade responsiva com estados de
 * carregamento, vazio e erro — extraída da página para mantê-la enxuta.
 * Cada card expõe "Gerar variações" e "Compartilhar" (colaboração do Studio).
 */
import { Loader2, Trash2, Play, Sparkles, RefreshCw, CopyPlus, Share2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import type { StudioCreationRecord } from '@/services/ai-studio'
import { cn } from '@/lib/utils'

const TYPE_LABEL: Record<string, string> = {
  geral: 'Geral',
  video: 'Vídeo',
  image: 'Imagem',
  audio: 'Áudio',
  '3d': '3D',
}

interface StudioGalleryProps {
  creations: StudioCreationRecord[]
  isLoading: boolean
  loadError: boolean
  onRetry: () => void
  onSelect: (creation: StudioCreationRecord) => void
  onDelete: (creation: StudioCreationRecord) => void
  /** Gera variações a partir da criação — resultado entra na galeria. */
  onGenerateVariations?: (creation: StudioCreationRecord) => void
  /** Abre o modal de compartilhamento (feed + biblioteca). */
  onShare?: (creation: StudioCreationRecord) => void
  /** Id da criação gerando variações agora (spinner no botão). */
  variationsPendingId?: string | null
}

export function StudioGallery({
  creations,
  isLoading,
  loadError,
  onRetry,
  onSelect,
  onDelete,
  onGenerateVariations,
  onShare,
  variationsPendingId,
}: StudioGalleryProps) {
  return (
    <section aria-label="Meus materiais" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-lg font-black uppercase tracking-tight font-heading">Meus materiais</h3>
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-muted-foreground">{creations.length} criação(ões)</span>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-muted-foreground hover:text-foreground"
            aria-label="Recarregar materiais"
            onClick={onRetry}
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="py-14 flex flex-col items-center justify-center gap-2 text-muted-foreground text-xs border border-dashed rounded-2xl">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
          Carregando materiais...
        </div>
      ) : loadError ? (
        <div className="py-10 flex flex-col items-center justify-center gap-3 text-center border border-dashed border-destructive/40 rounded-2xl px-6">
          <p className="text-xs text-muted-foreground">
            Não foi possível carregar seus materiais agora.
          </p>
          <Button variant="outline" size="sm" className="gap-1.5 text-xs" onClick={onRetry}>
            <RefreshCw className="h-3.5 w-3.5" />
            Tentar novamente
          </Button>
        </div>
      ) : creations.length === 0 ? (
        <div className="py-14 flex flex-col items-center justify-center gap-2 text-center border border-dashed rounded-2xl px-6">
          <Sparkles className="h-6 w-6 text-primary/60" aria-hidden />
          <p className="text-xs text-muted-foreground max-w-[320px]">
            Nenhum material ainda. Descreva uma ideia acima e clique em{' '}
            <span className="font-semibold text-foreground">Gerar mídia</span> — ou peça uma
            sugestão ao Studio Agent.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {creations.map((c) => (
            <div
              key={c.id}
              className="group rounded-2xl overflow-hidden border border-border/80 bg-card hover:border-primary/50 shadow-xs hover:shadow-lg transition-all flex flex-col"
            >
              <button
                type="button"
                className="relative aspect-video bg-muted overflow-hidden text-left"
                onClick={() => onSelect(c)}
                aria-label={`Abrir material ${c.title || c.prompt}`}
              >
                {c.preview_url ? (
                  <img
                    src={c.preview_url}
                    alt={c.title || c.prompt}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 motion-reduce:transform-none"
                  />
                ) : (
                  <span className="w-full h-full flex items-center justify-center text-muted-foreground">
                    <Play className="h-6 w-6" aria-hidden />
                  </span>
                )}
                <span className="absolute top-2 right-2">
                  <Badge className="bg-black/70 backdrop-blur-md text-white text-[10px] border border-white/20">
                    {TYPE_LABEL[c.type] ?? c.type}
                  </Badge>
                </span>
              </button>
              <div className="p-3 space-y-1 flex-1 flex flex-col justify-between">
                <button
                  type="button"
                  className="text-left"
                  onClick={() => onSelect(c)}
                  aria-label={`Abrir material ${c.title || c.prompt}`}
                >
                  <h4 className="text-xs font-bold line-clamp-2 leading-snug">
                    {c.title || c.prompt}
                  </h4>
                </button>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[10px] text-muted-foreground truncate">
                    {c.model_name || c.model_id}
                  </span>
                  <div className="flex items-center gap-0.5">
                    {onGenerateVariations && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 text-muted-foreground hover:text-primary"
                        aria-label={`Gerar variações de ${c.title || c.prompt}`}
                        title="Gerar variações"
                        disabled={variationsPendingId === c.id}
                        onClick={() => onGenerateVariations(c)}
                      >
                        {variationsPendingId === c.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <CopyPlus className="h-3.5 w-3.5" />
                        )}
                      </Button>
                    )}
                    {onShare && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 text-muted-foreground hover:text-primary"
                        aria-label={`Compartilhar ${c.title || c.prompt}`}
                        title="Compartilhar no feed e salvar na biblioteca"
                        onClick={() => onShare(c)}
                      >
                        <Share2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 text-muted-foreground hover:text-destructive"
                      aria-label={`Excluir material ${c.title || c.prompt}`}
                      onClick={() => onDelete(c)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

export default StudioGallery
