import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from '@/hooks/use-toast'
import {
  ideaKey,
  listSavedDiscoverIdeas,
  removeSavedDiscoverIdea,
  saveDiscoverIdea,
  type SavedIdeaRecord,
} from '@/services/discover-saved-ideas'
import { normalizeDiscoverText, type SuggestedIdea } from '@/components/discover/discover-types'

/**
 * Estado de favoritos da Explorar: lista salva no banco (discover_saved_ideas,
 * migration 0172), mapa idea_key → registro e ações salvar/remover com estado
 * de carregamento por ideia. Persiste ao recarregar (fonte = PocketBase).
 */
export function useSavedDiscoverIdeas(userId?: string, brandId?: string) {
  const [records, setRecords] = useState<SavedIdeaRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [pendingKey, setPendingKey] = useState<string | null>(null)

  const reload = useCallback(async () => {
    if (!userId) {
      setRecords([])
      setLoading(false)
      return
    }
    setLoading(true)
    const list = await listSavedDiscoverIdeas(userId)
    setRecords(list)
    setLoading(false)
  }, [userId])

  useEffect(() => {
    void reload()
  }, [reload])

  /** Mapa idea_key → registro salvo. */
  const savedByKey = useMemo(() => {
    const map = new Map<string, SavedIdeaRecord>()
    records.forEach((r) => {
      if (!map.has(r.idea_key)) map.set(r.idea_key, r)
    })
    return map
  }, [records])

  const isSaved = useCallback(
    (idea: Pick<SuggestedIdea, 'title'>) => savedByKey.has(ideaKey(idea.title)),
    [savedByKey],
  )

  const toggleSave = useCallback(
    async (idea: SuggestedIdea): Promise<boolean> => {
      if (!userId) {
        toast({
          title: 'Faça login para salvar',
          description: 'É necessário estar autenticado para salvar ideias na sua conta.',
          variant: 'destructive',
        })
        return false
      }
      const key = ideaKey(idea.title)
      const existing = savedByKey.get(key)
      setPendingKey(key)
      try {
        if (existing) {
          await removeSavedDiscoverIdea(existing.id)
          setRecords((prev) => prev.filter((r) => r.id !== existing.id))
          toast({
            title: 'Ideia removida dos salvos',
            description: `"${idea.title}" saiu da sua lista de ideias salvas.`,
          })
          return false
        }
        const created = await saveDiscoverIdea(
          {
            idea_key: key,
            title: idea.title,
            description: idea.description || '',
            category: idea.category || '',
            format: idea.format || '',
            funnel_objective: idea.funnelObjective || '',
            badge: idea.badge || '',
            cover_image: idea.coverImage || '',
            target_theme: idea.targetTheme || '',
            hashtags: idea.hashtags || [],
            idea_kind: idea.kind || 'trending',
          },
          userId,
          brandId,
        )
        setRecords((prev) => [created, ...prev])
        toast({
          title: 'Ideia salva com sucesso! 💡',
          description: `"${idea.title}" foi guardada na aba Salvos e persiste na sua conta.`,
        })
        return true
      } catch (err: unknown) {
        const message =
          typeof err === 'object' && err && 'response' in err
            ? JSON.stringify((err as { response?: unknown }).response)
            : err instanceof Error
              ? err.message
              : 'Não foi possível salvar agora. Tente novamente.'
        // Dedupe amigável: índice único user+idea_key (migration 0172).
        if (message.includes('idx_discover_saved_user_key') || message.includes('unique')) {
          toast({
            title: 'Ideia já salva!',
            description: `"${idea.title}" já está na aba Salvos.`,
          })
          void reload()
        } else {
          toast({
            title: 'Erro ao salvar ideia',
            description: message,
            variant: 'destructive',
          })
        }
        return false
      } finally {
        setPendingKey(null)
      }
    },
    [brandId, savedByKey, reload, userId],
  )

  /** Ideias salvas convertidas para SuggestedIdea (aba Salvos). */
  const savedIdeas = useMemo<SuggestedIdea[]>(
    () =>
      records.map((r) => ({
        id: `saved-${r.id}`,
        kind: (r.idea_kind as SuggestedIdea['kind']) || 'trending',
        title: r.title,
        description: r.description || '',
        category: r.category || 'Salvas',
        format: (r.format || undefined) as SuggestedIdea['format'],
        funnelObjective: (r.funnel_objective || undefined) as SuggestedIdea['funnelObjective'],
        badge: r.badge || 'Salva',
        coverImage: r.cover_image || undefined,
        targetTheme: r.target_theme || undefined,
        hashtags: Array.isArray(r.hashtags) ? r.hashtags : [],
        savedRecordId: r.id,
      })),
    [records],
  )

  return {
    savedIdeas,
    savedCount: records.length,
    savedCountByTitle: useMemo(
      () => new Map(records.map((r) => [normalizeDiscoverText(r.title), r.id] as [string, string])),
      [records],
    ),
    isSaved,
    pendingKey,
    loading,
    reload,
    toggleSave,
  }
}
