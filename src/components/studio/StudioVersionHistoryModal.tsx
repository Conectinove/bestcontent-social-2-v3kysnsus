/**
 * Modal: histórico de versões de uma criação do Studio (/app/studio).
 * Lista snapshots (studio_creation_versions, migration 0186) e permite
 * restaurar uma versão anterior — sobrescreve a criação pelo snapshot e
 * registra um snapshot "antes da restauração".
 */
import { useCallback, useEffect, useState } from 'react'
import { History, Loader2, RotateCcw } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useToast } from '@/hooks/use-toast'
import {
  getStudioCreationVersions,
  restoreStudioCreationVersion,
  type StudioCreationVersion,
} from '@/services/studio-collaboration'
import type { StudioCreationRecord } from '@/services/ai-studio'

interface StudioVersionHistoryModalProps {
  open: boolean
  onOpenChange: (v: boolean) => void
  creation: StudioCreationRecord | null
  /** Chamado após restaurar, com o estado restaurado — a página atualiza a galeria. */
  onRestored?: (updated: StudioCreationRecord) => void
}

export function StudioVersionHistoryModal({
  open,
  onOpenChange,
  creation,
  onRestored,
}: StudioVersionHistoryModalProps) {
  const [versions, setVersions] = useState<StudioCreationVersion[]>([])
  const [loading, setLoading] = useState(false)
  const [restoringId, setRestoringId] = useState<string | null>(null)
  const { toast } = useToast()

  const loadVersions = useCallback(async () => {
    if (!creation || creation.id.startsWith('studio-local-')) {
      setVersions([])
      return
    }
    setLoading(true)
    try {
      const list = await getStudioCreationVersions(creation.id)
      setVersions(list)
    } catch {
      setVersions([])
    } finally {
      setLoading(false)
    }
  }, [creation])

  useEffect(() => {
    if (open) loadVersions()
  }, [open, loadVersions])

  const handleRestore = async (version: StudioCreationVersion) => {
    if (!creation) return
    setRestoringId(version.id)
    try {
      await restoreStudioCreationVersion(creation, version)
      toast({
        title: 'Versão restaurada',
        description: `A criação voltou para "${version.label || 'versão anterior'}".`,
      })
      onRestored?.({
        ...creation,
        prompt: version.prompt ?? creation.prompt,
        preview_url: version.preview_url ?? creation.preview_url,
        output_content: version.output_content ?? creation.output_content,
        model_id: version.model_id ?? creation.model_id,
        model_name: version.model_name ?? creation.model_name,
        aspect_ratio: version.aspect_ratio ?? creation.aspect_ratio,
        style_preset: version.style_preset ?? creation.style_preset,
      })
      await loadVersions()
    } catch {
      toast({
        title: 'Erro ao restaurar',
        description: 'Não foi possível restaurar esta versão. Tente novamente.',
        variant: 'destructive',
      })
    } finally {
      setRestoringId(null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <History className="h-4 w-4 text-primary" />
            Histórico de versões
          </DialogTitle>
          <DialogDescription>
            {creation?.title
              ? `Snapshots de "${creation.title}"`
              : 'Snapshots desta criação do Studio'}
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-80 space-y-2 overflow-y-auto pr-1" aria-live="polite">
          {loading ? (
            <div className="flex items-center gap-2 py-6 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Carregando versões…
            </div>
          ) : versions.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">
              Nenhuma versão salva ainda. Ao editar ou restaurar a criação, um snapshot é gravado
              aqui automaticamente.
            </p>
          ) : (
            versions.map((v) => (
              <div
                key={v.id}
                className="flex items-center gap-2 rounded-lg border border-border/60 bg-muted/20 p-2"
              >
                {v.preview_url ? (
                  <img
                    src={v.preview_url}
                    alt={`Prévia da versão ${v.label || v.version_number || ''}`}
                    width={64}
                    height={36}
                    className="h-9 w-16 rounded border border-border/50 object-cover"
                  />
                ) : (
                  <div className="flex h-9 w-16 items-center justify-center rounded border border-border/50 bg-muted text-[9px] text-muted-foreground">
                    sem prévia
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-xs font-semibold">
                      {v.label || `Versão ${v.version_number ?? ''}`}
                    </span>
                    {v.is_original && <Badge variant="secondary">original</Badge>}
                  </div>
                  <span className="text-[10px] text-muted-foreground">
                    {v.created ? new Date(v.created).toLocaleString('pt-BR') : ''}
                    {v.expand?.user?.name ? ` · ${v.expand.user.name}` : ''}
                  </span>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 gap-1 text-xs"
                  disabled={restoringId === v.id}
                  onClick={() => handleRestore(v)}
                >
                  {restoringId === v.id ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <RotateCcw className="h-3 w-3" />
                  )}
                  Restaurar
                </Button>
              </div>
            ))
          )}
        </div>

        <div className="flex justify-end">
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Fechar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

export default StudioVersionHistoryModal
