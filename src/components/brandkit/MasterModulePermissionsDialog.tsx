import { useEffect, useMemo, useState } from 'react'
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
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { useToast } from '@/hooks/use-toast'
import { Loader2, ShieldCheck, ShieldX } from 'lucide-react'
import { type MasterModule } from '@/services/master-modules'
import {
  type MasterModulePermission,
  type ModuleAccess,
  clearModulePermission,
  listModulePermissions,
  setModulePermission,
} from '@/services/master-module-access'

/**
 * Dialog "Permissões por usuário" de um módulo do Controle Global:
 * lista os membros da org e define allow/deny por usuário para o módulo.
 * Persistido em master_module_permissions (banco, nada de localStorage).
 */

interface OrgMember {
  id: string
  name: string
  email: string
}

interface MasterModulePermissionsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  module: MasterModule | null
  /** Callback após qualquer mudança de permissão (revalida contadores). */
  onChanged?: () => void
}

export function MasterModulePermissionsDialog({
  open,
  onOpenChange,
  module,
  onChanged,
}: MasterModulePermissionsDialogProps) {
  const { toast } = useToast()
  const [members, setMembers] = useState<OrgMember[]>([])
  const [permissions, setPermissions] = useState<MasterModulePermission[]>([])
  const [loading, setLoading] = useState(false)
  const [savingKey, setSavingKey] = useState('')

  const moduleKey = module?.key || ''

  useEffect(() => {
    if (!open || !moduleKey) return
    let cancelled = false
    setLoading(true)
    Promise.all([pbListMembers(), listModulePermissions()])
      .then(([memberList, permList]) => {
        if (cancelled) return
        setMembers(memberList)
        setPermissions(permList.filter((p) => p.module_key === moduleKey))
      })
      .catch(() => {
        if (!cancelled) {
          toast({
            title: 'Erro',
            description: 'Não foi possível carregar os usuários da organização.',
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
  }, [open, moduleKey, toast])

  const permByUser = useMemo(() => {
    const map: Record<string, MasterModulePermission> = {}
    for (const p of permissions) map[p.user] = p
    return map
  }, [permissions])

  async function handleSetAccess(targetUserId: string, access: ModuleAccess) {
    setSavingKey(targetUserId)
    try {
      await setModulePermission(targetUserId, moduleKey, access)
      const permList = await listModulePermissions()
      setPermissions(permList.filter((p) => p.module_key === moduleKey))
      onChanged?.()
    } catch (err: any) {
      toast({
        title: 'Erro',
        description: err?.message || 'Não foi possível salvar a permissão.',
        variant: 'destructive',
      })
    } finally {
      setSavingKey('')
    }
  }

  async function handleClear(permissionId: string) {
    setSavingKey(permissionId)
    try {
      await clearModulePermission(permissionId)
      setPermissions((prev) => prev.filter((p) => p.id !== permissionId))
      onChanged?.()
      toast({
        title: 'Permissão removida',
        description: 'O módulo volta a seguir o estado global.',
      })
    } catch (err: any) {
      toast({
        title: 'Erro',
        description: err?.message || 'Não foi possível remover a permissão.',
        variant: 'destructive',
      })
    } finally {
      setSavingKey('')
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary" />
            Permissões por usuário
          </DialogTitle>
          <DialogDescription>
            Módulo <span className="font-medium text-foreground">{module?.title || '—'}</span>:
            defina quem tem acesso, além do estado global do módulo.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-10">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <ScrollArea className="max-h-[320px] pr-2">
            <div className="space-y-2">
              {members.length === 0 && (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  Nenhum outro usuário na organização.
                </p>
              )}
              {members.map((m) => {
                const perm = permByUser[m.id]
                const denied = perm?.access === 'deny'
                const allowed = perm?.access === 'allow'
                return (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-3 rounded-lg border p-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{m.name || m.email || m.id}</p>
                      {m.name && m.email && (
                        <p className="truncate text-xs text-muted-foreground">{m.email}</p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {denied && (
                        <Badge variant="destructive" className="gap-1">
                          <ShieldX className="h-3 w-3" /> Bloqueado
                        </Badge>
                      )}
                      {allowed && (
                        <Badge variant="default" className="gap-1">
                          <ShieldCheck className="h-3 w-3" /> Liberado
                        </Badge>
                      )}
                      {!perm && (
                        <Badge variant="outline" className="text-muted-foreground">
                          Padrão
                        </Badge>
                      )}
                      <div className="flex items-center gap-1.5">
                        <Label htmlFor={`perm-${m.id}`} className="sr-only">
                          Liberar acesso para {m.name || m.email}
                        </Label>
                        <Switch
                          id={`perm-${m.id}`}
                          checked={!denied}
                          disabled={savingKey === m.id || savingKey === perm?.id}
                          onCheckedChange={(checked) => {
                            if (checked) {
                              if (perm) {
                                handleClear(perm.id)
                              } else {
                                handleSetAccess(m.id, 'allow')
                              }
                            } else {
                              handleSetAccess(m.id, 'deny')
                            }
                          }}
                        />
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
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

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

import { pb } from '@/lib/pocketbase/client'

/** Usuários da organização (todos, exceto o próprio dono logado). */
async function pbListMembers(): Promise<OrgMember[]> {
  const ownerId = pb.authStore.record?.id || ''
  const records = await pb.collection('users').getFullList({
    filter: ownerId ? `id != "${ownerId}"` : '',
    sort: 'name',
    fields: 'id,name,email',
  })
  return records.map((rec: any) => ({
    id: rec.id,
    name: rec.name || '',
    email: rec.email || '',
  }))
}
