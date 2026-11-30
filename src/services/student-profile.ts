import pb from '@/lib/pocketbase/client'
import type { CtLabsCourse } from '@/services/ctlabs-courses'
import type { CourseProgress } from '@/services/course-progress'
import type { CourseCertificate } from '@/services/course-certificates'
import type { CourseReview } from '@/services/course-reviews'

/**
 * student-profile.ts — agregação para a página "Meu Perfil" do aluno
 * (/app/meu-perfil): cursos com progresso (com % e certificado), média das
 * avaliações dadas. Tudo persistido no PocketBase (0151/0155/0156).
 */

export interface StudentCourseEnrollment {
  course: CtLabsCourse | null
  courseId: string
  progress: CourseProgress
  certificate: CourseCertificate | null
  /** Avaliação que o aluno deu ao curso (0 = sem avaliação). */
  myRating: number
}

export interface StudentProfileData {
  enrollments: StudentCourseEnrollment[]
  /** Média das notas que o aluno deu (0 quando sem avaliações). */
  reviewsAverage: number
  reviewsCount: number
}

function mapReview(rec: Record<string, unknown>): CourseReview {
  return rec as unknown as CourseReview
}

export async function loadStudentProfile(userId: string): Promise<StudentProfileData> {
  const [progressRows, reviewRows] = await Promise.all([
    pb.collection('course_progress').getFullList({
      filter: `user = "${userId}"`,
      sort: '-updated',
    }),
    pb.collection('course_reviews').getFullList({
      filter: `user = "${userId}"`,
      fields: 'id,course,user,rating,comment,created,updated',
      sort: '-created',
    }),
  ])

  const progresses = progressRows as unknown as CourseProgress[]
  const reviews = (reviewRows as unknown as Record<string, unknown>[]).map(mapReview)

  // Certificados do aluno, indexados por curso
  const certRows = (await pb.collection('course_certificates').getFullList({
    filter: `user = "${userId}"`,
    sort: '-completed_at',
  })) as unknown as CourseCertificate[]
  const certByCourse = new Map<string, CourseCertificate>()
  for (const cert of certRows) {
    if (cert.course && !certByCourse.has(cert.course)) certByCourse.set(cert.course, cert)
  }

  // Cursos referenciados (mesmo os não publicados — o aluno já entrou neles)
  const courseIds = Array.from(
    new Set([...progresses.map((p) => p.course), ...reviews.map((r) => String(r.course))]),
  ).filter(Boolean)
  const courseById = new Map<string, CtLabsCourse>()
  for (const id of courseIds) {
    try {
      const rec = await pb.collection('ctlabs_courses').getOne(id)
      const c = rec as unknown as CtLabsCourse
      courseById.set(id, { ...c, items: Array.isArray(c.items) ? c.items : [] })
    } catch {
      // curso excluído — mantém linha com course=null para o aluno não perder o histórico
    }
  }

  const ratingByCourse = new Map<string, number>()
  let ratingSum = 0
  let ratingCount = 0
  for (const r of reviews) {
    const courseId = String(r.course || '')
    const rating = Number(r.rating || 0)
    if (!courseId || !rating) continue
    if (!ratingByCourse.has(courseId)) {
      ratingByCourse.set(courseId, rating)
      ratingSum += rating
      ratingCount += 1
    }
  }

  const enrollments: StudentCourseEnrollment[] = progresses.map((p) => ({
    course: courseById.get(p.course) || null,
    courseId: p.course,
    progress: p,
    certificate: certByCourse.get(p.course) || null,
    myRating: ratingByCourse.get(p.course) || 0,
  }))

  // Linhas de avaliações em cursos sem progresso também entram (aluno avaliou mas não marcou aula)
  for (const r of reviews) {
    const courseId = String(r.course || '')
    if (!courseId || progresses.some((p) => p.course === courseId)) continue
    enrollments.push({
      course: courseById.get(courseId) || null,
      courseId,
      progress: {
        id: '',
        course: courseId,
        user: userId,
        completed_items: [],
        percent: 0,
      },
      certificate: certByCourse.get(courseId) || null,
      myRating: ratingByCourse.get(courseId) || 0,
    })
  }

  return {
    enrollments,
    reviewsAverage: ratingCount ? Math.round((ratingSum / ratingCount) * 10) / 10 : 0,
    reviewsCount: ratingCount,
  }
}
