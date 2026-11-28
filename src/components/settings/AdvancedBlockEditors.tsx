import { useMemo } from 'react'
import { Code, CodeXml } from 'lucide-react'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { type PortalBlock, type PortalBlockType } from '@/services/portal-pages'
import { sanitizeUserHtml } from '@/lib/sanitize-html'
import { toVideoEmbedUrl } from '@/pages/BrandPortalPage'

/** Editor dos blocos avançados: embed (URL) e HTML próprio (código + prévia). */
export function AdvancedBlockEditors({
  block,
  onPatch,
}: {
  block: PortalBlock
  onPatch: (patch: Partial<PortalBlock>) => void
}) {
  if (block.type === 'embed') return <EmbedEditor block={block} onPatch={onPatch} />
  if (block.type === 'html') return <HtmlEditor block={block} onPatch={onPatch} />
  return null
}

function EmbedEditor({
  block,
  onPatch,
}: {
  block: PortalBlock
  onPatch: (patch: Partial<PortalBlock>) => void
}) {
  const embed = useMemo(() => toVideoEmbedUrl(block.url_embed || ''), [block.url_embed])
  const isEmbeddable = Boolean(block.url_embed) && /^https:\/\//i.test(embed)

  return (
    <div className="space-y-1.5">
      <Label htmlFor={`embed-url-${block.id}`} className="text-xs font-semibold">
        URL do conteúdo incorporado
      </Label>
      <Input
        id={`embed-url-${block.id}`}
        value={block.url_embed || ''}
        onChange={(e) => onPatch({ url_embed: e.target.value })}
        placeholder="https://www.youtube.com/watch?v=… ou https://vimeo.com/…"
        type="url"
        inputMode="url"
        autoComplete="off"
        className="h-8 text-sm"
      />
      <p className="text-[10px] text-muted-foreground">
        YouTube, Vimeo, Google Maps ou qualquer URL https compatível com iframe.
      </p>
      {block.url_embed && !isEmbeddable && (
        <p className="text-[10px] text-destructive">
          URL inválida — informe um endereço http(s) completo.
        </p>
      )}
      {isEmbeddable && (
        <div className="overflow-hidden rounded-md border bg-black/90">
          <iframe
            src={embed}
            title="Prévia do embed"
            className="aspect-video w-full"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            referrerPolicy="no-referrer"
          />
        </div>
      )}
    </div>
  )
}

function HtmlEditor({
  block,
  onPatch,
}: {
  block: PortalBlock
  onPatch: (patch: Partial<PortalBlock>) => void
}) {
  const safe = useMemo(() => sanitizeUserHtml(block.html || ''), [block.html])

  return (
    <div className="space-y-1.5">
      <Label htmlFor={`html-code-${block.id}`} className="text-xs font-semibold">
        Código HTML
      </Label>
      <textarea
        id={`html-code-${block.id}`}
        value={block.html || ''}
        onChange={(e) => onPatch({ html: e.target.value })}
        placeholder={'<div style="padding:16px">\n  <h3>Título</h3>\n  <p>Texto…</p>\n</div>'}
        rows={6}
        spellCheck={false}
        autoComplete="off"
        className="w-full rounded-md border bg-background px-2 py-1.5 font-mono text-xs"
      />
      <p className="text-[10px] text-muted-foreground">
        Tags <code>&lt;script&gt;</code>, <code>&lt;iframe&gt;</code> e event handlers (onclick
        etc.) são removidos por segurança antes de renderizar.
      </p>
      {safe.trim() && (
        <div className="space-y-1">
          <p className="flex items-center gap-1 text-[10px] font-semibold text-muted-foreground">
            <Code className="size-3" /> Prévia sanitizada
          </p>
          <div
            className="prose prose-sm dark:prose-invert max-w-none overflow-hidden rounded-md border bg-background p-2 text-sm [&_h1]:text-lg [&_h1]:font-bold [&_h2]:text-base [&_h2]:font-bold [&_h3]:text-sm [&_h3]:font-bold [&_img]:max-w-full [&_p]:my-1"
            dangerouslySetInnerHTML={{ __html: safe }}
          />
        </div>
      )}
    </div>
  )
}

/** Rótulo/ícone dos novos tipos — usado também na lista de blocos. */
export const ADVANCED_BLOCK_ICONS: Record<'embed' | 'html', typeof CodeXml> = {
  embed: CodeXml,
  html: Code,
}
export type AdvancedPortalBlockType = Extract<PortalBlockType, 'embed' | 'html'>
