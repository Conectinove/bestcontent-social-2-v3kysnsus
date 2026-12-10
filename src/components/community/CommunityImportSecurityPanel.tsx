import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Ban,
  CheckCircle2,
  Download,
  Globe,
  Loader2,
  Plus,
  RefreshCw,
  ShieldBan,
  Trash2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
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
import { useToast } from '@/hooks/use-toast'
import {
  listImportRejections,
  listBlockedDomains,
  addBlockedDomain,
  removeBlockedDomain,
  type CommunityImportRejection,
  type CommunityBlockedDomain,
} from '@/services/community'

/** Rótulo curto e amigável para o motivo técnico gravado no histórico. */
function rejectionReasonLabel(reason: string): string {
  const r = (reason || '').toLowerCase()
  if (r.includes('bloqueado')) return 'Domínio bloqueado'
  if (r.includes('interno') || r.includes('privado') || r.includes('loopback'))
    return 'Faixa interna'
  if (r.includes('próprio servidor') || r.includes('proprio servidor'))
    return 'Host do próprio servidor'
  if (r.includes('não legível') || r.includes('nao legivel')) return 'Conteúdo não legível'
  return reason || 'Outro'
}

function formatDate(raw?: string): string {
  if (!raw) return ''
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return raw
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function csvEscape(v: string): string {
  return `"${(v || '').replace(/"/g, '""')}"`
}

/** Situação do bloqueio na lista: agendado para o futuro, ativo, ou expirado. */
function domainStatus(d: CommunityBlockedDomain): {
  label: string
  detail: string
  tone: string
} {
  const startMs = d.start_at ? new Date(d.start_at).getTime() : NaN
  const endMs = d.end_at ? new Date(d.end_at).getTime() : NaN
  const now = Date.now()
  if (!Number.isNaN(startMs) && startMs > now) {
    return {
      label: 'Agendado',
      detail: `agendado para ${formatDate(d.start_at)}`,
      tone: 'text-amber-700 dark:text-amber-400 border-amber-300 dark:border-amber-700',
    }
  }
  if (!Number.isNaN(endMs) && endMs <= now) {
    return {
      label: 'Expirado',
      detail: `vigia até ${formatDate(d.end_at)}`,
      tone: 'text-muted-foreground border-border',
    }
  }
  if (!Number.isNaN(endMs)) {
    return {
      label: 'Ativo',
      detail: `ativo desde ${formatDate(d.start_at)} · até ${formatDate(d.end_at)}`,
      tone: 'text-emerald-700 dark:text-emerald-400 border-emerald-300 dark:border-emerald-700',
    }
  }
  return {
    label: 'Ativo',
    detail: d.start_at ? `ativo desde ${formatDate(d.start_at)}` : 'ativo desde sempre',
    tone: 'text-emerald-700 dark:text-emerald-400 border-emerald-300 dark:border-emerald-700',
  }
}

function exportRejectionsCsv(items: CommunityImportRejection[]): void {
  const head = ['Data', 'Motivo', 'Host', 'URL', 'Usuário']
  const lines = items.map((it) =>
    [formatDate(it.created), rejectionReasonLabel(it.reason), it.host, it.url, it.user_name]
      .map(csvEscape)
      .join(','),
  )
  const blob = new Blob(['\ufeff' + [head.map(csvEscape).join(','), ...lines].join('\n')], {
    type: 'text/csv;charset=utf-8',
  })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = 'recusas-importacao.csv'
  a.click()
  URL.revokeObjectURL(a.href)
}

interface CommunityImportSecurityPanelProps {
  /** Modo do painel: histórico de recusas ou domínios bloqueados. */
  mode: 'rejections' | 'domains'
}

/**
 * Painel admin do importador de notícias: histórico de importações recusadas
 * (com filtro por motivo) e dashboard de domínios bloqueados (adicionar/
 * remover + resumo por domínio). Os dados vêm das rotas fail-closed do
 * backend (/backend/v1/community/import-rejections e /blocked-domains);
 * o acesso é apenas admin garantido server-side.
 */
export default function CommunityImportSecurityPanel({ mode }: CommunityImportSecurityPanelProps) {
  const { toast } = useToast()

  // Recusas
  const [rejections, setRejections] = useState<CommunityImportRejection[]>([])
  const [rejectionsLoading, setRejectionsLoading] = useState(false)
  const [reasonFilter, setReasonFilter] = useState('') // '' = todos
  const [search, setSearch] = useState('')

  // Domínios bloqueados
  const [domains, setDomains] = useState<CommunityBlockedDomain[]>([])
  const [domainsLoading, setDomainsLoading] = useState(false)
  const [newDomain, setNewDomain] = useState('')
  const [newNote, setNewNote] = useState('')
  // Agendamento: início obrigatório (default = agora), fim opcional.
  const [newStartAt, setNewStartAt] = useState('')
  const [newEndAt, setNewEndAt] = useState('')
  const [isAdding, setIsAdding] = useState(false)
  const [removeTarget, setRemoveTarget] = useState<CommunityBlockedDomain | null>(null)
  const [isRemoving, setIsRemoving] = useState(false)

  const loadRejections = useCallback(async () => {
    setRejectionsLoading(true)
    try {
      setRejections(await listImportRejections())
    } catch {
      toast({ title: 'Não foi possível carregar o histórico de recusas', variant: 'destructive' })
    } finally {
      setRejectionsLoading(false)
    }
  }, [toast])

  const loadDomains = useCallback(async () => {
    setDomainsLoading(true)
    try {
      setDomains(await listBlockedDomains())
    } catch {
      toast({ title: 'Não foi possível carregar os domínios bloqueados', variant: 'destructive' })
    } finally {
      setDomainsLoading(false)
    }
  }, [toast])

  useEffect(() => {
    // Recusas sempre carregam (o dashboard de domínios também mostra o resumo delas).
    loadRejections()
    if (mode === 'domains') loadDomains()
  }, [mode, loadRejections, loadDomains])

  // Motivos distintos do histórico (para os chips do filtro)
  const availableReasons = useMemo(() => {
    const set = new Set<string>()
    rejections.forEach((r) => {
      const label = rejectionReasonLabel(r.reason)
      if (label) set.add(label)
    })
    return Array.from(set)
  }, [rejections])

  const filteredRejections = useMemo(() => {
    let list = rejections
    if (reasonFilter) {
      list = list.filter((r) => rejectionReasonLabel(r.reason) === reasonFilter)
    }
    const q = search.trim().toLowerCase()
    if (q) {
      list = list.filter(
        (r) =>
          (r.host || '').toLowerCase().includes(q) ||
          (r.url || '').toLowerCase().includes(q) ||
          (r.user_name || '').toLowerCase().includes(q),
      )
    }
    return list
  }, [rejections, reasonFilter, search])

  const clearFilters = () => {
    setReasonFilter('')
    setSearch('')
  }

  // Recusas por domínio (resumo do dashboard, derivado do histórico)
  const rejectionsByHost = useMemo(() => {
    const map = new Map<string, number>()
    rejections.forEach((r) => {
      const host = (r.host || '').trim().toLowerCase()
      if (!host) return
      map.set(host, (map.get(host) || 0) + 1)
    })
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1])
  }, [rejections])

  const blockedDomainSet = useMemo(
    () => new Set(domains.map((d) => (d.domain || '').trim().toLowerCase())),
    [domains],
  )

  const handleAddDomain = async (e: React.FormEvent) => {
    e.preventDefault()
    const domain = newDomain.trim()
    if (!domain) {
      toast({ title: 'Informe o domínio a bloquear', variant: 'destructive' })
      return
    }
    const startValue = newStartAt ? new Date(newStartAt).toISOString() : new Date().toISOString()
    if (newStartAt && Number.isNaN(new Date(newStartAt).getTime())) {
      toast({ title: 'Data de início inválida', variant: 'destructive' })
      return
    }
    let endValue = ''
    if (newEndAt) {
      const endMs = new Date(newEndAt).getTime()
      if (Number.isNaN(endMs)) {
        toast({ title: 'Data de fim inválida', variant: 'destructive' })
        return
      }
      if (endMs <= new Date(startValue).getTime()) {
        toast({ title: 'A data de fim deve ser posterior à de início', variant: 'destructive' })
        return
      }
      endValue = new Date(newEndAt).toISOString()
    }
    setIsAdding(true)
    try {
      await addBlockedDomain(domain, newNote.trim(), startValue, endValue)
      toast({
        title: endValue
          ? 'Domínio bloqueado (com prazo)!'
          : startValue > new Date().toISOString()
            ? 'Bloqueio agendado!'
            : 'Domínio bloqueado!',
      })
      setNewDomain('')
      setNewNote('')
      setNewStartAt('')
      setNewEndAt('')
      await loadDomains()
    } catch (err: any) {
      toast({
        title: err?.message || 'Não foi possível bloquear o domínio',
        variant: 'destructive',
      })
    } finally {
      setIsAdding(false)
    }
  }

  const handleRemoveDomain = async () => {
    if (!removeTarget) return
    setIsRemoving(true)
    try {
      await removeBlockedDomain(removeTarget.id)
      toast({ title: 'Domínio desbloqueado.' })
      setRemoveTarget(null)
      await loadDomains()
    } catch {
      toast({ title: 'Erro ao desbloquear o domínio', variant: 'destructive' })
    } finally {
      setIsRemoving(false)
    }
  }

  const hasFilters = Boolean(reasonFilter || search.trim())

  // ---------------------------------------------------------------- recusas
  if (mode === 'rejections') {
    return (
      <div className="space-y-3" data-testid="admin-rejections-panel">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">
            Importações de notícias recusadas pelo servidor (SSRF, domínios bloqueados etc.).
          </p>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="rounded-xl text-xs gap-1.5"
              disabled={rejectionsLoading}
              onClick={loadRejections}
              aria-label="Recarregar histórico de recusas"
            >
              {rejectionsLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              Recarregar
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="rounded-xl text-xs gap-1.5"
              disabled={filteredRejections.length === 0}
              onClick={() => exportRejectionsCsv(filteredRejections)}
            >
              <Download className="w-3.5 h-3.5" /> CSV
            </Button>
          </div>
        </div>

        {/* Filtro por motivo (chips) + busca por host/URL/usuário */}
        <div className="space-y-2">
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Filtrar por motivo da recusa"
          >
            <Button
              type="button"
              size="sm"
              variant={reasonFilter === '' ? 'default' : 'outline'}
              className="rounded-full text-xs h-7"
              aria-pressed={reasonFilter === ''}
              onClick={() => setReasonFilter('')}
            >
              Todos
            </Button>
            {availableReasons.map((label) => (
              <Button
                key={label}
                type="button"
                size="sm"
                variant={reasonFilter === label ? 'default' : 'outline'}
                className="rounded-full text-xs h-7"
                aria-pressed={reasonFilter === label}
                onClick={() => setReasonFilter((cur) => (cur === label ? '' : label))}
              >
                {label}
              </Button>
            ))}
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <Input
              aria-label="Buscar por host, URL ou usuário"
              placeholder="Buscar por host, URL ou usuário..."
              autoComplete="off"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="rounded-xl text-xs h-9 flex-1"
            />
            {hasFilters && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="rounded-xl text-xs"
                onClick={clearFilters}
              >
                Limpar filtros
              </Button>
            )}
          </div>
        </div>

        {rejections.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            Nenhuma importação recusada registrada até agora. 🎉
          </p>
        ) : filteredRejections.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border px-4 py-6 text-center space-y-1.5">
            <Ban className="w-5 h-5 mx-auto text-muted-foreground/60" aria-hidden />
            <p className="text-xs font-semibold text-foreground">
              Nenhuma recusa com esses filtros.
            </p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="rounded-xl text-xs"
              onClick={clearFilters}
            >
              Limpar filtros
            </Button>
          </div>
        ) : (
          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {filteredRejections.map((r) => (
              <div
                key={r.id}
                className="rounded-xl border border-border bg-secondary/30 px-3 py-2 space-y-1"
                data-testid={`admin-rejection-${r.id}`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="destructive" className="text-[10px] font-semibold">
                    {rejectionReasonLabel(r.reason)}
                  </Badge>
                  <span className="text-xs font-semibold text-foreground truncate">
                    {r.host || r.url}
                  </span>
                  <span className="text-[10px] text-muted-foreground ml-auto shrink-0">
                    {formatDate(r.created)}
                  </span>
                </div>
                <p className="text-[11px] text-muted-foreground truncate">
                  {r.url}
                  {r.user_name ? ` · solicitado por ${r.user_name}` : ''}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    )
  }

  // --------------------------------------------------------------- domínios
  return (
    <div className="space-y-3" data-testid="admin-blocked-domains-panel">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          Domínios banidos do importador de notícias — com agendamento: o bloqueio vale a partir da
          data de início (e até a data de fim, se definida), podendo ser cancelado antes.
        </p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="rounded-xl text-xs gap-1.5"
          disabled={domainsLoading}
          onClick={loadDomains}
          aria-label="Recarregar domínios bloqueados"
        >
          {domainsLoading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <RefreshCw className="w-3.5 h-3.5" />
          )}
          Recarregar
        </Button>
      </div>

      {/* Resumo visual */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        <div className="rounded-xl border border-border bg-secondary/30 px-3 py-2">
          <div className="flex items-center gap-1.5 text-muted-foreground">
            <ShieldBan className="w-3.5 h-3.5" />
            <span className="text-[10px] font-semibold uppercase">Bloqueados</span>
          </div>
          <p className="text-lg font-bold text-foreground">{domains.length}</p>
        </div>
        <div className="rounded-xl border border-border bg-secondary/30 px-3 py-2">
          <div className="flex items-center gap-1.5 text-muted-foreground">
            <Ban className="w-3.5 h-3.5" />
            <span className="text-[10px] font-semibold uppercase">Recusas totais</span>
          </div>
          <p className="text-lg font-bold text-foreground">{rejections.length}</p>
        </div>
        <div className="rounded-xl border border-border bg-secondary/30 px-3 py-2">
          <div className="flex items-center gap-1.5 text-muted-foreground">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span className="text-[10px] font-semibold uppercase">Por bloqueio</span>
          </div>
          <p className="text-lg font-bold text-foreground">
            {rejections.filter((r) => blockedDomainSet.has((r.host || '').toLowerCase())).length}
          </p>
        </div>
      </div>

      {/* Form de novo bloqueio */}
      <form onSubmit={handleAddDomain} className="space-y-2" data-testid="admin-domain-create">
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="flex-1 space-y-1">
            <Label htmlFor="blocked-domain" className="text-xs font-semibold">
              Domínio a bloquear
            </Label>
            <Input
              id="blocked-domain"
              autoComplete="off"
              placeholder="exemplo.com"
              value={newDomain}
              onChange={(e) => setNewDomain(e.target.value)}
              className="rounded-xl text-xs h-9"
            />
          </div>
          <div className="flex-1 space-y-1">
            <Label htmlFor="blocked-domain-note" className="text-xs font-semibold">
              Observação (opcional)
            </Label>
            <Input
              id="blocked-domain-note"
              autoComplete="off"
              placeholder="Motivo (opcional)"
              value={newNote}
              onChange={(e) => setNewNote(e.target.value)}
              className="rounded-xl text-xs h-9"
            />
          </div>
          <Button
            type="submit"
            size="sm"
            className="rounded-xl text-xs gap-1.5 self-start sm:self-end"
            disabled={isAdding}
          >
            {isAdding ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Plus className="w-3.5 h-3.5" />
            )}
            Bloquear
          </Button>
        </div>
        {/* Agendamento: início (obrigatório, default agora) e fim (opcional) */}
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="flex-1 space-y-1">
            <Label htmlFor="blocked-domain-start" className="text-xs font-semibold">
              Início do bloqueio
            </Label>
            <Input
              id="blocked-domain-start"
              type="datetime-local"
              autoComplete="off"
              value={newStartAt}
              onChange={(e) => setNewStartAt(e.target.value)}
              className="rounded-xl text-xs h-9"
            />
          </div>
          <div className="flex-1 space-y-1">
            <Label htmlFor="blocked-domain-end" className="text-xs font-semibold">
              Fim do bloqueio (opcional)
            </Label>
            <Input
              id="blocked-domain-end"
              type="datetime-local"
              autoComplete="off"
              value={newEndAt}
              onChange={(e) => setNewEndAt(e.target.value)}
              className="rounded-xl text-xs h-9"
            />
          </div>
        </div>
      </form>

      {/* Lista de domínios bloqueados */}
      {domains.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          Nenhum domínio bloqueado ainda. Use o campo acima para bloquear um site.
        </p>
      ) : (
        <ul className="space-y-2 max-h-64 overflow-y-auto pr-1">
          {domains.map((d) => {
            const status = domainStatus(d)
            const rejects = rejectionsByHost
              .filter(([host]) => host === d.domain || host.endsWith(`.${d.domain}`))
              .reduce((acc, [, n]) => acc + n, 0)
            return (
              <li
                key={d.id}
                className="flex items-center gap-2 rounded-xl border border-border bg-secondary/30 px-3 py-2"
                data-testid={`admin-blocked-domain-${d.id}`}
              >
                <Globe className="w-3.5 h-3.5 text-muted-foreground shrink-0" aria-hidden />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="text-xs font-semibold text-foreground truncate">{d.domain}</p>
                    <Badge variant="outline" className={`text-[10px] shrink-0 ${status.tone}`}>
                      {status.label}
                    </Badge>
                  </div>
                  <p className="text-[10px] text-muted-foreground truncate">
                    {d.note ? `${d.note} · ` : ''}
                    {status.detail}
                    {rejects > 0 ? ` · ${rejects} recusa${rejects > 1 ? 's' : ''}` : ''}
                  </p>
                </div>
                {rejects > 0 && (
                  <Badge variant="secondary" className="text-[10px] shrink-0">
                    {rejects}
                  </Badge>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 w-7 p-0 hover:bg-destructive/10 shrink-0"
                  aria-label={`Remover domínio bloqueado ${d.domain}`}
                  onClick={() => setRemoveTarget(d)}
                >
                  <Trash2 className="w-3.5 h-3.5 text-destructive" />
                </Button>
              </li>
            )
          })}
        </ul>
      )}

      {/* Confirmação de desbloqueio */}
      <AlertDialog open={!!removeTarget} onOpenChange={(o) => !o && setRemoveTarget(null)}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Desbloquear domínio?</AlertDialogTitle>
            <AlertDialogDescription>
              O domínio{' '}
              <span className="font-semibold text-foreground">{removeTarget?.domain}</span> voltará
              a ser aceito pelo importador de notícias da comunidade.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl text-xs">Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="rounded-xl text-xs bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={isRemoving}
              onClick={(e) => {
                e.preventDefault()
                handleRemoveDomain()
              }}
              data-testid="admin-confirm-domain-remove"
            >
              {isRemoving ? 'Desbloqueando...' : 'Desbloquear'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
