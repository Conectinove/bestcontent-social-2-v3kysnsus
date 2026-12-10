/**
 * Painel de comentários ao vivo de uma criação do Studio (/app/studio).
 *
 * Usa a coleção studio_creation_comments (migration 0186) com realtime do
 * PocketBase (padrão useRealtime do projeto): novos comentários aparecem sem
 * recarregar, inclusive os de outros colaboradores.
 */
import { useEffect, useState, useCallback } from 'react'
import { Loader2, MessageSquare, Send, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { pb } from '@/lib/pocketbase/client'
import { useToast } from '@/hooks/use-toast'
import {
  getStudioCreationComments,
  createStudioCreationComment,
  deleteStudioCreationComment,
  type StudioCreationComment,
} from '@/services/studio-collaboration'

interface StudioLiveCommentsProps {
  creationId: string
  creationOwnerId: string
  className?: string
}

export function StudioLiveComments({
  creationId,
  creationOwnerId,
  className,
}: StudioLiveCommentsProps) {
  const [comments, setComments] = useState<StudioCreationComment[]>([])
  const [loading, setLoading] = useState(true)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const { toast } = useToast()
  const me = pb.authStore.record?.id

  const load = useCallback(async () => {
    try {
      const list = await getStudioCreationComments(creationId)
      setComments(list)
    } catch {
      // sem permissão ou coleção indisponível — mantém lista vazia
      setComments([])
    } finally {
      setLoading(false)
    }
  }, [creationId])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    load()

    // Realtime: insere/atualiza sem recarregar (padrão useRealtime do projeto)
    let unsubscribe: (() => void) | undefined
    pb.collection('studio_creation_comments')
      .subscribe(
        '*',
        (payload) => {
          if (cancelled) return
          const rec = payload.record as unknown as StudioCreationComment
          setComments((prev) => {
            if (payload.action === 'create') {
              if (prev.some((c) => c.id === rec.id)) return prev
              return [...prev, rec]
            }
            if (payload.action === 'update') {
              return prev.map((c) => (c.id === rec.id ? rec : c))
            }
            return prev.filter((c) => c.id !== rec.id)
          })
        },
        { filter: `creation = "${creationId}"` },
      )
      .then((unsub) => {
        if (cancelled) unsub()
        else unsubscribe = unsub
      })
      .catch(() => {
        /* realtime indisponível — a lista inicial já carregou */
      })

    return () => {
      cancelled = true
      unsubscribe?.()
    }
  }, [creationId, load])

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault()
    const content = text.trim()
    if (!content || !me) return
    setSending(true)
    try {
      const created = await createStudioCreationComment(creationId, me, content)
      setText('')
      setComments((prev) => (prev.some((c) => c.id === created.id) ? prev : [...prev, created]))
    } catch {
      toast({
        title: 'Erro ao comentar',
        description: 'Não foi possível publicar o comentário. Tente novamente.',
        variant: 'destructive',
      })
    } finally {
      setSending(false)
    }
  }

  const handleDelete = async (commentId: string) => {
    try {
      await deleteStudioCreationComment(commentId)
      setComments((prev) => prev.filter((c) => c.id !== commentId))
    } catch {
      toast({ title: 'Erro ao excluir comentário', variant: 'destructive' })
    }
  }

  return (
    <section className={className} aria-label="Comentários ao vivo da criação">
      <h3 className="flex items-center gap-1.5 text-sm font-semibold">
        <MessageSquare className="h-4 w-4 text-primary" />
        Comentários ao vivo
        <span className="text-xs font-normal text-muted-foreground">({comments.length})</span>
        <span className="ml-auto flex items-center gap-1 text-[10px] font-normal text-muted-foreground">
          <span className="h-1.5 w-1.5 rounded-full bg-green-500" aria-hidden="true" />
          tempo real
        </span>
      </h3>

      <div className="mt-2 max-h-56 space-y-2 overflow-y-auto pr-1" aria-live="polite">
        {loading ? (
          <div className="flex items-center gap-2 py-4 text-xs text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Carregando comentários…
          </div>
        ) : comments.length === 0 ? (
          <p className="py-4 text-center text-xs text-muted-foreground">
            Nenhum comentário ainda. Comente para a equipe ver ao vivo.
          </p>
        ) : (
          comments.map((c) => {
            const authorName = c.expand?.user?.name || 'Membro'
            return (
              <div
                key={c.id}
                className="rounded-lg border border-border/60 bg-muted/20 p-2 text-xs"
              >
                <div className="flex items-center gap-1.5">
                  <Avatar className="h-4 w-4">
                    <AvatarFallback className="text-[8px]">{authorName.charAt(0)}</AvatarFallback>
                  </Avatar>
                  <span className="font-semibold">{authorName}</span>
                  <span className="text-[10px] text-muted-foreground">
                    {c.created ? new Date(c.created).toLocaleString('pt-BR') : ''}
                  </span>
                  {(c.user === me || me === creationOwnerId) && (
                    <button
                      type="button"
                      onClick={() => handleDelete(c.id)}
                      className="ml-auto text-muted-foreground transition-colors hover:text-destructive focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
                      aria-label="Excluir comentário"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
                <p className="mt-1 whitespace-pre-wrap break-words text-foreground/90">
                  {c.content}
                </p>
              </div>
            )
          })
        )}
      </div>

      <form onSubmit={handleSend} className="mt-2 flex gap-2">
        <label htmlFor="studio-live-comment" className="sr-only">
          Novo comentário
        </label>
        <Input
          id="studio-live-comment"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Escreva um comentário…"
          className="h-8 flex-1 text-xs"
          autoComplete="off"
        />
        <Button
          type="submit"
          size="sm"
          className="h-8 gap-1 text-xs"
          disabled={sending || !text.trim()}
        >
          {sending ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
          Enviar
        </Button>
      </form>
    </section>
  )
}

export default StudioLiveComments
