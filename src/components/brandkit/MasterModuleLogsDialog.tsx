import { useEffect, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/hooks/use-toast'
import { History, Loader2 } from 'lucide-react'
import {
  type MasterModuleLog,
  formatLogAction,
  listModuleLogs,
} from '@/services/master-module-access'

/**
 * Dialog "Histórico de alterações" dos módulos do Controle Global.
 * Pode ser filtrado por módulo (moduleKey) ou exibir o histórico geral.
 * Os logs são gravados automaticamente pelo hook master_module_logs.js.
 */

interface MasterModuleLogsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Quando informado, mostra só o histórico deste módulo. */
  moduleKey?: string
  moduleTitle?: string
}

const ACTION_VARIANTS: Record<string, 'default' | 'secondary' | 'destructive' | 'outline'> = {
  criar: 'default',
  editar: 'secondary',
  ativar: 'default',
  desativar: 'destructive',
  importar: 'default',
  excluir: 'destructive',
  permissao: 'outline',
}

function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return iso
  }
}

export function MasterModuleLogsDialog({
  open,
  onOpenChange,
  moduleKey,
  moduleTitle,
}: MasterModuleLogsDialogProps) {
  const { toast } = useToast()
  const [logs, setLogs] = useState<MasterModuleLog[]>([])
  const [loading, setLoading] = useState(false)
  const [filter, setFilter] = useState('todos')

  useEffect(() => {
    if (!open) return
    let cancelled = false
    setLoading(true)
    listModuleLogs(undefined)
      .then((list) => {
        if (!cancelled) setLogs(list)
      })
      .catch(() => {
        if (!cancelled) {
          toast({
            title: 'Erro',
            description: 'Não foi possível carregar o histórico de alterações.',
            variant: 'destructive',
          })
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [open, toast])

  const filtered = filter === 'todos' ? logs : logs.filter((l) => l.module_key === filter)

  const moduleOptions = Array.from(
    new Map(
      logs.filter((l) => l.module_key).map((l) => [l.module_key, l.module_title || l.module_key]),
    ).entries(),
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <History className="h-5 w-5 text-primary" />
            Histórico de alterações
          </DialogTitle>
          <DialogDescription>
            {moduleTitle
              ? `Alterações do módulo "${moduleTitle}".`
              : 'Todas as alterações nos módulos do Controle Global.'}
          </DialogDescription>
        </DialogHeader>

        {!moduleKey && moduleOptions.length > 0 && (
          <div className="space-y-1.5">
            <label className="text-sm font-medium" htmlFor="logs-module-filter">
              Filtrar por módulo
            </label>
            <Select value={filter} onValueChange={setFilter}>
              <SelectTrigger id="logs-module-filter" className="w-full">
                <SelectValue placeholder="Todos os módulos" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os módulos</SelectItem>
                {moduleOptions.map(([key, title]) => (
                  <SelectItem key={key} value={key}>
                    {title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-10">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : filtered.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            Nenhuma alteração registrada ainda.
          </p>
        ) : (
          <ScrollArea className="max-h-[360px] pr-2">
            <ol className="space-y-3">
              {filtered.map((log) => (
                <li key={log.id} className="rounded-lg border p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Badge variant={ACTION_VARIANTS[log.action] || 'outline'}>
                        {formatLogAction(log.action)}
                      </Badge>
                      <span className="text-sm font-medium">
                        {log.module_title || log.module_key || '—'}
                      </span>
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {formatDateTime(log.created)}
                    </span>
                  </div>
                  {log.details && (
                    <p className="mt-1.5 text-sm text-muted-foreground">{log.details}</p>
                  )}
                  <p className="mt-1 text-xs text-muted-foreground">Por: {log.by_name || '—'}</p>
                </li>
              ))}
            </ol>
          </ScrollArea>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
