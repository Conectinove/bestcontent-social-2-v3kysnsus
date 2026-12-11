import { useEffect, useState } from 'react'
import { Loader2, Save, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/hooks/use-toast'
import {
  CERTIFICATE_LAYOUT_DEFAULTS,
  getCertificateLayout,
  saveCertificateLayout,
  type CertificateLayout,
} from '@/services/certificate-layout'
import { CertificateMarkup, setCachedCertificateLayout } from '@/components/courses/CertificateView'

/**
 * CertificateLayoutSettingsPanel — personalização GLOBAL do layout dos
 * certificados (certificate_layout, 0287). Exibido na aba "Cursos" dos Labs,
 * acima do painel "Certificados emitidos" (só admins pela regra da coleção).
 * Form + preview ao vivo com o MESMO componente do diálogo imprimível
 * (CertificateMarkup) e botão salvar.
 */

const EMPTY: CertificateLayout = { ...CERTIFICATE_LAYOUT_DEFAULTS }

/** Certificado de exemplo p/ preview ao vivo (dados inventados, não reais). */
const PREVIEW_CERT = {
  id: 'preview',
  course: 'preview',
  user: 'preview',
  user_name: 'Ana Ribeiro',
  course_title: 'Marketing Digital para Negócios Locais',
  code: 'LEGC-DEMO-2026',
  completed_at: new Date().toISOString(),
  created: new Date().toISOString(),
  updated: new Date().toISOString(),
}

export function CertificateLayoutSettingsPanel() {
  const [layout, setLayout] = useState<CertificateLayout>(EMPTY)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const { toast } = useToast()

  useEffect(() => {
    let alive = true
    getCertificateLayout()
      .then((l) => {
        if (alive) setLayout(l)
      })
      .catch(() => undefined)
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [])

  const set = (patch: Partial<CertificateLayout>) => setLayout((prev) => ({ ...prev, ...patch }))

  const handleSave = async () => {
    setSaving(true)
    try {
      const saved = await saveCertificateLayout(layout)
      setLayout(saved)
      // O cache de sessão do CertificateView (usado por todos os diálogos do
      // app) precisa refletir o layout recém-salvo — senão o próximo diálogo
      // aberto ainda mostraria o layout antigo até um reload da página.
      setCachedCertificateLayout(saved)
      toast({ title: 'Layout salvo', description: 'Novos certificados já saem neste layout.' })
    } catch (err) {
      console.error('[CertificateLayoutSettingsPanel] Erro ao salvar:', err)
      toast({
        variant: 'destructive',
        title: 'Não foi possível salvar',
        description: 'Verifique sua permissão (só admins editam o layout) e tente novamente.',
      })
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <Card className="rounded-2xl p-6">
        <Skeleton className="h-6 w-64" />
        <Skeleton className="mt-4 h-40 w-full rounded-xl" />
      </Card>
    )
  }

  return (
    <Card className="rounded-2xl p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-lg font-semibold">
            <Sparkles className="h-5 w-5 text-primary" aria-hidden="true" />
            Personalizar layout do certificado
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Configuração global: vale para todos os certificados emitidos no portal (diálogo,
            impressão e perfil do aluno).
          </p>
        </div>
        <Button onClick={handleSave} disabled={saving} className="rounded-xl">
          {saving ? (
            <Loader2 className="mr-1 h-4 w-4 animate-spin" />
          ) : (
            <Save className="mr-1 h-4 w-4" />
          )}
          {saving ? 'Salvando…' : 'Salvar layout'}
        </Button>
      </div>

      <div className="mt-5 grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="cert-layout-title">Título do certificado</Label>
            <Input
              id="cert-layout-title"
              value={layout.title}
              onChange={(e) => set({ title: e.target.value })}
              placeholder="Certificado de Conclusão"
              maxLength={120}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cert-layout-opening">Frase de abertura</Label>
            <Input
              id="cert-layout-opening"
              value={layout.opening_text}
              onChange={(e) => set({ opening_text: e.target.value })}
              placeholder="Certificamos que"
              maxLength={300}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cert-layout-footer">Rodapé (opcional)</Label>
            <Textarea
              id="cert-layout-footer"
              value={layout.footer_text}
              onChange={(e) => set({ footer_text: e.target.value })}
              placeholder="Ex.: Emitido pela MidiaViva — válido em todo o território nacional."
              maxLength={300}
              rows={2}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="cert-layout-primary">Cor primária</Label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  aria-label="Cor primária do certificado"
                  value={
                    /^#[0-9a-fA-F]{6}$/.test(layout.primary_color)
                      ? layout.primary_color
                      : '#7c3aed'
                  }
                  onChange={(e) => set({ primary_color: e.target.value })}
                  className="h-9 w-12 cursor-pointer rounded-md border border-input bg-background"
                />
                <Input
                  id="cert-layout-primary"
                  value={layout.primary_color}
                  onChange={(e) => set({ primary_color: e.target.value })}
                  placeholder="#7c3aed"
                  className="font-mono text-xs"
                  maxLength={20}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cert-layout-accent">Cor de destaque</Label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  aria-label="Cor de destaque do certificado"
                  value={
                    /^#[0-9a-fA-F]{6}$/.test(layout.accent_color) ? layout.accent_color : '#7c3aed'
                  }
                  onChange={(e) => set({ accent_color: e.target.value })}
                  className="h-9 w-12 cursor-pointer rounded-md border border-input bg-background"
                />
                <Input
                  id="cert-layout-accent"
                  value={layout.accent_color}
                  onChange={(e) => set({ accent_color: e.target.value })}
                  placeholder="mesma da primária"
                  className="font-mono text-xs"
                  maxLength={20}
                />
              </div>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cert-layout-logo">Logo (URL da imagem)</Label>
            <Input
              id="cert-layout-logo"
              type="url"
              value={layout.logo_url}
              onChange={(e) => set({ logo_url: e.target.value })}
              placeholder="https://…/logo.png"
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="cert-layout-signer-name">Nome do assinante</Label>
              <Input
                id="cert-layout-signer-name"
                value={layout.signer_name}
                onChange={(e) => set({ signer_name: e.target.value })}
                placeholder="Maria Souza"
                maxLength={120}
                autoComplete="off"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cert-layout-signer-role">Cargo do assinante</Label>
              <Input
                id="cert-layout-signer-role"
                value={layout.signer_role}
                onChange={(e) => set({ signer_role: e.target.value })}
                placeholder="Diretora de Ensino"
                maxLength={120}
                autoComplete="off"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cert-layout-signature">Assinatura (URL da imagem, opcional)</Label>
            <Input
              id="cert-layout-signature"
              type="url"
              value={layout.signature_url}
              onChange={(e) => set({ signature_url: e.target.value })}
              placeholder="https://…/assinatura.png"
            />
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            Pré-visualização ao vivo
          </p>
          <CertificateMarkup cert={PREVIEW_CERT} layout={layout} />
        </div>
      </div>
    </Card>
  )
}
