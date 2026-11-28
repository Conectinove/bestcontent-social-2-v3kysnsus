import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Loader2, ShieldCheck, Sparkles } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { type VisibleModule, listVisibleModules } from '@/services/master-module-access'

/**
 * "Meus módulos" — o que o cliente (usuário comum, não-master) enxerga do
 * Controle Global: apenas os módulos ativos na plataforma E permitidos pra ele
 * (toggle global do master + permissão individual + plano aplicado).
 * O Usuário Master vê tudo no painel acima; este resumo só aparece pra ele
 * quando não é admin, listando seu próprio catálogo já filtrado.
 */
export function ClientModulesSummary() {
  const [modules, setModules] = useState<VisibleModule[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    listVisibleModules()
      .then((list) => {
        if (!cancelled) setModules(list)
      })
      .catch(() => {
        if (!cancelled) setModules([])
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-6 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin text-purple-600" />
        Carregando seus módulos…
      </div>
    )
  }

  return (
    <section aria-labelledby="client-modules-title" className="space-y-3">
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-4 w-4 text-purple-600 dark:text-purple-400" />
        <h3 id="client-modules-title" className="text-sm font-bold">
          Módulos ativos para você
        </h3>
        <Badge variant="secondary" className="text-xs font-mono">
          {modules.length} {modules.length === 1 ? 'módulo' : 'módulos'}
        </Badge>
      </div>
      <p className="text-xs text-muted-foreground">
        Estes são os módulos liberados pela organização — o que não estiver aqui está desativado ou
        bloqueado para o seu acesso.
      </p>

      {modules.length === 0 ? (
        <p className="rounded-xl border border-dashed p-4 text-center text-sm text-muted-foreground">
          Nenhum módulo ativo para o seu acesso no momento. Fale com o administrador da organização.
        </p>
      ) : (
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {modules.map((m) => (
            <li key={m.id}>
              <div className="flex h-full items-start gap-2.5 rounded-xl border p-3">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-purple-600 dark:text-purple-400" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-foreground">{m.title}</p>
                  {m.description && (
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-muted-foreground">
                      {m.description}
                    </p>
                  )}
                  {m.link && (
                    <Link
                      to={m.link}
                      className="mt-1 inline-flex text-[10px] font-medium text-purple-600 dark:text-purple-400 hover:underline"
                    >
                      Abrir módulo
                    </Link>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
