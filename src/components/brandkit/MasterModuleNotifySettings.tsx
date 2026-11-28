import { useEffect, useState } from 'react'
import { Bell, Check, FileText, Globe, Loader2, Mail, Plus, Trash2, X } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Switch } from '@/components/ui/switch'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { toast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'
import {
  REPORT_SCHEDULE_OPTIONS,
  EXTERNAL_ANALYTICS_TOOLS,
  getMasterModuleSettings,
  loadExternalAnalytics,
  saveMasterModuleSettings,
  parseEmailList,
  type MasterModuleSettings,
} from '@/services/master-module-usage'

/** Tipos de relatório que podem entrar no email automático (cron 0143). */
const REPORT_TYPES: Array<{ value: string; label: string }> = [
  { value: 'uso', label: 'Uso' },
  { value: 'clientes', label: 'Clientes' },
  { value: 'planos', label: 'Planos' },
  { value: 'permissoes', label: 'Permissões' },
]

interface MasterModuleNotifySettingsProps {
  /** Recarrega os toggles quando o painel reabre. */
  open?: boolean
}

/** Campo de lista de emails com chips (usado por relatórios e alertas). */
function EmailListField({
  id,
  label,
  hint,
  emails,
  onChange,
}: {
  id: string
  label: string
  hint: string
  emails: string[]
  onChange: (emails: string[]) => void
}) {
  const [draft, setDraft] = useState('')

  const addFromDraft = () => {
    const parsed = parseEmailList(draft)
    const merged = [...emails]
    for (const e of parsed) if (!merged.includes(e)) merged.push(e)
    onChange(merged)
    setDraft('')
  }

  return (
    <div className="space-y-1">
      <Label htmlFor={id} className="text-xs font-medium">
        {label}
      </Label>
      <div className="flex gap-2">
        <Input
          id={id}
          type="email"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              addFromDraft()
            }
          }}
          placeholder="email@exemplo.com"
          className="h-8 text-xs"
        />
        <Button
          size="sm"
          variant="outline"
          onClick={addFromDraft}
          disabled={!parseEmailList(draft).length}
        >
          <Plus className="w-3.5 h-3.5 mr-1" /> Adicionar
        </Button>
      </div>
      {emails.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {emails.map((email) => (
            <Badge key={email} variant="secondary" className="text-[10px] gap-1 py-1">
              {email}
              <button
                type="button"
                onClick={() => onChange(emails.filter((e) => e !== email))}
                aria-label={`Remover ${email}`}
                className="text-muted-foreground hover:text-destructive"
              >
                <X className="w-3 h-3" />
              </button>
            </Badge>
          ))}
        </div>
      )}
      <p className="text-[10px] text-muted-foreground">{hint}</p>
    </div>
  )
}

/**
 * Configurações do Controle Global: notificações (acesso, alteração de módulo
 * e alteração de plano — sino do master), relatórios automáticos por email,
 * alertas de alteração por email e integração com analytics externas por ID,
 * sem OAuth (GA4, Meta Pixel, GTM e Hotjar).
 */
export function MasterModuleNotifySettings({ open }: MasterModuleNotifySettingsProps) {
  const [settings, setSettings] = useState<MasterModuleSettings | null>(null)
  const [analyticsIds, setAnalyticsIds] = useState<Record<string, string>>({})
  const [reportEmails, setReportEmails] = useState<string[]>([])
  const [alertEmails, setAlertEmails] = useState<string[]>([])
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
        setReportEmails(s.report_emails || [])
        setAlertEmails(s.change_alert_emails || [])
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

        {/* Relatórios automáticos por email (0142 + cron master_usage_reports) */}
        <div className="space-y-3 pt-2 border-t border-border">
          <div className="flex items-center gap-2 pt-2">
            <FileText className="w-3.5 h-3.5 text-muted-foreground" />
            <p className="text-sm font-medium">Relatórios automáticos por email</p>
          </div>
          <div className="space-y-1">
            <Label htmlFor="report-schedule" className="text-xs font-medium">
              Frequência do relatório de uso
            </Label>
            <Select
              value={settings?.report_schedule || 'off'}
              onValueChange={(v) => persist({ report_schedule: v })}
              disabled={saving || !loaded}
            >
              <SelectTrigger id="report-schedule" className="h-8 text-xs w-full">
                <SelectValue placeholder="Desligado" />
              </SelectTrigger>
              <SelectContent>
                {REPORT_SCHEDULE_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-[10px] text-muted-foreground">
              Resumo automático do uso dos módulos (total de acessos, usuários e top módulos) no
              email dos destinatários abaixo.
            </p>
          </div>
          {/* Tipos de relatório: cada um vira uma seção no email do cron (0143) */}
          <div className="space-y-1">
            <Label className="text-xs font-medium">Tipos incluídos no relatório</Label>
            <div className="flex flex-wrap gap-1.5">
              {REPORT_TYPES.map((rt) => {
                const active = (settings?.report_types || []).includes(rt.value)
                return (
                  <button
                    key={rt.value}
                    type="button"
                    role="switch"
                    aria-checked={active}
                    aria-label={rt.label}
                    disabled={saving || !loaded}
                    onClick={() => {
                      const current = settings?.report_types || []
                      const next = active
                        ? current.filter((t) => t !== rt.value)
                        : [...current, rt.value]
                      persist({ report_types: next })
                    }}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      active
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground',
                      (saving || !loaded) && 'opacity-50 cursor-not-allowed',
                    )}
                  >
                    {active && <Check className="w-3 h-3" />}
                    {rt.label}
                  </button>
                )
              })}
            </div>
            <p className="text-[10px] text-muted-foreground">
              Cada tipo vira uma seção própria no email: Uso (acessos por módulo), Clientes (uso por
              pessoa), Planos (módulos por plano) e Permissões (quem pode usar o quê).
            </p>
          </div>
          <EmailListField
            id="report-emails"
            label="Emails destinatários do relatório"
            hint="Enter adiciona; clique no x para remover. Salvamento automático."
            emails={reportEmails}
            onChange={(emails) => {
              setReportEmails(emails)
              void persist({ report_emails: emails })
            }}
          />
          {settings?.report_last_sent && (
            <p className="text-[10px] text-muted-foreground">
              Último envio:{' '}
              {new Date(settings.report_last_sent.replace(' ', 'T')).toLocaleString('pt-BR')}
            </p>
          )}
        </div>

        {/* Alertas de alteração por email (0142 + hooks de alteração) */}
        <div className="space-y-3 pt-2 border-t border-border">
          <div className="flex items-center gap-2 pt-2">
            <Mail className="w-3.5 h-3.5 text-muted-foreground" />
            <p className="text-sm font-medium">Alertas de alteração por email</p>
          </div>
          <p className="text-[11px] text-muted-foreground">
            Além da notificação no sino, estes emails recebem um aviso sempre que um módulo,
            permissão ou plano for criado, alterado ou removido. Nunca é enviado ao próprio autor da
            alteração.
          </p>
          <EmailListField
            id="change-alert-emails"
            label="Emails para alertas de alteração"
            hint="Enter adiciona; clique no x para remover. Salvamento automático."
            emails={alertEmails}
            onChange={(emails) => {
              setAlertEmails(emails)
              void persist({ change_alert_emails: emails })
            }}
          />
        </div>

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
