import { useState } from 'react'
import {
  X,
  Clock,
  Lock,
  Unlock,
  ChevronDown,
  ChevronUp,
  Eye,
  Pencil,
  GraduationCap,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { cn } from '@/lib/utils'
import {
  formatLessonDuration,
  getLessonMeta,
  isLessonBlock,
  summarizeModuleLessons,
  withLessonMeta,
  type LessonStatus,
} from '@/components/studio/lesson-advanced'
import type { SecondBrainBlock } from '@/services/second-brain'

/**
 * LessonAdvancedControls — frente 3: controle avançado por aula no editor
 * MagicAuthor. Cada bloco-título pode virar "aula" com status
 * (rascunho/publicada), duração estimada e pré-requisito em sequência.
 * Autocontido: bloco que ainda não é aula mostra só o gatilho; ao interagir,
 * os controles expandem e o bloco ganha metadata.lesson.
 */

interface LessonAdvancedControlsProps {
  block: SecondBrainBlock
  index: number
  total: number
  onChange: (block: SecondBrainBlock) => void
  onMove: (direction: 'up' | 'down') => void
  onRemove: () => void
}

export function LessonAdvancedControls({
  block,
  index,
  total,
  onChange,
  onMove,
  onRemove,
}: LessonAdvancedControlsProps) {
  const [expanded, setExpanded] = useState(false)
  const isLesson = isLessonBlock(block)
  const open = isLesson || expanded
  const meta = getLessonMeta(block)

  const updateMeta = (
    patch: Partial<{ status: LessonStatus; duration_min: number; prerequisite: boolean }>,
  ) => {
    onChange(withLessonMeta(block, { ...meta, ...patch }))
  }

  if (!open) {
    return (
      <Button
        size="sm"
        variant="ghost"
        onClick={() => setExpanded(true)}
        className="h-6 gap-1 px-2 text-[10px] font-bold text-purple-300 hover:bg-purple-950/40 hover:text-purple-200"
      >
        <GraduationCap className="h-3 w-3" aria-hidden />
        Controle de aula
      </Button>
    )
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-purple-500/30 bg-purple-950/30 px-2 py-1.5">
      <Badge
        className={cn(
          'cursor-pointer select-none border text-[10px] font-bold uppercase tracking-wider',
          meta.status === 'publicada'
            ? 'border-emerald-500/50 bg-emerald-950/60 text-emerald-300'
            : 'border-amber-500/50 bg-amber-950/60 text-amber-300',
        )}
        onClick={() =>
          updateMeta({ status: meta.status === 'publicada' ? 'rascunho' : 'publicada' })
        }
        title="Alternar rascunho/publicada"
      >
        {meta.status === 'publicada' ? (
          <Eye className="mr-1 h-3 w-3" aria-hidden />
        ) : (
          <Pencil className="mr-1 h-3 w-3" aria-hidden />
        )}
        {meta.status}
      </Badge>

      <label className="flex items-center gap-1 text-[10px] font-bold text-slate-400">
        <Clock className="h-3 w-3" aria-hidden />
        Duração
        <Input
          type="number"
          min={0}
          max={600}
          step={5}
          value={meta.duration_min || ''}
          onChange={(e) => updateMeta({ duration_min: Number(e.target.value) || 0 })}
          className="h-6 w-14 rounded-md border-slate-700 bg-slate-900 px-1.5 text-center text-[11px] text-white"
          aria-label="Duração estimada (minutos)"
        />
        min
      </label>

      <button
        type="button"
        onClick={() => updateMeta({ prerequisite: !meta.prerequisite })}
        aria-pressed={meta.prerequisite}
        title="Pré-requisito: aula só desbloqueia após a anterior concluída"
        className={cn(
          'flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold transition-colors',
          meta.prerequisite
            ? 'bg-purple-600/40 text-purple-200 hover:bg-purple-600/60'
            : 'bg-slate-800 text-slate-400 hover:text-white',
        )}
      >
        {meta.prerequisite ? (
          <>
            <Lock className="h-3 w-3" aria-hidden /> Sequência
          </>
        ) : (
          <>
            <Unlock className="h-3 w-3" aria-hidden /> Livre
          </>
        )}
      </button>

      <div className="ml-auto flex items-center gap-0.5">
        <Button
          size="icon"
          variant="ghost"
          className="h-6 w-6 text-slate-400 hover:text-white"
          disabled={index === 0}
          aria-label="Mover aula para cima"
          onClick={() => onMove('up')}
        >
          <ChevronUp className="h-3.5 w-3.5" aria-hidden />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          className="h-6 w-6 text-slate-400 hover:text-white"
          disabled={index === total - 1}
          aria-label="Mover aula para baixo"
          onClick={() => onMove('down')}
        >
          <ChevronDown className="h-3.5 w-3.5" aria-hidden />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          className="h-6 w-6 text-rose-400 hover:bg-rose-950/40 hover:text-rose-300"
          aria-label="Remover aula"
          onClick={onRemove}
        >
          <X className="h-3.5 w-3.5" aria-hidden />
        </Button>
      </div>
    </div>
  )
}

interface ModuleLessonsSummaryProps {
  blocks: SecondBrainBlock[]
  className?: string
}

/** Resumo do módulo: X de Y aulas publicadas, duração total e travadas. */
export function ModuleLessonsSummary({ blocks, className }: ModuleLessonsSummaryProps) {
  const summary = summarizeModuleLessons(blocks)
  if (summary.total === 0) return null
  const percent = Math.round((summary.published / summary.total) * 100)

  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-3 rounded-xl border border-slate-800 bg-slate-900/60 px-3 py-2 text-[11px] font-semibold text-slate-400',
        className,
      )}
    >
      <span className="text-slate-300">
        {summary.published} de {summary.total} aulas publicadas
      </span>
      <Progress
        value={percent}
        className="h-1.5 w-24"
        aria-label={`${percent}% das aulas publicadas`}
      />
      <span className="flex items-center gap-1">
        <Clock className="h-3 w-3" aria-hidden />
        {formatLessonDuration(summary.totalMinutes)}
      </span>
      {summary.drafts > 0 && <span className="text-amber-300">{summary.drafts} em rascunho</span>}
      {summary.locked > 0 && (
        <span className="flex items-center gap-1 text-purple-300">
          <Lock className="h-3 w-3" aria-hidden />
          {summary.locked} travada{summary.locked > 1 ? 's' : ''} na sequência
        </span>
      )}
      <span className="ml-auto" />
    </div>
  )
}
