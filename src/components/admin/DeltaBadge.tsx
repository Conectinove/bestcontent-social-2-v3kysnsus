import { memo } from 'react'
import { ArrowDown, ArrowUp, Minus } from 'lucide-react'
import { Badge } from '@/components/ui/badge'

/**
 * Badge de variação vs. mês anterior (ex. "↑ 12% vs mês ant.") usado nos
 * cards do dashboard admin. Estado "estável" quando |Δ| < 1%.
 */

export interface DeltaInfo {
  dir: 'up' | 'down' | 'flat'
  /** Texto pronto para exibição, ex.: "12% vs mês ant." */
  label: string
}

export function deltaInfo(current: number, previous: number): DeltaInfo | null {
  if (!previous) {
    return current > 0 ? { dir: 'up', label: 'novo vs mês ant.' } : null
  }
  const pct = ((current - previous) / previous) * 100
  if (Math.abs(pct) < 1) {
    return { dir: 'flat', label: 'estável vs mês ant.' }
  }
  const dir: DeltaInfo['dir'] = pct > 0 ? 'up' : 'down'
  return { dir, label: `${Math.abs(Math.round(pct))}% vs mês ant.` }
}

type Props = {
  delta: DeltaInfo | null
  className?: string
}

export const DeltaBadge = memo(function DeltaBadge({ delta, className }: Props) {
  if (!delta) return null
  if (delta.dir === 'flat') {
    return (
      <Badge
        variant="outline"
        className={'gap-1 text-[10px] font-semibold text-muted-foreground ' + (className || '')}
      >
        <Minus className="w-3 h-3" aria-hidden /> {delta.label}
      </Badge>
    )
  }
  const up = delta.dir === 'up'
  return (
    <Badge
      variant="outline"
      className={
        (up
          ? 'gap-1 text-[10px] font-semibold text-emerald-600 border-emerald-600/30 bg-emerald-500/10 '
          : 'gap-1 text-[10px] font-semibold text-red-600 border-red-600/30 bg-red-500/10 ') +
        (className || '')
      }
    >
      {up ? (
        <ArrowUp className="w-3 h-3" aria-hidden />
      ) : (
        <ArrowDown className="w-3 h-3" aria-hidden />
      )}
      {delta.label}
    </Badge>
  )
})
