import { useEffect, useMemo, useState } from 'react'
import { Award, Copy, ExternalLink, Loader2, Search, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/hooks/use-toast'
import { listAllCertificates } from '@/services/course-certificates'
import type { CourseCertificate } from '@/services/course-certificates'
import { CertificateDialog, formatCertificateDate } from '@/components/courses/CertificateView'

/**
 * IssuedCertificatesPanel — lista ADMINISTRATIVA de todos os certificados
 * emitidos na plataforma (course_certificates, de todos os alunos), dentro da
 * aba "Cursos" do Labs (/app/labs), onde o dono de curso/professor já gerencia
 * o catálogo e emite certificados. Diferente da seção "Meus certificados" do
 * perfil do aluno, que lista só os do usuário logado.
 *
 * Cada item mostra nome do aluno, curso, data de emissão e código de
 * verificação, com atalho para a verificação pública
 * (/verificar-certificado/{codigo}) e para o diálogo imprimível existente
 * (CertificateView).
 */
export function IssuedCertificatesPanel() {
  const { toast } = useToast()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [certificates, setCertificates] = useState<CourseCertificate[]>([])

  const [nameSearch, setNameSearch] = useState('')
  const [courseFilter, setCourseFilter] = useState<string>('all')
  const [courseSearch, setCourseSearch] = useState('')
  const [certOpen, setCertOpen] = useState(false)
  const [activeCert, setActiveCert] = useState<CourseCertificate | null>(null)

  useEffect(() => {
    let alive = true
    setLoading(true)
    setError(null)
    listAllCertificates()
      .then((rows) => {
        if (alive) setCertificates(rows)
      })
      .catch(() => {
        if (alive) setError('Não foi possível carregar os certificados emitidos.')
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [])

  // Cursos distintos que já têm certificado emitido (para o filtro), com
  // contagem por curso.
  const courseOptions = useMemo(() => {
    const map = new Map<string, string>()
    for (const cert of certificates) {
      const title = cert.expand?.course?.title || cert.course_title || 'Curso'
      if (!map.has(cert.course)) map.set(cert.course, title)
    }
    return Array.from(map.entries())
      .map(([id, title]) => ({ id, title }))
      .sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'))
  }, [certificates])

  const filtered = useMemo(() => {
    const qName = nameSearch.trim().toLowerCase()
    const qCourse = courseSearch.trim().toLowerCase()
    return certificates.filter((cert) => {
      if (courseFilter !== 'all' && cert.course !== courseFilter) return false
      const studentName = cert.expand?.user?.name || cert.user_name || ''
      if (qName && !studentName.toLowerCase().includes(qName)) return false
      if (qCourse) {
        const courseTitle = (cert.expand?.course?.title || cert.course_title || '').toLowerCase()
        if (!courseTitle.includes(qCourse)) return false
      }
      return true
    })
  }, [certificates, nameSearch, courseFilter, courseSearch])

  const hasFilters =
    nameSearch.trim() !== '' || courseFilter !== 'all' || courseSearch.trim() !== ''

  const clearFilters = () => {
    setNameSearch('')
    setCourseFilter('all')
    setCourseSearch('')
  }

  const openCert = (cert: CourseCertificate) => {
    setActiveCert(cert)
    setCertOpen(true)
  }

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code)
      toast({ title: 'Código copiado', description: code })
    } catch {
      toast({ variant: 'destructive', title: 'Não foi possível copiar o código.' })
    }
  }

  return (
    <section aria-labelledby="issued-certificates-heading" className="space-y-3 pt-2">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h2
          id="issued-certificates-heading"
          className="text-lg font-semibold flex items-center gap-2"
        >
          <Award className="h-5 w-5 text-primary" aria-hidden="true" />
          Certificados emitidos
        </h2>
        <Badge variant="secondary" className="text-xs">
          {filtered.length} de {certificates.length} emitido(s)
        </Badge>
      </div>
      <p className="text-xs text-muted-foreground">
        Todos os certificados da plataforma, de todos os alunos. Compartilhe o código para
        verificação pública em /verificar-certificado/{'{'}código{'}'}.
      </p>

      {/* Busca por nome do aluno + filtro/busca por curso */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Users
            className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            value={nameSearch}
            onChange={(e) => setNameSearch(e.target.value)}
            placeholder="Buscar por nome do aluno…"
            className="pl-8"
            aria-label="Buscar certificados por nome do aluno"
            autoComplete="off"
          />
        </div>
        <Select value={courseFilter} onValueChange={setCourseFilter}>
          <SelectTrigger className="w-full sm:w-52" aria-label="Filtrar por curso">
            <SelectValue placeholder="Todos os cursos" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os cursos</SelectItem>
            {courseOptions.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="relative flex-1">
          <Search
            className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            value={courseSearch}
            onChange={(e) => setCourseSearch(e.target.value)}
            placeholder="Buscar por curso…"
            className="pl-8"
            aria-label="Buscar certificados por curso"
            autoComplete="off"
          />
        </div>
      </div>

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-24 w-full rounded-xl" />
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-destructive/40 bg-destructive/5 p-6 text-center text-sm text-destructive">
          {error}
        </div>
      ) : certificates.length === 0 ? (
        <Card className="rounded-2xl p-8 text-center">
          <Award className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden="true" />
          <p className="mt-3 text-sm font-medium">Nenhum certificado emitido ainda</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Certificados são gerados automaticamente quando um aluno conclui 100% de um curso.
          </p>
        </Card>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-8 text-center">
          <p className="text-sm font-medium">Nenhum certificado corresponde aos filtros atuais</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-3 rounded-xl"
            onClick={clearFilters}
          >
            Limpar filtros
          </Button>
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2" aria-label="Certificados emitidos na plataforma">
          {filtered.map((cert) => {
            const studentName = cert.expand?.user?.name || cert.user_name || 'Aluno(a)'
            const courseTitle = cert.expand?.course?.title || cert.course_title || 'Curso'
            return (
              <li key={cert.id}>
                <Card className="flex h-full flex-col gap-2 rounded-xl border-primary/30 bg-primary/5 p-4">
                  <div className="flex items-start gap-3">
                    <Award className="h-8 w-8 shrink-0 text-primary" aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{studentName}</p>
                      <p className="truncate text-xs text-muted-foreground">{courseTitle}</p>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Emitido em {formatCertificateDate(cert.completed_at || cert.created)}
                  </p>
                  {cert.code && (
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="truncate font-mono text-[11px] text-muted-foreground"
                        title={cert.code}
                      >
                        {cert.code}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 shrink-0"
                        onClick={() => void copyCode(cert.code)}
                        aria-label={`Copiar código de verificação ${cert.code}`}
                      >
                        <Copy className="h-3 w-3" aria-hidden="true" />
                      </Button>
                    </div>
                  )}
                  <div className="mt-auto flex items-center gap-2 pt-1">
                    {cert.code && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="rounded-xl text-xs"
                        onClick={() =>
                          window.open(
                            `/verificar-certificado/${encodeURIComponent(cert.code)}`,
                            '_blank',
                          )
                        }
                      >
                        <ExternalLink className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
                        Verificar
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="rounded-xl text-xs"
                      onClick={() => openCert(cert)}
                    >
                      Ver certificado
                    </Button>
                  </div>
                </Card>
              </li>
            )
          })}
        </ul>
      )}

      <CertificateDialog cert={activeCert} open={certOpen} onOpenChange={setCertOpen} />
    </section>
  )
}
