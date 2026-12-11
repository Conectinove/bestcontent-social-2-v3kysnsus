// Página PÚBLICA de verificação de certificados — /verificar-certificado e
// /verificar-certificado/:codigo. Sem login: busca via hook público
// (/backend/v1/certificates/verify/{code}) e mostra o MESMO visual do
// certificado imprimível do app (CertificateView/CertificateDialog).
import { useCallback, useEffect, useId, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { AlertTriangle, BadgeCheck, Loader2, Printer, Search, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { formatCertificateDate } from '@/components/courses/CertificateView'
import { certificateVerifyUrl, verifyCertificateByCode } from '@/services/certificate-verify'
import type { PublicCertificate } from '@/services/certificate-verify'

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

/** Formulário de busca manual (rota base, sem código na URL). */
function VerifySearchForm({ onVerify, busy }: { onVerify: (code: string) => void; busy: boolean }) {
  const [value, setValue] = useState('')
  const searchId = useId()
  const navigate = useNavigate()

  return (
    <form
      role="search"
      noValidate
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault()
        const code = value.trim().toUpperCase()
        if (code) navigate(`/verificar-certificado/${encodeURIComponent(code)}`)
      }}
    >
      <Label htmlFor={searchId} className="text-sm font-semibold text-foreground">
        Código do certificado
      </Label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          id={searchId}
          name="code"
          value={value}
          onChange={(e) => setValue(e.target.value.toUpperCase())}
          placeholder={CODE_PLACEHOLDER}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="characters"
          spellCheck={false}
          enterKeyHint="search"
          className="font-mono uppercase sm:flex-1"
        />
        <Button type="submit" aria-disabled={busy} className="font-bold">
          {busy ? (
            <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden />
          ) : (
            <Search className="mr-1.5 h-4 w-4" aria-hidden />
          )}
          {busy ? 'Verificando…' : 'Verificar'}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        O código está no rodapé do certificado, no formato {CODE_PLACEHOLDER}.
      </p>
    </form>
  )
}

/** Cartão de resultado "encontrado" — reusa o layout imprimível do app. */
function ValidResult({ cert, onPrint }: { cert: PublicCertificate; onPrint: () => void }) {
  return (
    <div className="space-y-6" role="status">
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

      {/* Mesmo layout imprimível do CertificateView (borda dupla, selo, tipografia). */}
      <div className="relative overflow-hidden rounded-xl border-4 border-double border-primary/40 bg-gradient-to-br from-background via-primary/5 to-background p-6 text-center shadow-lg sm:p-8">
        <div className="pointer-events-none absolute inset-3 rounded-lg border border-primary/20" />
        <div className="relative space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-primary/10">
            <ShieldCheck className="h-8 w-8 text-primary" aria-hidden />
          </div>
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-primary">
            Certificado de Conclusão
          </p>
          <p className="text-sm text-muted-foreground">Certificamos que</p>
          <p className="text-2xl font-bold text-foreground">{cert.user_name || 'Aluno(a)'}</p>
          <p className="text-sm text-muted-foreground">concluiu com sucesso o curso</p>
          <p className="text-xl font-semibold text-primary">{cert.course_title || 'Curso'}</p>
          <p className="text-sm text-muted-foreground">
            emitido em{' '}
            <span className="font-medium text-foreground">
              {formatCertificateDate(cert.issued_at)}
            </span>
          </p>
          <div className="mx-auto mt-4 inline-block rounded-md border border-dashed border-border bg-muted/50 px-4 py-2">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
              Código de verificação
            </p>
            <p className="font-mono text-sm font-semibold text-foreground">{cert.code || '—'}</p>
          </div>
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

/** Cartão de resultado "não encontrado" — mensagem clara, sem expor dados. */
function NotFoundResult() {
  return (
    <div
      className="flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/10 p-4"
      role="status"
    >
      <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-destructive" aria-hidden />
      <div>
        <p className="text-base font-bold text-destructive">Certificado não encontrado</p>
        <p className="text-sm text-destructive/90">
          O código informado está incorreto ou o certificado não existe. Confira os caracteres e
          tente novamente — se o problema persistir, procure quem emitiu o certificado.
        </p>
      </div>
    </div>
  )
}

export default function CertificateVerifyPage() {
  const { codigo = '' } = useParams<{ codigo: string }>()
  const navigate = useNavigate()
  const [cert, setCert] = useState<PublicCertificate | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [busy, setBusy] = useState(false)

  const runVerify = useCallback(async (code: string) => {
    setBusy(true)
    setNotFound(false)
    setCert(null)
    try {
      const res = await verifyCertificateByCode(code)
      if (res) setCert(res)
      else setNotFound(true)
    } finally {
      setBusy(false)
    }
  }, [])

  useEffect(() => {
    if (codigo) runVerify(codigo)
  }, [codigo, runVerify])

  const handlePrint = () => {
    if (!cert) return
    const esc = (s: string) =>
      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
    const w = window.open('', '_blank', 'width=860,height=640')
    if (!w) return
    w.document
      .write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Certificado — ${esc(
      cert.course_title || 'Curso',
    )}</title><style>
      *{box-sizing:border-box;margin:0;padding:0}
      body{font-family:Georgia,'Times New Roman',serif;background:#fff;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:24px}
      .cert{width:760px;max-width:100%;padding:56px 48px;text-align:center;border:6px double #7c3aed;border-radius:12px;position:relative}
      .cert:before{content:'';position:absolute;inset:12px;border:1px solid rgba(124,58,237,.35);border-radius:8px}
      .seal{width:64px;height:64px;margin:0 auto 16px;border-radius:50%;background:rgba(124,58,237,.12);display:flex;align-items:center;justify-content:center;font-size:32px}
      .eyebrow{font-size:12px;letter-spacing:.3em;text-transform:uppercase;color:#7c3aed;font-weight:700}
      .label{color:#666;font-size:14px;margin-top:14px}
      .name{font-size:32px;font-weight:700;color:#111;margin-top:6px}
      .course{font-size:22px;color:#7c3aed;font-weight:600;margin-top:6px}
      .date{color:#555;font-size:14px;margin-top:12px}
      .code{display:inline-block;margin-top:22px;padding:10px 18px;border:1px dashed #bbb;border-radius:6px;background:#fafafa}
      .code b{font-family:'Courier New',monospace;font-size:14px;color:#111}
      .verify{margin-top:14px;font-size:12px;color:#666;word-break:break-all}
      .verify a{color:#7c3aed}
    </style></head><body><div class="cert">
      <div class="seal">🏅</div>
      <p class="eyebrow">Certificado de Conclusão</p>
      <p class="label">Certificamos que</p>
      <p class="name">${esc(cert.user_name || 'Aluno(a)')}</p>
      <p class="label">concluiu com sucesso o curso</p>
      <p class="course">${esc(cert.course_title || 'Curso')}</p>
      <p class="date">emitido em ${esc(formatCertificateDate(cert.issued_at))}</p>
      <div class="code"><span style="font-size:10px;letter-spacing:.1em;color:#888">CÓDIGO DE VERIFICAÇÃO</span><br><b>${esc(
        cert.code || '—',
      )}</b></div>
      <p class="verify">Verifique em ${esc(certificateVerifyUrl(cert.code))}</p>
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
            verificação que aparece no documento.
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-8">
          <VerifySearchForm onVerify={runVerify} busy={busy} />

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
              <NotFoundResult />
            </div>
          )}

          {!busy && cert && (
            <div className="mt-6">
              <ValidResult cert={cert} onPrint={handlePrint} />
            </div>
          )}
        </div>

        {!codigo && !busy && (
          <p className="mt-6 text-center text-xs text-muted-foreground">
            Dica: se você tem o link completo do certificado, ele já traz o código — abra
            <span className="font-mono"> /verificar-certificado/SEU-CODIGO </span>
            direto no navegador.
          </p>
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
