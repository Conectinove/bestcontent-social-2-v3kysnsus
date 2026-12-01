import { useState } from 'react'
import { ImageOff, Wand2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { EditorAdvancedMediaDialog } from '@/components/editor/EditorAdvancedMediaDialog'
import { cn } from '@/lib/utils'

interface CommunityTopicImageProps {
  src: string
  alt?: string
  /** Ativa o botão flutuante de Edição Avançada (motor do Studio). */
  editable?: boolean
  /**
   * Força uma caixa com proporção fixa (16:9) para a mídia não pular o layout
   * enquanto carrega ou quando falha — usado nos cards do Feed.
   */
  fixedAspect?: boolean
  /** Chamado com a mídia resultante (data URL rasterizada ou a própria URL). */
  onEditedSave?: (resultUrl: string) => void
  className?: string
}

/**
 * Imagem de tópico/post da comunidade com ponto de entrada para a Edição Avançada
 * (mesmo motor do Studio e do editor de posts — StudioAdvancedEditorDialog).
 */
export function CommunityTopicImage({
  src,
  alt = '',
  editable = false,
  fixedAspect = false,
  onEditedSave,
  className,
}: CommunityTopicImageProps) {
  const [advOpen, setAdvOpen] = useState(false)
  const [hasError, setHasError] = useState(false)

  return (
    <div
      className={cn(
        'relative group/img overflow-hidden rounded-2xl border border-border',
        fixedAspect && 'aspect-video bg-muted/40',
        className,
      )}
    >
      {hasError ? (
        // Fallback amigável: mantém a caixa (aspect fixo) e avisa em vez de sumir
        <div className="w-full h-full min-h-[120px] flex flex-col items-center justify-center gap-1.5 bg-muted/40 text-muted-foreground">
          <ImageOff className="w-6 h-6" aria-hidden />
          <span className="text-[11px] font-medium">Não foi possível carregar esta imagem</span>
        </div>
      ) : (
        <img
          src={src}
          alt={alt}
          className={cn('w-full h-full object-cover', fixedAspect && 'absolute inset-0')}
          loading="lazy"
          onError={() => setHasError(true)}
        />
      )}

      {editable && (
        <>
          <Button
            type="button"
            size="sm"
            onClick={() => setAdvOpen(true)}
            className="absolute top-2 right-2 h-8 gap-1.5 rounded-full bg-background/85 text-foreground backdrop-blur-sm border border-border shadow-sm opacity-0 group-hover/img:opacity-100 focus-visible:opacity-100 transition-opacity"
            title="Abrir na Edição Avançada"
          >
            <Wand2 className="w-3.5 h-3.5 text-primary" />
            Edição Avançada
          </Button>

          <EditorAdvancedMediaDialog
            open={advOpen}
            onOpenChange={setAdvOpen}
            mediaUrl={src}
            title={alt || 'Mídia da comunidade'}
            onSave={onEditedSave || (() => {})}
          />
        </>
      )}
    </div>
  )
}

export default CommunityTopicImage
