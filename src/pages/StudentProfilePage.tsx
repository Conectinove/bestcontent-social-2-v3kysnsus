import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Award, BookOpen, GraduationCap, Star, User as UserIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Skeleton } from '@/components/ui/skeleton'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { useAuth } from '@/context/AuthContext'
import { loadStudentProfile, type StudentCourseEnrollment } from '@/services/student-profile'
import SubscriptionStatusCard from '@/components/profile/SubscriptionStatusCard'
import { CertificateDialog, formatCertificateDate } from '@/components/courses/CertificateView'
import type { CourseCertificate } from '@/services/course-certificates'

/**
 * Página "Meu Perfil" do aluno (/app/meu-perfil): dados do usuário, cursos com
 * progresso (com % e nota dada), certificados conquistados e média das
 * avaliações. Tudo carregado de course_progress/course_certificates/
 * course_reviews/ctlabs_courses (0151/0155/0156).
 */
export default function StudentProfilePage() {
  const { user, isAuthenticated } = useAuth()
  const [loading, setLoading] = useState(true)
  const [enrollments, setEnrollments] = useState<StudentCourseEnrollment[]>([])
  const [reviewsAverage, setReviewsAverage] = useState(0)
  const [reviewsCount, setReviewsCount] = useState(0)
  const [certOpen, setCertOpen] = useState(false)
  const [activeCert, setActiveCert] = useState<CourseCertificate | null>(null)

  useEffect(() => {
    let alive = true
    if (!isAuthenticated || !user) {
      setLoading(false)
      return
    }
    setLoading(true)
    loadStudentProfile(user.id)
      .then((data) => {
        if (!alive) return
        setEnrollments(data.enrollments)
        setReviewsAverage(data.reviewsAverage)
        setReviewsCount(data.reviewsCount)
      })
      .catch(() => {
        if (alive) setEnrollments([])
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [isAuthenticated, user])

  if (!isAuthenticated || !user) {
    return (
      <div className="pb-12 animate-fade-in text-foreground">
        <Card className="mx-auto max-w-lg rounded-2xl p-8 text-center">
          <UserIcon className="mx-auto h-8 w-8 text-muted-foreground" />
          <h1 className="mt-3 text-lg font-black">Entre na sua conta</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            O perfil do aluno mostra seus cursos, progresso e certificados.
          </p>
          <Button asChild className="mt-4 rounded-xl">
            <Link to="/auth/login">Fazer login</Link>
          </Button>
        </Card>
      </div>
    )
  }

  const certificates = enrollments.filter((e) => e.certificate)
  const name = user.name || user.email
  const initials = name.slice(0, 2).toUpperCase()

  return (
    <div className="space-y-6 pb-12 animate-fade-in text-foreground">
      {/* Cabeçalho do aluno */}
      <Card className="rounded-2xl p-6">
        <div className="flex flex-wrap items-center gap-4">
          <Avatar className="h-16 w-16">
            <AvatarImage src={user.avatar} alt={name} />
            <AvatarFallback>{initials}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-black tracking-tight">{name}</h1>
            <p className="text-sm text-muted-foreground">{user.email}</p>
          </div>
          <div className="flex gap-4 text-center">
            <div>
              <p className="text-2xl font-bold text-primary">{enrollments.length}</p>
              <p className="text-xs text-muted-foreground">Cursos</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-primary">{certificates.length}</p>
              <p className="text-xs text-muted-foreground">Certificados</p>
            </div>
            <div>
              <p className="flex items-center gap-1 text-2xl font-bold text-primary">
                <Star className="h-5 w-5 fill-amber-400 text-amber-400" />
                {reviewsAverage > 0 ? reviewsAverage.toFixed(1) : '—'}
              </p>
              <p className="text-xs text-muted-foreground">
                {reviewsCount > 0
                  ? `${reviewsCount} avaliação${reviewsCount > 1 ? 'ões' : ''}`
                  : 'Sem avaliações'}
              </p>
            </div>
          </div>
        </div>
      </Card>

      {/* Status da assinatura (dados reais de cobrança Asaas) — inclui próxima renovação */}
      <SubscriptionStatusCard />
      {user?.plan && user.plan !== 'free' && (
        <p className="text-xs text-muted-foreground -mt-3 px-1">
          A renovação da assinatura é automática na data exibida acima; os pagamentos ficam em{' '}
          <Link to="/app/pagamentos" className="underline underline-offset-2 hover:text-foreground">
            /app/pagamentos
          </Link>
          .
        </p>
      )}

      {/* Certificados conquistados */}
      {loading ? (
        <Skeleton className="h-24 w-full rounded-2xl" />
      ) : certificates.length > 0 ? (
        <section aria-labelledby="my-certs-heading" className="space-y-3">
          <h2 id="my-certs-heading" className="text-lg font-semibold">
            Certificados conquistados
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {certificates.map((e) => (
              <li key={e.certificate!.id}>
                <Card className="flex h-full items-center gap-3 rounded-xl border-primary/30 bg-primary/5 p-4">
                  <Award className="h-8 w-8 shrink-0 text-primary" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">
                      {e.course?.title || e.certificate!.course_title}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Concluído em{' '}
                      {formatCertificateDate(e.certificate!.completed_at || e.certificate!.created)}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setActiveCert(e.certificate)
                      setCertOpen(true)
                    }}
                  >
                    Ver
                  </Button>
                </Card>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* Meus cursos */}
      <section aria-labelledby="my-courses-heading" className="space-y-3">
        <h2 id="my-courses-heading" className="text-lg font-semibold">
          Meus cursos
        </h2>
        {loading ? (
          <div className="space-y-2">
            <Skeleton className="h-20 w-full rounded-xl" />
            <Skeleton className="h-20 w-full rounded-xl" />
          </div>
        ) : enrollments.length === 0 ? (
          <Card className="rounded-2xl p-8 text-center">
            <GraduationCap className="mx-auto h-8 w-8 text-muted-foreground" />
            <p className="mt-3 text-sm text-muted-foreground">
              Você ainda não começou nenhum curso. Explore o catálogo!
            </p>
            <Button asChild className="mt-4 rounded-xl">
              <Link to="/app/cursos">
                <BookOpen className="mr-1 h-4 w-4" />
                Ver catálogo
              </Link>
            </Button>
          </Card>
        ) : (
          <ul className="space-y-3">
            {enrollments.map((e) => (
              <li key={`${e.courseId}-${e.progress.id || 'rev'}`}>
                <Card className="rounded-xl p-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-semibold">
                          {e.course?.title || 'Curso removido do catálogo'}
                        </p>
                        {e.certificate && (
                          <Badge className="gap-1 bg-primary/15 text-primary" variant="secondary">
                            <Award className="h-3 w-3" /> Concluído
                          </Badge>
                        )}
                      </div>
                      <div className="mt-2 flex items-center gap-3">
                        <Progress
                          value={e.progress.percent}
                          className="h-2 flex-1"
                          aria-label={`${e.progress.percent}% concluído`}
                        />
                        <span className="text-xs font-semibold tabular-nums">
                          {e.progress.percent}%
                        </span>
                        {e.myRating > 0 && (
                          <span className="flex items-center gap-0.5 text-xs text-muted-foreground">
                            <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                            {e.myRating}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      {e.course ? (
                        <Button asChild size="sm" variant="outline">
                          <Link to={`/app/cursos/${e.course.slug}`}>Continuar</Link>
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      <CertificateDialog cert={activeCert} open={certOpen} onOpenChange={setCertOpen} />
    </div>
  )
}
