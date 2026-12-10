/**
 * Modal de detalhes de uma mídia criada no AI Media Studio (/app/studio):
 * preview, prompt, modelo, proporção, estilo e custo em créditos.
 */
import { Loader2, Sparkles, Wand2 } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { StudioCreationRecord } from '@/services/ai-studio'

interface StudioDetailsModalProps {
  open: boolean
  onOpenChange: (v: boolean) => void
  item: StudioCreationRecord | null
  onUsePrompt?: (prompt: string) => void
  onOpenPreview?: (url: string) => void
}

export function StudioDetailsModal({
  open,
  onOpenChange,
  item,
  onUsePrompt,
  onOpenPreview,
}: StudioDetailsModalProps) {
  const mediaLabel =
    item?.type === 'video'
      ? 'Vídeo'
      : item?.type === 'audio'
        ? 'Áudio'
        : item?.type === '3d'
          ? '3D'
          : 'Imagem'

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            {item?.title || mediaLabel}
          </DialogTitle>
          <DialogDescription>
            {mediaLabel} · {item?.model_name || '—'}
          </DialogDescription>
        </DialogHeader>

        {item?.preview_url ? (
          <button
            type="button"
            onClick={() => onOpenPreview?.(item.preview_url)}
            className="block w-full overflow-hidden rounded-xl border border-border bg-muted/40"
            aria-label="Abrir mídia em tela cheia"
            title="Abrir em tela cheia"
          >
            <img
              src={item.preview_url}
              alt={item.title || mediaLabel}
              width={960}
              height={540}
              className="aspect-video w-full object-cover"
              onError={(e) => {
                ;(e.currentTarget as HTMLImageElement).style.display = 'none'
              }}
            />
          </button>
        ) : (
          <div className="flex aspect-video w-full items-center justify-center rounded-xl border border-border bg-muted/40 text-muted-foreground">
            Sem pré-visualização
          </div>
        )}

        <div className="space-y-2 text-sm">
          <p className="line-clamp-3 text-muted-foreground" title={item?.prompt}>
            “{item?.prompt || '—'}”
          </p>
          <div className="flex flex-wrap gap-1.5">
            {item?.aspect_ratio && <Badge variant="outline">{item.aspect_ratio}</Badge>}
            {item?.style_preset && <Badge variant="outline">{item.style_preset}</Badge>}
            {typeof item?.credits_used === 'number' && (
              <Badge variant="secondary">{item.credits_used} créditos</Badge>
            )}
            {item?.created && (
              <span className="self-center text-xs text-muted-foreground">
                {new Date(item.created).toLocaleString('pt-BR')}
              </span>
            )}
          </div>
        </div>

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Fechar
          </Button>
          {item?.prompt && onUsePrompt && (
            <Button
              type="button"
              size="sm"
              className="gap-1.5"
              onClick={() => onUsePrompt(item.prompt)}
            >
              <Wand2 className="h-3.5 w-3.5" />
              Usar prompt
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

/** Skeleton de carregamento do grid de criações do Studio. */
export function StudioGallerySkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-live="polite">
      {[0, 1, 2].map((i) => (
        <div key={i} className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="aspect-video w-full animate-pulse bg-muted" />
          <div className="space-y-2 p-3">
            <div className="h-3.5 w-3/4 animate-pulse rounded bg-muted" />
            <div className="h-3 w-1/3 animate-pulse rounded bg-muted" />
          </div>
        </div>
      ))}
      <span className="sr-only flex items-center gap-2">
        <Loader2 className="h-4 w-4 animate-spin" /> Carregando criações…
      </span>
    </div>
  )
}

export default StudioDetailsModal
