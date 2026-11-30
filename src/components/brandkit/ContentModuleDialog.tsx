import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { toast } from '@/hooks/use-toast'
import {
  CONTENT_TYPE_LABELS,
  saveContentModule,
  parsePageDefinition,
  extractEmbedSrc,
  resolveEmbedSrc,
  type MasterModuleContentType,
  type MasterModuleWithContent,
} from '@/services/master-module-content'
import { MasterModuleCategory } from '@/services/master-modules'

const CATEGORY_OPTIONS: { value: MasterModuleCategory; label: string }[] = [
  { value: 'criacao', label: 'Estúdio & Criação com IA' },
  { value: 'negocio', label: 'Gestão, Vendas & Clientes' },
  { value: 'engajamento', label: 'Comunidade & Aprendizado' },
  { value: 'sistema', label: 'Sistema & Comunicação' },
]

const CONTENT_TYPE_OPTIONS = ['embed', 'html', 'json'] as const
type ContentTypeChoice = (typeof CONTENT_TYPE_OPTIONS)[number]

/** Presets rápidos de embed: colou link cru → converte para embed automaticamente. */
const EMBED_PRESETS: { label: string; hint: string; test: (t: string) => boolean }[] = [
  {
    label: 'YouTube/Vimeo',
    hint: 'link de vídeo → player embed',
    test: (t) => /youtu\.?be|vimeo\.com/i.test(t),
  },
  {
    label: 'Documento Google',
    hint: 'Docs/Sheets/Slides/Drive públicos → /preview',
    test: (t) =>
      /docs\.google\.com|sheets\.google\.com|slides\.google\.com|drive\.google\.com/i.test(t),
  },
  {
    label: 'Iframe colado',
    hint: 'extrai o src do <iframe>',
    test: (t) => /<iframe[\s>]/i.test(t),
  },
]

const EXAMPLE_JSON = `[
  {
    "title": "Bem-vindo à central",
    "text": "Este é o primeiro bloco da sua página."
  },
  {
    "title": "Passo a passo",
    "text": "1. Edite aqui\\n2. Salve e veja em /app/module/sua-chave",
    "image": "https://img.usecurling.com/p/800/450?q=teamwork",
    "actions": [{ "label": "Abrir guia", "url": "https://example.com" }]
  }
]`

export interface ContentModuleDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Quando definido, edita o conteúdo do módulo existente (reabre o importador). */
  module: MasterModuleWithContent | null
  onSaved: () => void
}

/**
 * Dialog de criação/edição de um MÓDULO-PÁGINA: importação de conteúdo via
 * EMBED (URL ou iframe), HTML+CSS ou JSON de página — 0152. O módulo criado
 * abre como página nativa em /app/module/:key (rota link gravada no banco).
 */
export function ContentModuleDialog({
  open,
  onOpenChange,
  module,
  onSaved,
}: ContentModuleDialogProps) {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [badge, setBadge] = useState('')
  const [category, setCategory] = useState<MasterModuleCategory>('sistema')
  const [contentType, setContentType] = useState<ContentTypeChoice>('embed')
  const [content, setContent] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setError(null)
    if (module) {
      setTitle(module.title)
      setDescription(module.description)
      setBadge(module.badge)
      setCategory(module.category)
      setContentType(
        module.content_type === 'html' || module.content_type === 'json'
          ? module.content_type
          : 'embed',
      )
      setContent(module.content || '')
    } else {
      setTitle('')
      setDescription('')
      setBadge('')
      setCategory('sistema')
      setContentType('embed')
      setContent('')
    }
  }, [open, module])

  /**
   * Em embed, normaliza o que foi colado ANTES de gravar: link cru de
   * YouTube/Vimeo/Drive/Docs vira URL de embed; <iframe> colado vira só o src.
   * HTML/JSON são gravados como estão (sanitização na renderização).
   */
  const normalizedContent = (): string => {
    if (contentType !== 'embed') return content.trim()
    return resolveEmbedSrc(content) || content.trim()
  }

  const validateContent = (): string | null => {
    const text = content.trim()
    if (!text) return 'Cole o conteúdo do módulo (URL de embed, HTML ou JSON).'
    if (contentType === 'json') {
      const parsed = parsePageDefinition(text)
      if (!parsed.page) return parsed.error || 'JSON inválido.'
    }
    if (contentType === 'embed' && !extractEmbedSrc(text)) {
      return 'Cole uma URL http(s) (YouTube, Vimeo, Drive, Docs…) ou um código <iframe src="...">.'
    }
    return null
  }

  const handleSubmit = async () => {
    if (!title.trim()) {
      setError('O nome da página/módulo é obrigatório.')
      return
    }
    const contentError = validateContent()
    if (contentError) {
      setError(contentError)
      return
    }
    setSaving(true)
    setError(null)
    try {
      const saved = await saveContentModule(
        {
          key: module?.key,
          title: title.trim(),
          description: description.trim(),
          badge: badge.trim(),
          category,
          content_type: contentType,
          content: normalizedContent(),
        },
        module?.id,
      )
      toast({
        title: module ? 'Página atualizada!' : 'Página criada!',
        description: `"${saved.title}" abre em ${saved.link}.`,
      })
      onOpenChange(false)
      onSaved()
    } catch (err: any) {
      setError(err?.message || 'Falha ao salvar a página no banco.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {module ? 'Editar página importada' : 'Criar página com conteúdo'}
          </DialogTitle>
          <DialogDescription>
            Cole o conteúdo e ele vira uma página NATIVA do app — aberta em{' '}
            <code className="text-[10px]">/app/module/…</code>. Nada de link externo.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="content-module-title">Nome da página *</Label>
              <Input
                id="content-module-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex.: Treinamento interno 2026"
                autoComplete="off"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="content-module-badge">Tag (badge)</Label>
              <Input
                id="content-module-badge"
                value={badge}
                onChange={(e) => setBadge(e.target.value)}
                placeholder="Ex.: Treinamento"
                autoComplete="off"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="content-module-description">Descrição</Label>
            <Textarea
              id="content-module-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="O que esta página mostra, em uma linha."
              rows={2}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Tipo de conteúdo *</Label>
              <Select
                value={contentType}
                onValueChange={(v) => setContentType(v as ContentTypeChoice)}
              >
                <SelectTrigger aria-label="Tipo de conteúdo da página">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CONTENT_TYPE_OPTIONS.map((opt) => (
                    <SelectItem key={opt} value={opt}>
                      {CONTENT_TYPE_LABELS[opt]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Categoria *</Label>
              <Select
                value={category}
                onValueChange={(v) => setCategory(v as MasterModuleCategory)}
              >
                <SelectTrigger aria-label="Categoria da página">
                  <SelectValue placeholder="Selecione a categoria" />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORY_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="content-module-content">
                {contentType === 'embed'
                  ? 'URL ou código de embed *'
                  : contentType === 'html'
                    ? 'HTML + CSS *'
                    : 'JSON da página *'}
              </Label>
              {contentType === 'json' && !module && (
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  className="h-auto p-0 text-xs"
                  onClick={() => setContent(EXAMPLE_JSON)}
                >
                  Usar exemplo
                </Button>
              )}
            </div>
            <Textarea
              id="content-module-content"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows={contentType === 'json' ? 10 : 7}
              spellCheck={false}
              className="font-mono text-xs"
              autoComplete="off"
              placeholder={
                contentType === 'embed'
                  ? 'https://www.youtube.com/embed/VIDEO_ID  ou  <iframe src="https://..." ...></iframe>'
                  : contentType === 'html'
                    ? '<div class="minha-pagina">\n  <h1 style="color:#7c3aed">Título</h1>\n  <p>Texto…</p>\n</div>'
                    : EXAMPLE_JSON
              }
              aria-label="Conteúdo a importar na página"
            />
            {contentType === 'embed' && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-muted-foreground">Detectado:</span>
                {(() => {
                  const active = EMBED_PRESETS.filter((p) => p.test(content))
                  return active.length > 0 ? (
                    active.map((preset) => (
                      <Badge
                        key={preset.label}
                        className="gap-1 bg-primary/10 text-primary border-primary/30 text-[10px] font-bold"
                        title={preset.hint}
                      >
                        {preset.label}
                      </Badge>
                    ))
                  ) : (
                    <Badge variant="outline" className="text-[10px] font-semibold">
                      Cole um link ou iframe acima
                    </Badge>
                  )
                })()}
              </div>
            )}
            <p className="text-xs text-muted-foreground">
              {contentType === 'embed' &&
                'Aceita URL de vídeo (YouTube/Vimeo), link de Docs/Sheets/Slides/Drive, URL de embed ou tag <iframe> colada. Convertido automaticamente e renderizado em sandbox.'}
              {contentType === 'html' &&
                'HTML/CSS colado é sanitizado: scripts e event handlers são removidos antes de renderizar.'}
              {contentType === 'json' &&
                'Blocos com title/text/image/actions são renderizados como componentes nativos (cards/seções).'}
            </p>
          </div>

          {error && (
            <div
              className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive"
              role="alert"
            >
              {error}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="button" onClick={handleSubmit} disabled={saving}>
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {module ? 'Salvar alterações' : 'Criar página'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
