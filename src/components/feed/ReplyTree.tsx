import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { Loader2, MessageSquare, PencilLine, Search, SendHorizontal, ShieldCheck, Trash2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { cn } from '@/lib/utils'
import { normalizeMentionName, type MentionCandidate } from '@/lib/comment-mentions'
import MentionAutocomplete from '@/components/feed/MentionAutocomplete'
import MentionText from '@/components/feed/MentionTextLabel'
import type { CommunityReply } from '@/types/community'
import {
  MAX_REPLY_DEPTH,
  fetchMyReplyLikes,
  fetchReplyLikesCounts,
  organizeReplies,
  toggleReplyLike,
} from '@/services/community-threads'

export type ReplySortMode = 'recentes' | 'curtidos'

/** Quantos comentários raiz renderizados antes do "Carregar mais comentários". */
const ROOT_PAGE_SIZE = 5

interface ReplyTreeProps {
  replies: CommunityReply[]
  currentUserId?: string
  isAdmin?: boolean
  /** Usuários sugeridos no autocomplete de @menções do composer. */
  mentionUsers?: MentionCandidate[]
  sortMode: ReplySortMode
  onSortModeChange: (m: ReplySortMode) => void
  onReplyTo: (reply: CommunityReply | null) => void
  replyTarget: CommunityReply | null
  onSubmitReply: (content: string, target: CommunityReply | null) => Promise<void>
  submittingReply: boolean
  onDeleteReply: (reply: CommunityReply) => void
  deletingReplyId: string | null
  onEditReply: (reply: CommunityReply) => void
  editingReplyId: string | null
  onSaveEditedReply: (reply: CommunityReply, content: string) => Promise<void> | void
  onCancelEdit: () => void
  onImageReply: (reply: CommunityReply) => void
  loading: boolean
  emptyLabel?: string
}

function formatRelative(iso?: string): string {
  if (!iso) return ''
  const d = new Date(iso)
  const diff = Date.now() - d.getTime()
  if (Number.isNaN(d.getTime())) return ''
  const min = Math.floor(diff / 60000)
  if (min < 1) return 'agora'
  if (min < 60) return `há ${min} min`
  const h = Math.floor(min / 60)
  if (h < 24) return `há ${h} h`
  const days = Math.floor(h / 24)
  if (days === 1) return 'ontem'
  if (days < 7) return `há ${days} d`
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })
}

function Avatar({ user, size = 32 }: { user?: { avatar?: string; name?: string }; size?: number }) {
  const initials = (user?.name || 'C')
    .split(' ')
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase()
  return (
    <div
      className="rounded-full bg-muted text-muted-foreground overflow-hidden flex items-center justify-center text-[10px] font-bold shrink-0 border border-border/60"
      style={{ width: size, height: size }}
    >
      {user?.avatar && !user.avatar.includes('seed=') ? (
        <img
          src={user.avatar}
          alt={user?.name || 'Avatar'}
          className="w-full h-full object-cover"
          loading="lazy"
        />
      ) : (
        <span aria-hidden="true">{initials}</span>
      )}
    </div>
  )
}

/**
 * Thread de comentários aninhada: respostas indentadas sob o comentário raiz,
 * curtir comentário com contagem persistida (community_reply_likes), ordenação
 * (recentes/curtidos), paginação raiz (carregar mais) e mobile sem overflow.
 */
export default function ReplyTree({
  replies,
  currentUserId,
  isAdmin,
  mentionUsers = [],
  sortMode,
  onSortModeChange,
  onReplyTo,
  replyTarget,
  onSubmitReply,
  submittingReply,
  onDeleteReply,
  deletingReplyId,
  onEditReply,
  editingReplyId,
  onSaveEditedReply,
  onCancelEdit,
  onImageReply,
  loading,
  emptyLabel = 'Seja o primeiro a comentar.',
}: ReplyTreeProps) {
  const [likesMap, setLikesMap] = useState<Record<string, number>>({})
  const [myLikes, setMyLikes] = useState<Set<string>>(new Set())
  const [likeBusyId, setLikeBusyId] = useState<string | null>(null)
  const [visibleRoots, setVisibleRoots] = useState(ROOT_PAGE_SIZE)
  const [collapsedRoots, setCollapsedRoots] = useState<Set<string>>(new Set())
  const pendingLikeRef = useRef<Set<string>>(new Set())

  // Composer (novo comentário raiz ou resposta a replyTarget)
  const composerId = useId()
  const [composerDraft, setComposerDraft] = useState('')
  const [composerCursor, setComposerCursor] = useState(0)
  const composerTextareaRef = useRef<HTMLTextAreaElement>(null)
  // Edição inline
  const editId = useId()
  const [editDraft, setEditDraft] = useState('')
  // Busca de comentários em memória (sem acento)
  const [commentQuery, setCommentQuery] = useState('')
  // Moderação admin: comentário pendente de exclusão (AlertDialog)
  const [moderationTarget, setModerationTarget] = useState<CommunityReply | null>(null)

  const composerRef = useRef<HTMLTextAreaElement | null>(null)

  const startEdit = (reply: CommunityReply) => {
    setEditDraft(reply.content)
    onEditReply(reply)
  }

  // Autocomplete de @menções: cursor sempre rastreado para saber a posição.
  const handleComposerChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setComposerDraft(e.target.value)
    setComposerCursor(e.target.selectionStart ?? e.target.value.length)
  }

  const handleComposerSelect = (e: React.SyntheticEvent<HTMLTextAreaElement>) => {
    setComposerCursor(e.currentTarget.selectionStart ?? composerCursor)
  }

  // Escolha do usuário: substitui o @prefixo aberto pelo nome completo.
  const pickMention = (user: MentionCandidate) => {
    setComposerDraft((prev) => {
      const before = prev.slice(0, composerCursor)
      const atIdx = before.lastIndexOf('@')
      if (atIdx === -1) return prev
      return `${prev.slice(0, atIdx)}@${user.name} ${prev.slice(composerCursor)}`
    })
    requestAnimationFrame(() => {
      const el = composerTextareaRef.current
      if (el) {
        const pos = composerCursor - (composerCursor - (composerDraft.slice(0, composerCursor).lastIndexOf('@'))) + user.name.length + 1
        el.focus()
        el.setSelectionRange(pos + 1, pos + 1)
      }
    })
  }

  // Teclado no composer: navegação do autocomplete (quando aberto) vence o submit.
  const activeMentionQuery = useMemo(() => {
    const before = composerDraft.slice(0, composerCursor)
    const match = /@([\p{L}\p{N}._-]*)$/u.exec(before)
    return match ? match[1] : null
  }, [composerDraft, composerCursor])
  const mentionSuggestions = useMemo(
    () =>
      activeMentionQuery === null
        ? []
        : mentionUsers.filter((u) =>
            normalizeMentionName(u.name || '').includes(normalizeMentionName(activeMentionQuery)),
          ),
    [activeMentionQuery, mentionUsers],
  )
  const autocompleteOpen = activeMentionQuery !== null && mentionSuggestions.length > 0
  const [autocompleteIndex, setAutocompleteIndex] = useState(0)
  const autocompleteRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    setAutocompleteIndex(0)
  }, [activeMentionQuery])
  const handleComposerKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (autocompleteOpen) {
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setAutocompleteIndex((i) => Math.min(i + 1, mentionSuggestions.length - 1))
        return
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        setAutocompleteIndex((i) => Math.max(i - 1, 0))
        return
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault()
        pickMention(mentionSuggestions[autocompleteIndex])
        return
      }
      if (e.key === 'Escape') {
        e.preventDefault()
        setComposerDraft((prev) => prev)
        setComposerCursor(0)
        return
      }
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void submitComposer()
    }
  }

  const submitComposer = async () => {
    const text = composerDraft.trim()
    if (!text || submittingReply) return
    const target = replyTarget
    await onSubmitReply(text, target)
    setComposerDraft('')
    setComposerCursor(0)
    if (target) onReplyTo(null)
  }

  useEffect(() => {
    let alive = true
    const ids = Array.from(new Set(replies.map((r) => r.id)))
    fetchReplyLikesCounts(ids).then((counts) => {
      if (alive) setLikesMap(counts)
    })
    return () => {
      alive = false
    }
  }, [replies])

  useEffect(() => {
    let alive = true
    fetchMyReplyLikes().then((set) => {
      if (alive) setMyLikes(set)
    })
    return () => {
      alive = false
    }
  }, [currentUserId])

  const organized = useMemo(() => organizeReplies(replies, sortMode), [replies, sortMode])

  // Busca de comentários em memória: normaliza (minúsculas, sem acento) e filtra.
  // Quando um comentário bate, seus descendentes continuam visíveis (árvore preservada);
  // quando um filho bate, seus ancestrais (raiz) também aparecem para contexto.
  const normalizedQuery = useMemo(() => normalizeMentionName(commentQuery.trim()), [commentQuery])
  const matchesQuery = useCallback(
    (r: CommunityReply) => {
      if (!normalizedQuery) return true
      const haystack = normalizeMentionName(
        `${r.content || ''} ${r.expand?.user?.name || ''}`,
      )
      return haystack.includes(normalizedQuery)
    },
    [normalizedQuery],
  )
  const filteredReplies = useMemo(() => {
    if (!normalizedQuery) return replies
    const byId = new Map(replies.map((r) => [r.id, r]))
    // Descendentes de um comentário que bateu (via reply_path, barato e robusto)
    const kept = new Set<string>()
    for (const r of replies) {
      if (matchesQuery(r)) {
        kept.add(r.id)
        const path = (r as any).reply_path as string | undefined
        for (const pid of (path || '').split('.').filter(Boolean)) kept.add(pid)
      }
    }
    // Ancestrais de um comentário que bateu (para a árvore fazer sentido na tela)
    for (const r of replies) {
      if (!kept.has(r.id)) continue
      let cursor: CommunityReply | undefined = r
      const seen = new Set<string>()
      while (cursor) {
        const pr = (cursor as any).parent_reply as string | undefined
        if (!pr || seen.has(pr) || pr === cursor.id) break
        seen.add(pr)
        const parent = byId.get(pr)
        if (parent) {
          kept.add(parent.id)
          cursor = parent
        } else break
      }
    }
    return replies.filter((r) => kept.has(r.id))
  }, [replies, normalizedQuery, matchesQuery])

  const isFiltering = normalizedQuery.length > 0

  // Raiz -> filhos diretos (para renderizar indentados até MAX_REPLY_DEPTH)
  const childrenOf = useMemo(() => {
    const map = new Map<string, CommunityReply[]>()
    for (const r of replies) {
      const root = (r as any).parent_reply as string | undefined
      if (!root || root === r.id) continue
      const arr = map.get(root)
      if (arr) arr.push(r)
      else map.set(root, [r])
    }
    for (const arr of map.values()) {
      arr.sort((a, b) => new Date(a.created).getTime() - new Date(b.created).getTime())
    }
    return map
  }, [replies])

  const rootItems = useMemo(() => organized.filter((r) => !(r as any).parent_reply), [organized])

  const shownRoots = rootItems.slice(0, visibleRoots)

  const handleLike = useCallback(
    async (reply: CommunityReply) => {
      const id = reply.id
      if (pendingLikeRef.current.has(id)) return
      pendingLikeRef.current.add(id)
      setLikeBusyId(id)
      // Optimistic: troca o estado visual na hora, confirma com o servidor depois.
      const wasLiked = myLikes.has(id)
      const prevLikes = likesMap[id] || 0
      setMyLikes((prev) => {
        const next = new Set(prev)
        if (wasLiked) next.delete(id)
        else next.add(id)
        return next
      })
      setLikesMap((prev) => ({ ...prev, [id]: Math.max(0, prevLikes + (wasLiked ? -1 : 1)) }))
      try {
        const res = await toggleReplyLike(id)
        setMyLikes((prev) => {
          const next = new Set(prev)
          if (res.liked) next.add(id)
          else next.delete(id)
          return next
        })
        setLikesMap((prev) => ({ ...prev, [id]: res.likes }))
      } catch {
        // rollback
        setMyLikes((prev) => {
          const next = new Set(prev)
          if (wasLiked) next.add(id)
          else next.delete(id)
          return next
        })
        setLikesMap((prev) => ({ ...prev, [id]: prevLikes }))
      } finally {
        pendingLikeRef.current.delete(id)
        setLikeBusyId(null)
      }
    },
    [myLikes, likesMap],
  )

  const toggleCollapse = (rootId: string) => {
    setCollapsedRoots((prev) => {
      const next = new Set(prev)
      if (next.has(rootId)) next.delete(rootId)
      else next.add(rootId)
      return next
    })
  }

  const renderReply = (reply: CommunityReply, depth: number) => {
    const isMine = currentUserId && reply.user === currentUserId
    const canManage = !!isMine || !!isAdmin
    const liked = myLikes.has(reply.id)
    const likeCount = likesMap[reply.id] || 0
    const kids = childrenOf.get(reply.id) || []
    const collapsed = collapsedRoots.has(reply.id)
    const isReplyTarget = replyTarget?.id === reply.id
    const isEditing = editingReplyId === reply.id
    const isDeleting = deletingReplyId === reply.id
    // mobile: indentação reduzida (sm+ usa maior)
    const indentClass = depth === 0 ? '' : 'ml-2 sm:ml-6 pl-3 sm:pl-4 border-l border-border/60'
    const maxDepth = depth >= MAX_REPLY_DEPTH

    return (
      <li key={reply.id} className={cn('min-w-0', indentClass)}>
        <div
          className={cn(
            'group rounded-xl p-2.5 sm:p-3 transition-colors duration-150 hover:bg-muted/40',
            isReplyTarget && 'ring-1 ring-primary/40 bg-primary/5',
            isDeleting && 'opacity-50',
          )}
        >
          <div className="flex items-start gap-2 sm:gap-3 min-w-0">
            <Avatar user={reply.expand?.user} size={depth === 0 ? 32 : 26} />

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap min-w-0">
                <span className="text-xs sm:text-sm font-semibold text-foreground truncate max-w-[10rem] sm:max-w-[14rem]">
                  {reply.expand?.user?.name || 'Criador'}
                </span>
                <span className="text-[10px] sm:text-[11px] text-muted-foreground whitespace-nowrap">
                  {formatRelative(reply.created)}
                </span>
                {depth > 0 && (
                  <span className="text-[10px] text-muted-foreground/70 hidden sm:inline">
                    · resposta
                  </span>
                )}
              </div>

              {isEditing ? (
                <div className="mt-1">
                  <label
                    htmlFor={`${editId}-${reply.id}`}
                    className="text-[11px] font-semibold text-muted-foreground"
                  >
                    Editar comentário
                  </label>
                  <Textarea
                    id={`${editId}-${reply.id}`}
                    value={editDraft}
                    onChange={(e) => setEditDraft(e.target.value)}
                    rows={2}
                    autoFocus
                    className="mt-1 text-xs sm:text-sm min-h-[2.5rem]"
                  />
                  <div className="flex items-center gap-2 mt-1.5">
                    <Button
                      type="button"
                      size="sm"
                      disabled={!editDraft.trim()}
                      onClick={() => {
                        const text = editDraft.trim()
                        if (text) void onSaveEditedReply(reply, text)
                      }}
                    >
                      Salvar
                    </Button>
                    <Button type="button" size="sm" variant="ghost" onClick={onCancelEdit}>
                      Cancelar
                    </Button>
                  </div>
                </div>
              ) : (
                <p className="text-xs sm:text-sm text-foreground/90 whitespace-pre-wrap break-words mt-0.5">
                  {reply.content}
                </p>
              )}

              {reply.image_url && (
                <img
                  src={reply.image_url}
                  alt="Anexo do comentário"
                  loading="lazy"
                  className="mt-2 max-h-56 w-auto max-w-full rounded-lg border border-border/60 object-cover"
                />
              )}

              <div className="flex items-center gap-1 mt-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => handleLike(reply)}
                  disabled={likeBusyId === reply.id}
                  aria-pressed={liked}
                  aria-label={liked ? 'Remover curtida do comentário' : 'Curtir comentário'}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors',
                    'hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary',
                    liked ? 'text-primary' : 'text-muted-foreground',
                  )}
                >
                  {likeBusyId === reply.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <span aria-hidden="true">{liked ? '❤️' : '🤍'}</span>
                  )}
                  {likeCount > 0 && <span>{likeCount}</span>}
                </button>

                {!maxDepth && (
                  <button
                    type="button"
                    onClick={() => onReplyTo(reply)}
                    className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors focus-visible:outline-2 focus-visible:outline-primary"
                  >
                    <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                    Responder
                  </button>
                )}

                {canManage && (
                  <>
                    <button
                      type="button"
                      onClick={() => startEdit(reply)}
                      className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors focus-visible:outline-2 focus-visible:outline-primary"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteReply(reply)}
                      disabled={isDeleting}
                      className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors focus-visible:outline-2 focus-visible:outline-primary"
                    >
                      Excluir
                    </button>
                    <button
                      type="button"
                      onClick={() => onImageReply(reply)}
                      className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors focus-visible:outline-2 focus-visible:outline-primary"
                    >
                      Mídia
                    </button>
                  </>
                )}

                {kids.length > 0 && (
                  <button
                    type="button"
                    onClick={() => toggleCollapse(reply.id)}
                    aria-expanded={!collapsed}
                    className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors focus-visible:outline-2 focus-visible:outline-primary"
                  >
                    {collapsed
                      ? `Ver ${kids.length} resposta${kids.length > 1 ? 's' : ''}`
                      : 'Ocultar respostas'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {!collapsed && kids.length > 0 && !maxDepth && (
          <ul className="space-y-1">{kids.map((k) => renderReply(k, depth + 1))}</ul>
        )}
      </li>
    )
  }

  return (
    <div className="space-y-2 min-w-0">
      {/* Ordenação */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div
          className="flex items-center gap-1 rounded-full bg-muted/60 p-0.5"
          role="tablist"
          aria-label="Ordenar comentários"
        >
          {(['recentes', 'curtidos'] as ReplySortMode[]).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={sortMode === m}
              onClick={() => onSortModeChange(m)}
              className={cn(
                'rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-primary',
                sortMode === m
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {m === 'recentes' ? 'Mais recentes' : 'Mais curtidos'}
            </button>
          ))}
        </div>
        <span className="text-[11px] text-muted-foreground">
          {replies.length} comentário{replies.length === 1 ? '' : 's'}
        </span>
      </div>

      {/* Composer: novo comentário (raiz) ou resposta aninhada ao replyTarget */}
      <form
        className="pt-1 pb-2"
        onSubmit={(e) => {
          e.preventDefault()
          void submitComposer()
        }}
      >
        <label
          htmlFor={`${composerId}-input`}
          className="text-[11px] font-semibold text-muted-foreground"
        >
          {replyTarget
            ? `Respondendo a ${replyTarget.expand?.user?.name || 'comentário'}`
            : 'Novo comentário'}
        </label>
        {replyTarget && (
          <div className="flex items-center gap-1 mt-0.5">
            <span className="text-[11px] text-muted-foreground/80 line-through max-w-[16rem] truncate">
              {replyTarget.content}
            </span>
            <button
              type="button"
              onClick={() => onReplyTo(null)}
              aria-label="Cancelar resposta"
              className="inline-flex items-center rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors focus-visible:outline-2 focus-visible:outline-primary"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
        <div className="flex items-end gap-2 mt-1">
          <Textarea
            id={`${composerId}-input`}
            value={composerDraft}
            onChange={(e) => setComposerDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                void submitComposer()
              }
            }}
            placeholder={replyTarget ? 'Escreva sua resposta...' : 'Escreva um comentário...'}
            rows={2}
            className="min-h-[2.5rem] text-xs sm:text-sm resize-none"
          />
          <Button
            type="submit"
            size="sm"
            disabled={!composerDraft.trim() || submittingReply}
            aria-label={replyTarget ? 'Enviar resposta' : 'Enviar comentário'}
            className="shrink-0 gap-1.5"
          >
            {submittingReply ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <SendHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">Enviar</span>
          </Button>
        </div>
      </form>

      {loading ? (
        <div className="space-y-2 py-2" aria-busy="true" aria-label="Carregando comentários">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-start gap-2.5">
              <Skeleton className="w-8 h-8 rounded-full shrink-0" />
              <div className="flex-1 space-y-1.5 min-w-0">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-3 w-full" />
              </div>
            </div>
          ))}
        </div>
      ) : replies.length === 0 ? (
        <p className="text-xs text-muted-foreground py-2">{emptyLabel}</p>
      ) : (
        <>
          <ul className="space-y-1 min-w-0">{shownRoots.map((r) => renderReply(r, 0))}</ul>
          {rootItems.length > visibleRoots && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setVisibleRoots((v) => v + ROOT_PAGE_SIZE)}
              className="text-xs text-primary hover:text-primary/80 w-full"
            >
              Carregar mais comentários ({rootItems.length - visibleRoots} restantes)
            </Button>
          )}
        </>
      )}
    </div>
  )
}
