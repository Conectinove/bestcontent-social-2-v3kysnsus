/**
 * Favoritos de combinações de filtros do Feed: salvar a combinação atual com
 * um nome, reaplicar com um clique e remover.
 */
import { useState } from 'react'
import { Bookmark, BookmarkPlus, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  saveFeedFavorites,
  type FeedFavoriteFilter,
  type FeedFilterCombo,
} from '@/lib/feed-filter-favorites'

interface FeedFavoriteFiltersProps {
  userId: string
  favorites: FeedFavoriteFilter[]
  onFavoritesChange: (next: FeedFavoriteFilter[]) => void
  currentCombo: FeedFilterCombo
  activeFavoriteId: string | null
  onApply: (favorite: FeedFavoriteFilter) => void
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

  const persist = (next: FeedFavoriteFilter[]) => {
    onFavoritesChange(next)
    saveFeedFavorites(userId, next)
  }

  const handleSave = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return
    const favorite: FeedFavoriteFilter = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name: trimmed,
      combo: currentCombo,
    }
    persist([...favorites, favorite])
    setName('')
    setSaving(false)
  }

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
                className="px-2.5 py-1 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {f.name}
              </button>
              <button
                type="button"
                onClick={() => persist(favorites.filter((x) => x.id !== f.id))}
                aria-label={`Remover favorito ${f.name}`}
                className="pr-2 pl-0.5 py-1 opacity-70 hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-full"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )
        })}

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
          <Button type="submit" size="sm" className="h-8 text-xs" disabled={!name.trim()}>
            Salvar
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
