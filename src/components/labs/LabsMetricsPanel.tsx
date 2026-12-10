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
} from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/context/AuthContext'
import { pb } from '@/lib/pocketbase/client'
import { getBrands } from '@/services/brands'
import { listLabsBlogPosts, type LabsBlogPost } from '@/services/labs-blog'
import { listLabsEmailTemplates, type LabsEmailTemplate } from '@/services/labs-email-templates'
import { fetchLabsEditorial, type LabsEditorialSections } from '@/services/labs-editorial'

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

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [blog, setBlog] = useState<LabsBlogPost[]>([])
  const [emails, setEmails] = useState<LabsEmailTemplate[]>([])
  const [posts, setPosts] = useState<{ status: string; created: string; caption: string }[]>([])
  const [webTotal, setWebTotal] = useState(0)
  const [webVisible, setWebVisible] = useState(0)
  const [editorialSections, setEditorialSections] = useState<LabsEditorialSections | null>(null)
  const [editorialUpdated, setEditorialUpdated] = useState<string | undefined>(undefined)

  const load = useCallback(async () => {
    if (!user?.id) return
    setLoading(true)
    setError(null)
    try {
      // Blog e Email já têm serviços com filtro por usuário.
      const [blogPosts, emailTemplates, editorial] = await Promise.all([
        listLabsBlogPosts(user.id).catch(() => [] as LabsBlogPost[]),
        listLabsEmailTemplates(user.id).catch(() => [] as LabsEmailTemplate[]),
        fetchLabsEditorial().catch(() => ({ sections: null, updated: undefined })),
      ])
      setBlog(blogPosts)
      setEmails(emailTemplates)
      setEditorialSections(editorial.sections)
      setEditorialUpdated(editorial.updated)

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
        </>
      )}
    </section>
  )
}
