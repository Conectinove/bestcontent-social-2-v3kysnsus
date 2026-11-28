// Controle avançado por seção: tipografia, espaçamento, cor de fundo/texto e
// alinhamento. Persistido no JSON da própria seção (portal_pages.content.sections[]
// .style) — nenhuma migration necessária. Os campos de tipografia (fontSize /
// fontWeight) são aplicados como classes tailwind em LandingSectionView; os
// demais viram CSS inline aqui.
import type { CSSProperties } from 'react'
import type { LandingSectionStyle } from '@/services/landing-pages'

/** Estilo avançado de uma seção — mesmo formato do painel e do banco. */
export type SectionStyle = LandingSectionStyle

/** Classes tailwind de tipografia por tamanho — espelhadas por LandingSectionView
 * e pelo render dos blocos do portal (PortalBlockView). */
export const HEADING_SIZE: Record<NonNullable<SectionStyle['fontSize']>, string> = {
  sm: 'text-xl sm:text-2xl',
  md: 'text-2xl sm:text-3xl',
  lg: 'text-3xl sm:text-4xl',
  xl: 'text-4xl sm:text-5xl',
}

export const HEADING_WEIGHT: Record<NonNullable<SectionStyle['fontWeight']>, string> = {
  normal: 'font-normal',
  semibold: 'font-semibold',
  bold: 'font-bold',
  extrabold: 'font-extrabold',
}

/** Sanitiza hex vindo do banco — aceita #rgb/#rrggbb, senão undefined. */
export function safeHex(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const v = value.trim()
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(v) ? v : undefined
}

const clampPadding = (value: unknown): number | undefined => {
  const n = Number(value)
  return Number.isFinite(n) && n >= 0 && n <= 200 ? Math.round(n) : undefined
}

/**
 * Conversão completa estilo→CSS de uma seção (nome canônico usado por builder,
 * preview do editor e landing pública). Campos cobertos: espaçamento (paddingY),
 * cor de fundo, cor do texto e alinhamento. Dados tortos do banco são
 * sanitizados (hex inválido é descartado, padding fora da faixa é ignorado).
 */
export function landingSectionStyleToCss(style?: SectionStyle): CSSProperties {
  if (!style || typeof style !== 'object') return {}
  const bg = safeHex(style.bgColor)
  const tx = safeHex(style.textColor)
  const py = clampPadding(style.paddingY)
  return {
    backgroundColor: bg || undefined,
    color: tx || undefined,
    paddingTop: py !== undefined ? `${py}px` : undefined,
    paddingBottom: py !== undefined ? `${py}px` : undefined,
    textAlign: style.align === 'left' || style.align === 'center' ? style.align : undefined,
  }
}
