// Renderização de UMA seção de landing page — usada pelo preview do editor
// e pelo portal público (mesma aparência nos dois). Tema vem da marca via CSS vars.
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { submitLandingLead } from '@/services/landing-pages'
import type { LandingSection } from '@/services/landing-pages'
import { landingSectionStyleToCss } from './section-style'
import type { SectionStyle } from './section-style'

interface Props {
  section: LandingSection
  accent?: string
  brandName?: string
  /** pageId só vem quando a seção é o formulário público de captura. */
  pageId?: string
}

const HEADING_SIZE: Record<NonNullable<SectionStyle['fontSize']>, string> = {
  sm: 'text-xl sm:text-2xl',
  md: 'text-2xl sm:text-3xl',
  lg: 'text-3xl sm:text-4xl',
  xl: 'text-4xl sm:text-5xl',
}

const HEADING_WEIGHT: Record<NonNullable<SectionStyle['fontWeight']>, string> = {
  normal: 'font-normal',
  semibold: 'font-semibold',
  bold: 'font-bold',
  extrabold: 'font-extrabold',
}

export function LandingSectionView({ section, accent, brandName, pageId }: Props) {
  const a = accent || '#7c3aed'
  const st = section.style || {}
  const secStyle = landingSectionStyleToCss(st)
  const headingCls = `${HEADING_SIZE[st.fontSize || 'lg']} ${HEADING_WEIGHT[st.fontWeight || 'bold']}`
  const bodyText = st.textColor ? { color: st.textColor } : undefined
  const alignCls = st.align === 'left' ? 'text-left' : 'text-center'

  switch (section.type) {
    case 'hero':
      return (
        <section className={`px-6 py-16 sm:py-20 ${alignCls}`} style={secStyle}>
          {section.image && (
            <img
              src={section.image}
              alt=""
              className="mx-auto mb-8 h-56 w-full max-w-2xl rounded-2xl object-cover"
              loading="lazy"
            />
          )}
          <h1
            className={`mx-auto max-w-3xl tracking-tight ${HEADING_SIZE[st.fontSize || 'xl']} ${
              HEADING_WEIGHT[st.fontWeight || 'bold']
            }`}
            style={bodyText}
          >
            {section.heading}
          </h1>
          {section.subheading && (
            <p className="mx-auto mt-4 max-w-2xl text-lg opacity-80" style={bodyText}>
              {section.subheading}
            </p>
          )}
          {section.ctaLabel && (
            <div className="mt-8 flex justify-center">
              <a href={section.ctaUrl || '#capture'}>
                <Button size="lg" style={{ backgroundColor: a }} className="text-white">
                  {section.ctaLabel}
                </Button>
              </a>
            </div>
          )}
        </section>
      )

    case 'benefits':
      return (
        <section className={`px-6 py-14 ${alignCls}`} style={secStyle}>
          <h2 className={headingCls} style={bodyText}>
            {section.heading}
          </h2>
          <div className="mx-auto mt-10 grid max-w-5xl gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {(section.items || []).map((it, i) => (
              <div key={i} className="rounded-xl border bg-card p-6 shadow-sm">
                <div
                  className="mb-3 h-10 w-10 rounded-lg"
                  style={{ backgroundColor: `${a}22`, border: `1px solid ${a}55` }}
                />
                <h3 className="font-semibold">{it.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{it.text}</p>
              </div>
            ))}
          </div>
        </section>
      )

    case 'social-proof':
      return (
        <section className={`px-6 py-14 ${alignCls}`} style={secStyle}>
          <h2 className={headingCls} style={bodyText}>
            {section.heading}
          </h2>
          <div className="mx-auto mt-8 grid max-w-4xl grid-cols-1 gap-6 sm:grid-cols-3">
            {(section.stats || []).map((entry, i) => (
              <div key={i} className="text-center">
                <div className="text-4xl font-extrabold" style={{ color: a }}>
                  {entry.value}
                </div>
                <div className="mt-1 text-sm text-muted-foreground">{entry.label}</div>
              </div>
            ))}
          </div>
        </section>
      )

    case 'testimonials':
      return (
        <section className={`px-6 py-14 ${alignCls}`} style={secStyle}>
          <h2 className={headingCls} style={bodyText}>
            {section.heading}
          </h2>
          <div className="mx-auto mt-10 grid max-w-5xl gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {(section.items || []).map((it, i) => (
              <figure key={i} className="rounded-xl border bg-card p-6 shadow-sm">
                <blockquote className="text-sm">“{it.text}”</blockquote>
                <figcaption className="mt-4 flex items-center gap-3">
                  <img
                    src={`https://img.usecurling.com/ppl/thumbnail?seed=${encodeURIComponent(it.title || String(i))}`}
                    alt=""
                    width={40}
                    height={40}
                    className="h-10 w-10 rounded-full object-cover"
                    loading="lazy"
                  />
                  <span className="text-sm font-medium">{it.title}</span>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
      )

    case 'faq':
      return (
        <section className={`px-6 py-14 ${alignCls}`} style={secStyle}>
          <h2 className={headingCls} style={bodyText}>
            {section.heading}
          </h2>
          <div className="mx-auto mt-8 max-w-2xl divide-y">
            {(section.items || []).map((it, i) => (
              <details key={i} className="group py-4">
                <summary className="cursor-pointer list-none font-medium group-open:text-primary">
                  {it.title}
                </summary>
                <p className="mt-2 text-sm text-muted-foreground">{it.text}</p>
              </details>
            ))}
          </div>
        </section>
      )

    case 'cta':
      return (
        <section className={`px-6 py-16 ${alignCls}`} style={secStyle}>
          <h2 className={`mx-auto max-w-2xl ${headingCls}`} style={bodyText}>
            {section.heading}
          </h2>
          {section.subheading && (
            <p className="mx-auto mt-3 max-w-xl opacity-80" style={bodyText}>
              {section.subheading}
            </p>
          )}
          {section.ctaLabel && (
            <div className="mt-6 flex justify-center">
              <a href={section.ctaUrl || '#capture'}>
                <Button size="lg" style={{ backgroundColor: a }} className="text-white">
                  {section.ctaLabel}
                </Button>
              </a>
            </div>
          )}
        </section>
      )

    case 'capture-form':
      return (
        <section id="capture" className={`px-6 py-16 ${alignCls}`} style={secStyle}>
          <div className="mx-auto max-w-md rounded-2xl border bg-card p-8 shadow-sm">
            <h2 className="text-center text-2xl font-bold">{section.heading}</h2>
            {section.subheading && (
              <p className="mt-2 text-center text-sm text-muted-foreground">{section.subheading}</p>
            )}
            <LeadForm
              pageId={pageId}
              accent={a}
              ctaLabel={section.ctaLabel}
              brandName={brandName}
            />
          </div>
        </section>
      )

    default:
      return null
  }
}

function LeadForm({
  pageId,
  accent,
  ctaLabel,
  brandName,
}: {
  pageId?: string
  accent: string
  ctaLabel?: string
  brandName?: string
}) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [sending, setSending] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (ev: React.FormEvent) => {
    ev.preventDefault()
    setError('')
    if (!pageId) {
      setError('Salve e publique a landing para ativar o formulário.')
      return
    }
    setSending(true)
    try {
      await submitLandingLead(pageId, name.trim(), email.trim())
      setDone(true)
    } catch (err) {
      const msg = (err as { message?: string })?.message || ''
      setError(msg || 'Não foi possível enviar. Tente novamente.')
    } finally {
      setSending(false)
    }
  }

  if (done) {
    return (
      <p className="mt-6 text-center text-sm font-medium" style={{ color: accent }}>
        Pronto! Recebemos seu cadastro{brandName ? ` — ${brandName}` : ''} entrará em contato.
      </p>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="mt-6 space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="lead-name">Nome</Label>
        <Input
          id="lead-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          autoComplete="name"
          maxLength={200}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="lead-email">Email</Label>
        <Input
          id="lead-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="email"
        />
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <Button
        type="submit"
        disabled={sending}
        style={{ backgroundColor: accent }}
        className="w-full text-white"
      >
        {sending ? 'Enviando…' : ctaLabel || 'Quero saber mais'}
      </Button>
    </form>
  )
}
