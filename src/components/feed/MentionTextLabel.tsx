import { MENTION_REGEX } from '@/lib/comment-mentions'
import { cn } from '@/lib/utils'

/**
 * Renderiza o texto do comentário destacando as @menções (texto puro do
 * usuário — nunca innerHTML/dangerouslySetInnerHTML).
 */
export default function MentionText({
  content,
  className,
}: {
  content: string
  className?: string
}) {
  const parts: Array<{ text: string; mention?: boolean }> = []
  let lastIndex = 0
  const regex = new RegExp(MENTION_REGEX.source, 'gu')
  let m: RegExpExecArray | null
  while ((m = regex.exec(content)) !== null) {
    if (m.index > lastIndex) parts.push({ text: content.slice(lastIndex, m.index) })
    parts.push({ text: m[0], mention: true })
    lastIndex = m.index + m[0].length
  }
  if (lastIndex < content.length) parts.push({ text: content.slice(lastIndex) })

  return (
    <p
      className={cn(
        'text-xs sm:text-sm text-foreground/90 whitespace-pre-wrap break-words mt-0.5',
        className,
      )}
    >
      {parts.map((p, i) =>
        p.mention ? (
          <span
            key={i}
            className="font-semibold text-primary bg-primary/10 rounded px-1 py-0.5 mx-0.5"
          >
            {p.text}
          </span>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </p>
  )
}
