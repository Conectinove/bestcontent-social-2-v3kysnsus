/**
 * Modal "Compartilhar criação" do Studio (/app/studio): publica no feed da
 * comunidade (rota server-side /backend/v1/studio/share-to-feed, pois
 * community_topics é admin-only no cliente) e salva na biblioteca (coleção
 * posts com origin='studio', padrão da migration 0077).
 */
import { useEffect, useState } from 'react'
import { BookPlus, Loader2, Share2, Users } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/hooks/use-toast'
import {
  saveStudioCreationToLibrary,
  shareStudioCreationToFeed,
} from '@/services/studio-collaboration'
import type { StudioCreationRecord } from '@/services/ai-studio'

interface StudioShareModalProps {
  open: boolean
  onOpenChange: (v: boolean) => void
  creation: StudioCreationRecord | null
  /** Chamado depois de compartilhar/salvar — a página pode recarregar a galeria. */
  onDone?: () => void
}

export function StudioShareModal({ open, onOpenChange, creation, onDone }: StudioShareModalProps) {
  const [toFeed, setToFeed] = useState(true)
  const [toLibrary, setToLibrary] = useState(true)
  const [comment, setComment] = useState('')
  const [busy, setBusy] = useState(false)
  const [alreadyInFeed, setAlreadyInFeed] = useState(false)
  const { toast } = useToast()

  useEffect(() => {
    if (open) {
      setComment('')
      setAlreadyInFeed(Boolean(creation?.shared_to_feed))
    }
  }, [open, creation])

  const isLocal = Boolean(creation && creation.id.startsWith('studio-local-'))

  const handleShare = async () => {
    if (!creation) return
    setBusy(true)
    const errors: string[] = []
    try {
      if (toFeed && !isLocal) {
        try {
          const res = await shareStudioCreationToFeed(creation, comment)
          if (res?.alreadyShared) setAlreadyInFeed(true)
        } catch {
          errors.push('não foi possível publicar no feed')
        }
      }
      if (toLibrary && !isLocal) {
        try {
          await saveStudioCreationToLibrary(creation)
        } catch {
          errors.push('não foi possível salvar na biblioteca')
        }
      }
      if (isLocal) {
        errors.push('esta criação ainda não foi sincronizada com o servidor')
      }
      if (errors.length > 0) {
        toast({
          title: 'Compartilhamento parcial',
          description: errors.join('; ') + '.',
          variant: 'destructive',
        })
      } else {
        toast({
          title: 'Criação compartilhada!',
          description:
            toFeed && toLibrary
              ? 'Publicada no feed e salva na biblioteca.'
              : toFeed
                ? 'Publicada no feed da comunidade.'
                : 'Salva na sua biblioteca.',
        })
        onOpenChange(false)
        onDone?.()
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Share2 className="h-4 w-4 text-primary" />
            Compartilhar criação
          </DialogTitle>
          <DialogDescription>
            {creation?.title || creation?.prompt
              ? `"${(creation?.title || creation?.prompt || '').slice(0, 80)}"`
              : 'Escolha onde publicar esta mídia.'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="flex items-start justify-between gap-3 rounded-lg border border-border/60 p-3">
            <div className="space-y-0.5">
              <Label htmlFor="share-feed" className="flex items-center gap-1.5 text-sm">
                <Users className="h-3.5 w-3.5 text-primary" />
                Publicar no feed
              </Label>
              <p className="text-xs text-muted-foreground">
                {alreadyInFeed
                  ? 'Esta criação já foi publicada no feed.'
                  : 'Cria um tópico na comunidade com a mídia e o comentário abaixo.'}
              </p>
            </div>
            <Switch
              id="share-feed"
              checked={toFeed}
              onCheckedChange={setToFeed}
              disabled={alreadyInFeed || isLocal}
              aria-label="Publicar no feed da comunidade"
            />
          </div>

          <div className="flex items-start justify-between gap-3 rounded-lg border border-border/60 p-3">
            <div className="space-y-0.5">
              <Label htmlFor="share-library" className="flex items-center gap-1.5 text-sm">
                <BookPlus className="h-3.5 w-3.5 text-primary" />
                Salvar na biblioteca
              </Label>
              <p className="text-xs text-muted-foreground">
                Adiciona à biblioteca como rascunho com origem "studio".
              </p>
            </div>
            <Switch
              id="share-library"
              checked={toLibrary}
              onCheckedChange={setToLibrary}
              disabled={isLocal}
              aria-label="Salvar na biblioteca"
            />
          </div>

          {toFeed && !alreadyInFeed && (
            <div className="space-y-1.5">
              <Label htmlFor="share-comment" className="text-xs">
                Comentário do post (opcional)
              </Label>
              <Textarea
                id="share-comment"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Escreva o texto que acompanha a mídia no feed…"
                rows={3}
                className="text-sm"
                maxLength={500}
              />
            </div>
          )}

          {isLocal && (
            <p className="rounded-md bg-destructive/10 p-2 text-xs text-destructive">
              Esta criação ainda não foi sincronizada com o servidor — gere-a novamente para
              compartilhar.
            </p>
          )}
        </div>

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            type="button"
            size="sm"
            className="gap-1.5"
            disabled={
              busy || isLocal || (!toFeed && !toLibrary) || (toFeed && alreadyInFeed && !toLibrary)
            }
            onClick={handleShare}
          >
            {busy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Share2 className="h-3.5 w-3.5" />
            )}
            Compartilhar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

export default StudioShareModal
