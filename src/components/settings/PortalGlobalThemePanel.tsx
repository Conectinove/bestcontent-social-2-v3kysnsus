import { useEffect, useState } from 'react'
import { Loader2, Save, Palette } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toast } from '@/hooks/use-toast'
import {
  getPortalGlobalTheme,
  savePortalGlobalTheme,
  type PortalGlobalTheme,
} from '@/services/brand-portals'

interface PortalGlobalThemePanelProps {
  /** Id do portal (brand_portals) — sem ele o painel não aparece. */
  portalId?: string | null
}

const THEME_PRESETS: { label: string; fontFamily: string; accent: string }[] = [
  { label: 'Clássica', fontFamily: 'Georgia, serif', accent: '#7C3AED' },
  { label: 'Moderna', fontFamily: 'Inter, system-ui, sans-serif', accent: '#2563EB' },
  { label: 'Neutra', fontFamily: 'system-ui, sans-serif', accent: '#0F766E' },
  { label: 'Cordial', fontFamily: '"Trebuchet MS", sans-serif', accent: '#DB2777' },
]

/** Painel "Tema global do portal": fonte + cores padrão para todas as páginas
 * públicas. O estilo do bloco (SectionStyle) vence onde estiver definido. */
export function PortalGlobalThemePanel({ portalId }: PortalGlobalThemePanelProps) {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [fontFamily, setFontFamily] = useState('')
  const [accentColor, setAccentColor] = useState('')
  const [bgColor, setBgColor] = useState('')
  const [textColor, setTextColor] = useState('')

  useEffect(() => {
    if (!portalId) return
    let alive = true
    setLoading(true)
    getPortalGlobalTheme(portalId)
      .then((theme: PortalGlobalTheme) => {
        if (!alive) return
        setFontFamily(theme.fontFamily || '')
        setAccentColor(theme.accentColor || '')
        setBgColor(theme.bgColor || '')
        setTextColor(theme.textColor || '')
      })
      .catch(() => {
        /* painel fica editável em branco — salvar cria o json */
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [portalId])

  if (!portalId) return null

  const handleSave = async () => {
    setSaving(true)
    try {
      const saved = await savePortalGlobalTheme(portalId, {
        fontFamily: fontFamily.trim(),
        accentColor: accentColor.trim(),
        bgColor: bgColor.trim(),
        textColor: textColor.trim(),
      })
      setFontFamily(saved.fontFamily || '')
      setAccentColor(saved.accentColor || '')
      setBgColor(saved.bgColor || '')
      setTextColor(saved.textColor || '')
      toast({
        title: 'Tema global salvo',
        description: 'Páginas sem estilo próprio passam a usar fonte e cores.',
      })
    } catch (err) {
      toast({
        title: 'Erro ao salvar tema global',
        description: err instanceof Error ? err.message : 'Tente novamente.',
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="rounded-xl border border-border/70 bg-muted/30 p-3 space-y-2.5">
      <p className="text-sm font-bold flex items-center gap-1.5">
        <Palette className="w-4 h-4 text-primary" />
        Tema global do portal
      </p>
      <p className="text-[11px] text-muted-foreground">
        Fonte e cores padrão do portal público. O estilo definido num bloco individual vence o tema
        global.
      </p>
      {loading ? (
        <div className="flex items-center justify-center py-2">
          <Loader2 className="w-4 h-4 animate-spin text-primary" />
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="space-y-1">
            <Label htmlFor="global-theme-font" className="text-xs font-semibold">
              Fonte dos textos
            </Label>
            <select
              id="global-theme-font"
              value={fontFamily}
              onChange={(e) => setFontFamily(e.target.value)}
              className="w-full h-8 rounded-md border bg-background px-2 text-sm"
            >
              <option value="">Padrão do sistema</option>
              {THEME_PRESETS.map((p) => (
                <option key={p.label} value={p.fontFamily}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div className="space-y-1">
              <Label htmlFor="global-theme-accent" className="text-xs font-semibold">
                Accent
              </Label>
              <Input
                id="global-theme-accent"
                type="color"
                value={accentColor || '#7C3AED'}
                onChange={(e) => setAccentColor(e.target.value)}
                className="h-8 p-1"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="global-theme-bg" className="text-xs font-semibold">
                Fundo
              </Label>
              <Input
                id="global-theme-bg"
                type="color"
                value={bgColor || '#FFFFFF'}
                onChange={(e) => setBgColor(e.target.value)}
                className="h-8 p-1"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="global-theme-text" className="text-xs font-semibold">
                Texto
              </Label>
              <Input
                id="global-theme-text"
                type="color"
                value={textColor || '#111111'}
                onChange={(e) => setTextColor(e.target.value)}
                className="h-8 p-1"
              />
            </div>
          </div>
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] text-muted-foreground">
              Deixe em branco usando “Padrão do sistema” para não mudar a fonte.
            </p>
            <Button size="sm" className="text-xs gap-1" onClick={handleSave} disabled={saving}>
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              Salvar tema
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
