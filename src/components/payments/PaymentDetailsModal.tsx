import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Separator } from '@/components/ui/separator'
import {
  CalendarClock,
  CalendarDays,
  CreditCard,
  FileText,
  RotateCcw,
  User,
  Wallet,
} from 'lucide-react'
import {
  PAYMENT_STATUS_LABELS,
  paymentStatusVariant,
  type PaymentItem,
  type PaymentStatus,
} from '@/services/payments'
import { openPaymentInvoice } from '@/services/payments-invoice'

/**
 * Modal de detalhes de um pagamento — usado no histórico (/app/pagamentos) e
 * no painel admin (/app/admin/pagamentos). Abre ao clicar na linha da lista
 * e expõe id, datas (criação, vencimento, pagamento), valor, plano, status e
 * dados do cliente. Os botões "Fatura" e "Reembolsar" ficam acessíveis no
 * rodapé do modal (o reembolso em si continua com a confirmação na tela pai).
 */

export interface PaymentDetailsModalProps {
  payment: PaymentItem | null
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Somente admin: exibe o botão de reembolso dentro do modal. */
  isAdmin?: boolean
  refundDisabled?: boolean
  onRefund?: (payment: PaymentItem) => void
}

function formatBRL(value: number): string {
  return (Number(value) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

function formatDate(iso: string): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })
}

function formatDateTime(iso: string): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (isNaN(d.getTime())) return '—'
  return d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
}

function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-1.5">
      <span className="text-xs text-muted-foreground shrink-0 pt-0.5">{label}</span>
      <span className="text-xs font-semibold text-right min-w-0 break-words">{children}</span>
    </div>
  )
}

export function PaymentDetailsModal({
  payment,
  open,
  onOpenChange,
  isAdmin = false,
  refundDisabled = false,
  onRefund,
}: PaymentDetailsModalProps) {
  if (!payment) return null
  const status = payment.status as PaymentStatus
  const statusLabel = PAYMENT_STATUS_LABELS[status] || payment.status
  const planLabel =
    payment.itemTitle ||
    (payment.type === 'credits'
      ? `${payment.creditsAmount || 0} créditos`
      : payment.itemId || 'Plano')

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md rounded-2xl max-h-[85dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            {payment.type === 'credits' ? (
              <Wallet className="w-4 h-4 text-primary" />
            ) : (
              <CreditCard className="w-4 h-4 text-primary" />
            )}
            Detalhes do pagamento
          </DialogTitle>
          <DialogDescription className="text-xs">
            Todos os dados registrados para esta cobrança.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/30 px-3 py-2.5">
          <div>
            <p className="text-[10px] uppercase font-bold tracking-wide text-muted-foreground">
              Valor
            </p>
            <p className="text-lg font-extrabold tabular-nums leading-tight">
              {formatBRL(payment.amount)}
            </p>
          </div>
          <Badge
            variant={paymentStatusVariant(status)}
            className="text-[10px] font-bold uppercase px-2 py-1"
          >
            {statusLabel}
          </Badge>
        </div>

        <Separator />

        <div className="divide-y divide-border/50">
          <DetailRow label="Identificador">{payment.id}</DetailRow>
          {payment.asaasPaymentId && (
            <DetailRow label="ID na Asaas">{payment.asaasPaymentId}</DetailRow>
          )}
          <DetailRow label="Plano / item">{planLabel}</DetailRow>
          <DetailRow label="Tipo">
            {payment.type === 'credits' ? 'Compra de créditos' : 'Assinatura de plano'}
          </DetailRow>
          <DetailRow label="Forma de pagamento">{payment.billingType || '—'}</DetailRow>
          {payment.type === 'credits' && payment.creditsAmount ? (
            <DetailRow label="Créditos">{payment.creditsAmount}</DetailRow>
          ) : null}
          <DetailRow label="Criado em">
            <span className="inline-flex items-center gap-1">
              <CalendarDays className="w-3 h-3 text-muted-foreground" />
              {formatDateTime(payment.created)}
            </span>
          </DetailRow>
          <DetailRow label="Pagamento">
            <span className="inline-flex items-center gap-1">
              <CalendarClock className="w-3 h-3 text-muted-foreground" />
              {formatDate(payment.paidAt)}
            </span>
          </DetailRow>
          <DetailRow label="Cliente">
            {payment.user ? (
              <span className="inline-flex items-center gap-1.5">
                <User className="w-3 h-3 text-muted-foreground" />
                {payment.user.name}
                {payment.user.email && (
                  <span className="font-normal text-muted-foreground">· {payment.user.email}</span>
                )}
              </span>
            ) : (
              '—'
            )}
          </DetailRow>
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          <Button
            size="sm"
            variant="outline"
            className="rounded-xl text-xs gap-1.5"
            onClick={() => openPaymentInvoice(payment)}
          >
            <FileText className="w-3.5 h-3.5" /> Fatura
          </Button>
          {isAdmin && (status === 'paid' || status === 'confirmed') && (
            <Button
              size="sm"
              variant="outline"
              disabled={refundDisabled}
              className="rounded-xl text-xs gap-1.5 border-red-500/30 text-red-600 hover:bg-red-500/10 dark:text-red-400"
              onClick={() => onRefund?.(payment)}
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reembolsar
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

export default PaymentDetailsModal
