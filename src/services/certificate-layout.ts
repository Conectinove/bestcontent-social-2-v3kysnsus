import pb from '@/lib/client'

/**
 * certificate_layout (migration 0287) — configuração GLOBAL de layout dos
 * certificados do portal (registro único/singleton). Editada pelos admins no
 * Labs, aba Cursos (CertificateLayoutSettingsPanel), e aplicada em todos os
 * pontos de exibição: diálogo imprimível (CertificateView), página do curso,
 * perfil do aluno (MyCertificatesSection) e página pública de verificação
 * (CertificateVerifyPage). Sem registro salvo, CertificateView usa os padrões
 * do código (layout clássico) — nada quebra para quem nunca configurou.
 *
 * v0.0.5xx (0288): campos `template` (id do preset escolhido nos Labs, para o
 * painel marcar o template ativo ao reabrir) e `frame_style` (estilo da
 * moldura, consumido por certificate-frame.tsx). Ambos opcionais: registros
 * antigos seguem no layout clássico.
 *
 * 0289 — cobrança por link externo: `payment_url` (Mercado Pago, Pix, checkout
 * externo…) e `payment_note` (instrução opcional). Vazio = sem cobrança —
 * comportamento atual preservado. Com link salvo, certificados novos nascem
 * payment_required=true e pendentes até o admin marcar como pago
 * (IssuedCertificatesPanel -> /backend/v1/certificates/payment).
 */

export interface CertificateLayout {
  title: string
  opening_text: string
  footer_text: string
  primary_color: string
  accent_color: string
  logo_url: string
  signature_url: string
  signer_name: string
  signer_role: string
  /** Id do template pronto aplicado (certificate-templates.ts; '' = clássico). */
  template: string
  /** Estilo da moldura (certificate-frame.tsx; 'double' = clássico). */
  frame_style: string
  /** Link externo de pagamento (Mercado Pago/Pix/checkout) — '' = sem cobrança. */
  payment_url: string
  /** Observação/instrução de pagamento exibida ao aluno (opcional). */
  payment_note: string
}

/** Padrões do layout clássico (fallback quando não há configuração salva). */
export const CERTIFICATE_LAYOUT_DEFAULTS: CertificateLayout = {
  title: 'Certificado de Conclusão',
  opening_text: 'Certificamos que',
  footer_text: '',
  primary_color: '',
  accent_color: '',
  logo_url: '',
  signature_url: '',
  signer_name: '',
  signer_role: '',
  template: '',
  frame_style: 'double',
  payment_url: '',
  payment_note: '',
}

const COLLECTION = 'certificate_layout'

/**
 * Normaliza um registro bruto em CertificateLayout completo (todos os campos
 * presentes). Aceita objetos parciais (ex.: resposta do hook público).
 */
export function normalizeCertificateLayout(
  raw: Partial<CertificateLayout> | null | undefined,
): CertificateLayout {
  return { ...CERTIFICATE_LAYOUT_DEFAULTS, ...(raw || {}) }
}

/** Carrega o layout salvo; qualquer falha cai nos padrões (nunca quebra). */
export async function getCertificateLayout(): Promise<CertificateLayout> {
  try {
    const row = await pb.collection(COLLECTION).getFirstListItem('')
    return normalizeCertificateLayout(row as unknown as Partial<CertificateLayout>)
  } catch {
    return { ...CERTIFICATE_LAYOUT_DEFAULTS }
  }
}

/** Payload persistido — só as colunas que existem na coleção (0287 + 0288). */
function layoutPayload(layout: CertificateLayout) {
  return {
    title: layout.title,
    opening_text: layout.opening_text,
    footer_text: layout.footer_text,
    primary_color: layout.primary_color,
    accent_color: layout.accent_color,
    logo_url: layout.logo_url,
    signature_url: layout.signature_url,
    signer_name: layout.signer_name,
    signer_role: layout.signer_role,
    template: layout.template || '',
    frame_style: layout.frame_style || 'double',
    payment_url: layout.payment_url || '',
    payment_note: layout.payment_note || '',
  }
}

/** Salva (cria ou atualiza o singleton) — só admin pela regra da coleção. */
export async function saveCertificateLayout(layout: CertificateLayout): Promise<CertificateLayout> {
  const payload = layoutPayload(layout)
  try {
    const existing = await pb.collection(COLLECTION).getFirstListItem('')
    const updated = await pb.collection(COLLECTION).update(existing.id, payload)
    return normalizeCertificateLayout(updated as unknown as Partial<CertificateLayout>)
  } catch (err) {
    // 404 = ainda não existe registro — cria o primeiro (createRule admin)
    const status = (err as { status?: number; response?: { code?: number } })?.status
    const code = (err as { response?: { code?: number } })?.response?.code
    if (status === 404 || code === 404) {
      const created = await pb.collection(COLLECTION).create(payload)
      return normalizeCertificateLayout(created as unknown as Partial<CertificateLayout>)
    }
    throw err
  }
}

/** Cores efetivas: hex salvo ou fallback do tema (violeta do portal). */
export function certificateLayoutColors(layout: CertificateLayout): {
  primary: string
  accent: string
} {
  const primary = /^#[0-9a-fA-F]{6}$/.test(layout.primary_color || '')
    ? layout.primary_color
    : '#7c3aed'
  const accent = /^#[0-9a-fA-F]{6}$/.test(layout.accent_color || '') ? layout.accent_color : primary
  return { primary, accent }
}
