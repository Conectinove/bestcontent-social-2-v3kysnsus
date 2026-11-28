// Controle avançado por seção: tipografia, espaçamento, cor de fundo/texto,
// alinhamento e estilo do botão. Persistido no JSON da própria seção
// (portal_pages.content.sections[].style) — nenhuma migration necessária.
export interface SectionStyle {
  /** Tamanho base da fonte: sm | md | lg | xl */
  fontSize?: 'sm' | 'md' | 'lg' | 'xl'
  /** Peso do título: normal | semibold | bold | extrabold */
  fontWeight?: 'normal' | 'semibold' | 'bold' | 'extrabold'
  /** Espaçamento vertical interno (py) em px */
  paddingY?: number
  /** Alinhamento horizontal: left | center */
  align?: 'left' | 'center'
  /** Cor de fundo própria (hex). Vazio = padrão do tema. */
  bgColor?: string
  /** Cor do texto própria (hex). Vazio = padrão do tema. */
  textColor?: string
}

const FONT_SIZE_CLASS: Record<NonNullable<SectionStyle['fontSize']>, string> = {
  sm: 'text-lg sm:text-xl',
  md: 'text-2xl sm:text-3xl',
  lg: 'text-3xl sm:text-4xl',
  xl: 'text-4xl sm:text-5xl',
}

const FONT_WEIGHT_CLASS: Record<NonNullable<SectionStyle['fontWeight']>, string> = {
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

/** Normaliza o campo style de uma seção (dados podem vir tortos do banco). */
export function normalizeSectionStyle(raw: unknown): SectionStyle {
  if (!raw || typeof raw !== 'object') return {}
  const s = raw as Record<string, unknown>
  const out: SectionStyle = {}
  if (s.fontSize && ['sm', 'md', 'lg', 'xl'].includes(String(s.fontSize))) {
    out.fontSize = s.fontSize as SectionStyle['fontSize']
  }
  if (s.fontWeight && ['normal', 'semibold', 'bold', 'extrabold'].includes(String(s.fontWeight))) {
    out.fontWeight = s.fontWeight as SectionStyle['fontWeight']
  }
  const py = Number(s.paddingY)
  if (Number.isFinite(py) && py >= 0 && py <= 200) out.paddingY = Math.round(py)
  if (s.align === 'left' || s.align === 'center') out.align = s.align
  const bg = safeHex(s.bgColor)
  if (bg) out.bgColor = bg
  const tx = safeHex(s.textColor)
  if (tx) out.textColor = tx
  return out
}

export interface ResolvedSectionStyle {
  /** Classes tailwind do título conforme fontSize/fontWeight. */
  titleClass: string
  /** style inline do <section> (paddingY + bgColor). */
  sectionStyle: React.CSSProperties
  /** style inline para textos herdarem a cor custom. */
  textStyle: React.CSSProperties
  /** classes de alinhamento do conteúdo interno. */
  alignClass: string
  /** true se há estilo custom que mude o visual. */
  hasCustom: boolean
}

/** Padrons de py por tipo de seção (quando não há paddingY custom). */
const DEFAULT_PY: Record<string, number> = {
  hero: 64,
  benefits: 56,
  'social-proof': 56,
  testimonials: 56,
  faq: 56,
  cta: 64,
  'capture-form': 64,
}

export function resolveSectionStyle(
  section: { type: string; style?: SectionStyle },
  fallbackPaddingY?: number,
): ResolvedSectionStyle {
  const st = section.style || {}
  const py =
    typeof st.paddingY === 'number'
      ? st.paddingY
      : (fallbackPaddingY ?? DEFAULT_PY[section.type] ?? 56)
  const fontSize = st.fontSize || 'md'
  const fontWeight = st.fontWeight || 'bold'
  const align = st.align || 'center'
  const bg = safeHex(st.bgColor)
  const tx = safeHex(st.textColor)
  return {
    titleClass: `${FONT_SIZE_CLASS[fontSize]} ${FONT_WEIGHT_CLASS[fontWeight]}`,
    sectionStyle: { paddingTop: py, paddingBottom: py, ...(bg ? { backgroundColor: bg } : {}) },
    textStyle: tx ? { color: tx } : {},
    alignClass: align === 'left' ? 'text-left' : 'text-center',
    hasCustom: Boolean(
      st.fontSize || st.fontWeight || typeof st.paddingY === 'number' || st.align || bg || tx,
    ),
  }
}
