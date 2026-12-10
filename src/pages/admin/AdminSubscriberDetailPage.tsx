import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  BadgeCheck,
  CalendarDays,
  CreditCard,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  UserCircle2,
  XCircle,
} from 'lucide-react'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { toast } from '@/hooks/use-toast'
import { useAuth } from '@/context/AuthContext'
import {
  getSubscriberDetails,
  type SubscriberDetails,
  type SubscriberPayment,
} from '@/services/admin-users'

/** Formata YYYY-MM-DD(THH:mm:ss)? como dd/mm/aaaa (vazio vira —). */
function fmtDate(iso?: string | null): string {
  const s = String(iso || '').slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return '—'
  return s.split('-').reverse().join('/')
}

function fmtBRL(value: number | undefined | null): string {
  return 'R$ ' + (Number(value) || 0).toFixed(2).replace('.', ',')
}

const PAYMENT_STATUS: Record<string, { label: string; className: string }> = {
  paid: { label: 'Pago', className: 'bg-emerald-500/10 text-emerald-700 border-emerald-500/20' },
  confirmed: {
    label: 'Confirmado',
    className: 'bg-emerald-500/10 text-emerald-700 border-emerald-500/20',
  },
  pending: { label: 'Pendente', className: 'bg-amber-500/10 text-amber-700 border-amber-500/20' },
  overdue: {
    label: 'Atrasado',
    className: 'bg-orange-500/10 text-orange-700 border-orange-500/20',
  },
  failed: { label: 'Falhou', className: 'bg-red-500/10 text-red-700 border-red-500/20' },
  cancelled: { label: 'Cancelado', className: 'bg-muted text-muted-foreground border-border' },
  refunded: { label: 'Reembolsado', className: 'bg-muted text-muted-foreground border-border' },
}

function PaymentStatusBadge({ status }: { status: string }) {
  const cfg = PAYMENT_STATUS[status] || {
    label: status || '—',
    className: 'bg-muted text-muted-foreground border-border',
  }
  return (
    <Badge variant="outline" className={`text-[10px] font-bold px-2 py-0.5 ${cfg.className}`}>
      {cfg.label}
    </Badge>
  )
}

/**
 * Página de detalhes do assinante (admin) — /app/admin/assinantes/:userId.
 * Consome GET /backend/v1/admin/subscribers/{userId} (só admin, fail-closed):
 * retrato do assinante, plano/ciclo/status da assinatura, motivo e data de
 * cancelamento quando houver e o histórico de pagamentos. Usuário free/sem
 * pagamentos mostra os estados vazios amigáveis.
 */
export default function AdminSubscriberDetailPage() {
  const { userId = '' } = useParams()
  const { user } = useAuth()
  const [details, setDetails] = useState<SubscriberDetails | null>(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)

  const isAdmin = user?.role === 'admin' || user?.email === 'midiaviva@bestcontent.ai'

  const load = useCallback(async () => {
    if (!userId) return
    setLoading(true)
    setNotFound(false)
    try {
      setDetails(await getSubscriberDetails(userId))
    } catch (err: unknown) {
      const status =
        err && typeof err === 'object' && 'status' in err
          ? Number((err as { status: unknown }).status)
          : 0
      setNotFound(status === 404)
      toast({
        title: 'Erro ao carregar assinante',
        description:
          err instanceof Error ? err.message : 'Verifique se você tem permissão de admin.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }, [userId])

  useEffect(() => {
    if (isAdmin) load()
    else setLoading(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin, userId])

  if (!isAdmin) {
    return (
      <div className="p-6 max-w-md mx-auto mt-10">
        <Card className="rounded-2xl border border-dashed border-border p-8 text-center bg-card/60">
          <ShieldCheck className="w-10 h-10 text-primary/60 mx-auto mb-3" />
          <h2 className="font-bold text-base text-foreground">Acesso restrito</h2>
          <p className="text-xs text-muted-foreground mt-1">
            Esta área é exclusiva para administradores da organização.
          </p>
          <Button asChild variant="outline" className="mt-4 rounded-xl text-xs">
            <Link to="/app/admin/usuarios">
              <ArrowLeft className="w-3.5 h-3.5" /> Voltar para usuários
            </Link>
          </Button>
        </Card>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="p-4 sm:p-6 max-w-4xl mx-auto space-y-4">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-28 w-full rounded-2xl" />
        <Skeleton className="h-48 w-full rounded-2xl" />
      </div>
    )
  }

  if (notFound || !details) {
    return (
      <div className="p-6 max-w-md mx-auto mt-10">
        <Card className="rounded-2xl border border-dashed border-border p-8 text-center bg-card/60">
          <UserCircle2 className="w-10 h-10 text-muted-foreground/50 mx-auto mb-3" />
          <h2 className="font-bold text-base text-foreground">Usuário não encontrado</h2>
          <p className="text-xs text-muted-foreground mt-1">
            O assinante procurado não existe ou foi removido.
          </p>
          <Button asChild variant="outline" className="mt-4 rounded-xl text-xs">
            <Link to="/app/admin/usuarios">
              <ArrowLeft className="w-3.5 h-3.5" /> Voltar para usuários
            </Link>
          </Button>
        </Card>
      </div>
    )
  }

  const u = details.user
  const sub = details.subscription
  const payments: SubscriberPayment[] = details.payments || []
  const avatarUrl = u.avatar
    ? `${import.meta.env.VITE_POCKETBASE_URL}/api/files/${u.collectionId}/${u.id}/${u.avatar}`
    : ''
  const hasSubscription = !!sub && sub.status !== 'free'
  const cancelReason = sub?.cancelReason || u.cancelReason || u.cancelReasonFallback || ''

  return (
    <div className="p-4 sm:p-6 max-w-4xl mx-auto space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Button
            asChild
            variant="ghost"
            size="icon"
            className="rounded-xl"
            aria-label="Voltar para a lista de usuários"
          >
            <Link to="/app/admin/usuarios">
              <ArrowLeft className="w-4 h-4" />
            </Link>
          </Button>
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold text-foreground tracking-tight">
              Detalhes do assinante
            </h1>
            <p className="text-xs text-muted-foreground">Assinatura, status e pagamentos</p>
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="rounded-xl text-xs gap-1.5 self-start"
          onClick={() => load()}
          disabled={loading}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Atualizar
        </Button>
      </div>

      {/* Cartão do assinante */}
      <Card className="rounded-2xl border-border/70">
        <CardContent className="p-5 flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <Avatar className="w-14 h-14 border border-border/80">
            {avatarUrl ? (
              <AvatarImage src={avatarUrl} alt={`Foto de ${u.name || 'usuário'}`} />
            ) : null}
            <AvatarFallback className="bg-primary/10 text-primary font-bold">
              {(u.name || '?').slice(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-bold text-base text-foreground truncate">
                {u.name || '(sem nome)'}
              </span>
              {u.subscriptionCancelled && (
                <Badge
                  variant="outline"
                  className="text-[10px] font-bold px-2 py-0 bg-red-500/10 text-red-700 border-red-500/20 gap-1"
                >
                  <XCircle className="w-3 h-3" /> cancelou
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground truncate">{u.email || '—'}</p>
            {u.company && (
              <p className="text-[11px] text-muted-foreground/80 truncate">{u.company}</p>
            )}
            <p className="text-[10px] text-muted-foreground/70 flex items-center gap-1 mt-0.5">
              <CalendarDays className="w-3 h-3" /> Cadastrado em {fmtDate(u.createdAt)}
            </p>
          </div>
          <Badge
            variant="outline"
            className="text-[10px] font-bold px-2 py-0.5 uppercase bg-muted/60 text-muted-foreground border-border/70 shrink-0"
          >
            {u.plan || 'free'}
          </Badge>
        </CardContent>
      </Card>

      {/* Assinatura */}
      <Card className="rounded-2xl border-border/70">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-bold flex items-center gap-2">
            <BadgeCheck className="w-4 h-4 text-primary" /> Assinatura
          </CardTitle>
        </CardHeader>
        <CardContent>
          {!hasSubscription ? (
            <p className="text-xs text-muted-foreground py-4 text-center">Sem assinatura ativa</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div>
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Plano</p>
                <p className="font-bold text-foreground capitalize">{sub?.plan || '—'}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Ciclo</p>
                <p className="font-bold text-foreground">
                  {sub?.planCycle === 'annual' ? 'Anual' : 'Mensal'}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Status</p>
                <p className="font-bold">
                  {sub?.status === 'cancelled' ? (
                    <span className="text-red-600">Cancelada</span>
                  ) : (
                    <span className="text-emerald-600">Ativa</span>
                  )}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                  {sub?.status === 'cancelled' ? 'Cancelada em' : 'Sem cancelamento'}
                </p>
                <p className="font-bold text-foreground">
                  {sub?.status === 'cancelled' ? fmtDate(sub.cancelledAt || u.cancelledAt) : '—'}
                </p>
              </div>
              {sub?.status === 'cancelled' && (
                <div className="sm:col-span-2 lg:col-span-4">
                  <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                    Motivo do cancelamento
                  </p>
                  <p className="font-bold text-foreground">
                    {cancelReason || 'Não informado pelo assinante.'}
                  </p>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Histórico de pagamentos */}
      <Card className="rounded-2xl border-border/70 overflow-hidden">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-bold flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-primary" /> Histórico de pagamentos
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {payments.length === 0 ? (
            <p className="text-xs text-muted-foreground py-6 text-center">
              Nenhum pagamento registrado
            </p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Data</TableHead>
                    <TableHead>Item</TableHead>
                    <TableHead>Valor</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Fatura</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {payments.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="whitespace-nowrap text-xs">
                        {fmtDate(p.paidAt || p.created)}
                      </TableCell>
                      <TableCell className="text-xs max-w-[220px] truncate">
                        {p.itemTitle || p.itemId || (p.type === 'plan' ? 'Assinatura' : '—')}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs font-semibold">
                        {fmtBRL(p.amount)}
                      </TableCell>
                      <TableCell>
                        <PaymentStatusBadge status={p.status} />
                      </TableCell>
                      <TableCell className="text-right">
                        {p.asaasInvoiceUrl ? (
                          <a
                            href={p.asaasInvoiceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                          >
                            Abrir <ExternalLink className="w-3 h-3" />
                          </a>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
