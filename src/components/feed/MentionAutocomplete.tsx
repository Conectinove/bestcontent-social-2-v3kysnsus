import { useEffect, useMemo, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { filterMentionCandidates, type MentionCandidate } from '@/lib/comment-mentions'

interface MentionAutocompleteProps {
  /** Texto do campo e posição do cursor (selectionStart). */
  value: string
  cursorPos: number
  users: MentionCandidate[]
  onPick: (user: MentionCandidate) => void
  /** Fecha o popover (ex.: Escape / clique fora / envio). */
  onClose: () => void
  className?: string
}

/**
 * Autocomplete de @menções: abre quando há '@<prefixo>' logo antes do cursor,
 * lista usuários (nome/avatar) e fecha no Escape ou clique fora.
 */
export default function MentionAutocomplete({
  value,
  cursorPos,
  users,
  onPick,
  onClose,
  className,
}: MentionAutocompleteProps) {
  const [activeIndex, setActiveIndex] = useState(0)
  const listRef = useRef<HTMLUListElement>(null)

  // Trecho de @menção terminando no cursor: '@...' imediatamente antes dele.
  const activeQuery = useMemo(() => {
    const before = value.slice(0, cursorPos)
    const match = /@([\p{L}\p{N}._-]*)$/u.exec(before)
    if (!match) return null
    return { query: match[1], start: match.index }
  }, [value, cursorPos])

  const results = useMemo(
    () => (activeQuery === null ? [] : filterMentionCandidates(users, activeQuery.query)),
    [activeQuery, users],
  )

  const isOpen = activeQuery !== null && results.length > 0

  useEffect(() => {
    setActiveIndex(0)
  }, [activeQuery?.query])

  useEffect(() => {
    if (!isOpen) return
    const el = listRef.current?.children[activeIndex] as HTMLElement | undefined
    el?.scrollIntoView({ block: 'nearest' })
  }, [activeIndex, isOpen])

  useEffect(() => {
    if (!isOpen) return
    const onDocMouseDown = (ev: MouseEvent) => {
      const target = ev.target as Node
      if (!listRef.current?.contains(target)) onClose()
    }
    document.addEventListener('mousedown', onDocMouseDown)
    return () => document.removeEventListener('mousedown', onDocMouseDown)
  }, [isOpen, onClose])

  if (!isOpen) return null

  return (
    <div
      className={cn(
        'absolute bottom-full left-0 mb-1 z-30 min-w-[14rem] max-w-[20rem] w-max max-h-52 overflow-y-auto rounded-xl border border-border bg-popover text-popover-foreground shadow-lg p-1',
        className,
      )}
    >
      <ul ref={listRef} role="listbox" aria-label="Sugerir usuários para mencionar">
        {results.map((u, i) => (
          <li key={u.id} role="option" aria-selected={i === activeIndex}>
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault()
                onPick(u)
              }}
              onMouseEnter={() => setActiveIndex(i)}
              className={cn(
                'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors',
                i === activeIndex ? 'bg-primary/10 text-foreground' : 'hover:bg-muted',
              )}
            >
              {u.avatar ? (
                <img
                  src={u.avatar}
                  alt=""
                  aria-hidden="true"
                  className="w-6 h-6 rounded-full object-cover shrink-0"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="w-6 h-6 rounded-full bg-muted text-muted-foreground flex items-center justify-center text-[10px] font-bold shrink-0"
                >
                  {(u.name || '?').slice(0, 1).toUpperCase()}
                </span>
              )}
              <span className="truncate font-medium">{u.name}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="px-2 pb-0.5 pt-1 text-[10px] text-muted-foreground/80">
        ↑↓ navega · Enter seleciona · Esc fecha
      </div>
    </div>
  )
}
