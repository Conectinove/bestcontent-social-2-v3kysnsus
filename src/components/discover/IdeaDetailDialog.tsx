import { useMemo } from 'react'
import { Bookmark, Check, Copy, Share2, Sparkles, X } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import { toast } from '@/hooks/use-toast'
import { sharePost } from '@/lib/share'
import type { SuggestedIdea } from '@/components/discover/discover-types'

interface IdeaDetailDialogProps {
  idea: SuggestedIdea | null
  open: boolean
  onOpenChange: (open: boolean) => void
  isSaved: boolean
  savePending: boolean
  onToggleSave: (idea: SuggestedIdea) => void
  onUseIdea: (idea: SuggestedIdea) => void
}

/**
 * Detalhe completo de uma ideia da Explorar. Responsivo: no mobile ocupa a
 * tela inteira (Dialog com classes full-screen) com botão de fechar sempre
 * visível; no desktop vira um modal central com capa grande.
 */
export function IdeaDetailDialog({
  idea,
  open,
  onOpenChange,
  isSaved,
  savePending,
  onToggleSave,
  onUseIdea,
}: IdeaDetailDialogProps) {
  const hashtags = useMemo(() => idea?.hashtags ?? [], [idea])

  if (!idea) return null

  const handleCopy = async () => {
    const text = `${idea.title}\n\n${idea.description ?? ''}${
      hashtags.length ? `\n\n${hashtags.map((h) => `#${h}`).join(' ')}` : ''
    }`
    try {
      await navigator.clipboard.writeText(text)
      toast({
        title: 'Conteúdo copiado!',
        description: 'A ideia completa está na área de transferência.',
      })
    } catch {
      toast({
        title: 'Erro ao copiar',
        description: 'Não foi possível copiar o conteúdo.',
        variant: 'destructive',
      })
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          'overflow-hidden p-0',
          // Mobile: tela cheia; desktop: modal central com capa.
          'inset-0 h-dvh w-full max-w-none translate-x-0 translate-y-0 rounded-none border-0 sm:inset-auto sm:h-auto sm:max-h-[85dvh] sm:w-[min(720px,92vw)] sm:translate-x-1/2 sm:translate-y-1/2 sm:rounded-xl sm:border',
        )}
      >
        <button
          type="button"
          onClick={() => onOpenChange(false)}
          aria-label="Fechar detalhe da ideia"
          className="absolute right-3 top-3 z-20 inline-flex h-9 w-9 items-center justify-center rounded-full bg-background/80 text-foreground shadow-sm backdrop-blur transition-colors hover:bg-background focus-visible:outline-2 focus-visible:outline-ring"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="max-h-dvh overflow-y-auto sm:max-h-[85dvh]">
          {/* Capa grande */}
          <div className="relative aspect-video w-full overflow-hidden bg-muted">
            {idea.coverImage ? (
              <img
                src={idea.coverImage}
                alt={`Capa da ideia: ${idea.title}`}
                className="h-full w-full object-cover"
                width={1280}
                height={720}
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-muted/80 to-background text-muted-foreground">
                <Sparkles className="h-10 w-10" aria-hidden="true" />
              </div>
            )}
          </div>

          <div className="space-y-4 p-4 sm:p-6">
            <DialogHeader className="space-y-2 text-left">
              <DialogTitle className="text-xl font-semibold leading-snug sm:text-2xl">
                {idea.title}
              </DialogTitle>
              <DialogDescription className="sr-only">
                Detalhe completo da ideia de conteúdo selecionada.
              </DialogDescription>
            </DialogHeader>

            <div className="flex flex-wrap gap-1.5">
              <Badge variant="secondary">{idea.category}</Badge>
              {idea.format && <Badge variant="outline">{idea.format}</Badge>}
              {idea.funnelObjective && <Badge variant="outline">{idea.funnelObjective}</Badge>}
              {idea.badge && <Badge>{idea.badge}</Badge>}
              {idea.targetTheme && <Badge variant="outline">{idea.targetTheme}</Badge>}
            </div>

            <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">
              {idea.description || 'Sem descrição para esta ideia.'}
            </p>

            {hashtags.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Hashtags sugeridas
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {hashtags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-col gap-2 pt-2 sm:flex-row sm:flex-wrap">
              <Button
                onClick={() => onUseIdea(idea)}
                className="w-full sm:w-auto"
                aria-label={`Usar a ideia ${idea.title} em um novo post`}
              >
                <Sparkles className="mr-2 h-4 w-4" aria-hidden="true" />
                Usar esta ideia
              </Button>
              <Button
                variant="outline"
                onClick={() => onToggleSave(idea)}
                disabled={savePending}
                aria-pressed={isSaved}
                className="w-full sm:w-auto"
              >
                {isSaved ? (
                  <Check className="mr-2 h-4 w-4" aria-hidden="true" />
                ) : (
                  <Bookmark className="mr-2 h-4 w-4" aria-hidden="true" />
                )}
                {isSaved ? 'Salva' : savePending ? 'Salvando…' : 'Salvar ideia'}
              </Button>
              <Button variant="outline" onClick={handleCopy} className="w-full sm:w-auto">
                <Copy className="mr-2 h-4 w-4" aria-hidden="true" />
                Copiar
              </Button>
              <Button
                variant="outline"
                onClick={() => sharePost(`${idea.title}\n\n${idea.description ?? ''}`)}
                className="w-full sm:w-auto"
              >
                <Share2 className="mr-2 h-4 w-4" aria-hidden="true" />
                Compartilhar
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
