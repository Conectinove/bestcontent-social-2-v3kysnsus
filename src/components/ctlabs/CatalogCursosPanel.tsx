import { useEffect, useMemo, useState } from 'react'
import {
  Copy,
  Eye,
  EyeOff,
  FileUp,
  GripVertical,
  Loader2,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  TrendingUp,
  Users,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { Card } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'
import { Bot } from 'lucide-react'
import { useCoursesCatalogAdmin } from '@/hooks/useCoursesCatalogAdmin'
import { CourseAgentPanel } from '@/components/studio/CourseAgentPanel'
import {
  COURSE_CATEGORIES,
  slugify,
  type CourseItem,
  type CourseRatingStats,
  type CtLabsCourse,
  type CtLabsCourseCategory,
} from '@/services/ctlabs-courses'
import { listRatingStatsByCourse } from '@/services/ctlabs-courses'
import { listProgressByCourse } from '@/services/course-progress'
import { CourseStudentProgressDialog } from '@/components/courses/CourseStudentProgressDialog'
import { CatalogImportDialog } from '@/components/ctlabs/CatalogImportDialog'
import { importCatalogCourses } from '@/services/catalog-import'
import type { CatalogImportItem } from '@/services/catalog-import'

interface CourseForm {
  id: string | null
  title: string
  slug: string
  description: string
  category: CtLabsCourseCategory | ''
  thumb_url: string
  link_url: string
  featured: boolean
  is_published: boolean
  instrutor: string
  /** Aulas/itens do curso em texto: um por linha (convertido em {key,title}). */
  itemsText: string
}

const emptyForm = (): CourseForm => ({
  id: null,
  title: '',
  slug: '',
  description: '',
  category: 'geral',
  thumb_url: '',
  link_url: '',
  featured: false,
  is_published: false,
  instrutor: '',
  itemsText: '',
})

/** Converte o texto do form (1 aula por linha) em itens {key, title}. */
export function parseItemsText(text: string): CourseItem[] {
  const seen = new Set<string>()
  const out: CourseItem[] = []
  for (const line of (text || '').split('\n')) {
    const title = line.trim()
    if (!title) continue
    let key = slugify(title)
    while (seen.has(key)) key = `${key}-2`
    seen.add(key)
    out.push({ key, title: title.slice(0, 200) })
  }
  return out
}

/**
 * CatalogCursosPanel — aba "Catálogo" do editor avançado do Ctlabs.
 * Lista os cursos do hub com CRUD completo, toggles inline, duplicar, excluir
 * com confirmação e reordenar (↑/↓ persistindo sort_order).
 */
export function CatalogCursosPanel() {
  const { courses, loading, isAdmin, busyId, create, update, duplicate, remove, reorder } =
    useCoursesCatalogAdmin()
  const { toast } = useToast()
  const [search, setSearch] = useState('')
  const [catFilter, setCatFilter] = useState<string>('all')
  const [instrutorFilter, setInstrutorFilter] = useState<string>('all')
  const [pubFilter, setPubFilter] = useState<'all' | 'published' | 'draft'>('all')
  const [featuredOnly, setFeaturedOnly] = useState(false)
  const [editing, setEditing] = useState<CourseForm | null>(null)
  const [saving, setSaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState<CtLabsCourse | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [reordering, setReordering] = useState(false)
  const [ratings, setRatings] = useState<Map<string, CourseRatingStats>>(new Map())
  const [progressCourse, setProgressCourse] = useState<CtLabsCourse | null>(null)
  const [agentOpen, setAgentOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [importing, setImporting] = useState(false)

  // Média de avaliações por curso (recarrega junto com a lista).
  useEffect(() => {
    let alive = true
    listRatingStatsByCourse()
      .then((m) => {
        if (alive) setRatings(m)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [courses])

  // Instrutores distintos (para o filtro) — do novo campo instrutor (0169).
  const instrutores = useMemo(() => {
    const set = new Set<string>()
    for (const c of courses) {
      const nome = (c.instrutor || '').trim()
      if (nome) set.add(nome)
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'))
  }, [courses])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return courses.filter((c) => {
      if (catFilter !== 'all' && c.category !== catFilter) return false
      if (instrutorFilter !== 'all' && (c.instrutor || '').trim() !== instrutorFilter) return false
      if (pubFilter === 'published' && !c.is_published) return false
      if (pubFilter === 'draft' && c.is_published) return false
      if (featuredOnly && !c.featured) return false
      if (!q) return true
      const catLabel = COURSE_CATEGORIES.find((x) => x.value === c.category)?.label || c.category
      return (
        c.title.toLowerCase().includes(q) ||
        c.slug.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        (c.instrutor || '').toLowerCase().includes(q) ||
        catLabel.toLowerCase().includes(q)
      )
    })
  }, [courses, search, catFilter, instrutorFilter, pubFilter, featuredOnly])

  // Contexto do curso aberto/selecionado para o Agente de Cursos (IA): o curso
  // em edição no momento, senão o primeiro da lista filtrada.
  const agentCourse = editing?.id
    ? courses.find((c) => c.id === editing.id)
    : progressCourse || filtered[0]
  const agentContext = agentCourse
    ? [
        `Curso aberto no catálogo de cursos (ctlabs_courses):`,
        `titulo: ${agentCourse.title}`,
        `id: ${agentCourse.id}`,
        `slug: /${agentCourse.slug}`,
        `categoria: ${agentCourse.category || 'sem categoria'}`,
        `publicado: ${agentCourse.is_published ? 'sim' : 'não'} | destaque: ${agentCourse.featured ? 'sim' : 'não'}`,
        agentCourse.description ? `descrição: ${agentCourse.description}` : '',
        agentCourse.thumb_url ? `thumb_url: ${agentCourse.thumb_url}` : 'thumb_url: vazia',
        agentCourse.link_url ? `link_url: ${agentCourse.link_url}` : 'link_url: vazia',
        agentCourse.instrutor ? `instrutor: ${agentCourse.instrutor}` : 'instrutor: não definido',
        `aulas: ${(agentCourse.items || []).length}`,
      ]
        .filter(Boolean)
        .join('\n')
    : 'Catálogo de cursos (ctlabs_courses) aberto, nenhum curso selecionado.'

  const openNew = () => setEditing({ ...emptyForm() })
  const openEdit = (course: CtLabsCourse) =>
    setEditing({
      id: course.id,
      title: course.title,
      slug: course.slug,
      description: course.description,
      category: course.category,
      thumb_url: course.thumb_url,
      link_url: course.link_url,
      instrutor: course.instrutor || '',
      featured: course.featured,
      is_published: course.is_published,
      itemsText: (course.items || []).map((it) => it.title).join('\n'),
    })

  const handleSave = async () => {
    if (!editing) return
    if (!editing.title.trim()) {
      toast({ variant: 'destructive', title: 'Informe o título do curso.' })
      return
    }
    setSaving(true)
    const payload = {
      title: editing.title,
      slug: (editing.slug || slugify(editing.title)).trim(),
      description: editing.description,
      category: editing.category,
      thumb_url: editing.thumb_url,
      link_url: editing.link_url,
      instrutor: editing.instrutor,
      featured: editing.featured,
      is_published: editing.is_published,
      items: parseItemsText(editing.itemsText),
    }
    if (editing.id) {
      await update(editing.id, payload)
    } else {
      await create(payload)
    }
    setSaving(false)
    setEditing(null)
  }

  const handleTogglePublished = async (course: CtLabsCourse) => {
    await update(course.id, { is_published: !course.is_published })
  }
  const handleToggleFeatured = async (course: CtLabsCourse) => {
    await update(course.id, { featured: !course.featured })
  }

  const handleDuplicate = async (course: CtLabsCourse) => {
    await duplicate(course)
  }

  const handleDelete = async () => {
    if (!confirmDelete) return
    setDeleting(true)
    await remove(confirmDelete)
    setDeleting(false)
    setConfirmDelete(null)
  }

  /** Reordenar: move o curso em filtered e persiste a ordem resultante. */
  const move = async (course: CtLabsCourse, dir: -1 | 1) => {
    if (reordering) return
    const list = filtered
    const idx = list.findIndex((c) => c.id === course.id)
    const target = idx + dir
    if (idx < 0 || target < 0 || target >= list.length) return
    const next = [...list]
    const [moved] = next.splice(idx, 1)
    next.splice(target, 0, moved)
    setReordering(true)
    await reorder(next.map((c) => c.id))
    setReordering(false)
  }

  if (!isAdmin) {
    return (
      <div className="py-10 text-center text-sm text-muted-foreground">
        Apenas administradores podem gerenciar o catálogo de cursos.
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Barra de ações: busca + filtro de categoria + inserir */}
      <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por título, descrição ou categoria…"
            className="pl-8"
            aria-label="Buscar cursos no catálogo"
          />
        </div>
        <Select value={catFilter} onValueChange={setCatFilter}>
          <SelectTrigger className="w-full sm:w-44" aria-label="Filtrar por categoria">
            <SelectValue placeholder="Categoria" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas as categorias</SelectItem>
            {COURSE_CATEGORIES.map((c) => (
              <SelectItem key={c.value} value={c.value}>
                {c.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={instrutorFilter} onValueChange={setInstrutorFilter}>
          <SelectTrigger className="w-full sm:w-44" aria-label="Filtrar por instrutor">
            <SelectValue placeholder="Instrutor" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os instrutores</SelectItem>
            {instrutores.map((nome) => (
              <SelectItem key={nome} value={nome}>
                {nome}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={pubFilter} onValueChange={(v) => setPubFilter(v as typeof pubFilter)}>
          <SelectTrigger className="w-full sm:w-40" aria-label="Filtrar por publicação">
            <SelectValue placeholder="Publicação" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Publicados e rascunhos</SelectItem>
            <SelectItem value="published">Somente publicados</SelectItem>
            <SelectItem value="draft">Somente rascunhos</SelectItem>
          </SelectContent>
        </Select>
        <Button
          type="button"
          variant={featuredOnly ? 'default' : 'outline'}
          size="sm"
          className="shrink-0"
          onClick={() => setFeaturedOnly((v) => !v)}
          aria-pressed={featuredOnly}
        >
          <Star className="w-4 h-4 mr-1" />
          Destaque
        </Button>
        <Button onClick={openNew} size="sm" className="shrink-0">
          <Plus className="w-4 h-4 mr-1" /> Inserir
        </Button>
        <Button
          onClick={() => setImportOpen(true)}
          size="sm"
          variant="outline"
          className="shrink-0"
          title="Importar cursos do catálogo (JSON do usuário)"
        >
          <FileUp className="w-4 h-4 mr-1" /> Importar Catálogo
        </Button>
        <Button
          onClick={() => setAgentOpen(true)}
          size="sm"
          variant="outline"
          className="shrink-0 border-purple-500/40 text-purple-700 hover:bg-purple-50 dark:text-purple-300 dark:hover:bg-purple-950/40"
          title="Edição avançada com IA — Agente de Cursos"
        >
          <Bot className="w-4 h-4 mr-1" /> Agente de Cursos (IA)
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        {filtered.length} de {courses.length} curso(s) no catálogo
      </p>

      {/* Painel do Agente de Cursos (IA) — propostas [AÇÃO] com confirmação,
          contexto do curso aberto/selecionado do catálogo */}
      <CourseAgentPanel open={agentOpen} onOpenChange={setAgentOpen} context={agentContext} />

      {/* Importação do catálogo (JSON de 188 cursos) — idempotente por slug */}
      <CatalogImportDialog open={importOpen} onOpenChange={setImportOpen} />

      {/* Lista de cursos */}
      {loading ? (
        <div className="flex items-center justify-center py-10 text-muted-foreground text-sm">
          <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Carregando catálogo…
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-10 text-center text-sm text-muted-foreground">
          {courses.length === 0
            ? 'Nenhum curso no catálogo ainda — clique em "Inserir" para criar o primeiro.'
            : 'Nenhum curso corresponde aos filtros atuais.'}
        </div>
      ) : (
        <ul className="space-y-2" aria-label="Cursos do catálogo">
          {filtered.map((course, idx) => (
            <li key={course.id}>
              <Card
                className={cn(
                  'p-3 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3',
                  !course.is_published && 'opacity-70',
                )}
              >
                <div className="flex items-center gap-1 text-muted-foreground shrink-0">
                  <GripVertical className="w-4 h-4 opacity-40" aria-hidden />
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    disabled={reordering || idx === 0}
                    onClick={() => void move(course, -1)}
                    aria-label={`Mover ${course.title} para cima`}
                  >
                    ↑
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    disabled={reordering || idx === filtered.length - 1}
                    onClick={() => void move(course, 1)}
                    aria-label={`Mover ${course.title} para baixo`}
                  >
                    ↓
                  </Button>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-sm truncate">{course.title}</span>
                    {course.featured && (
                      <Badge variant="default" className="text-[10px] gap-1">
                        <Star className="w-3 h-3" /> Destaque
                      </Badge>
                    )}
                    <Badge
                      variant={course.is_published ? 'secondary' : 'outline'}
                      className="text-[10px]"
                    >
                      {course.is_published ? 'Publicado' : 'Rascunho'}
                    </Badge>
                    {course.category && (
                      <Badge variant="outline" className="text-[10px]">
                        {COURSE_CATEGORIES.find((c) => c.value === course.category)?.label ||
                          course.category}
                      </Badge>
                    )}
                    {course.instrutor && (
                      <Badge variant="outline" className="text-[10px]">
                        Instrutor: {course.instrutor}
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground truncate mt-0.5">
                    /{course.slug}
                    {course.description ? ` — ${course.description}` : ''}
                  </p>
                  <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1" title="Média de avaliações">
                      <Star className="w-3 h-3 fill-yellow-400 text-yellow-400" />
                      {ratings.get(course.id)?.average
                        ? `${ratings.get(course.id)!.average.toFixed(1)} (${ratings.get(course.id)!.count})`
                        : 'sem avaliações'}
                    </span>
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 underline-offset-2 hover:underline disabled:opacity-50 disabled:no-underline"
                      onClick={() => setProgressCourse(course)}
                      aria-label={`Ver progresso dos alunos em ${course.title}`}
                    >
                      <Users className="w-3 h-3" />
                      Progresso
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <span className="hidden md:inline">Publicado</span>
                    <Switch
                      checked={course.is_published}
                      onCheckedChange={() => void handleTogglePublished(course)}
                      disabled={busyId === course.id}
                      aria-label={`Alternar publicação de ${course.title}`}
                    />
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <span className="hidden md:inline">Destaque</span>
                    <Switch
                      checked={course.featured}
                      onCheckedChange={() => void handleToggleFeatured(course)}
                      disabled={busyId === course.id}
                      aria-label={`Alternar destaque de ${course.title}`}
                    />
                  </div>
                  <div className="flex items-center gap-0.5">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => openEdit(course)}
                      aria-label={`Editar ${course.title}`}
                    >
                      <Pencil className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      disabled={busyId === course.id}
                      onClick={() => void handleDuplicate(course)}
                      aria-label={`Duplicar ${course.title}`}
                    >
                      {busyId === course.id ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-destructive hover:text-destructive"
                      onClick={() => setConfirmDelete(course)}
                      aria-label={`Excluir ${course.title}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}

      {/* Modal de criação/edição */}
      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing?.id ? 'Editar curso' : 'Novo curso'}</DialogTitle>
            <DialogDescription>
              {editing?.id
                ? 'Ajuste os campos do curso do catálogo.'
                : 'Preencha os campos para inserir um curso novo no catálogo.'}
            </DialogDescription>
          </DialogHeader>
          {editing && (
            <div className="grid gap-3 py-1">
              <div className="grid gap-1.5">
                <Label htmlFor="ctlabs-course-title">Título</Label>
                <Input
                  id="ctlabs-course-title"
                  value={editing.title}
                  onChange={(e) =>
                    setEditing((f) =>
                      f
                        ? {
                            ...f,
                            title: e.target.value,
                            slug: f.id ? f.slug : slugify(e.target.value),
                          }
                        : f,
                    )
                  }
                  placeholder="Ex.: Fundamentos de Edição"
                  autoComplete="off"
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="ctlabs-course-slug">Slug (URL)</Label>
                <Input
                  id="ctlabs-course-slug"
                  value={editing.slug}
                  onChange={(e) => setEditing((f) => (f ? { ...f, slug: e.target.value } : f))}
                  placeholder="fundamentos-de-edicao"
                  autoComplete="off"
                  inputMode="text"
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="ctlabs-course-desc">Descrição</Label>
                <Textarea
                  id="ctlabs-course-desc"
                  value={editing.description}
                  onChange={(e) =>
                    setEditing((f) => (f ? { ...f, description: e.target.value } : f))
                  }
                  rows={3}
                  placeholder="Resumo curto exibido no card do curso…"
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="ctlabs-course-instrutor">Instrutor (opcional)</Label>
                <Input
                  id="ctlabs-course-instrutor"
                  value={editing.instrutor}
                  onChange={(e) => setEditing((f) => (f ? { ...f, instrutor: e.target.value } : f))}
                  placeholder="Ex.: Ana Souza"
                  autoComplete="off"
                  maxLength={200}
                />
                <p className="text-xs text-muted-foreground">
                  Usado para agrupar/filtrar a lista por instrutor.
                </p>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="ctlabs-course-link">Link do curso (opcional)</Label>
                <Input
                  id="ctlabs-course-link"
                  value={editing.link_url}
                  onChange={(e) => setEditing((f) => (f ? { ...f, link_url: e.target.value } : f))}
                  placeholder="https://… ou /app/… (destino do botão Acessar)"
                  type="url"
                  autoComplete="off"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="grid gap-1.5">
                  <Label htmlFor="ctlabs-course-cat">Categoria</Label>
                  <Select
                    value={editing.category || 'geral'}
                    onValueChange={(v) =>
                      setEditing((f) => (f ? { ...f, category: v as CtLabsCourseCategory } : f))
                    }
                  >
                    <SelectTrigger id="ctlabs-course-cat">
                      <SelectValue placeholder="Selecione" />
                    </SelectTrigger>
                    <SelectContent>
                      {COURSE_CATEGORIES.map((c) => (
                        <SelectItem key={c.value} value={c.value}>
                          {c.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="ctlabs-course-thumb">Thumb (URL)</Label>
                  <Input
                    id="ctlabs-course-thumb"
                    value={editing.thumb_url}
                    onChange={(e) =>
                      setEditing((f) => (f ? { ...f, thumb_url: e.target.value } : f))
                    }
                    placeholder="https://…"
                    type="url"
                    autoComplete="off"
                  />
                </div>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="ctlabs-course-items">Aulas / itens do curso (um por linha)</Label>
                <Textarea
                  id="ctlabs-course-items"
                  value={editing.itemsText}
                  onChange={(e) => setEditing((f) => (f ? { ...f, itemsText: e.target.value } : f))}
                  rows={4}
                  placeholder={'Aula 1 — Introdução\nAula 2 — Ferramentas\nAula 3 — Prática final'}
                  autoComplete="off"
                />
                <p className="text-xs text-muted-foreground">
                  Cada linha vira um item que o aluno marca como concluído na página do curso.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-4 pt-1">
                <div className="flex items-center gap-2">
                  <Switch
                    id="ctlabs-course-published"
                    checked={editing.is_published}
                    onCheckedChange={(v) => setEditing((f) => (f ? { ...f, is_published: v } : f))}
                  />
                  <Label htmlFor="ctlabs-course-published" className="flex items-center gap-1">
                    <Eye className="w-3.5 h-3.5" /> Publicado
                  </Label>
                </div>
                <div className="flex items-center gap-2">
                  <Switch
                    id="ctlabs-course-featured"
                    checked={editing.featured}
                    onCheckedChange={(v) => setEditing((f) => (f ? { ...f, featured: v } : f))}
                  />
                  <Label htmlFor="ctlabs-course-featured" className="flex items-center gap-1">
                    <Star className="w-3.5 h-3.5" /> Destaque
                  </Label>
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)} disabled={saving}>
              Cancelar
            </Button>
            <Button onClick={() => void handleSave()} disabled={saving}>
              {saving ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : null}
              {editing?.id ? 'Salvar' : 'Criar curso'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirmação de exclusão */}
      <Dialog
        open={confirmDelete !== null}
        onOpenChange={(open) => !open && setConfirmDelete(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Excluir curso?</DialogTitle>
            <DialogDescription>
              "{confirmDelete?.title}" será removido permanentemente do catálogo. Esta ação não pode
              ser desfeita.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDelete(null)} disabled={deleting}>
              Cancelar
            </Button>
            <Button variant="destructive" onClick={() => void handleDelete()} disabled={deleting}>
              {deleting ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : null}
              Excluir definitivamente
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Progresso dos alunos no curso selecionado */}
      <CourseStudentProgressDialog
        course={progressCourse}
        onClose={() => setProgressCourse(null)}
      />
    </div>
  )
}
