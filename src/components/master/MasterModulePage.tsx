import { useEffect, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { ArrowLeft, Code2, Globe, FileJson, AlertTriangle, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import {
  getMasterModuleByKey,
  extractEmbedSrc,
  parsePageDefinition,
  toSafeUrl,
  type MasterModuleWithContent,
  type PageDefinition,
} from '@/services/master-module-content'
import { trackModuleAccess } from '@/services/master-module-usage'

/**
 * Página NATIVA que renderiza o conteúdo de um módulo do Usuário Master
 * criado com importação (embed / html / json) — rota /app/module/:key.
 * O tipo de renderização vem do campo content_type persistido no banco.
 */

function ContentTypeIcon({ type }: { type: MasterModuleWithContent['content_type'] }) {
  if (type === 'embed') return <Globe className="h-4 w-4" aria-hidden />
  if (type === 'json') return <FileJson className="h-4 w-4" aria-hidden />
  return <Code2 className="h-4 w-4" aria-hidden />
}

function EmbedRenderer({ content }: { content: string }) {
  const src = toSafeUrl(extractEmbedSrc(content))
  if (!src) {
    return (
      <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
        <p className="flex items-center gap-2 font-medium">
          <AlertTriangle className="h-4 w-4" aria-hidden /> Embed não reconhecido
        </p>
        <p className="mt-1">
          Cole uma URL http(s) ou um código <code>&lt;iframe src="..."&gt;</code> ao criar o módulo.
        </p>
      </div>
    )
  }
  return (
    <div className="overflow-hidden rounded-lg border bg-background">
      <iframe
        src={src}
        title={`Conteúdo do módulo`}
        className="h-[70dvh] min-h-[420px] w-full"
        sandbox="allow-scripts allow-popups allow-forms allow-presentation"
        referrerPolicy="no-referrer-when-downgrade"
        loading="lazy"
      />
    </div>
  )
}

/**
 * HTML colado: renderizado dentro de um iframe SANDBOX com srcDoc — sem
 * scripts, sem same-origin, sem acesso ao app. O guia de segurança proíbe
 * dangerouslySetInnerHTML com conteúdo de dados; o sandbox="" isola 100%.
 */
function HtmlRenderer({ content }: { content: string }) {
  const [doc, setDoc] = useState('')
  useEffect(() => {
    setDoc(content)
  }, [content])
  return (
    <iframe
      title="HTML importado"
      sandbox=""
      srcDoc={doc}
      className="h-[70dvh] min-h-[420px] w-full rounded-lg border bg-white"
    />
  )
}

function JsonRenderer({ content }: { content: string }) {
  const [page, setPage] = useState<PageDefinition | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const result = parsePageDefinition(content)
    setPage(result.page)
    setError(result.error || null)
  }, [content])

  if (error) {
    return (
      <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
        <p className="flex items-center gap-2 font-medium">
          <AlertTriangle className="h-4 w-4" aria-hidden /> JSON inválido
        </p>
        <p className="mt-1">{error}</p>
      </div>
    )
  }
  if (!page) return null

  return (
    <div className="space-y-4">
      {page.title && <h2 className="text-xl font-bold">{page.title}</h2>}
      {page.description && <p className="text-sm text-muted-foreground">{page.description}</p>}
      {page.blocks.map((block, i) => (
        <div key={i} className="rounded-lg border bg-card p-4">
          {block.title && <h3 className="mb-1 font-semibold">{block.title}</h3>}
          {block.image && (
            <img
              src={block.image}
              alt={block.title || `Imagem do bloco ${i + 1}`}
              className="mb-3 aspect-video w-full rounded-md object-cover"
              loading="lazy"
            />
          )}
          {block.text && (
            <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">
              {block.text}
            </p>
          )}
          {block.actions && block.actions.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {block.actions.map((a, j) => {
                const href = toSafeUrl(a.url)
                return href ? (
                  <Button key={j} variant="outline" size="sm" asChild>
                    <a href={href} target="_blank" rel="noopener noreferrer">
                      {a.label || 'Abrir'}
                    </a>
                  </Button>
                ) : null
              })}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

export default function MasterModulePage() {
  const { key = '' } = useParams<{ key: string }>()
  const [mod, setMod] = useState<MasterModuleWithContent | null>(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)

  useEffect(() => {
    let active = true
    setLoading(true)
    setNotFound(false)
    if (!/^[a-z0-9_]{1,120}$/.test(key)) {
      setNotFound(true)
      setLoading(false)
      return
    }
    getMasterModuleByKey(key)
      .then((found) => {
        if (!active) return
        if (found) setMod(found)
        else setNotFound(true)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [key])

  useEffect(() => {
    if (mod) void trackModuleAccess(mod.key, 'acesso')
  }, [mod?.key])

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 p-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64 w-full" />
      </div>
    )
  }

  if (notFound || !mod) {
    return (
      <div className="mx-auto max-w-4xl p-6">
        <div className="rounded-lg border p-6 text-center">
          <AlertTriangle className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden />
          <h1 className="mt-3 text-lg font-semibold">Página não encontrada</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            O módulo &quot;{key}&quot; não existe ou foi desativado pelo Usuário Master.
          </p>
          <Button className="mt-4" variant="outline" asChild>
            <Link to="/app/settings">
              <ArrowLeft className="mr-2 h-4 w-4" aria-hidden /> Voltar às configurações
            </Link>
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-4xl space-y-4 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="ghost" size="sm" asChild>
          <Link to="/app/settings">
            <ArrowLeft className="mr-2 h-4 w-4" aria-hidden /> Configurações
          </Link>
        </Button>
        <div className="flex-1" />
        <Badge variant="secondary" className="gap-1">
          <ContentTypeIcon type={mod.content_type} />
          {mod.content_type === 'embed' ? 'Embed' : mod.content_type === 'html' ? 'HTML' : 'JSON'}
        </Badge>
        <Badge variant="outline" className="gap-1">
          <ShieldCheck className="h-3 w-3" aria-hidden /> Sandbox
        </Badge>
      </div>

      <div>
        <h1 className="text-2xl font-bold">{mod.title}</h1>
        {mod.description && <p className="mt-1 text-sm text-muted-foreground">{mod.description}</p>}
      </div>

      {mod.content_type === 'embed' && <EmbedRenderer content={mod.content} />}
      {mod.content_type === 'html' && <HtmlRenderer content={mod.content} />}
      {mod.content_type === 'json' && <JsonRenderer content={mod.content} />}
    </div>
  )
}
