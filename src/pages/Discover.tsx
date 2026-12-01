import { useMemo, useRef, useState } from 'react'
import { BookmarkCheck, Copy, ExternalLink, Plus, RefreshCw, Save, Search, Sparkles } from 'lucide-react'
import { toast } from '@/hooks/use-toast'
import { Header } from '@/components/Header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { DiscoverFilterBar } from '@/components/discover/DiscoverFilterBar'
import { IdeaCard } from '@/components/discover/IdeaCard'
import { IdeaDetailDialog } from '@/components/discover/IdeaDetailDialog'
import { discoverIdeas } from '@/components/discover/inspiration-ideas'
import {
  normalizeDiscoverText,
  type SuggestedIdea,
} from '@/components/discover/discover-types'
import { useCourses } from '@/hooks/useCourses'
import { useSavedDiscoverIdeas } from '@/hooks/use-saved-idea'
import { useAuth } from '@/context/AuthContext'

const PAGE_SIZE = 12

const emptyStateCopy = {
  saved: {
    title: 'Nenhuma ideia salva ainda',
    text: 'Toque no ícone de salvar em qualquer ideia para guardá-la aqui. Ela fica salva na sua conta, mesmo depois de recarregar.',
  },
  filter: {
    title: 'Nada encontrado com esses filtros',
    text: 'Tente outro termo, limpe um segmento/formato/funil ou aumente a busca para ver mais ideias.',
  },
}

export function Discover() {
  const { brand } = useCourses()
  const { user } = useAuth()
  const {
    savedIdeas,
    savedCount,
    isSaved,
    pendingKey,
    toggleSave,
  } = useSavedDiscoverIdeas(user?.id, brand?.id)

  const [searchInput, setSearchInput] = useState('')
  const [category, setCategory] = useState<string>('todas')
  const [format, setFormat] = useState<string>('todos')
  const [objective, setObjective] = useState<string>('todos')
  const [sortMode, setSortMode] = useState<'relevance' | 'recent'>('relevance')
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const [activeIdea, setActiveIdea] = useState<SuggestedIdea | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const loadMoreRef = useRef<HTMLDivElement | null>(null)

  const allIdeas = useMemo(
    () => (sortMode === 'saved' ? savedIdeas : discoverIdeas),
    [sortMode, savedIdeas],
  )
