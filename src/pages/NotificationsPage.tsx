import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Bell,
  BellOff,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Filter,
  Loader2,
  GraduationCap,
  MessageCircle,
  Newspaper,
  ShieldAlert,
  Star,
  UserPlus,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { useToast } from '@/hooks/use-toast'
import { useAuth } from '@/context/AuthContext'
import {
  getMyNotificationsPaged,
  getUnreadNotificationsCount,
  markAllNotificationsRead,
  markNotificationRead,
  notificationNetworkLabel,
} from '@/services/notifications'
import { cn } from '@/lib/utils'
import type { AppNotification } from '@/services/notifications'

const PER_PAGE = 20

/** Redes sociais que o filtro da central de notificações oferece (migration 0281). */
const NETWORK_FILTERS = [
  { value: 'instagram', label: 'Instagram' },
  { value: 'tiktok', label: 'TikTok' },
  { value: 'facebook', label: 'Facebook' },
  { value: 'linkedin', label: 'LinkedIn' },
  { value: 'x', label: 'X / Twitter' },
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'youtube', label: 'YouTube' },
  { value: 'threads', label: 'Threads' },
  { value: 'pinterest', label: 'Pinterest' },
] as const

/** Rótulo e ícone por tipo de notificação (schema: ~10 valores em notifications.type). */
function typeMeta(type: string): { label: string; Icon: typeof Bell } {
  switch (type) {
    case 'new_comment':
    case 'studio_comment':
    case 'comment_reply':
      return { label: 'Comentário', Icon: MessageCircle }
    case 'new_follower':
      return { label: 'Novo seguidor', Icon: UserPlus }
    case 'post_published':
      return { label: 'Publicação', Icon: Newspaper }
    case 'churn_alert':
      return { label: 'Alerta', Icon: ShieldAlert }
    case 'achievement':
      return { label: 'Conquista', Icon: Star }
    case 'new_lesson':
    case 'new_course':
    case 'course_certificate':
    case 'course_completed':
      return { label: 'Cursos', Icon: GraduationCap }
    default:
      return { label: 'Notificação', Icon: Bell }
  }
}

function formatWhen(value?: string): string {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default function NotificationsPage() {
  const { user } = useAuth()
  const { toast } = useToast()
  const navigate = useNavigate()
  const [items, setItems] = useState<AppNotification[]>([])
  const [totalItems, setTotalItems] = useState(0)
  const [page, setPage] = useState(1)
  const [onlyUnread, setOnlyUnread] = useState(false)
  // Filtro por rede social (client-side sobre a lista carregada, pedido 3)
  const [networkFilter, setNetworkFilter] = useState<string>('all')
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [markingAll, setMarkingAll] = useState(false)

  const userId = user?.id
  const unreadCount = useMemo(() => items.filter((n) => !n.is_read).length, [items])
  const filteredItems = useMemo(
    () => (networkFilter === 'all' ? items : items.filter((n) => n.network === networkFilter)),
    [items, networkFilter],
  )

  const load = useCallback(
    async (targetPage: number) => {
      if (!userId) return
      setLoading(true)
      const res = await getMyNotificationsPaged(userId, targetPage, PER_PAGE, onlyUnread)
      setItems(res.items)
      setTotalItems(res.totalItems)
      setLoading(false)
    },
    [userId, onlyUnread],
  )

  useEffect(() => {
    void load(page)
  }, [load, page])

  // Refresca o badge do sino do header ao entrar/sair da página.
  useEffect(() => {
    void getUnreadNotificationsCount(userId)
  }, [userId])

  const totalPages = Math.max(1, Math.ceil(totalItems / PER_PAGE))

  const handleMarkRead = async (n: AppNotification) => {
    if (n.is_read) return
    setBusyId(n.id)
    const ok = await markNotificationRead(n.id)
    setBusyId(null)
    if (ok) {
      setItems((prev) => prev.map((it) => (it.id === n.id ? { ...it, is_read: true } : it)))
      setTotalItems((t) => t) // total não muda
    } else {
      toast({ title: 'Não foi possível marcar como lida', variant: 'destructive' })
    }
  }

  const handleMarkAll = async () => {
    if (!userId) return
    setMarkingAll(true)
    const ok = await markAllNotificationsRead(userId)
    setMarkingAll(false)
    if (ok) {
      setItems((prev) => prev.map((it) => ({ ...it, is_read: true })))
      toast({ title: 'Todas as notificações marcadas como lidas' })
    } else {
      toast({ title: 'Não foi possível marcar todas como lidas', variant: 'destructive' })
    }
  }

  return (
    <div className="min-h-dvh bg-background">
      <div className="mx-auto w-full max-w-3xl px-4 py-6 space-y-4">
        {/* Header da página */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-primary" aria-hidden="true" />
            <h1 className="text-lg font-bold text-foreground">Notificações</h1>
            {unreadCount > 0 && (
              <Badge className="bg-primary text-primary-foreground rounded-full px-2">
                {unreadCount} não lida{unreadCount > 1 ? 's' : ''}
              </Badge>
            )}
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="rounded-xl text-xs gap-1.5"
            disabled={markingAll || unreadCount === 0}
            onClick={handleMarkAll}
            data-testid="notifications-mark-all"
          >
            {markingAll ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <CheckCheck className="w-3.5 h-3.5" />
            )}
            Marcar todas como lidas
          </Button>
        </div>

        {/* Filtro: só não lidas + rede social (migration 0281) */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-3 py-2">
          <div className="flex items-center gap-2">
            <Label htmlFor="only-unread" className="text-xs font-semibold text-foreground">
              Mostrar apenas não lidas
            </Label>
            <Switch
              id="only-unread"
              checked={onlyUnread}
              onCheckedChange={(v) => {
                setOnlyUnread(v)
                setPage(1)
              }}
            />
          </div>
          <div className="flex items-center gap-2">
            <Filter className="w-3.5 h-3.5 text-muted-foreground" aria-hidden="true" />
            <Label
              htmlFor="network-filter"
              className="text-xs font-semibold text-foreground whitespace-nowrap"
            >
              Rede
            </Label>
            <select
              id="network-filter"
              value={networkFilter}
              onChange={(e) => {
                setNetworkFilter(e.target.value)
                setPage(1)
              }}
              className="text-xs font-medium bg-background text-foreground border border-border rounded-lg px-2 py-1.5 focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="all">Todas as redes</option>
              {NETWORK_FILTERS.map((n) => (
                <option key={n.value} value={n.value}>
                  {n.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Lista */}
        {loading ? (
          <div className="flex items-center justify-center py-16 text-muted-foreground">
            <Loader2 className="w-5 h-5 animate-spin" aria-label="Carregando notificações" />
          </div>
        ) : filteredItems.length === 0 ? (
          <div
            className="flex flex-col items-center gap-2 py-16 text-center"
            data-testid="notifications-empty"
          >
            <BellOff className="w-8 h-8 text-muted-foreground" aria-hidden="true" />
            <p className="text-sm font-semibold text-foreground">
              {onlyUnread || networkFilter !== 'all'
                ? 'Nenhuma notificação para este filtro'
                : 'Nenhuma notificação por aqui'}
            </p>
            <p className="text-xs text-muted-foreground">
              Comentários, seguidores e alertas aparecem nesta lista.
            </p>
          </div>
        ) : (
          <ul className="space-y-2" aria-label="Lista de notificações">
            {filteredItems.map((n) => {
              const meta = typeMeta(n.type || '')
              const Icon = meta.Icon
              const networkLabel = notificationNetworkLabel(n.network)
              return (
                <li
                  key={n.id}
                  className={cn(
                    'flex items-start gap-3 rounded-xl border px-3 py-2.5 transition-colors',
                    n.is_read
                      ? 'border-border bg-card'
                      : 'border-primary/40 bg-primary/5 shadow-sm',
                  )}
                  data-testid="notification-item"
                >
                  <div
                    className={cn(
                      'w-8 h-8 rounded-lg flex items-center justify-center shrink-0',
                      n.is_read ? 'bg-muted text-muted-foreground' : 'bg-primary/15 text-primary',
                    )}
                  >
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold uppercase text-muted-foreground">
                        {meta.label}
                      </span>
                      {n.type === 'course_completed' && (
                        <button
                          type="button"
                          className="text-[10px] font-semibold text-primary hover:underline"
                          onClick={() => navigate(n.link || '/app/meus-cursos')}
                        >
                          Ver meu curso →
                        </button>
                      )}
                      {!n.is_read && n.link && (
                        <button
                          type="button"
                          className="text-[10px] font-semibold text-primary hover:underline"
                          onClick={() => {
                            if (!n.is_read) void handleMarkRead(n)
                            navigate(n.link as string)
                          }}
                        >
                          Abrir link →
                        </button>
                      )}
                      {networkLabel && (
                        <span className="text-[10px] font-semibold text-primary/80 rounded-full bg-primary/10 px-1.5 py-0.5">
                          {networkLabel}
                        </span>
                      )}
                      {!n.is_read && (
                        <span
                          className="w-1.5 h-1.5 rounded-full bg-primary shrink-0"
                          aria-label="Não lida"
                        />
                      )}
                    </div>
                    {n.title && (
                      <p className="text-xs font-semibold text-foreground truncate">{n.title}</p>
                    )}
                    {n.message && (
                      <p className="text-xs text-muted-foreground line-clamp-2">{n.message}</p>
                    )}
                    <p className="text-[10px] text-muted-foreground mt-0.5">
                      {formatWhen(n.created)}
                    </p>
                  </div>
                  {!n.is_read && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 w-7 p-0 shrink-0"
                      aria-label="Marcar como lida"
                      disabled={busyId === n.id}
                      onClick={() => void handleMarkRead(n)}
                      data-testid={`notification-read-${n.id}`}
                    >
                      {busyId === n.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Check className="w-3.5 h-3.5 text-primary" />
                      )}
                    </Button>
                  )}
                </li>
              )
            })}
          </ul>
        )}

        {/* Paginação */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between pt-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="rounded-xl text-xs gap-1"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              aria-label="Página anterior"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Anterior
            </Button>
            <span className="text-xs text-muted-foreground">
              Página {page} de {totalPages}
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="rounded-xl text-xs gap-1"
              disabled={page >= totalPages || loading}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              aria-label="Próxima página"
            >
              Próxima <ChevronRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
