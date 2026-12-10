import { useState, useMemo } from 'react'
import {
  ShieldCheck,
  Newspaper,
  Pencil,
  Trash2,
  Upload,
  Plus,
  Eye,
  EyeOff,
  Loader2,
  Search,
  BarChart3,
  Tags,
  Tag,
  Heart,
  MessageSquare,
  Clock,
  CalendarX,
  ShieldBan,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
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
import { CommunityCategory, CommunityMetrics, CommunityTopic } from '@/types/community'
import {
  createCommunityTopic,
  updateCommunityTopic,
  deleteCommunityTopic,
  setTopicActive,
  importNewsFromLink,
  createCommunityCategory,
  renameCommunityCategory,
  deleteCommunityCategory,
  getCommunityMetrics,
} from '@/services/community'
import CommunityImportSecurityPanel from './CommunityImportSecurityPanel'

/** Converte HTML colado em texto puro com quebras de linha preservadas. */
export function htmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|tr|blockquote)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** Título a partir de <title>, og:title ou <h1> do HTML colado/importado. */
export function extractHtmlTitle(html: string): string {
  const meta = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)
  if (meta && meta[1].trim()) return meta[1].trim().slice(0, 140)
  const t = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
  if (t && t[1].trim()) return htmlToText(t[1]).slice(0, 140)
  const h = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)
  if (h && h[1].trim()) return htmlToText(h[1]).slice(0, 140)
  return ''
}

interface CommunityAdminToolsProps {
  topics: CommunityTopic[]
  categories: CommunityCategory[]
  onChanged: () => void
  onCategoriesChanged?: () => void
}

/**
 * Painel de edição avançada da comunidade — renderizado APENAS para admin
 * (decisão de visibilidade fica na página, que passa a renderizar este
 * componente só quando o usuário é admin).
 */
export default function CommunityAdminTools({
  topics,
  categories,
  onChanged,
  onCategoriesChanged,
}: CommunityAdminToolsProps) {
  const { toast } = useToast()

  // Form (inserir/editar)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<CommunityTopic | null>(null)
  const [formTitle, setFormTitle] = useState('')
  const [formContent, setFormContent] = useState('')
  const [formCategory, setFormCategory] = useState('')
  const [formTags, setFormTags] = useState('')
  const [formPinned, setFormPinned] = useState(false)
  const [isSaving, setIsSaving] = useState(false)

  // Importar
  const [importOpen, setImportOpen] = useState(false)
  const [importMode, setImportMode] = useState<'texto' | 'link'>('texto')
  const [importText, setImportText] = useState('')
  const [importUrl, setImportUrl] = useState('')
  const [isImporting, setIsImporting] = useState(false)

  // Excluir
  const [deleteTarget, setDeleteTarget] = useState<CommunityTopic | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [togglingId, setTogglingId] = useState<string | null>(null)

  // Busca por autor (além da busca por título existente na página)
  const [authorFilter, setAuthorFilter] = useState('')
  const filteredAdminTopics = useMemo(() => {
    const q = authorFilter.trim().toLowerCase()
    if (!q) return topics
    return topics.filter((t) => (t.expand?.user?.name || '').toLowerCase().includes(q))
  }, [topics, authorFilter])

  // Abas do painel: notícias · categorias · métricas · segurança de importação
  const [adminTab, setAdminTab] = useState<'news' | 'categories' | 'metrics' | 'security'>('news')

  // Gestão de categorias
  const [newCategoryName, setNewCategoryName] = useState('')
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [categoryDeleteTarget, setCategoryDeleteTarget] = useState<CommunityCategory | null>(null)
  const [isSavingCategory, setIsSavingCategory] = useState(false)

  // Métricas (dados reais do banco via rota server-side)
  const [metrics, setMetrics] = useState<CommunityMetrics | null>(null)
  const [metricsLoading, setMetricsLoading] = useState(false)

  const loadMetrics = async () => {
    setMetricsLoading(true)
    try {
      setMetrics(await getCommunityMetrics())
    } catch {
      toast({ title: 'Não foi possível carregar as métricas', variant: 'destructive' })
    } finally {
      setMetricsLoading(false)
    }
  }

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newCategoryName.trim()) {
      toast({ title: 'Informe o nome da categoria', variant: 'destructive' })
      return
    }
    setIsSavingCategory(true)
    try {
      await createCommunityCategory(newCategoryName)
      setNewCategoryName('')
      toast({ title: 'Categoria criada!' })
      onCategoriesChanged?.()
    } catch {
      toast({ title: 'Erro ao criar a categoria', variant: 'destructive' })
    } finally {
      setIsSavingCategory(false)
    }
  }

  const handleRenameCategory = async () => {
    if (!renamingId || !renameValue.trim()) return
    setIsSavingCategory(true)
    try {
      await renameCommunityCategory(renamingId, renameValue)
      setRenamingId(null)
      setRenameValue('')
      toast({ title: 'Categoria renomeada!' })
      onCategoriesChanged?.()
    } catch {
      toast({ title: 'Erro ao renomear a categoria', variant: 'destructive' })
    } finally {
      setIsSavingCategory(false)
    }
  }

  const handleDeleteCategory = async () => {
    if (!categoryDeleteTarget) return
    setIsSavingCategory(true)
    try {
      await deleteCommunityCategory(categoryDeleteTarget.id)
      setCategoryDeleteTarget(null)
      toast({ title: 'Categoria excluída.' })
      onCategoriesChanged?.()
    } catch {
      toast({ title: 'Erro ao excluir a categoria', variant: 'destructive' })
    } finally {
      setIsSavingCategory(false)
    }
  }

  const resetForm = () => {
    setEditing(null)
    setFormTitle('')
    setFormContent('')
    setFormCategory('')
    setFormTags('')
    setFormPinned(false)
  }

  const openCreate = () => {
    resetForm()
    if (categories.length > 0 && !formCategory) setFormCategory(categories[0].id)
    setFormOpen(true)
  }

  const openEdit = (topic: CommunityTopic) => {
    setEditing(topic)
    setFormTitle(topic.title)
    setFormContent(topic.content)
    setFormCategory(topic.category || '')
    setFormTags((topic.tags || []).join(', '))
    setFormPinned(!!topic.is_pinned)
    setFormOpen(true)
  }

  /** Aplica conteúdo colado/importado no form de criação para revisão. */
  const applyImportedContent = (raw: string) => {
    const looksHtml = /<\s*(p|div|h[1-6]|title|html|body|article)\b/i.test(raw)
    let title = ''
    let content = raw
    if (looksHtml) {
      title = extractHtmlTitle(raw)
      content = htmlToText(raw)
    }
    if (!title) {
      const lines = content.split('\n').map((l) => l.trim())
      const firstIdx = lines.findIndex((l) => l.length > 0)
      const first = firstIdx >= 0 ? lines[firstIdx] : ''
      if (first && first.length <= 140 && lines.filter((l) => l).length > 1) {
        title = first
        content = lines
          .slice(firstIdx + 1)
          .join('\n')
          .trim()
      } else if (first) {
        title = first.slice(0, 140)
        content = content.slice(content.indexOf(first) + first.length).trim()
      }
    }
    resetForm()
    setFormTitle(title)
    setFormContent(content)
    if (categories.length > 0) setFormCategory(categories[0].id)
    setFormTags('Notícias')
    setImportOpen(false)
    setFormOpen(true)
  }

  const handleImportText = () => {
    if (!importText.trim()) {
      toast({ title: 'Cole o conteúdo da notícia primeiro', variant: 'destructive' })
      return
    }
    applyImportedContent(importText.trim())
    setImportText('')
  }

  const handleImportLink = async () => {
    if (!importUrl.trim()) {
      toast({ title: 'Informe o link da notícia', variant: 'destructive' })
      return
    }
    setIsImporting(true)
    try {
      const res = await importNewsFromLink(importUrl.trim())
      if (!res.title && !res.content) {
        toast({
          title: 'O link não retornou conteúdo legível',
          description: 'Tente colar o conteúdo manualmente na aba Texto/HTML.',
          variant: 'destructive',
        })
        return
      }
      applyImportedContent(
        res.content && /<\s*\w+[^>]*>/.test(res.content)
          ? res.content
          : `<h1>${res.title}</h1>\n${res.content}`,
      )
      toast({ title: 'Conteúdo importado — revise e publique' })
    } catch {
      toast({
        title: 'Não foi possível importar do link',
        description: 'Verifique a URL ou cole o conteúdo na aba Texto/HTML.',
        variant: 'destructive',
      })
    } finally {
      setIsImporting(false)
      setImportUrl('')
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formTitle.trim() || !formContent.trim() || !formCategory) {
      toast({ title: 'Preencha título, conteúdo e categoria', variant: 'destructive' })
      return
    }
    setIsSaving(true)
    const tags = formTags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
    try {
      if (editing) {
        await updateCommunityTopic(editing.id, {
          title: formTitle.trim(),
          content: formContent.trim(),
          category: formCategory,
          tags: tags.length > 0 ? tags : ['Geral'],
          is_pinned: formPinned,
        })
        toast({ title: 'Notícia atualizada com sucesso!' })
      } else {
        await createCommunityTopic({
          title: formTitle.trim(),
          content: formContent.trim(),
          category: formCategory,
          tags: tags.length > 0 ? tags : ['Notícias'],
          is_pinned: formPinned,
        })
        toast({ title: 'Notícia publicada na comunidade!' })
      }
      setFormOpen(false)
      resetForm()
      onChanged()
    } catch {
      toast({
        title: editing ? 'Erro ao salvar a notícia' : 'Erro ao publicar a notícia',
        variant: 'destructive',
      })
    } finally {
      setIsSaving(false)
    }
  }

  const handleToggleActive = async (topic: CommunityTopic) => {
    setTogglingId(topic.id)
    try {
      await setTopicActive(topic.id, topic.is_active === false)
      toast({
        title: topic.is_active === false ? 'Notícia reativada' : 'Notícia desativada',
      })
      onChanged()
    } catch {
      toast({ title: 'Erro ao alterar o status', variant: 'destructive' })
    } finally {
      setTogglingId(null)
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setIsDeleting(true)
    try {
      await deleteCommunityTopic(deleteTarget.id)
      toast({ title: 'Notícia excluída da comunidade' })
      setDeleteTarget(null)
      onChanged()
    } catch {
      toast({ title: 'Erro ao excluir a notícia', variant: 'destructive' })
    } finally {
      setIsDeleting(false)
    }
  }

  return (
    <div
      className="bg-card border border-primary/30 p-5 rounded-2xl space-y-4 shadow-sm"
      data-testid="community-admin-tools"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 font-bold text-sm text-foreground">
          <ShieldCheck className="w-4 h-4 text-primary" /> Edição avançada · Admin
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            className="rounded-xl text-xs gap-1.5"
            onClick={openCreate}
            data-testid="admin-insert-news"
          >
            <Plus className="w-3.5 h-3.5" /> Inserir notícia
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="rounded-xl text-xs gap-1.5"
            onClick={() => setImportOpen(true)}
            data-testid="admin-import-news"
          >
            <Upload className="w-3.5 h-3.5" /> Importar notícia
          </Button>
        </div>
      </div>

      {/* Abas do painel admin: Notícias · Categorias · Métricas */}
      <div
        className="inline-flex rounded-xl bg-secondary/60 p-1"
        role="tablist"
        aria-label="Seções do painel admin"
      >
        <Button
          type="button"
          size="sm"
          role="tab"
          aria-selected={adminTab === 'news'}
          variant={adminTab === 'news' ? 'default' : 'ghost'}
          className="rounded-lg text-xs gap-1.5"
          onClick={() => setAdminTab('news')}
          data-testid="admin-tab-news"
        >
          <Newspaper className="w-3.5 h-3.5" /> Notícias
        </Button>
        <Button
          type="button"
          size="sm"
          role="tab"
          aria-selected={adminTab === 'categories'}
          variant={adminTab === 'categories' ? 'default' : 'ghost'}
          className="rounded-lg text-xs gap-1.5"
          onClick={() => setAdminTab('categories')}
          data-testid="admin-tab-categories"
        >
          <Tags className="w-3.5 h-3.5" /> Categorias
        </Button>
        <Button
          type="button"
          size="sm"
          role="tab"
          aria-selected={adminTab === 'metrics'}
          variant={adminTab === 'metrics' ? 'default' : 'ghost'}
          className="rounded-lg text-xs gap-1.5"
          onClick={() => {
            setAdminTab('metrics')
            if (!metrics && !metricsLoading) loadMetrics()
          }}
          data-testid="admin-tab-metrics"
        >
          <BarChart3 className="w-3.5 h-3.5" /> Métricas
        </Button>
        <Button
          type="button"
          size="sm"
          role="tab"
          aria-selected={adminTab === 'security'}
          variant={adminTab === 'security' ? 'default' : 'ghost'}
          className="rounded-lg text-xs gap-1.5"
          onClick={() => setAdminTab('security')}
          data-testid="admin-tab-security"
        >
          <ShieldBan className="w-3.5 h-3.5" /> Segurança
        </Button>
      </div>

      {/* Aba NOTÍCIAS: busca por autor + lista administrativa */}
      {adminTab === 'news' && (
        <div className="space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              aria-label="Buscar notícia por autor"
              placeholder="Buscar por autor..."
              autoComplete="off"
              value={authorFilter}
              onChange={(e) => setAuthorFilter(e.target.value)}
              className="pl-9 bg-background border-border rounded-xl text-xs h-9"
              data-testid="admin-author-filter"
            />
          </div>
          {filteredAdminTopics.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              {topics.length === 0
                ? 'Nenhuma notícia publicada ainda.'
                : 'Nenhuma notícia desse autor.'}
            </p>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {filteredAdminTopics.map((topic) => (
                <div
                  key={topic.id}
                  className="flex items-center gap-2 rounded-xl border border-border bg-secondary/30 px-3 py-2"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-foreground truncate">
                      {topic.title}
                      {topic.is_active === false && (
                        <span className="ml-2 text-[10px] font-bold uppercase text-amber-600">
                          inativa
                        </span>
                      )}
                    </p>
                    <p className="text-[10px] text-muted-foreground truncate">
                      {(topic.tags || []).join(' · ') || 'sem tags'}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 w-7 p-0"
                    aria-label={`Editar notícia ${topic.title}`}
                    onClick={() => openEdit(topic)}
                  >
                    <Pencil className="w-3.5 h-3.5 text-primary" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 w-7 p-0"
                    aria-label={
                      topic.is_active === false
                        ? `Reativar notícia ${topic.title}`
                        : `Desativar notícia ${topic.title}`
                    }
                    disabled={togglingId === topic.id}
                    onClick={() => handleToggleActive(topic)}
                  >
                    {togglingId === topic.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : topic.is_active === false ? (
                      <Eye className="w-3.5 h-3.5" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5" />
                    )}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 w-7 p-0 hover:bg-destructive/10"
                    aria-label={`Excluir notícia ${topic.title}`}
                    onClick={() => setDeleteTarget(topic)}
                    data-testid={`admin-delete-${topic.id}`}
                  >
                    <Trash2 className="w-3.5 h-3.5 text-destructive" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Aba CATEGORIAS: criar + renomear inline + excluir com confirmação */}
      {adminTab === 'categories' && (
        <div className="space-y-3" data-testid="admin-categories-panel">
          <form
            onSubmit={handleCreateCategory}
            className="flex flex-col sm:flex-row gap-2"
            data-testid="admin-category-create"
          >
            <Label htmlFor="new-category-name" className="sr-only">
              Nome da nova categoria
            </Label>
            <Input
              id="new-category-name"
              autoComplete="off"
              placeholder="Nome da nova categoria"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              className="rounded-xl text-xs h-9 flex-1"
            />
            <Button
              type="submit"
              size="sm"
              className="rounded-xl text-xs gap-1.5"
              disabled={isSavingCategory}
            >
              {isSavingCategory ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Plus className="w-3.5 h-3.5" />
              )}
              Criar categoria
            </Button>
          </form>

          {categories.length === 0 ? (
            <p className="text-xs text-muted-foreground">Nenhuma categoria criada ainda.</p>
          ) : (
            <ul className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {categories.map((cat) => (
                <li
                  key={cat.id}
                  className="flex items-center gap-2 rounded-xl border border-border bg-secondary/30 px-3 py-2"
                  data-testid={`admin-category-${cat.id}`}
                >
                  {renamingId === cat.id ? (
                    <>
                      <Label htmlFor={`rename-category-${cat.id}`} className="sr-only">
                        Novo nome da categoria
                      </Label>
                      <Input
                        id={`rename-category-${cat.id}`}
                        autoComplete="off"
                        value={renameValue}
                        onChange={(e) => setRenameValue(e.target.value)}
                        className="rounded-lg text-xs h-8 flex-1"
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault()
                            handleRenameCategory()
                          }
                        }}
                      />
                      <Button
                        type="button"
                        size="sm"
                        className="h-7 rounded-lg text-xs"
                        disabled={isSavingCategory}
                        onClick={handleRenameCategory}
                      >
                        Salvar
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 rounded-lg text-xs"
                        onClick={() => setRenamingId(null)}
                      >
                        Cancelar
                      </Button>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center gap-1.5 min-w-0 flex-1">
                        <Tag className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                        <span className="text-xs font-semibold text-foreground truncate">
                          {cat.name}
                        </span>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 w-7 p-0"
                        aria-label={`Renomear categoria ${cat.name}`}
                        onClick={() => {
                          setRenamingId(cat.id)
                          setRenameValue(cat.name)
                        }}
                      >
                        <Pencil className="w-3.5 h-3.5 text-primary" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 w-7 p-0 hover:bg-destructive/10"
                        aria-label={`Excluir categoria ${cat.name}`}
                        onClick={() => setCategoryDeleteTarget(cat)}
                      >
                        <Trash2 className="w-3.5 h-3.5 text-destructive" />
                      </Button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Aba MÉTRICAS: totais reais do banco (rota server-side, só admin) */}
      {adminTab === 'metrics' && (
        <div className="space-y-3" data-testid="admin-metrics-panel">
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">
              Dados reais do banco — curtidas, comentários e publicações.
            </p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="rounded-xl text-xs gap-1.5"
              disabled={metricsLoading}
              onClick={loadMetrics}
              data-testid="admin-metrics-reload"
            >
              {metricsLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <BarChart3 className="w-3.5 h-3.5" />
              )}
              Recarregar
            </Button>
          </div>

          {!metrics ? (
            <p className="text-xs text-muted-foreground">
              {metricsLoading
                ? 'Carregando métricas...'
                : 'Clique em Recarregar para ver os totais.'}
            </p>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div
                  className="rounded-xl border border-border bg-secondary/30 px-3 py-2"
                  data-testid="admin-metric-likes"
                >
                  <div className="flex items-center gap-1.5 text-muted-foreground">
                    <Heart className="w-3.5 h-3.5" />
                    <span className="text-[10px] font-semibold uppercase">Curtidas</span>
                  </div>
                  <p className="text-lg font-bold text-foreground">{metrics.totals.likes}</p>
                </div>
                <div
                  className="rounded-xl border border-border bg-secondary/30 px-3 py-2"
                  data-testid="admin-metric-replies"
                >
                  <div className="flex items-center gap-1.5 text-muted-foreground">
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span className="text-[10px] font-semibold uppercase">Comentários</span>
                  </div>
                  <p className="text-lg font-bold text-foreground">{metrics.totals.replies}</p>
                </div>
                <div
                  className="rounded-xl border border-border bg-secondary/30 px-3 py-2"
                  data-testid="admin-metric-published"
                >
                  <div className="flex items-center gap-1.5 text-muted-foreground">
                    <Newspaper className="w-3.5 h-3.5" />
                    <span className="text-[10px] font-semibold uppercase">Publicadas</span>
                  </div>
                  <p className="text-lg font-bold text-foreground">{metrics.totals.published}</p>
                </div>
                <div
                  className="rounded-xl border border-border bg-secondary/30 px-3 py-2"
                  data-testid="admin-metric-scheduled"
                >
                  <div className="flex items-center gap-1.5 text-muted-foreground">
                    <Clock className="w-3.5 h-3.5" />
                    <span className="text-[10px] font-semibold uppercase">Agendadas</span>
                  </div>
                  <p className="text-lg font-bold text-foreground">{metrics.totals.scheduled}</p>
                </div>
              </div>

              {metrics.per_topic.length > 0 && (
                <div className="space-y-1 max-h-56 overflow-y-auto pr-1">
                  {metrics.per_topic.map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center gap-2 rounded-lg border border-border px-3 py-1.5 text-xs"
                    >
                      <span className="min-w-0 flex-1 truncate font-medium text-foreground">
                        {t.title}
                      </span>
                      <span className="flex items-center gap-1 text-muted-foreground shrink-0">
                        <Heart className="w-3 h-3" /> {t.likes_count}
                      </span>
                      <span className="flex items-center gap-1 text-muted-foreground shrink-0">
                        <MessageSquare className="w-3 h-3" /> {t.replies_count}
                      </span>
                      {t.scheduled_at && (
                        <span className="flex items-center gap-1 text-amber-600 shrink-0">
                          <Clock className="w-3 h-3" /> agendada
                        </span>
                      )}
                      {t.is_active === false && (
                        <span className="text-[10px] font-bold uppercase text-amber-600 shrink-0">
                          inativa
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Aba SEGURANÇA: histórico de recusas (com filtro por motivo) + domínios bloqueados */}
      {adminTab === 'security' && (
        <div className="space-y-6">
          <CommunityImportSecurityPanel mode="rejections" />
          <CommunityImportSecurityPanel mode="domains" />
        </div>
      )}

      {/* Form: inserir / editar */}
      <Dialog open={formOpen} onOpenChange={(o) => (o ? setFormOpen(o) : setFormOpen(false))}>
        <DialogContent className="sm:max-w-lg rounded-2xl max-h-[85dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold">
              {editing ? 'Editar notícia' : 'Inserir notícia'}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {editing
                ? 'Altere os campos abaixo e salve para atualizar a notícia.'
                : 'A notícia é publicada imediatamente na comunidade.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4 mt-2">
            <div className="space-y-1.5">
              <Label htmlFor="news-title" className="text-xs font-semibold">
                Título
              </Label>
              <Input
                id="news-title"
                autoComplete="off"
                placeholder="Título da notícia"
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                required
                className="rounded-xl"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="news-category" className="text-xs font-semibold">
                Categoria
              </Label>
              <Select value={formCategory} onValueChange={setFormCategory}>
                <SelectTrigger className="rounded-xl">
                  <SelectValue placeholder="Selecione uma categoria" />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  {categories.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="news-content" className="text-xs font-semibold">
                Conteúdo
              </Label>
              <Textarea
                id="news-content"
                placeholder="Texto completo da notícia..."
                rows={7}
                value={formContent}
                onChange={(e) => setFormContent(e.target.value)}
                required
                className="rounded-xl"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="news-tags" className="text-xs font-semibold">
                Tags (separadas por vírgula)
              </Label>
              <Input
                id="news-tags"
                autoComplete="off"
                placeholder="Notícias, Lançamento"
                value={formTags}
                onChange={(e) => setFormTags(e.target.value)}
                className="rounded-xl"
              />
            </div>
            <div className="flex items-center justify-between rounded-xl border border-border px-3 py-2">
              <Label htmlFor="news-pinned" className="text-xs font-semibold">
                Fixar no topo
              </Label>
              <Switch id="news-pinned" checked={formPinned} onCheckedChange={setFormPinned} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setFormOpen(false)}
                className="rounded-xl text-xs"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={isSaving}
                className="rounded-xl text-xs font-semibold"
              >
                {isSaving ? 'Salvando...' : editing ? 'Salvar alterações' : 'Publicar notícia'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Importar notícia */}
      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="sm:max-w-lg rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold">Importar notícia</DialogTitle>
            <DialogDescription className="text-xs">
              Cole o conteúdo (texto ou HTML) ou informe o link. Você revisa antes de publicar.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 mt-2">
            <TabsLikeImportMode mode={importMode} onChange={setImportMode} />
            {importMode === 'texto' ? (
              <div className="space-y-1.5">
                <Label htmlFor="import-text" className="text-xs font-semibold">
                  Conteúdo da notícia
                </Label>
                <Textarea
                  id="import-text"
                  placeholder="Cole aqui o texto ou o HTML completo da notícia..."
                  rows={8}
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  className="rounded-xl font-mono text-xs"
                />
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor="import-url" className="text-xs font-semibold">
                  Link da notícia
                </Label>
                <Input
                  id="import-url"
                  type="url"
                  inputMode="url"
                  autoComplete="off"
                  placeholder="https://exemplo.com/noticia"
                  value={importUrl}
                  onChange={(e) => setImportUrl(e.target.value)}
                  className="rounded-xl"
                />
                <p className="text-[11px] text-muted-foreground">
                  O conteúdo é buscado no servidor e extraído para revisão.
                </p>
              </div>
            )}
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                className="rounded-xl text-xs"
                onClick={() => setImportOpen(false)}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                className="rounded-xl text-xs font-semibold gap-1.5"
                disabled={isImporting}
                onClick={importMode === 'texto' ? handleImportText : handleImportLink}
              >
                {isImporting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {importMode === 'texto' ? 'Continuar' : 'Buscar conteúdo'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Confirmação de exclusão (obrigatória) */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir notícia?</AlertDialogTitle>
            <AlertDialogDescription>
              A notícia <span className="font-semibold text-foreground">{deleteTarget?.title}</span>{' '}
              e todas as suas respostas serão removidas permanentemente da comunidade. Esta ação não
              pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl text-xs">Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="rounded-xl text-xs bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={isDeleting}
              onClick={(e) => {
                e.preventDefault()
                handleConfirmDelete()
              }}
              data-testid="admin-confirm-delete"
            >
              {isDeleting ? 'Excluindo...' : 'Excluir definitivamente'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Confirmação de exclusão de categoria */}
      <AlertDialog
        open={!!categoryDeleteTarget}
        onOpenChange={(o) => !o && setCategoryDeleteTarget(null)}
      >
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir categoria?</AlertDialogTitle>
            <AlertDialogDescription>
              A categoria{' '}
              <span className="font-semibold text-foreground">{categoryDeleteTarget?.name}</span>{' '}
              será removida. As notícias que a usam continuarão existindo, mas sem categoria
              vinculada.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl text-xs">Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="rounded-xl text-xs bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={isSavingCategory}
              onClick={(e) => {
                e.preventDefault()
                handleDeleteCategory()
              }}
              data-testid="admin-confirm-category-delete"
            >
              {isSavingCategory ? 'Excluindo...' : 'Excluir categoria'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

/** Alternância simples de modo de importação (texto/HTML × link). */
function TabsLikeImportMode({
  mode,
  onChange,
}: {
  mode: 'texto' | 'link'
  onChange: (m: 'texto' | 'link') => void
}) {
  return (
    <div
      className="inline-flex rounded-xl bg-secondary/60 p-1"
      role="tablist"
      aria-label="Modo de importação"
    >
      <Button
        type="button"
        variant={mode === 'texto' ? 'default' : 'ghost'}
        size="sm"
        role="tab"
        aria-selected={mode === 'texto'}
        className="rounded-lg text-xs"
        onClick={() => onChange('texto')}
      >
        <Newspaper className="w-3.5 h-3.5" /> Texto / HTML
      </Button>
      <Button
        type="button"
        variant={mode === 'link' ? 'default' : 'ghost'}
        size="sm"
        role="tab"
        aria-selected={mode === 'link'}
        className="rounded-lg text-xs"
        onClick={() => onChange('link')}
      >
        Link
      </Button>
    </div>
  )
}
