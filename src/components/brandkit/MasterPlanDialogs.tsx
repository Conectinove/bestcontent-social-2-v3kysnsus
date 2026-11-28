import { useEffect, useMemo, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import { useToast } from '@/hooks/use-toast'
import { Loader2, PackagePlus, Trash2, UserPlus } from 'lucide-react'
import { type MasterModule } from '@/services/master-modules'
import {
  type MasterPlan,
  type UserPlanLink,
  applyPlanToUser,
  createMasterPlan,
  deleteMasterPlan,
  listUserPlanLinks,
  updateMasterPlan,
} from '@/services/master-module-access'

/**
 * Dialogs de planos de assinatura (Controle Global, /app/settings):
 * - MasterPlanEditDialog: criar/editar plano marcando os módulos incluídos.
 * - MasterPlanAssignDialog: atribuir um plano a um usuário da org (aplica o
 *   conjunto de módulos via rota POST /backend/v1/master/plan/apply).
 * - MasterPlansManager: painel que lista os planos e abre os dialogs acima.
 */

interface OrgMember {
  id: string
  name: string
  email: string
}

// ---------------------------------------------------------------------------
// Criar / editar plano
// ---------------------------------------------------------------------------

interface MasterPlanEditDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  plan: MasterPlan | null // null = criar
  modules: MasterModule[]
  onSaved: () => void
}

export function MasterPlanEditDialog({
  open,
  onOpenChange,
  plan,
  modules,
  onSaved,
}: MasterPlanEditDialogProps) {
  const { toast } = useToast()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [isActive, setIsActive] = useState(true)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setName(plan?.name || '')
    setDescription(plan?.description || '')
    setIsActive(plan ? plan.is_active : true)
    setSelected(new Set(plan?.modules || []))
  }, [open, plan])

  const sortedModules = useMemo(
    () => [...modules].sort((a, b) => a.sort_order - b.sort_order),
    [modules],
  )

  async function handleSave() {
    if (!name.trim()) {
      toast({ title: 'Informe o nome do plano', variant: 'destructive' })
      return
    }
    setSaving(true)
    try {
      const payload = {
        name: name.trim(),
        description: description.trim(),
        modules: Array.from(selected),
        is_active: isActive,
      }
      if (plan) {
        await updateMasterPlan(plan.id, payload)
        toast({ title: 'Plano atualizado', description: `Plano "${payload.name}" salvo.` })
      } else {
        await createMasterPlan(payload)
        toast({ title: 'Plano criado', description: `Plano "${payload.name}" criado.` })
      }
      onSaved()
      onOpenChange(false)
    } catch (err: any) {
      toast({
        title: 'Erro',
        description: err?.message || 'Não foi possível salvar o plano.',
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <PackagePlus className="h-5 w-5 text-primary" />
            {plan ? 'Editar plano' : 'Novo plano de assinatura'}
          </DialogTitle>
          <DialogDescription>
            Marque os módulos incluídos no plano. Ao atribuí-lo a um usuário, o catálogo dele passa
            a refletir este conjunto.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="plan-name">Nome do plano</Label>
            <Input
              id="plan-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Plano Essencial"
              autoComplete="off"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="plan-description">Descrição (opcional)</Label>
            <Textarea
              id="plan-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Para que serve este plano…"
              rows={2}
            />
          </div>
          <div className="space-y-1.5">
            <Label>
              Módulos incluídos ({selected.size} de {modules.length})
            </Label>
            <ScrollArea className="max-h-[220px] rounded-lg border p-2">
              <div className="space-y-1">
                {sortedModules.map((m) => (
                  <label
                    key={m.key}
                    className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-muted/50"
                  >
                    <Checkbox
                      checked={selected.has(m.key)}
                      onCheckedChange={(checked) => {
                        setSelected((prev) => {
                          const next = new Set(prev)
                          if (checked) next.add(m.key)
                          else next.delete(m.key)
                          return next
                        })
                      }}
                    />
                    <span className="truncate">{m.title}</span>
                  </label>
                ))}
                {modules.length === 0 && (
                  <p className="py-4 text-center text-sm text-muted-foreground">
                    Nenhum módulo no catálogo.
                  </p>
                )}
              </div>
            </ScrollArea>
          </div>
          <div className="flex items-center justify-between rounded-lg border p-3">
            <div>
              <Label htmlFor="plan-active" className="text-sm font-medium">
                Plano ativo
              </Label>
              <p className="text-xs text-muted-foreground">
                Planos inativos não podem ser atribuídos a usuários.
              </p>
            </div>
            <Switch id="plan-active" checked={isActive} onCheckedChange={setIsActive} />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancelar
          </Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {plan ? 'Salvar alterações' : 'Criar plano'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------------------------
// Atribuir plano a um usuário
// ---------------------------------------------------------------------------

interface MasterPlanAssignDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  plan: MasterPlan | null
  ownerId: string
  onAssigned: () => void
}

export function MasterPlanAssignDialog({
  open,
  onOpenChange,
  plan,
  ownerId,
  onAssigned,
}: MasterPlanAssignDialogProps) {
  const { toast } = useToast()
  const [members, setMembers] = useState<OrgMember[]>([])
  const [links, setLinks] = useState<UserPlanLink[]>([])
  const [loading, setLoading] = useState(false)
  const [applying, setApplying] = useState('')

  useEffect(() => {
    if (!open) return
    let cancelled = false
    setLoading(true)
    Promise.all([pbListMembers(ownerId), listUserPlanLinks()])
      .then(([memberList, linkList]) => {
        if (cancelled) return
        setMembers(memberList)
        setLinks(linkList)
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
  }, [open, ownerId, toast])

  async function handleAssign(targetUserId: string) {
    if (!plan) return
    setApplying(targetUserId)
    try {
      const result = await applyPlanToUser(plan.id, targetUserId)
      if (result.errors && result.errors.length > 0) {
        toast({
          title: 'Plano aplicado com ressalvas',
          description: result.errors.join(' · '),
        })
      } else {
        toast({
          title: 'Plano aplicado',
          description: `${result.created} módulo(s) criado(s), ${result.removed} removido(s) do usuário.`,
        })
      }
      const linkList = await listUserPlanLinks()
      setLinks(linkList)
      onAssigned()
    } catch (err: any) {
      toast({
        title: 'Erro',
        description: err?.message || 'Não foi possível aplicar o plano.',
        variant: 'destructive',
      })
    } finally {
      setApplying('')
    }
  }

  const linkByUser = useMemo(() => {
    const map: Record<string, UserPlanLink> = {}
    for (const l of links) map[l.user] = l
    return map
  }, [links])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-primary" />
            Atribuir plano a um usuário
          </DialogTitle>
          <DialogDescription>
            Plano <span className="font-medium text-foreground">{plan?.name || '—'}</span>: o
            catálogo de módulos do usuário passa a refletir este plano.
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
                const link = linkByUser[m.id]
                const isCurrent = link?.plan === plan?.id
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
                      {isCurrent && <Badge variant="default">Neste plano</Badge>}
                      {link && !isCurrent && <Badge variant="outline">Em outro plano</Badge>}
                      <Button
                        size="sm"
                        variant={isCurrent ? 'outline' : 'default'}
                        disabled={applying === m.id || !plan?.is_active}
                        onClick={() => handleAssign(m.id)}
                      >
                        {applying === m.id && (
                          <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                        )}
                        {isCurrent ? 'Reaplicar' : 'Atribuir'}
                      </Button>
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
// Gerenciador de planos (lista + excluir)
// ---------------------------------------------------------------------------

interface MasterPlansManagerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  modules: MasterModule[]
  ownerId: string
  onChanged?: () => void
}

export function MasterPlansManager({
  open,
  onOpenChange,
  modules,
  ownerId,
  onChanged,
}: MasterPlansManagerProps) {
  const { toast } = useToast()
  const [plans, setPlans] = useState<MasterPlan[]>([])
  const [loading, setLoading] = useState(false)
  const [editPlan, setEditPlan] = useState<MasterPlan | null | undefined>(undefined)
  const [assignPlan, setAssignPlan] = useState<MasterPlan | null>(null)
  const [deletePlan, setDeletePlan] = useState<MasterPlan | null>(null)
  const [deleting, setDeleting] = useState(false)

  async function reload() {
    const { listMasterPlans } = await import('@/services/master-module-access')
    try {
      setPlans(await listMasterPlans())
    } catch {
      setPlans([])
    }
  }

  useEffect(() => {
    if (!open) return
    setLoading(true)
    reload().finally(() => setLoading(false))
  }, [open])

  const moduleTitleByKey = useMemo(() => {
    const map: Record<string, string> = {}
    for (const m of modules) map[m.key] = m.title
    return map
  }, [modules])

  async function handleDelete() {
    if (!deletePlan) return
    setDeleting(true)
    try {
      await deleteMasterPlan(deletePlan.id)
      toast({ title: 'Plano excluído', description: `Plano "${deletePlan.name}" removido.` })
      setDeletePlan(null)
      await reload()
      onChanged?.()
    } catch (err: any) {
      toast({
        title: 'Erro',
        description: err?.message || 'Não foi possível excluir o plano.',
        variant: 'destructive',
      })
    } finally {
      setDeleting(false)
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <PackagePlus className="h-5 w-5 text-primary" />
              Planos de assinatura
            </DialogTitle>
            <DialogDescription>
              Organize o acesso por conjunto de módulos e atribua planos aos usuários da org.
            </DialogDescription>
          </DialogHeader>

          {loading ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : plans.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Nenhum plano criado ainda.
            </p>
          ) : (
            <ScrollArea className="max-h-[320px] pr-2">
              <div className="space-y-2">
                {plans.map((p) => (
                  <div key={p.id} className="rounded-lg border p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium">{p.name}</span>
                        {p.is_active ? (
                          <Badge variant="default">Ativo</Badge>
                        ) : (
                          <Badge variant="secondary">Inativo</Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Button size="sm" variant="outline" onClick={() => setEditPlan(p)}>
                          Editar
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={!p.is_active}
                          onClick={() => setAssignPlan(p)}
                        >
                          Atribuir
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Excluir plano ${p.name}`}
                          onClick={() => setDeletePlan(p)}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </div>
                    {p.description && (
                      <p className="mt-1 text-xs text-muted-foreground">{p.description}</p>
                    )}
                    <p className="mt-1.5 text-xs text-muted-foreground">
                      {p.modules.length} módulo(s):{' '}
                      {p.modules
                        .slice(0, 4)
                        .map((k) => moduleTitleByKey[k] || k)
                        .join(', ') || '—'}
                      {p.modules.length > 4 && ` +${p.modules.length - 4}`}
                    </p>
                  </div>
                ))}
              </div>
            </ScrollArea>
          )}

          <DialogFooter>
            <Button onClick={() => setEditPlan(null)} disabled={modules.length === 0}>
              <PackagePlus className="mr-2 h-4 w-4" />
              Novo plano
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Editar / criar */}
      {editPlan !== undefined && (
        <MasterPlanEditDialog
          open
          onOpenChange={(o) => {
            if (!o) setEditPlan(undefined)
          }}
          plan={editPlan}
          modules={modules}
          onSaved={() => {
            reload()
            onChanged?.()
          }}
        />
      )}

      {/* Atribuir a usuário */}
      <MasterPlanAssignDialog
        open={!!assignPlan}
        onOpenChange={(o) => {
          if (!o) setAssignPlan(null)
        }}
        plan={assignPlan}
        ownerId={ownerId}
        onAssigned={onChanged}
      />

      {/* Confirmar exclusão */}
      <AlertDialog open={!!deletePlan} onOpenChange={(o) => !o && setDeletePlan(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir plano "{deletePlan?.name}"?</AlertDialogTitle>
            <AlertDialogDescription>
              O vínculo de usuários com este plano também será removido. Os catálogos já aplicados
              não são revertidos.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              onClick={(e) => {
                e.preventDefault()
                handleDelete()
              }}
            >
              {deleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

import { pb } from '@/lib/pocketbase/client'

/** Membros da organização do dono (excluindo o próprio dono). */
async function pbListMembers(ownerId: string): Promise<OrgMember[]> {
  const records = await pb.collection('users').getFullList({
    filter: `id != "${ownerId}"`,
    sort: 'name',
    fields: 'id,name,email',
  })
  return records.map((rec: any) => ({
    id: rec.id,
    name: rec.name || '',
    email: rec.email || '',
  }))
}
