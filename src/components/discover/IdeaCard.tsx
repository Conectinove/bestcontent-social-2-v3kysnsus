import { CalendarDays, Bookmark, BookmarkCheck, Hash, Sparkles, Wand2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import type { SuggestedIdea } from '@/components/discover/discover-types'

/**
 * CARD DE IDEIA DA EXPLORAR: capa (imagem ou fallback em degradê), badges de
 * badge/formato/funil sobre a capa, autor ou data no rodapé da capa, badges de
 * correspondência semântica, título/descrição com truncamento e hashtags
 * clicáveis. Ações: salvar na biblioteca e usar a ideia no criador.
 */
interface IdeaCardProps {
  idea: SuggestedIdea
  saved: boolean
  saving: boolean
  matchReason?: string
  additionalBadge?: string
  /** Termo de busca limpo (sem #), para destacar a hashtag selecionada. */
  activeTag: string
  /** Abre o detalhe completo da ideia (título clicável). */
  onOpen?: () => void
  onSave: () => void
  onUse: () => void
  onToggleTag: (tag: string) => void
}

export function IdeaCard({
  idea,
  saved,
  saving,
  matchReason,
  additionalBadge,
  activeTag,
  onOpen,
  onSave,
  onUse,
  onToggleTag,
}: IdeaCardProps) {
  return (
    <Card className="group flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-card/70 transition-all duration-200 hover:border-primary/40 hover:bg-card hover:shadow-lg">
      {/* Capa com fallback */}
      <div className="relative aspect-video w-full overflow-hidden bg-muted">
        {idea.coverImage ? (
          <img
            src={idea.coverImage}
            alt={idea.title}
            width={600}
            height={400}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-primary/15 via-primary/8 to-primary/5">
            <Sparkles className="h-8 w-8 text-primary/40" aria-hidden />
          </div>
        )}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />

        {/* Badges sobre a capa */}
        <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2">
          {idea.badge ? (
            <Badge className="border-white/20 bg-black/80 px-2.5 py-0.5 text-[11px] font-bold text-white backdrop-blur-md">
              {idea.badge}
            </Badge>
          ) : (
            <Badge className="bg-primary px-2.5 py-0.5 text-[11px] font-bold text-white">
              {idea.category}
            </Badge>
          )}
          <div className="flex flex-wrap items-center justify-end gap-1">
            {idea.format && (
              <Badge
                variant="outline"
                className="border-white/20 bg-black/60 px-2 py-0.5 text-[10px] font-bold uppercase text-white backdrop-blur-md"
              >
                {idea.format}
              </Badge>
            )}
            {idea.funnelObjective && (
              <Badge
                variant="outline"
                className="border-sky-400/40 bg-sky-950/80 px-2 py-0.5 text-[10px] font-bold text-sky-200 backdrop-blur-md"
              >
                {idea.funnelObjective}
              </Badge>
            )}
          </div>
        </div>

        {/* Autor ou data no rodapé da capa */}
        {(idea.author || idea.dateLabel) && (
          <div className="absolute inset-x-3 bottom-2.5 flex items-center justify-between gap-2 text-xs text-white/90">
            {idea.author && (
              <span className="truncate font-semibold text-purple-200">{idea.author}</span>
            )}
            {idea.dateLabel && (
              <span className="inline-flex shrink-0 items-center gap-1 font-bold text-amber-200">
                <CalendarDays className="h-3.5 w-3.5" aria-hidden />
                {idea.dateLabel}
              </span>
            )}
          </div>
        )}
      </div>

      <CardContent className="flex flex-1 flex-col gap-2 p-4 sm:p-5">
        {/* Correspondência semântica (busca por intenção) */}
        {(matchReason || additionalBadge) && (
          <div className="flex flex-wrap items-center gap-1.5">
            {matchReason && (
              <span className="inline-flex items-center gap-1 rounded-md border border-purple-500/20 bg-purple-500/10 px-2 py-0.5 text-[10px] font-semibold text-purple-700 dark:text-purple-300">
                <Sparkles
                  className="h-3 w-3 shrink-0 text-purple-600 dark:text-purple-400"
                  aria-hidden
                />
                {matchReason}
              </span>
            )}
            {additionalBadge && (
              <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/20 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                {additionalBadge}
              </span>
            )}
          </div>
        )}

        <h4 className="line-clamp-2 text-base font-extrabold leading-snug text-foreground transition-colors group-hover:text-primary sm:text-lg">
          {onOpen ? (
            <button
              type="button"
              onClick={onOpen}
              aria-label={`Abrir detalhe da ideia ${idea.title}`}
              className="text-left underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
            >
              {idea.title}
            </button>
          ) : (
            idea.title
          )}
        </h4>
        <p className="line-clamp-3 text-xs leading-relaxed text-muted-foreground sm:text-sm">
          {idea.description}
        </p>

        {/* Hashtags clicáveis */}
        {idea.hashtags && idea.hashtags.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {idea.hashtags.map((tag) => {
              const cleanTag = tag.toLowerCase().replace(/^#+/, '')
              const isSelected = cleanTag === activeTag
              return (
                <button
                  key={tag}
                  type="button"
                  aria-pressed={isSelected}
                  title={`Filtrar por ${tag}`}
                  onClick={() => onToggleTag(tag)}
                  className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    isSelected
                      ? 'bg-purple-600 text-white shadow-xs'
                      : 'border border-border/60 bg-muted/70 text-muted-foreground hover:border-purple-500/30 hover:bg-purple-500/15 hover:text-purple-600 dark:hover:text-purple-300'
                  }`}
                >
                  <Hash className="h-2.5 w-2.5 shrink-0 opacity-70" aria-hidden />
                  <span className="max-w-28 truncate">{tag.replace(/^#+/, '')}</span>
                </button>
              )
            })}
          </div>
        )}

        {/* Ações */}
        <div className="mt-auto flex items-center justify-between gap-2 border-t border-border/40 pt-3">
          <Button
            type="button"
            variant={saved ? 'secondary' : 'outline'}
            size="sm"
            disabled={saving}
            onClick={onSave}
            className={`gap-1.5 text-xs font-semibold transition-colors ${
              saved
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                : ''
            }`}
          >
            {saved ? (
              <>
                <BookmarkCheck className="h-3.5 w-3.5 text-emerald-500" aria-hidden />
                <span>Salva</span>
              </>
            ) : (
              <>
                <Bookmark className="h-3.5 w-3.5" aria-hidden />
                <span>{saving ? 'Salvando…' : 'Salvar'}</span>
              </>
            )}
          </Button>

          <Button
            type="button"
            size="sm"
            onClick={onUse}
            className="gap-1 bg-primary text-xs font-bold text-primary-foreground shadow-xs hover:bg-primary/90"
          >
            <Wand2 className="h-3.5 w-3.5" aria-hidden />
            <span>Usar ideia</span>
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
