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
  MasterModule,
  MasterModuleCategory,
  MasterModuleInput,
  createMasterModule,
  deleteMasterModule,
  importMasterModules,
  updateMasterModule,
} from '@/services/master-modules'

const CATEGORY_OPTIONS: { value: MasterModuleCategory; label: string }[] = [
  { value: 'criacao', label: 'Estúdio & Criação com IA' },
  { value: 'negocio', label: 'Gestão, Vendas & Clientes' },
  { value: 'engajamento', label: 'Comunidade & Aprendizado' },
  { value: 'sistema', label: 'Sistema & Comunicação' },
]

export interface ModuleFormValues {
  title: string
  description: string
  badge: string
  link: string
  category: MasterModuleCategory
}

const EMPTY_FORM: ModuleFormValues = {
  title: '',
  description: '',
  badge: '',
  link: '',
  category: 'sistema',
}

/** Dialog de criar/refinar um módulo do catálogo. */
export function ModuleFormDialog({
  open,
  onOpenChange,
  module,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Quando definido, o dialog edita (refina); quando null, cria. */
  module: MasterModule | null
  onSaved: () => void
}) {
  const [form, setForm] = useState<ModuleFormValues>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setError(null)
      setForm(
        module
          ? {
              title: module.title,
              description: module.description,
              badge: module.badge,
              link: module.link,
              category: module.category,
            }
          : EMPTY_FORM,
      )
    }
  }, [open, module])

  const handleSubmit = async () => {
    if (!form.title.trim()) {
      setError('O nome do módulo é obrigatório.')
      return
    }
    setSaving(true)
    setError(null)
    try {
      const payload: MasterModuleInput = {
        title: form.title.trim(),
        description: form.description.trim(),
        badge: form.badge.trim(),
        link: form.link.trim(),
        category: form.category,
      }
      if (module) {
        await updateMasterModule(module.id, payload)
        toast({
          title: 'Módulo atualizado!',
          description: `"${payload.title}" foi refinado e salvo no banco.`,
        })
      } else {
        await createMasterModule(payload)
        toast({
          title: 'Módulo criado!',
          description: `"${payload.title}" já aparece no controle global.`,
        })
      }
      onOpenChange(false)
      onSaved()
    } catch (err: any) {
      setError(err?.message || 'Falha ao salvar o módulo no banco.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{module ? 'Refinar módulo' : 'Criar módulo'}</DialogTitle>
          <DialogDescription>
            {module
              ? 'Edite nome, descrição, categoria, tag e rota do módulo.'
              : 'Um novo módulo do controle global, persistido no banco como os demais.'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="module-title">Nome do módulo *</Label>
            <Input
              id="module-title"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="Ex.: Central de Relatórios Semanais"
              autoComplete="off"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="module-description">Descrição</Label>
            <Textarea
              id="module-description"
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="O que este módulo faz, em uma linha."
              rows={2}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="module-badge">Tag (badge)</Label>
              <Input
                id="module-badge"
                value={form.badge}
                onChange={(e) => setForm((f) => ({ ...f, badge: e.target.value }))}
                placeholder="Ex.: Métricas"
                autoComplete="off"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Categoria *</Label>
              <Select
                value={form.category}
                onValueChange={(v) =>
                  setForm((f) => ({ ...f, category: v as MasterModuleCategory }))
                }
              >
                <SelectTrigger aria-label="Categoria do módulo">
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
            <Label htmlFor="module-link">Rota "Abrir módulo"</Label>
            <Input
              id="module-link"
              value={form.link}
              onChange={(e) => setForm((f) => ({ ...f, link: e.target.value }))}
              placeholder="/app/relatorios (vazio = sem botão Abrir módulo)"
              autoComplete="off"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive flex items-start justify-between gap-2">
              <span>{error}</span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-6 px-2 text-xs text-destructive hover:text-destructive"
                onClick={handleSubmit}
              >
                Tentar novamente
              </Button>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="button" onClick={handleSubmit} disabled={saving}>
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {module ? 'Salvar alterações' : 'Criar módulo'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Dialog de importação em massa (JSON ou lista texto "nome | categoria | tag | rota"). */
export function ModuleImportDialog({
  open,
  onOpenChange,
  existing,
  onImported,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  existing: MasterModule[]
  onImported: () => void
}) {
  const [raw, setRaw] = useState('')
  const [importing, setImporting] = useState(false)
  const [errors, setErrors] = useState<string[]>([])

  useEffect(() => {
    if (open) {
      setRaw('')
      setErrors([])
    }
  }, [open])

  const handleImport = async () => {
    setImporting(true)
    setErrors([])
    try {
      const result = await importMasterModules(raw, existing)
      setErrors(result.errors)
      if (result.imported > 0) {
        toast({
          title: `${result.imported} ${result.imported === 1 ? 'módulo importado' : 'módulos importados'}!`,
          description:
            result.errors.length > 0
              ? 'Alguns itens foram ignorados — confira os avisos.'
              : 'Todos os itens colados viraram módulos no banco.',
        })
        onOpenChange(false)
        onImported()
      } else if (result.errors.length === 0) {
        setErrors(['Nada para importar: todos os itens já existem.'])
      }
    } catch (err: any) {
      setErrors([err?.message || 'Falha na importação.'])
    } finally {
      setImporting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Importar módulos</DialogTitle>
          <DialogDescription>
            Cole JSON (array com title/category/badge/link) ou uma lista, um módulo por linha no
            formato <code className="text-[10px]">nome | categoria | tag | rota</code>. Categorias
            aceitas: criacao, negocio, engajamento, sistema.
          </DialogDescription>
        </DialogHeader>

        <Textarea
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
          rows={8}
          placeholder={`Relatórios Semanais | negocio | Métricas | /app/relatorios\nSuporte & Atendimento | sistema`}
          aria-label="Conteúdo a importar"
        />

        {errors.length > 0 && (
          <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive space-y-1 max-h-32 overflow-y-auto">
            {errors.map((e, i) => (
              <p key={i}>{e}</p>
            ))}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-6 px-2 text-xs text-destructive hover:text-destructive"
              onClick={handleImport}
            >
              Tentar novamente
            </Button>
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="button" onClick={handleImport} disabled={importing || !raw.trim()}>
            {importing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Importar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Dialog de confirmação de exclusão de módulo. */
export function ModuleDeleteDialog({
  module,
  onDeleted,
  onOpenChange,
}: {
  /** MasterModule OU MasterModuleWithContent — só id/title são usados aqui. */
  module: { id: string; title: string } | null
  onDeleted: () => void
  onOpenChange: (open: boolean) => void
}) {
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (module) setError(null)
  }, [module])

  const handleDelete = async () => {
    if (!module) return
    setDeleting(true)
    setError(null)
    try {
      await deleteMasterModule(module.id)
      toast({
        title: 'Módulo excluído',
        description: `"${module.title}" foi removido do catálogo.`,
      })
      onOpenChange(false)
      onDeleted()
    } catch (err: any) {
      setError(err?.message || 'Falha ao excluir o módulo.')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <Dialog open={Boolean(module)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Excluir módulo</DialogTitle>
          <DialogDescription>
            {module
              ? `"${module.title}" será removido do catálogo do controle global. Essa ação não pode ser desfeita.`
              : ''}
          </DialogDescription>
        </DialogHeader>

        {error && (
          <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive flex items-start justify-between gap-2">
            <span>{error}</span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-6 px-2 text-xs text-destructive hover:text-destructive"
              onClick={handleDelete}
            >
              Tentar novamente
            </Button>
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="button" variant="destructive" onClick={handleDelete} disabled={deleting}>
            {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Excluir
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
