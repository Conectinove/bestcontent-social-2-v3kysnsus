/**
 * Galeria "Meus materiais" do Ai Media Studio: grade responsiva com estados de
 * carregamento, vazio e erro — extraída da página para mantê-la enxuta.
 * Cada card expõe "Gerar variações" e "Compartilhar" (colaboração do Studio).
 * Esta rodada: barra de busca por texto (título/prompt), filtros por tipo de
 * mídia (vídeo/imagem/áudio/3D), badge "Agendado para DD/MM HH:mm" nas
 * criações com compartilhamento agendado (migration 0188) e filtro por
 * período de criação (data inicial/final sobre o campo created).
 */
import { useMemo, useState } from 'react'
import {
  Loader2,
  Trash2,
  Play,
  Sparkles,
  RefreshCw,
  CopyPlus,
  Share2,
  Search,
  X,
  CalendarClock,
  CalendarDays,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import type { StudioCreationRecord } from '@/services/ai-studio'
import { cn } from '@/lib/utils'

const TYPE_LABEL: Record<string, string> = {
  geral: 'Geral',
  video: 'Vídeo',
  image: 'Imagem',
  audio: 'Áudio',
  '3d': '3D',
}

type TypeFilter = 'todos' | 'video' | 'image' | 'audio' | '3d'

const TYPE_FILTERS: { value: TypeFilter; label: string }[] = [
  { value: 'todos', label: 'Todos' },
  { value: 'video', label: 'Vídeo' },
  { value: 'image', label: 'Imagem' },
  { value: 'audio', label: 'Áudio' },
  { value: '3d', label: '3D' },
]

function formatScheduleLabel(iso: string): string {
  const d = new Date(iso)
  if (isNaN(d.getTime())) return 'Agendado'
  const pad = (n: number) => String(n).padStart(2, '0')
  return (
    pad(d.getDate()) +
    '/' +
    pad(d.getMonth() + 1) +
    ' ' +
    pad(d.getHours()) +
    ':' +
    pad(d.getMinutes())
  )
}

interface StudioGalleryProps {
  creations: StudioCreationRecord[]
  isLoading: boolean
  loadError: boolean
  onRetry: () => void
  onSelect: (creation: StudioCreationRecord) => void
  onDelete: (creation: StudioCreationRecord) => void
  /** Gera variações a partir da criação — resultado entra na galeria. */
  onGenerateVariations?: (creation: StudioCreationRecord) => void
  /** Abre o modal de compartilhamento (feed + biblioteca). */
  onShare?: (creation: StudioCreationRecord) => void
  /** Abre o modal de editar/cancelar o agendamento (badge "Agendado"). */
  onEditSchedule?: (creation: StudioCreationRecord) => void
  /** Id da criação gerando variações agora (spinner no botão). */
  variationsPendingId?: string | null
}

export function StudioGallery({
  creations,
  isLoading,
  loadError,
  onRetry,
  onSelect,
  onDelete,
  onGenerateVariations,
  onShare,
  onEditSchedule,
  variationsPendingId,
}: StudioGalleryProps) {
  const [query, setQuery] = useState('')
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('todos')
  // Filtro por período de criação (YYYY-MM-DD, inclusivo nas duas pontas).
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [showDateFilter, setShowDateFilter] = useState(false)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    // Limites em ms: "from" pega o início do dia; "to", o fim do dia.
    const fromMs = fromDate ? new Date(fromDate + 'T00:00:00').getTime() : null
    const toMs = toDate ? new Date(toDate + 'T23:59:59.999').getTime() : null
    return creations.filter((c) => {
      if (typeFilter !== 'todos' && c.type !== typeFilter) return false
      if (fromMs !== null || toMs !== null) {
        const createdMs = new Date(c.created || '').getTime()
        if (isNaN(createdMs)) return false
        if (fromMs !== null && createdMs < fromMs) return false
        if (toMs !== null && createdMs > toMs) return false
      }
      if (!q) return true
      const haystack = [c.title, c.prompt, c.model_name, c.model_id]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return haystack.includes(q)
    })
  }, [creations, query, typeFilter, fromDate, toDate])

  const hasActiveFilters =
    query.trim() !== '' || typeFilter !== 'todos' || fromDate !== '' || toDate !== ''
  const clearFilters = () => {
    setQuery('')
    setTypeFilter('todos')
    setFromDate('')
    setToDate('')
    setShowDateFilter(false)
  }

  const getTypeCount = (type: TypeFilter) =>
    type === 'todos' ? creations.length : creations.filter((c) => c.type === type).length

  return (
    <section aria-label="Meus materiais" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-lg font-black uppercase tracking-tight font-heading">Meus materiais</h3>
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-muted-foreground">
            {hasActiveFilters
              ? `${filtered.length} de ${creations.length}`
              : `${creations.length} criação(ões)`}
          </span>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-muted-foreground hover:text-foreground"
            aria-label="Recarregar materiais"
            onClick={onRetry}
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {creations.length > 0 && (
        <div className="space-y-2">
          {/* Busca por texto (título/prompt) */}
          <div className="relative">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none"
              aria-hidden
            />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por título ou prompt…"
              aria-label="Buscar materiais por título ou prompt"
              className="pl-9 h-9 text-xs"
            />
            {query && (
              <button
                type="button"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:text-foreground"
                aria-label="Limpar busca"
                onClick={() => setQuery('')}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Filtro por período de criação (toggle + inputs de data) */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowDateFilter((v) => !v)}
              aria-expanded={showDateFilter}
              aria-controls="studio-gallery-date-filter"
              className={cn(
                'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-primary',
                fromDate || toDate || showDateFilter
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'border-border/70 text-muted-foreground hover:text-foreground hover:border-foreground/40',
              )}
            >
              <CalendarDays className="h-3 w-3" aria-hidden />
              <span>Período</span>
            </button>
            {showDateFilter && (
              <div id="studio-gallery-date-filter" className="flex flex-wrap items-center gap-1.5">
                <Input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  aria-label="Criado a partir de"
                  className="h-8 w-[140px] text-[11px]"
                />
                <span className="text-[11px] text-muted-foreground" aria-hidden>
                  até
                </span>
                <Input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  aria-label="Criado até"
                  className="h-8 w-[140px] text-[11px]"
                />
              </div>
            )}
          </div>

          {/* Filtros por tipo de mídia (mesmas abas do gerador) */}
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Filtrar por tipo de mídia"
          >
            {TYPE_FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => setTypeFilter(f.value)}
                aria-pressed={typeFilter === f.value}
                className={cn(
                  'rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-primary',
                  typeFilter === f.value
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'border-border/70 text-muted-foreground hover:text-foreground hover:border-foreground/40',
                )}
              >
                {f.label}
                <span className={cn('ml-1 opacity-60', typeFilter === f.value && 'opacity-80')}>
                  {getTypeCount(f.value)}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="py-14 flex flex-col items-center justify-center gap-2 text-muted-foreground text-xs border border-dashed rounded-2xl">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
          Carregando materiais...
        </div>
      ) : loadError ? (
        <div className="py-10 flex flex-col items-center justify-center gap-3 text-center border border-dashed border-destructive/40 rounded-2xl px-6">
          <p className="text-xs text-muted-foreground">
            Não foi possível carregar seus materiais agora.
          </p>
          <Button variant="outline" size="sm" className="gap-1.5 text-xs" onClick={onRetry}>
            <RefreshCw className="h-3.5 w-3.5" />
            Tentar novamente
          </Button>
        </div>
      ) : creations.length === 0 ? (
        <div className="py-14 flex flex-col items-center justify-center gap-2 text-center border border-dashed rounded-2xl px-6">
          <Sparkles className="h-6 w-6 text-primary/60" aria-hidden />
          <p className="text-xs text-muted-foreground max-w-[320px]">
            Nenhum material ainda. Descreva uma ideia acima e clique em{' '}
            <span className="font-semibold text-foreground">Gerar mídia</span> — ou peça uma
            sugestão ao Studio Agent.
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-12 flex flex-col items-center justify-center gap-2 text-center border border-dashed rounded-2xl px-6">
          <Search className="h-5 w-5 text-muted-foreground/60" aria-hidden />
          <p className="text-xs text-muted-foreground max-w-[320px]">
            Nenhuma mídia corresponde aos filtros.
          </p>
          {hasActiveFilters && (
            <Button variant="outline" size="sm" className="gap-1.5 text-xs" onClick={clearFilters}>
              <X className="h-3.5 w-3.5" />
              Limpar filtros
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((c) => (
            <div
              key={c.id}
              className="group rounded-2xl overflow-hidden border border-border/80 bg-card hover:border-primary/50 shadow-xs hover:shadow-lg transition-all flex flex-col"
            >
              <button
                type="button"
                className="relative aspect-video bg-muted overflow-hidden text-left"
                onClick={() => onSelect(c)}
                aria-label={`Abrir material ${c.title || c.prompt}`}
              >
                {c.preview_url ? (
                  <img
                    src={c.preview_url}
                    alt={c.title || c.prompt}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 motion-reduce:transform-none"
                  />
                ) : (
                  <span className="w-full h-full flex items-center justify-center text-muted-foreground">
                    <Play className="h-6 w-6" aria-hidden />
                  </span>
                )}
                <span className="absolute top-2 right-2 flex flex-col items-end gap-1">
                  <Badge className="bg-black/70 backdrop-blur-md text-white text-[10px] border border-white/20">
                    {TYPE_LABEL[c.type] ?? c.type}
                  </Badge>
                  {c.share_status === 'scheduled' && c.scheduled_share_at && (
                    <Badge
                      title={
                        'Compartilhamento agendado para ' +
                        formatScheduleLabel(c.scheduled_share_at)
                      }
                      className="bg-amber-500/90 backdrop-blur-md text-white text-[10px] border border-white/20 gap-1"
                    >
                      <CalendarClock className="h-2.5 w-2.5" aria-hidden />
                      <span>Agendado {formatScheduleLabel(c.scheduled_share_at)}</span>
                    </Badge>
                  )}
                </span>
              </button>
              <div className="p-3 space-y-1 flex-1 flex flex-col justify-between">
                <button
                  type="button"
                  className="text-left"
                  onClick={() => onSelect(c)}
                  aria-label={`Abrir material ${c.title || c.prompt}`}
                >
                  <h4 className="text-xs font-bold line-clamp-2 leading-snug">
                    {c.title || c.prompt}
                  </h4>
                </button>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[10px] text-muted-foreground truncate">
                    {c.model_name || c.model_id}
                  </span>
                  <div className="flex items-center gap-0.5">
                    {onEditSchedule && c.share_status === 'scheduled' && c.scheduled_share_at && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 text-amber-600 hover:text-amber-500"
                        aria-label={`Editar agendamento de ${c.title || c.prompt}`}
                        title={`Editar agendamento (${formatScheduleLabel(c.scheduled_share_at)})`}
                        onClick={() => onEditSchedule(c)}
                      >
                        <CalendarClock className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    {onGenerateVariations && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 text-muted-foreground hover:text-primary"
                        aria-label={`Gerar variações de ${c.title || c.prompt}`}
                        title="Gerar variações"
                        disabled={variationsPendingId === c.id}
                        onClick={() => onGenerateVariations(c)}
                      >
                        {variationsPendingId === c.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <CopyPlus className="h-3.5 w-3.5" />
                        )}
                      </Button>
                    )}
                    {onShare && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 text-muted-foreground hover:text-primary"
                        aria-label={`Compartilhar ${c.title || c.prompt}`}
                        title="Compartilhar no feed e salvar na biblioteca"
                        onClick={() => onShare(c)}
                      >
                        <Share2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 text-muted-foreground hover:text-destructive"
                      aria-label={`Excluir material ${c.title || c.prompt}`}
                      onClick={() => onDelete(c)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

export default StudioGallery
