// Certificado PÚBLICO — página de verificação sem login (rota /verificar-certificado/:codigo).
import pb from '@/lib/client'

export interface PublicCertificate {
  user_name: string
  course_title: string
  code: string
  issued_at: string
}

/** Busca pública (sem auth) de um certificado pelo código de verificação. */
export async function verifyCertificateByCode(code: string): Promise<PublicCertificate | null> {
  try {
    const res = await pb.send<{ success: boolean; certificate: PublicCertificate }>(
      `/backend/v1/certificates/verify/${encodeURIComponent(code.trim().toUpperCase())}`,
      { method: 'GET' },
    )
    return res?.certificate || null
  } catch {
    return null
  }
}

/** URL completa (mesma origem) da página pública de verificação de um código. */
export function certificateVerifyUrl(code: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  return `${origin}/verificar-certificado/${encodeURIComponent(code || '')}`
}
