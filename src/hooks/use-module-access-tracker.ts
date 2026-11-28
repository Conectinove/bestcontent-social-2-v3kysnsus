import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import { trackModuleAccess } from '@/services/master-module-usage'

/**
 * Módulos do catálogo master (0136) que correspondem a telas reais do app.
 * Só entram aqui rotas que EXISTEM — telas sem módulo no catálogo
 * (Feed, Explorar, Settings etc.) não geram tracking.
 */
const MODULE_ROUTES: Array<{ pattern: RegExp; moduleKey: string }> = [
  { pattern: /^\/app\/studio(\/|$)/, moduleKey: 'ai_media_studio' },
  { pattern: /^\/app\/performance(\/|$)/, moduleKey: 'analytics_performance' },
  { pattern: /^\/app\/crm(\/|$)/, moduleKey: 'crm_pipeline' },
  { pattern: /^\/app\/funnel(\/|$)/, moduleKey: 'crm_pipeline' },
  { pattern: /^\/app\/calendar(\/|$)/, moduleKey: 'calendar_scheduler' },
  { pattern: /^\/app\/ads(\/|$)/, moduleKey: 'ads_manager' },
  { pattern: /^\/app\/portal-cliente(\/|$)/, moduleKey: 'client_portal' },
  { pattern: /^\/app\/community(\/|$)/, moduleKey: 'community' },
  { pattern: /^\/app\/students(\/|$)/, moduleKey: 'academy' },
  { pattern: /^\/app\/seo(\/|$)/, moduleKey: 'seo_tools' },
]

/**
 * Rastreia o acesso aos módulos reais do app no dashboard de performance do
 * Usuário Master (master_module_usage). Montado UMA vez no Layout (fora das
 * páginas), escuta trocas de rota — sem re-render das telas.
 * Grava 1 evento ao ENTRAR num módulo (sair e voltar conta de novo);
 * navegação interna dentro do mesmo módulo não duplica.
 */
export function useModuleAccessTracker(): void {
  const location = useLocation()
  const lastTracked = useRef<string>('')

  useEffect(() => {
    const match = MODULE_ROUTES.find((m) => m.pattern.test(location.pathname))
    if (!match || match.moduleKey === lastTracked.current) return
    lastTracked.current = match.moduleKey
    void trackModuleAccess(match.moduleKey, 'acesso')
  }, [location.pathname])
}
