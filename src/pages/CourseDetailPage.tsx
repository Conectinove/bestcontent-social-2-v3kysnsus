import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, GraduationCap, Star, BookOpen } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { getPublishedCourseBySlug, type CtLabsCourse } from '@/services/ctlabs-courses'

/**
 * Página de DETALHE público de um curso (/app/cursos/:slug): capa, categoria,
 * descrição e botão de ação. Só cursos publicados (404 amigável caso contrário).
 */
export default function CourseDetailPage() {
  const { slug } = useParams<{ slug: string }>()
  const [course, setCourse] = useState<CtLabsCourse | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let mounted = true
    setLoading(true)
    getPublishedCourseBySlug(slug || '')
      .then((row) => {
        if (mounted) setCourse(row)
      })
      .finally(() => {
        if (mounted) setLoading(false)
      })
    return () => {
      mounted = false
    }
  }, [slug])

  if (loading) {
    return (
      <div className="space-y-4 pb-12 animate-fade-in text-foreground">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="aspect-video w-full max-w-3xl rounded-2xl" />
        <Skeleton className="h-5 w-2/3" />
        <Skeleton className="h-4 w-1/2" />
      </div>
    )
  }

  if (!course) {
    return (
      <div className="pb-12 animate-fade-in text-foreground">
        <Card className="p-8 rounded-2xl text-center max-w-lg mx-auto">
          <BookOpen className="w-8 h-8 mx-auto text-muted-foreground" />
          <h1 className="mt-3 text-lg font-black">Curso não encontrado</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Ele pode ter sido despublicado ou removido do catálogo.
          </p>
          <Button asChild className="mt-4 rounded-xl" variant="outline">
            <Link to="/app/cursos">
              <ArrowLeft className="w-4 h-4" />
              Voltar ao catálogo
            </Link>
          </Button>
        </Card>
      </div>
    )
  }

  const actionUrl = course.link_url || '/app/cursos'

  return (
    <div className="space-y-5 pb-12 animate-fade-in text-foreground max-w-3xl">
      <Button asChild variant="ghost" size="sm" className="rounded-xl -ml-2">
        <Link to="/app/cursos">
          <ArrowLeft className="w-4 h-4" />
          Catálogo de Cursos
        </Link>
      </Button>

      <article className="space-y-4">
        <div className="relative aspect-video w-full rounded-2xl overflow-hidden border border-border/80 bg-muted">
          {course.thumb_url ? (
            <img
              src={course.thumb_url}
              alt={`Capa do curso ${course.title}`}
              width={1280}
              height={720}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-muted-foreground">
              <GraduationCap className="w-12 h-12" />
            </div>
          )}
        </div>

        <header className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            {course.category && (
              <Badge variant="outline" className="text-[10px] font-bold">
                {course.category}
              </Badge>
            )}
            {course.featured && (
              <Badge className="gap-1 bg-primary text-primary-foreground">
                <Star className="w-3 h-3" />
                Destaque
              </Badge>
            )}
          </div>
          <h1 className="text-2xl font-black tracking-tight">{course.title}</h1>
        </header>

        {course.description && (
          <p className="text-sm leading-relaxed text-muted-foreground whitespace-pre-line">
            {course.description}
          </p>
        )}

        <div className="pt-2">
          <Button asChild className="rounded-xl font-bold">
            <a
              href={actionUrl}
              {...(isExternal(actionUrl) ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
            >
              <BookOpen className="w-4 h-4" />
              Acessar curso
            </a>
          </Button>
        </div>
      </article>
    </div>
  )
}

function isExternal(url: string): boolean {
  return /^https?:\/\//i.test(url)
}
