import { useEffect, useState, useCallback } from 'react'
import { useAuth } from '@/context/AuthContext'
import { toast } from '@/hooks/use-toast'
import {
  fetchLabsEditorial,
  saveLabsEditorial,
  LABS_SECTION_KEYS,
  type LabsEditorialSections,
  type LabsSectionOverride,
} from '@/services/labs-editorial'

/**
 * Carrega o conteúdo editorial sobrescrito do Labs (público) e, quando o
 * usuário é admin master, permite salvar edições com rollback otimista.
 */
export function useLabsEditorial() {
  const { user } = useAuth()
  const isAdmin = user?.role === 'admin'

  const [overrides, setOverrides] = useState<LabsEditorialSections | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetchLabsEditorial()
      setOverrides(res.sections ?? null)
    } catch (err) {
      console.error('Falha ao carregar conteúdo editorial do Labs', err)
      setError('Não foi possível carregar o conteúdo editorial. Tente novamente.')
      setOverrides(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const getSection = useCallback(
    (key: string): LabsSectionOverride | undefined => {
      if (!overrides || !(key in overrides)) return undefined
      return overrides[key]
    },
    [overrides],
  )

  const updateSection = useCallback((key: string, patch: Partial<LabsSectionOverride>) => {
    setOverrides((prev) => {
      const base: LabsEditorialSections = prev ?? {}
      const current = base[key] ?? {}
      return { ...base, [key]: { ...current, ...patch } }
    })
  }, [])

  const save = useCallback(async () => {
    if (!isAdmin) return false
    if (!overrides) return false
    setSaving(true)
    // snapshot p/ rollback otimista
    const snapshot = overrides
    try {
      const res = await saveLabsEditorial(overrides)
      setOverrides(res.sections ?? overrides)
      toast({ title: 'Conteúdo editorial salvo', description: 'A página do Labs foi atualizada.' })
      return true
    } catch (err) {
      setOverrides(snapshot)
      console.error('Falha ao salvar conteúdo editorial do Labs', err)
      toast({
        title: 'Não foi possível salvar',
        description: 'O conteúdo volta ao estado anterior. Tente novamente.',
        variant: 'destructive',
      })
      return false
    } finally {
      setSaving(false)
    }
  }, [isAdmin, overrides])

  const discard = useCallback(() => {
    load()
  }, [load])

  return {
    isAdmin,
    overrides,
    loading,
    saving,
    editing,
    setEditing,
    error,
    reload: load,
    getSection,
    updateSection,
    save,
    discard,
    sectionKeys: LABS_SECTION_KEYS,
  }
}
