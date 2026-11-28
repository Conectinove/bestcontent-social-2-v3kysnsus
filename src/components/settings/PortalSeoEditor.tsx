import { Globe } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import type { PageSeo } from '@/services/portal-pages'

/** Editor de SEO da página: título/descrição usados no document.title e meta
 * description na página pública (BrandPortalPage, kind portal/landing). */
export function PortalSeoEditor({
  seo,
  onChange,
}: {
  seo: PageSeo
  onChange: (next: PageSeo) => void
}) {
  return (
    <div className="space-y-3 rounded-lg border p-3">
      <p className="flex items-center gap-1.5 text-sm font-semibold">
        <Globe className="size-4 text-muted-foreground" /> SEO da página
      </p>
      <div className="space-y-1.5">
        <Label htmlFor="portal-seo-title" className="text-xs font-semibold">
          Título SEO
        </Label>
        <Input
          id="portal-seo-title"
          value={seo.title || ''}
          onChange={(e) => onChange({ ...seo, title: e.target.value })}
          placeholder="Ex.: Solteiro em Salvador — Estúdio MidiaViva"
          maxLength={80}
          autoComplete="off"
          className="h-8 text-sm"
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="portal-seo-desc" className="text-xs font-semibold">
          Descrição (meta description)
        </Label>
        <textarea
          id="portal-seo-desc"
          value={seo.description || ''}
          onChange={(e) => onChange({ ...seo, description: e.target.value })}
          placeholder="Resumo que aparece no Google e ao compartilhar o link…"
          rows={3}
          maxLength={200}
          autoComplete="off"
          className="w-full rounded-md border bg-background px-2 py-1.5 text-xs"
        />
      </div>
      <div className="flex items-center justify-between gap-3 rounded-md border px-2.5 py-2">
        <Label htmlFor="portal-seo-robots" className="text-xs">
          Indexar por buscadores
        </Label>
        <Switch
          id="portal-seo-robots"
          checked={seo.robotsNoindex ? false : true}
          onCheckedChange={(checked) => onChange({ ...seo, robotsNoindex: !checked })}
        />
      </div>
    </div>
  )
}
