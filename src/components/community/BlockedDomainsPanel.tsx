import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Ban,
  CheckCircle2,
  Download,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  ShieldBan,
  Globe,
  Trash2,
  ListPlus,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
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
import { useToast } from '@/hooks/use-toast'
import {
  listBlockedDomains,
  addBlockedDomain,
  addBlockedDomainsBatch,
  updateBlockedDomain,
  removeBlockedDomain,
  type CommunityBlockedDomain,
} from '@/services/community'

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

/** Situação do bloqueio: agendado para o futuro, ativo, ou expirado. */
export type DomainSituation = 'scheduled' | 'active' | 'expired'

export function domainSituation(d: CommunityBlockedDomain): DomainSituation {
  const startMs = d.start_at ? new Date(d.start_at).getTime() : NaN
  const endMs = d.end_at ? new Date(d.end_at).getTime() : NaN
  const now = Date.now()
  if (!Number.isNaN(startMs) && startMs > now) return 'scheduled'
  if (!Number.isNaN(endMs) && endMs <= now) return 'expired'
  return 'active'
}

const SITUATION_META: Record<DomainSituation, { label: string; tone: string }> = {
  scheduled: {
    label: 'Agendado',
    tone: 'text-amber-700 dark:text-amber-400 border-amber-300 dark:border-amber-700',
  },
  active: {
    label: 'Ativo',
    tone: 'text-emerald-700 dark:text-emerald-400 border-emerald-300 dark:border-emerald-700',
  },
  expired: {
    label: 'Expirado',
    tone: 'text-muted-foreground border-border',
  },
}

function situationDetail(d: CommunityBlockedDomain): string {
  const s = domainSituation(d)
  if (s === 'scheduled') return `agendado para ${formatDate(d.start_at)}`
  if (s === 'expired') return `vigia até ${formatDate(d.end_at)}`
  if (d.end_at) return `ativo desde ${formatDate(d.start_at)} · até ${formatDate(d.end_at)}`
  return d.start_at ? `ativo desde ${formatDate(d.start_at)}` : 'ativo desde sempre'
}

/** Validação simples de formato de domínio (labels + TLD, sem protocolo/caminho). */
function isValidDomain(value: string): boolean {
  return /^(?!-)[A-Za-z0-9-]{1,63}(?<!-)(\.(?!-)[A-Za-z0-9-]{1,63}(?<!-))+$/.test(value)
}

/** Extrai domínios de um texto livre: um por linha ou separados por vírgula. */
export function parseDomainList(raw: string): { valid: string[]; invalid: string[] } {
  const valid: string[] = []
  const invalid: string[] = []
  const seen = new Set<string>()
  raw
    .split(/[\n,]+/)
    .map((s) =>
      s
        .trim()
        .toLowerCase()
        .replace(/^https?:\/\//, '')
        .replace(/\/.*$/, '')
        .replace(/:\d+$/, '')
        .replace(/^www\./, ''),
    )
    .forEach((d) => {
      if (!d) return
      if (!isValidDomain(d)) {
        if (!invalid.includes(d)) invalid.push(d)
        return
      }
      if (seen.has(d)) return
      seen.add(d)
      valid.push(d)
    })
  return { valid, invalid }
}

/** Converte datetime-local local para ISO, ou '' quando vazio. */
function localToIso(value: string): string {
  if (!value) return ''
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? '' : d.toISOString()
}

/** ISO do backend para valor de datetime-local (fuso local). */
function isoToLocal(iso?: string): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

interface BlockedDomainsPanelProps {
  rejections: { host: string }[]
}

/**
 * Dashboard de domínios bloqueados do importador de notícias: cadastro
 (individual ou em lote), edição do agendamento, filtro por situação e
 * remoção. Consumido pela aba Segurança das ferramentas de admin.
 */
export default function BlockedDomainsPanel({ rejections }: BlockedDomainsPanelProps) {
  const { toast } = useToast()

  const [domains, setDomains] = useState<CommunityBlockedDomain[]>([])
  const [domainsLoading, setDomainsLoading] = useState(false)
  const [newDomain, setNewDomain] = useState('')
  const [newNote, setNewNote] = useState('')
  const [newStartAt, setNewStartAt] = useState('')
  const [newEndAt, setNewEndAt] = useState('')
  const [isAdding, setIsAdding] = useState(false)
  const [removeTarget, setRemoveTarget] = useState<CommunityBlockedDomain | null>(null)
  const [isRemoving, setIsRemoving] = useState(false)

  // Lote
  const [batchOpen, setBatchOpen] = useState(false)
  const [batchRaw, setBatchRaw] = useState('')
  const [batchNote, setBatchNote] = useState('')
  const [batchStartAt, setBatchStartAt] = useState('')
  const [batchEndAt, setBatchEndAt] = useState('')
  const [isAddingBatch, setIsAddingBatch] = useState(false)

  // Edição
  const [editTarget, setEditTarget] = useState<CommunityBlockedDomain | null>(null)
  const [editStartAt, setEditStartAt] = useState('')
  const [editEndAt, setEditEndAt] = useState('')
  const [isSavingEdit, setIsSavingEdit] = useState(false)

  // Filtro por situação (combinável; '' = todas)
  const [situationFilter, setSituationFilter] = useState<'' | DomainSituation>('')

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
    loadDomains()
  }, [loadDomains])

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

  const filteredDomains = useMemo(
    () =>
      situationFilter ? domains.filter((d) => domainSituation(d) === situationFilter) : domains,
    [domains, situationFilter],
  )

  const counts = useMemo(() => {
    const c = { scheduled: 0, active: 0, expired: 0 }
    domains.forEach((d) => {
      c[domainSituation(d)] += 1
    })
    return c
  }, [domains])

  const hasDomainFilters = Boolean(situationFilter)

  const clearDomainFilters = () => setSituationFilter('')

  const handleAddDomain = async (e: React.FormEvent) => {
    e.preventDefault()
    const parsed = parseDomainList(newDomain)
    if (parsed.valid.length === 0) {
      toast({
        title: parsed.invalid.length
          ? `Domínio inválido: ${parsed.invalid[0]}`
          : 'Informe o domínio a bloquear',
        variant: 'destructive',
      })
      return
    }
    const startValue = newStartAt ? localToIso(newStartAt) : new Date().toISOString()
    if (newStartAt && !localToIso(newStartAt)) {
      toast({ title: 'Data de início inválida', variant: 'destructive' })
      return
    }
    let endValue = ''
    if (newEndAt) {
      const endIso = localToIso(newEndAt)
      if (!endIso) {
        toast({ title: 'Data de fim inválida', variant: 'destructive' })
        return
      }
      if (new Date(endIso).getTime() <= new Date(startValue).getTime()) {
        toast({ title: 'A data de fim deve ser posterior à de início', variant: 'destructive' })
        return
      }
      endValue = endIso
    }
    setIsAdding(true)
    try {
      // Um domínio válido: cadastro direto; vários (colados com vírgula): lote.
      if (parsed.valid.length === 1 && parsed.invalid.length === 0) {
        await addBlockedDomain(parsed.valid[0], newNote.trim(), startValue, endValue)
      } else {
        await addBlockedDomainsBatch(parsed.valid, newNote.trim(), startValue, endValue)
      }
      toast({
        title:
          parsed.valid.length > 1
            ? `${parsed.valid.length} domínios bloqueados!`
            : endValue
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

  const openBatchModal = () => {
    setBatchRaw('')
    setBatchNote('')
    setBatchStartAt('')
    setBatchEndAt('')
    setBatchOpen(true)
  }

  const batchParsed = useMemo(() => parseDomainList(batchRaw), [batchRaw])

  const handleAddBatch = async (e: React.FormEvent) => {
    e.preventDefault()
    if (batchParsed.valid.length === 0) {
      toast({
        title: batchParsed.invalid.length
          ? `Domínios inválidos: ${batchParsed.invalid.slice(0, 3).join(', ')}`
          : 'Cole ao menos um domínio válido',
        variant: 'destructive',
      })
      return
    }
    const startValue = batchStartAt ? localToIso(batchStartAt) : new Date().toISOString()
    if (batchStartAt && !localToIso(batchStartAt)) {
      toast({ title: 'Data de início inválida', variant: 'destructive' })
      return
    }
    let endValue = ''
    if (batchEndAt) {
      const endIso = localToIso(batchEndAt)
      if (!endIso) {
        toast({ title: 'Data de fim inválida', variant: 'destructive' })
        return
      }
      if (new Date(endIso).getTime() <= new Date(startValue).getTime()) {
        toast({ title: 'A data de fim deve ser posterior à de início', variant: 'destructive' })
        return
      }
      endValue = endIso
    }
    setIsAddingBatch(true)
    try {
      const res = await addBlockedDomainsBatch(
        batchParsed.valid,
        batchNote.trim(),
        startValue,
        endValue,
      )
      const parts = [`${res.added.length} bloqueado${res.added.length === 1 ? '' : 's'}`]
      if (res.existing.length > 0)
        parts.push(`${res.existing.length} já existia${res.existing.length === 1 ? 'm' : ''}`)
      if (batchParsed.invalid.length > 0)
        parts.push(
          `${batchParsed.invalid.length} inválido${batchParsed.invalid.length === 1 ? '' : 's'}`,
        )
      toast({ title: `Lote concluído: ${parts.join(' · ')}.` })
      setBatchOpen(false)
      setBatchRaw('')
      setBatchNote('')
      setBatchStartAt('')
      setBatchEndAt('')
      await loadDomains()
    } catch (err: any) {
      toast({
        title: err?.message || 'Não foi possível bloquear os domínios',
        variant: 'destructive',
      })
    } finally {
      setIsAddingBatch(false)
    }
  }

  const openEdit = (d: CommunityBlockedDomain) => {
    setEditTarget(d)
    setEditStartAt(isoToLocal(d.start_at))
    setEditEndAt(isoToLocal(d.end_at))
  }

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editTarget) return
    const startIso = editStartAt ? localToIso(editStartAt) : ''
    if (!startIso) {
      toast({ title: 'Informe a data de início do bloqueio', variant: 'destructive' })
      return
    }
    let endIso = ''
    if (editEndAt) {
      endIso = localToIso(editEndAt)
      if (!endIso) {
        toast({ title: 'Data de fim inválida', variant: 'destructive' })
        return
      }
      if (new Date(endIso).getTime() <= new Date(startIso).getTime()) {
        toast({ title: 'A data de fim deve ser posterior à de início', variant: 'destructive' })
        return
      }
    }
    setIsSavingEdit(true)
    try {
      await updateBlockedDomain(editTarget.id, { startAt: startIso, endAt: endIso })
      toast({ title: 'Agendamento atualizado.' })
      setEditTarget(null)
      await loadDomains()
    } catch (err: any) {
      toast({
        title: err?.message || 'Não foi possível atualizar o agendamento',
        variant: 'destructive',
      })
    } finally {
      setIsSavingEdit(false)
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
              placeholder="exemplo.com (ou vários separados por vírgula)"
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
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="rounded-xl text-xs gap-1.5 self-start sm:self-end"
            onClick={openBatchModal}
          >
            <ListPlus className="w-3.5 h-3.5" /> Em lote
          </Button>
        </div>
      </form>

      {/* Filtro por situação */}
      {domains.length > 0 && (
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Filtrar domínios por situação"
        >
          <Button
            type="button"
            size="sm"
            variant={situationFilter === '' ? 'default' : 'outline'}
            className="rounded-full text-xs h-7"
            aria-pressed={situationFilter === ''}
            onClick={() => setSituationFilter('')}
          >
            Todos ({domains.length})
          </Button>
          {(['scheduled', 'active', 'expired'] as DomainSituation[]).map((s) => (
            <Button
              key={s}
              type="button"
              size="sm"
              variant={situationFilter === s ? 'default' : 'outline'}
              className="rounded-full text-xs h-7"
              aria-pressed={situationFilter === s}
              onClick={() => setSituationFilter((cur) => (cur === s ? '' : s))}
            >
              {SITUATION_META[s].label} ({counts[s]})
            </Button>
          ))}
          {hasDomainFilters && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="rounded-xl text-xs"
              onClick={clearDomainFilters}
            >
              Limpar filtros
            </Button>
          )}
        </div>
      )}

      {/* Lista de domínios bloqueados */}
      {domains.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          Nenhum domínio bloqueado ainda. Use o campo acima para bloquear um site.
        </p>
      ) : filteredDomains.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border px-4 py-6 text-center space-y-1.5">
          <Globe className="w-5 h-5 mx-auto text-muted-foreground/60" aria-hidden />
          <p className="text-xs font-semibold text-foreground">
            Nenhum domínio com situação “{SITUATION_META[situationFilter as DomainSituation].label}
            ”.
          </p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="rounded-xl text-xs"
            onClick={clearDomainFilters}
          >
            Limpar filtros
          </Button>
        </div>
      ) : (
        <ul className="space-y-2 max-h-64 overflow-y-auto pr-1">
          {filteredDomains.map((d) => {
            const situation = domainSituation(d)
            const meta = SITUATION_META[situation]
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
                    <Badge variant="outline" className={`text-[10px] shrink-0 ${meta.tone}`}>
                      {meta.label}
                    </Badge>
                  </div>
                  <p className="text-[10px] text-muted-foreground truncate">
                    {d.note ? `${d.note} · ` : ''}
                    {situationDetail(d)}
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
                  className="h-7 w-7 p-0 shrink-0"
                  aria-label={`Editar agendamento de ${d.domain}`}
                  onClick={() => openEdit(d)}
                >
                  <Pencil className="w-3.5 h-3.5" />
                </Button>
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

      {/* Modal de bloqueio em lote */}
      <AlertDialog open={batchOpen} onOpenChange={setBatchOpen}>
        <AlertDialogContent className="rounded-2xl max-w-lg">
          <AlertDialogHeader>
            <AlertDialogTitle>Bloquear domínios em lote</AlertDialogTitle>
            <AlertDialogDescription>
              Cole um domínio por linha (ou separados por vírgula). Todos recebem as mesmas datas de
              agendamento; os que já estiverem bloqueados são ignorados.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <form onSubmit={handleAddBatch} className="space-y-2" data-testid="admin-domain-batch">
            <div className="space-y-1">
              <Label htmlFor="batch-domains" className="text-xs font-semibold">
                Domínios
              </Label>
              <Textarea
                id="batch-domains"
                rows={5}
                autoComplete="off"
                placeholder={'spam1.com\nspam2.com, spam3.com'}
                value={batchRaw}
                onChange={(e) => setBatchRaw(e.target.value)}
                className="rounded-xl text-xs"
              />
              {batchRaw.trim() && (
                <p className="text-[10px] text-muted-foreground">
                  {batchParsed.valid.length} válido{batchParsed.valid.length === 1 ? '' : 's'}
                  {batchParsed.invalid.length > 0
                    ? ` · ${batchParsed.invalid.length} inválido${batchParsed.invalid.length === 1 ? '' : 's'}: ${batchParsed.invalid.slice(0, 3).join(', ')}`
                    : ''}
                </p>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label htmlFor="batch-start" className="text-xs font-semibold">
                  Início do bloqueio
                </Label>
                <Input
                  id="batch-start"
                  type="datetime-local"
                  autoComplete="off"
                  value={batchStartAt}
                  onChange={(e) => setBatchStartAt(e.target.value)}
                  className="rounded-xl text-xs h-9"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="batch-end" className="text-xs font-semibold">
                  Fim do bloqueio (opcional)
                </Label>
                <Input
                  id="batch-end"
                  type="datetime-local"
                  autoComplete="off"
                  value={batchEndAt}
                  onChange={(e) => setBatchEndAt(e.target.value)}
                  className="rounded-xl text-xs h-9"
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="batch-note" className="text-xs font-semibold">
                Observação (opcional)
              </Label>
              <Input
                id="batch-note"
                autoComplete="off"
                placeholder="Motivo (opcional)"
                value={batchNote}
                onChange={(e) => setBatchNote(e.target.value)}
                className="rounded-xl text-xs h-9"
              />
            </div>
            <AlertDialogFooter>
              <AlertDialogCancel className="rounded-xl text-xs" disabled={isAddingBatch}>
                Cancelar
              </AlertDialogCancel>
              <Button
                type="submit"
                size="sm"
                className="rounded-xl text-xs gap-1.5"
                disabled={isAddingBatch}
              >
                {isAddingBatch ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ListPlus className="w-3.5 h-3.5" />
                )}
                Bloquear {batchParsed.valid.length > 0 ? `(${batchParsed.valid.length})` : ''}
              </Button>
            </AlertDialogFooter>
          </form>
        </AlertDialogContent>
      </AlertDialog>

      {/* Modal de edição do agendamento */}
      <AlertDialog open={!!editTarget} onOpenChange={(o) => !o && setEditTarget(null)}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Editar agendamento</AlertDialogTitle>
            <AlertDialogDescription>
              Ajuste o início e o fim do bloqueio de{' '}
              <span className="font-semibold text-foreground">{editTarget?.domain}</span>. Deixe o
              fim vazio para bloquear sem prazo.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <form onSubmit={handleSaveEdit} className="space-y-2" data-testid="admin-domain-edit">
            <div className="space-y-1">
              <Label htmlFor="edit-start" className="text-xs font-semibold">
                Início do bloqueio
              </Label>
              <Input
                id="edit-start"
                type="datetime-local"
                autoComplete="off"
                value={editStartAt}
                onChange={(e) => setEditStartAt(e.target.value)}
                className="rounded-xl text-xs h-9"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="edit-end" className="text-xs font-semibold">
                Fim do bloqueio (opcional)
              </Label>
              <Input
                id="edit-end"
                type="datetime-local"
                autoComplete="off"
                value={editEndAt}
                onChange={(e) => setEditEndAt(e.target.value)}
                className="rounded-xl text-xs h-9"
              />
            </div>
            <AlertDialogFooter>
              <AlertDialogCancel className="rounded-xl text-xs" disabled={isSavingEdit}>
                Cancelar
              </AlertDialogCancel>
              <Button
                type="submit"
                size="sm"
                className="rounded-xl text-xs gap-1.5"
                disabled={isSavingEdit}
              >
                {isSavingEdit ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Pencil className="w-3.5 h-3.5" />
                )}
                Salvar
              </Button>
            </AlertDialogFooter>
          </form>
        </AlertDialogContent>
      </AlertDialog>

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
