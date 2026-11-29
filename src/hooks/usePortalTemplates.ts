import { useCallback, useEffect, useState } from 'react'
import {
  listPortalTemplates,
  type PortalTemplate,
  type PortalTemplateScope,
} from '@/services/portal-templates'
import { useAuth } from '@/context/AuthContext'

/**
 * usePortalTemplates — galeria única de modelos de layout, sincronizada pelo
 * backend (coleção ctlabs_portal_templates, migration 0151).
 *
 * Consumidores passam o próprio scope ('typing-lab', 'lab-aulas', 'ctlabs') e
 * recebem os templates do escopo + os marcados como 'shared' (compartilhados
 * pelo Ctlabs). Escrita (salvar/aplicar em outro portal) fica no chamador.
 */
export function usePortalTemplates(scope: PortalTemplateScope) {
  const { user } = useAuth()
  const [templates, setTemplates] = useState<PortalTemplate[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const userId = user?.id

  const reload = useCallback(async () => {
    if (!userId) {
      setTemplates([])
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const list = await listPortalTemplates(userId, scope)
      setTemplates(list)
    } catch (err) {
      console.error('[portal-templates] Falha ao carregar templates:', err)
      setError('Não foi possível carregar os modelos.')
      setTemplates([])
    } finally {
      setLoading(false)
    }
  }, [userId, scope])

  useEffect(() => {
    void reload()
  }, [reload])

  return { templates, loading, error, reload, setTemplates }
}
