// Página PÚBLICA de verificação de certificados — /verificar-certificado,
// /verificar-certificado/:codigo e /verificar-certificado?name=... Sem login:
// busca via hooks públicos (/backend/v1/certificates/verify/{code} e
// /verify-by-name?name=) e mostra o MESMO visual do certificado imprimível
// do app (CertificateView/CertificateDialog) — com o layout personalizado
// salvo nos Labs (certificate_layout, 0287): cores, logo, textos, assinatura.
import { useCallback, useEffect, useId, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  AlertTriangle,
  BadgeCheck,
  ChevronRight,
  Loader2,
  Printer,
  Search,
  ShieldCheck,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { formatCertificateDate } from '@/components/courses/CertificateView'
import {
  CERTIFICATE_LAYOUT_DEFAULTS,
  certificateLayoutColors,
  normalizeCertificateLayout,
  type CertificateLayout,
} from '@/services/certificate-layout'
import {
  CertificateFrameDecor,
  certificateFramePrintCss,
  certificateFrameSpec,
} from '@/lib/certificate-frame'
import {
  certificateVerifyUrl,
  verifyCertificateByCode,
  verifyCertificatesByName,
} from '@/services/certificate-verify'
import type { PublicCertificate, PublicVerifyResponse } from '@/services/certificate-verify'

const CODE_PLACEHOLDER = 'LEGC-XXXX-XXXX'

/** Marca do aplicativo (logo tipográfico + tagline), clicável para o início. */
function BrandHeader() {
  return (
    <header className="border-b border-border/60 bg-background/80 backdrop-blur-sm">
      <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4">
        <Link
          to="/"
          className="flex items-center gap-2.5 rounded-md focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-base font-black text-primary-foreground">
            M
          </span>
          <span className="leading-tight">
            <span className="block text-sm font-black tracking-tight text-foreground">
              MidiaViva
            </span>
            <span className="block text-[10px] font-medium text-muted-foreground">
              Verificação de certificados
            </span>
          </span>
        </Link>
        <Link
          to="/login"
          className="text-xs font-semibold text-primary underline-offset-2 hover:underline"
        >
          Entrar
        </Link>
      </div>
    </header>
  )
}

interface SearchValues {
  code: string
  name: string
}

/** Formulário de busca manual (rota base): por código OU por nome do aluno. */
function VerifySearchForm({
  onSearch,
  busy,
  initialName,
}: {
  onSearch: (values: SearchValues) => void
  busy: boolean
  initialName: string
}) {
  const [code, setCode] = useState('')
  const [name, setName] = useState(initialName)
  const codeId = useId()
  const nameId = useId()
  const navigate = useNavigate()

  return (
    <form
      role="search"
      noValidate
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault()
        const normalizedCode = code.trim().toUpperCase()
        const normalizedName = name.trim()
        // Código preenchido tem precedência (comportamento original intacto).
        if (normalizedCode) {
          navigate(`/verificar-certificado/${encodeURIComponent(normalizedCode)}`)
        } else if (normalizedName.length >= 2) {
          navigate(`/verificar-certificado?name=${encodeURIComponent(normalizedName)}`)
        }
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor={codeId} className="text-sm font-semibold text-foreground">
          Código do certificado
        </Label>
        <Input
          id={codeId}
          name="code"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder={CODE_PLACEHOLDER}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="characters"
          spellCheck={false}
          enterKeyHint="search"
          className="font-mono uppercase"
        />
        <p className="text-xs text-muted-foreground">
          O código está no rodapé do certificado, no formato {CODE_PLACEHOLDER}.
        </p>
      </div>

      <div className="flex items-center gap-3" aria-hidden>
        <span className="h-px flex-1 bg-border" />
        <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
          ou
        </span>
        <span className="h-px flex-1 bg-border" />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={nameId} className="text-sm font-semibold text-foreground">
          Nome do aluno
        </Label>
        <Input
          id={nameId}
          name="student-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ex.: Maria Silva"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="search"
          className="sm:flex-1"
        />
      </div>

      <Button type="submit" aria-disabled={busy} className="w-full font-bold sm:w-auto">
        {busy ? (
          <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden />
        ) : (
          <Search className="mr-1.5 h-4 w-4" aria-hidden />
        )}
        {busy ? 'Verificando…' : 'Verificar'}
      </Button>
    </form>
  )
}

/** Cartão de resultado "encontrado" — reusa o layout imprimível do app.
 *  Quando o certificado está revogado, o selo verde dá lugar ao vermelho. */
function ValidResult({
  cert,
  layout,
  onPrint,
}: {
  cert: PublicCertificate
  layout: CertificateLayout | null
  onPrint: () => void
}) {
  const revoked = !!cert.revoked
  const l: CertificateLayout = layout || CERTIFICATE_LAYOUT_DEFAULTS
  const { primary, accent } = certificateLayoutColors(l)
  // Moldura via templates/frame_style (0288) — mesmo visual do app. A tarja
  // de revogado fica POR CIMA de qualquer template (layout clássico nela).
  const frame = revoked
    ? certificateFrameSpec('double', primary, accent)
    : certificateFrameSpec(l.frame_style, primary, accent)
  const dark = frame.darkContent && !revoked
  return (
    <div className="space-y-6" role="status">
      {revoked ? (
        <div className="flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/10 p-4">
          <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-destructive" aria-hidden />
          <div>
            <p className="text-base font-bold text-destructive">Certificado revogado</p>
            <p className="text-sm text-destructive/90">
              Este certificado foi emitido pelo MidiaViva, mas foi revogado e{' '}
              <strong>não é mais válido</strong>.
              {cert.revoked_at
                ? ` Revogado em ${formatCertificateDate(cert.revoked_at)}${
                    cert.revoke_reason ? ` — Motivo: ${cert.revoke_reason}` : ''
                  }`
                : ''}
            </p>
          </div>
        </div>
      ) : (
        <>
          <div className="flex items-start gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
            <BadgeCheck className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600" aria-hidden />
            <div>
              <p className="text-base font-bold text-emerald-700 dark:text-emerald-400">
                Certificado válido
              </p>
              <p className="text-sm text-emerald-700/90 dark:text-emerald-400/90">
                Este certificado foi emitido pelo MidiaViva e conferido no momento da consulta.
              </p>
            </div>
          </div>
          {cert.payment_required && !cert.paid && (
            <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-hidden />
              <div>
                <p className="text-sm font-bold text-amber-700">Pagamento pendente</p>
                <p className="text-sm text-amber-700/90">
                  O certificado é autêntico, mas o pagamento da emissão ainda não foi confirmado
                  pela organização.
                </p>
              </div>
            </div>
          )}
        </>
      )}

      {/* Mesmo layout imprimível do CertificateView (agora via frame_style, 0288)
          com o layout personalizado (certificate_layout, 0287). A tarja de
          revogado fica POR CIMA de qualquer template. */}
      <div
        className={`relative overflow-hidden rounded-xl text-center shadow-lg sm:p-8 ${frame.classes}`}
        style={revoked ? { borderColor: primary } : frame.style}
      >
        {!revoked && <CertificateFrameDecor spec={frame} />}
        <div className="relative space-y-4">
          {revoked ? (
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-destructive/10">
              <ShieldCheck className="h-8 w-8 text-destructive" aria-hidden />
            </div>
          ) : l.logo_url ? (
            <img
              src={l.logo_url}
              alt="Logo da organização"
              width={220}
              height={56}
              className="mx-auto h-14 w-auto object-contain"
            />
          ) : (
            <div
              className="mx-auto flex h-14 w-14 items-center justify-center rounded-full"
              style={{ background: `${primary}1a` }}
            >
              <ShieldCheck className="h-8 w-8" style={{ color: primary }} aria-hidden />
            </div>
          )}
          <p
            className="text-xs font-semibold uppercase tracking-[0.3em]"
            style={{ color: revoked ? undefined : primary }}
          >
            {l.title || 'Certificado de Conclusão'}
          </p>
          {l.opening_text && (
            <p className={`text-sm ${dark ? 'text-white/70' : 'text-muted-foreground'}`}>
              {l.opening_text}
            </p>
          )}
          <p className={`text-2xl font-bold ${dark ? 'text-white' : 'text-foreground'}`}>
            {cert.user_name || 'Aluno(a)'}
          </p>
          <p className={`text-sm ${dark ? 'text-white/70' : 'text-muted-foreground'}`}>
            concluiu com sucesso o curso
          </p>
          <p
            className="text-xl font-semibold"
            style={{ color: revoked ? undefined : dark ? accent : primary }}
          >
            {cert.course_title || 'Curso'}
          </p>
          <p className={`text-sm ${dark ? 'text-white/70' : 'text-muted-foreground'}`}>
            emitido em{' '}
            <span className={`font-medium ${dark ? 'text-white' : 'text-foreground'}`}>
              {formatCertificateDate(cert.issued_at)}
            </span>
          </p>
          <div
            className={`mx-auto mt-4 inline-block rounded-md border border-dashed px-4 py-2 ${
              dark ? 'border-white/30 bg-white/5' : 'border-border bg-muted/50'
            }`}
          >
            <p
              className={`text-[10px] uppercase tracking-wider ${
                dark ? 'text-white/60' : 'text-muted-foreground'
              }`}
            >
              Código de verificação
            </p>
            <p
              className={`font-mono text-sm font-semibold ${dark ? 'text-white' : 'text-foreground'}`}
            >
              {cert.code || '—'}
            </p>
          </div>
          {!revoked && Boolean(l.signer_name || l.signer_role || l.signature_url) && (
            <div className="mx-auto mt-6 w-64 border-t pt-2" style={{ borderColor: `${accent}88` }}>
              {l.signature_url && (
                <img
                  src={l.signature_url}
                  alt={`Assinatura de ${l.signer_name || 'responsável'}`}
                  width={220}
                  height={48}
                  className="mx-auto mb-1 h-12 w-auto object-contain"
                />
              )}
              {l.signer_name && (
                <p className={`text-sm font-semibold ${dark ? 'text-white' : 'text-foreground'}`}>
                  {l.signer_name}
                </p>
              )}
              {l.signer_role && (
                <p className={`text-xs ${dark ? 'text-white/60' : 'text-muted-foreground'}`}>
                  {l.signer_role}
                </p>
              )}
            </div>
          )}
          {l.footer_text && (
            <p className={`mt-4 text-xs ${dark ? 'text-white/60' : 'text-muted-foreground'}`}>
              {l.footer_text}
            </p>
          )}
        </div>
      </div>

      <div className="flex justify-end">
        <Button type="button" variant="outline" size="sm" onClick={onPrint}>
          <Printer className="mr-1.5 h-4 w-4" aria-hidden />
          Imprimir / Salvar PDF
        </Button>
      </div>
    </div>
  )
}

/** Lista de resultados da busca por nome — cards com apenas campos públicos. */
function NameResults({ results, name }: { results: PublicCertificate[]; name: string }) {
  const revokedCount = results.filter((r) => r.revoked).length
  return (
    <div className="space-y-4" role="status">
      <div className="flex items-start gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
        <BadgeCheck className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600" aria-hidden />
        <div>
          <p className="text-base font-bold text-emerald-700 dark:text-emerald-400">
            {results.length === 1
              ? '1 certificado válido encontrado'
              : `${results.length} certificados válidos encontrados`}
          </p>
          <p className="text-sm text-emerald-700/90 dark:text-emerald-400/90">
            Emitidos pelo MidiaViva para “{name}”. Toque em um resultado para ver o certificado
            completo.
          </p>
          {revokedCount > 0 && (
            <p className="mt-1 text-xs font-semibold text-amber-700 dark:text-amber-400">
              Atenção: {revokedCount}
              {revokedCount === 1 ? ' deles está revogado' : ' deles estão revogados'}.
            </p>
          )}
        </div>
      </div>

      <ul className="space-y-3">
        {results.map((cert) => (
          <li key={cert.code}>
            <Link
              to={`/verificar-certificado/${encodeURIComponent(cert.code)}`}
              className="group flex items-center gap-4 rounded-xl border border-border bg-card p-4 shadow-sm transition-colors hover:border-primary/40 hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <span
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                  cert.revoked ? 'bg-destructive/10' : 'bg-emerald-500/10'
                }`}
              >
                {cert.revoked ? (
                  <AlertTriangle className="h-5 w-5 text-destructive" aria-hidden />
                ) : (
                  <BadgeCheck className="h-5 w-5 text-emerald-600" aria-hidden />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-foreground">
                    {cert.user_name || 'Aluno(a)'}
                  </span>
                  {cert.revoked ? (
                    <span className="rounded-full border border-destructive/30 bg-destructive/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-destructive">
                      Revogado
                    </span>
                  ) : (
                    <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                      Certificado válido
                    </span>
                  )}
                </span>
                <span className="mt-0.5 block truncate text-sm text-muted-foreground">
                  {cert.course_title || 'Curso'} · emitido em{' '}
                  {formatCertificateDate(cert.issued_at)}
                </span>
                <span className="mt-0.5 block font-mono text-xs text-muted-foreground">
                  {cert.code || '—'}
                </span>
              </span>
              <ChevronRight
                className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                aria-hidden
              />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Cartão de resultado "não encontrado" — mensagem clara, sem expor dados. */
function NotFoundResult({ mode }: { mode: 'code' | 'name' }) {
  const isName = mode === 'name'
  return (
    <div
      className="flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/10 p-4"
      role="status"
    >
      <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-destructive" aria-hidden />
      <div>
        <p className="text-base font-bold text-destructive">
          {isName ? 'Nenhum certificado encontrado para este nome' : 'Certificado não encontrado'}
        </p>
        <p className="text-sm text-destructive/90">
          {isName
            ? 'Não encontramos certificados emitidos para o nome informado. Confira a grafia (ou tente apenas o primeiro nome) e tente novamente — se o problema persistir, procure quem emitiu o certificado.'
            : 'O código informado está incorreto ou o certificado não existe. Confira os caracteres e tente novamente — se o problema persistir, procure quem emitiu o certificado.'}
        </p>
      </div>
    </div>
  )
}

export default function CertificateVerifyPage() {
  const { codigo = '' } = useParams<{ codigo: string }>()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const nameQuery = searchParams.get('name') || ''

  const [cert, setCert] = useState<PublicCertificate | null>(null)
  const [layout, setLayout] = useState<CertificateLayout | null>(null)
  const [results, setResults] = useState<PublicCertificate[] | null>(null)
  const [notFound, setNotFound] = useState<'code' | 'name' | null>(null)
  const [busy, setBusy] = useState(false)

  const runVerify = useCallback(async (code: string) => {
    setBusy(true)
    setNotFound(null)
    setCert(null)
    setResults(null)
    try {
      const res: PublicVerifyResponse | null = await verifyCertificateByCode(code)
      if (res) {
        // Layout personalizado vindo do hook público (0287); {} -> null e a
        // página usa os padrões do código (layout clássico).
        setCert(res.certificate ?? null)
        setLayout(
          res.layout && Object.keys(res.layout).length > 0
            ? normalizeCertificateLayout(res.layout)
            : null,
        )
      } else {
        setNotFound('code')
      }
    } finally {
      setBusy(false)
    }
  }, [])

  const runNameSearch = useCallback(async (name: string) => {
    setBusy(true)
    setNotFound(null)
    setCert(null)
    setResults(null)
    try {
      const res = await verifyCertificatesByName(name)
      const list = res?.results || []
      if (res && list.length > 0) {
        setResults(list)
        setLayout(
          res.layout && Object.keys(res.layout).length > 0
            ? normalizeCertificateLayout(res.layout)
            : null,
        )
      } else {
        setNotFound('name')
      }
    } finally {
      setBusy(false)
    }
  }, [])

  useEffect(() => {
    if (codigo) runVerify(codigo)
  }, [codigo, runVerify])

  useEffect(() => {
    if (!codigo && nameQuery) runNameSearch(nameQuery)
  }, [codigo, nameQuery, runNameSearch])

  // Busca a partir do formulário: código tem precedência; nome vai para ?name=.
  const handleSearch = useCallback(
    ({ code, name }: SearchValues) => {
      if (code) {
        setResults(null)
        setNotFound(null)
        setCert(null)
        navigate(`/verificar-certificado/${encodeURIComponent(code)}`)
        return
      }
      const normalizedName = name.trim()
      if (normalizedName.length < 2) return
      setResults(null)
      setNotFound(null)
      setCert(null)
      // Mesma busca repetida: navigate não dispara o effect — roda direto.
      if (normalizedName === nameQuery && !codigo) {
        runNameSearch(normalizedName)
      } else {
        navigate(`/verificar-certificado?name=${encodeURIComponent(normalizedName)}`)
      }
    },
    [codigo, nameQuery, navigate, runNameSearch],
  )

  const clearNameQuery = useCallback(() => {
    if (codigo) navigate('/verificar-certificado', { replace: true })
    else setSearchParams({}, { replace: true })
  }, [codigo, navigate, setSearchParams])

  // Impressão pública — MESMO markup do CertificateDialog (CertificateView),
  // com o layout personalizado (cores, logo, textos, assinatura).
  const handlePrint = () => {
    if (!cert) return
    const l: CertificateLayout = layout || CERTIFICATE_LAYOUT_DEFAULTS
    const { primary, accent } = certificateLayoutColors(l)
    const esc = (s: string) =>
      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
    const revoked = !!cert.revoked
    // Moldura via frame_style (0288); revogado cai no clássico (double).
    const frame = certificateFramePrintCss(revoked ? 'double' : l.frame_style, primary, accent)
    const dark = !revoked && l.frame_style === 'dark'
    const muted = dark ? '#a1a1aa' : '#666'
    const strong = dark ? '#ffffff' : '#111'
    const hasSignature = Boolean(l.signer_name || l.signer_role || l.signature_url)
    const logoBlock = revoked
      ? `<div class="seal" style="background:rgba(220,38,38,.12)">🛡</div>`
      : l.logo_url
        ? `<img class="logo" src="${esc(l.logo_url)}" alt="Logo da organização">`
        : `<div class="seal" style="background:${primary}1a">🛡</div>`
    const signatureBlock =
      !revoked && hasSignature
        ? `<div class="signer" style="border-top:1px solid ${accent}88">
        ${l.signature_url ? `<img class="sign-img" src="${esc(l.signature_url)}" alt="Assinatura de ${esc(l.signer_name || 'responsável')}">` : ''}
        ${l.signer_name ? `<p class="sign-name">${esc(l.signer_name)}</p>` : ''}
        ${l.signer_role ? `<p class="sign-role">${esc(l.signer_role)}</p>` : ''}
      </div>`
        : ''
    const footerBlock = l.footer_text ? `<p class="footer">${esc(l.footer_text)}</p>` : ''
    const w = window.open('', '_blank', 'width=860,height=640')
    if (!w) return
    w.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(
      l.title || 'Certificado',
    )} — ${esc(cert.course_title || 'Curso')}</title><style>
      *{box-sizing:border-box;margin:0;padding:0}
      body{font-family:Georgia,'Times New Roman',serif;background:#fff;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:24px}
      .cert{width:760px;max-width:100%;padding:56px 48px;text-align:center;position:relative;border:${frame.border};border-radius:${frame.borderRadius};${frame.backgroundImage ? `background:${frame.backgroundImage};` : ''}${frame.backgroundColor ? `background:${frame.backgroundColor};` : ''}}
      ${frame.inner}
      .logo{max-height:64px;max-width:220px;margin:0 auto 16px;display:block}
      .seal{width:64px;height:64px;margin:0 auto 16px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:32px}
      .eyebrow{font-size:12px;letter-spacing:.3em;text-transform:uppercase;color:${primary};font-weight:700}
      .label{color:${muted};font-size:14px;margin-top:14px}
      .name{font-size:32px;font-weight:700;color:${strong};margin-top:6px}
      .course{font-size:22px;color:${dark ? accent : primary};font-weight:600;margin-top:6px}
      .date{color:${muted};font-size:14px;margin-top:12px}
      .code{display:inline-block;margin-top:22px;padding:10px 18px;border:1px dashed ${dark ? '#52525b' : '#bbb'};border-radius:6px;background:${dark ? 'rgba(255,255,255,.06)' : '#fafafa'}}
      .code b{font-family:'Courier New',monospace;font-size:14px;color:${strong}}
      .verify{margin-top:14px;font-size:12px;color:${muted};word-break:break-all}
      .verify a{color:${dark ? accent : primary}}
      .signer{margin:26px auto 0;width:280px;padding-top:8px}
      .sign-img{max-height:56px;max-width:220px;margin:0 auto;display:block}
      .sign-name{font-size:15px;font-weight:700;color:${strong}}
      .sign-role{font-size:12px;color:${muted}}
      .footer{margin-top:18px;font-size:12px;color:${muted}}
    </style></head><body><div class="cert">
      ${logoBlock}
      <p class="eyebrow">${esc(l.title || 'Certificado de Conclusão')}</p>
      ${l.opening_text ? `<p class="label">${esc(l.opening_text)}</p>` : ''}
      <p class="name">${esc(cert.user_name || 'Aluno(a)')}</p>
      <p class="label">concluiu com sucesso o curso</p>
      <p class="course">${esc(cert.course_title || 'Curso')}</p>
      <p class="date">emitido em ${esc(formatCertificateDate(cert.issued_at))}</p>
      ${
        revoked
          ? `<div style="margin-top:20px;padding:12px 18px;border:2px solid #dc2626;border-radius:8px;background:#fef2f2">
              <p style="font-size:14px;font-weight:700;letter-spacing:.2em;color:#dc2626;text-transform:uppercase">Certificado revogado</p>
              ${
                cert.revoked_at
                  ? `<p style="margin-top:4px;font-size:12px;color:#7f1d1d">Revogado em ${esc(
                      formatCertificateDate(cert.revoked_at),
                    )}${cert.revoke_reason ? ` · ${esc(cert.revoke_reason)}` : ''}</p>`
                  : ''
              }
            </div>`
          : ''
      }
      <div class="code"><span style="font-size:10px;letter-spacing:.1em;color:#888">CÓDIGO DE VERIFICAÇÃO</span><br><b>${esc(
        cert.code || '—',
      )}</b></div>
      ${signatureBlock}
      ${footerBlock}
      <p class="verify">Verifique em <a href="${esc(certificateVerifyUrl(cert.code))}">${esc(
        certificateVerifyUrl(cert.code),
      )}</a></p>
    </div><script>window.onload=function(){window.print()}</script></body></html>`)
    w.document.close()
  }

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <BrandHeader />

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10">
        <div className="mb-8 space-y-2 text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">
            Verificação pública
          </p>
          <h1 className="text-2xl font-black tracking-tight text-foreground sm:text-3xl">
            Verificar certificado
          </h1>
          <p className="mx-auto max-w-md text-sm text-muted-foreground">
            Confira a autenticidade de um certificado emitido pelo MidiaViva. Digite o código de
            verificação do documento ou o nome do aluno.
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-8">
          <VerifySearchForm onSearch={handleSearch} busy={busy} initialName={nameQuery} />

          {busy && (
            <p
              className="mt-6 flex items-center justify-center gap-2 text-sm text-muted-foreground"
              role="status"
            >
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              Consultando o certificado…
            </p>
          )}

          {!busy && notFound && (
            <div className="mt-6">
              <NotFoundResult mode={notFound} />
            </div>
          )}

          {!busy && cert && (
            <div className="mt-6">
              <ValidResult cert={cert} layout={layout} onPrint={handlePrint} />
            </div>
          )}

          {!busy && results && (
            <div className="mt-6">
              <NameResults results={results} name={nameQuery} />
            </div>
          )}
        </div>

        {!codigo && !nameQuery && !busy && (
          <p className="mt-6 text-center text-xs text-muted-foreground">
            Dica: se você tem o link completo do certificado, ele já traz o código — abra
            <span className="font-mono"> /verificar-certificado/SEU-CODIGO </span>
            direto no navegador.
          </p>
        )}

        {(codigo || nameQuery) && !busy && (
          <div className="mt-6 text-center">
            <Button type="button" variant="link" size="sm" onClick={clearNameQuery}>
              Nova busca
            </Button>
          </div>
        )}
      </main>

      <footer className="border-t border-border/60 py-6 text-center">
        <p className="text-[11px] text-muted-foreground">
          © {new Date().getFullYear()} MidiaViva · Powered by BestContent
        </p>
      </footer>
    </div>
  )
}
