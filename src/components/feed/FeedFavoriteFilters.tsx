/**
 * Favoritos de combinações de filtros do Feed: salvar a combinação atual com
 * um nome, reaplicar com um clique e remover. Persistência no backend
 * (coleção feed_filter_favorites) para sincronizar entre dispositivos, com
 * fallback localStorage quando o backend está indisponível. Exporta a lista
 * de favoritos em CSV (padrão da casa: ; pt-BR com BOM) e PDF (janela de
 * impressão), sem dependência nova.
 */
import { useCallback, useEffect, useState } from 'react'
import { Bookmark, BookmarkPlus, FileDown, FileText, Loader2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toast } from '@/hooks/use-toast'
import {
  clearFeedFavorites,
  loadFeedFavorites,
  platformLabel,
  saveFeedFavorites,
  type FeedFavoriteFilter,
  type FeedFilterCombo,
} from '@/lib/feed-filter-favorites'
import {
  createFeedFavorite,
  deleteFeedFavorite,
  syncLocalFeedFavorites,
} from '@/services/feed-favorites-sync'

interface FeedFavoriteFiltersProps {
  userId: string
  favorites: FeedFavoriteFilter[]
  onFavoritesChange: (next: FeedFavoriteFilter[]) => void
  currentCombo: FeedFilterCombo
  activeFavoriteId: string | null
  onApply: (favorite: FeedFavoriteFilter) => void
}

const PERIOD_LABELS: Record<string, string> = {
  todos: 'todos os períodos',
  hoje: 'hoje',
  semana: 'última semana',
  mes: 'último mês',
}

/** Resumo legível de uma combinação de filtros (usado em exportações e títulos). */
export function describeFeedCombo(combo: FeedFilterCombo): string {
  const parts: string[] = []
  if (combo.author && combo.author !== 'todos') parts.push(`autor: ${combo.author}`)
  if (combo.period && combo.period !== 'todos')
    parts.push(`período: ${PERIOD_LABELS[combo.period] || combo.period}`)
  if (combo.sort && combo.sort !== 'recentes') parts.push(`ordem: ${combo.sort}`)
  if (combo.platform && combo.platform !== 'todas')
    parts.push(`plataforma: ${platformLabel(combo.platform)}`)
  return parts.length > 0 ? parts.join(' · ') : 'sem filtros (todos os posts)'
}

export function FeedFavoriteFilters({
  userId,
  favorites,
  onFavoritesChange,
  currentCombo,
  activeFavoriteId,
  onApply,
}: FeedFavoriteFiltersProps) {
  const [saving, setSaving] = useState(false)
  const [name, setName] = useState('')
  const [syncing, setSyncing] = useState(false)

  const persistLocalFallback = (next: FeedFavoriteFilter[]) => {
    onFavoritesChange(next)
    saveFeedFavorites(userId, next)
  }

  // Primeira carga: puxa os favoritos do backend (mesma conta em qualquer
  // dispositivo). Se o localStorage tinha favoritos que o servidor não tem,
  // eles são criados lá uma única vez e o fallback local é limpo.
  useEffect(() => {
    let cancelled = false
    const local = loadFeedFavorites(userId)
    if (local.length > 0) {
      onFavoritesChange(local)
    }
    syncLocalFeedFavorites(local)
      .then((next) => {
        if (cancelled || next.length === 0) return
        onFavoritesChange(next)
        saveFeedFavorites(userId, next)
        clearFeedFavorites(userId)
      })
      .catch(() => {
        // backend indisponível: mantém o que há no localStorage
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId])

  const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed || syncing) return
    setSyncing(true)
    try {
      const next = await createFeedFavorite(trimmed, currentCombo)
      onFavoritesChange(next)
      saveFeedFavorites(userId, next)
      setName('')
      setSaving(false)
    } catch (err) {
      // Backend indisponível (offline/instável): salva só local, como antes
      const favorite: FeedFavoriteFilter = {
        id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name: trimmed,
        combo: currentCombo,
      }
      persistLocalFallback([...favorites, favorite])
      setName('')
      setSaving(false)
      toast({
        title: 'Salvo neste dispositivo',
        description: 'Sem conexão com o servidor — o favorito sincroniza depois.',
        variant: 'destructive',
      })
    } finally {
      setSyncing(false)
    }
  }

  const handleRemove = async (favorite: FeedFavoriteFilter) => {
    const next = favorites.filter((x) => x.id !== favorite.id)
    persistLocalFallback(next)
    if (favorite.id.startsWith('local-')) return
    try {
      const serverNext = await deleteFeedFavorite(favorite.id)
      onFavoritesChange(serverNext)
      saveFeedFavorites(userId, serverNext)
    } catch {
      toast({
        title: 'Não foi possível remover do servidor',
        description: 'O favorito foi removido apenas neste dispositivo.',
        variant: 'destructive',
      })
    }
  }

  // ===== Exportação CSV (padrão do Studio/Labs: separador ; pt-BR, BOM) =====
  const exportCsv = useCallback(() => {
    if (favorites.length === 0) return
    const esc = (v: string | number): string => {
      const s = String(v ?? '')
      return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
    }
    const lines: string[] = []
    lines.push('Favoritos de filtros do Feed (MidiaViva.ai)')
    lines.push(`Gerado em;${new Date().toLocaleString('pt-BR')}`)
    lines.push('')
    lines.push('Nome;Autor;Período;Ordem;Plataforma')
    for (const f of favorites) {
      const combo = f.combo
      lines.push(
        [
          esc(f.name),
          esc(combo.author || 'todos'),
          esc(PERIOD_LABELS[combo.period] || combo.period || 'todos'),
          esc(combo.sort || 'recentes'),
          esc(combo.platform === 'todas' ? 'todas' : platformLabel(combo.platform)),
        ].join(';'),
      )
    }
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `favoritos-filtros-feed-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
    toast({ title: 'CSV exportado', description: 'Arquivo pronto para o Excel (separador ;).' })
  }, [favorites])

  // ===== Exportação PDF via janela de impressão (padrão dos Labs) ===========
  const exportPdf = useCallback(() => {
    if (favorites.length === 0) return
    const win = window.open('', '_blank', 'width=800,height=600')
    if (!win) {
      toast({
        title: 'Não foi possível abrir a janela de impressão',
        description: 'Libere pop-ups para gerar o PDF.',
        variant: 'destructive',
      })
      return
    }
    const escHtml = (v: string): string =>
      v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    const rows = favorites
      .map((f) => {
        const combo = f.combo
        const cells = [
          escHtml(f.name),
          escHtml(combo.author || 'todos'),
          escHtml(PERIOD_LABELS[combo.period] || combo.period || 'todos'),
          escHtml(combo.sort || 'recentes'),
          escHtml(combo.platform === 'todas' ? 'todas' : platformLabel(combo.platform)),
        ]
        return `<tr>${cells.map((c) => `<td>${c}</td>`).join('')}</tr>`
      })
      .join('')
    win.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<title>Favoritos de filtros do Feed — MidiaViva.ai</title><style>
body{font-family:Georgia,serif;padding:32px;color:#111}
h1{font-size:20px;margin:0 0 2px}
p.meta{font-size:11px;color:#555;margin:0 0 14px}
table{width:100%;border-collapse:collapse;font-size:12px}
th,td{border:1px solid #ccc;padding:5px 8px;text-align:left}
th{background:#f2f2f2;text-transform:uppercase;font-size:10px;letter-spacing:.05em}
@media print{body{padding:0}}
</style></head><body>
<h1>Favoritos de filtros do Feed — MidiaViva.ai</h1>
<p class="meta">Gerado em ${new Date().toLocaleString('pt-BR')} · ${favorites.length} favorito(s)</p>
<table><thead><tr><th>Nome</th><th>Autor</th><th>Período</th><th>Ordem</th><th>Plataforma</th></tr></thead>
<tbody>${rows}</tbody></table>
<script>window.onload=function(){setTimeout(function(){window.print()},150)}</script>
</body></html>`)
    win.document.close()
  }, [favorites])

  return (
    <div className="flex flex-col gap-2 pt-1 border-t border-border/60">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-semibold text-muted-foreground inline-flex items-center gap-1">
          <Bookmark className="w-3.5 h-3.5" /> Favoritos:
        </span>

        {favorites.length === 0 && (
          <span className="text-[11px] text-muted-foreground">Nenhum filtro salvo ainda.</span>
        )}

        {favorites.map((f) => {
          const isActive = activeFavoriteId === f.id
          return (
            <span
              key={f.id}
              className={`inline-flex items-center rounded-full border text-[11px] font-semibold ${
                isActive
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'border-border/70 text-foreground'
              }`}
            >
              <button
                type="button"
                onClick={() => onApply(f)}
                aria-pressed={isActive}
                title={describeFeedCombo(f.combo)}
                className="px-2.5 py-1 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {f.name}
              </button>
              <button
                type="button"
                onClick={() => handleRemove(f)}
                aria-label={`Remover favorito ${f.name}`}
                className="pr-2 pl-0.5 py-1 opacity-70 hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-full"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )
        })}

        {favorites.length > 0 && (
          <>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={exportCsv}
              aria-label="Exportar favoritos de filtros em CSV"
              className="h-7 px-2 text-[11px] font-semibold gap-1 rounded-full text-muted-foreground hover:text-foreground"
            >
              <FileDown className="w-3 h-3" /> CSV
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={exportPdf}
              aria-label="Exportar favoritos de filtros em PDF"
              className="h-7 px-2 text-[11px] font-semibold gap-1 rounded-full text-muted-foreground hover:text-foreground"
            >
              <FileText className="w-3 h-3" /> PDF
            </Button>
          </>
        )}

        {!saving && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setSaving(true)}
            className="h-7 px-2 text-[11px] font-semibold gap-1 rounded-full"
          >
            <BookmarkPlus className="w-3.5 h-3.5" /> Salvar filtros atuais
          </Button>
        )}
      </div>

      {saving && (
        <form onSubmit={handleSave} className="flex flex-wrap items-end gap-2">
          <div className="flex flex-col gap-1">
            <Label htmlFor="feed-favorite-name" className="text-[11px]">
              Nome do favorito
            </Label>
            <Input
              id="feed-favorite-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={40}
              autoComplete="off"
              className="h-8 text-xs w-56"
            />
          </div>
          <Button
            type="submit"
            size="sm"
            className="h-8 text-xs"
            disabled={!name.trim() || syncing}
          >
            {syncing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Salvar'}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 text-xs"
            onClick={() => {
              setSaving(false)
              setName('')
            }}
          >
            Cancelar
          </Button>
        </form>
      )}
    </div>
  )
}
