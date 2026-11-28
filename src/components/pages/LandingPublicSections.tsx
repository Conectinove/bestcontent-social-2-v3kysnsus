// Renderiza a LISTA de seções de conversão de uma landing pública.
// Componente separado para manter LandingPublicPage pequeno e reuso futuro
// (ex.: embutir landing em outra superfície pública).
import type { LandingSection } from '@/services/landing-pages'
import { LandingSectionView } from '@/components/pages/LandingSectionView'

interface Props {
  sections: LandingSection[]
  accent: string
  brandName: string
  /** pageId ativa o formulário público de captura de leads. */
  pageId: string
}

export function LandingPublicSections({ sections, accent, brandName, pageId }: Props) {
  const rendered = sections.filter((s) => s && s.type !== 'capture-form')
  const capture = sections.find((s) => s && s.type === 'capture-form')

  return (
    <>
      {rendered.map((s) => (
        <LandingSectionView key={s.id || `${s.type}-${s.heading}`} section={s} accent={accent} />
      ))}
      {capture && (
        <LandingSectionView
          section={capture}
          accent={accent}
          brandName={brandName}
          pageId={pageId}
        />
      )}
      {sections.length === 0 && (
        <p className="px-6 py-20 text-center text-sm text-muted-foreground">
          Esta landing ainda não tem seções publicadas.
        </p>
      )}
    </>
  )
}
