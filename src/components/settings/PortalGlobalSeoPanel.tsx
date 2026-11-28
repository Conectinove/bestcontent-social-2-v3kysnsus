import { useEffect, useState } from 'react'
import { Loader2, Save, Globe } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { toast } from '@/hooks/use-toast'
import {
  getPortalGlobalSeo,
  savePortalGlobalSeo,
  type PortalGlobalSeo,
} from '@/services/brand-portals'

interface PortalGlobalSeoPanelProps {
  /** Id do portal (brand_portals) — sem ele o painel não aparece. */
  portalId?: string | null
}

const MAX_TITLE = 80
const MAX_DESC = 200

/** Painel "SEO global do portal": título/descrição/robots padrão para todas as
 * páginas que não têm SEO próprio (página > global > padrão na pública). */
export function PortalGlobalSeoPanel({ portalId }: PortalGlobalSeoPanelProps) {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [noindex, setNoindex] = useState(false)

  useEffect(() => {
    if (!portalId) return
    let alive = true
    setLoading(true)
    getPortalGlobalSeo(portalId)
      .then((seo: PortalGlobalSeo) => {
        if (!alive) return
        setTitle(seo.title || '')
        setDescription(seo.description || '')
        setNoindex(Boolean(seo.robotsNoindex))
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
      await savePortalGlobalSeo(portalId, {
        title: title.slice(0, MAX_TITLE),
        description: description.slice(0, MAX_DESC),
        robotsNoindex: noindex,
      })
      toast({
        title: 'SEO global salvo',
        description: 'Páginas sem SEO próprio passam a usar esses valores.',
      })
    } catch (err) {
      toast({
        title: 'Erro ao salvar SEO global',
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
        <Globe className="w-4 h-4 text-primary" />
        SEO global do portal
      </p>
      <p className="text-[11px] text-muted-foreground">
        Padrão para todas as páginas públicas. A página pode sobrescrever com o próprio SEO (página
        &gt; global).
      </p>
      {loading ? (
        <div className="flex items-center justify-center py-2">
          <Loader2 className="w-4 h-4 animate-spin text-primary" />
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="space-y-1">
            <Label htmlFor="global-seo-title" className="text-xs font-semibold">
              Título global ({title.length}/{MAX_TITLE})
            </Label>
            <Input
              id="global-seo-title"
              value={title}
              maxLength={MAX_TITLE}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex: {Marca} — Estúdio de conteúdo"
              className="h-8 text-sm"
              autoComplete="off"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="global-seo-desc" className="text-xs font-semibold">
              Descrição global ({description.length}/{MAX_DESC})
            </Label>
            <textarea
              id="global-seo-desc"
              value={description}
              maxLength={MAX_DESC}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Resumo curto que aparece no resultado de busca"
              rows={2}
              className="w-full rounded-md border bg-background px-2 py-1.5 text-sm"
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <Label
              htmlFor="global-seo-noindex"
              className="text-xs font-semibold flex items-center gap-2"
            >
              <Switch
                id="global-seo-noindex"
                checked={noindex}
                onCheckedChange={setNoindex}
                aria-label="Não indexar o portal em buscadores"
              />
              Não indexar em buscadores
            </Label>
            <Button size="sm" className="text-xs gap-1" onClick={handleSave} disabled={saving}>
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              Salvar SEO global
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
