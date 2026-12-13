import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Award, GraduationCap } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import {
  CertificateDialog,
  formatCertificateDate,
  useCertificateLayout,
} from '@/components/courses/CertificateView'
import type { CourseCertificate } from '@/services/course-certificates'

interface MyCertificatesSectionProps {
  /** true enquanto os certificados do aluno ainda estão carregando. */
  loading: boolean
  /** Certificados emitidos para o usuário logado (course_certificates). */
  certificates: CourseCertificate[]
}

/**
 * MyCertificatesSection — seção "Meus certificados" do perfil do aluno
 * (/app/meu-perfil). Lista os registros de course_certificates do usuário
 * (nome do curso, data de emissão e código de verificação) e abre o mesmo
 * diálogo imprimível da página do curso (CertificateView), com o LAYOUT
 * PERSONALIZADO dos Labs (certificate_layout, 0287): cores, logo, textos e
 * assinatura — tanto na tela quanto no PDF impresso. Estado vazio amigável
 * quando o aluno ainda não concluiu nenhum curso.
 */
export function MyCertificatesSection({ loading, certificates }: MyCertificatesSectionProps) {
  const [certOpen, setCertOpen] = useState(false)
  const [activeCert, setActiveCert] = useState<CourseCertificate | null>(null)
  // Layout personalizado carregado uma vez (cache de sessão em CertificateView)
  // e passado ao diálogo — mesma integração de MyCoursesPage/CourseDetailPage.
  const certificateLayout = useCertificateLayout()

  // Garante que o diálogo feche junto com a desmontagem da seção (troca de rota/logout)
  useEffect(() => () => setCertOpen(false), [])

  return (
    <section aria-labelledby="my-certificates-heading" className="space-y-3">
      <h2 id="my-certificates-heading" className="text-lg font-semibold">
        Meus certificados
      </h2>

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Skeleton className="h-20 w-full rounded-xl" />
          <Skeleton className="mt-4 h-20 w-full rounded-xl sm:mt-0" />
        </div>
      ) : certificates.length === 0 ? (
        <Card className="rounded-2xl p-8 text-center">
          <GraduationCap className="mx-auto h-8 w-8 text-muted-foreground" />
          <p className="mt-3 text-sm font-medium">Nenhum certificado ainda</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Conclua um curso para ganhar seu primeiro certificado.
          </p>
          <Button asChild className="mt-4 rounded-xl">
            <Link to="/app/meus-cursos">Ir para meus cursos</Link>
          </Button>
        </Card>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {certificates.map((cert) => (
            <li key={cert.id}>
              <Card className="flex h-full items-center gap-3 rounded-xl border-primary/30 bg-primary/5 p-4">
                <Award className="h-8 w-8 shrink-0 text-primary" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-semibold">
                      {cert.expand?.course?.title || cert.course_title}
                    </p>
                    {cert.revoked && (
                      <Badge variant="destructive" className="text-[10px]">
                        Revogado
                      </Badge>
                    )}
                    {!cert.revoked && cert.payment_required && !cert.paid && (
                      <Badge
                        variant="outline"
                        className="border-amber-500/50 text-[10px] text-amber-700"
                      >
                        Pagamento pendente
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Emitido em {formatCertificateDate(cert.completed_at || cert.created)}
                  </p>
                  {cert.code && (
                    <p className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">
                      {cert.code}
                    </p>
                  )}
                  {cert.revoked && cert.revoked_at && (
                    <p className="mt-1 text-[11px] font-medium text-destructive">
                      Revogado em {formatCertificateDate(cert.revoked_at)}
                      {cert.revoke_reason ? ` · Motivo: ${cert.revoke_reason}` : ''}
                    </p>
                  )}
                </div>
                {cert.payment_required && !cert.paid && certificateLayout?.payment_url && (
                  <a
                    href={certificateLayout.payment_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-9 shrink-0 items-center justify-center whitespace-nowrap rounded-md border border-input bg-background px-3 text-sm font-medium shadow-sm transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    Pagar certificado
                  </a>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setActiveCert(cert)
                    setCertOpen(true)
                  }}
                >
                  Ver
                </Button>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <CertificateDialog
        cert={activeCert}
        open={certOpen}
        onOpenChange={setCertOpen}
        layout={certificateLayout}
      />
    </section>
  )
}
