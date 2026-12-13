// Página PÚBLICA de uma landing de alta conversão — rota /portal/pages/:pageId.
// Carrega via hook público (sem auth), colore com o tema da marca e renderiza
// as seções de conversão com o mesmo LandingSectionView do editor.
import { useEffect, useState } from 'react'
import { Loader2, AlertTriangle, SearchX } from 'lucide-react'
import { useParams, Link } from 'react-router-dom'
import { fetchPublicLanding, type PublicLandingError } from '@/services/landing-public'
import type { LandingSection } from '@/services/landing-pages'
import { LandingSectionView } from '@/components/pages/LandingSectionView'
import { LandingPublicSections } from '@/components/pages/LandingPublicSections'

interface PublicLanding {
  id: string
  title: string
  sections: LandingSection[]
  brand: { name: string; accent: string; bg: string; text: string }
}

export default function LandingPublicPage() {
  const { pageId = '' } = useParams<{ pageId: string }>()
  const [data, setData] = useState<PublicLanding | null>(null)
  const [error, setError] = useState<PublicLandingError | null>(null)

  useEffect(() => {
    let alive = true
    setError(null)
    setData(null)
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
