import { useEffect, useState } from 'react'
import { Bell, Globe, Loader2, Trash2 } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Switch } from '@/components/ui/switch'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { toast } from '@/hooks/use-toast'
import {
  EXTERNAL_ANALYTICS_TOOLS,
  getMasterModuleSettings,
  loadExternalAnalytics,
  saveMasterModuleSettings,
  type MasterModuleSettings,
} from '@/services/master-module-usage'

interface MasterModuleNotifySettingsProps {
  /** Recarrega os toggles quando o painel reabre. */
  open?: boolean
}

/**
 * Configurações do Controle Global: notificações (acesso, alteração de módulo
 * e alteração de plano — sino do master) e integração com analytics externas
 * por ID, sem OAuth (GA4, Meta Pixel, GTM e Hotjar).
 */
export function MasterModuleNotifySettings({ open }: MasterModuleNotifySettingsProps) {
  const [settings, setSettings] = useState<MasterModuleSettings | null>(null)
  const [analyticsIds, setAnalyticsIds] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    let active = true
    getMasterModuleSettings()
      .then((s) => {
        if (!active) return
        setSettings(s)
        setAnalyticsIds({
          ga_measurement_id: s.ga_measurement_id || '',
          meta_pixel_id: s.meta_pixel_id || '',
          gtm_container_id: s.gtm_container_id || '',
          hotjar_site_id: s.hotjar_site_id || '',
        })
        setLoaded(true)
      })
      .catch(() => active && setLoaded(true))
    return () => {
      active = false
    }
  }, [open])

  const persist = async (patch: Partial<MasterModuleSettings>) => {
    setSaving(true)
    try {
      const saved = await saveMasterModuleSettings(patch)
      setSettings(saved)
      // Aplica na hora os snippets externos (ex.: GA4 recém-configurado).
      loadExternalAnalytics(saved)
      toast({ title: 'Preferências salvas' })
    } catch {
      toast({
        title: 'Erro ao salvar',
        description: 'Tente novamente em instantes.',
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  const toggles = [
    {
      field: 'module_access_notify' as const,
      id: 'module-access-notify',
      label: 'Avisar sobre acessos a módulos',
      hint: 'Quando alguém abrir um módulo, você recebe uma notificação no sino.',
      fallback: false,
    },
    {
      field: 'module_change_notify' as const,
      id: 'module-change-notify',
      label: 'Avisar sobre alterações de módulos',
      hint: 'Módulo criado, atualizado ou excluído do catálogo — notificação no sino.',
      fallback: true,
    },
    {
      field: 'plan_change_notify' as const,
      id: 'plan-change-notify',
      label: 'Avisar sobre alterações de plano',
      hint: 'Quando um plano for aplicado ou alterado, você recebe uma notificação.',
      fallback: true,
    },
  ]

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm flex items-center gap-2">
          <Bell className="w-4 h-4 text-primary" /> Notificações & Analytics
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Toggles de notificação (sino do master) */}
        {toggles.map((t) => (
          <div key={t.field} className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <Label htmlFor={t.id} className="text-sm font-medium">
                {t.label}
              </Label>
              <p className="text-[11px] text-muted-foreground">{t.hint}</p>
            </div>
            {loaded ? (
              <Switch
                id={t.id}
                checked={t.fallback ? settings?.[t.field] !== false : !!settings?.[t.field]}
                onCheckedChange={(v) => persist({ [t.field]: v })}
                disabled={saving}
                aria-label={t.label}
              />
            ) : (
              <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
            )}
          </div>
        ))}

        {/* Analytics externas por ID (sem OAuth) */}
        <div className="space-y-3 pt-2 border-t border-border">
          <div className="flex items-center gap-2 pt-2">
            <Globe className="w-3.5 h-3.5 text-muted-foreground" />
            <p className="text-sm font-medium">Ferramentas de analytics externas</p>
          </div>
          <p className="text-[11px] text-muted-foreground">
            Cole o ID da ferramenta para integrar o rastreamento no app (sem login externo). Os IDs
            ficam salvos nas configurações do Controle Global.
          </p>
          {EXTERNAL_ANALYTICS_TOOLS.map((tool) => (
            <div key={tool.key} className="space-y-1">
              <Label htmlFor={`analytics-${tool.key}`} className="text-xs font-medium">
                {tool.label}
              </Label>
              <div className="flex gap-2">
                <Input
                  id={`analytics-${tool.key}`}
                  value={analyticsIds[tool.key] ?? ''}
                  onChange={(e) =>
                    setAnalyticsIds((prev) => ({ ...prev, [tool.key]: e.target.value }))
                  }
                  placeholder={tool.placeholder}
                  className="h-8 text-xs"
                />
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => persist({ [tool.key]: (analyticsIds[tool.key] || '').trim() })}
                  disabled={saving}
                >
                  {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Salvar'}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setAnalyticsIds((prev) => ({ ...prev, [tool.key]: '' }))
                    void persist({ [tool.key]: '' })
                  }}
                  disabled={saving || !(analyticsIds[tool.key] || '').trim()}
                  aria-label={`Remover ${tool.label}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
              <p className="text-[10px] text-muted-foreground">{tool.hint}</p>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
