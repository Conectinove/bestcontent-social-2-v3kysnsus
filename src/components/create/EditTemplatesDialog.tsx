/**
 * Dialog de templates de edição (coleção edit_templates, migration 0208):
 * lista os templates do usuário + seeds em PT, aplica a estrutura sobre o
 * rascunho e salva o rascunho atual como novo template do usuário.
 */
import { useCallback, useEffect, useState } from 'react'
import { BookTemplate, Loader2, Save, Trash2 } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Badge } from '@/components/ui/badge'
import { useToast } from '@/hooks/use-toast'
import {
  applyEditTemplateToDraft,
  deleteEditTemplate,
  listMyEditTemplates,
  saveDraftAsEditTemplate,
  type EditTemplate,
  type EditTemplateType,
} from '@/services/edit-templates'

interface EditTemplatesDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Rascunho atual do editor (content/caption). */
  draft: { content: string; caption: string }
  /** Tipo sugerido pelo editor (feed/story/reels/…). */
  suggestedType?: string
  /** Chamado ao aplicar um template — recebe content/caption atualizados. */
  onApply: (next: { content: string; caption: string }) => void
}

export function EditTemplatesDialog({
  open,
  onOpenChange,
  draft,
  suggestedType = 'feed',
  onApply,
}: EditTemplatesDialogProps) {
  const { toast } = useToast()
  const [templates, setTemplates] = useState<EditTemplate[]>([])
  const [loading, setLoading] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [applyingId, setApplyingId] = useState<string | null>(null)
  const [saveName, setSaveName] = useState('')
  const [saveType, setSaveType] = useState<EditTemplateType | string>(suggestedType)
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const list = await listMyEditTemplates()
      setTemplates(list)
      setLoaded(true)
    } catch (err) {
      console.warn('[edit-templates] falha ao listar', err)
      toast({
        title: 'Não foi possível carregar os templates',
        description: 'Tente novamente em instantes.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    if (open && !loaded && !loading) load()
  }, [open, loaded, loading, load])

  const handleApply = async (tpl: EditTemplate) => {
    setApplyingId(tpl.id)
    try {
      const next = applyEditTemplateToDraft(tpl, draft)
      onApply(next)
      toast({
        title: 'Template aplicado!',
        description: `"${tpl.name}" estruturou a legenda do post (hashtags incluídas).`,
      })
      onOpenChange(false)
    } catch (err) {
      console.warn('[edit-templates] falha ao aplicar', err)
      toast({ title: 'Não foi possível aplicar o template', variant: 'destructive' })
    } finally {
      setApplyingId(null)
    }
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      const created = await saveDraftAsEditTemplate({
        name: saveName,
        type: saveType,
        structure: draft.caption || draft.content,
      })
      setTemplates((prev) => [created, ...prev])
      setSaveName('')
      toast({
        title: 'Template salvo!',
        description: `"${created.name}" já está disponível na sua biblioteca de templates.`,
      })
    } catch (err) {
      toast({
        title: 'Falha ao salvar template',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: string) => {
    setDeletingId(id)
    try {
      await deleteEditTemplate(id)
      setTemplates((prev) => prev.filter((t) => t.id !== id))
      toast({ title: 'Template removido.' })
    } catch (err) {
      toast({
        title: 'Falha ao remover template',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      })
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl max-h-[80dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <BookTemplate className="w-4 h-4 text-purple-600" />
            Templates de edição
          </DialogTitle>
          <DialogDescription>
            Aplique uma estrutura pronta de legenda ao rascunho (sem apagar o que já escreveu) ou
            salve a legenda atual como template seu.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="space-y-2 py-4">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-14 rounded-xl" />
            ))}
          </div>
        ) : templates.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4 text-center">
            Nenhum template ainda — salve a legenda atual como o primeiro.
          </p>
        ) : (
          <div className="space-y-2">
            {templates.map((tpl) => (
              <div
                key={tpl.id}
                className="flex items-start justify-between gap-2 p-3 rounded-xl border border-border/70 bg-muted/30"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-foreground flex items-center gap-1.5">
                    {tpl.name}
                    <Badge variant="secondary" className="text-[9px] px-1.5 py-0">
                      {tpl.type}
                    </Badge>
                  </p>
                  <p className="text-[11px] text-muted-foreground line-clamp-2 whitespace-pre-line mt-0.5">
                    {tpl.structure}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => handleApply(tpl)}
                    disabled={applyingId === tpl.id}
                    className="h-8 text-xs rounded-lg gap-1"
                  >
                    {applyingId === tpl.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : null}
                    Aplicar
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label={`Remover template ${tpl.name}`}
                    onClick={() => handleDelete(tpl.id)}
                    disabled={deletingId === tpl.id}
                    className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive"
                  >
                    {deletingId === tpl.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="space-y-2 pt-3 border-t border-border/60">
          <Label htmlFor="edit-template-name" className="text-xs font-semibold">
            Salvar legenda atual como template
          </Label>
          <div className="flex flex-col sm:flex-row gap-2">
            <Input
              id="edit-template-name"
              value={saveName}
              onChange={(e) => setSaveName(e.target.value)}
              placeholder="Nome do template (ex: Lançamento de produto)"
              autoComplete="off"
              className="text-xs"
            />
            <select
              aria-label="Tipo do template"
              value={saveType}
              onChange={(e) => setSaveType(e.target.value)}
              className="text-xs rounded-xl border border-border bg-background px-2 py-2"
            >
              {['feed', 'story', 'reels', 'carrossel', 'shorts'].map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <Button
              type="button"
              size="sm"
              onClick={handleSave}
              disabled={saving || !saveName.trim() || !(draft.caption || draft.content).trim()}
              className="h-9 text-xs rounded-xl gap-1.5 shrink-0"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              Salvar
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
