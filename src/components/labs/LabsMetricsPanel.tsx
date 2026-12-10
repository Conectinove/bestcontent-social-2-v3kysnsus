import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  BarChart3,
  BookOpen,
  Globe,
  Mail,
  FileText,
  Loader2,
  AlertCircle,
  Activity,
  RotateCcw,
  FileDown,
  FileText as FileTextIcon,
  Share2,
} from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/hooks/use-toast'
import { pb } from '@/lib/pocketbase/client'
import { getBrands } from '@/services/brands'
import { listLabsBlogPosts, type LabsBlogPost } from '@/services/labs-blog'
import { listLabsEmailTemplates, type LabsEmailTemplate } from '@/services/labs-email-templates'
import { fetchLabsEditorial, type LabsEditorialSections } from '@/services/labs-editorial'
import {
  listLabsSchedule,
  LABS_SHARE_NETWORKS,
  type LabsScheduleItem,
} from '@/services/labs-schedule'

/**
 * Métricas dos Labs (só admin master) — números reais dos conteúdos
 * editoriais por seção (Blog/Web/Email/Post) + atividade recente.
 * Leitura client-side com filtro por usuário/brand (padrão do projeto:
 * pb.collection(...).getList/getFullList com filter — nunca coleção inteira).
 */

interface SectionMetric {
  key: 'blog' | 'web' | 'email' | 'post'
  label: string
  icon: typeof BookOpen
  total: number
  published: number | null // null = a seção não tem estado de publicação
  drafts: number
  note: string
}

interface RecentEvent {
  section: string
  title: string
  date: string
}

const formatDate = (value?: string): string => {
  if (!value) return '—'
  const d = new Date(value)
  if (isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })
}

export function LabsMetricsPanel() {
  const { user } = useAuth()
  const { toast } = useToast()

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [blog, setBlog] = useState<LabsBlogPost[]>([])
  const [emails, setEmails] = useState<LabsEmailTemplate[]>([])
  const [posts, setPosts] = useState<{ status: string; created: string; caption: string }[]>([])
  const [webTotal, setWebTotal] = useState(0)
  const [webVisible, setWebVisible] = useState(0)
  const [editorialSections, setEditorialSections] = useState<LabsEditorialSections | null>(null)
  const [editorialUpdated, setEditorialUpdated] = useState<string | undefined>(undefined)
  const [schedule, setSchedule] = useState<LabsScheduleItem[]>([])
  const [periodDays, setPeriodDays] = useState(0) // 0 = tudo

  const load = useCallback(async () => {
    if (!user?.id) return
    setLoading(true)
    setError(null)
    try {
      // Blog, Email, editorial e agendamentos (serviços com filtro por usuário).
      const [blogPosts, emailTemplates, editorial, scheduleItems] = await Promise.all([
        listLabsBlogPosts(user.id).catch(() => [] as LabsBlogPost[]),
        listLabsEmailTemplates(user.id).catch(() => [] as LabsEmailTemplate[]),
        fetchLabsEditorial().catch(() => ({ sections: null, updated: undefined })),
        listLabsSchedule().catch(() => [] as LabsScheduleItem[]),
      ])
      setBlog(blogPosts)
      setEmails(emailTemplates)
      setEditorialSections(editorial.sections)
      setEditorialUpdated(editorial.updated)
      setSchedule(scheduleItems)

      // Posts sociais (coleção posts, filtro por usuário, página única limitada).
      try {
        const recs = await pb.collection('posts').getList(1, 200, {
          filter: `user = "${user.id}"`,
          sort: '-created',
          fields: 'id,status,created,caption',
        })
        setPosts(
          (recs.items || []).map((r: Record<string, unknown>) => ({
            status: String(r.status || 'draft'),
            created: String(r.created || ''),
            caption: String(r.caption || r.content || ''),
          })),
        )
      } catch {
        setPosts([])
      }

      // Páginas web do portal (coleção portal_pages, filtrada pelas marcas do usuário).
      try {
        const brandList = await getBrands(user.id).catch(() => [] as { id: string }[])
        if (brandList.length > 0) {
          const filter = brandList.map((b) => `brand = "${b.id}"`).join(' || ')
          const recs = await pb.collection('portal_pages').getList(1, 200, {
            filter,
            sort: '-updated',
            fields: 'id,title,is_visible,updated',
          })
          const items = recs.items || []
          setWebTotal(items.length)
          setWebVisible(items.filter((p: Record<string, unknown>) => p.is_visible === true).length)
        } else {
          setWebTotal(0)
          setWebVisible(0)
        }
      } catch {
        setWebTotal(0)
        setWebVisible(0)
      }
    } catch (err: unknown) {
      setError((err as Error)?.message || 'Falha ao carregar as métricas dos Labs.')
    } finally {
      setLoading(false)
    }
  }, [user?.id, user])

  useEffect(() => {
    void load()
  }, [load])

  const blogPublished = blog.filter((p) => p.status === 'published').length
  const postPublished = posts.filter(
    (p) => p.status === 'published' || p.status === 'approved',
  ).length
  const postScheduled = posts.filter((p) => p.status === 'scheduled').length
  const postDrafts = posts.filter((p) => p.status === 'draft').length

  const sections: SectionMetric[] = [
    {
      key: 'blog',
      label: 'Blog',
      icon: BookOpen,
      total: blog.length,
      published: blogPublished,
      drafts: blog.length - blogPublished,
      note: 'Artigos publicados vs rascunhos',
    },
    {
      key: 'web',
      label: 'Web',
      icon: Globe,
      total: webTotal,
      published: webVisible,
      drafts: webTotal - webVisible,
      note: 'Páginas visíveis vs ocultas',
    },
    {
      key: 'email',
      label: 'Email',
      icon: Mail,
      total: emails.length,
      published: null,
      drafts: emails.length,
      note: 'Templates criados (sem estado de publicação)',
    },
    {
      key: 'post',
      label: 'Post',
      icon: FileText,
      total: posts.length,
      published: postPublished,
      drafts: postDrafts,
      note: `${postScheduled} agendado(s) pelo cron`,
    },
  ]

  const editedSectionCount = useMemo(() => {
    if (!editorialSections) return 0
    return Object.keys(editorialSections).length
  }, [editorialSections])

  // ============ Métricas por rede social (auto-share dos agendamentos) ====
  const periodFilteredSchedule = useMemo(() => {
    if (periodDays <= 0) return schedule
    const min = Date.now() - periodDays * 24 * 60 * 60 * 1000
    return schedule.filter((s) => {
      const t = Date.parse(s.scheduledAt || '')
      return !isNaN(t) && t >= min
    })
  }, [schedule, periodDays])

  const networkMetrics = useMemo(() => {
    const byNetwork = new Map<
      string,
      { scheduled: number; sharesPending: number; sharesDone: number; gcalSynced: number }
    >()
    for (const n of LABS_SHARE_NETWORKS) {
      byNetwork.set(n.value, { scheduled: 0, sharesPending: 0, sharesDone: 0, gcalSynced: 0 })
    }
    for (const s of periodFilteredSchedule) {
      if (!s.autoShare) continue
      const sharesDone = s.status === 'published' && !!s.autoSharedAt
      for (const n of s.networks) {
        const entry = byNetwork.get(n)
        if (!entry) continue
        entry.scheduled += 1
        if (sharesDone) entry.sharesDone += 1
        else entry.sharesPending += 1
      }
      for (const n of s.networks) {
        if (s.gcalStatus === 'synced') {
          const entry = byNetwork.get(n)
          if (entry) entry.gcalSynced += 1
        }
      }
    }
    return LABS_SHARE_NETWORKS.map((n) => {
      const e = byNetwork.get(n.value)!
      return {
        network: n.value,
        label: n.label,
        scheduled: e.scheduled,
        sharesPending: e.sharesPending,
        sharesDone: e.sharesDone,
        gcalSynced: e.gcalSynced,
      }
    })
  }, [periodFilteredSchedule])

  const totalNetworkShares = useMemo(
    () =>
      networkMetrics.reduce(
        (acc, n) => ({
          scheduled: acc.scheduled + n.scheduled,
          pending: acc.pending + n.sharesPending,
          done: acc.done + n.sharesDone,
        }),
        { scheduled: 0, pending: 0, done: 0 },
      ),
    [networkMetrics],
  )

  // Atividade recente: últimos eventos entre blog, templates e posts.
  const recentEvents: RecentEvent[] = useMemo(() => {
    const events: RecentEvent[] = []
    for (const p of blog) {
      events.push({ section: 'Blog', title: p.title, date: p.updated || p.created || '' })
    }
    for (const t of emails) {
      events.push({ section: 'Email', title: t.name, date: t.updated || t.created || '' })
    }
    for (const p of posts) {
      events.push({ section: 'Post', title: p.caption.slice(0, 80), date: p.created })
    }
    return events
      .filter((e) => e.title && e.date)
      .sort((a, b) => (a.date < b.date ? 1 : -1))
      .slice(0, 6)
  }, [blog, emails, posts])

  // =================== Exportação CSV (padrão do Studio: ; pt-BR, BOM) ====
  const buildCsv = useCallback((): string => {
    const esc = (v: string | number): string => {
      const s = String(v ?? '')
      return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
    }
    const lines: string[] = []
    lines.push('Métricas dos Labs (MidiaViva)')
    lines.push(`Gerado em;${new Date().toLocaleString('pt-BR')}`)
    lines.push('')
    lines.push('Seção;Total;Publicado(s);Rascunho(s);Observação')
    for (const s of sections) {
      lines.push([esc(s.label), s.total, s.published ?? '—', s.drafts, esc(s.note)].join(';'))
    }
    lines.push('')
    lines.push(
      `Redes sociais (auto-share)${
        periodDays > 0 ? ` — últimos ${periodDays} dias` : ' — período completo'
      }`,
    )
    lines.push('Rede;Agendamentos;Shares pendentes;Shares executados;Google Calendar sincronizado')
    for (const n of networkMetrics) {
      lines.push([esc(n.label), n.scheduled, n.sharesPending, n.sharesDone, n.gcalSynced].join(';'))
    }
    lines.push(
      [
        esc('Total'),
        totalNetworkShares.scheduled,
        totalNetworkShares.pending,
        totalNetworkShares.done,
        '',
      ].join(';'),
    )
    lines.push('')
    lines.push('Atividade recente')
    lines.push('Seção;Título;Data')
    for (const e of recentEvents) {
      lines.push([esc(e.section), esc(e.title), esc(e.date)].join(';'))
    }
    return `\uFEFF${lines.join('\n')}`
  }, [sections, recentEvents, networkMetrics, totalNetworkShares, periodDays])

  const exportCsv = useCallback(() => {
    const blob = new Blob([buildCsv()], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `labs-metricas-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
    toast({ title: 'CSV exportado', description: 'Arquivo pronto para o Excel (separador ;).' })
  }, [buildCsv, toast])

  // =================== Exportação PDF via janela de impressão ============
  const exportPdf = useCallback(() => {
    const win = window.open('', '_blank', 'width=800,height=600')
    if (!win) {
      toast({
        title: 'Não foi possível abrir a janela de impressão',
        description: 'Libere pop-ups para gerar o PDF.',
        variant: 'destructive',
      })
      return
    }
    const escHtml = (v: string): string =>
      v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    const rows = sections
      .map(
        (s) =>
          `<tr><td>${escHtml(s.label)}</td><td>${s.total}</td><td>${
            s.published ?? '—'
          }</td><td>${s.drafts}</td><td>${escHtml(s.note)}</td></tr>`,
      )
      .join('')
    const networkRows = networkMetrics
      .map(
        (n) =>
          `<tr><td>${escHtml(n.label)}</td><td>${n.scheduled}</td><td>${n.sharesPending}</td><td>${
            n.sharesDone
          }</td><td>${n.gcalSynced}</td></tr>`,
      )
      .join('')
    const networkTotalRow = `<tr><td><strong>Total</strong></td><td>${totalNetworkShares.scheduled}</td><td>${totalNetworkShares.pending}</td><td>${totalNetworkShares.done}</td><td>—</td></tr>`
    const periodLabel = periodDays > 0 ? `últimos ${periodDays} dias` : 'período completo'
    const activityRows = recentEvents
      .map(
        (e) =>
          `<tr><td>${escHtml(e.section)}</td><td>${escHtml(e.title)}</td><td>${escHtml(
            new Date(e.date).toLocaleString('pt-BR'),
          )}</td></tr>`,
      )
      .join('')
    win.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<title>Métricas dos Labs — MidiaViva</title><style>
body{font-family:Georgia,serif;padding:32px;color:#111}
h1{font-size:20px;margin:0 0 2px}h2{font-size:14px;margin:20px 0 6px}
p.meta{font-size:11px;color:#555;margin:0 0 14px}
table{width:100%;border-collapse:collapse;font-size:12px}
th,td{border:1px solid #ccc;padding:5px 8px;text-align:left}
th{background:#f2f2f2;text-transform:uppercase;font-size:10px;letter-spacing:.05em}
td:first-child{font-weight:bold}
@media print{body{padding:0}}
</style></head><body>
<h1>Métricas dos Labs — MidiaViva</h1>
<p class="meta">Gerado em ${new Date().toLocaleString('pt-BR')} · Admin master · Redes: ${periodLabel}</p>
<h2>Publicações por seção</h2>
<table><thead><tr><th>Seção</th><th>Total</th><th>Publicado(s)</th><th>Rascunho(s)</th><th>Observação</th></tr></thead>
<tbody>${rows}</tbody></table>
<h2>Auto-share por rede social</h2>
<table><thead><tr><th>Rede</th><th>Agendamentos</th><th>Shares pendentes</th><th>Shares executados</th><th>Google Calendar sincronizado</th></tr></thead>
<tbody>${networkRows}${networkTotalRow}</tbody></table>
<h2>Atividade recente</h2>
<table><thead><tr><th>Seção</th><th>Título</th><th>Data</th></tr></thead>
<tbody>${activityRows}</tbody></table>
<script>window.onload=function(){setTimeout(function(){window.print()},150)}</script>
</body></html>`)
    win.document.close()
  }, [sections, recentEvents, networkMetrics, totalNetworkShares, periodDays, toast])

  return (
    <section aria-label="Métricas dos Labs" className="space-y-4 pt-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <BarChart3 className="w-4.5 h-4.5" />
          </div>
          <div>
            <h2 className="text-lg font-black text-foreground font-serif flex items-center gap-2">
              Métricas dos Labs
              <Badge
                variant="outline"
                className="text-[9px] font-bold uppercase border-primary/40 text-primary"
              >
                Admin
              </Badge>
            </h2>
            <p className="text-xs text-muted-foreground">
              Números reais dos conteúdos editoriais por seção, do seu workspace.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          <select
            aria-label="Período das métricas"
            value={periodDays}
            onChange={(e) => setPeriodDays(Number(e.target.value))}
            className="rounded-xl border border-border bg-background px-2.5 py-1.5 text-xs font-bold"
          >
            <option value={0}>Período: tudo</option>
            <option value={7}>Últimos 7 dias</option>
            <option value={30}>Últimos 30 dias</option>
            <option value={90}>Últimos 90 dias</option>
          </select>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={exportCsv}
            disabled={loading || !!error}
            aria-label="Exportar métricas dos Labs em CSV"
            className="rounded-xl text-xs font-bold gap-1.5"
          >
            <FileDown className="w-3.5 h-3.5" />
            CSV
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={exportPdf}
            disabled={loading || !!error}
            aria-label="Exportar métricas dos Labs em PDF"
            className="rounded-xl text-xs font-bold gap-1.5"
          >
            <FileTextIcon className="w-3.5 h-3.5" />
            PDF
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void load()}
            className="rounded-xl text-xs font-bold gap-1.5"
            aria-label="Recarregar métricas dos Labs"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Atualizar
          </Button>
        </div>
      </div>

      {loading && (
        <div className="flex items-center justify-center gap-2 py-8 text-muted-foreground text-sm">
          <Loader2 className="h-4 w-4 animate-spin" />
          Carregando métricas...
        </div>
      )}

      {!loading && error && (
        <div className="flex flex-col items-center gap-3 py-8 text-center rounded-3xl border border-dashed border-destructive/40 bg-destructive/5">
          <AlertCircle className="h-8 w-8 text-destructive" />
          <p className="text-sm text-foreground">{error}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void load()}
            className="rounded-xl text-xs font-bold"
          >
            Tentar novamente
          </Button>
        </div>
      )}

      {!loading && !error && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {sections.map((s) => (
              <Card
                key={s.key}
                className="p-4 rounded-2xl border border-border/80 bg-card flex items-start justify-between gap-3"
              >
                <div className="space-y-1.5 min-w-0">
                  <span className="text-[10px] font-mono uppercase font-bold text-muted-foreground flex items-center gap-1.5">
                    <s.icon className="w-3.5 h-3.5 text-primary" />
                    {s.label}
                  </span>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-2xl font-black text-foreground">{s.total}</span>
                    <span className="text-xs text-muted-foreground font-mono">publicações</span>
                  </div>
                  {s.published === null ? (
                    <p className="text-[11px] text-muted-foreground">{s.note}</p>
                  ) : (
                    <div className="flex items-center gap-2 text-[11px] font-semibold">
                      <span className="text-emerald-600 dark:text-emerald-400">
                        {s.published} publicado(s)
                      </span>
                      <span className="text-muted-foreground/50">&middot;</span>
                      <span className="text-amber-600 dark:text-amber-400">
                        {s.drafts} rascunho(s)
                      </span>
                    </div>
                  )}
                </div>
              </Card>
            ))}
          </div>

          <Card className="p-4 rounded-2xl border border-border/80 bg-card space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[10px] font-mono uppercase font-bold text-muted-foreground flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-primary" />
                Atividade recente
              </span>
              <span className="text-[11px] text-muted-foreground">
                {editedSectionCount > 0
                  ? `Conteúdo editorial editado em ${editedSectionCount} seção(ões)${
                      editorialUpdated
                        ? ` · última atualização ${formatDate(editorialUpdated)}`
                        : ''
                    }`
                  : 'Conteúdo editorial padrão (nenhuma edição salva)'}
              </span>
            </div>
            {recentEvents.length === 0 ? (
              <p className="text-xs text-muted-foreground py-3 text-center">
                Nenhuma atividade registrada ainda — crie um artigo, template ou post nos Labs.
              </p>
            ) : (
              <ul className="divide-y divide-border/60">
                {recentEvents.map((e, idx) => (
                  <li
                    key={`${e.section}-${idx}`}
                    className="flex items-center justify-between gap-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Badge
                        variant="outline"
                        className="text-[9px] font-bold uppercase border-border/80 text-muted-foreground shrink-0"
                      >
                        {e.section}
                      </Badge>
                      <span className="truncate text-foreground">{e.title}</span>
                    </div>
                    <span className="text-[11px] font-mono text-muted-foreground shrink-0">
                      {formatDate(e.date)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="p-4 rounded-2xl border border-border/80 bg-card space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[10px] font-mono uppercase font-bold text-muted-foreground flex items-center gap-1.5">
                <Share2 className="w-3.5 h-3.5 text-primary" />
                Auto-share por rede social
              </span>
              <span className="text-[11px] text-muted-foreground">
                {periodDays > 0
                  ? `Últimos ${periodDays} dias · ${totalNetworkShares.scheduled} agendamento(s) com auto-share`
                  : `Período completo · ${totalNetworkShares.scheduled} agendamento(s) com auto-share`}
              </span>
            </div>
            {networkMetrics.every((n) => n.scheduled === 0) ? (
              <p className="text-xs text-muted-foreground py-3 text-center">
                Nenhum agendamento com compartilhamento automático no período — ative o auto-share
                ao agendar um item editorial.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-[10px] uppercase tracking-wider text-muted-foreground">
                      <th scope="col" className="py-1.5 pr-3 font-bold">
                        Rede
                      </th>
                      <th scope="col" className="py-1.5 pr-3 font-bold">
                        Agend.
                      </th>
                      <th scope="col" className="py-1.5 pr-3 font-bold">
                        Pendentes
                      </th>
                      <th scope="col" className="py-1.5 pr-3 font-bold">
                        Executados
                      </th>
                      <th scope="col" className="py-1.5 font-bold">
                        GCal
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {networkMetrics.map((n) => (
                      <tr key={n.network} className="border-t border-border/60">
                        <td className="py-1.5 pr-3 font-semibold text-foreground">{n.label}</td>
                        <td className="py-1.5 pr-3 font-mono">{n.scheduled}</td>
                        <td className="py-1.5 pr-3 font-mono text-amber-600 dark:text-amber-400">
                          {n.sharesPending}
                        </td>
                        <td className="py-1.5 pr-3 font-mono text-emerald-600 dark:text-emerald-400">
                          {n.sharesDone}
                        </td>
                        <td className="py-1.5 font-mono text-muted-foreground">{n.gcalSynced}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </section>
  )
}
