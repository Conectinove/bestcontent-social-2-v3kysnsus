import { useCallback, useEffect, useState } from 'react'
import type { PortalTemplate } from '@/services/portal-templates'
import { toast } from '@/hooks/use-toast'

/**
 * usePortalTemplateApply(scope) — grava/lê em localStorage qual template foi
 * aplicado num lab e devolve o último settings aplicado, para o consumidor
 * mesclar no store de tema do portal (typingLabThemeStore, labAulasThemeStore
 * ou equivalente real). Sem persistência extra no backend: o template é a fonte
 * no backend, a escolha do usuário é preferência local.
 */
export function usePortalTemplateApply(scope: string) {
  const storageKey = `portal_template_apply:${scope}`
  const [appliedTemplate, setAppliedTemplate] = useState<PortalTemplate | null>(null)

  // Lê a última aplicação ao montar (para re-aplicar após reload, se desejado).
  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey)
      if (raw) setAppliedTemplate(JSON.parse(raw) as PortalTemplate)
    } catch {
      /* ignora — preferência local */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope])

  const apply = useCallback(
    (template: PortalTemplate) => {
      setAppliedTemplate(template)
      try {
        localStorage.setItem(storageKey, JSON.stringify(template))
      } catch {
        /* ignora */
      }
      toast({
        title: 'Modelo aplicado',
        description: `"${template.name}" foi aplicado neste laboratório.`,
      })
      return template.settings
    },
    [storageKey],
  )

  const clear = useCallback(() => {
    setAppliedTemplate(null)
    try {
      localStorage.removeItem(storageKey)
    } catch {
      /* ignora */
    }
  }, [storageKey])

  return { appliedTemplate, apply, clear }
}
