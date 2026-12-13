/**
 * Certificado PÚBLICO — página de verificação sem login (rota /verificar-certificado).
 * O hook certificate_verify.js devolve só dados de exibição (nome do aluno,
 * curso, código, datas, estado de revogação) — nunca e-mail, telefone ou ids —
 * e também o LAYOUT salvo (certificate_layout, 0287) para o cartão refletir
 * a personalização dos Labs.
 */
import pb from '@/lib/client'
import type { CertificateLayout } from '@/services/certificate-layout'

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
  /** Cobrança manual por link externo (0289): pendente até o admin marcar pago. */
  payment_required?: boolean
  paid?: boolean
  paid_at?: string
}

/** Resposta do hook público: certificado + layout personalizado do portal. */
export interface PublicVerifyResponse {
  success: boolean
  certificate?: PublicCertificate
  /** Resultados da busca por nome (rota verify-by-name). */
  results?: PublicCertificate[]
  /** Layout salvo (parcial na prática — o hook devolve todos os campos de exibição). */
  layout?: Partial<CertificateLayout> | null
}

/** Busca pública (sem auth) de um certificado pelo código de verificação. */
export async function verifyCertificateByCode(code: string): Promise<PublicVerifyResponse | null> {
  try {
    const res = await pb.send<PublicVerifyResponse>(
      `/backend/v1/certificates/verify/${encodeURIComponent(code.trim().toUpperCase())}`,
      { method: 'GET' },
    )
    return res?.certificate ? res : null
  } catch {
    return null
  }
}

/** Busca pública (sem auth) de certificados por parte do nome do aluno. */
export async function verifyCertificatesByName(name: string): Promise<PublicVerifyResponse | null> {
  const query = name.trim()
  if (query.length < 2) return null
  try {
    const res = await pb.send<PublicVerifyResponse>(
      `/backend/v1/certificates/verify-by-name?name=${encodeURIComponent(query)}`,
      { method: 'GET' },
    )
    return res || null
  } catch {
    return null
  }
}

/** URL completa (mesma origem) da página pública de verificação de um código. */
export function certificateVerifyUrl(code: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  return `${origin}/verificar-certificado/${encodeURIComponent(code || '')}`
}
