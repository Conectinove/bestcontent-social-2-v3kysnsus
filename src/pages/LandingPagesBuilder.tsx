// Construtor de landing pages de alta conversão — substitui o PagesFunis em /app/pages.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '@/context/AuthContext'
import { getBrands } from '@/services/brands'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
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
  ArrowLeft,
  Check,
  Copy,
  Eye,
  EyeOff,
  Globe,
  Loader2,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { LandingAiDialog } from '@/components/pages/LandingAiDialog'
import { LandingSectionEditor, TYPE_LABELS } from '@/components/pages/LandingSectionEditor'
import { LandingLeadsPanel } from '@/components/pages/LandingLeadsPanel'
import { LandingVisitsMetricsPanel } from '@/components/pages/LandingVisitsMetricsPanel'
import { useSectionsDrag } from '@/components/pages/use-sections-drag'
import {
  type LandingSection,
  type LandingSectionKind,
  type LandingPageRecord,
  countLandingLeads,
  createLandingPage,
  deleteLandingPage,
  listLandingPages,
  updateLandingPage,
} from '@/services/landing-pages'

const SECTION_LIBRARY: { type: LandingSectionKind; label: string; description: string }[] = [
  { type: 'hero', label: 'Herói (topo)', description: 'Headline, subtítulo, imagem e CTA' },
  { type: 'benefits', label: 'Benefícios', description: 'Grade de cards com vantagens' },
  { type: 'social-proof', label: 'Prova social', description: 'Números e métricas' },
  { type: 'testimonials', label: 'Depoimentos', description: 'Cards com nome e avatar' },
  { type: 'faq', label: 'FAQ', description: 'Perguntas e respostas' },
  { type: 'cta', label: 'CTA final', description: 'Chamada para ação no fim' },
  {
    type: 'capture-form',
    label: 'Formulário de captura',
    description: 'Nome + email, grava leads',
  },
]

export default function LandingPagesBuilder() {
  const { user } = useAuth()
  const { toast } = useToast()

  // Lista
  const [brands, setBrands] = useState<{ id: string; name: string }[]>([])
  const [pages, setPages] = useState<LandingPageRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [creating, setCreating] = useState(false)
  const [leadCounts, setLeadCounts] = useState<Record<string, number>>({})

  // Editor
  const [editing, setEditing] = useState<LandingPageRecord | null>(null)
  const [draftTitle, setDraftTitle] = useState('')
  const [draftSections, setDraftSections] = useState<LandingSection[]>([])
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [aiOpen, setAiOpen] = useState(false)
  const [leadsKey, setLeadsKey] = useState(0)
  const [deleting, setDeleting] = useState(false)
  const [savingError, setSavingError] = useState(false)
  const { dragIndex, overIndex, handlePropsFor, dropPropsFor } = useSectionsDrag(
    draftSections,
    setDraftSections as (next: LandingSection[]) => void,
    () => setDirty(true),
  )

  const primaryBrand = brands[0]

  const loadList = useCallback(async () => {
    if (!user) return
    setLoading(true)
    setLoadError('')
    try {
      const bs = await getBrands(user.id)
      const mapped = (bs || []).map((b: Record<string, unknown>) => ({
        id: String(b.id || ''),
        name: String(b.name || 'Marca'),
      }))
      setBrands(mapped)
      if (mapped.length === 0) {
        setPages([])
        return
      }
      // Landing pages de todas as marcas do usuário (kind=landing).
      const all = await Promise.all(mapped.map((b) => listLandingPages(b.id)))
      setPages(all.flat())
    } catch (err) {
      console.error(err)
      setLoadError('Não foi possível carregar suas landing pages.')
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    void loadList()
  }, [loadList])

  useEffect(() => {
    let alive = true
    const run = async () => {
      const entries: Record<string, number> = {}
      for (const p of pages) {
        entries[p.id] = await countLandingLeads(p.id)
      }
      if (alive) setLeadCounts(entries)
    }
    void run()
    return () => {
      alive = false
    }
  }, [pages])

  /* ------------------------- Ações da lista ------------------------- */

  const handleCreate = async () => {
    if (!user || !primaryBrand) return
    setCreating(true)
    try {
      const rec = await createLandingPage(primaryBrand.id, user.id, 'Nova landing page', [
        {
          id: `sec-${Math.random().toString(36).slice(2, 9)}`,
          type: 'hero',
          heading: 'Seu título persuasivo aqui',
          subheading: 'Explique em uma frase o principal benefício da sua oferta.',
          ctaLabel: 'Quero começar',
          ctaUrl: '#capture',
          items: [],
          stats: [],
          image: '',
          buttonColor: '',
        },
        {
          id: `sec-${Math.random().toString(36).slice(2, 9)}`,
          type: 'capture-form',
          heading: 'Cadastre-se para receber',
          subheading: 'Deixe seu nome e email para receber mais informações.',
          ctaLabel: 'Quero saber mais',
          items: [],
          stats: [],
          image: '',
          buttonColor: '',
        },
      ])
      toast({ title: 'Landing page criada', description: 'Agora edite as seções e publique.' })
      openEditor(rec)
      await loadList()
    } catch (err) {
      console.error(err)
      toast({
        title: 'Erro ao criar landing page',
        description: 'Tente novamente em instantes.',
        variant: 'destructive',
      })
    } finally {
      setCreating(false)
    }
  }

  const openEditor = (rec: LandingPageRecord) => {
    setEditing(rec)
    setDraftTitle(rec.title)
    setDraftSections(rec.sections)
    setDirty(false)
    setLeadsKey((k) => k + 1)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleTogglePublish = async (rec: LandingPageRecord) => {
    try {
      const updated = await updateLandingPage(rec.id, { is_visible: !rec.is_visible })
      setPages((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
      if (editing?.id === rec.id) setEditing(updated)
      toast({
        title: updated.is_visible ? 'Landing publicada!' : 'Landing despublicada',
        description: updated.is_visible
          ? 'O link público já está ativo.'
          : 'O link público deixou de funcionar.',
      })
    } catch (err) {
      console.error(err)
      toast({ title: 'Erro ao publicar', description: 'Tente novamente.', variant: 'destructive' })
    }
  }

  const [toDelete, setToDelete] = useState<LandingPageRecord | null>(null)
  const handleDelete = async () => {
    if (!toDelete) return
    setDeleting(true)
    try {
      await deleteLandingPage(toDelete.id)
      toast({ title: 'Landing page excluída' })
      setToDelete(null)
      if (editing?.id === toDelete.id) setEditing(null)
      await loadList()
    } catch (err) {
      console.error(err)
      toast({ title: 'Erro ao excluir', description: 'Tente novamente.', variant: 'destructive' })
    } finally {
      setDeleting(false)
    }
  }

  /* ------------------------- Ações do editor ------------------------- */

  const patchSection = (idx: number, s: LandingSection) => {
    setDraftSections((prev) => prev.map((old, i) => (i === idx ? s : old)))
    setDirty(true)
  }
  const moveSection = (idx: number, dir: -1 | 1) => {
    setDraftSections((prev) => {
      const next = [...prev]
      const j = idx + dir
      if (j < 0 || j >= next.length) return prev
      ;[next[idx], next[j]] = [next[j], next[idx]]
      return next
    })
    setDirty(true)
  }
  const reorderSections = (from: number, to: number) => {
    setDraftSections((prev) => {
      if (from < 0 || from >= prev.length || to < 0 || to >= prev.length || from === to) return prev
      const next = [...prev]
      const [moved] = next.splice(from, 1)
      next.splice(to, 0, moved)
      return next
    })
    setDirty(true)
  }
  const removeSection = (idx: number) => {
    setDraftSections((prev) => prev.filter((_, i) => i !== idx))
    setDirty(true)
  }
  const addSection = (type: LandingSectionKind) => {
    const base: Record<string, Partial<LandingSection>> = {
      hero: {
        subheading: 'Subtítulo com o benefício principal.',
        ctaLabel: 'Quero começar',
        ctaUrl: '#capture',
      },
      benefits: {
        items: [
          { title: 'Benefício', text: 'Explique o ganho.' },
          { title: 'Benefício', text: 'Explique o ganho.' },
          { title: 'Benefício', text: 'Explique o ganho.' },
        ],
      },
      'social-proof': {
        stats: [
          { value: '+100', label: 'clientes satisfeitos' },
          { value: '4.9', label: 'avaliação média' },
          { value: '5 anos', label: 'de mercado' },
        ],
      },
      testimonials: {
        items: [{ title: 'Nome da pessoa', text: 'Esse produto mudou meu negócio.' }],
      },
      faq: { items: [{ title: 'Pergunta frequente?', text: 'Resposta clara e direta.' }] },
      cta: { ctaLabel: 'Quero começar agora', ctaUrl: '#capture' },
      'capture-form': {
        subheading: 'Deixe seu nome e email para receber mais informações.',
        ctaLabel: 'Quero saber mais',
      },
    }
    setDraftSections((prev) => [
      ...prev,
      {
        id: `sec-${Math.random().toString(36).slice(2, 9)}`,
        type,
        heading: TYPE_LABELS[type] || 'Nova seção',
        items: [],
        stats: [],
        image: '',
        buttonColor: '',
        ...base[type],
      } as LandingSection,
    ])
    setDirty(true)
  }

  const handleSave = async () => {
    if (!editing) return
    setSaving(true)
    setSavingError(false)
    try {
      const updated = await updateLandingPage(editing.id, {
        title: draftTitle.trim() || 'Landing page',
        sections: draftSections,
      })
      setEditing(updated)
      setDirty(false)
      setPages((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
      toast({ title: 'Landing salva', description: 'Suas alterações já estão no link público.' })
    } catch (err) {
      console.error(err)
      setSavingError(true)
      toast({ title: 'Erro ao salvar', description: 'Tente novamente.', variant: 'destructive' })
    } finally {
      setSaving(false)
    }
  }

  const publicUrl = useMemo(() => {
    if (!editing) return ''
    const origin = typeof window !== 'undefined' ? window.location.origin : ''
    return `${origin}/portal/pages/${editing.id}`
  }, [editing])

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl)
      toast({ title: 'Link copiado!', description: publicUrl })
    } catch {
      toast({ title: 'Não foi possível copiar', description: publicUrl, variant: 'destructive' })
    }
  }

  /* ------------------------- Render: editor ------------------------- */
  if (editing) {
    return (
      <div className="container mx-auto max-w-5xl space-y-6 px-4 py-6 sm:py-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setEditing(null)}
              className="mb-2 -ml-2"
            >
              <ArrowLeft className="mr-2 h-4 w-4" aria-hidden /> Voltar para a lista
            </Button>
            <h1 className="text-2xl font-bold tracking-tight">Editor de landing page</h1>
          </div>
          {editing && (
            <Button
              type="button"
              variant="outline"
              onClick={() => window.open(publicUrl, '_blank', 'noopener')}
              aria-label="Abrir visualização pública em nova aba"
            >
              <Eye className="mr-2 h-4 w-4" aria-hidden /> Ver página
            </Button>
          )}
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Conteúdo</CardTitle>
            <CardDescription>
              Edite as seções, adicione novas da biblioteca e salve.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-1.5">
              <Label htmlFor="landing-title">Título da página</Label>
              <Input
                id="landing-title"
                value={draftTitle}
                onChange={(e) => {
                  setDraftTitle(e.target.value)
                  setDirty(true)
                }}
                maxLength={120}
              />
            </div>

            <div className="space-y-3">
              {draftSections.map((s, i) => (
                <div
                  key={s.id}
                  onDragOver={dropPropsFor(i).onDragOver}
                  onDragLeave={dropPropsFor(i).onDragLeave}
                  onDrop={dropPropsFor(i).onDrop}
                  className={
                    overIndex === i && dragIndex !== null && dragIndex !== i
                      ? 'rounded-xl ring-2 ring-primary/50'
                      : undefined
                  }
                >
                  <LandingSectionEditor
                    section={s}
                    index={i}
                    total={draftSections.length}
                    isDragging={dragIndex === i}
                    dragHandleProps={handlePropsFor(i)}
                    onChange={(ns) => patchSection(i, ns)}
                    onMove={(dir) => moveSection(i, dir)}
                    onRemove={() => removeSection(i)}
                  />
                </div>
              ))}
              {draftSections.length === 0 && (
                <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                  Nenhuma seção ainda — adicione da biblioteca abaixo ou gere com IA.
                </p>
              )}
              <p className="text-xs text-muted-foreground">
                Dica: arraste a seção pelo ícone ⠿ (ou use as setas ↑↓) para reordenar — a ordem
                vale para a página publicada.
              </p>
            </div>

            <div>
              <p className="mb-2 text-sm font-medium">Biblioteca de seções</p>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {SECTION_LIBRARY.map((s) => (
                  <button
                    key={s.type}
                    type="button"
                    onClick={() => addSection(s.type)}
                    className="rounded-lg border p-3 text-left transition-colors hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    <span className="flex items-center gap-1.5 text-sm font-medium">
                      <Plus className="h-3.5 w-3.5" aria-hidden /> {s.label}
                    </span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      {s.description}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button type="button" onClick={handleSave} disabled={saving || !dirty}>
                {saving ? 'Salvando…' : 'Salvar landing'}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setAiOpen(true)}
                disabled={saving}
              >
                <Sparkles className="mr-2 h-4 w-4" aria-hidden /> Gerar com IA
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => handleTogglePublish(editing)}
                disabled={saving}
              >
                {editing.is_visible ? (
                  <>
                    <EyeOff className="mr-2 h-4 w-4" aria-hidden /> Despublicar
                  </>
                ) : (
                  <>
                    <Globe className="mr-2 h-4 w-4" aria-hidden /> Publicar
                  </>
                )}
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Link público</CardTitle>
            <CardDescription>
              {editing.is_visible
                ? 'A landing está no ar — copie e divulgue.'
                : 'Publique a landing para ativar este link.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center gap-2">
              <Input value={publicUrl} readOnly aria-label="Link público da landing" />
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={copyLink}
                aria-label="Copiar link público"
              >
                <Copy className="h-4 w-4" aria-hidden />
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              {editing.is_visible ? 'Publicada' : 'Rascunho (não publicada)'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Visitas desta landing</CardTitle>
            <CardDescription>Analytics de visitas da página publicada.</CardDescription>
          </CardHeader>
          <CardContent>
            <LandingVisitsMetricsPanel pageId={editing.id} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Leads capturados</CardTitle>
            <CardDescription>Quem preencheu o formulário desta landing.</CardDescription>
          </CardHeader>
          <CardContent>
            <LandingLeadsPanel pageId={editing.id} refreshKey={leadsKey} />
          </CardContent>
        </Card>

        <LandingAiDialog
          open={aiOpen}
          onOpenChange={setAiOpen}
          onGenerated={(title, sections) => {
            setDraftTitle(title)
            setDraftSections(sections)
            setDirty(true)
            toast({ title: 'Landing gerada com IA!', description: 'Revise as seções e salve.' })
          }}
        />

        <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Excluir landing page?</AlertDialogTitle>
              <AlertDialogDescription>
                Isso apaga "{toDelete?.title}" e os leads capturados. Não dá para desfazer.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction
                onClick={(e) => {
                  e.preventDefault()
                  void handleDelete()
                }}
                disabled={deleting}
                className="bg-destructive text-white hover:bg-destructive/90"
              >
                {deleting ? 'Excluindo…' : 'Excluir'}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    )
  }

  /* ------------------------- Render: lista ------------------------- */
  return (
    <div className="container mx-auto max-w-5xl space-y-6 px-4 py-6 sm:py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Landing pages</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Crie páginas de alta conversão com seções prontas e IA — e publique com um clique.
          </p>
        </div>
        <Button type="button" onClick={handleCreate} disabled={creating || !primaryBrand}>
          <Plus className="mr-2 h-4 w-4" aria-hidden /> Criar landing page
        </Button>
      </div>

      {!primaryBrand && !loading && !loadError && (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Você precisa de pelo menos uma marca cadastrada para criar landing pages.
          </CardContent>
        </Card>
      )}

      {loading && <p className="text-sm text-muted-foreground">Carregando landing pages…</p>}

      {loadError && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4">
          <p className="text-sm text-destructive">{loadError}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void loadList()}
            className="mt-2"
          >
            <RotateCcw className="mr-2 h-3.5 w-3.5" aria-hidden /> Tentar novamente
          </Button>
        </div>
      )}

      {!loading && !loadError && pages.length === 0 && primaryBrand && (
        <Card>
          <CardContent className="py-12 text-center">
            <Globe className="mx-auto mb-3 h-10 w-10 text-muted-foreground" aria-hidden />
            <p className="font-medium">Nenhuma landing page ainda</p>
            <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
              Crie do zero com seções prontas de conversão ou gere uma completa com IA a partir de
              um briefing.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Button type="button" onClick={handleCreate} disabled={creating}>
                <Plus className="mr-2 h-4 w-4" aria-hidden /> Criar do zero
              </Button>
              <Button type="button" variant="outline" onClick={() => setAiOpen(true)}>
                <Sparkles className="mr-2 h-4 w-4" aria-hidden /> Gerar com IA
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {!loading && !loadError && pages.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2">
          {pages.map((p) => (
            <Card key={p.id}>
              <CardHeader>
                <div className="flex items-start justify-between gap-2">
                  <CardTitle className="text-base">{p.title}</CardTitle>
                  <Badge variant={p.is_visible ? 'default' : 'secondary'}>
                    {p.is_visible ? 'Publicada' : 'Rascunho'}
                  </Badge>
                </div>
                <CardDescription>
                  {p.sections.length} {p.sections.length === 1 ? 'seção' : 'seções'} ·{' '}
                  {leadCounts[p.id] || 0} leads
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-2">
                <Button type="button" size="sm" onClick={() => openEditor(p)}>
                  Editar
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => handleTogglePublish(p)}
                >
                  {p.is_visible ? (
                    <>
                      <EyeOff className="mr-1.5 h-3.5 w-3.5" aria-hidden /> Despublicar
                    </>
                  ) : (
                    <>
                      <Eye className="mr-1.5 h-3.5 w-3.5" aria-hidden /> Publicar
                    </>
                  )}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="text-destructive hover:text-destructive"
                  onClick={() => setToDelete(p)}
                  aria-label={`Excluir ${p.title}`}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden />
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <LandingAiDialog
        open={aiOpen}
        onOpenChange={setAiOpen}
        onGenerated={async (title, sections) => {
          if (!user || !primaryBrand) return
          try {
            const rec = await createLandingPage(primaryBrand.id, user.id, title, sections)
            toast({ title: 'Landing gerada com IA!', description: 'Revise as seções e publique.' })
            openEditor(rec)
            await loadList()
          } catch (err) {
            console.error(err)
            toast({
              title: 'Erro ao salvar a landing gerada',
              description: 'Tente novamente.',
              variant: 'destructive',
            })
          }
        }}
      />

      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir landing page?</AlertDialogTitle>
            <AlertDialogDescription>
              Isso apaga "{toDelete?.title}" e os leads capturados. Não dá para desfazer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                void handleDelete()
              }}
              disabled={deleting}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              {deleting ? 'Excluindo…' : 'Excluir'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
