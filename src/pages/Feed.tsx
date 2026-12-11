import { useState, useRef, useMemo, useEffect } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import {
  Trophy,
  Zap,
  Target,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  MessageSquare,
  Calendar,
  Plus,
  ArrowUpRight,
  Sparkles,
  Gift,
  Lightbulb,
  ChevronDown,
  GraduationCap,
  Play,
  Film,
  Heart,
  Share2,
  Send,
  Loader2,
  Image as ImageIcon,
  Flame,
  Pin,
  Check,
  TrendingUp,
  Search,
  SearchX,
  Filter,
  FileText,
  MoreVertical,
  X,
  Share,
  CheckSquare,
  Square,
  FolderInput,
  Folder,
  DownloadCloud,
  Upload,
  Paperclip,
  EyeOff,
  Trash2,
  Power,
  Wand2,
  User,
  Clock,
  ArrowUpDown,
} from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useSocial } from '@/context/SocialContext'
import { importFeedItemsToLibrary, FeedItemToImport } from '@/services/posts'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { Input } from '@/components/ui/input'
import { toast } from '@/hooks/use-toast'
import { TopRankingModal } from '@/components/jornada/TopRankingModal'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import useRealtime from '@/hooks/use-realtime'
import {
  getCommunityTopics,
  getCommunityTopicsPaged,
  getCommunityCategories,
  createCommunityTopic,
  toggleTopicLike,
  toggleTopicPin,
  getUserLikedTopicIds,
  getTopicReplies,
  createReply,
  deleteCommunityTopic,
  setTopicActive,
} from '@/services/community'
import { isSupportedImportFile, parseImportFile } from '@/lib/doc-import'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { CommunityTopic, CommunityCategory, CommunityReply } from '@/types/community'
import { FeedMetricsMultiWidget } from '@/components/feed/FeedMetricsMultiWidget'
import { FeedControlPanel } from '@/components/feed/FeedControlPanel'
import { FeedTrendBadge } from '@/components/feed/FeedTrendBadge'
import { computeFeedInsights, getTrendBadge } from '@/lib/feed-metrics'
import { WhatToPostTodayModal } from '@/components/analytics/WhatToPostTodayModal'
import { Checkbox } from '@/components/ui/checkbox'
import { EditorAdvancedMediaDialog } from '@/components/editor/EditorAdvancedMediaDialog'
import { CommunityTopicImage } from '@/components/community/CommunityTopicImage'
import {
  updateTopicImage,
  deleteReply as deleteCommunityReply,
  updateReply,
} from '@/services/community'
import { normalizeDiscoverText } from '@/components/discover/discover-types'
import ReplyTree, { type ReplySortMode } from '@/components/feed/ReplyTree'
import { FeedFavoriteFilters } from '@/components/feed/FeedFavoriteFilters'
import {
  DEFAULT_FEED_COMBO,
  FEED_PLATFORMS,
  detectTopicPlatforms,
  loadFeedFavorites,
  type FeedFavoriteFilter,
  type FeedFilterCombo,
} from '@/lib/feed-filter-favorites'
import { listOrgMembers } from '@/services/org-members'
import type { MentionCandidate } from '@/lib/comment-mentions'

// Wordmark MidiaViva.ai — mesmo padrão do CreateHub (/app/criar)
function MidiaVivaMark() {
  return (
    <div className="flex items-center gap-2">
      <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-pink-500 via-purple-600 to-indigo-600 flex items-center justify-center text-white shadow-subtle">
        <span className="font-black text-sm leading-none">M</span>
      </div>
      <div className="flex items-center gap-1 font-bold text-xl tracking-tight">
        <span className="text-foreground">MidiaViva</span>
        <span className="text-[11px] font-extrabold text-primary uppercase bg-primary/10 px-1 py-0.5 rounded leading-none">
          .ai
        </span>
      </div>
    </div>
  )
}

// Redes disponíveis no formulário de publicação de tópico (mesmas do filtro de
// notificações — migration 0282).
const COMPOSER_NETWORKS: Array<{ value: string; label: string }> = [
  { value: 'instagram', label: 'Instagram' },
  { value: 'tiktok', label: 'TikTok' },
  { value: 'facebook', label: 'Facebook' },
  { value: 'linkedin', label: 'LinkedIn' },
  { value: 'youtube', label: 'YouTube' },
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'x', label: 'X (Twitter)' },
]

// Community creators carousel data
interface CommunityCreator {
  id: string
  name: string
  initials: string
  avatarColor: string
  image: string
  postTitle?: string
}

const COMMUNITY_CREATORS: CommunityCreator[] = [
  {
    id: 'c1',
    name: 'Manasci',
    initials: 'MA',
    avatarColor: 'bg-primary',
    image: 'https://img.usecurling.com/p/240/240?q=man%20portrait%20dark&color=purple',
    postTitle: 'Ladrão é o Banqueiro',
  },
  {
    id: 'c2',
    name: 'Lucio flavio Barbosa Nantes coelho',
    initials: 'L',
    avatarColor: 'bg-primary/80',
    image: 'https://img.usecurling.com/p/240/240?q=businessman%20speaking&color=indigo',
    postTitle: 'Trauma Superado',
  },
  {
    id: 'c3',
    name: 'Alex Machado',
    initials: 'AL',
    avatarColor: 'bg-primary/70',
    image: 'https://img.usecurling.com/p/240/240?q=bicycle%20city&color=violet',
    postTitle: 'Mobilidade Urbana',
  },
  {
    id: 'c4',
    name: 'Manasci',
    initials: 'MA',
    avatarColor: 'bg-primary/60',
    image: 'https://img.usecurling.com/p/240/240?q=fashion%20sale%20poster&color=blue',
    postTitle: 'Fim da Taxa das Blusinhas?',
  },
  {
    id: 'c5',
    name: 'Lucio flavio Barbosa Nantes coelho',
    initials: 'L',
    avatarColor: 'bg-primary/50',
    image: 'https://img.usecurling.com/p/240/240?q=coffee%20cup%20desk&color=amber',
    postTitle: 'Apenas Cansaço?',
  },
  {
    id: 'c6',
    name: 'TRICIA PEREIRA NUNES JUNQUEIRA',
    initials: 'TP',
    avatarColor: 'bg-primary/40',
    image: 'https://img.usecurling.com/p/240/240?q=skincare%20beauty%20woman&color=pink',
    postTitle: 'Share the Freshness',
  },
  {
    id: 'c7',
    name: 'Manasci',
    initials: 'MA',
    avatarColor: 'bg-primary/70',
    image: 'https://img.usecurling.com/p/240/240?q=space%20nebula%20fire&color=purple',
    postTitle: 'A História Continua',
  },
  {
    id: 'c8',
    name: 'Manasci',
    initials: 'MA',
    avatarColor: 'bg-primary/60',
    image: 'https://img.usecurling.com/p/240/240?q=soccer%20trophy%20stadium&color=violet',
    postTitle: 'Trabalhar de Graça na Copa?',
  },
  {
    id: 'c9',
    name: 'Manasci',
    initials: 'MA',
    avatarColor: 'bg-primary/50',
    image: 'https://img.usecurling.com/p/240/240?q=podium%20speaker%20stage&color=purple',
    postTitle: 'Estratégia ou Conveniência?',
  },
  {
    id: 'c10',
    name: 'Aline Brauna dos Santos',
    initials: 'AB',
    avatarColor: 'bg-emerald-600',
    image: 'https://img.usecurling.com/p/240/240?q=checklist%20business%20woman&color=green',
    postTitle: 'Checklist Essencial ONGs',
  },
  {
    id: 'c11',
    name: 'Adriana Leocadio',
    initials: 'AL',
    avatarColor: 'bg-teal-600',
    image: 'https://img.usecurling.com/p/240/240?q=doctor%20clinic%20health&color=teal',
    postTitle: 'Regras para Cancelar?',
  },
  {
    id: 'c12',
    name: 'José Raimundo Bastos Costa',
    initials: 'JR',
    avatarColor: 'bg-amber-600',
    image: 'https://img.usecurling.com/p/240/240?q=legal%20office%20books&color=amber',
    postTitle: 'Direito na Prática',
  },
  {
    id: 'c13',
    name: 'Agencia LinkWeb',
    initials: 'AL',
    avatarColor: 'bg-blue-600',
    image: 'https://img.usecurling.com/p/240/240?q=digital%20agency%20technology&color=blue',
    postTitle: 'Design de Alta Conversão',
  },
  {
    id: 'c14',
    name: 'Mateus Marques',
    initials: 'MM',
    avatarColor: 'bg-primary/90',
    image: 'https://img.usecurling.com/p/240/240?q=startup%20founder%20smiling&color=violet',
    postTitle: 'Crescimento Acelerado',
  },
]

export default function Feed() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { posts, brands } = useSocial()

  // Persiste a imagem (possivelmente editada) de um post do feed no banco.
  // Fire-and-forget com toast de erro — não bloqueia a UI.
  const persistTopicImage = async (topicId: string, url: string) => {
    try {
      await updateTopicImage(topicId, url)
    } catch (err: any) {
      toast({
        title: 'Imagem não pôde ser salva no post',
        description: err?.message || 'Tente novamente em instantes.',
        variant: 'destructive',
      })
    }
  }

  // Modals state
  const [rankingModalOpen, setRankingModalOpen] = useState(false)
  const [rankingExpanded, setRankingExpanded] = useState(true)
  const [helpOpen, setHelpOpen] = useState(false)
  const [feedbackOpen, setFeedbackOpen] = useState(false)
  const [missionsModalOpen, setMissionsModalOpen] = useState(false)
  const [whatToPostModalOpen, setWhatToPostModalOpen] = useState(false)

  // Scroll ref for community carousel
  const communityCarouselRef = useRef<HTMLDivElement>(null)
  const creationsCarouselRef = useRef<HTMLDivElement>(null)

  // Feed Live State
  const [topics, setTopics] = useState<CommunityTopic[]>([])
  const [categories, setCategories] = useState<CommunityCategory[]>([])
  const [likedTopicIds, setLikedTopicIds] = useState<Set<string>>(new Set())
  const [loadingFeed, setLoadingFeed] = useState(true)
  // Paginação server-side: página atual, flags de fim/limite da listagem
  const FEED_PAGE_SIZE = 12
  const [feedPage, setFeedPage] = useState(1)
  const [feedTotalItems, setFeedTotalItems] = useState(0)
  const [loadingMoreFeed, setLoadingMoreFeed] = useState(false)
  const [feedExhausted, setFeedExhausted] = useState(false)
  const [feedFilter, setFeedFilter] = useState<'todos' | 'populares' | 'fixados'>('todos')
  const [selectedCategory, setSelectedCategory] = useState<string>('todas')
  const [mediaTypeFilter, setMediaTypeFilter] = useState<'todos' | 'com_imagem' | 'somente_texto'>(
    'todos',
  )
  const [searchQuery, setSearchQuery] = useState('')
  // Filtros avançados combináveis: autor/criador, período de publicação e ordenação
  const [feedFavorites, setFeedFavorites] = useState<FeedFavoriteFilter[]>([])
  const [platformFilter, setPlatformFilter] = useState<string>(DEFAULT_FEED_COMBO.platform)
  useEffect(() => {
    setFeedFavorites(loadFeedFavorites(user?.id || ''))
  }, [user?.id])
  const [authorFilter, setAuthorFilter] = useState<string>('todos')
  const [periodFilter, setPeriodFilter] = useState<'todos' | 'hoje' | 'semana' | 'mes'>('todos')
  const [sortOption, setSortOption] = useState<'recentes' | 'populares' | 'comentados' | 'antigos'>(
    'recentes',
  )
  const [togglingPinId, setTogglingPinId] = useState<string | null>(null)
  const [likingTopicId, setLikingTopicId] = useState<string | null>(null)

  // Seleção em lote para Importar para Biblioteca / Mover
  const [selectedTopicIds, setSelectedTopicIds] = useState<string[]>([])
  const [isImportingToLibrary, setIsImportingToLibrary] = useState(false)

  // Composer State ("No que você está pensando?")
  const [composerOpen, setComposerOpen] = useState(false)
  const [composerTitle, setComposerTitle] = useState('')
  const [composerContent, setComposerContent] = useState('')
  const [composerCategory, setComposerCategory] = useState('')
  const [composerImage, setComposerImage] = useState('')
  // Rede do post (migration 0282): vai para notifications.network da notificação
  // de novo conteúdo; vazio = inferência heurística pelo título/tags.
  const [composerNetwork, setComposerNetwork] = useState('')
  const [composerAdvOpen, setComposerAdvOpen] = useState(false)
  const [isPublishing, setIsPublishing] = useState(false)

  // Quick Comment per post (thread de respostas via ReplyTree)
  const [openCommentsTopicId, setOpenCommentsTopicId] = useState<string | null>(null)
  const [topicRepliesMap, setTopicRepliesMap] = useState<Record<string, CommunityReply[]>>({})
  const [loadingReplies, setLoadingReplies] = useState(false)
  const [isSubmittingReply, setIsSubmittingReply] = useState(false)
  const [replyTarget, setReplyTarget] = useState<CommunityReply | null>(null)
  const [replySortMode, setReplySortMode] = useState<ReplySortMode>('recentes')
  const [deletingReplyId, setDeletingReplyId] = useState<string | null>(null)
  const [editingReplyId, setEditingReplyId] = useState<string | null>(null)
  const [replyMediaTarget, setReplyMediaTarget] = useState<CommunityReply | null>(null)
  const [replyMediaOpen, setReplyMediaOpen] = useState(false)

  // @menções: membros da org sugeridos no autocomplete do ReplyTree
  const [mentionUsers, setMentionUsers] = useState<MentionCandidate[]>([])
  useEffect(() => {
    let alive = true
    listOrgMembers()
      .then((members) => {
        if (alive)
          setMentionUsers(
            members.map((m) => ({ id: m.id, name: m.name, email: m.email, avatar: m.avatar })),
          )
      })
      .catch(() => {
        // sem permissão de listar usuários: autocomplete fica sem sugestões
      })
    return () => {
      alive = false
    }
  }, [])

  // Admin (moderação real via users.role, com fallback no e-mail herdado do MVP)
  const isAdmin = user?.role === 'admin' || user?.email === 'midiaviva@bestcontent.ai'

  // Dialog de Importação de Post (.md/.txt ou texto colado)
  const [importDialogOpen, setImportDialogOpen] = useState(false)
  const [importText, setImportText] = useState('')
  const [importFileName, setImportFileName] = useState<string | null>(null)
  const [importCategory, setImportCategory] = useState('')
  const [importNetwork, setImportNetwork] = useState('')
  const [isImporting, setIsImporting] = useState(false)

  // Confirmação de exclusão (AlertDialog admin)
  const [deleteTarget, setDeleteTarget] = useState<CommunityTopic | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const fileImportRef = useRef<HTMLInputElement>(null)

  // Load feed data from PocketBase (página 1) + categorias + curtidas do usuário
  const loadFeedData = async () => {
    try {
      const [topicsPage, categoriesData, userLikes] = await Promise.all([
        // Membros comuns só veem posts ativos; admin (curadoria) vê tudo
        getCommunityTopicsPaged(1, FEED_PAGE_SIZE, isAdmin ? undefined : 'is_active = true'),
        getCommunityCategories(),
        getUserLikedTopicIds(),
      ])
      // Realtime/refresh: mescla com o que já está carregado (páginas antigas preservadas,
      // novos posts entram no topo, sem duplicar) — exceto no primeiro load (limpa skeleton)
      setTopics((prev) => {
        if (!loadingFeed && prev.length > 0) {
          const seen = new Set(topicsPage.items.map((t) => t.id))
          const older = prev.filter((t) => !seen.has(t.id))
          return [...topicsPage.items, ...older]
        }
        return topicsPage.items
      })
      setFeedPage(1)
      setFeedTotalItems(topicsPage.totalItems)
      setFeedExhausted(topicsPage.totalItems <= FEED_PAGE_SIZE)
      // Novo lote veio completo ⇒ pode haver mais páginas; se veio menos, acabou
      if (topicsPage.items.length < FEED_PAGE_SIZE) {
        setFeedExhausted(true)
      }
      setCategories(categoriesData)
      setLikedTopicIds(new Set(userLikes))
      if (categoriesData.length > 0 && !composerCategory) {
        setComposerCategory(categoriesData[0].id)
      }
    } catch {
      // Graceful fallback
    } finally {
      setLoadingFeed(false)
    }
  }

  // "Carregar mais": anexa a próxima página ao stream, sem duplicar (merge por id)
  const loadMoreFeed = async () => {
    if (loadingMoreFeed || feedExhausted) return
    setLoadingMoreFeed(true)
    try {
      const nextPage = feedPage + 1
      const topicsPage = await getCommunityTopicsPaged(
        nextPage,
        FEED_PAGE_SIZE,
        isAdmin ? undefined : 'is_active = true',
      )
      setTopics((prev) => {
        const seen = new Set(prev.map((t) => t.id))
        const fresh = topicsPage.items.filter((t) => !seen.has(t.id))
        return [...prev, ...fresh]
      })
      setFeedPage(nextPage)
      setFeedTotalItems(topicsPage.totalItems)
      if (topicsPage.items.length < FEED_PAGE_SIZE) {
        setFeedExhausted(true)
      }
    } catch {
      // silencioso: usuário pode tentar de novo
    } finally {
      setLoadingMoreFeed(false)
    }
  }

  useEffect(() => {
    loadFeedData()
  }, [])

  // Realtime updates: refresh da página 1 — novos posts aparecem no topo;
  // os já carregados continuam (merge por id evita duplicação durante paginação)
  useRealtime('community_topics', () => {
    loadFeedData()
  })
  useRealtime('community_replies', () => {
    if (openCommentsTopicId) {
      loadReplies(openCommentsTopicId)
    }
  })
  useRealtime('community_likes', () => {
    getUserLikedTopicIds().then((likes) => setLikedTopicIds(new Set(likes)))
  })

  // Load replies for a topic
  const loadReplies = async (topicId: string) => {
    setLoadingReplies(true)
    try {
      const replies = await getTopicReplies(topicId)
      setTopicRepliesMap((prev) => ({ ...prev, [topicId]: replies }))
    } catch {
      // Silent error
    } finally {
      setLoadingReplies(false)
    }
  }
  const toggleCommentsSection = (topicId: string) => {
    if (openCommentsTopicId === topicId) {
      setOpenCommentsTopicId(null)
    } else {
      setOpenCommentsTopicId(topicId)
      if (!topicRepliesMap[topicId]) {
        loadReplies(topicId)
      }
    }
  }

  // Handle Toggle Pin
  const handleTogglePin = async (topic: CommunityTopic) => {
    if (togglingPinId) return
    const wasPinned = !!topic.is_pinned
    const nextPinned = !wasPinned
    setTogglingPinId(topic.id)

    // Optimistic UI
    setTopics((prev) => prev.map((t) => (t.id === topic.id ? { ...t, is_pinned: nextPinned } : t)))

    try {
      await toggleTopicPin(topic.id, wasPinned)
      toast({
        title: nextPinned ? 'Post fixado no topo 📌' : 'Post desfixado',
        description: nextPinned
          ? 'Este post agora aparece em destaque no feed para todos.'
          : 'O post voltou para a listagem padrão por ordem cronológica.',
      })
    } catch (err: any) {
      // Revert
      setTopics((prev) => prev.map((t) => (t.id === topic.id ? { ...t, is_pinned: wasPinned } : t)))
      toast({
        title: 'Não foi possível alterar a fixação',
        description: err?.message || 'Apenas o autor do post ou moderadores podem fixar.',
        variant: 'destructive',
      })
    } finally {
      setTogglingPinId(null)
    }
  }

  // Handle Like (com proteção contra double-click)
  const handleToggleLike = async (topic: CommunityTopic) => {
    if (likingTopicId === topic.id) return
    setLikingTopicId(topic.id)

    const isCurrentlyLiked = likedTopicIds.has(topic.id)
    // Optimistic UI
    const updatedSet = new Set(likedTopicIds)
    if (isCurrentlyLiked) {
      updatedSet.delete(topic.id)
    } else {
      updatedSet.add(topic.id)
    }
    setLikedTopicIds(updatedSet)

    const updatedLikesCount = isCurrentlyLiked
      ? Math.max(0, (topic.likes_count || 1) - 1)
      : (topic.likes_count || 0) + 1

    setTopics((prev) =>
      prev.map((t) => (t.id === topic.id ? { ...t, likes_count: updatedLikesCount } : t)),
    )

    try {
      const res = await toggleTopicLike(topic.id, topic.likes_count || 0)
      setTopics((prev) =>
        prev.map((t) => (t.id === topic.id ? { ...t, likes_count: res.newLikes } : t)),
      )
    } catch {
      // Revert if error
      toast({
        title: 'Faça login para interagir',
        description: 'É necessário estar conectado para curtir posts da comunidade.',
        variant: 'destructive',
      })
      loadFeedData()
    } finally {
      setLikingTopicId(null)
    }
  }

  // Handle Create Post via Composer
  const handlePublishPost = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!composerContent.trim()) {
      toast({
        title: 'Mensagem vazia',
        description: 'Digite o conteúdo do seu post antes de publicar.',
        variant: 'destructive',
      })
      return
    }

    setIsPublishing(true)
    try {
      // Derive a nice title from first line if empty
      const derivedTitle =
        composerTitle.trim() ||
        composerContent.slice(0, 60).split('\n')[0] ||
        'Novo post na comunidade'

      const catId = composerCategory || categories[0]?.id || ''

      const created = await createCommunityTopic({
        title: derivedTitle,
        content: composerContent.trim(),
        category: catId,
        tags: ['Feed', 'Comunidade'],
        image_url: composerImage.trim() || undefined,
        network: composerNetwork || undefined,
      })

      toast({
        title: 'Post publicado com sucesso! 🚀',
        description: 'Sua ideia agora está visível no feed principal da comunidade.',
      })

      // Reset
      setComposerTitle('')
      setComposerContent('')
      setComposerImage('')
      setComposerNetwork('')
      setComposerOpen(false)

      // Prepend optimistic
      setTopics((prev) => [
        {
          ...created,
          expand: {
            user: {
              id: user?.id || 'me',
              name: user?.name || 'Você',
              avatar: user?.avatar,
            },
            category: categories.find((c) => c.id === catId),
          },
          replies_count: 0,
        },
        ...prev,
      ])
    } catch (err: any) {
      toast({
        title: 'Erro ao publicar',
        description: err?.message || 'Tente novamente em instantes.',
        variant: 'destructive',
      })
    } finally {
      setIsPublishing(false)
    }
  }

  // Admin: ativar/desativar post (toggle is_active)
  const handleToggleActive = async (topic: CommunityTopic) => {
    const next = !(topic.is_active ?? true)
    // Optimistic UI
    setTopics((prev) => prev.map((t) => (t.id === topic.id ? { ...t, is_active: next } : t)))
    try {
      await setTopicActive(topic.id, next)
      toast({
        title: next ? 'Post reativado ✅' : 'Post desativado 🚫',
        description: next
          ? 'O post voltou a aparecer no feed para todos os membros.'
          : 'O post saiu do feed dos membros (visível apenas para admins).',
      })
    } catch (err: any) {
      // Revert
      setTopics((prev) => prev.map((t) => (t.id === topic.id ? { ...t, is_active: !next } : t)))
      toast({
        title: 'Não foi possível alterar o status',
        description: err?.message || 'Tente novamente em instantes.',
        variant: 'destructive',
      })
    }
  }

  // Admin: excluir post definitivamente (após confirmação no AlertDialog)
  const handleConfirmDelete = async () => {
    if (!deleteTarget || isDeleting) return
    setIsDeleting(true)
    try {
      await deleteCommunityTopic(deleteTarget.id)
      setTopics((prev) => prev.filter((t) => t.id !== deleteTarget.id))
      setSelectedTopicIds((prev) => prev.filter((id) => id !== deleteTarget.id))
      toast({
        title: 'Post excluído 🗑️',
        description: `"${deleteTarget.title || 'Sem título'}" foi removido do feed.`,
      })
      setDeleteTarget(null)
    } catch (err: any) {
      toast({
        title: 'Não foi possível excluir',
        description: err?.message || 'Verifique suas permissões de moderação.',
        variant: 'destructive',
      })
    } finally {
      setIsDeleting(false)
    }
  }

  // Importar post: arquivo .md/.txt (via doc-import) ou texto colado
  const handleImportFile = async (file: File | undefined) => {
    if (!file) return
    if (!isSupportedImportFile(file)) {
      toast({
        title: 'Formato não suportado',
        description: 'Envie um arquivo .md, .markdown ou .txt para importar.',
        variant: 'destructive',
      })
      return
    }
    try {
      const parsed = await parseImportFile(file)
      setImportFileName(file.name)
      setImportText((prev) =>
        prev.trim() ? `${prev.trim()}\n\n${parsed.content}` : parsed.content,
      )
      toast({
        title: 'Arquivo carregado 📄',
        description: `"${file.name}" foi lido. Ajuste o título abaixo se quiser e publique.`,
      })
    } catch (err: any) {
      toast({
        title: 'Erro ao ler o arquivo',
        description: err?.message || 'Não foi possível extrair o texto do arquivo.',
        variant: 'destructive',
      })
    }
  }

  // Importar post: publica o texto colado/carregado como novo post do feed
  const handleImportPublish = async () => {
    const content = importText.trim()
    if (!content) {
      toast({
        title: 'Nada para publicar',
        description: 'Cole um texto ou carregue um arquivo .md/.txt antes de publicar.',
        variant: 'destructive',
      })
      return
    }
    setIsImporting(true)
    try {
      // Deriva o título da primeira linha (sem markdown #, sem blank), limitado a 80 chars
      const firstLine = content
        .split('\n')
        .map((l) => l.replace(/^#+\s*/, '').trim())
        .find((l) => l.length > 0)
      const title = (firstLine || 'Post importado').slice(0, 80)

      const catId = importCategory || categories[0]?.id || ''
      const body = firstLine ? content.replace(/^[^\n]*\n/, '').trim() || content : content

      const created = await createCommunityTopic({
        title,
        content: body,
        category: catId,
        tags: ['Feed', 'Importado'],
        network: importNetwork || undefined,
      })

      toast({
        title: 'Post importado com sucesso! 📥',
        description: `"${title}" já está visível no feed da comunidade.`,
      })

      // Prepend otimista (o realtime também recarrega)
      setTopics((prev) => [
        {
          ...created,
          expand: {
            user: {
              id: user?.id || 'me',
              name: user?.name || 'Você',
              avatar: user?.avatar,
            },
            category: categories.find((c) => c.id === catId),
          },
          replies_count: 0,
        },
        ...prev,
      ])

      setImportDialogOpen(false)
      setImportText('')
      setImportFileName(null)
      setImportCategory('')
      setImportNetwork('')
    } catch (err: any) {
      toast({
        title: 'Erro ao importar',
        description: err?.message || 'Tente novamente em instantes.',
        variant: 'destructive',
      })
    } finally {
      setIsImporting(false)
    }
  }

  // Handle Add Reply (raiz ou aninhada sob uma resposta via ReplyTree)
  const handleSendReply = async (
    topicId: string,
    content: string,
    target: CommunityReply | null,
  ) => {
    const text = (content || '').trim()
    if (!text || isSubmittingReply) return
    setIsSubmittingReply(true)

    // Optimistic new reply
    const tempReply: CommunityReply = {
      id: `temp-${Date.now()}`,
      topic: topicId,
      user: user?.id || 'me',
      content: text,
      parent_reply: target?.id || undefined,
      reply_path: target ? `${target.reply_path || ''}${target.id}.` : undefined,
      created: new Date().toISOString(),
      updated: new Date().toISOString(),
      expand: {
        user: {
          id: user?.id || 'me',
          name: user?.name || 'Você',
          avatar: user?.avatar,
          email: user?.email,
        },
      },
    }

    setTopicRepliesMap((prev) => ({
      ...prev,
      [topicId]: [...(prev[topicId] || []), tempReply],
    }))

    setTopics((prev) =>
      prev.map((t) => (t.id === topicId ? { ...t, replies_count: (t.replies_count || 0) + 1 } : t)),
    )
    try {
      const created = await createReply(topicId, text, undefined, undefined, target?.id)
      toast({
        title: target ? 'Resposta enviada com sucesso! 💬' : 'Comentário enviado com sucesso! 💬',
      })
      // Replace optimistic reply with real created
      setTopicRepliesMap((prev) => ({
        ...prev,
        [topicId]: (prev[topicId] || []).map((r) => (r.id === tempReply.id ? created : r)),
      }))
      if (!target) setReplyTarget(null)
    } catch (err: any) {
      // Revert optimistic addition
      setTopicRepliesMap((prev) => ({
        ...prev,
        [topicId]: (prev[topicId] || []).filter((r) => r.id !== tempReply.id),
      }))
      setTopics((prev) =>
        prev.map((t) =>
          t.id === topicId ? { ...t, replies_count: Math.max(0, (t.replies_count || 1) - 1) } : t,
        ),
      )
      toast({
        title: 'Erro ao enviar comentário',
        description: err?.message || 'Tente novamente.',
        variant: 'destructive',
      })
    } finally {
      setIsSubmittingReply(false)
    }
  }

  // Excluir resposta (própria ou admin) — remove da árvore
  const handleDeleteReply = async (reply: CommunityReply) => {
    if (deletingReplyId) return
    setDeletingReplyId(reply.id)
    const topicId = reply.topic
    try {
      await deleteCommunityReply(reply.id)
      setTopicRepliesMap((prev) => {
        const list = prev[topicId] || []
        // Remove o comentário e toda a sua sub-árvore de respostas.
        const toRemove = new Set<string>()
        const collect = (id: string) => {
          toRemove.add(id)
          for (const k of list.filter((r) => r.parent_reply === id)) collect(k.id)
        }
        collect(reply.id)
        const kept = list.filter((r) => !toRemove.has(r.id))
        return { ...prev, [topicId]: kept }
      })
      setTopics((prev) =>
        prev.map((t) =>
          t.id === topicId ? { ...t, replies_count: Math.max(0, (t.replies_count || 1) - 1) } : t,
        ),
      )
      toast({ title: 'Comentário excluído 🗑️' })
    } catch (err: any) {
      toast({
        title: 'Não foi possível excluir o comentário',
        description: err?.message || 'Verifique suas permissões.',
        variant: 'destructive',
      })
    } finally {
      setDeletingReplyId(null)
    }
  }

  // Salvar edição do comentário (conteúdo)
  const handleSaveEditedReply = async (reply: CommunityReply, content: string) => {
    if (!content.trim()) return
    try {
      const updated = await updateReply(reply.id, content.trim())
      setTopicRepliesMap((prev) => ({
        ...prev,
        [reply.topic]: (prev[reply.topic] || []).map((r) => (r.id === reply.id ? updated : r)),
      }))
      toast({ title: 'Comentário atualizado ✏️' })
      setEditingReplyId(null)
    } catch (err: any) {
      toast({
        title: 'Não foi possível salvar a edição',
        description: err?.message || 'Tente novamente.',
        variant: 'destructive',
      })
    }
  }

  // Salvar mídia do comentário (EditorAdvancedMediaDialog)
  const handleSaveReplyMedia = async (reply: CommunityReply, imageUrl: string) => {
    try {
      const updated = await updateReply(reply.id, reply.content, imageUrl)
      setTopicRepliesMap((prev) => ({
        ...prev,
        [reply.topic]: (prev[reply.topic] || []).map((r) => (r.id === reply.id ? updated : r)),
      }))
      toast({ title: 'Mídia atualizada no comentário 🖼️' })
      setReplyMediaOpen(false)
      setReplyMediaTarget(null)
    } catch (err: any) {
      toast({
        title: 'Não foi possível salvar a mídia',
        description: err?.message || 'Tente novamente.',
        variant: 'destructive',
      })
    }
  }

  // Handle Share
  const handleShareTopic = (topic: CommunityTopic) => {
    const url = `${window.location.origin}/app/community/topic/${topic.id}`
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url)
      toast({
        title: 'Link copiado!',
        description: 'O link deste post foi copiado para sua área de transferência.',
      })
    }
  }

  // Toggle seleção de tópico individual
  const handleToggleSelectTopic = (topicId: string) => {
    setSelectedTopicIds((prev) =>
      prev.includes(topicId) ? prev.filter((id) => id !== topicId) : [...prev, topicId],
    )
  }

  // Selecionar todos os tópicos visíveis atualmente
  const handleSelectAllVisible = (visibleTopics: CommunityTopic[]) => {
    const visibleIds = visibleTopics.map((t) => t.id)
    const allSelected =
      visibleIds.length > 0 && visibleIds.every((id) => selectedTopicIds.includes(id))
    if (allSelected) {
      setSelectedTopicIds((prev) => prev.filter((id) => !visibleIds.includes(id)))
    } else {
      setSelectedTopicIds((prev) => Array.from(new Set([...prev, ...visibleIds])))
    }
  }

  // Importar itens selecionados para a Biblioteca (posts)
  const handleImportSelectedToLibrary = async () => {
    if (!user?.id) {
      toast({
        title: 'Faça login para importar',
        description: 'É necessário estar autenticado para salvar itens na biblioteca.',
        variant: 'destructive',
      })
      return
    }

    if (selectedTopicIds.length === 0) {
      toast({
        title: 'Nenhum item selecionado',
        description: 'Selecione ao menos um post do feed para importar.',
      })
      return
    }

    setIsImportingToLibrary(true)
    try {
      const selectedTopics = topics.filter((t) => selectedTopicIds.includes(t.id))
      const itemsToImport: FeedItemToImport[] = selectedTopics.map((t) => ({
        id: t.id,
        title: t.title,
        content: t.content,
        image_url: t.image_url,
        category: t.expand?.category?.name,
        tags: Array.isArray(t.tags) ? t.tags : undefined,
        authorName: t.expand?.user?.name || 'Comunidade',
      }))

      const result = await importFeedItemsToLibrary(itemsToImport, user.id, activeBrand?.id)

      toast({
        title: 'Importação concluída! 📚',
        description: `${result.importedCount} importados · ${result.existingCount} já existiam${
          result.errors > 0 ? ` · ${result.errors} erros` : ''
        }`,
      })

      // Limpar seleção após importar com sucesso
      setSelectedTopicIds([])
    } catch (err: any) {
      toast({
        title: 'Erro na importação',
        description: err?.message || 'Falha ao importar itens selecionados.',
        variant: 'destructive',
      })
    } finally {
      setIsImportingToLibrary(false)
    }
  }

  const scrollCarousel = (
    ref: React.RefObject<HTMLDivElement | null>,
    direction: 'left' | 'right',
  ) => {
    if (ref.current) {
      const scrollAmount = direction === 'left' ? -320 : 320
      ref.current.scrollBy({ left: scrollAmount, behavior: 'smooth' })
    }
  }

  // Active brand
  const activeBrand = useMemo(() => {
    return (
      brands.find((b: any) => {
        const n = b.name?.toLowerCase() || ''
        return n.includes('midiaviva') || n.includes('mudarcurso')
      }) ||
      brands[0] || {
        name: 'MidiaViva.ai',
        logo: '',
      }
    )
  }, [brands])

  // Count stats
  const stats = useMemo(() => {
    const totalPosts = posts.length > 0 ? posts.length : 2
    const scheduled = posts.filter((p: any) => p.status === 'scheduled').length
    return {
      posts: totalPosts,
      postsGrowth: '+12%',
      pautas: 0,
      agendados: scheduled,
      creditos: 3400,
      maxCreditos: 5000,
    }
  }, [posts])

  // Filtered Topics
  const displayedTopics = useMemo(() => {
    let list = [...topics]

    // 1. Filtro principal de tipo/status (Todos, Mais curtidos, Fixados)
    if (feedFilter === 'fixados') {
      list = list.filter((t) => t.is_pinned)
    } else if (feedFilter === 'populares') {
      // coerente com o badge de contagem: só posts que já receberam curtida
      list = list.filter((t) => (t.likes_count || 0) > 0)
    }

    // 2. Filtro por Categoria
    if (selectedCategory !== 'todas') {
      list = list.filter(
        (t) => t.category === selectedCategory || t.expand?.category?.id === selectedCategory,
      )
    }

    // 3. Filtro por Mídia (com imagem vs somente texto)
    if (mediaTypeFilter === 'com_imagem') {
      list = list.filter((t) => !!t.image_url && t.image_url.trim().length > 0)
    } else if (mediaTypeFilter === 'somente_texto') {
      list = list.filter((t) => !t.image_url || t.image_url.trim().length === 0)
    }

    // 4. Filtro por Autor/Criador (expand.user carregado junto com o feed)
    if (authorFilter !== 'todos') {
      list = list.filter((t) => t.expand?.user?.id === authorFilter || t.user === authorFilter)
    }

    // 4b. Filtro por plataforma (rede citada no título, conteúdo ou tags)
    if (platformFilter !== 'todas') {
      list = list.filter((t) => detectTopicPlatforms(t).includes(platformFilter))
    }

    // 5. Filtro por Período (data de criação/publicação do post)
    if (periodFilter !== 'todos') {
      const now = Date.now()
      const spans: Record<string, number> = {
        hoje: 24 * 60 * 60 * 1000,
        semana: 7 * 24 * 60 * 60 * 1000,
        mes: 30 * 24 * 60 * 60 * 1000,
      }
      const span = spans[periodFilter] || 0
      if (span > 0) {
        list = list.filter((t) => now - new Date(t.created).getTime() <= span)
      }
    }

    // 6. Busca textual sem acentos (título, conteúdo, autor ou tag) — normaliza
    // ambos os lados para "Produção" casar com "producao" (padrão Explorar/Meus cursos)
    const q = normalizeDiscoverText(searchQuery)
    if (q) {
      list = list.filter((t) => {
        const haystack = normalizeDiscoverText(
          [
            t.title,
            t.content,
            t.expand?.user?.name,
            Array.isArray(t.tags) ? t.tags.join(' ') : '',
            t.expand?.category?.name,
          ]
            .filter(Boolean)
            .join(' '),
        )
        return haystack.includes(q)
      })
    }

    // 7. Ordenação:
    // "Mais curtidos" (feedFilter) ou "populares" (seletor): engajamento.
    // "comentados": mais respostas. Demais casos, FIXADOS no topo e cronologia.
    if (feedFilter === 'populares' || sortOption === 'populares') {
      list.sort(
        (a, b) =>
          (b.likes_count || 0) +
          (b.views_count || 0) -
          ((a.likes_count || 0) + (a.views_count || 0)),
      )
    } else if (sortOption === 'comentados') {
      list.sort((a, b) => (b.replies_count || 0) - (a.replies_count || 0))
    } else if (sortOption === 'antigos') {
      list.sort((a, b) => new Date(a.created).getTime() - new Date(b.created).getTime())
    } else {
      list.sort((a, b) => {
        // Pinned posts prioritize on top (unless specifically filtered)
        if (a.is_pinned && !b.is_pinned) return -1
        if (!a.is_pinned && b.is_pinned) return 1
        return new Date(b.created).getTime() - new Date(a.created).getTime()
      })
    }

    return list
  }, [
    topics,
    feedFilter,
    selectedCategory,
    mediaTypeFilter,
    searchQuery,
    authorFilter,
    periodFilter,
    sortOption,
    platformFilter,
  ])

  // Counts for filters badges (sempre sobre o acervo carregado, padrão "Meus cursos")
  const filterCounts = useMemo(() => {
    const total = topics.length
    const pinned = topics.filter((t) => t.is_pinned).length
    const populares = topics.filter((t) => (t.likes_count || 0) > 0).length
    const withImage = topics.filter((t) => !!t.image_url && t.image_url.trim().length > 0).length
    const onlyText = total - withImage
    return { total, pinned, populares, withImage, onlyText }
  }, [topics])

  // Contagem por categoria (base sem filtros ativos) para os pills de categoria
  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = {}
    topics.forEach((t) => {
      const catId = t.category || t.expand?.category?.id
      if (catId) map[catId] = (map[catId] || 0) + 1
    })
    return map
  }, [topics])

  // Autores distintos do acervo carregado (para o filtro de criador)
  const authorOptions = useMemo(() => {
    const map = new Map<string, string>()
    topics.forEach((t) => {
      if (t.expand?.user?.id && t.expand.user.name) {
        map.set(t.expand.user.id, t.expand.user.name)
      }
    })
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }))
  }, [topics])

  // Há filtros avançados ativos? (para contador + botão limpar no painel)
  const hasAdvancedFilters =
    authorFilter !== 'todos' ||
    periodFilter !== 'todos' ||
    sortOption !== 'recentes' ||
    platformFilter !== 'todas'

  // Combinação atual dos filtros avançados (o que um favorito salva e reaplica)
  const currentFeedCombo: FeedFilterCombo = {
    author: authorFilter,
    period: periodFilter,
    sort: sortOption,
    platform: platformFilter,
  }
  const activeFavoriteId =
    feedFavorites.find(
      (f) =>
        f.combo.author === currentFeedCombo.author &&
        f.combo.period === currentFeedCombo.period &&
        f.combo.sort === currentFeedCombo.sort &&
        f.combo.platform === currentFeedCombo.platform,
    )?.id ?? null
  const applyFeedFavorite = (f: FeedFavoriteFilter) => {
    setAuthorFilter(f.combo.author)
    setPeriodFilter(f.combo.period)
    setSortOption(f.combo.sort)
    setPlatformFilter(f.combo.platform)
  }

  // Há filtros ativos? (para o estado vazio "nada encontrado" com botão limpar)
  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    feedFilter !== 'todos' ||
    selectedCategory !== 'todas' ||
    mediaTypeFilter !== 'todos' ||
    hasAdvancedFilters

  const clearAllFilters = () => {
    setSearchQuery('')
    setFeedFilter('todos')
    setSelectedCategory('todas')
    setMediaTypeFilter('todos')
    setAuthorFilter('todos')
    setPeriodFilter('todos')
    setSortOption('recentes')
    setPlatformFilter('todas')
  }

  // Métricas visuais do feed: engajamento consolidado, média e top itens da semana
  const feedInsights = useMemo(() => computeFeedInsights(topics), [topics])

  // Sample creations
  const creations = useMemo(() => {
    return [
      {
        id: 'creation-1',
        type: 'FLYER',
        badgeColor: 'bg-white/90 text-slate-900',
        ratio: '620:877',
        title: 'Mudar de Curso: O Começo de Algo Incrível',
        subtext: 'A decodificação do seu sucesso começa aqui',
        date: 'cerca de 1 mês',
        image:
          'https://img.usecurling.com/p/620/877?q=cyberpunk%20ai%20man%20futuristic%20violet&color=purple',
        badgeUser: 'R',
      },
      {
        id: 'creation-2',
        type: 'FACEBOOK',
        badgeColor: 'bg-white/90 text-slate-900',
        ratio: '9:16',
        title: 'Vídeo facebook 30/07/2026',
        subtext: 'Transforme sua vida em 7 segundos com MidiaViva.ai',
        date: 'cerca de 1 mês',
        image:
          'https://img.usecurling.com/p/600/1000?q=smiling%20man%20glasses%20laptop%20office&color=dark',
        isVideo: true,
      },
      {
        id: 'creation-3',
        type: 'CARROSSEL',
        badgeColor: 'bg-white/90 text-slate-900',
        ratio: '1:1',
        title: '3 Passos para Reinventar sua Carreira Hoje',
        subtext: 'Descubra como migrar de área sem começar do zero',
        date: 'há 2 semanas',
        image: 'https://img.usecurling.com/p/600/600?q=career%20success%20strategy&color=purple',
      },
      {
        id: 'creation-4',
        type: 'REELS',
        badgeColor: 'bg-white/90 text-slate-900',
        ratio: '9:16',
        title: 'Bastidores: Como a IA acelera seus resultados',
        subtext: 'Roteiro de alto engajamento para criadores',
        date: 'há 3 semanas',
        image:
          'https://img.usecurling.com/p/600/1000?q=creative%20studio%20neon%20camera&color=indigo',
        isVideo: true,
      },
    ]
  }, [])

  // Importa todos os itens pendentes do feed para a biblioteca
  const handleImportAllPending = async () => {
    if (!user?.id) {
      toast({
        title: 'Faça login para importar',
        description: 'É necessário estar autenticado para salvar itens na biblioteca.',
        variant: 'destructive',
      })
      return
    }

    setIsImportingToLibrary(true)
    try {
      const itemsToImport: FeedItemToImport[] = topics.map((t) => ({
        id: t.id,
        title: t.title,
        content: t.content,
        image_url: t.image_url,
        category: t.expand?.category?.name,
        tags: Array.isArray(t.tags) ? t.tags : undefined,
        authorName: t.expand?.user?.name || 'Comunidade',
      }))

      const result = await importFeedItemsToLibrary(itemsToImport, user.id, activeBrand?.id)

      toast({
        title: 'Importação em lote concluída! 📚',
        description: `${result.importedCount} importados · ${result.existingCount} já existiam${
          result.errors > 0 ? ` · ${result.errors} erros` : ''
        }`,
      })

      setSelectedTopicIds([])
    } catch (err: any) {
      toast({
        title: 'Erro na importação',
        description: err?.message || 'Falha ao importar itens pendentes.',
        variant: 'destructive',
      })
    } finally {
      setIsImportingToLibrary(false)
    }
  }

  return (
    <div className="space-y-6 pb-12 animate-fade-in text-foreground">
      {/* Cabeçalho com marca MidiaViva.ai (mesmo padrão do /app/criar) */}
      <div className="flex flex-col items-center gap-2 text-center pt-2">
        <MidiaVivaMark />
        <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground">
          Feed da Comunidade
        </h1>
        <p className="text-xs sm:text-sm text-muted-foreground max-w-xl">
          Novidades, cases e conversas entre criadores — com IA do MidiaViva.ai no seu ritmo.
        </p>
      </div>

      {/* Painel de Controle do Feed & Curadoria */}
      <FeedControlPanel
        topics={topics}
        libraryPosts={posts}
        selectedCount={selectedTopicIds.length}
        onImportSelected={handleImportSelectedToLibrary}
        onImportAllPending={handleImportAllPending}
        onClearSelection={() => setSelectedTopicIds([])}
        isImporting={isImportingToLibrary}
      />

      {/* =========================================================================
          TOP ROW: 2 Cards (Criador Dedicado & Missões)
          ========================================================================= */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Card 1: Criador Dedicado */}
        <Card className="hi-card rounded-2xl overflow-hidden">
          <CardContent className="p-3.5 sm:p-5 flex items-center justify-between gap-3 sm:gap-4">
            <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0 flex-1">
              <div className="relative shrink-0">
                <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-primary/10 flex items-center justify-center text-primary border border-primary/20">
                  <Trophy className="w-5 h-5 sm:w-6 sm:h-6 text-primary" />
                </div>
                <div className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center ring-2 ring-background">
                  4
                </div>
              </div>

              <div className="space-y-1.5 flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-bold text-xs sm:text-sm text-foreground truncate">
                    Criador Dedicado
                  </h3>
                  <span className="text-[11px] sm:text-xs font-semibold text-muted-foreground shrink-0 whitespace-nowrap">
                    345/600 XP
                  </span>
                </div>
                <div className="w-full bg-muted rounded-full h-1.5 overflow-hidden">
                  <div
                    className="bg-primary h-full rounded-full transition-all duration-500"
                    style={{ width: `${Math.round((345 / 600) * 100)}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="pl-3 sm:pl-4 border-l border-border/60 flex items-center gap-1.5 sm:gap-2 shrink-0">
              <Zap className="w-4 h-4 text-amber-500 fill-amber-500/20 stroke-[2.2] shrink-0" />
              <div className="text-left">
                <p className="hi-metric text-base sm:text-lg leading-none text-foreground">1</p>
                <p className="text-[9px] sm:text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                  DIAS
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Card 2: MISSÕES */}
        <Card
          onClick={() => setMissionsModalOpen(true)}
          className="hi-card rounded-2xl cursor-pointer group overflow-hidden"
        >
          <CardContent className="p-3.5 sm:p-5 flex items-center justify-between gap-3 sm:gap-4">
            <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0 flex-1">
              <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                <Target className="w-5 h-5 sm:w-6 sm:h-6 text-primary" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-muted-foreground truncate">
                  MISSÕES SEMANAIS
                </p>
                <p className="text-sm sm:text-base font-bold text-foreground truncate">
                  0/8 completas &middot; Ganhe XP
                </p>
              </div>
            </div>

            <div className="w-8 h-8 rounded-full flex items-center justify-center text-muted-foreground group-hover:text-primary group-hover:translate-x-1 transition-all shrink-0">
              <ArrowRight className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* =========================================================================
          COMMUNITY CAROUSEL: "Criadores em Destaque"
          ========================================================================= */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-primary" />
            <h2 className="font-archivo text-sm sm:text-base text-foreground uppercase tracking-tight">
              Últimos posts da comunidade
            </h2>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="icon"
              onClick={() => scrollCarousel(communityCarouselRef, 'left')}
              className="h-7 w-7 rounded-full border-border/70 hover:bg-muted text-muted-foreground hover:text-foreground"
              aria-label="Anterior"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={() => scrollCarousel(communityCarouselRef, 'right')}
              className="h-7 w-7 rounded-full border-border/70 hover:bg-muted text-muted-foreground hover:text-foreground"
              aria-label="Próximo"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>

        {/* Horizontal scroll strip */}
        <div
          ref={communityCarouselRef}
          className="flex items-start gap-4 overflow-x-auto pb-2 scrollbar-none scroll-smooth"
        >
          {COMMUNITY_CREATORS.map((creator) => (
            <button
              type="button"
              key={creator.id}
              onClick={() => navigate('/app/community')}
              className="flex flex-col items-center gap-1.5 shrink-0 w-20 sm:w-24 cursor-pointer group text-center focus-visible:outline-none"
            >
              <div className="relative">
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full p-[2px] bg-gradient-to-tr from-primary via-primary/60 to-primary/30 group-hover:scale-105 transition-transform duration-300">
                  <div className="w-full h-full rounded-full overflow-hidden bg-muted border-2 border-background">
                    <img
                      src={creator.image}
                      alt={creator.name}
                      className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
                    />
                  </div>
                </div>

                <div
                  className={`absolute -bottom-1 -right-0.5 text-[9px] font-bold text-white px-1.5 py-0.5 rounded-full ring-2 ring-background ${creator.avatarColor}`}
                >
                  {creator.initials}
                </div>
              </div>

              <span className="text-[11px] font-medium text-muted-foreground group-hover:text-foreground line-clamp-1 w-full text-center transition-colors">
                {creator.name}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* =========================================================================
          MAIN 2-COLUMN LAYOUT: Content (Left) + Sidebar (Right)
          ========================================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* =======================================================================
            LEFT COLUMN (8 cols): Composer, Feed Posts, Stats, Creations, Suggestions
            ======================================================================= */}
        <div className="lg:col-span-8 space-y-6">
          {/* =====================================================================
              COMPOSER RÁPIDO ("No que você está pensando?")
              ===================================================================== */}
          <Card className="hi-card rounded-2xl border-2 border-primary/30 bg-gradient-to-br from-card via-card to-primary/5 overflow-hidden">
            <CardContent className="p-4 sm:p-5 space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-primary/20 text-primary flex items-center justify-center font-bold text-sm shrink-0 border border-primary/30 overflow-hidden">
                  {user?.avatar && !user.avatar.includes('seed=') ? (
                    <img
                      src={user.avatar}
                      alt={user?.name || ''}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span>{user?.name?.slice(0, 2).toUpperCase() || 'VC'}</span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setComposerOpen(true)}
                  className="flex-1 text-left px-4 py-3 rounded-xl bg-muted/60 hover:bg-muted text-xs sm:text-sm text-muted-foreground font-medium transition-colors border border-border/60 hover:border-primary/40 cursor-text flex items-center justify-between"
                >
                  <span>No que você está pensando, {user?.name?.split(' ')[0] || 'criador'}?</span>
                  <Sparkles className="w-4 h-4 text-primary shrink-0 opacity-70" />
                </button>
              </div>
              {composerOpen && (
                <form
                  onSubmit={handlePublishPost}
                  className="space-y-3 pt-2 border-t border-border/60 animate-in fade-in duration-200"
                >
                  <div>
                    <Input
                      placeholder="Título ou tema do post (opcional)"
                      value={composerTitle}
                      onChange={(e) => setComposerTitle(e.target.value)}
                      className="text-xs sm:text-sm font-semibold rounded-xl bg-background border-border"
                    />
                  </div>

                  <div>
                    <Textarea
                      placeholder="Compartilhe seu insight, novidade, case ou tire uma dúvida com os criadores do MidiaViva..."
                      value={composerContent}
                      onChange={(e) => setComposerContent(e.target.value)}
                      rows={4}
                      required
                      className="text-xs sm:text-sm rounded-xl resize-none bg-background border-border"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[11px] font-semibold text-muted-foreground block mb-1">
                        Categoria
                      </label>
                      <select
                        value={composerCategory}
                        onChange={(e) => setComposerCategory(e.target.value)}
                        className="w-full h-9 rounded-xl text-xs bg-background border border-border px-3 font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                      >
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="text-[11px] font-semibold text-muted-foreground block mb-1">
                        Rede do conteúdo (para os alertas)
                      </label>
                      <select
                        value={composerNetwork}
                        onChange={(e) => setComposerNetwork(e.target.value)}
                        className="w-full h-9 rounded-xl text-xs bg-background border border-border px-3 font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                      >
                        <option value="">Detectar automaticamente</option>
                        {COMPOSER_NETWORKS.map((n) => (
                          <option key={n.value} value={n.value}>
                            {n.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="text-[11px] font-semibold text-muted-foreground block mb-1">
                        URL de Imagem (opcional)
                      </label>
                      <div className="flex items-center gap-2">
                        <Input
                          placeholder="https://... (link da imagem)"
                          value={composerImage}
                          onChange={(e) => setComposerImage(e.target.value)}
                          className="h-9 text-xs rounded-xl bg-background border-border"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          disabled={!composerImage.trim()}
                          onClick={() => setComposerAdvOpen(true)}
                          className="h-9 w-9 shrink-0 rounded-xl"
                          title="Abrir na Edição Avançada"
                        >
                          <Wand2 className="w-3.5 h-3.5 text-primary" />
                        </Button>
                      </div>
                      {composerImage.trim() && (
                        <img
                          src={composerImage}
                          alt="Pré-visualização da imagem do post"
                          className="mt-2 w-full max-h-52 object-cover rounded-xl border border-border/70 bg-muted"
                          onError={(e) => {
                            ;(e.target as HTMLElement).style.display = 'none'
                          }}
                        />
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setComposerOpen(false)
                        setComposerTitle('')
                        setComposerContent('')
                        setComposerImage('')
                        setComposerNetwork('')
                        setComposerAdvOpen(false)
                      }}
                      className="text-xs h-8 text-muted-foreground hover:text-foreground"
                    >
                      Cancelar
                    </Button>

                    <div className="flex items-center gap-2">
                      <Button
                        type="submit"
                        disabled={isPublishing || !composerContent.trim()}
                        className="rounded-xl bg-primary hover:bg-primary/90 text-white text-xs font-bold gap-1.5 h-9 px-4 shadow-sm"
                      >
                        {isPublishing ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" /> Publicando...
                          </>
                        ) : (
                          <>
                            <Send className="w-3.5 h-3.5" /> Publicar no Feed
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                </form>
              )}
              {!composerOpen && (
                <div className="flex items-center justify-between pt-1 text-xs text-muted-foreground flex-wrap gap-2">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setComposerOpen(true)}
                      className="inline-flex items-center gap-1.5 hover:text-primary transition-colors font-medium py-1 text-xs"
                    >
                      <ImageIcon className="w-3.5 h-3.5 text-primary" />
                      <span>Mídia</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setImportDialogOpen(true)}
                      className="inline-flex items-center gap-1.5 hover:text-primary transition-colors font-medium py-1 text-xs"
                    >
                      <Upload className="w-3.5 h-3.5 text-primary" />
                      <span>Importar post</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setWhatToPostModalOpen(true)}
                      className="inline-flex items-center gap-1.5 font-bold text-xs py-1 px-2.5 rounded-lg bg-primary/10 text-primary border border-primary/30 hover:border-primary/60 hover:scale-[1.02] transition-all"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-primary animate-pulse" />
                      <span>O que postar hoje? (IA)</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate('/app/content/new')}
                    className="text-xs font-semibold text-primary hover:underline py-1"
                  >
                    Abrir editor completo →
                  </button>
                </div>
              )}{' '}
            </CardContent>
          </Card>

          {/* =====================================================================
              WIDGET MULTI-REDE (Instagram, TikTok, YouTube) NO MOBILE (acima do stream)
              ===================================================================== */}
          <div className="block lg:hidden">
            <FeedMetricsMultiWidget />
          </div>

          {/* =====================================================================
              FEED HEADER BAR (Filtros Avançados & Busca)
              ===================================================================== */}
          <div className="space-y-3 pt-1">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Flame className="w-5 h-5 text-primary" />
                <h2 className="hi-title text-base sm:text-lg text-foreground">
                  Feed da Comunidade
                </h2>
                <Badge className="bg-primary/10 text-primary border border-primary/20 text-[10px] font-extrabold px-2 py-0.5 uppercase">
                  AO VIVO
                </Badge>
              </div>

              {/* Status Pills (Todos, Mais curtidos, Fixados) */}
              <div className="flex items-center gap-1.5 bg-card border border-border/80 p-1 rounded-xl self-start sm:self-auto shadow-subtle max-w-full overflow-x-auto">
                {[
                  { id: 'todos', label: 'Todos', count: filterCounts.total },
                  { id: 'populares', label: 'Mais curtidos', count: filterCounts.populares },
                  { id: 'fixados', label: 'Fixados', count: filterCounts.pinned },
                ].map((filter) => (
                  <button
                    key={filter.id}
                    type="button"
                    onClick={() => setFeedFilter(filter.id as any)}
                    className={`text-xs px-3 py-1.5 rounded-lg font-semibold transition-all inline-flex items-center gap-1.5 ${
                      feedFilter === filter.id
                        ? 'bg-primary text-primary-foreground shadow-subtle'
                        : 'text-muted-foreground hover:text-foreground hover:bg-muted/70'
                    }`}
                  >
                    <span>{filter.label}</span>
                    {filter.count !== undefined && filter.count > 0 && (
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                          feedFilter === filter.id
                            ? 'bg-white/20 text-white'
                            : 'bg-muted text-muted-foreground'
                        }`}
                      >
                        {filter.count}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>

            {/* Sub-Filters: Categoria, Mídia & Busca */}
            <div className="p-3 rounded-2xl bg-card border border-border/70 space-y-2.5 shadow-subtle">
              {/* Search + Media Types */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
                {/* Search Bar */}
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    type="search"
                    aria-label="Buscar no feed"
                    placeholder="Buscar por ideia, tema, autor ou tag..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="h-9 pl-9 pr-8 text-xs rounded-xl bg-background border-border/80 focus-visible:ring-1 focus-visible:ring-primary"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5 rounded-full"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Media Type Chips */}
                <div className="flex items-center gap-1.5 self-start sm:self-auto overflow-x-auto pb-0.5">
                  <span className="text-[11px] font-semibold text-muted-foreground mr-1 hidden sm:inline">
                    Tipo:
                  </span>
                  {[
                    { id: 'todos', label: 'Todos', icon: Filter },
                    {
                      id: 'com_imagem',
                      label: `Com mídia (${filterCounts.withImage})`,
                      icon: ImageIcon,
                    },
                    {
                      id: 'somente_texto',
                      label: `Texto (${filterCounts.onlyText})`,
                      icon: FileText,
                    },
                  ].map((m) => {
                    const Icon = m.icon
                    const isActive = mediaTypeFilter === m.id
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setMediaTypeFilter(m.id as any)}
                        className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg border transition-all inline-flex items-center gap-1 shrink-0 ${
                          isActive
                            ? 'bg-primary/10 border-primary/40 text-primary font-bold'
                            : 'border-border/60 text-muted-foreground hover:text-foreground hover:bg-muted/50'
                        }`}
                      >
                        <Icon className="w-3 h-3" />
                        <span>{m.label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Category Pills Strip */}
              <div className="flex items-center gap-1.5 overflow-x-auto pt-1 pb-1 scrollbar-none scroll-smooth">
                <button
                  type="button"
                  onClick={() => setSelectedCategory('todas')}
                  className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border transition-all shrink-0 ${
                    selectedCategory === 'todas'
                      ? 'bg-primary text-primary-foreground border-primary shadow-subtle font-bold'
                      : 'border-border/70 text-muted-foreground hover:text-foreground hover:bg-muted/60'
                  }`}
                >
                  Todas categorias
                </button>
                {categories.map((c) => {
                  const isActive = selectedCategory === c.id
                  const catCount = categoryCounts[c.id] || 0
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedCategory(c.id)}
                      disabled={catCount === 0}
                      className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border transition-all shrink-0 inline-flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed ${
                        isActive
                          ? 'bg-primary text-primary-foreground border-primary shadow-sm font-bold'
                          : 'border-border/70 text-muted-foreground hover:text-foreground hover:bg-muted/60'
                      }`}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-primary" />
                      <span>{c.name}</span>
                      <span
                        className={`text-[9px] px-1 py-0 rounded-full font-bold ${
                          isActive ? 'bg-white/20' : 'bg-muted'
                        }`}
                      >
                        {catCount}
                      </span>
                    </button>
                  )
                })}
              </div>

              {/* Filtros avançados: Autor, Período e Ordenação (combináveis) */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pt-1 border-t border-border/60">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] font-semibold text-muted-foreground inline-flex items-center gap-1">
                    <User className="w-3.5 h-3.5" /> Criador:
                  </span>
                  <select
                    aria-label="Filtrar por criador"
                    value={authorFilter}
                    onChange={(e) => setAuthorFilter(e.target.value)}
                    className="h-8 rounded-lg text-[11px] font-semibold bg-background border border-border/70 px-2 text-foreground focus:outline-none focus:ring-1 focus:ring-primary max-w-[160px] truncate"
                  >
                    <option value="todos">Todos os criadores</option>
                    {authorOptions.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>

                  <span className="text-[11px] font-semibold text-muted-foreground inline-flex items-center gap-1 ml-1">
                    <Clock className="w-3.5 h-3.5" /> Período:
                  </span>
                  <select
                    aria-label="Filtrar por período"
                    value={periodFilter}
                    onChange={(e) => setPeriodFilter(e.target.value as any)}
                    className="h-8 rounded-lg text-[11px] font-semibold bg-background border border-border/70 px-2 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                  >
                    <option value="todos">Sempre</option>
                    <option value="hoje">Últimas 24h</option>
                    <option value="semana">Última semana</option>
                    <option value="mes">Últimos 30 dias</option>
                  </select>

                  <span className="text-[11px] font-semibold text-muted-foreground inline-flex items-center gap-1 ml-1">
                    <ArrowUpDown className="w-3.5 h-3.5" /> Ordenar:
                  </span>
                  <select
                    aria-label="Ordenar feed"
                    value={sortOption}
                    onChange={(e) => setSortOption(e.target.value as any)}
                    className="h-8 rounded-lg text-[11px] font-semibold bg-background border border-border/70 px-2 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                  >
                    <option value="recentes">Mais recentes</option>
                    <option value="populares">Mais curtidos</option>
                    <option value="comentados">Mais comentados</option>
                    <option value="antigos">Mais antigos</option>
                  </select>

                  <span className="text-[11px] font-semibold text-muted-foreground inline-flex items-center gap-1 ml-1">
                    Plataforma:
                  </span>
                  <select
                    aria-label="Filtrar por plataforma"
                    value={platformFilter}
                    onChange={(e) => setPlatformFilter(e.target.value)}
                    className="h-8 rounded-lg text-[11px] font-semibold bg-background border border-border/70 px-2 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                  >
                    <option value="todas">Todas as redes</option>
                    {FEED_PLATFORMS.map((p) => (
                      <option key={p.key} value={p.key}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
                  <span className="text-[11px] font-semibold text-muted-foreground whitespace-nowrap">
                    {displayedTopics.length}{' '}
                    {displayedTopics.length === 1 ? 'resultado' : 'resultados'}
                  </span>
                  {hasAdvancedFilters && (
                    <button
                      type="button"
                      onClick={() => {
                        setAuthorFilter('todos')
                        setPeriodFilter('todos')
                        setSortOption('recentes')
                        setPlatformFilter('todas')
                      }}
                      className="text-[11px] font-bold text-primary hover:text-primary/80 inline-flex items-center gap-1 py-1"
                    >
                      <X className="w-3 h-3" /> Limpar avançados
                    </button>
                  )}
                </div>
              </div>

              <FeedFavoriteFilters
                userId={user?.id || ''}
                favorites={feedFavorites}
                onFavoritesChange={setFeedFavorites}
                currentCombo={currentFeedCombo}
                activeFavoriteId={activeFavoriteId}
                onApply={applyFeedFavorite}
              />
            </div>

            {/* Barra de Seleção em Lote e Importação para Biblioteca */}
            <div className="flex items-center justify-between gap-3 p-3 bg-gradient-to-r from-primary/10 via-card to-card border border-primary/20 rounded-2xl shadow-subtle">
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleSelectAllVisible(displayedTopics)}
                  className="h-8 px-2.5 text-xs font-semibold gap-1.5 border-border/80"
                >
                  {displayedTopics.length > 0 &&
                  displayedTopics.every((t) => selectedTopicIds.includes(t.id)) ? (
                    <>
                      <CheckSquare className="w-3.5 h-3.5 text-primary" />
                      <span>Desmarcar todos</span>
                    </>
                  ) : (
                    <>
                      <Square className="w-3.5 h-3.5 text-muted-foreground" />
                      <span>Selecionar todos ({displayedTopics.length})</span>
                    </>
                  )}
                </Button>

                {selectedTopicIds.length > 0 && (
                  <Badge variant="secondary" className="text-xs font-bold px-2 py-0.5">
                    {selectedTopicIds.length} selecionado{selectedTopicIds.length > 1 ? 's' : ''}
                  </Badge>
                )}
              </div>

              <div className="flex items-center gap-2">
                {selectedTopicIds.length > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedTopicIds([])}
                    className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground"
                  >
                    Limpar
                  </Button>
                )}

                <Button
                  type="button"
                  size="sm"
                  onClick={handleImportSelectedToLibrary}
                  disabled={selectedTopicIds.length === 0 || isImportingToLibrary}
                  className="h-8 px-3.5 text-xs font-bold gap-1.5 shadow-sm bg-primary text-primary-foreground hover:bg-primary/90"
                >
                  {isImportingToLibrary ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Importando...</span>
                    </>
                  ) : (
                    <>
                      <DownloadCloud className="w-3.5 h-3.5" />
                      <span>Importar para Biblioteca</span>
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>

          {/* =====================================================================
              POSTS STREAM (Com persistência no PocketBase e engajamento)
              ===================================================================== */}
          <div className="space-y-4">
            {loadingFeed ? (
              // Skeletons de carregamento elegantes
              <div className="space-y-4">
                {[1, 2, 3].map((n) => (
                  <Card
                    key={n}
                    className="rounded-2xl border border-border/70 p-5 space-y-3.5 bg-card"
                  >
                    <div className="flex items-center gap-3">
                      <Skeleton className="w-10 h-10 rounded-full" />
                      <div className="space-y-1.5 flex-1">
                        <Skeleton className="w-32 h-4" />
                        <Skeleton className="w-20 h-3" />
                      </div>
                    </div>
                    <Skeleton className="w-3/4 h-5" />
                    <Skeleton className="w-full h-16" />
                    <div className="flex items-center gap-4 pt-2">
                      <Skeleton className="w-16 h-4" />
                      <Skeleton className="w-16 h-4" />
                      <Skeleton className="w-16 h-4" />
                    </div>
                  </Card>
                ))}
              </div>
            ) : topics.length === 0 ? (
              // Estado vazio 1: feed sem posts ainda (CTA criar o primeiro post)
              <Card className="rounded-2xl border border-dashed border-border p-8 sm:p-12 text-center bg-card/60">
                <Sparkles className="w-10 h-10 text-primary/60 mx-auto mb-3" />
                <h3 className="font-bold text-base text-foreground">
                  O feed está esperando pelo seu primeiro post
                </h3>
                <p className="text-xs text-muted-foreground max-w-sm mx-auto mt-1">
                  Seja o primeiro a compartilhar uma ideia com a comunidade de criadores do
                  MidiaViva!
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
                  <Button
                    onClick={() => setComposerOpen(true)}
                    className="rounded-xl bg-primary text-white text-xs font-semibold gap-1.5"
                  >
                    <Plus className="w-4 h-4" /> Criar primeiro post
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => setWhatToPostModalOpen(true)}
                    className="rounded-xl text-xs font-semibold gap-1.5 border-primary/30 text-primary hover:bg-primary/10"
                  >
                    <Sparkles className="w-3.5 h-3.5" /> Pedir ideia à IA
                  </Button>
                </div>
              </Card>
            ) : displayedTopics.length === 0 ? (
              // Estado vazio 2: nada encontrado com os filtros/busca atuais
              <Card className="rounded-2xl border border-dashed border-border p-8 sm:p-12 text-center bg-card/60">
                <SearchX className="w-10 h-10 text-muted-foreground/60 mx-auto mb-3" />
                <h3 className="font-bold text-base text-foreground">Nenhum post encontrado</h3>
                <p className="text-xs text-muted-foreground max-w-sm mx-auto mt-1">
                  {searchQuery.trim() ? (
                    <>
                      Nada para{' '}
                      <span className="font-semibold text-foreground">“{searchQuery.trim()}”</span>{' '}
                      com os filtros atuais. A busca ignora acentos — tente outro termo ou limpe os
                      filtros.
                    </>
                  ) : (
                    'Nenhum post corresponde às abas e filtros selecionados. Limpe os filtros para ver tudo.'
                  )}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
                  {hasActiveFilters && (
                    <Button
                      variant="outline"
                      onClick={clearAllFilters}
                      className="rounded-xl text-xs font-semibold gap-1.5 border-border"
                    >
                      <X className="w-3.5 h-3.5" /> Limpar filtros
                    </Button>
                  )}
                  <Button
                    onClick={() => setComposerOpen(true)}
                    className="rounded-xl bg-primary text-white text-xs font-semibold gap-1.5"
                  >
                    <Plus className="w-4 h-4" /> Criar post
                  </Button>
                </div>
              </Card>
            ) : (
              displayedTopics.map((topic) => {
                const authorName = topic.expand?.user?.name || 'Criador MidiaViva'
                const authorAvatar = topic.expand?.user?.avatar
                const categoryName = topic.expand?.category?.name || 'Geral'
                const isLiked = likedTopicIds.has(topic.id)
                const isCommentsOpen = openCommentsTopicId === topic.id
                const topicReplies = topicRepliesMap[topic.id] || []
                const isAuthorOrAdmin =
                  Boolean(
                    user?.id && (user.id === topic.user || user.id === topic.expand?.user?.id),
                  ) || isAdmin
                const isActive = topic.is_active !== false
                const isPinned = !!topic.is_pinned
                const isPinLoading = togglingPinId === topic.id
                const trend = getTrendBadge(
                  feedInsights.metrics[topic.id],
                  feedInsights.averageEngagement,
                )
                const isWeeklyTop = feedInsights.weeklyTopIds.includes(topic.id)

                return (
                  <Card
                    key={topic.id}
                    className={`rounded-2xl transition-all shadow-subtle overflow-hidden ${!isActive ? 'opacity-60' : ''} ${
                      isPinned
                        ? 'border-2 border-primary/40 bg-gradient-to-b from-primary/5 via-card to-card ring-1 ring-primary/20'
                        : isWeeklyTop
                          ? 'border-2 border-amber-500/40 bg-gradient-to-b from-amber-500/5 via-card to-card ring-1 ring-amber-500/20'
                          : 'border border-border/80 bg-card hover:border-primary/40'
                    }`}
                  >
                    {isPinned && (
                      <div className="bg-primary/10 border-b border-primary/20 px-4 py-1.5 flex items-center justify-between text-[11px] font-bold text-primary">
                        <span className="inline-flex items-center gap-1.5">
                          <Pin className="w-3.5 h-3.5 fill-primary/30 text-primary" />
                          Post Fixado no Topo da Comunidade
                        </span>
                        {isAuthorOrAdmin && (
                          <button
                            type="button"
                            onClick={() => handleTogglePin(topic)}
                            disabled={isPinLoading}
                            className="text-[10px] font-semibold text-primary hover:underline disabled:opacity-50"
                          >
                            {isPinLoading ? 'Atualizando...' : 'Desfixar'}
                          </button>
                        )}
                      </div>
                    )}

                    <CardContent className="p-4 sm:p-5 space-y-3.5">
                      {/* Post Header: Checkbox de seleção em lote, Author, Badge, Date + Actions Menu */}
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                          {/* Checkbox de seleção em lote */}
                          <div className="shrink-0 flex items-center">
                            <Checkbox
                              checked={selectedTopicIds.includes(topic.id)}
                              onCheckedChange={() => handleToggleSelectTopic(topic.id)}
                              aria-label={`Selecionar post ${topic.title}`}
                              className="w-4 h-4 rounded data-[state=checked]:bg-primary"
                            />
                          </div>

                          <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-xs shrink-0 border border-border/80 overflow-hidden">
                            {authorAvatar && !authorAvatar.includes('seed=') ? (
                              <img
                                src={authorAvatar}
                                alt={authorName}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span>{authorName.slice(0, 2).toUpperCase()}</span>
                            )}
                          </div>

                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-xs sm:text-sm text-foreground truncate">
                                {authorName}
                              </span>
                              <Badge
                                variant="outline"
                                className="bg-primary/10 text-primary border-primary/20 text-[10px] font-semibold px-1.5 py-0 rounded"
                              >
                                {categoryName}
                              </Badge>
                              {isPinned && (
                                <Badge
                                  variant="outline"
                                  className="bg-primary/15 text-primary border-primary/30 text-[10px] font-bold px-1.5 py-0 rounded gap-1"
                                >
                                  <Pin className="w-2.5 h-2.5" /> Fixado
                                </Badge>
                              )}
                              {!isActive && (
                                <Badge
                                  variant="outline"
                                  className="bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/30 text-[10px] font-bold px-1.5 py-0 rounded gap-1"
                                >
                                  <EyeOff className="w-2.5 h-2.5" /> Inativo
                                </Badge>
                              )}
                              {isWeeklyTop && (
                                <Badge
                                  variant="outline"
                                  className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30 text-[10px] font-bold px-1.5 py-0 rounded gap-1"
                                >
                                  <Flame className="w-2.5 h-2.5" /> Top da semana
                                </Badge>
                              )}
                              <FeedTrendBadge trend={trend} />
                            </div>
                            <span className="text-[11px] text-muted-foreground">
                              {new Date(topic.created).toLocaleDateString('pt-BR', {
                                day: '2-digit',
                                month: 'short',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                        </div>

                        {/* Top-Right: Actions menu (Fixar, Compartilhar, Ver Tópico) */}
                        <div className="flex items-center gap-1 shrink-0">
                          <Link
                            to={`/app/community/topic/${topic.id}`}
                            className="text-[11px] text-muted-foreground hover:text-primary transition-colors hidden sm:flex items-center gap-0.5 font-medium px-2 py-1 rounded-md hover:bg-muted"
                          >
                            Ver tópico <ArrowUpRight className="w-3 h-3" />
                          </Link>

                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 rounded-full text-muted-foreground hover:text-foreground"
                                aria-label="Mais ações do post"
                              >
                                <MoreVertical className="w-4 h-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-48 rounded-xl text-xs">
                              {/* Fixar/Desfixar (visível sempre para autor/admin, e se não for autor permite tentar com feedback) */}
                              <DropdownMenuItem
                                onClick={() => handleTogglePin(topic)}
                                disabled={isPinLoading}
                                className="gap-2 cursor-pointer"
                              >
                                <Pin className="w-3.5 h-3.5 text-primary" />
                                <span>{isPinned ? 'Desfixar do topo' : 'Fixar no topo'}</span>
                              </DropdownMenuItem>

                              <DropdownMenuItem
                                onClick={() => handleShareTopic(topic)}
                                className="gap-2 cursor-pointer"
                              >
                                <Share2 className="w-3.5 h-3.5 text-muted-foreground" />
                                <span>Copiar link do post</span>
                              </DropdownMenuItem>

                              <DropdownMenuItem asChild className="cursor-pointer">
                                <Link
                                  to={`/app/community/topic/${topic.id}`}
                                  className="flex items-center gap-2"
                                >
                                  <ArrowUpRight className="w-3.5 h-3.5 text-muted-foreground" />
                                  <span>Abrir página dedicada</span>
                                </Link>
                              </DropdownMenuItem>
                              {isAdmin && (
                                <>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    onClick={() => handleToggleActive(topic)}
                                    className="gap-2 cursor-pointer"
                                  >
                                    <Power className="w-3.5 h-3.5 text-muted-foreground" />
                                    <span>{isActive ? 'Desativar' : 'Ativar'}</span>
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    onClick={() => setDeleteTarget(topic)}
                                    className="gap-2 cursor-pointer text-destructive focus:text-destructive"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Excluir</span>
                                  </DropdownMenuItem>
                                </>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </div>

                      {/* Post Content */}
                      <div className="space-y-1.5 min-w-0">
                        <Link
                          to={`/app/community/topic/${topic.id}`}
                          className="block font-extrabold text-sm sm:text-base text-foreground hover:text-primary transition-colors leading-snug line-clamp-3"
                        >
                          {topic.title}
                        </Link>
                        <p className="text-xs sm:text-sm text-muted-foreground/90 leading-relaxed whitespace-pre-wrap line-clamp-6">
                          {topic.content}
                        </p>
                      </div>

                      {/* Optional Post Image (com ponto de entrada da Edição Avançada) */}
                      {topic.image_url && (
                        <CommunityTopicImage
                          src={topic.image_url}
                          alt={topic.title}
                          fixedAspect
                          editable
                          onEditedSave={(url) => {
                            setTopics((prev) =>
                              prev.map((t) => (t.id === topic.id ? { ...t, image_url: url } : t)),
                            )
                            persistTopicImage(topic.id, url)
                          }}
                          className="w-full max-h-96"
                        />
                      )}

                      {/* Engagement Bar: Curtir, Comentar, Compartilhar */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-border/60 text-xs">
                        <div className="flex items-center gap-2 sm:gap-3">
                          {/* Like Button */}
                          <button
                            type="button"
                            onClick={() => handleToggleLike(topic)}
                            disabled={likingTopicId === topic.id}
                            className={`flex items-center gap-1.5 font-semibold transition-all px-2.5 py-1 rounded-lg ${
                              isLiked
                                ? 'text-rose-500 bg-rose-500/10'
                                : 'text-muted-foreground hover:text-rose-500 hover:bg-muted/70'
                            }`}
                            title="Curtir post"
                          >
                            <Heart
                              className={`w-4 h-4 transition-transform active:scale-125 ${
                                isLiked ? 'fill-rose-500 text-rose-500' : ''
                              }`}
                            />
                            <span>{topic.likes_count || 0}</span>
                          </button>

                          {/* Comment Button */}
                          <button
                            type="button"
                            onClick={() => toggleCommentsSection(topic.id)}
                            className={`flex items-center gap-1.5 font-semibold transition-all px-2.5 py-1 rounded-lg ${
                              isCommentsOpen
                                ? 'text-primary bg-primary/10'
                                : 'text-muted-foreground hover:text-foreground hover:bg-muted/70'
                            }`}
                            title="Ver ou adicionar comentários"
                          >
                            <MessageSquare className="w-4 h-4" />
                            <span>{topic.replies_count || 0}</span>
                          </button>

                          {/* Share Button */}
                          <button
                            type="button"
                            onClick={() => handleShareTopic(topic)}
                            className="flex items-center gap-1.5 font-semibold text-muted-foreground hover:text-foreground hover:bg-muted/70 px-2.5 py-1 rounded-lg transition-colors"
                            title="Compartilhar post"
                          >
                            <Share2 className="w-4 h-4" />
                            <span className="hidden sm:inline">Compartilhar</span>
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          {isAuthorOrAdmin && (
                            <button
                              type="button"
                              onClick={() => handleTogglePin(topic)}
                              disabled={isPinLoading}
                              className={`text-[11px] font-semibold px-2 py-0.5 rounded-md transition-colors inline-flex items-center gap-1 ${
                                isPinned
                                  ? 'text-primary hover:bg-primary/10'
                                  : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                              }`}
                              title={isPinned ? 'Desfixar post' : 'Fixar no topo'}
                            >
                              <Pin className="w-3 h-3" />
                              <span className="hidden md:inline">
                                {isPinned ? 'Fixado' : 'Fixar'}
                              </span>
                            </button>
                          )}
                          <span className="text-[11px] text-muted-foreground">
                            {topic.views_count || 1} visualizações
                          </span>
                        </div>
                      </div>

                      {/* =======================================================
                          THREADED COMMENTS: Perfeito alinhamento visual
                          ======================================================= */}
                      {isCommentsOpen && (
                        <div className="pt-3 border-t border-border/60 animate-in fade-in duration-150">
                          <ReplyTree
                            replies={topicReplies}
                            currentUserId={user?.id}
                            isAdmin={isAdmin}
                            sortMode={replySortMode}
                            onSortModeChange={setReplySortMode}
                            onReplyTo={setReplyTarget}
                            replyTarget={replyTarget}
                            onSubmitReply={(content, target) =>
                              handleSendReply(topic.id, content, target)
                            }
                            submittingReply={isSubmittingReply}
                            onDeleteReply={handleDeleteReply}
                            deletingReplyId={deletingReplyId}
                            onEditReply={(r) => setEditingReplyId(r.id)}
                            editingReplyId={editingReplyId}
                            onSaveEditedReply={handleSaveEditedReply}
                            onCancelEdit={() => setEditingReplyId(null)}
                            onImageReply={(r) => {
                              setReplyMediaTarget(r)
                              setReplyMediaOpen(true)
                            }}
                            loading={loadingReplies}
                            mentionUsers={mentionUsers}
                          />
                        </div>
                      )}
                    </CardContent>
                  </Card>
                )
              })
            )}

            {/* Paginação do feed: carrega a próxima página do servidor (merge por id, sem duplicar) */}
            {!loadingFeed && !feedExhausted && !searchQuery && displayedTopics.length > 0 && (
              <div className="flex justify-center pt-2 pb-4">
                <Button
                  onClick={loadMoreFeed}
                  disabled={loadingMoreFeed}
                  variant="outline"
                  className="rounded-xl text-xs font-semibold border-border/80 hover:border-primary/40 hover:text-primary gap-1.5 px-6"
                >
                  {loadingMoreFeed ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Carregando...
                    </>
                  ) : (
                    <>
                      <ChevronDown className="w-3.5 h-3.5" />
                      Carregar mais posts
                    </>
                  )}
                </Button>
              </div>
            )}
          </div>

          {/* =======================================================================
              SECTION: "Suas Últimas Criações"
              ======================================================================= */}
          <div className="space-y-3.5 pt-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base sm:text-lg font-bold text-foreground tracking-tight">
                Suas Últimas Criações
              </h2>
              <button
                onClick={() => navigate('/app/library')}
                className="text-xs font-semibold text-muted-foreground hover:text-primary transition-colors flex items-center gap-1 group"
              >
                Ver biblioteca
                <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
              </button>
            </div>

            {/* Creations Carousel */}
            <div className="relative">
              <div
                ref={creationsCarouselRef}
                className="flex items-stretch gap-4 overflow-x-auto pb-2 scrollbar-none scroll-smooth"
              >
                {creations.map((creation) => (
                  <Card
                    key={creation.id}
                    onClick={() => navigate('/app/library')}
                    className="w-72 sm:w-80 shrink-0 rounded-2xl overflow-hidden border border-border/80 bg-card hover:shadow-lg hover:border-primary/40 transition-all cursor-pointer group flex flex-col"
                  >
                    <div className="relative aspect-[4/3] bg-muted overflow-hidden">
                      <img
                        src={creation.image}
                        alt={creation.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />

                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent pointer-events-none" />

                      <div className="absolute top-3 right-3">
                        <span className="inline-flex items-center gap-1 bg-white/95 text-slate-900 text-[10px] font-bold px-2 py-0.5 rounded-md shadow-subtle uppercase tracking-wider backdrop-blur-sm">
                          {creation.isVideo && <Film className="w-3 h-3 text-slate-900" />}
                          {creation.type}
                        </span>
                      </div>

                      <div className="absolute bottom-3 left-3 flex items-center gap-2">
                        <span className="bg-black/75 backdrop-blur-md text-white text-[10px] px-2 py-0.5 rounded-md font-mono font-medium">
                          {creation.ratio}
                        </span>
                        {creation.badgeUser && (
                          <span className="w-5 h-5 rounded-full bg-white/90 text-slate-900 text-[10px] font-bold flex items-center justify-center shadow-subtle">
                            {creation.badgeUser}
                          </span>
                        )}
                      </div>

                      {creation.isVideo && (
                        <div className="absolute inset-0 flex items-center justify-center">
                          <div className="w-12 h-12 rounded-full bg-black/60 backdrop-blur-md text-white flex items-center justify-center group-hover:scale-110 group-hover:bg-primary transition-all">
                            <Play className="w-5 h-5 fill-white ml-0.5" />
                          </div>
                        </div>
                      )}
                    </div>

                    <CardContent className="p-4 flex-1 flex flex-col justify-between space-y-2">
                      <div>
                        <h4 className="font-bold text-sm text-foreground line-clamp-1 group-hover:text-primary transition-colors">
                          {creation.title}
                        </h4>
                        <p className="text-xs text-muted-foreground line-clamp-2 mt-1">
                          {creation.subtext}
                        </p>
                      </div>
                      <div className="pt-2 border-t border-border/50 flex items-center justify-between text-[11px] text-muted-foreground">
                        <span>{creation.date}</span>
                        <span className="text-primary font-semibold group-hover:underline inline-flex items-center gap-0.5">
                          Abrir <ArrowUpRight className="w-3 h-3" />
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          </div>

          {/* =======================================================================
              SECTION: "Sugestões para Você"
              ======================================================================= */}
          <div className="space-y-3.5 pt-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-primary" />
                <h2 className="text-base sm:text-lg font-bold text-foreground tracking-tight">
                  Sugestões para Você
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setWhatToPostModalOpen(true)}
                  className="text-xs font-bold h-7 rounded-xl border-primary/30 bg-primary/10 text-primary hover:bg-primary/20 gap-1.5"
                >
                  <Sparkles className="w-3 h-3 text-primary" />
                  O que postar hoje?
                </Button>
                <button
                  onClick={() => navigate('/app/discover')}
                  className="text-xs font-semibold text-muted-foreground hover:text-primary transition-colors"
                >
                  Ver todas
                </button>
              </div>
            </div>

            <Card className="rounded-2xl border border-border/80 bg-card overflow-hidden shadow-subtle hover:shadow-md transition-shadow">
              <CardContent className="p-5 space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 font-semibold text-xs gap-1">
                    🔥 trends
                  </Badge>
                  <Badge className="bg-primary/15 text-primary border border-primary/30 font-semibold text-xs gap-1">
                    <Zap className="w-3 h-3" /> +60 XP ALTA
                  </Badge>
                  <Badge variant="outline" className="text-xs font-medium text-muted-foreground">
                    carrossel
                  </Badge>
                  <Badge variant="outline" className="text-xs font-medium text-muted-foreground">
                    Instagram
                  </Badge>
                </div>

                <div>
                  <h3 className="text-base sm:text-lg font-bold text-foreground tracking-tight">
                    IA e o Futuro da Sua Carreira: Prepare-se Agora!
                  </h3>
                  <p className="text-xs sm:text-sm text-muted-foreground mt-1.5 leading-relaxed">
                    Apresente as 5 principais habilidades que profissionais precisam desenvolver
                    para se manter relevantes no mercado pós-IA. Formato perfeito para salvar e
                    compartilhar.
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-muted/60 border border-border/70 text-xs space-y-1">
                  <p className="font-semibold text-foreground flex items-center gap-1.5">
                    💡 Dica do SOCI: Use slides visuais e diretos
                  </p>
                  <p className="text-muted-foreground leading-relaxed">
                    Estruture o primeiro slide com uma pergunta instigante (&ldquo;Sua profissão vai
                    sumir?&rdquo;) e finalize com um convite para reflexão nos comentários.
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-primary/10 border border-primary/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-primary animate-ping" />
                    <span className="text-xs font-bold text-primary">
                      Poste nas próximas 24h e ganhe XP em dobro!
                    </span>
                  </div>

                  <Button
                    size="sm"
                    onClick={() => navigate('/app/content/new')}
                    className="bg-primary hover:bg-primary/90 text-white font-semibold text-xs rounded-xl h-8 px-4 aggressive-button self-start sm:self-auto"
                  >
                    Gerar Post
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* =======================================================================
              SECTION: "Aprenda com a Academy"
              ======================================================================= */}
          <div className="space-y-3.5 pt-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <GraduationCap className="w-5 h-5 text-primary" />
                <h2 className="text-base sm:text-lg font-bold text-foreground tracking-tight">
                  Aprenda com a Academy
                </h2>
              </div>
              <button
                onClick={() => navigate('/app/community')}
                className="text-xs font-semibold text-muted-foreground hover:text-primary transition-colors"
              >
                Ver todas as aulas
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Card
                onClick={() => navigate('/app/community')}
                className="rounded-2xl border border-border/70 bg-card p-4 sm:p-5 hover:shadow-md hover:border-primary/40 transition-all cursor-pointer group space-y-3"
              >
                <div className="flex items-center justify-between">
                  <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 text-[11px] font-semibold">
                    Para Iniciantes
                  </Badge>
                  <span className="text-xs text-muted-foreground">12 min</span>
                </div>
                <div>
                  <h4 className="font-bold text-sm text-foreground group-hover:text-primary transition-colors">
                    Conteúdo Inteligente, do Planejamento à Execução
                  </h4>
                  <p className="text-xs text-muted-foreground mt-1 line-clamp-2 leading-relaxed">
                    Aprenda a mapear pilares editoriais, estruturar matriz de conteúdo e alimentar
                    sua IA para gerar posts altamente alinhados.
                  </p>
                </div>
                <div className="pt-2 flex items-center justify-between text-xs text-primary font-semibold">
                  <span className="inline-flex items-center gap-1 group-hover:underline">
                    Assistir aula{' '}
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                  </span>
                </div>
              </Card>

              <Card
                onClick={() => navigate('/app/community')}
                className="rounded-2xl border border-border/70 bg-card p-4 sm:p-5 hover:shadow-md hover:border-primary/40 transition-all cursor-pointer group space-y-3"
              >
                <div className="flex items-center gap-2">
                  <Badge className="bg-blue-500/15 text-blue-700 dark:text-blue-400 border border-blue-500/30 text-[11px] font-semibold">
                    Local
                  </Badge>
                  <Badge className="bg-primary/15 text-primary border border-primary/30 text-[11px] font-semibold">
                    Exclusivo
                  </Badge>
                  <span className="text-xs text-muted-foreground ml-auto">18 min</span>
                </div>
                <div>
                  <h4 className="font-bold text-sm text-foreground group-hover:text-primary transition-colors">
                    Marketing Local na Prática
                  </h4>
                  <p className="text-xs text-muted-foreground mt-1 line-clamp-2 leading-relaxed">
                    Estratégias geo-localizadas para atrair clientes de alta renda da sua região sem
                    gastar fortuna em tráfego pago.
                  </p>
                </div>
                <div className="pt-2 flex items-center justify-between text-xs text-primary font-semibold">
                  <span className="inline-flex items-center gap-1 group-hover:underline">
                    Assistir aula{' '}
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                  </span>
                </div>
              </Card>
            </div>
          </div>
        </div>

        {/* =======================================================================
            RIGHT COLUMN (4 cols): Multi-Widget (Instagram, TikTok, YouTube), Ranking, Comunidade Links, etc.
            ======================================================================= */}
        <div className="lg:col-span-4 space-y-4">
          {/* Widget Multi-Rede no Desktop (Instagram, TikTok, YouTube com tabs e atualização em tempo real) */}
          <div className="hidden lg:block">
            <FeedMetricsMultiWidget />
          </div>

          {/* 1. Ranking de Setembro Card */}
          <Card className="rounded-2xl border border-border/70 bg-card shadow-subtle overflow-hidden">
            <CardContent className="p-4">
              <div
                onClick={() => setRankingExpanded(!rankingExpanded)}
                className="flex items-center justify-between cursor-pointer select-none"
              >
                <div className="flex items-center gap-2.5">
                  <Trophy className="w-4 h-4 text-amber-500" />
                  <span className="text-xs sm:text-sm font-bold text-foreground">
                    Ranking de Criadores
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold text-muted-foreground bg-muted px-2 py-0.5 rounded-md">
                    1400 créd
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-muted-foreground transition-transform duration-200 ${
                      rankingExpanded ? 'rotate-180' : ''
                    }`}
                  />
                </div>
              </div>

              {rankingExpanded && (
                <div className="mt-3 pt-3 border-t border-border/60 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">Sua posição:</span>
                    <span className="font-bold text-foreground">#4 no ranking</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">Prêmio Top 3:</span>
                    <span className="font-bold text-primary">+1.400 créditos IA</span>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setRankingModalOpen(true)}
                    className="w-full text-xs h-8 rounded-xl border-border/70 mt-1"
                  >
                    Ver classificação completa
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          {/* 2. Atalho para Central Operacional (Visão Geral) */}
          <Card className="rounded-2xl border border-border/70 bg-card shadow-subtle">
            <CardContent className="p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-primary" />
                  <h3 className="font-bold text-sm text-foreground">Central Operacional</h3>
                </div>
                <Link
                  to="/app/visao-geral"
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  Abrir →
                </Link>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Acompanhe o status das suas marcas, agendamentos dos próximos 7 dias e métricas
                consolidadas.
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate('/app/visao-geral')}
                className="w-full rounded-xl text-xs font-semibold h-8 border-border"
              >
                Ir para Visão Geral
              </Button>
            </CardContent>
          </Card>

          {/* 3. Comunidade Top Highlights */}
          <Card className="rounded-2xl border border-border/70 bg-card shadow-sm">
            <CardContent className="p-4 space-y-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-primary" />
                  <h3 className="font-bold text-sm text-foreground">Destaques da Comunidade</h3>
                </div>
                <Link
                  to="/app/community"
                  className="text-xs font-semibold text-primary hover:underline flex items-center gap-0.5"
                >
                  Fórum →
                </Link>
              </div>

              <div className="space-y-3">
                <div
                  onClick={() => navigate('/app/community')}
                  className="space-y-1.5 cursor-pointer group"
                >
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400 bg-blue-500/15 px-2 py-0.5 rounded-full">
                      Novidades
                    </span>
                  </div>
                  <p className="text-xs font-medium text-foreground group-hover:text-primary transition-colors line-clamp-2">
                    🏆 A BestContent foi indicada ao Startup Awards
                  </p>
                </div>

                <div
                  onClick={() => navigate('/app/community')}
                  className="space-y-1.5 cursor-pointer group pt-2 border-t border-border/50"
                >
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400 bg-blue-500/15 px-2 py-0.5 rounded-full">
                      Novidades
                    </span>
                  </div>
                  <p className="text-xs font-medium text-foreground group-hover:text-primary transition-colors line-clamp-2">
                    📅 O agendamento e a publicação no Facebook estão de volta!
                  </p>
                </div>

                <div
                  onClick={() => navigate('/app/community')}
                  className="space-y-1.5 cursor-pointer group pt-2 border-t border-border/50"
                >
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400 bg-blue-500/15 px-2 py-0.5 rounded-full">
                      Novidades
                    </span>
                  </div>
                  <p className="text-xs font-medium text-foreground group-hover:text-primary transition-colors line-clamp-2">
                    Novidade no Programa de Indicação: 500 créditos por cada indicação! 🎉
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* 4. Button Destaque "Ganhe 500 Créditos" */}
          <Button
            onClick={() => {
              if (navigator.clipboard) {
                navigator.clipboard.writeText(window.location.origin)
                toast({
                  title: 'Link copiado!',
                  description: 'Compartilhe com amigos e ganhe 500 créditos por cada cadastro.',
                })
              }
            }}
            className="w-full h-12 rounded-2xl bg-muted/70 hover:bg-muted text-foreground border border-border/80 font-bold text-sm gap-2 shadow-subtle group transition-all"
          >
            <Gift className="w-4 h-4 text-primary group-hover:scale-110 transition-transform" />
            <span>Ganhe 500 Créditos</span>
          </Button>

          {/* 5. Card "Próximas Datas" */}
          <Card className="rounded-2xl border border-border/70 bg-card shadow-sm">
            <CardContent className="p-5 space-y-3 text-center">
              <div className="flex items-center justify-start gap-2 text-left">
                <Calendar className="w-4 h-4 text-muted-foreground" />
                <div>
                  <h3 className="font-bold text-sm text-foreground">Próximas Datas</h3>
                  <p className="text-[11px] text-muted-foreground">
                    Não perca nenhuma oportunidade
                  </p>
                </div>
              </div>

              <div className="py-6 px-2 space-y-2">
                <p className="text-xs text-muted-foreground">
                  Nenhuma data comemorativa cadastrada para hoje
                </p>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => navigate('/app/calendar')}
                  className="text-xs text-primary h-7"
                >
                  Explorar calendário editorial →
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* 6. Card "DICA RÁPIDA" */}
          <Card className="rounded-2xl border border-border/70 bg-card shadow-sm">
            <CardContent className="p-4 sm:p-5 space-y-2">
              <div className="flex items-center gap-2">
                <Lightbulb className="w-4 h-4 text-amber-500" />
                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  DICA RÁPIDA
                </span>
              </div>
              <p className="text-xs sm:text-sm font-medium text-foreground leading-relaxed">
                Mostre bastidores: autenticidade e posts da comunidade geram 3x mais retenção do que
                posts comerciais.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* =========================================================================
          FOOTER REFINADO v0.0.110
          ========================================================================= */}
      <div className="pt-8 border-t border-border/60 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted-foreground">
        <p className="text-center sm:text-left">
          MidiaViva — Powered by{' '}
          <span className="font-semibold text-foreground">BestContent AI</span> · v0.0.110
        </p>
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/app/community')}
            className="hover:text-primary transition-colors"
          >
            Novidades
          </button>
          <span>&middot;</span>
          <Link to="/app/settings" className="hover:text-primary transition-colors">
            Termos
          </Link>
          <span>&middot;</span>
          <Link to="/app/settings" className="hover:text-primary transition-colors">
            Privacidade
          </Link>
        </div>
      </div>

      {/* =========================================================================
          MODALS: Ranking, Help, Feedback, Missions
          ========================================================================= */}
      <TopRankingModal open={rankingModalOpen} onOpenChange={setRankingModalOpen} />

      {/* Help Modal */}
      <Dialog open={helpOpen} onOpenChange={setHelpOpen}>
        <DialogContent className="rounded-2xl max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <HelpCircle className="w-5 h-5 text-primary" />
              Central de Ajuda
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-xs text-muted-foreground py-2 leading-relaxed">
            <p>
              O MidiaViva ajuda você a planejar, criar e publicar conteúdos profissionais com
              inteligência artificial para suas redes sociais.
            </p>
            <div className="p-3 bg-muted/60 rounded-xl space-y-1.5">
              <p className="font-bold text-foreground">Atalhos rápidos:</p>
              <ul className="list-disc pl-4 space-y-1">
                <li>
                  <strong className="text-foreground">Feed:</strong> veja os posts da comunidade,
                  compartilhe ideias e interaja.
                </li>
                <li>
                  <strong className="text-foreground">Visão Geral:</strong> acompanhe a central
                  operacional de marcas e agendamentos.
                </li>
                <li>
                  <strong className="text-foreground">Criar Post:</strong> use o botão roxo para
                  abrir o gerador guiado de IA.
                </li>
              </ul>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Feedback Modal */}
      <Dialog open={feedbackOpen} onOpenChange={setFeedbackOpen}>
        <DialogContent className="rounded-2xl max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <MessageSquare className="w-5 h-5 text-primary" />
              Envie seu feedback
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <p className="text-xs text-muted-foreground leading-relaxed">
              Tem alguma sugestão de melhoria ou nova funcionalidade? Compartilhe com a nossa equipe
              de produto.
            </p>
            <textarea
              rows={4}
              placeholder="Descreva o que você gostaria de ver no MidiaViva..."
              className="w-full text-xs p-3 rounded-xl border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary"
            />
            <Button
              size="sm"
              onClick={() => {
                setFeedbackOpen(false)
                toast({
                  title: 'Feedback recebido!',
                  description: 'Obrigado por ajudar a tornar o MidiaViva ainda melhor.',
                })
              }}
              className="w-full bg-primary text-white rounded-xl text-xs font-semibold"
            >
              Enviar Feedback
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Missions Quick View Modal */}
      <Dialog open={missionsModalOpen} onOpenChange={setMissionsModalOpen}>
        <DialogContent className="rounded-2xl max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <Target className="w-5 h-5 text-primary" />
              Suas Missões da Semana (0/8)
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <p className="text-xs text-muted-foreground">
              Complete os desafios editoriais para ganhar XP e subir de nível no ranking.
            </p>
            <div className="space-y-2">
              {[
                { title: 'Publicar no Feed da Comunidade', xp: '+50 XP', link: '/app/feed' },
                { title: 'Criar 3 posts esta semana', xp: '+50 XP', link: '/app/content/new' },
                { title: 'Agendar 1 post no calendário', xp: '+30 XP', link: '/app/calendar' },
                { title: 'Explorar 2 sugestões de IA', xp: '+20 XP', link: '/app/discover' },
                { title: 'Conectar ou revisar marca', xp: '+40 XP', link: '/app/brands' },
                { title: 'Assistir a 1 aula na Academy', xp: '+60 XP', link: '/app/community' },
                {
                  title: 'Comentar em 1 tópico da comunidade',
                  xp: '+25 XP',
                  link: '/app/community',
                },
                { title: 'Gerar 1 flyer promocional', xp: '+45 XP', link: '/app/criar/flyers' },
              ].map((m, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-muted/50 border border-border/60 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <div className="w-5 h-5 rounded-full border border-border flex items-center justify-center text-[10px] text-muted-foreground">
                      {i + 1}
                    </div>
                    <span className="font-medium text-foreground">{m.title}</span>
                  </div>
                  <span className="text-[10px] font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                    {m.xp}
                  </span>
                </div>
              ))}
            </div>
            <Button
              size="sm"
              onClick={() => {
                setMissionsModalOpen(false)
                setComposerOpen(true)
              }}
              className="w-full bg-primary text-white rounded-xl text-xs font-semibold mt-2"
            >
              Publicar no Feed
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Modal O Que Postar Hoje? com IA avançada, ganchos A/B, diretrizes de vídeo e os 4 blocos High Impact */}
      <WhatToPostTodayModal
        open={whatToPostModalOpen}
        onOpenChange={setWhatToPostModalOpen}
        brand={activeBrand}
      />

      {/* =====================================================================
         AlertDialog: confirmação de exclusão de post (admin)
         ===================================================================== */}
      <AlertDialog
        open={!!deleteTarget}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
      >
        <AlertDialogContent className="rounded-2xl max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-base font-bold">
              <Trash2 className="w-5 h-5 text-destructive" />
              Excluir post definitivamente?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs leading-relaxed">
              {deleteTarget
                ? `"${deleteTarget.title || 'Sem título'}" será removido do feed para todos os membros. Esta ação não pode ser desfeita.`
                : ''}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl text-xs font-semibold">
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={isDeleting}
              onClick={(e) => {
                e.preventDefault()
                handleConfirmDelete()
              }}
              className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90 text-xs font-bold"
            >
              {isDeleting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Excluindo...
                </>
              ) : (
                'Excluir'
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* =====================================================================
         Dialog: Importar Post (.md/.txt ou texto colado)
         ===================================================================== */}
      <Dialog
        open={importDialogOpen}
        onOpenChange={(open) => {
          setImportDialogOpen(open)
          if (!open) {
            setImportText('')
            setImportFileName(null)
          }
        }}
      >
        <DialogContent className="rounded-2xl max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <Upload className="w-5 h-5 text-primary" />
              Importar post para o feed
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <p className="text-xs text-muted-foreground leading-relaxed">
              Cole o texto ou carregue um arquivo <strong className="text-foreground">
                .md
              </strong>{' '}
              ou <strong className="text-foreground">.txt</strong>. O título é derivado da primeira
              linha do conteúdo.
            </p>

            <input
              ref={fileImportRef}
              type="file"
              accept=".md,.markdown,.txt,text/markdown,text/plain"
              className="hidden"
              onChange={(e) => {
                handleImportFile(e.target.files?.[0])
                e.target.value = ''
              }}
            />

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fileImportRef.current?.click()}
              className="w-full h-9 rounded-xl text-xs font-semibold gap-2 border-border"
            >
              <Paperclip className="w-3.5 h-3.5 text-primary" />
              {importFileName
                ? `Arquivo carregado: ${importFileName}`
                : 'Carregar arquivo .md/.txt'}
            </Button>

            <div>
              <label className="text-[11px] font-semibold text-muted-foreground block mb-1">
                Conteúdo do post
              </label>
              <Textarea
                placeholder="Cole aqui o texto do post (markdown suportado)..."
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                rows={8}
                className="text-xs rounded-xl resize-none bg-background border-border"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground block mb-1">
                  Categoria
                </label>
                <select
                  value={importCategory || categories[0]?.id || ''}
                  onChange={(e) => setImportCategory(e.target.value)}
                  className="w-full h-9 rounded-xl text-xs bg-background border border-border px-3 font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground block mb-1">
                  Rede do conteúdo (para os alertas)
                </label>
                <select
                  value={importNetwork}
                  onChange={(e) => setImportNetwork(e.target.value)}
                  className="w-full h-9 rounded-xl text-xs bg-background border border-border px-3 font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                >
                  <option value="">Detectar automaticamente</option>
                  {COMPOSER_NETWORKS.map((n) => (
                    <option key={n.value} value={n.value}>
                      {n.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setImportDialogOpen(false)}
                className="text-xs h-8 text-muted-foreground hover:text-foreground"
              >
                Cancelar
              </Button>
              <Button
                type="button"
                onClick={handleImportPublish}
                disabled={isImporting || !importText.trim()}
                className="rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold gap-1.5 h-9 px-4"
              >
                {isImporting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Publicando...
                  </>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" /> Publicar
                  </>
                )}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Edição Avançada da imagem do composer (mesmo motor do /app/editor) */}
      <EditorAdvancedMediaDialog
        open={composerAdvOpen}
        onOpenChange={setComposerAdvOpen}
        mediaUrl={composerImage}
        title="Imagem do post"
        onSave={(url) => setComposerImage(url)}
      />

      {/* Edição Avançada da mídia de um comentário (ReplyTree) */}
      <EditorAdvancedMediaDialog
        open={replyMediaOpen}
        onOpenChange={(o) => {
          setReplyMediaOpen(o)
          if (!o) setReplyMediaTarget(null)
        }}
        mediaUrl={replyMediaTarget?.image_url}
        title="Imagem do comentário"
        onSave={(url) => {
          if (replyMediaTarget) handleSaveReplyMedia(replyMediaTarget, url)
        }}
      />

      {/* Rodapé de marca (mesmo padrão do /app/criar) */}
      <div className="pt-2 pb-4 flex flex-col items-center gap-1 text-center">
        <span className="text-[11px] text-muted-foreground">
          MidiaViva.ai · Powered by{' '}
          <span className="font-bold text-foreground/80">BestContent AI</span>
        </span>
      </div>
    </div>
  )
}
