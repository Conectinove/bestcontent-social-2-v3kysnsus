import { useState } from 'react'
import { Loader2, Target, Trophy } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
import { getMyWeeklyGoal, saveMyWeeklyGoal, type WeekStatus } from '@/services/course-weekly-goals'
import { cn } from '@/lib/utils'

/**
 * META SEMANAL DE ESTUDO (dashboard /app/meus-cursos): o aluno define quantas
 * aulas quer concluir por semana e vê o progresso da semana corrente (seg →
 * dom) com barra visual e mensagem de status.
 */

function mondayKey(d = new Date()): string {
  const date = new Date(d)
  const dow = (date.getDay() + 6) % 7 // 0 = segunda
  date.setDate(date.getDate() - dow)
  return date.toISOString().slice(0, 10)
}

function statusMessage(status: WeekStatus): { text: string; done: boolean } {
  if (status.remaining <= 0) return { text: 'Meta batida! 🎉', done: true }
  if (status.remaining === 1)
    return { text: `Falta ${status.remaining} aula para bater a meta!`, done: false }
  return {
    text: `Faltam ${status.remaining} aulas para bater a meta!`,
    done: false,
  }
}

export interface WeeklyGoalCardProps {
  userId: string
  /** Chama ao salvar a meta (para outros widgets reagirem, se necessário). */
  onGoalSaved?: (goal: number | null) => void
}

export function WeeklyGoalCard({ userId, onGoalSaved }: WeeklyGoalCardProps) {
  const [loaded, setLoaded] = useState(false)
  const [goal, setGoal] = useState<number | null>(null)
  const [inputValue, setInputValue] = useState('5')
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState<WeekStatus>({
    key: mondayKey(),
    done: 0,
    target: 5,
    remaining: 5,
  })
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Carrega a meta salva (uma vez). Sem meta: status zerado, sem card vazio.
  if (!loaded) {
    setLoaded(true)
    getMyWeeklyGoal(userId)
      .then((res) => {
        if (res) {
          setGoal(res.goal.target)
          setInputValue(String(res.goal.target))
          setStatus(res.status)
        } else {
          setGoal(null)
          setStatus((s) => ({ ...s, target: 0, remaining: 0 }))
        }
      })
      .catch(() => setGoal(null))
  }

  const handleSave = async () => {
    const n = Math.round(Number(inputValue))
    if (!Number.isFinite(n) || n < 1 || n > 70) {
      setError('Informe um número entre 1 e 70.')
      return
    }
    setSaving(true)
    setError(null)
    try {
      const res = await saveMyWeeklyGoal(userId, n)
      setGoal(res.goal.target)
      setStatus(res.status)
      setEditing(false)
      onGoalSaved?.(res.goal.target)
    } catch {
      setError('Não foi possível salvar a meta. Tente novamente.')
    } finally {
      setSaving(false)
    }
  }

  const msg = statusMessage(status)
  const percent =
    status.target > 0 ? Math.min(100, Math.round((status.done / status.target) * 100)) : 0

  return (
    <Card className="rounded-2xl border-primary/20 bg-gradient-to-br from-primary/5 via-background to-pink-500/5">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Target className="h-5 w-5 text-primary" aria-hidden />
          Meta semanal de estudo
        </CardTitle>
        <CardDescription>
          Quantas aulas você quer concluir por semana — de segunda a domingo.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {editing || goal === null ? (
          <div className="space-y-2">
            <Label htmlFor="weekly-goal-input">Aulas por semana</Label>
            <div className="flex items-center gap-2">
              <Input
                id="weekly-goal-input"
                type="number"
                inputMode="numeric"
                min={1}
                max={70}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                className="w-24"
                aria-describedby={error ? 'weekly-goal-error' : undefined}
              />
              <Button type="button" size="sm" onClick={handleSave} disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : 'Salvar meta'}
              </Button>
              {goal !== null && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setEditing(false)
                    setInputValue(String(goal))
                    setError(null)
                  }}
                >
                  Cancelar
                </Button>
              )}
            </div>
            {error && (
              <p id="weekly-goal-error" role="alert" className="text-xs text-destructive">
                {error}
              </p>
            )}
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-muted-foreground">
                Meta:{' '}
                <span className="font-bold text-foreground tabular-nums">
                  {status.target} {status.target === 1 ? 'aula' : 'aulas'}/semana
                </span>
              </p>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 text-xs"
                onClick={() => {
                  setInputValue(String(goal))
                  setEditing(true)
                }}
              >
                Editar meta
              </Button>
            </div>

            <div className="space-y-2">
              <div className="flex items-baseline justify-between">
                <span className="text-2xl font-black tabular-nums text-primary">
                  {status.done}
                  <span className="text-sm font-semibold text-muted-foreground">
                    {' '}
                    / {status.target}
                  </span>
                </span>
                <span
                  className={cn(
                    'flex items-center gap-1 text-sm font-semibold',
                    msg.done
                      ? 'text-green-600 dark:text-green-400'
                      : 'text-amber-600 dark:text-amber-400',
                  )}
                >
                  {msg.done && <Trophy className="h-4 w-4" aria-hidden />}
                  {msg.text}
                </span>
              </div>
              <Progress
                value={percent}
                className="h-3"
                aria-label={`${status.done} de ${status.target} aulas da meta semanal`}
              />
              <p className="text-xs text-muted-foreground tabular-nums">
                {percent}% da meta desta semana
              </p>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}
