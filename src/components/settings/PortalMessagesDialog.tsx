import { useEffect, useState } from 'react'
import { Loader2, MessageSquare, RefreshCw } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { listPortalContactMessages, type PortalContactMessage } from '@/services/portal-pages'

interface PortalMessagesDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Título da página cujas mensagens serão listadas (só exibição). */
  pageTitle: string
  /** Id da página (portal_pages) — filtra as mensagens no GET do hook. */
  pageId: string
}

/** Formata a data do envio em pt-BR curto (ex: 28/11/2026 14:32). */
function formatDate(raw: string): string {
  const ms = Date.parse(raw)
  if (isNaN(ms)) return ''
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ms))
}

/** Dialog "Mensagens" da página: lista os envios do formulário de contato
 * (GET autenticado /backend/v1/portals/contact/{token}?page=…). */
export function PortalMessagesDialog({
  open,
  onOpenChange,
  pageTitle,
  pageId,
}: PortalMessagesDialogProps) {
  const [loading, setLoading] = useState(false)
  const [messages, setMessages] = useState<PortalContactMessage[]>([])
  const [error, setError] = useState<string | null>(null)

  const load = () => {
    if (!open || !pageId) return
    setLoading(true)
    setError(null)
    listPortalContactMessages(pageId)
      .then((items) => setMessages(items))
      .catch(() => setError('Não foi possível carregar as mensagens. Tente novamente.'))
      .finally(() => setLoading(false))
  }

  useEffect(load, [open, pageId])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <MessageSquare className="w-4 h-4 text-primary" />
            Mensagens — {pageTitle}
          </DialogTitle>
        </DialogHeader>
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">
            Envios do formulário de contato desta página.
          </p>
          <Button
            variant="ghost"
            size="sm"
            className="text-xs gap-1"
            onClick={load}
            disabled={loading}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Atualizar
          </Button>
        </div>
        <ScrollArea className="max-h-80 -mx-1 px-1">
          {loading && messages.length === 0 ? (
            <div className="flex items-center justify-center py-6">
              <Loader2 className="w-5 h-5 animate-spin text-primary" />
            </div>
          ) : error ? (
            <p className="py-6 text-center text-sm text-destructive">{error}</p>
          ) : messages.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Nenhuma mensagem recebida ainda.
            </p>
          ) : (
            <ul className="space-y-2 pb-1">
              {messages.map((m) => (
                <li key={m.id} className="rounded-xl border border-border bg-card p-3 space-y-1">
                  <p className="text-sm font-bold">{m.name}</p>
                  <p className="text-xs text-muted-foreground break-all">{m.email}</p>
                  <p className="text-sm whitespace-pre-wrap leading-relaxed">{m.message}</p>
                  <p className="text-[11px] text-muted-foreground">{formatDate(m.created)}</p>
                </li>
              ))}
            </ul>
          )}
        </ScrollArea>
      </DialogContent>
    </Dialog>
  )
}
