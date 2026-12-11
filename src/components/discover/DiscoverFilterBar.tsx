import { Hash, Layers, Search, SlidersHorizontal, Target, X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import {
  FORMAT_FILTERS,
  FUNNEL_FILTERS,
  ORIGIN_FILTERS,
  SORT_OPTIONS,
  type FormatFilter,
  type FunnelFilter,
  type OriginFilter,
  type SortOrder,
} from '@/components/discover/discover-types'
import { cn } from '@/lib/utils'

/**
 * BARRA DE FILTROS DA EXPLORAR: busca (sem acentos), chips de origem,
 * formato, objetivo de funil e categoria — todos com contagem e aria-pressed —
 * além da ordenação (relevância/recência) e do contador de resultados.
 * Mobile-first: linhas rolam horizontalmente sem quebrar o layout.
 */
interface DiscoverFilterBarProps {
  query: string
  onQueryChange: (v: string) => void
  origin: OriginFilter
  onOriginChange: (v: OriginFilter) => void
  format: FormatFilter
  onFormatChange: (v: FormatFilter) => void
  funnel: FunnelFilter
  onFunnelChange: (v: FunnelFilter) => void
  category: string
  onCategoryChange: (v: string) => void
  categories: string[]
  sort: SortOrder
  onSortChange: (v: SortOrder) => void
  counts: {
    origin: Record<OriginFilter, number>
    format: Record<FormatFilter, number>
    funnel: Record<FunnelFilter, number>
    category: Record<string, number>
  }
  totalIdeas: number
  visibleCount: number
  hasActiveFilters: boolean
  onClearAll: () => void
}

interface CountChipProps {
  label: string
  count?: number
  active: boolean
  onClick: () => void
  tone?: 'primary' | 'sky'
}

function CountChip({ label, count, active, onClick, tone = 'primary' }: CountChipProps) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        active
          ? tone === 'primary'
            ? 'border-primary bg-primary text-primary-foreground shadow-sm'
            : 'border-sky-500/50 bg-sky-500/15 text-sky-700 shadow-sm dark:text-sky-300'
          : 'border-border/60 bg-card text-muted-foreground hover:border-border hover:bg-muted/60 hover:text-foreground',
      )}
    >
      {label}
      {typeof count === 'number' && <span className="ml-1 tabular-nums opacity-70">{count}</span>}
    </button>
  )
}

function ChipRow({
  icon,
  label,
  children,
}: {
  icon: React.ReactNode
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="flex items-center gap-1.5 overflow-x-auto py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <span className="mr-1 flex shrink-0 items-center gap-1 text-[11px] font-bold uppercase text-muted-foreground">
        {icon} {label}
      </span>
      {children}
    </div>
  )
}

export function DiscoverFilterBar(props: DiscoverFilterBarProps) {
  const {
    query,
    onQueryChange,
    origin,
    onOriginChange,
    format,
    onFormatChange,
    funnel,
    onFunnelChange,
    category,
    onCategoryChange,
    categories,
    sort,
    onSortChange,
    counts,
    totalIdeas,
    visibleCount,
    hasActiveFilters,
    onClearAll,
  } = props

  return (
    <div className="space-y-3 rounded-2xl border border-border/80 bg-card/60 p-4 shadow-sm sm:p-5">
      {/* Campo de busca */}
      <div className="relative w-full">
        <Search
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          type="search"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="Buscar por tema, hashtag (#blackfriday), data ou objetivo (ex: reels, conversão)…"
          aria-label="Buscar ideias por tema, hashtag, data ou objetivo"
          className="h-10 rounded-xl border-border/80 bg-background pl-10 pr-10 text-sm"
        />
        {query && (
          <button
            type="button"
            onClick={() => onQueryChange('')}
            aria-label="Limpar busca"
            title="Limpar busca"
            className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="h-3.5 w-3.5" aria-hidden />
          </button>
        )}
      </div>

      {/* Linha: abas de origem + contador/limpar */}
      <div className="flex flex-col justify-between gap-3 border-t border-border/50 pt-3 lg:flex-row lg:items-center">
        <ChipRow icon={<SlidersHorizontal className="h-3 w-3" aria-hidden />} label="Origem:">
          {ORIGIN_FILTERS.map((f) => (
            <CountChip
              key={f.value}
              label={f.label}
              count={counts.origin[f.value]}
              active={origin === f.value}
              onClick={() => onOriginChange(f.value)}
            />
          ))}
        </ChipRow>

        <div className="flex shrink-0 flex-wrap items-center gap-2 self-start text-xs lg:self-auto">
          <label htmlFor="explorar-sort" className="sr-only">
            Ordenação dos resultados
          </label>
          <select
            id="explorar-sort"
            value={sort}
            onChange={(e) => onSortChange(e.target.value as SortOrder)}
            className="h-8 rounded-lg border border-border/60 bg-card px-2 text-xs font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <span className="text-muted-foreground">
            <strong className="text-foreground tabular-nums">{visibleCount}</strong> de{' '}
            <span className="tabular-nums">{totalIdeas}</span> ideias
          </span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={onClearAll}
              className="flex items-center gap-1 text-[11px] font-semibold text-purple-600 hover:underline dark:text-purple-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="h-3 w-3" aria-hidden /> Limpar filtros
            </button>
          )}
        </div>
      </div>

      {/* Chips de formato, funil e categoria */}
      <div className="space-y-2 border-t border-border/40 pt-2">
        <ChipRow icon={<Layers className="h-3 w-3 text-purple-500" aria-hidden />} label="Formato:">
          {FORMAT_FILTERS.map((f) => (
            <CountChip
              key={f.value}
              label={f.label}
              count={counts.format[f.value]}
              active={format === f.value}
              onClick={() => onFormatChange(f.value)}
            />
          ))}
        </ChipRow>

        <ChipRow icon={<Target className="h-3 w-3 text-sky-500" aria-hidden />} label="Funil:">
          {FUNNEL_FILTERS.map((f) => (
            <CountChip
              key={f.value}
              label={f.label}
              count={counts.funnel[f.value]}
              active={funnel === f.value}
              onClick={() => onFunnelChange(f.value)}
              tone="sky"
            />
          ))}
        </ChipRow>

        {categories.length > 1 && (
          <ChipRow
            icon={<Hash className="h-3 w-3 text-amber-500" aria-hidden />}
            label="Categoria:"
          >
            <CountChip
              label="Todas"
              count={totalIdeas}
              active={category === 'all'}
              onClick={() => onCategoryChange('all')}
            />
            {categories.map((c) => (
              <CountChip
                key={c}
                label={c}
                count={counts.category[c]}
                active={category === c}
                onClick={() => onCategoryChange(c)}
              />
            ))}
          </ChipRow>
        )}
      </div>
    </div>
  )
}
