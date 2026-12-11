import { useState } from 'react'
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
import { CertificateShareButtons } from '@/components/courses/CertificateShareButtons'

/**
 * CertificateView — certificado de conclusão (course_certificates, 0156).
 * Dialog caprichado, imprimível (botão imprime só o certificado via nova
 * janela com o mesmo markup — window.print da página traria o app inteiro).
 */

export function formatCertificateDate(value?: string): string {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })
}

function CertificateMarkup({ cert }: { cert: CourseCertificate }) {
  const completed = formatCertificateDate(cert.completed_at || cert.created)
  return (
    <div className="relative overflow-hidden rounded-xl border-4 border-double border-primary/40 bg-gradient-to-br from-background via-primary/5 to-background p-8 text-center shadow-lg print:shadow-none">
      <div className="pointer-events-none absolute inset-3 rounded-lg border border-primary/20" />
      <div className="relative space-y-4">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-primary/10">
          <Award className="h-8 w-8 text-primary" />
        </div>
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-primary">
          Certificado de Conclusão
        </p>
        <p className="text-sm text-muted-foreground">Certificamos que</p>
        <p className="text-2xl font-bold text-foreground">{cert.user_name || 'Aluno(a)'}</p>
        <p className="text-sm text-muted-foreground">concluiu com sucesso o curso</p>
        <p className="text-xl font-semibold text-primary">{cert.course_title || 'Curso'}</p>
        {completed && (
          <p className="text-sm text-muted-foreground">
            emitido em <span className="font-medium text-foreground">{completed}</span>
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
        <div className="mx-auto mt-4 inline-block rounded-md border border-dashed border-border bg-muted/50 px-4 py-2">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
            Código de verificação
          </p>
          <p className="font-mono text-sm font-semibold text-foreground">{cert.code || '—'}</p>
          {cert.code && (
            <p className="mt-1 break-all text-[11px] text-muted-foreground">
              Verifique em {certificateVerifyUrl(cert.code)}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}

function certificatePrintHtml(cert: CourseCertificate): string {
  const completed = formatCertificateDate(cert.completed_at || cert.created)
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Certificado — ${esc(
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
    .verify{margin-top:12px;font-size:12px;color:#555;word-break:break-all}
    .verify a{color:#7c3aed}
</style></head><body><div class="cert">
  <div class="seal">🏅</div>
  <p class="eyebrow">Certificado de Conclusão</p>
  <p class="label">Certificamos que</p>
  <p class="name">${esc(cert.user_name || 'Aluno(a)')}</p>
  <p class="label">concluiu com sucesso o curso</p>
  <p class="course">${esc(cert.course_title || 'Curso')}</p>
  ${completed ? `<p class="date">emitido em ${esc(completed)}</p>` : ''}
  <div class="code"><span style="font-size:10px;letter-spacing:.1em;color:#888">CÓDIGO DE VERIFICAÇÃO</span><br><b>${esc(
    cert.code || '—',
  )}</b></div>
  ${
    cert.revoked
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
}: {
  cert: CourseCertificate | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [printing, setPrinting] = useState(false)

  const handlePrint = () => {
    if (!cert) return
    setPrinting(true)
    try {
      const w = window.open('', '_blank', 'width=860,height=640')
      if (!w) {
        window.print()
        return
      }
      w.document.write(certificatePrintHtml(cert))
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
            <Award className="h-5 w-5 text-primary" /> Certificado de Conclusão
          </DialogTitle>
          <DialogDescription>
            Emitido automaticamente quando o progresso do curso atinge 100%.
          </DialogDescription>
        </DialogHeader>
        {cert ? (
          <div className="space-y-3">
            <CertificateMarkup cert={cert} />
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
