// Leads capturados por uma landing page — contagem + lista (dono vê no editor).
import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Users, RotateCcw } from 'lucide-react'
import { listLandingLeads } from '@/services/landing-pages'

interface Props {
  pageId: string
  refreshKey: number
}

export function LandingLeadsPanel({ pageId, refreshKey }: Props) {
  const [count, setCount] = useState(0)
  const [leads, setLeads] = useState<
    { id: string; name: string; email: string; created: string }[]
  >([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await listLandingLeads(pageId)
      setLeads(res.leads)
      setCount(res.count)
    } catch (err) {
      const msg = (err as { message?: string })?.message || ''
      setError(msg || 'Não foi possível carregar os leads.')
    } finally {
      setLoading(false)
    }
  }, [pageId])

  useEffect(() => {
    void load()
  }, [load, refreshKey])

  if (loading) {
    return <p className="text-sm text-muted-foreground">Carregando leads…</p>
  }
  if (error) {
    return (
      <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4">
        <p className="text-sm text-destructive">{error}</p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void load()}
          className="mt-2"
        >
          <RotateCcw className="mr-2 h-3.5 w-3.5" aria-hidden /> Tentar novamente
        </Button>
      </div>
    )
  }

  return (
    <div>
      <div className="mb-3 flex items-center gap-2 text-sm font-medium">
        <Users className="h-4 w-4 text-primary" aria-hidden />
        {count === 0
          ? 'Nenhum lead capturado ainda'
          : `${count} ${count === 1 ? 'lead capturado' : 'leads capturados'}`}
      </div>
      {leads.length > 0 && (
        <ul className="max-h-64 divide-y overflow-y-auto rounded-lg border">
          {leads.map((l) => (
            <li key={l.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
              <span className="font-medium">{l.name}</span>
              <span className="truncate text-muted-foreground">{l.email}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
