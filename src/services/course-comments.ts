import pb from '@/lib/client'
import { getErrorMessage } from '@/lib/pocketbase/errors'

/**
 * course-comments.ts — Comentários por aula/item dos cursos do catálogo.
 * Coleção course_comments (migration 0156): course, user, item_id, text.
 * Leitura para autenticados; escrita só do próprio autor (regras no backend).
 */

export interface CourseComment {
  id: string
  course: string
  user: string
  user_name: string
  item_id: string
  text: string
  created: string
  updated: string
  expand?: {
    user?: { id: string; name: string; avatar?: string }
  }
}

const LIST_FIELDS =
  'id,course,user,item_id,text,created,updated,user,collectionId,collectionName,expand.user.id,expand.user.name,expand.user.avatar'

/** Lista comentários de um item (aula) do curso, mais recentes primeiro. */
export async function listCourseComments(
  courseId: string,
  itemId: string,
): Promise<CourseComment[]> {
  try {
    const rows = await pb.collection('course_comments').getFullList({
      filter: pb.filter('course = {:course} && item_id = {:item}', {
        course: courseId,
        item: itemId,
      }),
      sort: 'created',
      fields: LIST_FIELDS,
      requestKey: null,
    })
    return rows as unknown as CourseComment[]
  } catch (err) {
    console.error('[course-comments] Falha ao listar comentários:', err)
    return []
  }
}

export interface NewCourseCommentInput {
  courseId: string
  itemId: string
  text: string
}

/** Cria comentário do próprio usuário autenticado. */
export async function createCourseComment({ courseId, itemId, text }: NewCourseCommentInput) {
  const userId = pb.authStore.record?.id
  if (!userId) throw new Error('Faça login para comentar.')
  const clean = text.trim()
  if (!clean) throw new Error('Escreva um comentário antes de enviar.')
  try {
    return (await pb.collection('course_comments').create({
      course: courseId,
      user: userId,
      item_id: itemId,
      text: clean.slice(0, 2000),
    })) as unknown as CourseComment
  } catch (err) {
    throw new Error(getErrorMessage(err))
  }
}

export async function updateCourseComment(commentId: string, text: string) {
  const clean = text.trim()
  if (!clean) throw new Error('O comentário não pode ficar vazio.')
  try {
    return (await pb.collection('course_comments').update(commentId, {
      text: clean.slice(0, 2000),
    })) as unknown as CourseComment
  } catch (err) {
    throw new Error(getErrorMessage(err))
  }
}

export async function deleteCourseComment(commentId: string) {
  try {
    await pb.collection('course_comments').delete(commentId)
  } catch (err) {
    throw new Error(getErrorMessage(err))
  }
}
