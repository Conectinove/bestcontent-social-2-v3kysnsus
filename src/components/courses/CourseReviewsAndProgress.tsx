import { useEffect, useState } from 'react'
import { Star, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Progress } from '@/components/ui/progress'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { useToast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'

import {
  getMyCourseReview,
  listCourseReviews,
  saveCourseReview,
  type CourseReview,
} from '@/services/course-reviews'
import {
  getMyCourseProgress,
  saveCourseProgress,
  type CourseProgress,
} from '@/services/course-progress'
import type { CourseItem } from '@/services/ctlabs-courses'
import { CourseLessonComments } from '@/components/courses/CourseLessonComments'
import { LessonCalendarAction } from '@/components/courses/LessonCalendarAction'
import { useAuth } from '@/context/AuthContext'

const RATING_LABELS = ['Péssimo', 'Ruim', 'Razoável', 'Bom', 'Excelente'] as const

function Stars({ value, size = 16 }: { value: number; size?: number }) {
  return (
    <div className="flex items-center gap-0.5" aria-label={`Nota ${value} de 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          style={{ width: size, height: size }}
          className={cn(
            'shrink-0',
            n <= Math.round(value) ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground/40',
          )}
        />
      ))}
    </div>
  )
}

/** Seletor de estrelas clicável (1-5) para o aluno avaliar o curso. */
function StarPicker({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          aria-label={`Dar ${n} estrela${n > 1 ? 's' : ''}`}
          onClick={() => onChange(n)}
          className="rounded-sm p-0.5 transition-transform hover:scale-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
        >
          <Star
            className={cn(
              'h-6 w-6',
              n <= value ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground/40',
            )}
          />
        </button>
      ))}
      {value > 0 && (
        <span className="ml-1 text-sm text-muted-foreground">{RATING_LABELS[value - 1]}</span>
      )}
    </div>
  )
}

/**
 * Bloco de avaliações do detalhe do curso: resumo com média, formulário do
 * aluno logado (upsert) e lista das avaliações existentes.
 */
export function CourseReviewsSection({
  courseId,
  onStatsChange,
}: {
  courseId: string
  onStatsChange?: () => void
}) {
  const { user, isAuthenticated } = useAuth()
  const { toast } = useToast()
  const [reviews, setReviews] = useState<CourseReview[]>([])
  const [myReview, setMyReview] = useState<CourseReview | null>(null)
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let alive = true
    setLoading(true)
    Promise.all([
      listCourseReviews(courseId),
      isAuthenticated && user ? getMyCourseReview(courseId, user.id) : Promise.resolve(null),
    ])
      .then(([list, mine]) => {
        if (!alive) return
        setReviews(list)
        setMyReview(mine)
        setRating(mine?.rating || 0)
        setComment(mine?.comment || '')
      })
      .catch(() => {
        if (alive) setReviews([])
      })
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [courseId, isAuthenticated, user])

  const avg =
    reviews.length > 0
      ? Math.round((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length) * 10) / 10
      : 0

  const handleSubmit = async () => {
    if (!user || rating < 1) return
    setSaving(true)
    try {
      const saved = await saveCourseReview(courseId, user.id, rating, comment)
      setMyReview(saved)
      const list = await listCourseReviews(courseId)
      setReviews(list)
      toast({ title: 'Avaliação salva', description: 'Obrigado por avaliar o curso!' })
      onStatsChange?.()
    } catch (err) {
      toast({
        title: 'Não foi possível salvar',
        description: err instanceof Error ? err.message : 'Tente novamente.',
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <section aria-labelledby="course-reviews-heading" className="space-y-4">
      <h2 id="course-reviews-heading" className="text-lg font-semibold">
        Avaliações
      </h2>

      {/* Resumo: média geral + contagem */}
      <div className="flex items-center gap-3 rounded-lg border bg-muted/30 p-4">
        <span className="text-3xl font-bold">{avg > 0 ? avg.toFixed(1) : '—'}</span>
        <div className="space-y-1">
          <Stars value={avg} size={18} />
          <p className="text-sm text-muted-foreground">
            {reviews.length === 0
              ? 'Ainda sem avaliações'
              : `${reviews.length} avaliação${reviews.length > 1 ? 'ões' : ''}`}
          </p>
        </div>
      </div>

      {/* Formulário do aluno logado */}
      {isAuthenticated && user ? (
        <div className="rounded-lg border p-4 space-y-3">
          <p className="text-sm font-medium">{myReview ? 'Sua avaliação' : 'Avalie este curso'}</p>
          <StarPicker value={rating} onChange={setRating} />
          <Textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Deixe um comentário (opcional)"
            aria-label="Comentário da avaliação"
            maxLength={2000}
            rows={3}
          />
          <div className="flex items-center gap-2">
            <Button onClick={handleSubmit} disabled={saving || rating < 1} size="sm">
              {saving ? 'Salvando…' : myReview ? 'Atualizar avaliação' : 'Enviar avaliação'}
            </Button>
            {myReview && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setRating(myReview.rating)
                  setComment(myReview.comment)
                }}
              >
                Cancelar
              </Button>
            )}
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Entre na sua conta para avaliar este curso.</p>
      )}

      {/* Lista de avaliações */}
      {loading ? (
        <p className="text-sm text-muted-foreground">Carregando avaliações…</p>
      ) : reviews.length === 0 ? (
        <p className="text-sm text-muted-foreground">Seja o primeiro a avaliar este curso.</p>
      ) : (
        <ul className="space-y-3">
          {reviews.map((r) => (
            <li key={r.id} className="rounded-lg border p-4 space-y-2">
              <div className="flex items-center gap-2">
                <Avatar className="h-7 w-7">
                  <AvatarImage
                    src={`https://img.usecurling.com/ppl/thumbnail?seed=${r.user}`}
                    alt=""
                  />
                  <AvatarFallback>{(r.user_name || 'A')[0].toUpperCase()}</AvatarFallback>
                </Avatar>
                <span className="text-sm font-medium">{r.user_name}</span>
                <Stars value={r.rating} size={13} />
              </div>
              {r.comment && <p className="text-sm text-muted-foreground">{r.comment}</p>}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/**
 * Bloco de progresso do aluno: lista de itens/aulas do curso com checkbox de
 * concluído + barra de % — persistido em course_progress (não localStorage).
 * Quando o curso não tem itens cadastrados, permite marcar o curso inteiro
 * como concluído (100%).
 */
export function CourseProgressSection({
  courseId,
  courseTitle,
  courseItems,
  onPercentChange,
}: {
  courseId: string
  courseTitle: string
  courseItems: CourseItem[]
  onPercentChange?: (percent: number) => void
}) {
  const { user, isAuthenticated } = useAuth()
  const { toast } = useToast()
  const [progress, setProgress] = useState<CourseProgress | null>(null)
  const [loading, setLoading] = useState(true)
  const [savingKey, setSavingKey] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    if (!isAuthenticated || !user) {
      setLoading(false)
      return
    }
    setLoading(true)
    getMyCourseProgress(courseId, user.id)
      .then((p) => alive && setProgress(p))
      .catch(() => alive && setProgress(null))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [courseId, isAuthenticated, user])

  if (!isAuthenticated || !user || loading) return null

  const total = courseItems.length
  const completed = progress?.completed_items || []
  const percent =
    total > 0
      ? Math.round(
          (completed.filter((k) => courseItems.some((it) => it.key === k)).length / total) * 100,
        )
      : completed.length > 0
        ? 100
        : 0

  const persist = async (nextItems: string[], key: string | null) => {
    if (!user) return
    setSavingKey(key)
    try {
      const saved = await saveCourseProgress(courseId, user.id, nextItems, total)
      setProgress(saved)
      onPercentChange?.(saved.percent)
      toast({ title: 'Progresso salvo' })
    } catch (err) {
      toast({
        title: 'Erro ao salvar progresso',
        description: err instanceof Error ? err.message : 'Tente novamente.',
        variant: 'destructive',
      })
    } finally {
      setSavingKey(null)
    }
  }

  const toggleItem = (key: string) => {
    const next = completed.includes(key) ? completed.filter((k) => k !== key) : [...completed, key]
    persist(next, key)
  }

  return (
    <section aria-labelledby="course-progress-heading" className="space-y-3">
      <h2 id="course-progress-heading" className="text-lg font-semibold">
        Seu progresso
      </h2>

      <div className="flex items-center gap-3">
        <Progress value={percent} className="flex-1" aria-label={`${percent}% concluído`} />
        <span className="text-sm font-semibold tabular-nums">{percent}%</span>
      </div>

      {total === 0 ? (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={completed.length > 0}
            onChange={() => persist(completed.length > 0 ? [] : ['__done'], null)}
            className="h-4 w-4 accent-primary"
          />
          Marcar curso inteiro como concluído
        </label>
      ) : (
        <ul className="space-y-2">
          {courseItems.map((item) => {
            const done = completed.includes(item.key)
            return (
              <li key={item.key} className="rounded-md border p-3 hover:bg-muted/40">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={done}
                    onChange={() => toggleItem(item.key)}
                    disabled={savingKey !== null}
                    className="h-4 w-4 accent-primary"
                  />
                  <span className={done ? 'line-through text-muted-foreground' : ''}>
                    {item.title}
                  </span>
                </label>
                <CourseLessonComments
                  courseId={courseId}
                  itemId={item.key}
                  lessonTitle={item.title}
                />
                <div className="mt-2">
                  <LessonCalendarAction
                    courseId={courseId}
                    courseTitle={courseTitle}
                    itemKey={item.key}
                    itemTitle={item.title}
                  />
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
