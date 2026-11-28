import { useEffect, useState } from 'react'
import { Bell, Globe, Loader2 } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Switch } from '@/components/ui/switch'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { toast } from '@/hooks/use-toast'
import {
  getMasterModuleSettings,
  saveMasterModuleSettings,
  type MasterModuleSettings,
} from '@/services/master-module-usage'

interface MasterModuleNotifySettingsProps {
  /** Recarrega o toggle quando o painel reabre. */
  open?: boolean
}

/**
 * Configurações do Controle Global: notificações de acesso a módulo
 * (sino do master) e integração com analytics externa (GA4).
 */
export function MasterModuleNotifySettings({ open }: MasterModuleNotifySettingsProps) {
  const [settings, setSettings] = useState<MasterModuleSettings | null>(null)
  const [gaId, setGaId] = useState('')
  const [saving, setSaving] = useState(false)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    let active = true
    getMasterModuleSettings()
      .then((s) => {
        if (!active) return
        setSettings(s)
        setGaId(s.ga_measurement_id || '')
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
      toast({ title: 'Preferências salvas' })
    } catch (err) {
      toast({
        title: 'Erro ao salvar',
        description: 'Tente novamente em instantes.',
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm flex items-center gap-2">
          <Bell className="w-4 h-4 text-primary" /> Notificações & Analytics
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Toggle: notificação de acesso a módulo */}
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <Label htmlFor="module-access-notify" className="text-sm font-medium">
              Avisar sobre acessos a módulos
            </Label>
            <p className="text-[11px] text-muted-foreground">
              Quando alguém abrir um módulo, você recebe uma notificação no sino.
            </p>
          </div>
          {loaded ? (
            <Switch
              id="module-access-notify"
              checked={!!settings?.module_access_notify}
              onCheckedChange={(v) => persist({ module_access_notify: v })}
              disabled={saving}
              aria-label="Notificar acessos a módulos"
            />
          ) : (
            <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
          )}
        </div>

        {/* Integração analytics externa */}
        <div className="space-y-1.5 pt-2 border-t border-border">
          <div className="flex items-center gap-2 pt-2">
            <Globe className="w-3.5 h-3.5 text-muted-foreground" />
            <Label htmlFor="ga-measurement-id" className="text-sm font-medium">
              Google Analytics (GA4)
            </Label>
          </div>
          <p className="text-[11px] text-muted-foreground">
            Cole o Measurement ID (ex.: G-XXXXXXXXXX) para acompanhar o uso nos relatórios externos.
          </p>
          <div className="flex gap-2">
            <Input
              id="ga-measurement-id"
              value={gaId}
              onChange={(e) => setGaId(e.target.value)}
              placeholder="G-XXXXXXXXXX"
              className="h-8 text-xs"
            />
            <Button
              size="sm"
              variant="outline"
              onClick={() => persist({ ga_measurement_id: gaId.trim() })}
              disabled={saving}
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Salvar'}
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
