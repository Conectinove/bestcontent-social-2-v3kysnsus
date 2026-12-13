import { useEffect, useMemo, useState } from 'react'
import { BadgeCheck, Ban, CheckCircle2, Eye, Search, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { CertificateDialog, formatCertificateDate } from '@/components/courses/CertificateView'
import {
  listAllCertificates,
  setCertificatePaid,
  setCertificateRevoked,
} from '@/services/course-certificates'
import type { CourseCertificate } from '@/services/course-certificates'
import { useToast } from '@/hooks/use-toast'

type StatusFilter = 'todos' | 'validos' | 'revogados'

/**
 * IssuedCertificatesPanel — lista ADMINISTRATIVA de todos os certificados
 * emitidos na plataforma (course_certificates), exibida na aba "Cursos" dos
 * Labs (só admins). Permite buscar por aluno, filtrar por curso e por estado
 * (válido/revogado), abrir o diálogo imprimível e REVOGAR/REATIVAR via
 * /backend/v1/certificates/revoke (hook certificate_revoke.js, admin-only).
 */
export function IssuedCertificatesPanel() {
  const [certificates, setCertificates] = useState<CourseCertificate[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [studentQuery, setStudentQuery] = useState('')
  const [courseFilter, setCourseFilter] = useState('todos')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('todos')
  const [activeCert, setActiveCert] = useState<CourseCertificate | null>(null)
  const [certOpen, setCertOpen] = useState(false)

  // Estado do diálogo de revogação/reativação (cert + qual ação).
  const [revokeTarget, setRevokeTarget] = useState<CourseCertificate | null>(null)
  const [revokeMode, setRevokeMode] = useState<'revogar' | 'reativar'>('revogar')
  const [revokeReason, setRevokeReason] = useState('')
  const [revokeBusy, setRevokeBusy] = useState(false)

  // Estado do diálogo de pagamento (migration 0289 — link de pagamento manual).
  const [payTarget, setPayTarget] = useState<CourseCertificate | null>(null)
  const [payMode, setPayMode] = useState<'marcar' | 'reverter'>('marcar')
  const [payBusy, setPayBusy] = useState(false)

  const { toast } = useToast()

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const rows = await listAllCertificates()
      setCertificates(rows)
    } catch (err) {
      console.error('[IssuedCertificatesPanel] Falha ao carregar certificados:', err)
      setError('Não foi possível carregar os certificados emitidos.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const courseOptions = useMemo(() => {
    const map = new Map<string, string>()
    for (const c of certificates) {
      const id = c.course
      const title = c.expand?.course?.title || c.course_title || 'Curso'
      if (!map.has(id)) map.set(id, title)
    }
    return Array.from(map.entries())
  }, [certificates])

  const filtered = useMemo(() => {
    const q = studentQuery.trim().toLocaleLowerCase('pt-BR')
    return certificates.filter((c) => {
      if (statusFilter === 'validos' && c.revoked) return false
      if (statusFilter === 'revogados' && !c.revoked) return false
      if (courseFilter !== 'todos' && c.course !== courseFilter) return false
      if (!q) return true
      const name = (c.user_name || c.expand?.user?.name || '').toLocaleLowerCase('pt-BR')
      return name.includes(q)
    })
  }, [certificates, studentQuery, courseFilter, statusFilter])

  const revokedCount = certificates.filter((c) => c.revoked).length

  const openPayDialog = (cert: CourseCertificate) => {
    setPayTarget(cert)
    setPayMode(cert.paid ? 'reverter' : 'marcar')
  }

  const confirmPay = async () => {
    if (!payTarget) return
    setPayBusy(true)
    try {
      await setCertificatePaid(payTarget.code, payMode === 'marcar')
      setCertificates((prev) =>
        prev.map((c) =>
          c.id === payTarget.id
            ? {
                ...c,
                paid: payMode === 'marcar',
                paid_at: payMode === 'marcar' ? new Date().toISOString() : undefined,
              }
            : c,
        ),
      )
      toast({
        title: payMode === 'marcar' ? 'Pagamento confirmado' : 'Pagamento revertido',
        description:
          payMode === 'marcar'
            ? `O certificado ${payTarget.code} foi marcado como pago.`
            : `O certificado ${payTarget.code} voltou para pagamento pendente.`,
      })
      setPayTarget(null)
    } catch (err) {
      console.error('[IssuedCertificatesPanel] Falha ao atualizar pagamento:', err)
      toast({
        title: 'Erro ao atualizar pagamento',
        description: 'Tente novamente em instantes.',
        variant: 'destructive',
      })
    } finally {
      setPayBusy(false)
    }
  }

  const openCert = (cert: CourseCertificate) => {
    setActiveCert(cert)
    setCertOpen(true)
  }

  const openRevokeDialog = (cert: CourseCertificate) => {
    setRevokeTarget(cert)
    setRevokeMode(cert.revoked ? 'reativar' : 'revogar')
    setRevokeReason('')
  }

  const confirmRevoke = async () => {
    if (!revokeTarget) return
    setRevokeBusy(true)
    try {
      await setCertificateRevoked(revokeTarget.code, revokeMode === 'revogar', revokeReason)
      setCertificates((prev) =>
        prev.map((c) =>
          c.id === revokeTarget.id
            ? {
                ...c,
                revoked: revokeMode === 'revogar',
                revoked_at: revokeMode === 'revogar' ? new Date().toISOString() : undefined,
                revoke_reason: revokeMode === 'revogar' ? revokeReason : undefined,
              }
            : c,
        ),
      )
      toast({
        title: revokeMode === 'revogar' ? 'Certificado revogado' : 'Certificado reativado',
        description:
          revokeMode === 'revogar'
            ? `O certificado ${revokeTarget.code} não passa mais na verificação pública como válido.`
            : `O certificado ${revokeTarget.code} volta a ser considerado válido.`,
      })
      setRevokeTarget(null)
    } catch (err) {
      console.error('[IssuedCertificatesPanel] Falha ao atualizar certificado:', err)
      toast({
        title: 'Erro ao atualizar certificado',
        description: 'Tente novamente em instantes.',
        variant: 'destructive',
      })
    } finally {
      setRevokeBusy(false)
    }
  }

  return (
    <Card className="rounded-2xl border-border/80 bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <ShieldCheck className="h-5 w-5 text-primary" aria-hidden="true" />
        <h2 className="text-base font-bold">Certificados emitidos</h2>
        <Badge variant="secondary" className="ml-1 font-mono text-[11px]">
          {certificates.length}
        </Badge>
        {revokedCount > 0 && (
          <Badge variant="destructive" className="font-mono text-[11px]">
            {revokedCount} revogado{revokedCount > 1 ? 's' : ''}
          </Badge>
        )}
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        Lista administrativa de todos os certificados da plataforma. Revogar marca o certificado
        como inválido na verificação pública; a operação pode ser desfeita com Reativar.
      </p>

      {/* Busca + filtros */}
      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            value={studentQuery}
            onChange={(e) => setStudentQuery(e.target.value)}
            placeholder="Buscar por nome do aluno"
            aria-label="Buscar por nome do aluno"
            className="pl-9"
          />
        </div>
        <select
          value={courseFilter}
          onChange={(e) => setCourseFilter(e.target.value)}
          aria-label="Filtrar por curso"
          className="h-9 rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="todos">Todos os cursos</option>
          {courseOptions.map(([id, title]) => (
            <option key={id} value={id}>
              {title}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
          aria-label="Filtrar por estado do certificado"
          className="h-9 rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="todos">Todos os estados</option>
          <option value="validos">Somente válidos</option>
          <option value="revogados">Somente revogados</option>
        </select>
      </div>

      {loading ? (
        <div className="mt-4 space-y-2">
          <Skeleton className="h-14 w-full rounded-xl" />
          <Skeleton className="h-14 w-full rounded-xl" />
          <Skeleton className="h-14 w-full rounded-xl" />
        </div>
      ) : error ? (
        <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-3">
          <p className="text-sm text-destructive">{error}</p>
          <Button size="sm" variant="outline" onClick={() => void load()}>
            Tentar novamente
          </Button>
        </div>
      ) : filtered.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">
          {certificates.length === 0
            ? 'Nenhum certificado emitido ainda — eles aparecem aqui quando um aluno conclui 100% de um curso.'
            : 'Nenhum certificado corresponde aos filtros atuais.'}
        </p>
      ) : (
        <ul className="mt-4 space-y-2">
          {filtered.map((cert) => (
            <li
              key={cert.id}
              className={
                cert.revoked
                  ? 'flex flex-wrap items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-3'
                  : 'flex flex-wrap items-center gap-3 rounded-xl border border-border/80 bg-background p-3'
              }
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-sm font-semibold">
                    {cert.expand?.user?.name || cert.user_name || 'Aluno'}
                  </p>
                  {cert.revoked ? (
                    <Badge variant="destructive" className="text-[11px]">
                      Revogado
                    </Badge>
                  ) : (
                    <Badge
                      variant="outline"
                      className="border-emerald-500/50 text-[11px] text-emerald-700 dark:text-emerald-400"
                    >
                      Válido
                    </Badge>
                  )}
                  {cert.payment_required &&
                    (cert.paid ? (
                      <Badge
                        variant="outline"
                        className="border-emerald-500/50 text-[11px] text-emerald-700 dark:text-emerald-400"
                      >
                        Pago{cert.paid_at ? ` · ${formatCertificateDate(cert.paid_at)}` : ''}
                      </Badge>
                    ) : (
                      <Badge
                        variant="outline"
                        className="border-amber-500/50 text-[11px] text-amber-700"
                      >
                        Pagamento pendente
                      </Badge>
                    ))}
                </div>
                <p className="truncate text-xs text-muted-foreground">
                  {cert.expand?.course?.title || cert.course_title || 'Curso'} · Emitido em{' '}
                  {formatCertificateDate(cert.completed_at || cert.created)}
                </p>
                {cert.code && (
                  <p className="truncate font-mono text-[11px] text-muted-foreground">
                    {cert.code}
                  </p>
                )}
                {cert.revoked && cert.revoked_at && (
                  <p className="mt-1 text-[11px] font-medium text-destructive">
                    Revogado em {formatCertificateDate(cert.revoked_at)}
                    {cert.revoke_reason ? ` · Motivo: ${cert.revoke_reason}` : ' · Sem motivo'}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => openCert(cert)}
                  aria-label={`Ver certificado de ${cert.expand?.user?.name || cert.user_name || 'aluno'}`}
                >
                  <Eye className="h-4 w-4" aria-hidden="true" />
                  Ver
                </Button>
                {cert.payment_required && (
                  <Button size="sm" variant="outline" onClick={() => openPayDialog(cert)}>
                    {cert.paid ? (
                      <>
                        <Ban className="h-4 w-4" aria-hidden="true" />
                        Reverter
                      </>
                    ) : (
                      <>
                        <BadgeCheck className="h-4 w-4" aria-hidden="true" />
                        Marcar como pago
                      </>
                    )}
                  </Button>
                )}
                <Button
                  size="sm"
                  variant={cert.revoked ? 'outline' : 'destructive'}
                  onClick={() => openRevokeDialog(cert)}
                >
                  {cert.revoked ? (
                    <>
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      Reativar
                    </>
                  ) : (
                    <>
                      <Ban className="h-4 w-4" aria-hidden="true" />
                      Revogar
                    </>
                  )}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {/* Diálogo imprimível do certificado (mesmo da página do curso / perfil). */}
      <CertificateDialog cert={activeCert} open={certOpen} onOpenChange={setCertOpen} />

      {/* Diálogo de confirmação de revogação / reativação. */}
      <Dialog
        open={revokeTarget !== null}
        onOpenChange={(open) => {
          if (!open) setRevokeTarget(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {revokeMode === 'revogar' ? (
                <>
                  <Ban className="h-5 w-5 text-destructive" aria-hidden="true" />
                  Revogar certificado
                </>
              ) : (
                <>
                  <BadgeCheck className="h-5 w-5 text-emerald-600" aria-hidden="true" />
                  Reativar certificado
                </>
              )}
            </DialogTitle>
            <DialogDescription>
              {revokeMode === 'revogar'
                ? 'O certificado deixará de aparecer como válido na verificação pública. O aluno continua podendo vê-lo no perfil, marcado como revogado. Essa ação pode ser desfeita com Reativar.'
                : 'O certificado voltará a ser considerado válido na verificação pública e no perfil do aluno.'}
            </DialogDescription>
          </DialogHeader>

          {revokeTarget && (
            <div className="rounded-xl border border-border/80 bg-muted/40 p-3 text-sm">
              <p className="font-semibold">
                {revokeTarget.expand?.user?.name || revokeTarget.user_name || 'Aluno'}
              </p>
              <p className="text-xs text-muted-foreground">
                {revokeTarget.expand?.course?.title || revokeTarget.course_title || 'Curso'} ·{' '}
                <span className="font-mono">{revokeTarget.code}</span>
              </p>
            </div>
          )}

          {revokeMode === 'revogar' && (
            <div className="space-y-1.5">
              <Label htmlFor="revoke-reason">Motivo da revogação (opcional)</Label>
              <Textarea
                id="revoke-reason"
                value={revokeReason}
                onChange={(e) => setRevokeReason(e.target.value)}
                placeholder="Ex.: fraude comprovada na conclusão, solicitação do aluno, erro de emissão…"
                rows={3}
                maxLength={500}
              />
              <p className="text-[11px] text-muted-foreground">
                Aparece na listagem admin e na verificação pública (até 500 caracteres).
              </p>
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button variant="ghost" onClick={() => setRevokeTarget(null)} disabled={revokeBusy}>
              Cancelar
            </Button>
            <Button
              variant={revokeMode === 'revogar' ? 'destructive' : 'default'}
              onClick={() => void confirmRevoke()}
              disabled={revokeBusy}
            >
              {revokeBusy
                ? 'Salvando…'
                : revokeMode === 'revogar'
                  ? 'Revogar certificado'
                  : 'Reativar certificado'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Diálogo de confirmação de pagamento (marcar como pago / reverter). */}
      <Dialog
        open={payTarget !== null}
        onOpenChange={(open) => {
          if (!open) setPayTarget(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {payMode === 'marcar' ? (
                <>
                  <BadgeCheck className="h-5 w-5 text-emerald-600" aria-hidden="true" />
                  Marcar pagamento como confirmado
                </>
              ) : (
                <>
                  <Ban className="h-5 w-5 text-amber-600" aria-hidden="true" />
                  Reverter pagamento
                </>
              )}
            </DialogTitle>
            <DialogDescription>
              {payMode === 'marcar'
                ? 'O certificado passará a aparecer como pago (para o admin) e o aviso de pagamento pendente sai da verificação pública e do perfil do aluno.'
                : 'O certificado voltará a aparecer como pagamento pendente na verificação pública e no perfil do aluno.'}
            </DialogDescription>
          </DialogHeader>

          {payTarget && (
            <div className="rounded-xl border border-border/80 bg-muted/40 p-3 text-sm">
              <p className="font-semibold">
                {payTarget.expand?.user?.name || payTarget.user_name || 'Aluno'}
              </p>
              <p className="text-xs text-muted-foreground">
                {payTarget.expand?.course?.title || payTarget.course_title || 'Curso'} ·{' '}
                <span className="font-mono">{payTarget.code}</span>
              </p>
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button variant="ghost" onClick={() => setPayTarget(null)} disabled={payBusy}>
              Cancelar
            </Button>
            <Button onClick={() => void confirmPay()} disabled={payBusy}>
              {payBusy
                ? 'Salvando…'
                : payMode === 'marcar'
                  ? 'Confirmar pagamento'
                  : 'Reverter pagamento'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
