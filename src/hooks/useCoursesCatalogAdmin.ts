import { useCallback, useEffect, useRef, useState } from 'react'
import { useToast } from '@/hooks/use-toast'
import { useAuth } from '@/context/AuthContext'
import {
  listCourses,
  createCourse,
  updateCourse,
  duplicateCourse,
  deleteCourse,
  reorderCourses,
  slugify,
  type CtLabsCourse,
  type CoursePayload,
} from '@/services/ctlabs-courses'

/**
 * useCoursesCatalogAdmin — CRUD completo dos cursos do catálogo /ctlabs.
 * Otimista: aplica a mudança no estado local primeiro, reverte em erro (com
 * toast). Escrita só para admin/master (checagem no client; as regras da
 * coleção no backend barram o resto).
 */
export function useCoursesCatalogAdmin() {
  const { user } = useAuth()
  const { toast } = useToast()
  const [courses, setCourses] = useState<CtLabsCourse[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const mounted = useRef(true)
  useEffect(() => () => void (mounted.current = false), [])

  const isAdmin = Boolean(
    user && (user.role === 'admin' || (user as Record<string, unknown>).isAdmin === true),
  )

  const load = useCallback(async () => {
    if (!user?.id) {
      setCourses([])
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const list = await listCourses(user.id)
      if (mounted.current) setCourses(list)
    } catch (err) {
      console.error('[ctlabs-catalog] Falha ao carregar cursos:', err)
      if (mounted.current) setCourses([])
    } finally {
      if (mounted.current) setLoading(false)
    }
  }, [user?.id])

  useEffect(() => {
    void load()
  }, [load])

  const create = useCallback(
    async (data: CoursePayload) => {
      if (!user?.id || !isAdmin) return null
      try {
        const created = await createCourse(user.id, data)
        setCourses((prev) => [...prev, created])
        toast({ title: 'Curso criado', description: `"${created.title}" entrou no catálogo.` })
        return created
      } catch (err) {
        console.error('[ctlabs-catalog] Erro ao criar curso:', err)
        toast({
          variant: 'destructive',
          title: 'Erro ao criar curso',
          description: 'Verifique se o slug já não existe e tente novamente.',
        })
        return null
      }
    },
    [user?.id, isAdmin, toast],
  )

  const update = useCallback(
    async (id: string, data: Partial<CoursePayload>) => {
      // Otimista
      const prev = courses
      setCourses((cs) => cs.map((c) => (c.id === id ? ({ ...c, ...data } as CtLabsCourse) : c)))
      try {
        const updated = await updateCourse(id, data)
        setCourses((cs) => cs.map((c) => (c.id === id ? updated : c)))
        return updated
      } catch (err) {
        setCourses(prev)
        console.error('[ctlabs-catalog] Erro ao salvar curso:', err)
        toast({
          variant: 'destructive',
          title: 'Erro ao salvar curso',
          description: 'A alteração foi revertida — tente novamente.',
        })
        return null
      }
    },
    [courses, toast],
  )

  const duplicate = useCallback(
    async (course: CtLabsCourse) => {
      if (!user?.id || !isAdmin) return null
      setBusyId(course.id)
      try {
        const clone = await duplicateCourse(user.id, course)
        if (mounted.current) setCourses((prev) => [...prev, clone])
        toast({
          title: 'Curso duplicado',
          description: `"${clone.title}" (${clone.slug}) criado como rascunho.`,
        })
        return clone
      } catch (err) {
        console.error('[ctlabs-catalog] Erro ao duplicar curso:', err)
        toast({
          variant: 'destructive',
          title: 'Erro ao duplicar',
          description: 'Não foi possível criar a cópia — tente novamente.',
        })
        return null
      } finally {
        setBusyId(null)
      }
    },
    [user?.id, isAdmin, toast],
  )

  const remove = useCallback(
    async (course: CtLabsCourse) => {
      // Remove otimista; reverte em erro
      const prev = courses
      setCourses((cs) => cs.filter((c) => c.id !== course.id))
      try {
        await deleteCourse(course.id)
        toast({ title: 'Curso excluído', description: `"${course.title}" saiu do catálogo.` })
        return true
      } catch (err) {
        setCourses(prev)
        console.error('[ctlabs-catalog] Erro ao excluir curso:', err)
        toast({
          variant: 'destructive',
          title: 'Erro ao excluir',
          description: 'O curso foi mantido — tente novamente.',
        })
        return false
      }
    },
    [courses, toast],
  )

  const reorder = useCallback(
    async (orderedIds: string[]) => {
      const prev = courses
      // Reordena otimisticamente o estado local
      setCourses((cs) => {
        const map = new Map(cs.map((c) => [c.id, c]))
        const ordered = orderedIds.map((id) => map.get(id)).filter(Boolean) as CtLabsCourse[]
        const rest = cs.filter((c) => !orderedIds.includes(c.id))
        return [...ordered, ...rest].map((c, i) => ({ ...c, sort_order: i + 1 }))
      })
      try {
        await reorderCourses(orderedIds)
        return true
      } catch (err) {
        setCourses(prev)
        console.error('[ctlabs-catalog] Erro ao reordenar:', err)
        toast({
          variant: 'destructive',
          title: 'Erro ao reordenar',
          description: 'A ordem foi revertida — tente novamente.',
        })
        return false
      }
    },
    [courses, toast],
  )

  return {
    courses,
    loading,
    isAdmin,
    busyId,
    reload: load,
    create,
    update,
    duplicate,
    remove,
    reorder,
    slugify,
  }
}
