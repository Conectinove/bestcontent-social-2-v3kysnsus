// Página PÚBLICA de uma landing de alta conversão — rota /portal/pages/:pageId.
// Carrega via hook público (sem auth), colore com o tema da marca e renderiza
// as seções de conversão com o mesmo LandingSectionView do editor. Registra a
// visita (fire-and-forget, dedupe por session no hook) e define SEO de página
// (document.title + metas description/og:title/og:description/og:image).
import { useEffect, useState } from 'react'
import { Loader2, AlertTriangle, SearchX } from 'lucide-react'
import { useParams, Link } from 'react-router-dom'
import { fetchPublicLanding, type PublicLandingError } from '@/services/landing-public'
import type { LandingSection } from '@/services/landing-pages'
import { recordLandingVisit } from '@/services/landing-visits'
import { LandingSectionView } from '@/components/pages/LandingSectionView'
import { LandingPublicSections } from '@/components/pages/LandingPublicSections'

interface PublicLanding {
  id: string
  title: string
  sections: LandingSection[]
  brand: { name: string; accent: string; bg: string; text: string }
}

/** Define/atualiza uma meta tag (<meta name|property=...>) criando-a se ausente. */
function setMeta(attr: 'name' | 'property', key: string, content: string) {
  const value = content.trim()
  if (!value) return
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`)
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attr, key)
    document.head.appendChild(el)
  }
  el.setAttribute('content', value)
}

/** Extrai o primeiro texto "título" (headline/title) das seções da landing. */
function firstSectionHeadline(sections: LandingSection[]): string {
  for (const s of sections || []) {
    const t = s as { headline?: unknown; title?: unknown }
    const pick =
      typeof t.headline === 'string' ? t.headline : typeof t.title === 'string' ? t.title : ''
    if (pick.trim()) return pick.trim()
  }
  return ''
}

/** Primeiro texto "parágrafo/descrição" das seções (p/ meta description). */
function firstSectionText(sections: LandingSection[]): string {
  for (const s of sections || []) {
    const t = s as { text?: unknown; description?: unknown; subtitle?: unknown }
    const pick =
      typeof t.text === 'string'
        ? t.text
        : typeof t.description === 'string'
          ? t.description
          : typeof t.subtitle === 'string'
            ? t.subtitle
            : ''
    if (pick.trim()) return pick.trim().slice(0, 160)
  }
  return ''
}

/** Primeira URL de imagem encontrada nas seções (p/ og:image). */
function firstSectionImage(sections: LandingSection[]): string {
  for (const s of sections || []) {
    const u = s as { image_url?: unknown; imageUrl?: unknown; image?: unknown }
    const pick =
      typeof u.image_url === 'string'
        ? u.image_url
        : typeof u.imageUrl === 'string'
          ? u.imageUrl
          : typeof u.image === 'string'
            ? u.image
            : ''
    if (pick.trim()) return pick.trim()
  }
  return ''
}

export default function LandingPublicPage() {
  const { pageId = '' } = useParams<{ pageId: string }>()
  const [data, setData] = useState<PublicLanding | null>(null)
  const [error, setError] = useState<PublicLandingError | null>(null)

  useEffect(() => {
    let alive = true
    setError(null)
    setData(null)
    // Analytics da landing: registro fire-and-forget, silencioso por design.
    if (pageId) recordLandingVisit(pageId)
    fetchPublicLanding(pageId)
      .then((res) => {
        if (alive) setData(res)
      })
      .catch((err: unknown) => {
        if (alive) setError(err as PublicLandingError)
      })
    return () => {
      alive = false
    }
  }, [pageId])

  // SEO da landing: título a partir da primeira headline/title das seções
  // (fallback data.title) + metas description/og criadas sob demanda.
  useEffect(() => {
    if (!data) return
    const sections = data.sections || []
    const headline = firstSectionHeadline(sections)
    const brand = data.brand?.name || ''
    const ogTitle = headline || data.title || brand
    const ogDescription = firstSectionText(sections) || data.title || brand || 'Landing page'
    const ogImage = firstSectionImage(sections)

    const prevTitle = document.title
    document.title = ogTitle ? `${ogTitle}${brand ? ` · ${brand}` : ''}` : document.title
    setMeta('name', 'description', ogDescription)
    setMeta('property', 'og:title', ogTitle)
    setMeta('property', 'og:description', ogDescription)
    setMeta('property', 'og:image', ogImage)

    return () => {
      document.title = prevTitle
    }
  }, [data])

  if (error) {
    const isNotFound = error.status === 404
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background p-6">
        <div className="space-y-3 text-center">
          <span
            className={`mx-auto flex h-12 w-12 items-center justify-center rounded-2xl ${
              isNotFound ? 'bg-muted' : 'bg-amber-500/10'
            }`}
          >
            {isNotFound ? (
              <SearchX className="h-6 w-6 text-muted-foreground" aria-hidden="true" />
            ) : (
              <AlertTriangle className="h-6 w-6 text-amber-500" aria-hidden="true" />
            )}
          </span>
          <h1 className="text-base font-bold text-foreground">
            {isNotFound ? 'Página não encontrada' : 'Landing indisponível'}
          </h1>
          <p className="max-w-xs text-sm text-muted-foreground">{error.message}</p>
          <Link to="/" className="inline-block text-xs font-semibold text-primary underline">
            Voltar ao início
          </Link>
        </div>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    )
  }

  const accent = data.brand.accent || '#7c3aed'

  return (
    <div
      className="min-h-dvh bg-background"
      style={{ backgroundColor: data.brand.bg || undefined }}
    >
      <header
        className="px-6 py-8"
        style={{ background: `linear-gradient(135deg, ${accent}, ${accent}CC)`, color: '#fff' }}
      >
        <div className="mx-auto flex max-w-4xl items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/90 text-lg font-black">
            {(data.brand.name || '?').charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0">
            <p className="text-xs opacity-80">{data.title}</p>
            <h1 className="truncate text-xl font-black">{data.brand.name || 'Landing page'}</h1>
          </div>
        </div>
      </header>

      <main style={data.brand.text ? { color: data.brand.text } : undefined}>
        <LandingPublicSections
          sections={data.sections}
          accent={accent}
          brandName={data.brand.name}
          pageId={data.id}
        />
      </main>

      <footer className="border-t border-border py-6 text-center">
        <p className="text-[11px] text-muted-foreground">
          © {new Date().getFullYear()} {data.brand.name || 'Landing'} · Powered by BestContent
        </p>
      </footer>
    </div>
  )
}
