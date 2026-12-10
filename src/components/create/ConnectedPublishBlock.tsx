/**
 * Bloco "Publicar com contas conectadas" no CreatePost — PUBLICAÇÃO POR-USUÁRIO
 * (cada usuário conecta a própria conta Instagram/Facebook via toolkits
 * instagram/facebook + ConnectorButton; NÃO owner mode — confirmado pelo dono).
 * IG: 2 passos (container → publish) — slugs de find_app_connector_tools.
 * FB: 1 passo (FACEBOOK_CREATE_PHOTO_POST na página alvo) — a página alvo é a
 * primeira página gerenciada pela conta (FACEBOOK_LIST_PAGES, 1 registro).
 * TikTok não tem conector — buildTikTokPackage gera pacote para upload manual.
 */
import { useState } from 'react'
import { useToast } from '@/hooks/use-toast'
import { Button } from '@/components/ui/button'
import { Loader2, PackageOpen, Share2 } from 'lucide-react'
import { ConnectorButton } from '@/components/skip/ConnectorButton'
import { execute } from '@/lib/skipConnectors'
import {
  publishToInstagram,
  publishToFacebook,
  buildTikTokPackage,
} from '@/services/social-publish'

interface ConnectedPublishBlockProps {
  content: string
  caption: string
  mediaPreviewUrl: string | null
}

type NetworkState = 'idle' | 'publishing' | 'done'

export function ConnectedPublishBlock({
  content,
  caption,
  mediaPreviewUrl,
}: ConnectedPublishBlockProps) {
  const { toast } = useToast()
  const [igState, setIgState] = useState<NetworkState>('idle')
  const [fbState, setFbState] = useState<NetworkState>('idle')
  const [tiktokLoading, setTiktokLoading] = useState(false)

  const finalCaption = (caption || content).trim()

  const publishInstagram = async () => {
    if (!finalCaption) {
      toast({ title: 'Atenção', description: 'Escreva a legenda antes de publicar no Instagram.' })
      return
    }
    if (!mediaPreviewUrl) {
      toast({ title: 'Atenção', description: 'Adicione uma imagem de mídia antes de publicar.' })
      return
    }
    setIgState('publishing')
    try {
      const result = await publishToInstagram(execute, {
        caption: finalCaption,
        imageUrl: mediaPreviewUrl,
      })
      setIgState('done')
      toast({
        title: 'Publicado no Instagram!',
        description: result.externalId
          ? `Post publicado (ID ${result.externalId}).`
          : 'Post publicado na conta conectada.',
      })
    } catch (err) {
      setIgState('idle')
      toast({
        title: 'Falha ao publicar no Instagram',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      })
    }
  }

  const publishFacebook = async () => {
    if (!finalCaption) {
      toast({ title: 'Atenção', description: 'Escreva a legenda antes de publicar no Facebook.' })
      return
    }
    if (!mediaPreviewUrl) {
      toast({ title: 'Atenção', description: 'Adicione uma imagem de mídia antes de publicar.' })
      return
    }
    setFbState('publishing')
    try {
      const result = await publishToFacebook(execute, {
        caption: finalCaption,
        imageUrl: mediaPreviewUrl,
      })
      setFbState('done')
      toast({
        title: 'Publicado no Facebook!',
        description: result.externalId
          ? `Post publicado (ID ${result.externalId}).`
          : 'Post publicado na página conectada.',
      })
    } catch (err) {
      setFbState('idle')
      toast({
        title: 'Falha ao publicar no Facebook',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      })
    }
  }

  const downloadTikTokPackage = async () => {
    if (!finalCaption) {
      toast({
        title: 'Atenção',
        description: 'Escreva a legenda antes de preparar o pacote TikTok.',
      })
      return
    }
    setTiktokLoading(true)
    try {
      await buildTikTokPackage({
        caption: finalCaption,
        mediaUrl: mediaPreviewUrl || undefined,
      })
      toast({
        title: 'Pacote TikTok baixado',
        description:
          'Legenda e hashtags no .txt (mais a mídia, quando há). O upload final é MANUAL no app do TikTok.',
      })
    } catch (err) {
      toast({
        title: 'Falha ao preparar o pacote TikTok',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      })
    } finally {
      setTiktokLoading(false)
    }
  }

  return (
    <div className="p-4 rounded-2xl bg-blue-500/5 border border-blue-500/20 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <span className="text-xs font-bold flex items-center gap-1.5">
          <Share2 className="w-4 h-4 text-blue-600" />
          Publicar com contas conectadas
        </span>
        <span className="text-[10px] text-muted-foreground">
          Conecte sua conta uma vez; a publicação usa ELA (não a do dono)
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <div className="flex flex-col gap-1.5">
          <ConnectorButton toolkit="instagram" label="Conectar Instagram" size="sm" />
          <Button
            type="button"
            size="sm"
            disabled={igState === 'publishing'}
            onClick={publishInstagram}
            className="text-xs font-bold rounded-xl"
          >
            {igState === 'publishing' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : igState === 'done' ? (
              '✓ Publicado'
            ) : (
              'Publicar no Instagram'
            )}
          </Button>
        </div>

        <div className="flex flex-col gap-1.5">
          <ConnectorButton toolkit="facebook" label="Conectar Facebook" size="sm" />
          <Button
            type="button"
            size="sm"
            disabled={fbState === 'publishing'}
            onClick={publishFacebook}
            className="text-xs font-bold rounded-xl"
          >
            {fbState === 'publishing' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : fbState === 'done' ? (
              '✓ Publicado'
            ) : (
              'Publicar no Facebook'
            )}
          </Button>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="text-[10px] text-muted-foreground px-1">Sem conexão automática</span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={tiktokLoading}
            onClick={downloadTikTokPackage}
            className="text-xs font-bold rounded-xl border-dashed gap-1.5"
          >
            {tiktokLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <PackageOpen className="w-4 h-4" />
            )}
            Preparar pacote TikTok
          </Button>
        </div>
      </div>

      <p className="text-[10px] text-muted-foreground leading-relaxed">
        Instagram e Facebook publicam direto pela SUA conta conectada. TikTok não tem conexão
        automática: o pacote (legenda + hashtags + mídia) é baixado e o upload final é manual no
        app.
      </p>
    </div>
  )
}
