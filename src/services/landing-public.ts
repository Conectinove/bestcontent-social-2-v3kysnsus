import pb, { pb as pbNamed } from '@/lib/pocketbase/client'
// GUARDA: manter o duplo export (default + nomeado pb) — regressão recorrente.
void pbNamed

/** Busca pública (sem auth) de uma landing publicada, com tema da marca. */
export async function fetchPublicLanding(pageId: string): Promise<{
  id: string
  title: string
  sections: import('@/services/landing-pages').LandingSection[]
  brand: { name: string; accent: string; bg: string; text: string }
}> {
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
}
