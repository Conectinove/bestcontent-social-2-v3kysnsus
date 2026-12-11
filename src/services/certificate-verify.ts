// Certificado PÚBLICO — página de verificação sem login (rota /verificar-certificado).
import pb from '@/lib/client'

export interface PublicCertificate {
  user_name: string
  course_title: string
  code: string
  issued_at: string
  /** Revogado administrativamente (migration 0286). */
  revoked: boolean
  /** Data/hora da revogação (string ISO do PocketBase, vazia quando não revogado). */
  revoked_at?: string
  /** Motivo informado pelo admin na revogação (pode ser vazio). */
  revoke_reason?: string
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

/** Busca pública (sem auth) de certificados por parte do nome do aluno. */
export async function verifyCertificatesByName(name: string): Promise<PublicCertificate[]> {
  const query = name.trim()
  if (query.length < 2) return []
  try {
    const res = await pb.send<{ success: boolean; results: PublicCertificate[] }>(
      `/backend/v1/certificates/verify-by-name?name=${encodeURIComponent(query)}`,
      { method: 'GET' },
    )
    return Array.isArray(res?.results) ? res.results : []
  } catch {
    return []
  }
}

/** URL completa (mesma origem) da página pública de verificação de um código. */
export function certificateVerifyUrl(code: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  return `${origin}/verificar-certificado/${encodeURIComponent(code || '')}`
}
