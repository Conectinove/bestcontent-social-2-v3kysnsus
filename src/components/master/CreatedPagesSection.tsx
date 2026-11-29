import { useState } from 'react'
import { FileCode2, FileJson, Globe, Loader2, Pencil, Plus, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { toast } from '@/hooks/use-toast'
import { ContentModuleDialog } from '@/components/brandkit/ContentModuleDialog'
import { ModuleDeleteDialog } from '@/components/brandkit/MasterModuleDialogs'
import {
  CONTENT_TYPE_LABELS,
  isContentModule,
  type MasterModuleWithContent,
} from '@/services/master-module-content'
import { deleteMasterModule } from '@/services/master-modules'

/**
 * Seção "Páginas criadas" do painel do Usuário Master — gestão dos módulos
 * criados com conteúdo importado (embed/html/json, migration 0152): editar
 * (reabre o importador), ativar/desativar e excluir com confirmação.
 */

const TYPE_ICON = {
  embed: Globe,
  html: FileCode2,
  json: FileJson,
} as const

export function CreatedPagesSection({
  modules,
  onChanged,
}: {
  modules: MasterModuleWithContent[]
  onChanged: () => void
}) {
  const [contentDialogOpen, setContentDialogOpen] = useState(false)
  const [editing, setEditing] = useState<MasterModuleWithContent | null>(null)
  const [deleting, setDeleting] = useState<MasterModuleWithContent | null>(null)
  const [togglingId, setTogglingId] = useState<string | null>(null)

  const pages = modules.filter((m) => isContentModule(m))

  const handleToggle = async (mod: MasterModuleWithContent, value: boolean) => {
    if (mod.id.startsWith('seed_')) return
    setTogglingId(mod.id)
    try {
      const { toggleMasterModule } = await import('@/services/master-modules')
      await toggleMasterModule(mod.id, value)
      onChanged()
    } catch (err: any) {
      toast({
        title: 'Erro ao salvar',
        description: err?.message || 'Falha ao persistir o estado no banco.',
        variant: 'destructive',
      })
    } finally {
      setTogglingId(null)
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
            <FileCode2 className="w-4 h-4 text-purple-600 dark:text-purple-400" aria-hidden />
            Páginas criadas ({pages.length})
          </h4>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Módulos com conteúdo importado (embed/HTML/JSON) — abrem como página nativa em
            /app/module/….
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="gap-1.5 text-xs"
          onClick={() => {
            setEditing(null)
            setContentDialogOpen(true)
          }}
        >
          <Plus className="w-3.5 h-3.5" aria-hidden />
          Nova página com conteúdo
        </Button>
      </div>

      {pages.length === 0 ? (
        <div className="rounded-xl border border-dashed p-6 text-center text-xs text-muted-foreground">
          Nenhuma página criada ainda. Use “Nova página com conteúdo” para colar um embed, HTML ou
          JSON — ela vira um módulo nativo do app.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {pages.map((page) => {
            const Icon = TYPE_ICON[page.content_type as keyof typeof TYPE_ICON] || FileCode2
            return (
              <div
                key={page.id}
                className={`rounded-xl border p-4 transition-colors ${
                  page.enabled
                    ? 'border-purple-500/30 bg-card'
                    : 'border-border/60 bg-muted/20 opacity-75'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-purple-500/20 bg-purple-600/10 text-purple-600 dark:text-purple-400">
                      <Icon className="h-4 w-4" aria-hidden />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold">{page.title}</span>
                        <Badge variant="outline" className="px-1.5 py-0 text-[9px]">
                          {CONTENT_TYPE_LABELS[page.content_type as 'embed' | 'html' | 'json']}
                        </Badge>
                        {page.badge && (
                          <Badge
                            variant="outline"
                            className="border-purple-500/30 px-1.5 py-0 text-[9px] text-purple-600 dark:text-purple-400"
                          >
                            {page.badge}
                          </Badge>
                        )}
                      </div>
                      {page.description && (
                        <p className="line-clamp-2 text-[11px] leading-relaxed text-muted-foreground">
                          {page.description}
                        </p>
                      )}
                      <Link
                        to={`/app/module/${page.key}`}
                        className="inline-block text-[10px] font-medium text-purple-600 hover:underline dark:text-purple-400"
                      >
                        Abrir {page.link}
                      </Link>
                    </div>
                  </div>
                  <Switch
                    checked={page.enabled}
                    disabled={togglingId === page.id}
                    onCheckedChange={(checked) => handleToggle(page, checked)}
                    aria-label={`Ativar página ${page.title}`}
                  />
                </div>
                <div className="mt-3 flex items-center gap-3 border-t border-border/60 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(page)
                      setContentDialogOpen(true)
                    }}
                    className="inline-flex items-center gap-1 text-[10px] font-medium text-muted-foreground hover:text-purple-600 dark:hover:text-purple-400"
                    aria-label={`Editar conteúdo da página ${page.title}`}
                  >
                    <Pencil className="h-2.5 w-2.5" aria-hidden /> Editar conteúdo
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleting(page)}
                    className="inline-flex items-center gap-1 text-[10px] font-medium text-muted-foreground hover:text-destructive"
                    aria-label={`Excluir página ${page.title}`}
                  >
                    <Trash2 className="h-2.5 w-2.5" aria-hidden /> Excluir
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <ContentModuleDialog
        open={contentDialogOpen}
        onOpenChange={setContentDialogOpen}
        module={editing}
        onSaved={onChanged}
      />
      <ModuleDeleteDialog
        module={deleting}
        onOpenChange={(open) => {
          if (!open) setDeleting(null)
        }}
        onDeleted={onChanged}
      />
    </div>
  )
}
