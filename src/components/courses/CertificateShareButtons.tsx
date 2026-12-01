import { useState } from 'react'
import { Check, Copy, Linkedin, MessageCircle, Twitter } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { toast } from '@/hooks/use-toast'
import type { CourseCertificate } from '@/services/course-certificates'

/**
 * COMPARTILHAR CERTIFICADO NAS REDES (pedido 3): LinkedIn, WhatsApp,
 * X/Twitter e "copiar link/texto". Texto pronto no padrão pedido
 * ("🎓 Concluí o curso X no MidiaViva.ai! Certificado MV-…") + link do
 * portal. Links diretos oficiais (linkedin.com/sharing/share-offsite,
 * wa.me, twitter.com/intent/tweet); Web Share API opcional via botão do
 * sistema quando disponível.
 */

function portalUrl(): string {
  return typeof window !== 'undefined' ? window.location.origin : 'https://midiaviva.ai'
}

export function buildCertificateShareText(cert: CourseCertificate): string {
  const courseTitle = cert.course_title || 'um curso'
  return `🎓 Concluí o curso ${courseTitle} no MidiaViva.ai! Certificado ${cert.code || ''}`.trim()
}

export function CertificateShareButtons({ cert }: { cert: CourseCertificate }) {
  const [copied, setCopied] = useState(false)
  const text = buildCertificateShareText(cert)
  const url = portalUrl()
  const combined = `${text} — ${url}`

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title: 'Meu certificado MidiaViva', text, url })
        return
      } catch {
        /* usuário cancelou — segue para os links diretos */
      }
    }
    openShare(`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`)
  }

  const openShare = (href: string) => {
    window.open(href, '_blank', 'noopener,noreferrer')
  }

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(combined)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      toast({
        title: 'Não foi possível copiar',
        description: 'Seu navegador bloqueou o acesso à área de transferência.',
        variant: 'destructive',
      })
    }
  }

  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Compartilhar conquista
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          className="rounded-xl bg-[#0a66c2] font-bold text-white hover:bg-[#0a66c2]/90"
          onClick={() =>
            openShare(
              `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`,
            )
          }
          aria-label="Compartilhar certificado no LinkedIn"
        >
          <Linkedin className="mr-1.5 h-4 w-4" aria-hidden />
          LinkedIn
        </Button>
        <Button
          type="button"
          size="sm"
          className="rounded-xl bg-[#25d366] font-bold text-white hover:bg-[#25d366]/90"
          onClick={() => openShare(`https://wa.me/?text=${encodeURIComponent(combined)}`)}
          aria-label="Compartilhar certificado no WhatsApp"
        >
          <MessageCircle className="mr-1.5 h-4 w-4" aria-hidden />
          WhatsApp
        </Button>
        <Button
          type="button"
          size="sm"
          className="rounded-xl bg-foreground font-bold text-background hover:bg-foreground/90"
          onClick={() =>
            openShare(
              `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`,
            )
          }
          aria-label="Compartilhar certificado no X (Twitter)"
        >
          <Twitter className="mr-1.5 h-4 w-4" aria-hidden />
          X / Twitter
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="rounded-xl font-bold"
          onClick={handleCopy}
          aria-label="Copiar texto e link do certificado"
        >
          {copied ? (
            <Check className="mr-1.5 h-4 w-4 text-emerald-600" aria-hidden />
          ) : (
            <Copy className="mr-1.5 h-4 w-4" aria-hidden />
          )}
          {copied ? 'Copiado!' : 'Copiar link/texto'}
        </Button>
        {typeof navigator !== 'undefined' && navigator.share && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="rounded-xl font-bold text-primary"
            onClick={handleNativeShare}
            aria-label="Compartilhar usando o menu do dispositivo"
          >
            Outros…
          </Button>
        )}
      </div>
      <span className="sr-only" role="status">
        {copied ? 'Texto e link do certificado copiados' : ''}
      </span>
    </div>
  )
}
