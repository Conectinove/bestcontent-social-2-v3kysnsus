import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  createPlanAdmin,
  deletePlanAdmin,
  listAllPlansAdmin,
  updatePlanAdmin,
  type AdminPlan,
  type AdminPlanInput,
} from '@/services/admin-plans'
import { formatBRL } from '@/services/payments-plan'
import { useToast } from '@/hooks/use-toast'
import { ArrowLeft, Loader2, Pencil, Plus, RefreshCw, Tags, Trash2 } from 'lucide-react'

/** Converte "R$ 69,90" | "69,90" | "69.90" → centavos (69 900). */
function parseBRLToCents(raw: string): number {
  const clean = raw
    .replace(/[^\d,.-]/g, '')
    .replace(/\./g, '')
    .replace(',', '.')
  const n = Number.parseFloat(clean)
  if (!isFinite(n) || n < 0) return 0
  return Math.round(n * 100)
}

/** Centavos → string editável "69,90". */
function centsToBRLInput(cents: number): string {
  return (cents / 100).toFixed(2).replace('.', ',')
}

interface PlanFormState {
  slug: string
  name: string
  monthly: string
  yearly: string
  featuresText: string
  isActive: boolean
  sortOrder: string
}

const EMPTY_FORM: PlanFormState = {
  slug: '',
  name: '',
  monthly: '',
  yearly: '',
  featuresText: '',
  isActive: true,
  sortOrder: '0',
}

function planToForm(p: AdminPlan): PlanFormState {
  return {
    slug: p.slug,
    name: p.name,
    monthly: centsToBRLInput(p.monthly_price),
    yearly: centsToBRLInput(p.yearly_price),
    featuresText: p.features.join('\n'),
    isActive: p.is_active,
    sortOrder: String(p.sort_order),
  }
}

export function AdminPlansPage() {
  const { toast } = useToast()
  const [plans, setPlans] = useState<AdminPlan[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<PlanFormState>(EMPTY_FORM)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setPlans(await listAllPlansAdmin())
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro ao carregar planos.'
      toast({
        title: 'Não foi possível carregar os planos',
        description: message,
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    void load()
  }, [load])

  const openCreate = () => {
    setEditingId(null)
    setForm(EMPTY_FORM)
    setDialogOpen(true)
  }

  const openEdit = (p: AdminPlan) => {
    setEditingId(p.id)
    setForm(planToForm(p))
    setDialogOpen(true)
  }

  const handleSave = async () => {
    const slug = form.slug
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '')
    const name = form.name.trim()
    if (!slug || !name) {
      toast({
        title: 'Preencha slug e nome',
        description: 'O slug é o identificador do plano (ex.: pro, max).',
        variant: 'destructive',
      })
      return
    }
    const input: AdminPlanInput = {
      slug,
      name,
      monthly_price: parseBRLToCents(form.monthly),
      yearly_price: parseBRLToCents(form.yearly),
      features: form.featuresText
        .split('\n')
        .map((f) => f.trim())
        .filter(Boolean),
      is_active: form.isActive,
      sort_order: Number.parseInt(form.sortOrder, 10) || 0,
    }
    setSaving(true)
    try {
      if (editingId) {
        await updatePlanAdmin(editingId, input)
        toast({ title: 'Plano atualizado!' })
      } else {
        await createPlanAdmin(input)
        toast({ title: 'Plano criado!' })
      }
      setDialogOpen(false)
      await load()
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro ao salvar o plano.'
      toast({
        title: 'Não foi possível salvar o plano',
        description: message,
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  const handleToggleActive = async (p: AdminPlan) => {
    try {
      await updatePlanAdmin(p.id, {
        slug: p.slug,
        name: p.name,
        monthly_price: p.monthly_price,
        yearly_price: p.yearly_price,
        features: p.features,
        is_active: !p.is_active,
        sort_order: p.sort_order,
      })
      await load()
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro ao alterar o plano.'
      toast({ title: 'Não foi possível atualizar', description: message, variant: 'destructive' })
    }
  }

  const handleDelete = async (p: AdminPlan) => {
    if (!confirm(`Excluir o plano "${p.name}"? Essa ação não pode ser desfeita.`)) return
    setDeletingId(p.id)
    try {
      await deletePlanAdmin(p.id)
      toast({ title: 'Plano excluído.' })
      await load()
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro ao excluir o plano.'
      toast({ title: 'Não foi possível excluir', description: message, variant: 'destructive' })
    } finally {
      setDeletingId(null)
    }
  }

  const setField = (patch: Partial<PlanFormState>) => setForm((prev) => ({ ...prev, ...patch }))

  return (
    <div className="min-h-dvh bg-background">
      <div className="mx-auto w-full max-w-5xl space-y-6 p-4 md:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
              <Link to="/app/admin/pagamentos">
                <ArrowLeft className="mr-2 h-4 w-4" /> Voltar aos pagamentos
              </Link>
            </Button>
            <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight md:text-3xl">
              <Tags className="h-6 w-6 text-primary" /> Gestão de planos
            </h1>
            <p className="text-sm text-muted-foreground">
              Catálogo que alimenta o checkout e o seletor de planos (coleção asaas_plans). Preços
              em reais; armazenados em centavos.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
              <RefreshCw className="mr-2 h-4 w-4" /> Atualizar
            </Button>
            <Button size="sm" onClick={openCreate}>
              <Plus className="mr-2 h-4 w-4" /> Novo plano
            </Button>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Planos cadastrados</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex items-center justify-center py-10 text-muted-foreground">
                <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Carregando planos…
              </div>
            ) : plans.length === 0 ? (
              <p className="py-6 text-sm text-muted-foreground">
                Nenhum plano cadastrado. O checkout usa o catálogo padrão (Pro/Max) como fallback.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Plano</TableHead>
                      <TableHead>Slug</TableHead>
                      <TableHead>Mensal</TableHead>
                      <TableHead>Anual</TableHead>
                      <TableHead>Benefícios</TableHead>
                      <TableHead>Ativo</TableHead>
                      <TableHead className="text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {[...plans]
                      .sort((a, b) => a.sort_order - b.sort_order)
                      .map((p) => (
                        <TableRow key={p.id}>
                          <TableCell className="font-medium">
                            {p.name}
                            <span className="ml-2 text-xs text-muted-foreground">
                              #{p.sort_order}
                            </span>
                          </TableCell>
                          <TableCell>
                            <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{p.slug}</code>
                          </TableCell>
                          <TableCell>{formatBRL(p.monthly_price / 100)}</TableCell>
                          <TableCell>{formatBRL(p.yearly_price / 100)}</TableCell>
                          <TableCell className="max-w-56 truncate text-xs text-muted-foreground">
                            {p.features.length > 0 ? p.features.join(' · ') : '—'}
                          </TableCell>
                          <TableCell>
                            <Switch
                              checked={p.is_active}
                              onCheckedChange={() => void handleToggleActive(p)}
                              aria-label={`Ativar ou desativar o plano ${p.name}`}
                            />
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => openEdit(p)}
                                aria-label={`Editar plano ${p.name}`}
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => void handleDelete(p)}
                                disabled={deletingId === p.id}
                                aria-label={`Excluir plano ${p.name}`}
                              >
                                {deletingId === p.id ? (
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                  <Trash2 className="h-4 w-4 text-destructive" />
                                )}
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                  </TableBody>
                </Table>
              </div>
            )}
            {plans.some((p) => !p.is_active) && (
              <p className="mt-3 text-xs text-muted-foreground">
                Planos inativos não aparecem no checkout nem no seletor "Mudar de plano".
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Dialog criar/editar plano */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingId ? 'Editar plano' : 'Novo plano'}</DialogTitle>
            <DialogDescription>
              O slug identifica o plano no checkout (ex.: pro, max). Benefícios: um por linha.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="plan-slug">Slug</Label>
                <Input
                  id="plan-slug"
                  value={form.slug}
                  onChange={(e) => setField({ slug: e.target.value })}
                  placeholder="pro"
                  autoComplete="off"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="plan-name">Nome</Label>
                <Input
                  id="plan-name"
                  value={form.name}
                  onChange={(e) => setField({ name: e.target.value })}
                  placeholder="Pro"
                  autoComplete="off"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="plan-monthly">Preço mensal (R$)</Label>
                <Input
                  id="plan-monthly"
                  value={form.monthly}
                  onChange={(e) => setField({ monthly: e.target.value })}
                  placeholder="69,90"
                  inputMode="decimal"
                  autoComplete="off"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="plan-yearly">Preço anual (R$)</Label>
                <Input
                  id="plan-yearly"
                  value={form.yearly}
                  onChange={(e) => setField({ yearly: e.target.value })}
                  placeholder="578,76"
                  inputMode="decimal"
                  autoComplete="off"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="plan-sort">Ordem de exibição</Label>
                <Input
                  id="plan-sort"
                  value={form.sortOrder}
                  onChange={(e) => setField({ sortOrder: e.target.value })}
                  inputMode="numeric"
                  autoComplete="off"
                />
              </div>
              <div className="flex items-center gap-2 pt-6">
                <Switch
                  id="plan-active"
                  checked={form.isActive}
                  onCheckedChange={(v) => setField({ isActive: v })}
                />
                <Label htmlFor="plan-active">Plano ativo</Label>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="plan-features">Benefícios (um por linha)</Label>
              <Textarea
                id="plan-features"
                value={form.featuresText}
                onChange={(e) => setField({ featuresText: e.target.value })}
                rows={5}
                placeholder={'800 créditos por mês\nGeração e Edição com IA'}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={saving}>
              Cancelar
            </Button>
            <Button onClick={() => void handleSave()} disabled={saving}>
              {saving ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Salvando…
                </>
              ) : editingId ? (
                'Salvar alterações'
              ) : (
                'Criar plano'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
