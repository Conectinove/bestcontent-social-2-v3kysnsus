// Edição de UMA seção da landing: textos, imagem, itens, cores, ordem (drag+setas)
// e painel de estilo avançado (tipografia/espaçamento/alinhamento).
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { ChevronDown, ChevronUp, GripVertical, ImagePlus, Settings2, Trash2, X } from 'lucide-react'
import type { LandingSection } from '@/services/landing-pages'
import { SectionStylePanel } from './SectionStylePanel'
import type { SectionStyle } from './section-style'

interface Props {
  section: LandingSection
  index: number
  total: number
  dragHandleProps?: React.HTMLAttributes<HTMLButtonElement> & { draggable?: boolean }
  isDragging?: boolean
  onChange: (s: LandingSection) => void
  onMove: (dir: -1 | 1) => void
  onRemove: () => void
}

const TYPE_LABELS: Record<string, string> = {
  hero: 'Herói (topo)',
  benefits: 'Benefícios',
  'social-proof': 'Prova social',
  testimonials: 'Depoimentos',
  faq: 'FAQ',
  cta: 'Chamada final (CTA)',
  'capture-form': 'Formulário de captura',
}

export function LandingSectionEditor({
  section,
  index,
  total,
  dragHandleProps,
  isDragging,
  onChange,
  onMove,
  onRemove,
}: Props) {
  const [imageError, setImageError] = useState('')
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const isItems =
    section.type === 'benefits' || section.type === 'testimonials' || section.type === 'faq'
  const isStats = section.type === 'social-proof'
  const showCta =
    section.type === 'hero' || section.type === 'cta' || section.type === 'capture-form'

  const patch = (p: Partial<LandingSection>) => onChange({ ...section, ...p })
  const patchStyle = (st: SectionStyle) => patch({ style: st })

  const patchItem = (i: number, p: Partial<{ title: string; text: string }>) => {
    const items = [...(section.items || [])]
    items[i] = { ...items[i], ...p }
    patch({ items })
  }

  const patchStat = (i: number, p: Partial<{ label: string; value: string }>) => {
    const stats = [...(section.stats || [])]
    stats[i] = { ...stats[i], ...p }
    patch({ stats })
  }

  return (
    <div
      className={`rounded-xl border bg-card p-4 ${
        isDragging ? 'opacity-60 ring-2 ring-primary/40' : ''
      }`}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <button
            type="button"
            aria-label={`Arrastar para reordenar a seção ${index + 1}`}
            className="cursor-grab rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-40"
            disabled={total < 2}
            {...dragHandleProps}
          >
            <GripVertical className="h-4 w-4" aria-hidden />
          </button>
          <span className="truncate text-sm font-semibold">
            {index + 1}. {TYPE_LABELS[section.type] || section.type}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => onMove(-1)}
            disabled={index === 0}
            aria-label="Mover seção para cima"
          >
            <ChevronUp className="h-4 w-4" aria-hidden />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => onMove(1)}
            disabled={index === total - 1}
            aria-label="Mover seção para baixo"
          >
            <ChevronDown className="h-4 w-4" aria-hidden />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onRemove}
            aria-label="Remover seção"
            className="text-destructive hover:text-destructive"
          >
            <Trash2 className="h-4 w-4" aria-hidden />
          </Button>
        </div>
      </div>

      <div className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor={`sec-${index}-heading`}>Título</Label>
          <Input
            id={`sec-${index}-heading`}
            value={section.heading}
            onChange={(e) => patch({ heading: e.target.value })}
            maxLength={200}
          />
        </div>

        {(section.type === 'hero' || section.type === 'cta' || section.type === 'capture-form') && (
          <div className="space-y-1.5">
            <Label htmlFor={`sec-${index}-sub`}>Subtítulo</Label>
            <Textarea
              id={`sec-${index}-sub`}
              value={section.subheading || ''}
              onChange={(e) => patch({ subheading: e.target.value })}
              rows={2}
            />
          </div>
        )}

        {section.type === 'hero' && (
          <div className="space-y-1.5">
            <Label htmlFor={`sec-${index}-img`}>Imagem (URL)</Label>
            <div className="flex gap-2">
              <Input
                id={`sec-${index}-img`}
                type="url"
                value={section.image || ''}
                onChange={(e) => {
                  setImageError('')
                  patch({ image: e.target.value })
                }}
                placeholder="https://…"
              />
              {section.image && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => patch({ image: '' })}
                  aria-label="Remover imagem"
                >
                  <X className="h-4 w-4" aria-hidden />
                </Button>
              )}
            </div>
            {imageError && <p className="text-sm text-destructive">{imageError}</p>}
            {section.image ? (
              <img
                src={section.image}
                alt="Pré-visualização da imagem da seção"
                className="mt-2 h-28 w-full rounded-lg object-cover"
                onError={() =>
                  setImageError('Não foi possível carregar essa imagem — confira a URL.')
                }
              />
            ) : (
              <div className="mt-2 flex h-28 w-full items-center justify-center rounded-lg border border-dashed text-muted-foreground">
                <ImagePlus className="mr-2 h-4 w-4" aria-hidden />
                <span className="text-xs">Sem imagem — cole uma URL acima</span>
              </div>
            )}
          </div>
        )}

        {isItems &&
          (section.items || []).map((it, i) => (
            <div key={i} className="space-y-2 rounded-lg border p-3">
              <Input
                value={it.title}
                onChange={(e) => patchItem(i, { title: e.target.value })}
                placeholder={section.type === 'testimonials' ? 'Nome da pessoa' : 'Título do item'}
                aria-label={`Item ${i + 1}: título`}
              />
              <Textarea
                value={it.text}
                onChange={(e) => patchItem(i, { text: e.target.value })}
                placeholder={section.type === 'testimonials' ? 'Depoimento' : 'Descrição'}
                rows={2}
                aria-label={`Item ${i + 1}: texto`}
              />
            </div>
          ))}

        {isStats &&
          (section.stats || []).map((st, i) => (
            <div key={i} className="flex gap-2">
              <Input
                value={st.value}
                onChange={(e) => patchStat(i, { value: e.target.value })}
                placeholder="Número (ex: +120%)"
                className="w-32"
                aria-label={`Métrica ${i + 1}: valor`}
              />
              <Input
                value={st.label}
                onChange={(e) => patchStat(i, { label: e.target.value })}
                placeholder="O que essa métrica mostra"
                aria-label={`Métrica ${i + 1}: descrição`}
              />
            </div>
          ))}

        {showCta && (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={`sec-${index}-cta`}>Texto do botão</Label>
              <Input
                id={`sec-${index}-cta`}
                value={section.ctaLabel || ''}
                onChange={(e) => patch({ ctaLabel: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`sec-${index}-ctaurl`}>Link do botão</Label>
              <Input
                id={`sec-${index}-ctaurl`}
                type="url"
                value={section.ctaUrl || ''}
                onChange={(e) => patch({ ctaUrl: e.target.value })}
                placeholder="https://…"
              />
            </div>
          </div>
        )}

        <Collapsible open={advancedOpen} onOpenChange={setAdvancedOpen}>
          <CollapsibleTrigger asChild>
            <Button type="button" variant="outline" size="sm" className="w-full">
              <Settings2 className="mr-2 h-4 w-4" aria-hidden />
              {advancedOpen ? 'Ocultar ajustes avançados' : 'Ajustes avançados da seção'}
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="pt-3">
            <SectionStylePanel
              style={section.style || {}}
              onChange={patchStyle}
              idBase={`sec-${index}`}
            />
          </CollapsibleContent>
        </Collapsible>
      </div>
    </div>
  )
}

export { TYPE_LABELS }
