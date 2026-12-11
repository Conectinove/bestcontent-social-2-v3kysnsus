import { useEffect, useState } from 'react'
import { Award, Printer, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { CourseCertificate } from '@/services/course-certificates'
import { certificateVerifyUrl } from '@/services/certificate-verify'
import {
  CERTIFICATE_LAYOUT_DEFAULTS,
  certificateLayoutColors,
  getCertificateLayout,
  type CertificateLayout,
} from '@/services/certificate-layout'
import {
  CertificateFrameDecor,
  certificateFramePrintCss,
  certificateFrameSpec,
} from '@/lib/certificate-frame'
import { CertificateShareButtons } from '@/components/courses/CertificateShareButtons'

/**
 * CertificateView — certificado de conclusão (course_certificates, 0156).
 * Dialog caprichado, imprimível (botão imprime só o certificado via nova
 * janela com o mesmo markup — window.print da página traria o app inteiro).
 * Layout personalizável (certificate_layout, 0287): título, textos, cores,
 * logo, assinatura e assinante vindos da configuração global; sem config,
 * layout clássico. Templates prontos (0288) entram como frame_style —
 * moldura dupla, faixa lateral, barra de cabeçalho, escuro etc. A tarja
 * "Certificado revogado" fica POR CIMA de qualquer layout.
 */

// Cache de sessão: evita refetch a cada diálogo aberto (a config é global).
let layoutCache: CertificateLayout | null = null

export async function loadCertificateLayout(force = false): Promise<CertificateLayout> {
  if (!layoutCache || force) {
    layoutCache = await getCertificateLayout()
  }
  return layoutCache
}

/** Sobrescreve o cache de sessão (ex.: layout vindo do hook público). */
export function setCachedCertificateLayout(l: CertificateLayout | null): void {
  layoutCache = l
}

/** Hook simples p/ consumir o layout em qualquer tela que exiba certificado. */
export function useCertificateLayout(): CertificateLayout | null {
  const [layout, setLayout] = useState<CertificateLayout | null>(layoutCache)
  useEffect(() => {
    if (layoutCache) return
    let alive = true
    loadCertificateLayout()
      .then((l) => {
        if (alive) setLayout(l)
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [])
  return layout
}

export function formatCertificateDate(value?: string): string {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })
}

export function CertificateMarkup({
  cert,
  layout,
  compact = false,
}: {
  cert: CourseCertificate
  layout: CertificateLayout | null
  /** Miniatura (seletor de templates dos Labs): render em escala reduzida. */
  compact?: boolean
}) {
  const l: CertificateLayout = layout || CERTIFICATE_LAYOUT_DEFAULTS
  const { primary, accent } = certificateLayoutColors(l)
  const frame = certificateFrameSpec(l.frame_style, primary, accent)
  const dark = frame.darkContent
  const completed = formatCertificateDate(cert.completed_at || cert.created)
  const hasSignature = Boolean(l.signer_name || l.signer_role || l.signature_url)
  if (compact) {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none relative h-24 w-full select-none overflow-hidden rounded-lg bg-muted/40"
      >
        <div className="absolute left-1/2 top-0 w-[720px] origin-top -translate-x-1/2 scale-[0.155]">
          <CertificateMarkup cert={cert} layout={layout} />
        </div>
      </div>
    )
  }
  return (
    <div
      className={`relative overflow-hidden rounded-xl text-center shadow-lg print:shadow-none ${frame.classes}`}
      style={frame.style}
    >
      <CertificateFrameDecor spec={frame} />
      <div className="relative space-y-4">
        {l.logo_url ? (
          <img
            src={l.logo_url}
            alt="Logo da organização"
            className="mx-auto h-14 w-auto object-contain"
          />
        ) : (
          <div
            className="mx-auto flex h-14 w-14 items-center justify-center rounded-full"
            style={{ background: `${primary}1a` }}
          >
            <Award className="h-8 w-8" style={{ color: primary }} />
          </div>
        )}
        <p className="text-xs font-semibold uppercase tracking-[0.3em]" style={{ color: primary }}>
          {l.title || 'Certificado de Conclusão'}
        </p>
        {l.opening_text && (
          <p className={dark ? 'text-sm text-white/70' : 'text-sm text-muted-foreground'}>
            {l.opening_text}
          </p>
        )}
        <p
          className={dark ? 'text-2xl font-bold text-white' : 'text-2xl font-bold text-foreground'}
        >
          {cert.user_name || 'Aluno(a)'}
        </p>
        <p className={dark ? 'text-sm text-white/70' : 'text-sm text-muted-foreground'}>
          concluiu com sucesso o curso
        </p>
        <p className="text-xl font-semibold" style={{ color: dark ? accent : primary }}>
          {cert.course_title || 'Curso'}
        </p>
        {completed && (
          <p className={dark ? 'text-sm text-white/70' : 'text-sm text-muted-foreground'}>
            emitido em{' '}
            <span className={dark ? 'font-medium text-white' : 'font-medium text-foreground'}>
              {completed}
            </span>
          </p>
        )}
        {cert.revoked && (
          <div className="mx-auto rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-2">
            <p className="text-xs font-bold uppercase tracking-widest text-destructive">
              Certificado revogado
            </p>
            {cert.revoked_at && (
              <p className="mt-0.5 text-[11px] text-destructive/90">
                Revogado em {formatCertificateDate(cert.revoked_at)}
                {cert.revoke_reason ? ` · ${cert.revoke_reason}` : ''}
              </p>
            )}
          </div>
        )}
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
          {cert.code && (
            <p
              className={`mt-1 break-all text-[11px] ${
                dark ? 'text-white/60' : 'text-muted-foreground'
              }`}
            >
              Verifique em {certificateVerifyUrl(cert.code)}
            </p>
          )}
        </div>
        {hasSignature && (
          <div className="mx-auto mt-6 w-64 border-t pt-2" style={{ borderColor: `${accent}88` }}>
            {l.signature_url && (
              <img
                src={l.signature_url}
                alt={`Assinatura de ${l.signer_name || 'responsável'}`}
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
  )
}

function certificatePrintHtml(cert: CourseCertificate, layout: CertificateLayout | null): string {
  const l: CertificateLayout = layout || CERTIFICATE_LAYOUT_DEFAULTS
  const { primary, accent } = certificateLayoutColors(l)
  const frame = certificateFramePrintCss(l.frame_style, primary, accent)
  const completed = formatCertificateDate(cert.completed_at || cert.created)
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  const hasSignature = Boolean(l.signer_name || l.signer_role || l.signature_url)
  const dark = l.frame_style === 'dark'
  const muted = dark ? '#a1a1aa' : '#666'
  const strong = dark ? '#ffffff' : '#111'
  const signatureBlock = hasSignature
    ? `<div class="signer">
        ${l.signature_url ? `<img class="sign-img" src="${esc(l.signature_url)}" alt="Assinatura de ${esc(l.signer_name || 'responsável')}">` : ''}
        ${l.signer_name ? `<p class="sign-name">${esc(l.signer_name)}</p>` : ''}
        ${l.signer_role ? `<p class="sign-role">${esc(l.signer_role)}</p>` : ''}
      </div>`
    : ''
  const footerBlock = l.footer_text ? `<p class="footer">${esc(l.footer_text)}</p>` : ''
  const logoBlock = l.logo_url
    ? `<img class="logo" src="${esc(l.logo_url)}" alt="Logo da organização">`
    : `<div class="seal" style="background:${primary}1a">🏅</div>`
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(
    l.title || 'Certificado',
  )} — ${esc(cert.course_title || 'Curso')}</title><style>
    *{box-sizing:border-box;margin:0;padding:0}
    body{font-family:Georgia,'Times New Roman',serif;background:#fff;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:24px}
    .cert{width:760px;max-width:100%;padding:56px 48px 48px;text-align:center;position:relative;overflow:hidden;border:${frame.border};border-radius:${frame.borderRadius};${frame.backgroundImage ? `background:${frame.backgroundImage};` : ''}${frame.backgroundColor ? `background:${frame.backgroundColor};` : ''}}
    ${frame.inner}
    .logo{max-height:64px;max-width:220px;margin:0 auto 16px;display:block;position:relative}
    .seal{width:64px;height:64px;margin:0 auto 16px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:32px;position:relative}
    .eyebrow{font-size:12px;letter-spacing:.3em;text-transform:uppercase;color:${primary};font-weight:700;position:relative}
    .label{color:${muted};font-size:14px;margin-top:14px;position:relative}
    .name{font-size:32px;font-weight:700;color:${strong};margin-top:6px;position:relative}
    .course{font-size:22px;color:${dark ? accent : primary};font-weight:600;margin-top:6px;position:relative}
    .date{color:${muted};font-size:14px;margin-top:12px;position:relative}
    .date b{color:${strong}}
    .code{display:inline-block;margin-top:22px;padding:10px 18px;border:1px dashed ${dark ? '#52525b' : '#bbb'};border-radius:6px;background:${dark ? 'rgba(255,255,255,.06)' : '#fafafa'};position:relative}
    .code span{font-size:10px;letter-spacing:.1em;color:${muted}}
    .code b{font-family:'Courier New',monospace;font-size:14px;color:${strong}}
    .verify{margin-top:12px;font-size:12px;color:${muted};word-break:break-all;position:relative}
    .verify a{color:${dark ? accent : primary}}
    .signer{margin:26px auto 0;width:280px;border-top:1px solid ${accent}88;padding-top:8px;position:relative}
    .sign-img{max-height:56px;max-width:220px;margin:0 auto;display:block}
    .sign-name{font-size:15px;font-weight:700;color:${strong}}
    .sign-role{font-size:12px;color:${muted}}
    .footer{margin-top:18px;font-size:12px;color:${muted};position:relative}
</style></head><body><div class="cert">
  ${logoBlock}
  <p class="eyebrow">${esc(l.title || 'Certificado de Conclusão')}</p>
  ${l.opening_text ? `<p class="label">${esc(l.opening_text)}</p>` : ''}
  <p class="name">${esc(cert.user_name || 'Aluno(a)')}</p>
  <p class="label">concluiu com sucesso o curso</p>
  <p class="course">${esc(cert.course_title || 'Curso')}</p>
  ${completed ? `<p class="date">emitido em <b>${esc(completed)}</b></p>` : ''}
  <div class="code"><span>CÓDIGO DE VERIFICAÇÃO</span><br><b>${esc(cert.code || '—')}</b></div>
  ${
    cert.revoked
      ? `<div style="margin-top:20px;padding:12px 18px;border:2px solid #dc2626;border-radius:8px;background:#fef2f2;position:relative">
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
  ${signatureBlock}
  ${footerBlock}
  ${
    cert.code
      ? `<p class="verify">Verifique em <a href="${esc(certificateVerifyUrl(cert.code))}">${esc(
          certificateVerifyUrl(cert.code),
        )}</a></p>`
      : ''
  }
</div><script>window.onload=function(){window.print()}</script></body></html>`
}

export function CertificateDialog({
  cert,
  open,
  onOpenChange,
  layout: layoutProp,
}: {
  cert: CourseCertificate | null
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Layout já carregado pela tela (opcional) — evita refetch no abrir. */
  layout?: CertificateLayout | null
}) {
  const [printing, setPrinting] = useState(false)
  const [layoutState, setLayoutState] = useState<CertificateLayout | null>(
    layoutProp ?? layoutCache,
  )
  const layout = layoutProp !== undefined ? layoutProp : layoutState

  useEffect(() => {
    if (!open || layoutProp !== undefined || layoutCache) return
    let alive = true
    loadCertificateLayout()
      .then((l) => {
        if (alive) setLayoutState(l)
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [open, layoutProp])

  const handlePrint = () => {
    if (!cert) return
    setPrinting(true)
    try {
      const w = window.open('', '_blank', 'width=860,height=640')
      if (!w) {
        window.print()
        return
      }
      w.document.write(certificatePrintHtml(cert, layout))
      w.document.close()
    } finally {
      setPrinting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Award className="h-5 w-5 text-primary" /> {layout?.title || 'Certificado de Conclusão'}
          </DialogTitle>
          <DialogDescription>
            Emitido automaticamente quando o progresso do curso atinge 100%.
          </DialogDescription>
        </DialogHeader>
        {cert ? (
          <div className="space-y-3">
            <CertificateMarkup cert={cert} layout={layout} />
            {/* Pedido 3: compartilhar nas redes (LinkedIn, WhatsApp, X, copiar) */}
            <CertificateShareButtons cert={cert} />
            <div className="flex justify-end gap-2 print:hidden">
              <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
                <X className="mr-1 h-4 w-4" /> Fechar
              </Button>
              <Button size="sm" onClick={handlePrint} disabled={printing}>
                <Printer className="mr-1 h-4 w-4" /> Imprimir / Salvar PDF
              </Button>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Certificado não encontrado.</p>
        )}
      </DialogContent>
    </Dialog>
  )
}
