import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '@/context/AuthContext'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Loader2, MessageCircle, Pencil, Trash2, SendHorizontal } from 'lucide-react'
import { toast } from '@/hooks/use-toast'
import {
  listCourseComments,
  createCourseComment,
  updateCourseComment,
  deleteCourseComment,
  type CourseComment,
} from '@/services/course-comments'

/**
 * CourseLessonComments — seção de comentários de UMA aula (item) do curso.
 * Coleção course_comments (migration 0156): aluno publica, edita e exclui o
 * PRÓPRIO comentário (regra update/delete = user no backend).
 */
export function CourseLessonComments({
  courseId,
  itemId,
  lessonTitle,
}: {
  courseId: string
  itemId: string
  lessonTitle: string
}) {
  const { user, isAuthenticated } = useAuth()
  const [comments, setComments] = useState<CourseComment[]>([])
  const [loading, setLoading] = useState(false)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editDraft, setEditDraft] = useState('')
  const [savingEdit, setSavingEdit] = useState(false)

  const load = useCallback(async () => {
    if (!courseId || !itemId) return
    setLoading(true)
    try {
      const rows = await listCourseComments(courseId, itemId)
      setComments(rows)
    } catch {
      setComments([])
    } finally {
      setLoading(false)
    }
  }, [courseId, itemId])

  useEffect(() => {
    void load()
  }, [load])

  const handleSend = async () => {
    const text = draft.trim()
    if (!text) return
    setSending(true)
    try {
      const created = await createCourseComment({ courseId, itemId, text })
      setComments((prev) => [...prev, created])
      setDraft('')
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Erro ao comentar',
        description: err instanceof Error ? err.message : 'Tente novamente.',
      })
    } finally {
      setSending(false)
    }
  }

  const handleSaveEdit = async (id: string) => {
    const text = editDraft.trim()
    if (!text) return
    setSavingEdit(true)
    try {
      const updated = await updateCourseComment(id, text)
      setComments((prev) => prev.map((c) => (c.id === id ? { ...c, text: updated.text } : c)))
      setEditingId(null)
      setEditDraft('')
      toast({ title: 'Comentário atualizado' })
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Erro ao editar',
        description: err instanceof Error ? err.message : 'Tente novamente.',
      })
    } finally {
      setSavingEdit(false)
    }
  }

  const handleDelete = async (id: string) => {
    try {
      await deleteCourseComment(id)
      setComments((prev) => prev.filter((c) => c.id !== id))
      toast({ title: 'Comentário excluído' })
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Erro ao excluir',
        description: err instanceof Error ? err.message : 'Tente novamente.',
      })
    }
  }

  return (
    <div className="mt-4 space-y-3 border-t border-border/60 pt-4">
      <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
        <MessageCircle className="h-3.5 w-3.5" />
        Comentários da aula "{lessonTitle}" ({comments.length})
      </div>

      {loading ? (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-3 w-3 animate-spin" /> Carregando comentários…
        </p>
      ) : comments.length === 0 ? (
        <p className="text-xs text-muted-foreground">Nenhum comentário ainda. Seja o primeiro!</p>
      ) : (
        <ul className="space-y-2">
          {comments.map((c) => {
            const mine = isAuthenticated && c.user === user?.id
            const authorName = c.expand?.user?.name || 'Aluno'
            return (
              <li key={c.id} className="rounded-lg border border-border/60 bg-muted/30 p-2.5">
                <div className="flex items-start gap-2">
                  <Avatar className="h-6 w-6 shrink-0">
                    <AvatarImage src={c.expand?.user?.avatar} alt={authorName} />
                    <AvatarFallback className="text-[9px]">
                      {authorName.slice(0, 2).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-foreground">{authorName}</span>
                      <span className="text-[10px] text-muted-foreground">
                        {c.created
                          ? new Date(c.created).toLocaleDateString('pt-BR', {
                              day: '2-digit',
                              month: 'short',
                            })
                          : ''}
                      </span>
                    </div>
                    {editingId === c.id ? (
                      <div className="mt-1.5 space-y-1.5">
                        <Textarea
                          value={editDraft}
                          onChange={(e) => setEditDraft(e.target.value)}
                          rows={2}
                          aria-label="Editar comentário"
                          className="text-xs"
                        />
                        <div className="flex gap-1.5">
                          <Button
                            size="sm"
                            className="h-6 px-2 text-[10px]"
                            disabled={savingEdit}
                            onClick={() => handleSaveEdit(c.id)}
                          >
                            {savingEdit ? <Loader2 className="h-3 w-3 animate-spin" /> : 'Salvar'}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-6 px-2 text-[10px]"
                            onClick={() => {
                              setEditingId(null)
                              setEditDraft('')
                            }}
                          >
                            Cancelar
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <p className="mt-0.5 whitespace-pre-wrap break-words text-xs text-foreground/90">
                        {c.text}
                      </p>
                    )}
                    {mine && editingId !== c.id && (
                      <div className="mt-1 flex gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-6 px-1.5 text-[10px] text-muted-foreground hover:text-foreground"
                          onClick={() => {
                            setEditingId(c.id)
                            setEditDraft(c.text)
                          }}
                        >
                          <Pencil className="mr-0.5 h-2.5 w-2.5" /> Editar
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-6 px-1.5 text-[10px] text-destructive hover:text-destructive"
                          onClick={() => handleDelete(c.id)}
                        >
                          <Trash2 className="mr-0.5 h-2.5 w-2.5" /> Excluir
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {isAuthenticated ? (
        <div className="flex items-end gap-2">
          <Textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Escreva um comentário sobre esta aula…"
            aria-label="Novo comentário"
            rows={2}
            className="min-h-0 text-xs"
          />
          <Button
            size="sm"
            className="h-9 shrink-0"
            disabled={sending || !draft.trim()}
            onClick={handleSend}
            aria-label="Enviar comentário"
          >
            {sending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <SendHorizontal className="h-4 w-4" />
            )}
          </Button>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">Faça login para comentar nesta aula.</p>
      )}
    </div>
  )
}
