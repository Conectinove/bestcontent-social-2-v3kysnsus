import { useCallback, useEffect, useState } from 'react'
import { syncLabsOutlook, type LabsOutlookEvent } from '@/services/labs-schedule'

// =========================================================================
// Hook do sync DE VOLTA do Outlook Calendar do dono (rota on-demand
// GET /backend/v1/labs/outlook/sync, hook labs_outlook_sync.js, owner mode).
// Nunca lança: em falha mantém a lista e devolve o erro para a aba mostrar.
// =========================================================================

export function useLabsOutlookSync() {
  const [outlookEvents, setOutlookEvents] = useState<LabsOutlookEvent[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await syncLabsOutlook()
      if (res.success) {
        setOutlookEvents(res.items)
        setError(null)
      } else {
        setError(res.error || 'Falha ao sincronizar o Outlook Calendar.')
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  return { outlookEvents, outlookLoading: loading, outlookError: error, loadOutlook: load }
}
