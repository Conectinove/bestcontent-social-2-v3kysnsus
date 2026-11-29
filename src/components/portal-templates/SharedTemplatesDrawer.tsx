import { useMemo, useState } from 'react'
import { Check, LayoutTemplate, Loader2, Share2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Card } from '@/components/ui/card'
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from '@/components/ui/drawer'
import { usePortalTemplates } from '@/hooks/usePortalTemplates'
import { usePortalTemplateApply } from '@/hooks/usePortalTemplateApply'
import type { PortalTemplate, PortalTemplateScope } from '@/services/portal-templates'
import { cn } from '@/lib/utils'

interface SharedTemplatesDrawerProps {
  /** Escopo do lab consumidor: 'typing-lab' | 'lab-aulas' (ou 'ctlabs'). */
  scope: PortalTemplateScope
  /** Rótulo do lab, exibido no cabeçalho do drawer. */
  label?: string
  /** Chamado ao aplicar: recebe o settings do template para mesclar no store do portal. */
  onApply?: (settings: Record<string, unknown> | null, template: PortalTemplate) => void
  /** children = trigger do drawer (mesmo padrão do AdvancedEditorDrawer). */
  children: React.ReactNode
  /** Variante do botão admin (mesmo padrão do Ctlabs). */
  variant?: 'default' | 'outline' | 'ghost'
  className?: string
}

/**
 * SharedTemplatesDrawer — "Modelos avançados": galeria única de templates de
 * layout compartilhados pelo Ctlabs (coleção ctlabs_portal_templates), filtrada
 * por scope IN (próprio, 'shared'). Aplicar grava a preferência local
 * (usePortalTemplateApply) e entrega o settings ao store de tema do portal.
 */
export function SharedTemplatesDrawer({
  scope,
  label,
  onApply,
  children,
  variant = 'outline',
  className,
}: SharedTemplatesDrawerProps) {
  const { templates, loading, error, reload } = usePortalTemplates(scope)
  const { apply, appliedTemplate } = usePortalTemplateApply(scope)
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState(false)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return templates
    return templates.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.scope.toLowerCase().includes(q),
    )
  }, [templates, search])

  const handleApply = (template: PortalTemplate) => {
    const settings = apply(template)
    onApply?.(settings, template)
    setOpen(false)
  }

  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild>
        {typeof children === 'function'
          ? (children as (o: boolean) => React.ReactNode)(open)
          : children}
      </DrawerTrigger>
      <DrawerContent className="w-full sm:max-w-lg sm:mx-auto">
        <DrawerHeader>
          <DrawerTitle className="flex items-center gap-2">
            <LayoutTemplate className="w-4 h-4 text-primary" />
            Modelos avançados{label ? ` — ${label}` : ''}
          </DrawerTitle>
          <DrawerDescription>
            Galeria única de layouts: modelos criados no Ctlabs e compartilhados para este
            laboratório. Aplicar troca o tema do editor deste portal.
          </DrawerDescription>
        </DrawerHeader>

        <div className="px-4 pb-2">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar modelo…"
            aria-label="Buscar modelos avançados"
          />
        </div>

        <div className="px-4 pb-4 space-y-2 overflow-y-auto max-h-[60vh]">
          {loading ? (
            <div className="flex items-center justify-center py-8 text-sm text-muted-foreground">
              <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Carregando modelos…
            </div>
          ) : error ? (
            <div className="py-8 text-center space-y-2">
              <p className="text-sm text-destructive">{error}</p>
              <Button variant="outline" size="sm" onClick={() => void reload()}>
                Tentar novamente
              </Button>
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-8 text-center text-sm text-muted-foreground">
              Nenhum modelo disponível para este lab ainda. Crie e compartilhe no Ctlabs (aba
              Catálogo → aba Modelos).
            </div>
          ) : (
            <ul className="space-y-2" aria-label="Modelos compartilhados">
              {filtered.map((t) => {
                const isApplied = appliedTemplate?.id === t.id
                return (
                  <li key={t.id}>
                    <Card
                      className={cn(
                        'p-3 flex items-start gap-3',
                        isApplied && 'border-primary/60 bg-primary/5',
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-sm">{t.name}</span>
                          <Badge variant="outline" className="text-[10px]">
                            {t.scope === 'shared' ? (
                              <span className="flex items-center gap-1">
                                <Share2 className="w-3 h-3" /> compartilhado
                              </span>
                            ) : (
                              t.scope
                            )}
                          </Badge>
                          {t.is_public && (
                            <Badge variant="secondary" className="text-[10px]">
                              público
                            </Badge>
                          )}
                        </div>
                        {t.description && (
                          <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
                            {t.description}
                          </p>
                        )}
                      </div>
                      <Button
                        size="sm"
                        variant={isApplied ? 'secondary' : 'default'}
                        onClick={() => handleApply(t)}
                        className="shrink-0"
                        aria-label={`Aplicar modelo ${t.name}`}
                      >
                        {isApplied ? (
                          <>
                            <Check className="w-3.5 h-3.5 mr-1" /> Aplicado
                          </>
                        ) : (
                          'Aplicar'
                        )}
                      </Button>
                    </Card>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <div className="px-4 pb-4">
          <Button variant="ghost" size="sm" onClick={() => setOpen(false)} className="w-full">
            <X className="w-4 h-4 mr-1" /> Fechar
          </Button>
        </div>
      </DrawerContent>
    </Drawer>
  )
}
