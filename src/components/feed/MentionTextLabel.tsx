import { splitMentionSegments } from '@/lib/comment-mentions'
import { cn } from '@/lib/utils'

/**
 * Renderiza o texto do comentário destacando as @menções (texto puro do
 * usuário — nunca innerHTML/dangerouslySetInnerHTML). Regex exportada também
 * como MENTION_REGEX para uso pontual.
 */
export default function MentionText({
  content,
  className,
}: {
  content: string
  className?: string
}) {
  const parts = splitMentionSegments(content)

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
