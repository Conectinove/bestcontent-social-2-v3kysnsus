/**
 * Molduras de certificado — fonte ÚNICA dos estilos de frame (templates da
 * 0288), nos dois formatos em que o layout é renderizado:
 *  - certificateFrameSpec + <CertificateFrameDecor/>: JSX (CertificateMarkup
 *    do CertificateView e cartão da página pública CertificateVerifyPage);
 *  - certificateFramePrintCss: CSS da janela de impressão
 *    (certificatePrintHtml do CertificateView e handlePrint da VerifyPage).
 * O frame_style salvo no singleton chega aqui junto das cores efetivas —
 * templates (certificate-templates.ts) são só presets de valores.
 */
import type { CertificateFrameStyle } from '@/services/certificate-templates'

export interface CertificateFrameSpec {
  classes: string
  style: {
    borderColor?: string
    backgroundImage?: string
    backgroundColor?: string
  }
  /** Elementos decorativos por trás do conteúdo (faixa, barra, cantos). */
  decor: {
    /** Faixa lateral colorida (side-band). */
    band?: { backgroundColor: string }
    /** Barra de cabeçalho sólida (header-bar). */
    headerBar?: { backgroundColor: string }
    /** Cantos ornamentados (ornate) — quatro elementos em L. */
    corners?: { borderColor: string }
  }
  /** Conteúdo sobre fundo escuro (dark) — textos claros no consumo. */
  darkContent: boolean
}

/** Espelha certificateLayoutColors: fallback do tema quando vazio/inválido. */
function colors(primary: string, accent: string) {
  const p = /^#[0-9a-fA-F]{6}$/.test(primary || '') ? primary : '#7c3aed'
  const a = /^#[0-9a-fA-F]{6}$/.test(accent || '') ? accent : p
  return { p, a }
}

/** Resolve o frame_style salvo (string livre) para um estilo conhecido. */
function resolveStyle(frameStyle: string | undefined): CertificateFrameStyle {
  const known: CertificateFrameStyle[] = [
    'double',
    'solid',
    'side-band',
    'ornate',
    'header-bar',
    'dark',
  ]
  return known.includes(frameStyle as CertificateFrameStyle)
    ? (frameStyle as CertificateFrameStyle)
    : 'double'
}

export function certificateFrameSpec(
  frameStyle: string | undefined,
  primaryColor: string,
  accentColor: string,
): CertificateFrameSpec {
  const { p, a } = colors(primaryColor, accentColor)
  const style = resolveStyle(frameStyle)

  switch (style) {
    case 'side-band':
      return {
        classes: 'border p-8 pl-12',
        style: {
          borderColor: `${a}44`,
          backgroundImage: `linear-gradient(180deg,#ffffff,${p}08)`,
        },
        decor: { band: { backgroundColor: p } },
        darkContent: false,
      }
    case 'solid':
      return {
        classes: 'border-2 p-8',
        style: { borderColor: p, backgroundImage: `linear-gradient(135deg,${p}05,${a}10)` },
        decor: {},
        darkContent: false,
      }
    case 'ornate':
      return {
        classes: 'border-[3px] p-8',
        style: { borderColor: p, backgroundImage: `linear-gradient(135deg,#fffdf7,${p}0d)` },
        decor: { corners: { borderColor: a } },
        darkContent: false,
      }
    case 'header-bar':
      return {
        classes: 'border p-8 pt-16',
        style: { borderColor: `${a}33`, backgroundColor: '#ffffff' },
        decor: { headerBar: { backgroundColor: p } },
        darkContent: false,
      }
    case 'dark':
      return {
        classes: 'border p-8',
        style: { borderColor: a, backgroundImage: 'linear-gradient(135deg,#18181b,#0b0b0e)' },
        decor: { corners: { borderColor: a } },
        darkContent: true,
      }
    default:
      return {
        classes: 'border-4 border-double p-8',
        style: { borderColor: p, backgroundImage: `linear-gradient(135deg,${p}08,${a}14)` },
        decor: {},
        darkContent: false,
      }
  }
}

/** Elementos decorativos JSX — render dentro do container do frame. */
export function CertificateFrameDecor({ spec }: { spec: CertificateFrameSpec }) {
  const { decor } = spec
  return (
    <>
      {decor.band && (
        <span
          aria-hidden
          className="absolute inset-y-0 left-0 w-3"
          style={{ backgroundColor: decor.band.backgroundColor }}
        />
      )}
      {decor.headerBar && (
        <span
          aria-hidden
          className="absolute inset-x-0 top-0 h-12"
          style={{ backgroundColor: decor.headerBar.backgroundColor }}
        />
      )}
      {decor.corners && (
        <>
          <span
            aria-hidden
            className="pointer-events-none absolute left-2 top-2 h-6 w-6 border-l-2 border-t-2"
            style={{ borderColor: decor.corners.borderColor }}
          />
          <span
            aria-hidden
            className="pointer-events-none absolute right-2 top-2 h-6 w-6 border-r-2 border-t-2"
            style={{ borderColor: decor.corners.borderColor }}
          />
          <span
            aria-hidden
            className="pointer-events-none absolute bottom-2 left-2 h-6 w-6 border-b-2 border-l-2"
            style={{ borderColor: decor.corners.borderColor }}
          />
          <span
            aria-hidden
            className="pointer-events-none absolute bottom-2 right-2 h-6 w-6 border-b-2 border-r-2"
            style={{ borderColor: decor.corners.borderColor }}
          />
        </>
      )}
    </>
  )
}

/**
 * Base da moldura p/ a janela de impressão — o consumidor monta o CSS do
 * seletor `.cert` com estes valores (`border`, `border-radius`, fundo) e
 * anexa `inner` (pseudo-elementos ::before/::after de cada estilo). O resto
 * do CSS de impressão (logo, textos, código) fica nos consumidores.
 */
export interface CertificateFramePrintBase {
  border: string
  borderRadius: string
  backgroundImage?: string
  backgroundColor?: string
  /** Regras .cert:before/.cert:after do estilo ('' quando não há). */
  inner: string
}
export function certificateFramePrintCss(
  frameStyle: string | undefined,
  primary: string,
  accent: string,
): CertificateFramePrintBase {
  const { p, a } = colors(primary, accent)
  const style = resolveStyle(frameStyle)
  switch (style) {
    case 'side-band':
      return {
        border: `1px solid ${a}44`,
        borderRadius: '12px',
        backgroundImage: `linear-gradient(180deg,#ffffff,${p}08)`,
        inner: `.cert:before{content:'';position:absolute;left:0;top:0;bottom:0;width:12px;background:${p}}`,
      }
    case 'solid':
      return {
        border: `2px solid ${p}`,
        borderRadius: '10px',
        backgroundImage: `linear-gradient(135deg,${p}05,${a}10)`,
        inner: '',
      }
    case 'ornate':
      return {
        border: `3px solid ${p}`,
        borderRadius: '14px',
        backgroundImage: `linear-gradient(135deg,#fffdf7,${p}0d)`,
        inner:
          `.cert:before{content:'';position:absolute;left:10px;top:10px;width:24px;height:24px;border-left:2px solid ${a};border-top:2px solid ${a}}` +
          `.cert:after{content:'';position:absolute;right:10px;bottom:10px;width:24px;height:24px;border-right:2px solid ${a};border-bottom:2px solid ${a}}`,
      }
    case 'header-bar':
      return {
        border: `1px solid ${a}33`,
        borderRadius: '12px',
        backgroundColor: '#ffffff',
        inner: `.cert:before{content:'';position:absolute;left:0;top:0;right:0;height:56px;background:${p}}`,
      }
    case 'dark':
      return {
        border: `1px solid ${a}`,
        borderRadius: '14px',
        backgroundImage: 'linear-gradient(135deg,#18181b,#0b0b0e)',
        inner: `.cert:before{content:'';position:absolute;inset:10px;border:1px solid ${a}66;border-radius:8px}`,
      }
    default:
      return {
        border: `6px double ${p}`,
        borderRadius: '12px',
        backgroundImage: `linear-gradient(135deg,${p}08,${a}14)`,
        inner: `.cert:before{content:'';position:absolute;inset:12px;border:1px solid ${a}88;border-radius:8px}`,
      }
  }
}
