/**
 * Prazos planejados pelo aluno para aulas de curso (coleção course_deadlines,
 * migration 0170). 1 registro por (user, course, item_key). A data é escolhida
 * pelo aluno; "sent_to_calendar" marca se o evento já foi enviado ao Google
 * Calendar conectado DELE (conta do próprio usuário via app connectors).
 */
import { pb } from '@/lib/pocketbase/client'

export interface CourseDeadline {
  id: string
  course: string
  user: string
  item_key: string
  item_title: string
  due_date: string
  sent_to_calendar: boolean
  created: string
  updated: string
}

export interface CourseDeadlineCreateInput {
  course: string
  item_key: string
  item_title: string
  due_date: string
  sent_to_calendar?: boolean
}

export async function listCourseDeadlines(courseId: string): Promise<CourseDeadline[]> {
  const list = await pb.collection('course_deadlines').getList(1, 200, {
    filter: pb.filter('course = {:course} && user = {:user}', {
      course: courseId,
      user: pb.authStore.record?.id ?? '',
    }),
    sort: 'due_date',
  })
  return list.items as unknown as CourseDeadline[]
}

/** Todos os prazos futuros (>= hoje) do usuário logado, com o curso expandido. */
export async function listUpcomingDeadlines(): Promise<
  Array<CourseDeadline & { expand?: { course?: { title?: string; slug?: string } } }>
> {
  const userId = pb.authStore.record?.id
  if (!userId) return []
  const today = new Date()
  const from = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
  const list = await pb.collection('course_deadlines').getList(1, 50, {
    filter: pb.filter('user = {:user} && due_date >= {:from}', { user: userId, from }),
    sort: 'due_date',
    expand: 'course',
  })
  return list.items as unknown as Array<
    CourseDeadline & { expand?: { course?: { title?: string; slug?: string } } }
  >
}

/** Cria (ou atualiza) o prazo de uma aula do curso para o usuário logado. */
export async function upsertCourseDeadline(
  input: CourseDeadlineCreateInput,
): Promise<CourseDeadline> {
  const userId = pb.authStore.record?.id
  if (!userId) throw new Error('Usuário não autenticado')

  const existing = await pb
    .collection('course_deadlines')
    .getFullList({
      filter: pb.filter('user = {:user} && course = {:course} && item_key = {:item}', {
        user: userId,
        course: input.course,
        item: input.item_key,
      }),
    })
    .catch(() => [] as CourseDeadline[])

  if (existing.length > 0) {
    const rec = await pb.collection('course_deadlines').update(existing[0].id, {
      item_title: input.item_title,
      due_date: input.due_date,
      sent_to_calendar: input.sent_to_calendar ?? false,
    })
    return rec as unknown as CourseDeadline
  }

  const rec = await pb.collection('course_deadlines').create({
    user: userId,
    course: input.course,
    item_key: input.item_key,
    item_title: input.item_title,
    due_date: input.due_date,
    sent_to_calendar: input.sent_to_calendar ?? false,
  })
  return rec as unknown as CourseDeadline
}

/** Marca/desmarca o envio ao Google Calendar. */
export async function markDeadlineSent(id: string, sent: boolean): Promise<void> {
  await pb.collection('course_deadlines').update(id, { sent_to_calendar: sent })
}
