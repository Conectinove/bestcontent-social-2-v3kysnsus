/**
 * Catálogo de TEMPLATES PRONTOS de certificado (pedido "Adicionar templates
 * prontos de certificado"). Cada template é um PRESET de valores dos campos
 * já existentes do layout (certificate_layout, 0287 + template/frame_style da
 * 0288) — nada de campo novo de exibição: os 3 pontos de consumo continuam
 * lendo os mesmos campos. O seletor dos Labs (CertificateLayoutSettingsPanel)
 * aplica o preset no preview ao vivo com um clique; o admin ajusta cores,
 * textos, logo e assinatura por cima e salva como hoje.
 *
 * template = chave do preset salvo no singleton (mostrado como ativo ao
 * reabrir o painel); frame_style = estilo de moldura consumido por
 * certificateFrameStyle/certificateFrameClasses (CertificateView,
 * CertificateVerifyPage).
 */
import type { CertificateLayout } from '@/services/certificate-layout'

export type CertificateFrameStyle =
  | 'double'
  | 'solid'
  | 'side-band'
  | 'ornate'
  | 'header-bar'
  | 'dark'

export interface CertificateTemplate {
  id: string
  name: string
  description: string
  frame_style: CertificateFrameStyle
  /** Preset aplicado no layout ao escolher o template (campos já existentes). */
  preset: Partial<CertificateLayout>
}

/** Textos padrão reaproveitados (mantêm o comportamento atual). */
const TITLE = 'Certificado de Conclusão'
const OPENING = 'Certificamos que'

export const CERTIFICATE_TEMPLATES: CertificateTemplate[] = [
  {
    id: 'classic',
    name: 'Clássico',
    description: 'Moldura dupla serifa, visual tradicional de diploma.',
    frame_style: 'double',
    preset: {
      title: TITLE,
      opening_text: OPENING,
      primary_color: '#7c3aed',
      accent_color: '#7c3aed',
    },
  },
  {
    id: 'modern',
    name: 'Moderno',
    description: 'Faixa lateral colorida e tipografia limpa.',
    frame_style: 'side-band',
    preset: {
      title: TITLE,
      opening_text: OPENING,
      primary_color: '#0d9488',
      accent_color: '#14b8a6',
    },
  },
  {
    id: 'minimal',
    name: 'Minimalista',
    description: 'Linha fina, muito espaço em branco, sem ornamentos.',
    frame_style: 'solid',
    preset: {
      title: TITLE,
      opening_text: 'Concluímos que',
      primary_color: '#111827',
      accent_color: '#9ca3af',
    },
  },
  {
    id: 'elegant',
    name: 'Elegante',
    description: 'Cantos ornamentados e detalhes dourados.',
    frame_style: 'ornate',
    preset: {
      title: 'Certificado de Honra',
      opening_text: OPENING,
      primary_color: '#b45309',
      accent_color: '#d97706',
    },
  },
  {
    id: 'corporate',
    name: 'Corporativo',
    description: 'Barra de cabeçalho sólida, cara institucional.',
    frame_style: 'header-bar',
    preset: {
      title: 'Certificado de Participação',
      opening_text: OPENING,
      primary_color: '#1d4ed8',
      accent_color: '#3b82f6',
    },
  },
  {
    id: 'premium',
    name: 'Escuro / Premium',
    description: 'Fundo escuro com bordas douradas — evento e premiação.',
    frame_style: 'dark',
    preset: {
      title: 'Certificado Premium',
      opening_text: OPENING,
      primary_color: '#d4af37',
      accent_color: '#f0c96a',
    },
  },
]

/** Template pelo id (ou null p/ ids desconhecidos/legados). */
export function getCertificateTemplateById(id: string): CertificateTemplate | null {
  if (!id) return null
  return CERTIFICATE_TEMPLATES.find((t) => t.id === id) || null
}

/**
 * Campos que o preset de um template SOBRESCREVE ao ser aplicado no painel.
 * Textos/assinatura/logo digitados pelo admin são preservados (ajuste fino);
 * o template define as cores, a moldura e a própria chave de template.
 */
export function applyCertificateTemplate(tpl: CertificateTemplate): Partial<CertificateLayout> {
  return { ...tpl.preset, frame_style: tpl.frame_style, template: tpl.id }
}
