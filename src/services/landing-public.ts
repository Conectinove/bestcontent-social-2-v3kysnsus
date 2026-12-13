import pb, { pb as pbNamed } from '@/lib/pocketbase/client'
// GUARDA: manter o duplo export (default + nomeado pb) — regressão recorrente.
void pbNamed

/** Erro da landing pública com o status HTTP do hook (404 = não encontrada/não publicada). */
export interface PublicLandingError extends Error {
  status?: number
}

/** Busca pública (sem auth) de uma landing publicada, com tema da marca. */
export async function fetchPublicLanding(pageId: string): Promise<{
  id: string
  title: string
  sections: import('@/services/landing-pages').LandingSection[]
  brand: { name: string; accent: string; bg: string; text: string }
}> {
  try {
    const res = await pb.send<{
      success: boolean
      page: {
        id: string
        title: string
        sections: import('@/services/landing-pages').LandingSection[]
      }
      brand: { name: string; accent: string; bg: string; text: string }
    }>(`/backend/v1/landing/public/${encodeURIComponent(pageId)}`, { method: 'GET' })
    return {
      id: res?.page?.id || pageId,
      title: res?.page?.title || '',
      sections: res?.page?.sections || [],
      brand: res?.brand || { name: '', accent: '', bg: '', text: '' },
    }
  } catch (err) {
    // Propaga o status HTTP (404 do hook, 0/offline etc.) para a página exibir
    // a mensagem certa em vez de crash genérico.
    const status =
      typeof err === 'object' && err !== null && 'status' in err
        ? (err as { status?: unknown }).status
        : undefined
    const error = new Error(
      status === 404
        ? 'Página não encontrada ou não publicada.'
        : 'Não foi possível carregar a landing page.',
    ) as PublicLandingError
    error.status = typeof status === 'number' ? status : 0
    throw error
  }
}
