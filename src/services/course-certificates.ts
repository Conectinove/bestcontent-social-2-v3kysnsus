import pb from '@/lib/client'
import type { CtLabsCourse } from '@/services/ctlabs-courses'

/**
 * course_certificates (migration 0156) — certificado de conclusão emitido
 * quando o aluno atinge 100% de progresso. 1 certificado por (course, user)
 * (índice único). user_name/course_title/code/completed_at são snapshot de
 * texto/data para o certificado não depender de recomputo.
 */

export interface CourseCertificate {
  id: string
  course: string
  user: string
  user_name: string
  course_title: string
  code: string
  completed_at: string
  created: string
  updated: string
  /** Revogado administrativamente (migration 0286 — revogação de certificados). */
  revoked?: boolean
  revoked_at?: string
  revoke_reason?: string
  /** Pagamento exigido p/ emissão (migration 0289 — link de pagamento manual). */
  payment_required?: boolean
  paid?: boolean
  paid_at?: string
  expand?: {
    course?: CtLabsCourse
    user?: { id: string; name: string; email: string; avatar?: string }
  }
}

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789' // sem caracteres ambíguos (I/L/O/0/1)

/**
 * Código de verificação do certificado: hash determinístico de
 * userId + courseId + data de conclusão + um nonce, em blocos LEGC-XXXX-XXXX.
 */
export function generateCertificateCode(
  userId: string,
  courseId: string,
  completedAt: string,
): string {
  const seed = `${userId}|${courseId}|${completedAt}|${Math.random()}`
  let h1 = 0x811c9dc5
  let h2 = 0x01000193
  for (let i = 0; i < seed.length; i++) {
    const c = seed.charCodeAt(i)
    h1 = (h1 ^ c) * 0x01000193
    h2 = (h2 + c * (i + 7)) * 0x85ebca6b
    h1 >>>= 0
    h2 >>>= 0
  }
  const pick = (n: number, len: number): string => {
    let out = ''
    for (let i = 0; i < len; i++) {
      out += CODE_ALPHABET[Math.abs(n) % CODE_ALPHABET.length]
      n = Math.floor(n / CODE_ALPHABET.length) + (h1 % 7)
    }
    return out
  }
  return `LEGC-${pick(h1, 4)}-${pick(h2, 4)}`
}

/** Lista todos os certificados do aluno (mais recente primeiro). */
export async function listMyCertificates(userId: string): Promise<CourseCertificate[]> {
  const rows = await pb.collection('course_certificates').getFullList({
    filter: `user = "${userId}"`,
    sort: '-completed_at',
    expand: 'course',
  })
  return rows as unknown as CourseCertificate[]
}

/** Lista TODOS os certificados da plataforma (todos os alunos), p/ painel admin. */
export async function listAllCertificates(): Promise<CourseCertificate[]> {
  const rows = await pb.collection('course_certificates').getFullList({
    sort: '-completed_at',
    expand: 'course,user',
  })
  return rows as unknown as CourseCertificate[]
}

/** Busca 1 certificado do par (course, user) — null se não existe. */
export async function getMyCertificate(
  courseId: string,
  userId: string,
): Promise<CourseCertificate | null> {
  try {
    const row = await pb
      .collection('course_certificates')
      .getFirstListItem(`course = "${courseId}" && user = "${userId}"`, { expand: 'course' })
    return row as unknown as CourseCertificate
  } catch {
    return null
  }
}

/** Busca por código de verificação (validação pública do certificado). */
export async function getCertificateByCode(code: string): Promise<CourseCertificate | null> {
  try {
    const row = await pb.collection('course_certificates').getFirstListItem(`code = "${code}"`, {
      expand: 'course,user',
    })
    return row as unknown as CourseCertificate
  } catch {
    return null
  }
}

/**
 * Revoga (ou reativa) um certificado — ação administrativa. Passa sempre pelo
 * hook certificate_revoke.js (POST /backend/v1/certificates/revoke), que valida
 * users.role = 'admin' no servidor; a API rule update de 0286 é só defesa extra.
 */
export async function setCertificateRevoked(
  code: string,
  revoke: boolean,
  reason?: string,
): Promise<{ code: string; revoked: boolean; revoked_at?: string; revoke_reason?: string }> {
  const res = await pb.send('/backend/v1/certificates/revoke', {
    method: 'POST',
    body: { code, revoke, reason: reason || '' },
  })
  return res.certificate
}

/**
 * Marca (ou reverte) o pagamento de um certificado — ação administrativa.
 * Passa pelo hook certificate_payment.js (POST /backend/v1/certificates/payment),
 * que valida users.role = 'admin' no servidor.
 */
export async function setCertificatePaid(
  code: string,
  paid: boolean,
): Promise<{ code: string; paid: boolean; paid_at?: string }> {
  const res = await pb.send('/backend/v1/certificates/payment', {
    method: 'POST',
    body: { code, paid },
  })
  return res.certificate
}

/**
 * Garante o certificado do par (course, user): cria se ainda não existe.
 * Chamado no momento em que o progresso atinge 100% (CourseReviewsAndProgress).
 */
export async function ensureCertificate(input: {
  courseId: string
  userId: string
  userName: string
  courseTitle: string
  completedAt: string
}): Promise<CourseCertificate | null> {
  const existing = await getMyCertificate(input.courseId, input.userId)
  if (existing) return existing

  try {
    const created = await pb.collection('course_certificates').create({
      course: input.courseId,
      user: input.userId,
      user_name: input.userName,
      course_title: input.courseTitle,
      code: generateCertificateCode(input.userId, input.courseId, input.completedAt),
      completed_at: input.completedAt,
    })
    return created as unknown as CourseCertificate
  } catch (err) {
    console.error('[course-certificates] Falha ao emitir certificado:', err)
    return null
  }
}
