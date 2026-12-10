import { useCallback, useEffect, useMemo, useState } from 'react'
import { Ban, Download, Loader2, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { useToast } from '@/hooks/use-toast'
import { listImportRejections, type CommunityImportRejection } from '@/services/community'
import BlockedDomainsPanel from './BlockedDomainsPanel'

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
 * remover/editar agendamento/lote + resumo por domínio, em
 * BlockedDomainsPanel). Os dados vêm das rotas fail-closed do backend
 * (/backend/v1/community/import-rejections e /blocked-domains); o acesso é
 * apenas admin garantido server-side.
 */
export default function CommunityImportSecurityPanel({ mode }: CommunityImportSecurityPanelProps) {
  const { toast } = useToast()

  const [rejections, setRejections] = useState<CommunityImportRejection[]>([])
  const [rejectionsLoading, setRejectionsLoading] = useState(false)
  const [reasonFilter, setReasonFilter] = useState('') // '' = todos
  const [search, setSearch] = useState('')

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

  useEffect(() => {
    // Recusas sempre carregam (o dashboard de domínios também mostra o resumo delas).
    loadRejections()
  }, [loadRejections])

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

  const hasFilters = Boolean(reasonFilter || search.trim())

  // --------------------------------------------------------------- domínios
  if (mode === 'domains') {
    return <BlockedDomainsPanel rejections={rejections} />
  }

  // ---------------------------------------------------------------- recusas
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
          <p className="text-xs font-semibold text-foreground">Nenhuma recusa com esses filtros.</p>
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
