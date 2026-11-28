import { useRef, useState } from 'react'
import {
  GripVertical,
  Plus,
  Trash2,
  Type,
  Heading1,
  Image as ImageIcon,
  MousePointerClick,
  MoveVertical,
  Images,
  Youtube,
  Minus,
  Quote,
  Upload,
  Loader2,
  Link2,
  FileVideo,
  Palette,
  ChevronDown,
  MapPin,
  AudioLines,
  Copy,
  Monitor,
  Smartphone,
  FormInput,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { toast } from '@/hooks/use-toast'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  type PortalBlock,
  type PortalBlockType,
  type PortalPageContent,
  slugifyTitle,
  geocodeAddress,
  validateAudioUrl,
  buildOsmEmbedUrl,
  listPortalPages,
  updatePortalPage,
  type PortalPage,
} from '@/services/portal-pages'
import { uploadPortalVideo, PORTAL_VIDEO_MAX_BYTES } from '@/services/portal-media'
import { SectionStylePanel } from '@/components/pages/SectionStylePanel'
import { AdvancedBlockEditors } from '@/components/settings/AdvancedBlockEditors'
import { CodeXml, Code } from 'lucide-react'
import {
  landingSectionStyleToCss,
  HEADING_SIZE,
  HEADING_WEIGHT,
  type SectionStyle,
} from '@/components/pages/section-style'

interface PortalBlocksEditorProps {
  blocks: PortalBlock[]
  onChange: (blocks: PortalBlock[]) => void
  /** Necessário para vídeo próprio: dono do record em portal_media. */
  userId?: string
  brandId?: string
  /** Página em edição — excluída da lista de destino do "duplicar bloco". */
  currentPageId?: string | null
}

let seq = 0
const newId = () => `blk-${Date.now()}-${++seq}`

const BLOCK_TYPES: {
  type: PortalBlockType
  label: string
  icon: typeof Type
  defaults: Partial<PortalBlock>
}[] = [
  { type: 'title', label: 'Título', icon: Heading1, defaults: { text: 'Novo título' } },
  { type: 'text', label: 'Texto', icon: Type, defaults: { text: 'Escreva aqui…' } },
  { type: 'image', label: 'Imagem', icon: ImageIcon, defaults: { url: '', text: '' } },
  {
    type: 'cta',
    label: 'Botão',
    icon: MousePointerClick,
    defaults: { text: 'Clique aqui', url: '' },
  },
  { type: 'spacer', label: 'Espaço', icon: MoveVertical, defaults: { height: 32 } },
  {
    type: 'gallery',
    label: 'Galeria',
    icon: Images,
    defaults: { urls: [], text: 'Cole uma URL de imagem e pressione Enter' },
  },
  { type: 'video', label: 'Vídeo', icon: Youtube, defaults: { url: '' } },
  { type: 'divider', label: 'Separador', icon: Minus, defaults: {} },
  {
    type: 'quote',
    label: 'Citação',
    icon: Quote,
    defaults: { text: 'Frase de destaque…', author: '' },
  },
  { type: 'embed', label: 'Embed', icon: CodeXml, defaults: { url_embed: '' } },
  { type: 'html', label: 'HTML', icon: Code, defaults: { html: '' } },
  {
    type: 'mapa',
    label: 'Mapa',
    icon: MapPin,
    defaults: { address: '', lat: undefined, lng: undefined, mapLabel: '' },
  },
  { type: 'audio', label: 'Áudio', icon: AudioLines, defaults: { url: '', text: '' } },
  {
    type: 'form',
    label: 'Formulário',
    icon: FormInput,
    defaults: {
      formTitle: 'Envie sua mensagem',
      formHelpText: 'Responderemos o mais breve possível.',
    },
  },
]

export function blockTypeLabel(type: PortalBlockType): string {
  return BLOCK_TYPES.find((b) => b.type === type)?.label ?? type
}

export function PortalBlocksEditor({
  blocks,
  onChange,
  userId,
  brandId,
  currentPageId,
}: PortalBlocksEditorProps) {
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const [overIndex, setOverIndex] = useState<number | null>(null)
  const [galleryInput, setGalleryInput] = useState<Record<string, string>>({})
  const [videoMode, setVideoMode] = useState<Record<string, 'link' | 'upload'>>({})
  const [uploadingBlock, setUploadingBlock] = useState<string | null>(null)
  const [styleOpen, setStyleOpen] = useState<Record<string, boolean>>({})
  const [dupBlock, setDupBlock] = useState<PortalBlock | null>(null)
  const [dupOpen, setDupOpen] = useState(false)
  const [dupBusy, setDupBusy] = useState<string | null>(null)
  const [dupError, setDupError] = useState<string | null>(null)
  const [dupPages, setDupPages] = useState<PortalPage[]>([])
  const [previewMode, setPreviewMode] = useState<'desktop' | 'mobile'>('desktop')
  const [mapError, setMapError] = useState<Record<string, string | null>>({})
  const [mapLoadingId, setMapLoadingId] = useState<string | null>(null)
  const listRef = useRef<HTMLDivElement>(null)

  /** Envia o arquivo de vídeo escolhido e liga o bloco ao record criado. */
  const handleVideoUpload = async (block: PortalBlock, file: File | undefined) => {
    if (!file) return
    if (!userId || !brandId) {
      toast({
        title: 'Não foi possível enviar',
        description: 'Contexto do portal ausente.',
        variant: 'destructive',
      })
      return
    }
    if (file.size > PORTAL_VIDEO_MAX_BYTES) {
      toast({
        title: 'Vídeo muito grande',
        description: `O arquivo tem ${(file.size / (1024 * 1024)).toFixed(1)} MB e o limite é 50 MB. Compacte ou use um link do YouTube/Vimeo.`,
        variant: 'destructive',
      })
      return
    }
    setUploadingBlock(block.id)
    try {
      const media = await uploadPortalVideo(userId, brandId, file)
      onChange(
        blocks.map((b) =>
          b.id === block.id
            ? { ...b, mediaId: media.id, mediaName: file.name, url: '', type: 'video' }
            : b,
        ),
      )
      toast({ title: 'Vídeo enviado', description: `"${file.name}" será reproduzido no portal.` })
    } catch (err) {
      toast({
        title: 'Erro ao enviar vídeo',
        description: err instanceof Error ? err.message : 'Tente novamente.',
        variant: 'destructive',
      })
    } finally {
      setUploadingBlock(null)
    }
  }

  /** Desliga o vídeo próprio do bloco (o record continua para reuso via biblioteca). */
  const detachOwnVideo = (block: PortalBlock) => {
    onChange(
      blocks.map((b) =>
        b.id === block.id ? { ...b, mediaId: undefined, mediaName: undefined } : b,
      ),
    )
  }

  const addBlock = (type: PortalBlockType) => {
    const def = BLOCK_TYPES.find((b) => b.type === type)
    if (!def) return
    onChange([...blocks, { id: newId(), type, ...def.defaults } as PortalBlock])
  }

  const patchBlock = (id: string, patch: Partial<PortalBlock>) => {
    onChange(blocks.map((b) => (b.id === id ? { ...b, ...patch } : b)))
  }

  /** Substitui (ou limpa) o estilo avançado do bloco — persiste no json do bloco. */
  const patchBlockStyle = (id: string, style: SectionStyle) => {
    onChange(blocks.map((b) => (b.id === id ? { ...b, style } : b)))
  }

  const removeBlock = (id: string) => onChange(blocks.filter((b) => b.id !== id))

  const handleDrop = (index: number) => {
    if (dragIndex === null || dragIndex === index) {
      setDragIndex(null)
      setOverIndex(null)
      return
    }
    const next = [...blocks]
    const [moved] = next.splice(dragIndex, 1)
    next.splice(index, 0, moved)
    onChange(next)
    setDragIndex(null)
    setOverIndex(null)
  }

  /** Abre o diálogo de duplicação carregando as outras páginas da marca. */
  const openDuplicate = async (block: PortalBlock) => {
    setDupBlock(block)
    setDupError(null)
    setDupOpen(true)
    if (!brandId) {
      setDupError('Contexto da marca ausente — não foi possível listar as páginas.')
      return
    }
    try {
      const all = await listPortalPages(brandId)
      setDupPages(all.filter((p) => p.id !== currentPageId))
    } catch {
      setDupError('Não foi possível carregar as outras páginas da marca.')
    }
  }

  /** Anexa o bloco no fim do content.blocks da página destino. */
  const duplicateToPage = async (page: PortalPage) => {
    if (!dupBlock) return
    setDupBusy(page.id)
    setDupError(null)
    try {
      const content: PortalPageContent = page.content || {}
      const targetBlocks = Array.isArray(content.blocks) ? content.blocks : []
      await updatePortalPage(page.id, {
        content: { ...content, blocks: [...targetBlocks, { ...dupBlock, id: newId() }] },
      })
      toast({
        title: `Bloco duplicado para '${page.title}'`,
        description: 'Abra a página destino para conferir ou reordenar.',
      })
      setDupOpen(false)
      setDupBlock(null)
    } catch (err) {
      setDupError(err instanceof Error ? err.message : 'Não foi possível duplicar o bloco.')
    } finally {
      setDupBusy(null)
    }
  }

  /** Resolve o endereço do bloco mapa em lat/lng (rota server-side Nominatim). */
  const resolveAddress = async (block: PortalBlock) => {
    const address = (block.address || '').trim()
    if (!address) {
      setMapError((m) => ({ ...m, [block.id]: 'Digite um endereço para resolver no mapa.' }))
      return
    }
    setMapLoadingId(block.id)
    setMapError((m) => ({ ...m, [block.id]: null }))
    try {
      const res = await geocodeAddress(address)
      patchBlock(block.id, { lat: res.lat, lng: res.lng, mapLabel: res.label })
    } catch (err) {
      setMapError((m) => ({
        ...m,
        [block.id]: err instanceof Error ? err.message : 'Endereço não resolvido.',
      }))
    } finally {
      setMapLoadingId(null)
    }
  }

  /** Reordena uma imagem da galeria (pedido: reordenação das imagens). */
  const moveGalleryUrl = (block: PortalBlock, index: number, dir: -1 | 1) => {
    const urls = [...(block.urls || [])]
    const target = index + dir
    if (target < 0 || target >= urls.length) return
    const [moved] = urls.splice(index, 1)
    urls.splice(target, 0, moved)
    patchBlock(block.id, { urls })
  }

  const addGalleryUrl = (block: PortalBlock) => {
    const raw = (galleryInput[block.id] || '').trim()
    if (!raw) return
    if (!/^https?:\/\//i.test(raw)) {
      toast({
        title: 'URL inválida',
        description: 'Comece com http:// ou https://',
        variant: 'destructive',
      })
      return
    }
    const urls = [...(block.urls || []), raw]
    patchBlock(block.id, { urls })
    setGalleryInput((g) => ({ ...g, [block.id]: '' }))
  }

  return (
    <div className="space-y-2" ref={listRef}>
      <div className="flex flex-wrap gap-1.5">
        {BLOCK_TYPES.map((bt) => {
          const Icon = bt.icon
          return (
            <Button
              key={bt.type}
              type="button"
              variant="outline"
              size="sm"
              className="h-7 gap-1 text-xs"
              onClick={() => addBlock(bt.type)}
            >
              <Icon className="size-3" />
              {bt.label}
            </Button>
          )
        })}
      </div>

      {blocks.length === 0 && (
        <p className="text-xs text-muted-foreground">
          Nenhum bloco ainda — adicione com os botões acima e arraste para reordenar.
        </p>
      )}

      {blocks.map((block, index) => {
        const isDragging = dragIndex === index
        const isOver = overIndex === index && dragIndex !== null && dragIndex !== index
        return (
          <div
            key={block.id}
            draggable
            onDragStart={() => setDragIndex(index)}
            onDragOver={(e) => {
              e.preventDefault()
              setOverIndex(index)
            }}
            onDragLeave={() => setOverIndex((o) => (o === index ? null : o))}
            onDrop={() => handleDrop(index)}
            onDragEnd={() => {
              setDragIndex(null)
              setOverIndex(null)
            }}
            className={`rounded-md border bg-card p-2.5 transition-shadow ${
              isDragging ? 'opacity-50' : ''
            } ${isOver ? 'ring-2 ring-primary/40' : ''}`}
          >
            <div className="flex items-center gap-2">
              <GripVertical className="size-4 shrink-0 cursor-grab text-muted-foreground" />
              <Badge variant="secondary" className="text-[10px] uppercase">
                {blockTypeLabel(block.type)}
              </Badge>
              <div className="flex-1" />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-6"
                onClick={() => void openDuplicate(block)}
                aria-label="Duplicar bloco para outra página"
              >
                <Copy className="size-3.5" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-6"
                onClick={() => removeBlock(block.id)}
                aria-label="Remover bloco"
              >
                <Trash2 className="size-3.5" />
              </Button>
            </div>

            <div className="mt-2 space-y-1.5 pl-6">
              {block.type === 'title' && (
                <Input
                  value={block.text || ''}
                  onChange={(e) => patchBlock(block.id, { text: e.target.value })}
                  placeholder="Título da seção"
                  className="h-8 text-sm"
                />
              )}

              {block.type === 'text' && (
                <textarea
                  value={block.text || ''}
                  onChange={(e) => patchBlock(block.id, { text: e.target.value })}
                  placeholder="Texto do bloco"
                  rows={3}
                  className="w-full rounded-md border bg-background px-2 py-1.5 text-sm"
                />
              )}

              {block.type === 'image' && (
                <>
                  <Input
                    value={block.url || ''}
                    onChange={(e) => patchBlock(block.id, { url: e.target.value })}
                    placeholder="URL da imagem (https://…)"
                    className="h-8 text-sm"
                  />
                  <Input
                    value={block.text || ''}
                    onChange={(e) => patchBlock(block.id, { text: e.target.value })}
                    placeholder="Legenda (opcional)"
                    className="h-8 text-xs"
                  />
                </>
              )}

              {block.type === 'cta' && (
                <>
                  <Input
                    value={block.text || ''}
                    onChange={(e) => patchBlock(block.id, { text: e.target.value })}
                    placeholder="Texto do botão"
                    className="h-8 text-sm"
                  />
                  <Input
                    value={block.url || ''}
                    onChange={(e) => patchBlock(block.id, { url: e.target.value })}
                    placeholder="Link (https://…)"
                    className="h-8 text-sm"
                  />
                </>
              )}

              {block.type === 'spacer' && (
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                  Altura (px)
                  <Input
                    type="number"
                    min={8}
                    max={200}
                    value={block.height ?? 32}
                    onChange={(e) => patchBlock(block.id, { height: Number(e.target.value) || 32 })}
                    className="h-7 w-20 text-sm"
                  />
                </label>
              )}

              {block.type === 'gallery' && (
                <>
                  {(block.urls || []).length > 0 && (
                    <div className="grid grid-cols-4 gap-1.5">
                      {(block.urls || []).map((u, i) => (
                        <div
                          key={`${u}-${i}`}
                          className="group relative aspect-square overflow-hidden rounded border"
                        >
                          <img
                            src={u}
                            alt={`Imagem ${i + 1} da galeria`}
                            className="size-full object-cover"
                          />
                          <div className="absolute inset-x-0 top-0 flex items-center justify-between p-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                            <button
                              type="button"
                              onClick={() => moveGalleryUrl(block, i, -1)}
                              disabled={i === 0}
                              aria-label={`Mover imagem ${i + 1} para a esquerda`}
                              className="rounded bg-black/60 p-0.5 text-white disabled:opacity-30"
                            >
                              <ChevronLeft className="size-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveGalleryUrl(block, i, 1)}
                              disabled={i === (block.urls || []).length - 1}
                              aria-label={`Mover imagem ${i + 1} para a direita`}
                              className="rounded bg-black/60 p-0.5 text-white disabled:opacity-30"
                            >
                              <ChevronRight className="size-3" />
                            </button>
                          </div>
                          <button
                            type="button"
                            className="absolute inset-x-0 bottom-0 rounded bg-black/60 py-0.5 text-white opacity-0 transition-opacity group-hover:opacity-100"
                            onClick={() =>
                              patchBlock(block.id, {
                                urls: (block.urls || []).filter((_, j) => j !== i),
                              })
                            }
                            title="Clique para remover"
                            aria-label={`Remover imagem ${i + 1} da galeria`}
                          >
                            <Trash2 className="mx-auto size-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <Input
                    value={galleryInput[block.id] || ''}
                    onChange={(e) => setGalleryInput((g) => ({ ...g, [block.id]: e.target.value }))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        addGalleryUrl(block)
                      }
                    }}
                    placeholder="URL da imagem e Enter"
                    className="h-8 text-sm"
                  />
                </>
              )}

              {block.type === 'video' && (
                <>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant={
                        (!videoMode[block.id] && !block.mediaId) || videoMode[block.id] === 'link'
                          ? 'secondary'
                          : 'outline'
                      }
                      size="sm"
                      className="h-7 gap-1 text-xs"
                      onClick={() => setVideoMode((m) => ({ ...m, [block.id]: 'link' }))}
                    >
                      <Link2 className="size-3" /> Link
                    </Button>
                    <Button
                      type="button"
                      variant={
                        block.mediaId || videoMode[block.id] === 'upload' ? 'secondary' : 'outline'
                      }
                      size="sm"
                      className="h-7 gap-1 text-xs"
                      onClick={() => setVideoMode((m) => ({ ...m, [block.id]: 'upload' }))}
                    >
                      <Upload className="size-3" /> Vídeo próprio
                    </Button>
                  </div>

                  {(!videoMode[block.id] && !block.mediaId) || videoMode[block.id] === 'link' ? (
                    <Input
                      value={block.url || ''}
                      onChange={(e) => patchBlock(block.id, { url: e.target.value })}
                      placeholder="URL do vídeo (YouTube ou Vimeo)"
                      className="h-8 text-sm"
                    />
                  ) : block.mediaId ? (
                    <div className="flex items-center justify-between gap-2 rounded-md border bg-muted/40 px-2 py-1.5">
                      <span className="flex min-w-0 items-center gap-1.5 text-xs">
                        <FileVideo className="size-3.5 shrink-0 text-primary" />
                        <span className="truncate">{block.mediaName || 'Vídeo enviado'}</span>
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 shrink-0 gap-1 text-[10px] text-destructive"
                        onClick={() => detachOwnVideo(block)}
                      >
                        <Trash2 className="size-3" /> Remover
                      </Button>
                    </div>
                  ) : (
                    <label className="flex cursor-pointer items-center gap-2 rounded-md border border-dashed px-2 py-3 text-xs text-muted-foreground hover:bg-muted/40">
                      {uploadingBlock === block.id ? (
                        <>
                          <Loader2 className="size-3.5 animate-spin" />
                          Enviando vídeo…
                        </>
                      ) : (
                        <>
                          <Upload className="size-3.5" />
                          Escolher arquivo de vídeo (MP4/WebM, até 50 MB)
                        </>
                      )}
                      <input
                        type="file"
                        accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
                        className="hidden"
                        disabled={uploadingBlock === block.id}
                        onChange={(e) => {
                          e.preventDefault()
                          void handleVideoUpload(block, e.target.files?.[0])
                          e.target.value = ''
                        }}
                      />
                    </label>
                  )}
                </>
              )}

              {block.type === 'divider' && (
                <div className="border-t border-dashed py-2 text-center text-[10px] text-muted-foreground">
                  linha divisória
                </div>
              )}

              {(block.type === 'embed' || block.type === 'html') && (
                <AdvancedBlockEditors
                  block={block}
                  onPatch={(patch) => patchBlock(block.id, patch)}
                />
              )}

              {block.type === 'mapa' && (
                <div className="space-y-1.5">
                  <Input
                    value={block.address || ''}
                    onChange={(e) => patchBlock(block.id, { address: e.target.value })}
                    placeholder="Endereço (ex: Av. Paulista 1578, São Paulo)"
                    autoComplete="off"
                    className="h-8 text-sm"
                  />
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="h-7 gap-1 text-xs"
                      onClick={() => void resolveAddress(block)}
                      disabled={mapLoadingId === block.id}
                    >
                      {mapLoadingId === block.id ? (
                        <Loader2 className="size-3 animate-spin" />
                      ) : (
                        <MapPin className="size-3" />
                      )}
                      {block.lat !== undefined && block.lng !== undefined
                        ? 'Buscar novamente'
                        : 'Localizar endereço'}
                    </Button>
                    {(block.lat !== undefined || block.lng !== undefined) && (
                      <span className="text-[10px] text-muted-foreground font-mono">
                        {block.lat?.toFixed(5)}, {block.lng?.toFixed(5)}
                      </span>
                    )}
                  </div>
                  {mapError[block.id] && (
                    <p className="text-[10px] text-destructive">{mapError[block.id]}</p>
                  )}
                  {typeof block.lat === 'number' && typeof block.lng === 'number' && (
                    <div className="overflow-hidden rounded-md border">
                      <iframe
                        title={`Prévia do mapa — ${block.mapLabel || block.address || 'endereço'}`}
                        src={buildOsmEmbedUrl(block.lat, block.lng)}
                        className="h-40 w-full"
                        loading="lazy"
                      />
                    </div>
                  )}
                  {block.mapLabel && (
                    <p className="text-[10px] text-muted-foreground">{block.mapLabel}</p>
                  )}
                </div>
              )}

              {block.type === 'audio' && (
                <div className="space-y-1.5">
                  <Input
                    value={block.url || ''}
                    onChange={(e) => patchBlock(block.id, { url: e.target.value })}
                    placeholder="URL do áudio (https://…/arquivo.mp3)"
                    type="url"
                    inputMode="url"
                    autoComplete="off"
                    className="h-8 text-sm"
                  />
                  {(() => {
                    const audioError = validateAudioUrl(block.url || '')
                    return audioError ? (
                      <p className="text-[10px] text-destructive">{audioError}</p>
                    ) : null
                  })()}
                  {block.url && !validateAudioUrl(block.url || '') && (
                    <audio controls preload="metadata" src={block.url} className="w-full h-8" />
                  )}
                  <Input
                    value={block.text || ''}
                    onChange={(e) => patchBlock(block.id, { text: e.target.value })}
                    placeholder="Legenda (opcional)"
                    className="h-8 text-xs"
                  />
                </div>
              )}

              {block.type === 'form' && (
                <div className="space-y-1.5">
                  <Input
                    value={block.formTitle || ''}
                    onChange={(e) => patchBlock(block.id, { formTitle: e.target.value })}
                    placeholder="Título do formulário (ex: Envie sua mensagem)"
                    className="h-8 text-sm"
                  />
                  <Input
                    value={block.formHelpText || ''}
                    onChange={(e) => patchBlock(block.id, { formHelpText: e.target.value })}
                    placeholder="Texto instrutivo (ex: Respondemos em até 1 dia útil)"
                    className="h-8 text-xs"
                  />
                  <p className="text-[10px] text-muted-foreground">
                    O público verá os campos Nome, E-mail e Mensagem. As mensagens chegam no botão
                    de mensagens do gerenciador.
                  </p>
                </div>
              )}

              {block.type === 'quote' && (
                <>
                  <textarea
                    value={block.text || ''}
                    onChange={(e) => patchBlock(block.id, { text: e.target.value })}
                    placeholder="Texto da citação"
                    rows={2}
                    className="w-full rounded-md border bg-background px-2 py-1.5 text-sm italic"
                  />
                  <Input
                    value={block.author || ''}
                    onChange={(e) => patchBlock(block.id, { author: e.target.value })}
                    placeholder="Autor (opcional)"
                    className="h-8 text-sm"
                  />
                </>
              )}

              {/* Edição avançada: painel Estilo colapsável + prévia aplicada */}
              <button
                type="button"
                aria-expanded={Boolean(styleOpen[block.id])}
                onClick={() => setStyleOpen((s) => ({ ...s, [block.id]: !s[block.id] }))}
                className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <Palette className="size-3.5" />
                Estilo
                <ChevronDown
                  className={`size-3.5 transition-transform ${styleOpen[block.id] ? 'rotate-180' : ''}`}
                />
              </button>

              {styleOpen[block.id] && (
                <div className="space-y-2 pt-1">
                  <SectionStylePanel
                    style={block.style || {}}
                    onChange={(st) => patchBlockStyle(block.id, st)}
                    idBase={`portal-block-${block.id}`}
                  />
                  <BlockStylePreview block={block} />
                </div>
              )}
            </div>
          </div>
        )
      })}

      <div className="flex items-center justify-between gap-2 pt-1">
        <div className="flex items-center gap-1 text-muted-foreground">
          <Plus className="size-3.5" />
          <span className="text-xs">
            {blocks.length} bloco{blocks.length === 1 ? '' : 's'} · arraste pelo ícone para
            reordenar
          </span>
        </div>
        {/* Prévia responsiva (pedido 5): toggle Desktop/Mobile */}
        <div
          className="flex items-center gap-0.5 rounded-md border bg-muted/40 p-0.5"
          role="group"
          aria-label="Prévia desktop ou mobile"
        >
          <Button
            type="button"
            variant={previewMode === 'desktop' ? 'secondary' : 'ghost'}
            size="sm"
            className="h-6 gap-1 px-2 text-[10px]"
            aria-pressed={previewMode === 'desktop'}
            onClick={() => setPreviewMode('desktop')}
          >
            <Monitor className="size-3" /> Desktop
          </Button>
          <Button
            type="button"
            variant={previewMode === 'mobile' ? 'secondary' : 'ghost'}
            size="sm"
            className="h-6 gap-1 px-2 text-[10px]"
            aria-pressed={previewMode === 'mobile'}
            onClick={() => setPreviewMode('mobile')}
          >
            <Smartphone className="size-3" /> Mobile
          </Button>
        </div>
      </div>

      {/* Prévia de blocos empilhados: largura simulada no modo mobile */}
      <div
        className="rounded-lg border bg-background p-3"
        style={
          previewMode === 'mobile'
            ? {
                width: 390,
                maxWidth: '100%',
                marginInline: 'auto',
                boxShadow: '0 0 0 6px rgba(0,0,0,0.04)',
              }
            : undefined
        }
        aria-label={`Prévia do layout ${previewMode === 'mobile' ? 'mobile (~390px)' : 'desktop'}`}
      >
        {blocks.length === 0 ? (
          <p className="text-xs text-muted-foreground">Prévia aparece aqui com os blocos salvos.</p>
        ) : (
          <div className={previewMode === 'mobile' ? 'space-y-3' : 'space-y-4'}>
            {blocks.map((b) => (
              <PortalEditorBlockPreview key={b.id} block={b} />
            ))}
          </div>
        )}
      </div>

      {/* Diálogo de duplicação entre páginas da marca (pedido 3) */}
      <Dialog open={dupOpen} onOpenChange={setDupOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">Duplicar bloco para outra página</DialogTitle>
          </DialogHeader>
          {dupError && <p className="text-xs text-destructive">{dupError}</p>}
          {!dupError && dupPages.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Não há outras páginas nesta marca — crie uma segunda página para duplicar blocos.
            </p>
          ) : (
            <div className="max-h-64 space-y-1.5 overflow-y-auto">
              {dupPages.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="w-full flex items-center justify-between gap-2 rounded-md border bg-card px-3 py-2 text-left transition-colors hover:bg-muted/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  disabled={dupBusy === p.id}
                  onClick={() => void duplicateToPage(p)}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{p.title}</span>
                    <span className="block text-[10px] text-muted-foreground font-mono">
                      /{p.slug}
                    </span>
                  </span>
                  {dupBusy === p.id ? (
                    <Loader2 className="size-4 shrink-0 animate-spin text-primary" />
                  ) : (
                    <Copy className="size-3.5 shrink-0 text-muted-foreground" />
                  )}
                </button>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}

/** Prévia individual de um bloco no editor (com estilo avançado aplicado). */
function PortalEditorBlockPreview({ block }: { block: PortalBlock }) {
  const typo = `${HEADING_SIZE[block.style?.fontSize || 'lg']} ${HEADING_WEIGHT[block.style?.fontWeight || 'bold']}`
  if (block.type === 'mapa') {
    return typeof block.lat === 'number' && typeof block.lng === 'number' ? (
      <iframe
        title={`Mapa — ${block.mapLabel || block.address || 'endereço'}`}
        src={buildOsmEmbedUrl(block.lat, block.lng)}
        className="h-48 w-full rounded-md border"
        loading="lazy"
      />
    ) : (
      <p className="text-[11px] italic text-muted-foreground">
        Endereço ainda não resolvido — clique em "Localizar endereço".
      </p>
    )
  }
  if (block.type === 'audio') {
    return block.url ? (
      <audio controls preload="metadata" src={block.url} className="w-full" />
    ) : (
      <p className="text-[11px] italic text-muted-foreground">Sem URL de áudio configurada.</p>
    )
  }
  if (block.type === 'divider') return <hr className="border-t border-dashed" />
  if (block.type === 'title') {
    return (
      <p className={`font-black ${typo}`} style={{ color: block.style?.textColor || undefined }}>
        {block.text}
      </p>
    )
  }
  return <p className="text-sm whitespace-pre-wrap">{block.text}</p>
}

/** Miniatura do bloco com o estilo avançado aplicado — prévia do que o público verá. */
export function BlockStylePreview({ block }: { block: PortalBlock }) {
  const css = landingSectionStyleToCss(block.style)
  const st = block.style || {}
  const headingCls = `${HEADING_SIZE[st.fontSize || 'lg']} ${HEADING_WEIGHT[st.fontWeight || 'bold']}`
  const alignCls = st.align === 'center' ? 'text-center' : st.align === 'left' ? 'text-left' : ''

  if (!hasAnyStyle(st)) {
    return (
      <p className="text-[11px] text-muted-foreground">
        Sem estilo avançado — o bloco usa o padrão do tema do portal.
      </p>
    )
  }

  return (
    <div className="overflow-hidden rounded-md border" aria-hidden>
      <div className="px-3 py-2" style={css}>
        {block.type === 'title' ? (
          <span className={`block font-black ${headingCls} ${alignCls}`}>{block.text}</span>
        ) : block.type === 'quote' ? (
          <span className={`block text-sm italic ${alignCls}`}>{block.text}</span>
        ) : (
          <span className={`block text-sm ${alignCls}`}>{block.text}</span>
        )}
      </div>
      <p className="border-t bg-muted/40 px-2 py-1 text-[10px] text-muted-foreground">
        Prévia do estilo aplicado na página pública
      </p>
    </div>
  )
}

function hasAnyStyle(st: NonNullable<PortalBlock['style']>): boolean {
  return Boolean(
    st.bgColor || st.textColor || st.fontSize || st.fontWeight || st.paddingY || st.align,
  )
}

export { slugifyTitle }
