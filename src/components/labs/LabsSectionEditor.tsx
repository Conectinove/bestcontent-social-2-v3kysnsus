import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Loader2, Plus, Trash2, ArrowUp, ArrowDown } from 'lucide-react'
import type { LabsSectionOverride } from '@/services/labs-editorial'

const SECTION_LABELS: Record<string, string> = {
  hero: 'Hero (topo)',
  laboratorio: 'Laboratório & Toggles',
  destaques: 'Esta Semana nos Labs',
  artigos: 'Artigos & Ensaios',
  brandkit: 'Brand Kit Oficial',
  seo: 'SEO Social',
  footer: 'Rodapé',
}

const ITEM_FIELDS = ['title', 'subtitle', 'image', 'url'] as const

type Item = Record<string, string>

interface LabsSectionEditorProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  sectionKey: string
  section: LabsSectionOverride
  saving: boolean
  onChange: (patch: Partial<LabsSectionOverride>) => void
  onSave: () => void
}

export function LabsSectionEditor({
  open,
  onOpenChange,
  sectionKey,
  section,
  saving,
  onChange,
  onSave,
}: LabsSectionEditorProps) {
  const [items, setItems] = useState<Item[]>([])

  useEffect(() => {
    setItems(Array.isArray(section.items) ? section.items.map((i) => ({ ...i })) : [])
  }, [section, open])

  const pushItem = () =>
    setItems((prev) => [...prev, { title: '', subtitle: '', image: '', url: '' }])

  const removeItem = (idx: number) => setItems((prev) => prev.filter((_, i) => i !== idx))

  const moveItem = (idx: number, dir: -1 | 1) =>
    setItems((prev) => {
      const next = [...prev]
      const target = idx + dir
      if (target < 0 || target >= next.length) return prev
      const tmp = next[idx]
      next[idx] = next[target]
      next[target] = tmp
      return next
    })

  const applyItems = () => {
    const cleaned = items
      .map((i) => {
        const out: Item = {}
        for (const f of ITEM_FIELDS) {
          const v = (i[f] ?? '').toString().trim()
          if (v) out[f] = v
        }
        return out
      })
      .filter((i) => Object.keys(i).length > 0)
    onChange({ items: cleaned })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Editar seção: {SECTION_LABELS[sectionKey] ?? sectionKey}</DialogTitle>
          <DialogDescription>
            As alterações entram em vigor ao salvar. A leitura é pública e a escrita é restrita a
            administradores.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="flex items-center justify-between rounded-lg border p-3">
            <div>
              <Label htmlFor="labs-section-visible">Seção visível</Label>
              <p className="text-muted-foreground text-xs">
                Desative para ocultar a seção da página.
              </p>
            </div>
            <Switch
              id="labs-section-visible"
              checked={section.visible !== false}
              onCheckedChange={(v) => onChange({ visible: v })}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="labs-section-title">Título</Label>
            <Input
              id="labs-section-title"
              value={section.title ?? ''}
              onChange={(e) => onChange({ title: e.target.value })}
              maxLength={5000}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="labs-section-subtitle">Subtítulo</Label>
            <Input
              id="labs-section-subtitle"
              value={section.subtitle ?? ''}
              onChange={(e) => onChange({ subtitle: e.target.value })}
              maxLength={5000}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="labs-section-image">Imagem (URL)</Label>
            <Input
              id="labs-section-image"
              type="url"
              value={section.image ?? ''}
              onChange={(e) => onChange({ image: e.target.value })}
              placeholder="https://..."
              maxLength={5000}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="labs-section-description">Descrição</Label>
            <Textarea
              id="labs-section-description"
              rows={3}
              value={section.description ?? ''}
              onChange={(e) => onChange({ description: e.target.value })}
              maxLength={5000}
            />
          </div>

          {section.items !== undefined && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label>Itens ({items.length})</Label>
                <Button type="button" variant="outline" size="sm" onClick={pushItem}>
                  <Plus className="mr-1 h-4 w-4" /> Adicionar item
                </Button>
              </div>
              {items.length === 0 && (
                <p className="text-muted-foreground text-sm">Nenhum item definido.</p>
              )}
              {items.map((item, idx) => (
                <div key={idx} className="space-y-2 rounded-lg border p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground text-xs">Item {idx + 1}</span>
                    <div className="flex gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Mover item para cima"
                        onClick={() => moveItem(idx, -1)}
                        disabled={idx === 0}
                      >
                        <ArrowUp className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Mover item para baixo"
                        onClick={() => moveItem(idx, 1)}
                        disabled={idx === items.length - 1}
                      >
                        <ArrowDown className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Remover item"
                        onClick={() => removeItem(idx)}
                      >
                        <Trash2 className="text-destructive h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                  {ITEM_FIELDS.map((f) => (
                    <div key={f} className="space-y-1">
                      <Label htmlFor={`labs-item-${idx}-${f}`} className="text-xs capitalize">
                        {f === 'image' ? 'Imagem (URL)' : f}
                      </Label>
                      <Input
                        id={`labs-item-${idx}-${f}`}
                        value={item[f] ?? ''}
                        type={f === 'image' ? 'url' : 'text'}
                        inputMode={f === 'image' ? 'url' : 'text'}
                        onChange={(e) => {
                          setItems((prev) =>
                            prev.map((it, i) => (i === idx ? { ...it, [f]: e.target.value } : it)),
                          )
                        }}
                      />
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancelar
          </Button>
          <Button
            onClick={() => {
              applyItems()
              onSave()
            }}
            disabled={saving}
          >
            {saving && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export { SECTION_LABELS }
