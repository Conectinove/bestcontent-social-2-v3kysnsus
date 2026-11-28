// Painel de edição avançada de UMA seção: tipografia, espaçamento, cor e alinhamento.
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Slider } from '@/components/ui/slider'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { SectionStyle } from './section-style'

interface Props {
  style: SectionStyle
  onChange: (s: SectionStyle) => void
  /** id base para htmlFor dos inputs */
  idBase: string
}

const FONT_SIZES: { value: NonNullable<SectionStyle['fontSize']>; label: string }[] = [
  { value: 'sm', label: 'P' },
  { value: 'md', label: 'M' },
  { value: 'lg', label: 'G' },
  { value: 'xl', label: 'GG' },
]

const FONT_WEIGHTS: { value: NonNullable<SectionStyle['fontWeight']>; label: string }[] = [
  { value: 'normal', label: 'Normal' },
  { value: 'semibold', label: 'Semi' },
  { value: 'bold', label: 'Negrito' },
  { value: 'extrabold', label: 'Extra' },
]

const ALIGNS: { value: NonNullable<SectionStyle['align']>; label: string }[] = [
  { value: 'left', label: 'Esquerda' },
  { value: 'center', label: 'Centro' },
]

const CHIP =
  'rounded-md border px-3 py-1 text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

export function SectionStylePanel({ style, onChange, idBase }: Props) {
  const set = (p: Partial<SectionStyle>) => onChange({ ...style, ...p })
  const hasBg = Boolean(style.bgColor)
  const hasText = Boolean(style.textColor)

  return (
    <div className="space-y-4 rounded-lg border bg-muted/30 p-3">
      <div>
        <Label>Tamanho do título</Label>
        <div className="mt-1.5 flex gap-1.5" role="group" aria-label="Tamanho do título">
          {FONT_SIZES.map((f) => (
            <button
              key={f.value}
              type="button"
              aria-pressed={style.fontSize === f.value}
              onClick={() => set({ fontSize: f.value })}
              className={`${CHIP} ${
                style.fontSize === f.value
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'bg-background hover:bg-muted'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <Label>Peso da fonte</Label>
        <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label="Peso da fonte">
          {FONT_WEIGHTS.map((w) => (
            <button
              key={w.value}
              type="button"
              aria-pressed={style.fontWeight === w.value}
              onClick={() => set({ fontWeight: w.value })}
              className={`${CHIP} ${
                style.fontWeight === w.value
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'bg-background hover:bg-muted'
              }`}
            >
              {w.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between">
          <Label htmlFor={`${idBase}-py`}>Espaçamento vertical</Label>
          <span className="text-xs tabular-nums text-muted-foreground">
            {style.paddingY ?? 56}px
          </span>
        </div>
        <Slider
          id={`${idBase}-py`}
          value={[style.paddingY ?? 56]}
          min={0}
          max={160}
          step={4}
          onValueChange={(v) => set({ paddingY: Array.isArray(v) ? v[0] : v })}
          className="mt-2"
          aria-label="Espaçamento vertical da seção"
        />
      </div>

      <div>
        <Label>Alinhamento</Label>
        <div className="mt-1.5 flex gap-1.5" role="group" aria-label="Alinhamento da seção">
          {ALIGNS.map((a) => (
            <button
              key={a.value}
              type="button"
              aria-pressed={style.align === a.value}
              onClick={() => set({ align: a.value })}
              className={`${CHIP} ${
                style.align === a.value
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'bg-background hover:bg-muted'
              }`}
            >
              {a.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-md border p-2">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor={`${idBase}-bg`} className="shrink-0">
              Cor de fundo
            </Label>
            <div className="flex items-center gap-1.5">
              <Input
                id={`${idBase}-bg`}
                type="color"
                value={style.bgColor || '#ffffff'}
                onChange={(e) => set({ bgColor: e.target.value })}
                className="h-8 w-10 cursor-pointer p-0.5"
                aria-label="Escolher cor de fundo da seção"
              />
              <Switch
                checked={hasBg}
                aria-label="Cor de fundo própria da seção"
                onCheckedChange={(on) =>
                  set({ bgColor: on ? style.bgColor || '#ffffff' : undefined })
                }
              />
            </div>
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {hasBg ? `Fundo personalizado ${style.bgColor}` : 'Padrão do tema'}
          </p>
        </div>

        <div className="rounded-md border p-2">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor={`${idBase}-tx`} className="shrink-0">
              Cor do texto
            </Label>
            <div className="flex items-center gap-1.5">
              <Input
                id={`${idBase}-tx`}
                type="color"
                value={style.textColor || '#000000'}
                onChange={(e) => set({ textColor: e.target.value })}
                className="h-8 w-10 cursor-pointer p-0.5"
                aria-label="Escolher cor do texto da seção"
              />
              <Switch
                checked={hasText}
                aria-label="Cor de texto própria da seção"
                onCheckedChange={(on) =>
                  set({ textColor: on ? style.textColor || '#000000' : undefined })
                }
              />
            </div>
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {hasText ? `Texto personalizado ${style.textColor}` : 'Padrão do tema'}
          </p>
        </div>
      </div>

      <div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 px-2 text-xs text-muted-foreground"
          onClick={() => onChange({})}
        >
          Redefinir estilo da seção
        </Button>
      </div>
    </div>
  )
}
