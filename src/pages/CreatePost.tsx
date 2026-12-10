import { useState, useMemo, useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  Sparkles,
  Calendar,
  Save,
  Upload,
  Loader2,
  Share2,
  Hash,
  FileText,
  Layout,
  X,
  Palette,
  CheckCircle2,
  Instagram,
  Facebook,
  Linkedin,
  Video,
  Youtube,
  Twitter,
  MessageCircle,
  ExternalLink,
  ChevronRight,
  Eye,
  Send,
  Layers,
  ArrowRight,
  RotateCcw,
  Users,
  Bookmark,
  Clock,
  Wand2,
  History,
} from 'lucide-react'
import { useSocial } from '@/context/SocialContext'
import { useAuth } from '@/context/AuthContext'
import { createScheduledPost } from '@/services/scheduled_posts'
import { createPublicationSchedule } from '@/services/publication-schedules'
import { updatePost, assignPostReviewer, setPostReviewStatus } from '@/services/posts'
import { getCampaign } from '@/services/campaigns'
import {
  generateCaption,
  generateHashtags,
  improveText,
  HighPerformanceCaptionResult,
  HookVariationItem,
} from '@/services/ai'
import { AI_VOICE_TONES } from '@/services/voice-tones'
import { sharePost } from '@/lib/share'
import { NetworkHashtagGenerator } from '@/components/NetworkHashtagGenerator'
import { PostSeoWidget } from '@/components/seo/PostSeoWidget'
import { useLabsFeatures } from '@/hooks/use-labs-features'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { AIAssistantModal } from '@/components/AIAssistantModal'
import { StudioAgentPanel } from '@/components/StudioAgentPanel'
import { TemplateSelector } from '@/components/TemplateSelector'
import { WhatToPostTodayModal } from '@/components/analytics/WhatToPostTodayModal'
import { SavedDraftsDrawer, type SavedDraftItem } from '@/components/SavedDraftsDrawer'
import AiPostSuggestionsWidget from '@/components/guided/AiPostSuggestionsWidget'
import { RichTextEditor } from '@/components/RichTextEditor'
import { SaveAsTemplateModal } from '@/components/SaveAsTemplateModal'
import { PostCollaborationModal } from '@/components/PostCollaborationModal'
import { AiImagePanel } from '@/components/create/AiImagePanel'
import AiImageHistoryDialog from '@/components/create/AiImageHistoryDialog'
import { EditTemplatesDialog } from '@/components/create/EditTemplatesDialog'
import { ConnectedPublishBlock } from '@/components/create/ConnectedPublishBlock'
import { useEditorPresence } from '@/hooks/use-editor-presence'
import { getTemplate, type PostTemplate, type TodayPostIdea } from '@/services/post-templates'
import { getPost } from '@/services/posts'
import { toast } from '@/hooks/use-toast'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { cn } from '@/lib/utils'

interface PlatformMeta {
  key: string
  label: string
  icon: any
  networkKey: string
  aspectRatio: string
  dimensions: string
  badgeClass: string
}

const PLATFORMS_META: PlatformMeta[] = [
  {
    key: 'Instagram',
    label: 'Instagram',
    icon: Instagram,
    networkKey: 'instagram',
    aspectRatio: '4:5',
    dimensions: '1080x1350',
    badgeClass: 'text-pink-600 bg-pink-500/10 border-pink-500/20',
  },
  {
    key: 'Facebook',
    label: 'Facebook',
    icon: Facebook,
    networkKey: 'facebook',
    aspectRatio: '1:1',
    dimensions: '1080x1080',
    badgeClass: 'text-blue-600 bg-blue-600/10 border-blue-600/20',
  },
  {
    key: 'LinkedIn',
    label: 'LinkedIn',
    icon: Linkedin,
    networkKey: 'linkedin',
    aspectRatio: '4:5',
    dimensions: '1080x1350',
    badgeClass: 'text-sky-600 bg-sky-600/10 border-sky-600/20',
  },
  {
    key: 'TikTok',
    label: 'TikTok',
    icon: Video,
    networkKey: 'tiktok',
    aspectRatio: '9:16',
    dimensions: '1080x1920',
    badgeClass: 'text-cyan-500 bg-cyan-500/10 border-cyan-500/20',
  },
  {
    key: 'YouTube',
    label: 'YouTube',
    icon: Youtube,
    networkKey: 'youtube',
    aspectRatio: '16:9',
    dimensions: '1280x720',
    badgeClass: 'text-red-600 bg-red-600/10 border-red-600/20',
  },
  {
    key: 'Twitter/X',
    label: 'Twitter / X',
    icon: Twitter,
    networkKey: 'twitter',
    aspectRatio: '16:9',
    dimensions: '1200x675',
    badgeClass: 'text-slate-700 dark:text-slate-300 bg-slate-500/10 border-slate-500/20',
  },
  {
    key: 'Pinterest',
    label: 'Pinterest (Pin 2:3)',
    icon: Layers,
    networkKey: 'pinterest',
    aspectRatio: '2:3',
    dimensions: '1000x1500',
    badgeClass: 'text-rose-600 bg-rose-500/10 border-rose-500/20',
  },
  {
    key: 'WhatsApp',
    label: 'WhatsApp Status / Canal',
    icon: Layers,
    networkKey: 'whatsapp',
    aspectRatio: '9:16',
    dimensions: '1080x1920',
    badgeClass: 'text-emerald-600 bg-emerald-500/10 border-emerald-500/20',
  },
]

export default function CreatePost() {
  const { brands, addPost } = useSocial()
  const { user } = useAuth()
  const { isEnabled: isLabEnabled } = useLabsFeatures()
  const navigate = useNavigate()
  const location = useLocation()

  const urlParams = new URLSearchParams(location.search)
  const urlPrompt = urlParams.get('prompt') || urlParams.get('idea') || ''

  const initialCaption = location.state?.caption || urlPrompt || ''
  const initialBrandId = location.state?.brandId || brands[0]?.id || ''
  const initialTemplate = (location.state?.template as PostTemplate) || null

  const [brandId, setBrandId] = useState(initialBrandId)
  const [platform, setPlatform] = useState('Instagram')
  const [content, setContent] = useState(urlPrompt)
  const [caption, setCaption] = useState(initialCaption)
  const [scheduledDate, setScheduledDate] = useState(
    new Date(Date.now() + 86400000).toISOString().slice(0, 16),
  )
  const [media, setMedia] = useState<File | null>(null)
  const [mediaPreviewUrl, setMediaPreviewUrl] = useState<string | null>(
    (location.state?.mediaUrl as string) || null,
  )
  const [aiLoading, setAiLoading] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [aiModalOpen, setAiModalOpen] = useState(false)
  const [studioOpen, setStudioOpen] = useState(false)
  const [publishedPostId, setPublishedPostId] = useState<string | null>(null)
  const [templateOpen, setTemplateOpen] = useState(false)
  const [whatToPostOpen, setWhatToPostOpen] = useState(false)
  const [saveTemplateOpen, setSaveTemplateOpen] = useState(false)
  const [aiImagePanelOpen, setAiImagePanelOpen] = useState(false)
  const [aiHistoryOpen, setAiHistoryOpen] = useState(false)
  const [editTemplatesOpen, setEditTemplatesOpen] = useState(false)
  const [collaborationOpen, setCollaborationOpen] = useState(false)
  const [assignedReviewerId, setAssignedReviewerId] = useState<string>('')
  const [assignedReviewerName, setAssignedReviewerName] = useState<string>('')
  const [scheduleSuccessModal, setScheduleSuccessModal] = useState<{
    date: string
    network: string
  } | null>(null)
  const [selectedTemplate, setSelectedTemplate] = useState<PostTemplate | null>(initialTemplate)
  const [selectedTone, setSelectedTone] = useState<string>('profissional')
  const [savedDraftsOpen, setSavedDraftsOpen] = useState(false)
  const [currentDraftId, setCurrentDraftId] = useState<string | null>(
    (location.state?.draftId as string) || null,
  )
  const [hookVariations, setHookVariations] = useState<HookVariationItem[]>([])
  const [captionVariations, setCaptionVariations] = useState<
    Array<{ title: string; text: string; cta?: string }>
  >([])
  const [suggestionLoading, setSuggestionLoading] = useState(false)
  const [selectedObjective, setSelectedObjective] = useState<string>('engajamento')
  const [captionScores, setCaptionScores] = useState<{
    seo?: number
    hook?: number
    readability?: number
    toneApplied?: string
    recommendedChars?: number
    isOfficial?: boolean
    dataSource?: 'Dados Oficiais' | 'Estimativa Calibrada'
  } | null>(null)
  // Geração automática de legenda (contexto de ideia ou tema digitado)
  const [autoCaptionState, setAutoCaptionState] = useState<'idle' | 'queued' | 'running' | 'done'>(
    'idle',
  )
  const [autoCaptionTopic, setAutoCaptionTopic] = useState('')
  const autoCaptionTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const autoCaptionRanRef = useRef(false)
  const aiActionRef = useRef<(type: string, overridePlatform?: string) => Promise<void>>(
    async () => {},
  )
  const aiLoadingRef = useRef<string | null>(null)
  // Validação inline
  const [touchedFields, setTouchedFields] = useState<Record<string, boolean>>({})

  // Presença em tempo real (editor_presence, migration 0205): heartbeat do
  // usuário logado + lista de outros presentes no mesmo rascunho aberto.
  const presencePeers = useEditorPresence({ contentId: currentDraftId || '' })

  // ============================================================
  // GERAÇÃO AUTOMÁTICA DE LEGENDA COM IA
  // Dispara sozinha (sem clique extra) quando o usuário entra com
  // contexto de ideia (state/URL, ex.: "Usar ideia" na Explorar) ou
  // digita um tema — reutiliza exatamente o aiAction('caption')
  // existente, mantendo indicador, regenerar, variação por rede e
  // fallback local do generateCaption.
  // ============================================================
  const triggerAutoCaption = (topic: string, reason: 'idea' | 'theme') => {
    if (!topic.trim()) return
    autoCaptionRanRef.current = true
    setAutoCaptionTopic(topic.trim())
    setAutoCaptionState('queued')
    if (autoCaptionTimer.current) clearTimeout(autoCaptionTimer.current)
    autoCaptionTimer.current = setTimeout(
      () => {
        autoCaptionTimer.current = null
        if (aiLoadingRef.current) {
          setAutoCaptionState('idle')
          return
        }
        setAutoCaptionState('running')
        aiActionRef.current('caption')
      },
      reason === 'idea' ? 400 : 1400,
    )
  }

  // 1) Contexto de ideia: navegação com state (caption/tema) ou query ?prompt/?idea
  useEffect(() => {
    // Variações de template chegam com copy curada da IA — não regerar por cima.
    if ((location.state as { skipAutoCaption?: boolean } | null)?.skipAutoCaption) {
      autoCaptionRanRef.current = true
      return
    }
    if (autoCaptionRanRef.current || !initialCaption.trim()) return
    const stateTopic = (location.state?.caption as string) || ''
    triggerAutoCaption(stateTopic || urlPrompt || initialCaption, 'idea')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 2) Tema digitado no campo de título/ideia (sem clique extra)
  useEffect(() => {
    if (autoCaptionRanRef.current) return
    const topic = content.trim()
    if (topic.length < 12 || caption.trim()) return
    triggerAutoCaption(topic, 'theme')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [content])

  // Sempre usa a versão mais recente do handler e do estado de loading
  useEffect(() => {
    aiActionRef.current = aiAction
    aiLoadingRef.current = aiLoading
  })

  useEffect(() => {
    return () => {
      if (autoCaptionTimer.current) clearTimeout(autoCaptionTimer.current)
    }
  }, [])

  // Marca como concluída quando a IA termina de escrever a legenda
  useEffect(() => {
    if (autoCaptionState !== 'running') return
    if (aiLoading === null) setAutoCaptionState('done')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aiLoading])

  // Edição manual do usuário encerra os avisos da geração automática
  useEffect(() => {
    if (autoCaptionState === 'idle' || autoCaptionState === 'running') return
    if (caption.trim() && caption.trim() !== autoCaptionTopic) setAutoCaptionState('idle')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [caption])

  // ============================================================
  // PERSISTÊNCIA DO RASCUNHO — restaura ao voltar para a etapa
  // ============================================================
  const DRAFT_STORAGE_KEY = 'bestcontent_social2_create_post_draft'

  // Carrega rascunho de URL/state (ex: ?draft=<id>)
  useEffect(() => {
    const draftIdFromUrl = urlParams.get('draft') || (location.state?.draftId as string)
    if (!draftIdFromUrl) return

    setCurrentDraftId(draftIdFromUrl)
    autoCaptionRanRef.current = true // não rodar autocaption por cima de rascunho salvo

    getPost(draftIdFromUrl)
      .then((record) => {
        if (!record) return
        if (record.content) setContent(record.content)
        if (record.caption) setCaption(record.caption)
        if (record.platform) setPlatform(record.platform)
        if (record.brandId) setBrandId(record.brandId)
        if (record.mediaUrl) setMediaPreviewUrl(record.mediaUrl)
        if (record.templateId) {
          getTemplate(record.templateId)
            .then((tpl) => {
              if (tpl) setSelectedTemplate(tpl as unknown as PostTemplate)
            })
            .catch(() => {})
        }
        toast({
          title: 'Rascunho carregado',
          description: `Rascunho "${record.content?.slice(0, 30) || 'Sem título'}..." aberto para edição.`,
        })
      })
      .catch((err) => {
        console.warn('Erro ao carregar rascunho salvo:', err)
      })
  }, [location.search, location.state])

  useEffect(() => {
    // Se veio um rascunho explícito por URL ou state, ignora o local storage
    if (urlParams.get('draft') || location.state?.draftId) return

    try {
      const raw = localStorage.getItem(DRAFT_STORAGE_KEY)
      if (!raw) return
      const draft = JSON.parse(raw)
      if (draft.brandId) setBrandId(draft.brandId)
      if (draft.platform) setPlatform(draft.platform)
      if (draft.content) setContent(draft.content)
      if (draft.caption) setCaption(draft.caption)
      if (draft.scheduledDate) setScheduledDate(draft.scheduledDate)
      if (draft.template) {
        setSelectedTemplate(draft.template as PostTemplate)
      }
    } catch {
      /* ignore draft restore errors */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!content.trim() && !caption.trim() && !selectedTemplate) {
      localStorage.removeItem(DRAFT_STORAGE_KEY)
      return
    }
    localStorage.setItem(
      DRAFT_STORAGE_KEY,
      JSON.stringify({
        brandId,
        platform,
        content,
        caption,
        scheduledDate,
        template: selectedTemplate,
      }),
    )
  }, [brandId, platform, content, caption, scheduledDate, selectedTemplate])

  // ============================================================
  // PRESET DE CAMPANHA — ao entrar com ?campaign=<id> (ou state),
  // lê style_guidelines da campanha (migration 0071) e aplica
  // automaticamente como preset de cores/modelo do post.
  // ============================================================
  const [campaignPreset, setCampaignPreset] = useState<Record<string, string>>({})
  const [campaignPresetName, setCampaignPresetName] = useState('')
  const campaignPresetApplied = useRef(false)

  useEffect(() => {
    if (campaignPresetApplied.current) return
    const campaignId = urlParams.get('campaign') || (location.state?.campaignId as string) || ''
    if (!campaignId) return
    campaignPresetApplied.current = true
    ;(async () => {
      try {
        const campaign = await getCampaign(campaignId)
        const raw = campaign.style_guidelines
        let guidelines: Record<string, any> = {}
        if (typeof raw === 'string' && raw.trim()) {
          try {
            guidelines = JSON.parse(raw)
          } catch {
            guidelines = {}
          }
        } else if (raw && typeof raw === 'object') {
          guidelines = raw as Record<string, any>
        }

        const colors: Record<string, string> = {}
        for (const key of ['bgColor', 'accentColor', 'ctaColor', 'textColor', 'gradient']) {
          const value = guidelines[key] ?? guidelines?.colors?.[key]
          if (typeof value === 'string' && value.trim()) colors[key] = value.trim()
        }

        // Template indicado nas diretrizes (quando o usuário ainda não escolheu um)
        const templateId = (guidelines.template_id || guidelines.templateId) as string | undefined
        if (templateId && !selectedTemplate) {
          try {
            const tpl = await getTemplate(templateId)
            setSelectedTemplate(tpl as unknown as PostTemplate)
            setCampaignPreset(colors)
          } catch {
            /* template indicado não existe — segue só com as cores */
          }
        }

        if (Object.keys(colors).length > 0 || templateId) {
          setCampaignPreset(colors)
          setCampaignPresetName(campaign.name || 'Campanha')
          toast({
            title: 'Preset da campanha aplicado',
            description: `Diretrizes visuais de "${campaign.name || 'campanha'}" carregadas automaticamente.`,
          })
        }
      } catch (err) {
        console.warn('Não foi possível carregar o preset da campanha:', err)
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Seleciona marca ativa
  const selectedBrand = useMemo(() => {
    return brands.find((b: any) => b.id === brandId) || brands[0] || null
  }, [brands, brandId])

  // Metadados da plataforma ativa
  const currentPlatformMeta = useMemo(() => {
    return PLATFORMS_META.find((p) => p.key === platform) || PLATFORMS_META[0]
  }, [platform])

  // Trata seleção de arquivo
  const handleMediaChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      setMedia(file)
      const url = URL.createObjectURL(file)
      setMediaPreviewUrl(url)
    }
  }

  const removeMedia = () => {
    setMedia(null)
    if (mediaPreviewUrl) URL.revokeObjectURL(mediaPreviewUrl)
    setMediaPreviewUrl(null)
  }

  // Aplicação real do modelo: configura cores, aspecto, formato e textos sugeridos
  const handleTemplateSelect = (template: PostTemplate) => {
    setSelectedTemplate(template)

    // Ajusta a rede social caso o modelo seja específico
    if (template.network) {
      const targetPlat = PLATFORMS_META.find(
        (p) =>
          p.networkKey === template.network ||
          p.key.toLowerCase() === template.network?.toLowerCase(),
      )
      if (targetPlat) {
        setPlatform(targetPlat.key)
      }
    } else if (template.type === 'story' && platform !== 'Instagram' && platform !== 'TikTok') {
      setPlatform('Instagram')
    }

    // Se o usuário ainda não tiver escrito conteúdo, pré-carrega o headline do modelo
    const layout = (template.layout_data as Record<string, any>) || {}
    if (!content.trim() && layout.headline) {
      setContent(layout.headline)
    }
    if (!caption.trim() && layout.subhead) {
      const call = layout.ctaText ? `\n\n👉 ${layout.ctaText}` : ''
      setCaption(`${layout.headline || template.name}\n\n${layout.subhead}${call}`)
    }

    toast({
      title: 'Modelo Aplicado com Sucesso!',
      description: `"${template.name}" calibrado com dimensões ${template.dimensions || 'otimizadas'} e paleta personalizada.`,
    })
  }

  const clearTemplate = () => {
    setSelectedTemplate(null)
    toast({
      title: 'Modelo Desvinculado',
      description: 'Você pode escolher outro modelo ou continuar com o editor padrão.',
    })
  }

  // Ações de inteligência artificial
  const aiAction = async (type: string, overridePlatform?: string) => {
    const targetPlatform = overridePlatform || platform
    const sourceText = content || caption
    const brandNiche = (selectedBrand as any)?.niche || (selectedBrand as any)?.segment || 'Geral'
    const brandName = selectedBrand?.name || 'Marca'

    if (!sourceText.trim() && type !== 'caption' && type !== 'full_package') {
      toast({
        title: 'Atenção',
        description: 'Digite ao menos o título ou ideia do post para a IA aprimorar.',
      })
      return
    }
    setAiLoading(type)
    try {
      if (type === 'full_package') {
        // GERAÇÃO COMPLETA: Título + Legenda + Hashtags + 3 Variações de Gancho
        const effectiveTopic =
          sourceText.trim() || `Estratégia prática e resultados comprovados para ${brandNiche}`

        const [captionRes, hashtagsRes] = await Promise.all([
          generateCaption({
            content: effectiveTopic,
            topic: effectiveTopic,
            platform: targetPlatform.toLowerCase(),
            objective: selectedObjective,
            tone: selectedTone,
            brandName,
            brandNiche,
            recentPosts: [caption, content].filter(Boolean),
          }),
          generateHashtags({
            content: effectiveTopic,
            platform: targetPlatform.toLowerCase(),
          }).catch(() => ({ hashtags: [] })),
        ])

        // 1. Título dinâmico coerente com a promessa principal
        let generatedTitle = content.trim()
        if (!generatedTitle) {
          const firstHook = captionRes?.hook_variations?.[0]?.hook || ''
          generatedTitle = firstHook
            ? firstHook
                .replace(/[#*👉🔥✨💡🚀]/g, '')
                .trim()
                .slice(0, 85)
            : `Guia Rápido: Como Dominar ${brandNiche} com Alta Conversão`
          setContent(generatedTitle)
        }

        // 2. Legenda e Hashtags
        const rawTags = (hashtagsRes as any)?.hashtags || captionRes?.hashtags || []
        const formattedTags = Array.isArray(rawTags)
          ? rawTags.map((t: string) => (t.startsWith('#') ? t : `#${t}`)).join(' ')
          : ''

        let fullCaption = (captionRes?.caption || '').trim()
        if (formattedTags && !fullCaption.includes('#')) {
          fullCaption = `${fullCaption}\n\n${formattedTags}`.trim()
        }
        setCaption(fullCaption)

        // 3. Variações de gancho
        if (Array.isArray(captionRes?.hook_variations) && captionRes.hook_variations.length > 0) {
          setHookVariations(captionRes.hook_variations)
        }

        // 4. Scores e feedback
        setCaptionScores({
          seo: captionRes?.seo_score || 94,
          hook: captionRes?.hook_strength_score || 96,
          readability: captionRes?.readability_score || 92,
          toneApplied: captionRes?.tone_applied || selectedTone,
          recommendedChars: captionRes?.recommended_chars,
          isOfficial: (captionRes as any)?.isOfficial ?? false,
          dataSource: (captionRes as any)?.dataSource || 'Estimativa Calibrada',
        })

        toast({
          title: '✨ Post Completo Gerado com IA!',
          description:
            'Título, legenda, hashtags e 3 variações de gancho foram produzidos com sucesso.',
        })
      } else if (type === 'caption') {
        // Legenda: sempre regenera por cima da anterior
        const r = await generateCaption({
          content: sourceText,
          topic: sourceText,
          platform: targetPlatform.toLowerCase(),
          objective: selectedObjective,
          tone: selectedTone,
          brandName,
          brandNiche,
          recentPosts: [caption, content].filter(Boolean),
        })
        if (r && (r.caption || r.success)) {
          setCaption(r.caption || '')
          if (Array.isArray(r.hook_variations) && r.hook_variations.length > 0) {
            setHookVariations(r.hook_variations)
          }
          setCaptionScores({
            seo: r.seo_score,
            hook: r.hook_strength_score,
            readability: r.readability_score,
            toneApplied: r.tone_applied || selectedTone,
            recommendedChars: r.recommended_chars,
            isOfficial: (r as any).isOfficial ?? false,
            dataSource: (r as any).dataSource || 'Estimativa Calibrada',
          })
        } else {
          setCaption((r as any)?.caption || sourceText)
        }
        toast({
          title: '✨ Conteúdo Aprimorado!',
          description: 'Inteligência Artificial aplicada com sucesso.',
        })
      } else if (type === 'hashtags') {
        const r = await generateHashtags(sourceText)
        setCaption((prev) => `${prev}\n\n${(r as any).hashtags.join(' ')}`.trim())
        toast({
          title: '✨ Conteúdo Aprimorado!',
          description: 'Hashtags inseridas com sucesso.',
        })
      } else if (type === 'improve') {
        const r = await improveText(content || caption)
        setContent((r as any).content)
        toast({
          title: '✨ Conteúdo Aprimorado!',
          description: 'Texto refinado pela IA.',
        })
      }
    } catch (err) {
      toast({ title: 'Erro na IA', description: getErrorMessage(err), variant: 'destructive' })
    } finally {
      setAiLoading(null)
    }
  }

  // ============================================================
  // BOTÃO "SUGERIR LEGENDA" (IA): 3 variações aplicáveis em 1 clique,
  // coerentes com tom de voz, marca e rede do contexto atual.
  // Reusa generateCaption({ variations: true }) — endpoint nativo
  // /backend/v1/ai/generate-caption com fallback local e selo
  // "✨ Dados Oficiais / 🎯 Estimativa Calibrada".
  // ============================================================
  const handleSuggestCaption = async () => {
    const topic = content.trim() || caption.trim()
    if (!topic) {
      toast({
        title: 'Atenção',
        description: 'Digite ao menos o título ou ideia do post para a IA sugerir legendas.',
      })
      return
    }
    setSuggestionLoading(true)
    try {
      const brandNiche = (selectedBrand as any)?.niche || (selectedBrand as any)?.segment || 'Geral'
      const res = (await generateCaption({
        content: topic,
        topic,
        platform: platform.toLowerCase(),
        objective: selectedObjective,
        tone: selectedTone,
        brandName: selectedBrand?.name || 'Marca',
        brandNiche,
        brandVoice: (selectedBrand as any)?.brand_voice,
        recentPosts: [caption, content].filter(Boolean),
        variations: true,
      })) as any

      const list: Array<{ title: string; text: string; cta?: string }> =
        Array.isArray(res?.variations) && res.variations.length > 0
          ? res.variations.slice(0, 3)
          : res?.caption
            ? [
                { title: 'Sugestão da IA', text: String(res.caption) },
                ...((res.hook_variations || []) as Array<{ hook: string; type: string }>)
                  .slice(0, 2)
                  .map((h) => ({
                    title: h.type || 'Gancho alternativo',
                    text: h.hook,
                  })),
              ]
            : []

      if (list.length === 0) {
        toast({
          title: 'IA sem sugestões',
          description: 'Não foi possível gerar variações agora. Tente novamente.',
          variant: 'destructive',
        })
        return
      }
      setCaptionVariations(list)
      setCaptionScores({
        isOfficial: res?.isOfficial ?? false,
        dataSource: res?.dataSource || 'Estimativa Calibrada',
      })
      toast({
        title: '✨ 3 sugestões prontas!',
        description: 'Clique em uma variação para aplicá-la à legenda.',
      })
    } catch (err) {
      toast({ title: 'Erro na IA', description: getErrorMessage(err), variant: 'destructive' })
    } finally {
      setSuggestionLoading(false)
    }
  }

  // Envio / Salvamento persistindo template_id
  const handleSubmit = async (status: 'draft' | 'scheduled' | 'published') => {
    if (!content.trim() && !caption.trim()) {
      toast({
        title: 'Campos Obrigatórios',
        description: 'Preencha o conteúdo ou legenda do seu post.',
        variant: 'destructive',
      })
      return
    }
    // Assegura que brandId existe e não seja "all"
    let resolvedBrandId = brandId
    if (
      !resolvedBrandId ||
      resolvedBrandId === 'all' ||
      !brands.some((b) => b.id === resolvedBrandId)
    ) {
      if (selectedBrand?.id && selectedBrand.id !== 'all') {
        resolvedBrandId = selectedBrand.id
      } else if (brands.length > 0) {
        resolvedBrandId = brands[0].id
      } else {
        resolvedBrandId = ''
      }
    }

    setSubmitting(true)
    try {
      let postId = currentDraftId

      if (currentDraftId) {
        // Atualiza post existente (rascunho existente)
        await updatePost(currentDraftId, {
          brand: brandId,
          platform,
          content: content.trim() || caption.trim(),
          caption: caption.trim(),
          status,
          scheduled_date:
            status === 'scheduled' ? new Date(scheduledDate).toISOString() : undefined,
          template_id: selectedTemplate?.id || '',
        })
      } else {
        // Cria o registro principal do post
        const createdRecord = await addPost({
          brandId,
          platform,
          content: content.trim() || caption.trim(),
          caption: caption.trim(),
          status,
          scheduledDate: status === 'scheduled' ? new Date(scheduledDate).toISOString() : undefined,
          media,
          templateId: selectedTemplate?.id || '',
        })
        postId = createdRecord?.id || null
      }

      // Se um modelo foi selecionado, garante a atualização explícita do template_id no banco
      if (postId && selectedTemplate?.id) {
        await updatePost(postId, {
          template_id: selectedTemplate.id,
        })
      }
      // Se for agendado, vincula à tabela scheduled_posts
      if (status === 'scheduled' && postId) {
        await createScheduledPost({
          user: user?.id,
          post: postId,
          brand: resolvedBrandId && resolvedBrandId !== 'all' ? resolvedBrandId : undefined,
          scheduled_at: new Date(scheduledDate).toISOString(),
          status: 'pending',
          platform: platform.toLowerCase(),
        })
        // Agendamento de publicação (publication_schedules, migration 0207):
        // o cron do backend publica no horário. Falha aqui não aborta o save.
        try {
          await createPublicationSchedule({
            when: scheduledDate,
            post: postId,
            network: platform.toLowerCase(),
            caption: caption.trim(),
            mediaUrl: mediaPreviewUrl || undefined,
          })
        } catch (schedErr) {
          console.warn('[create-post] falha ao criar publication_schedule', schedErr)
          toast({
            title: 'Post agendado com ressalva',
            description:
              schedErr instanceof Error
                ? schedErr.message
                : 'Não foi possível registrar a publicação automática — o post segue agendado no calendário.',
            variant: 'destructive',
          })
        }
      }

      // Se houver revisor selecionado, vincula ao post e marca em_revisao se for rascunho
      if (postId && assignedReviewerId) {
        try {
          await assignPostReviewer(postId, assignedReviewerId, assignedReviewerName)
          if (status === 'draft') {
            await setPostReviewStatus(postId, 'em_revisao')
          }
        } catch {
          /* ignore */
        }
      }

      // Limpa rascunho temporário do storage ao salvar com sucesso
      try {
        localStorage.removeItem(DRAFT_STORAGE_KEY)
      } catch {
        /* ignore */
      }

      const statusLabels = {
        draft: 'Rascunho salvo',
        scheduled: 'Publicação agendada',
        published: 'Post publicado com sucesso',
      }

      toast({
        title: statusLabels[status],
        description: selectedTemplate
          ? `O modelo "${selectedTemplate.name}" foi vinculado e salvo no PocketBase.`
          : 'Conteúdo registrado com sucesso.',
      })

      if (status === 'published' && postId) {
        setPublishedPostId(postId)
      } else if (status === 'scheduled') {
        setScheduleSuccessModal({
          date: scheduledDate,
          network: platform,
        })
      } else {
        navigate('/app/library?tab=drafts')
      }
    } catch (err) {
      toast({
        title: 'Falha ao salvar post',
        description: getErrorMessage(err),
        variant: 'destructive',
      })
    } finally {
      setSubmitting(false)
    }
  }

  // Configurações visuais do modelo para o Preview Canvas
  // (cores do preset da campanha, quando carregado, têm prioridade)
  const tplStyles = {
    ...((selectedTemplate?.style_settings as Record<string, any>) || {}),
    ...(Object.keys(campaignPreset).length > 0 ? campaignPreset : {}),
  }
  const tplLayout = (selectedTemplate?.layout_data as Record<string, any>) || {}
  const tplBg = tplStyles.bgColor || (selectedTemplate ? '#0F0B1E' : undefined)
  const tplAccent = tplStyles.accentColor || '#9333EA'
  const tplCtaColor = tplStyles.ctaColor || tplAccent || '#BF2A95'
  const tplText = tplStyles.textColor || (selectedTemplate ? '#FFFFFF' : undefined)
  const tplGradient =
    tplStyles.gradient || (tplBg ? `linear-gradient(145deg, ${tplBg} 0%, #1e1138 100%)` : undefined)

  // Proporção dinâmica para o Preview
  const displayRatio = selectedTemplate?.aspect_ratio || currentPlatformMeta.aspectRatio
  const displayDimensions = selectedTemplate?.dimensions || currentPlatformMeta.dimensions

  const previewRatioStyle =
    displayRatio === '9:16'
      ? 'aspect-[9/15]'
      : displayRatio === '16:9'
        ? 'aspect-[16/9]'
        : displayRatio === '4:5'
          ? 'aspect-[4/5]'
          : 'aspect-square'

  const fallbackMediaUrl =
    mediaPreviewUrl ||
    (selectedTemplate
      ? `https://img.usecurling.com/p/800/800?q=creative%20social%20design&color=purple`
      : `https://img.usecurling.com/p/800/800?q=${encodeURIComponent(
          platform.toLowerCase() + ' post',
        )}&color=purple`)

  const PlatformIcon = currentPlatformMeta.icon

  // ============================================================
  // VALIDAÇÃO INLINE CLARA POR CAMPO
  // ============================================================
  const contentError =
    touchedFields.content && !content.trim() && !caption.trim()
      ? 'Preencha o conteúdo ou a legenda para continuar.'
      : null

  return (
    <div className="space-y-6 animate-fade-in max-w-6xl mx-auto pb-12 text-foreground">
      {/* =========================================================================
          CABEÇALHO PADRÃO SOCIAL 2 / BESTCONTENT AI COM BOTÃO VOLTAR CONSISTENTE
          ========================================================================= */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border/80 pb-5">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate('/app/criar')}
            className="rounded-xl text-xs font-semibold text-muted-foreground hover:text-foreground h-9 px-2.5 gap-1.5"
            title="Voltar ao Hub de Criação"
          >
            <ArrowRight className="w-4 h-4 rotate-180" />
            <span className="hidden sm:inline">Hub Criar</span>
          </Button>

          <div className="w-11 h-11 rounded-2xl bg-purple-600/10 dark:bg-purple-500/20 text-purple-600 dark:text-purple-400 flex items-center justify-center shadow-xs">
            <Sparkles className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="hi-title text-2xl sm:text-3xl tracking-tight text-foreground">
                Criar Novo Post
              </h1>
              <Badge
                variant="secondary"
                className="bg-purple-600/10 text-purple-700 dark:text-purple-300 font-bold text-[10px] px-2.5 py-0.5 rounded-full border border-purple-300/40 dark:border-purple-800/60"
              >
                Multi-Redes & Modelos
              </Badge>
            </div>
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
              Crie, aplique templates por rede, refine com IA e agende para qualquer canal.
            </p>
          </div>
        </div>

        {/* Ações do cabeçalho: Modelos, Salvar Template, Colaboração, Rascunhos - fluído e sem quebra em 360px */}
        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap w-full lg:w-auto">
          <Button
            type="button"
            variant="outline"
            onClick={() => setCollaborationOpen(true)}
            className="flex-1 sm:flex-initial rounded-xl border-border hover:border-purple-500/50 text-foreground hover:bg-purple-500/5 font-semibold text-xs h-9 sm:h-10 px-2.5 sm:px-3 gap-1.5 sm:gap-2 transition-all"
            title="Convidar revisor ou ver comentários"
          >
            <Users className="w-4 h-4 text-purple-600 shrink-0" />
            <span className="inline">Colaborar</span>
            {assignedReviewerName && (
              <span
                className="w-2 h-2 rounded-full bg-emerald-500 shrink-0"
                title={`Revisor: ${assignedReviewerName}`}
              />
            )}
            {presencePeers.length > 0 && (
              <div
                className="flex -space-x-1.5 items-center"
                title={
                  presencePeers.map((p) => p.name).join(', ') +
                  (presencePeers.length === 1
                    ? ' está editando este post'
                    : ' estão editando este post')
                }
              >
                {presencePeers.slice(0, 4).map((peer) => (
                  <span
                    key={peer.id}
                    aria-label={`${peer.name} está editando este post`}
                    className="w-7 h-7 rounded-full bg-gradient-to-br from-purple-500 to-indigo-600 text-white text-[10px] font-black flex items-center justify-center border-2 border-background shrink-0"
                  >
                    {peer.initials}
                  </span>
                ))}
                {presencePeers.length > 4 && (
                  <span className="w-7 h-7 rounded-full bg-muted text-muted-foreground text-[10px] font-black flex items-center justify-center border-2 border-background shrink-0">
                    +{presencePeers.length - 4}
                  </span>
                )}
              </div>
            )}
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={() => setSaveTemplateOpen(true)}
            className="flex-1 sm:flex-initial rounded-xl border-border hover:border-purple-500/50 text-foreground hover:bg-purple-500/5 font-semibold text-xs h-9 sm:h-10 px-2.5 sm:px-3 gap-1.5 sm:gap-2 transition-all"
            title="Salvar estrutura deste post como template próprio"
          >
            <Bookmark className="w-4 h-4 text-purple-600 shrink-0" />
            <span className="inline">Modelo</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={() => setSavedDraftsOpen(true)}
            className="flex-1 sm:flex-initial rounded-xl border-purple-500/30 text-purple-700 dark:text-purple-300 hover:bg-purple-500/10 font-bold text-xs h-9 sm:h-10 px-2.5 sm:px-3.5 gap-1.5 sm:gap-2 transition-all shadow-2xs"
          >
            <FileText className="w-4 h-4 text-purple-600 shrink-0" />
            <span>Rascunhos</span>
            {currentDraftId && (
              <span className="w-2 h-2 rounded-full bg-purple-600 animate-pulse shrink-0" />
            )}
          </Button>

          <Button
            type="button"
            onClick={() => aiAction('full_package')}
            disabled={aiLoading === 'full_package'}
            className="rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white font-black text-xs h-9 sm:h-10 px-3.5 gap-1.5 transition-all shadow-sm hover:shadow-purple-500/25 shrink-0"
            title="Produzir Título + Legenda + Hashtags + 3 Ganchos coerentes de uma só vez"
          >
            {aiLoading === 'full_package' ? (
              <Loader2 className="w-4 h-4 animate-spin text-white" />
            ) : (
              <Sparkles className="w-4 h-4 text-amber-300 animate-pulse" />
            )}
            <span>Gerar com IA</span>
          </Button>

          <Button
            type="button"
            onClick={() => setWhatToPostOpen(true)}
            className="rounded-xl bg-purple-600/10 border border-purple-500/40 text-purple-700 dark:text-purple-300 hover:bg-purple-600/20 font-bold text-xs h-9 sm:h-10 px-3 gap-1.5 transition-all shadow-2xs hidden md:flex"
          >
            <Sparkles className="w-4 h-4 text-purple-600" />
            <span>Ideias</span>
          </Button>

          <Button
            type="button"
            onClick={() => setStudioOpen((v) => !v)}
            className={cn(
              'rounded-xl border font-bold text-xs h-9 sm:h-10 px-3 gap-1.5 transition-all shadow-2xs hidden md:flex',
              studioOpen
                ? 'bg-purple-600 text-white border-purple-600 hover:bg-purple-700'
                : 'bg-purple-600/10 border-purple-500/40 text-purple-700 dark:text-purple-300 hover:bg-purple-600/20',
            )}
            title="Abrir o painel do Studio Agent para montar o post conversando"
          >
            <Sparkles className="w-4 h-4" />
            <span>Studio</span>
          </Button>

          <Button
            onClick={() => setTemplateOpen(true)}
            className="w-full sm:w-auto rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-semibold text-xs h-9 sm:h-10 px-3.5 sm:px-4 gap-1.5 sm:gap-2 shadow-sm transition-all hover:shadow-purple-500/20"
          >
            <Layout className="w-4 h-4 shrink-0" />
            <span>{selectedTemplate ? 'Trocar Modelo' : 'Templates de Post'}</span>
          </Button>
        </div>
      </div>

      {/* Banner de Modelo Ativo */}
      {selectedTemplate && (
        <Card className="hi-card p-4 border-2 border-purple-500/30 bg-purple-50/50 dark:bg-purple-950/20 rounded-2xl transition-all">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center text-white shadow-xs shrink-0"
                style={{ backgroundColor: tplAccent }}
              >
                <Palette className="w-5 h-5" />
              </div>
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-black tracking-tight text-foreground">
                    {selectedTemplate.name}
                  </p>
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-purple-600/15 text-purple-700 dark:text-purple-300">
                    {displayDimensions} &middot; {displayRatio}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Modelo ativo para {selectedTemplate.network?.toUpperCase() || platform} &middot;
                  Categoria: {selectedTemplate.category || 'Geral'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-end sm:self-center">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setTemplateOpen(true)}
                className="text-xs h-8 rounded-xl border-purple-500/30 text-purple-700 dark:text-purple-300"
              >
                Trocar
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={clearTemplate}
                className="text-xs h-8 rounded-xl text-muted-foreground hover:text-destructive gap-1"
              >
                <X className="w-3.5 h-3.5" /> Remover
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Banner de Post Publicado com Ação de Compartilhar */}
      {publishedPostId && (
        <Card className="p-4 bg-emerald-500/10 border-emerald-500/30 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-fade-in">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
            <div>
              <p className="text-sm font-bold text-emerald-950 dark:text-emerald-200">
                Post publicado com sucesso na biblioteca!
              </p>
              <p className="text-xs text-muted-foreground">
                Você pode compartilhar o texto diretamente nas suas redes ou ver na Biblioteca.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              className="text-xs rounded-xl gap-1.5 h-9"
              onClick={() => sharePost(caption || content)}
            >
              <Share2 className="w-3.5 h-3.5 text-emerald-600" /> Compartilhar Texto
            </Button>
            <Button
              size="sm"
              onClick={() => navigate('/app/library')}
              className="text-xs bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl gap-1.5 h-9"
            >
              Ir para Biblioteca <ChevronRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </Card>
      )}

      {/* Sugestões de IA Integradas no Fluxo de Criação de Post */}
      <AiPostSuggestionsWidget
        currentBrandName={selectedBrand?.name}
        currentBrandNiche={selectedBrand?.niche}
        currentTheme={content}
        currentTone={selectedTone}
        selectedNetwork={platform}
        onApplySuggestion={({ title, caption: capText }) => {
          setContent(title)
          setCaption(capText)
          toast({
            title: 'Sugestão de IA aplicada!',
            description: 'Título, gancho e estrutura de copy foram preenchidos com contexto real.',
          })
        }}
      />

      {/* =========================================================================
          ÁREA PRINCIPAL: EDITOR DE FORMULÁRIO (ESQUERDA) + CANVAS PREVIEW (DIREITA)
          ========================================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Formulário do Post */}
        <div className={cn('space-y-4', studioOpen ? 'lg:col-span-5' : 'lg:col-span-7')}>
          <Card className="p-5 sm:p-6 rounded-2xl border border-border/80 bg-card shadow-xs space-y-5">
            {/* Linha 1: Marca & Rede Social */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-foreground block">
                  Marca Ativa <span className="text-rose-500">*</span>
                </label>
                <select
                  aria-label="Selecionar Marca"
                  value={brandId}
                  onChange={(e) => setBrandId(e.target.value)}
                  className="w-full text-xs font-semibold bg-muted/60 border border-border rounded-xl px-3 py-2.5 focus:border-purple-500 focus-visible:ring-2 focus-visible:ring-primary focus:outline-hidden transition-colors"
                >
                  {brands.map((b: any) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-foreground block">
                  Rede Social de Destino
                </label>
                <select
                  aria-label="Selecionar Rede Social"
                  value={platform}
                  onChange={(e) => setPlatform(e.target.value)}
                  className="w-full text-xs font-semibold bg-muted/60 border border-border rounded-xl px-3 py-2.5 focus:border-purple-500 focus-visible:ring-2 focus-visible:ring-primary focus:outline-hidden transition-colors"
                >
                  {PLATFORMS_META.map((p) => (
                    <option key={p.key} value={p.key}>
                      {p.label} ({p.aspectRatio} &middot; {p.dimensions})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Linha 2: Conteúdo / Título */}
            <div className="space-y-1.5">
              <RichTextEditor
                label="Título / Ideia Central do Post (Editor Rico com Formatação)"
                badgeText="Markdown Rico"
                placeholder="Ex: 5 erros fatais ao criar conteúdo que você precisa parar hoje... Use **negrito**, *itálico*, listas ou links!"
                value={content}
                onChange={(val) => {
                  setContent(val)
                  setTouchedFields((prev) => ({ ...prev, content: true }))
                }}
                minHeight="100px"
                onAiRefine={() => aiAction('improve')}
                aiLoading={aiLoading === 'improve'}
                error={contentError}
              />
            </div>

            {/* Linha 3: Legenda com Assistente IA & Hashtags */}
            <div className="space-y-2">
              {/* Seletor do Catálogo Central de 25 Tons de Voz */}
              <div className="p-3 rounded-xl bg-purple-500/5 border border-purple-500/20 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                    <span>🎙️ Tom de Voz da IA (25 Tons)</span>
                  </span>
                  <span className="text-[10px] text-purple-600 dark:text-purple-400 font-bold capitalize">
                    {AI_VOICE_TONES.find((t) => t.id === selectedTone)?.label || selectedTone}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                  {AI_VOICE_TONES.map((t) => {
                    const active = selectedTone === t.id
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSelectedTone(t.id)}
                        className={`text-[10px] px-2.5 py-1 rounded-full font-semibold shrink-0 transition-all ${
                          active
                            ? 'bg-purple-600 text-white shadow-xs'
                            : 'bg-card text-muted-foreground hover:text-foreground border border-border/60'
                        }`}
                      >
                        {t.emoji} {t.label}
                      </button>
                    )
                  })}
                </div>

                {/* Seletor de Objetivo da Campanha para CTA Contextual */}
                <div className="pt-2 border-t border-purple-500/20 flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[11px] font-bold text-muted-foreground flex items-center gap-1">
                    🎯 Objetivo do CTA:
                  </span>
                  <div className="flex items-center gap-1">
                    {[
                      { id: 'engajamento', label: 'Engajamento' },
                      { id: 'vendas', label: 'Vendas / Conversão' },
                      { id: 'autoridade', label: 'Autoridade / Salvar' },
                      { id: 'leads', label: 'Captura / Direct' },
                    ].map((obj) => (
                      <button
                        key={obj.id}
                        type="button"
                        onClick={() => setSelectedObjective(obj.id)}
                        className={`text-[10px] px-2 py-0.5 rounded-md font-semibold transition-all ${
                          selectedObjective === obj.id
                            ? 'bg-purple-600 text-white shadow-2xs'
                            : 'bg-muted/60 text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        {obj.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Indicador de geração automática de legenda (ideia/tema → IA dispara sozinha) */}
              {(autoCaptionState === 'queued' || autoCaptionState === 'running') && (
                <div className="flex items-center gap-2 p-2.5 rounded-xl bg-purple-500/10 border border-purple-500/25">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-purple-600 shrink-0" />
                  <p className="text-[11px] font-semibold text-purple-700 dark:text-purple-300">
                    {autoCaptionState === 'queued' ? 'Preparando geração' : 'Gerando'}{' '}
                    automaticamente a legenda com IA
                    {autoCaptionTopic ? ` para “${autoCaptionTopic.slice(0, 70)}”` : ''}… Você pode
                    continuar editando — regenerar depois com 1 clique.
                  </p>
                </div>
              )}
              {autoCaptionState === 'done' && caption.trim() && (
                <div className="flex items-center gap-2 p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                    Legenda gerada automaticamente pela IA. Não gostou? Use “Regenerar” ou escolha
                    outra rede abaixo.
                  </p>
                </div>
              )}

              {/* Barra de Ação da IA com Seleção Rápida de Rede e Regeneração */}
              <div className="p-3 rounded-2xl bg-gradient-to-br from-purple-500/10 via-card to-card border border-purple-500/30 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-lg bg-purple-600 text-white flex items-center justify-center shadow-2xs">
                      <Sparkles className="w-3.5 h-3.5" />
                    </div>
                    <div>
                      <span className="text-xs font-bold text-foreground block">
                        Geração Avançada por Rede (IA Multicanal)
                      </span>
                      <span className="text-[10px] text-muted-foreground">
                        Calibra ganchos, limite de caracteres, hashtags e CTA por canal
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="default"
                      size="sm"
                      onClick={() => aiAction('caption')}
                      disabled={aiLoading === 'caption'}
                      className="text-xs bg-purple-600 hover:bg-purple-700 text-white gap-1.5 h-8 px-3 rounded-xl shadow-xs"
                      title={`Gera copy avançada para ${platform} no tom ${selectedTone}`}
                    >
                      {aiLoading === 'caption' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      <span>Gerar para {platform}</span>
                    </Button>
                    {caption && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => aiAction('caption')}
                        disabled={aiLoading === 'caption'}
                        className="text-xs h-8 px-2.5 rounded-xl border-purple-500/30 text-purple-600 dark:text-purple-400 gap-1 hover:bg-purple-50 dark:hover:bg-purple-950/40"
                        title="Regenerar variação com outro gancho e ritmo"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Regenerar</span>
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setAiModalOpen(true)}
                      className="text-xs text-muted-foreground hover:text-foreground h-8 px-2 rounded-xl"
                    >
                      Assistente
                    </Button>
                  </div>
                </div>

                {/* Chips de variação por rede social (Instagram, TikTok, LinkedIn, X, Facebook) */}
                <div className="pt-2 border-t border-purple-500/20 flex items-center justify-between gap-1.5 flex-wrap">
                  <span className="text-[11px] font-bold text-muted-foreground">
                    Variar copy por canal:
                  </span>
                  <div className="flex items-center gap-1 flex-wrap">
                    {[
                      { key: 'Instagram', label: 'Instagram' },
                      { key: 'TikTok', label: 'TikTok' },
                      { key: 'LinkedIn', label: 'LinkedIn' },
                      { key: 'Twitter/X', label: 'X (Twitter)' },
                      { key: 'Facebook', label: 'Facebook' },
                    ].map((p) => {
                      const isCurrent = platform === p.key
                      return (
                        <button
                          key={p.key}
                          type="button"
                          disabled={aiLoading === 'caption'}
                          onClick={() => {
                            setPlatform(p.key)
                            aiAction('caption', p.key)
                          }}
                          className={`text-[10px] px-2.5 py-1 rounded-lg font-bold transition-all flex items-center gap-1 ${
                            isCurrent
                              ? 'bg-purple-600 text-white shadow-2xs'
                              : 'bg-card text-muted-foreground hover:text-foreground border border-border/70 hover:border-purple-500/40'
                          }`}
                          title={`Gerar copy específica para ${p.label}`}
                        >
                          <span>{p.label}</span>
                          {isCurrent && (
                            <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                          )}
                        </button>
                      )
                    })}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <label className="text-xs font-bold text-foreground">
                  Legenda Completa ({platform})
                </label>
                <span className="text-[11px] text-muted-foreground">
                  Tom:{' '}
                  <strong className="text-purple-600 dark:text-purple-400 capitalize">
                    {AI_VOICE_TONES.find((t) => t.id === selectedTone)?.label || selectedTone}
                  </strong>{' '}
                  &middot; CTA:{' '}
                  <strong className="text-foreground capitalize">{selectedObjective}</strong>
                </span>
              </div>

              {/* Botão "Sugerir legenda" (IA): 3 variações aplicáveis em 1 clique */}
              <div className="flex items-center justify-between gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleSuggestCaption}
                  disabled={suggestionLoading || aiLoading !== null}
                  className="text-[11px] font-bold gap-1.5 rounded-xl border-purple-500/40 text-purple-700 dark:text-purple-300 hover:bg-purple-500/10 h-8"
                  title="Gerar 3 variações de legenda coerentes com o tom, a marca e a rede escolhidos"
                >
                  {suggestionLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  Sugerir legenda
                </Button>
                {captionScores && (
                  <Badge
                    variant="outline"
                    className={cn(
                      'text-[10px] font-bold px-2 py-0.5 rounded-full border',
                      captionScores.isOfficial
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                        : 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30',
                    )}
                  >
                    {captionScores.isOfficial ? '✨ Dados Oficiais' : '🎯 Estimativa Calibrada'}
                  </Badge>
                )}
              </div>

              {/* Variações de legenda da IA (1 clique para aplicar) */}
              {captionVariations.length > 0 && (
                <div className="p-3 rounded-xl bg-purple-50/70 dark:bg-purple-950/30 border border-purple-200/70 dark:border-purple-900/40 space-y-2 animate-in fade-in-50">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-purple-700 dark:text-purple-300 flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5" />
                      Legendas Sugeridas pela IA (clique para aplicar):
                    </span>
                    <button
                      type="button"
                      onClick={() => setCaptionVariations([])}
                      className="text-[10px] text-muted-foreground hover:text-foreground"
                    >
                      Dispensar
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    {captionVariations.map((v, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => {
                          setCaption(v.cta ? `${v.text}\n\n👉 ${v.cta}` : v.text)
                          toast({
                            title: 'Legenda aplicada!',
                            description: `Variação "${v.title}" inserida na legenda do post.`,
                          })
                        }}
                        className="p-2 text-left rounded-lg bg-card hover:bg-muted/80 border border-border/80 transition-all text-xs group"
                      >
                        <span className="font-bold text-purple-600 dark:text-purple-400 block text-[10px] uppercase">
                          {v.title}
                        </span>
                        <p className="text-foreground font-medium text-[11px] mt-0.5 line-clamp-2">
                          {v.text}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Variantes de Gancho em 1-clique */}
              {hookVariations.length > 0 && (
                <div className="p-3 rounded-xl bg-purple-50/70 dark:bg-purple-950/30 border border-purple-200/70 dark:border-purple-900/40 space-y-2 animate-in fade-in-50">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-purple-700 dark:text-purple-300 flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5" />
                      Ganchos Magnéticos Alternativos (clique para aplicar no início da legenda):
                    </span>
                    <button
                      type="button"
                      onClick={() => setHookVariations([])}
                      className="text-[10px] text-muted-foreground hover:text-foreground"
                    >
                      Dispensar
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    {hookVariations.map((v, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => {
                          // Substitui a 1ª linha da legenda ou adiciona como gancho
                          const lines = caption.split('\n')
                          const newCaption = [v.hook, ...lines.slice(1)].join('\n')
                          setCaption(newCaption)
                          toast({
                            title: `Gancho aplicado!`,
                            description: `O gancho do tipo "${v.type}" foi inserido na legenda.`,
                          })
                        }}
                        className="p-2 text-left rounded-lg bg-card hover:bg-muted/80 border border-border/80 transition-all text-xs group"
                      >
                        <span className="font-bold text-purple-600 dark:text-purple-400 block text-[10px] uppercase">
                          {v.type}
                        </span>
                        <p className="text-foreground font-medium text-[11px] mt-0.5">{v.hook}</p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Badges de Score da Legenda Gerada com Selo Oficial vs Calibrada */}
              {captionScores && (
                <div className="flex items-center gap-2 flex-wrap text-[11px] p-2.5 rounded-xl bg-muted/40 border border-border/60">
                  <span className="font-semibold text-muted-foreground">Avaliação da IA:</span>

                  {/* Selo Padrão da Casa: Dados Oficiais vs Estimativa Calibrada */}
                  <Badge
                    variant="outline"
                    className={cn(
                      'text-[10px] font-bold px-2 py-0.5 rounded-full border',
                      captionScores.isOfficial
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                        : 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30',
                    )}
                  >
                    {captionScores.isOfficial ? '✨ Dados Oficiais' : '🎯 Estimativa Calibrada'}
                  </Badge>

                  <Badge
                    variant="outline"
                    className="text-[10px] bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/20"
                  >
                    Gancho: {captionScores.hook || 92}%
                  </Badge>
                  <Badge
                    variant="outline"
                    className="text-[10px] bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20"
                  >
                    SEO: {captionScores.seo || 90}%
                  </Badge>
                  <Badge
                    variant="outline"
                    className="text-[10px] bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/20"
                  >
                    Legibilidade: {captionScores.readability || 88}%
                  </Badge>
                  {captionScores.recommendedChars && (
                    <Badge
                      variant="outline"
                      className="text-[10px] bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20"
                    >
                      Ideal {platform}: ~{captionScores.recommendedChars} chars
                    </Badge>
                  )}
                </div>
              )}

              <RichTextEditor
                placeholder="Escreva a legenda detalhada, storytelling, emojis e chamadas para ação..."
                value={caption}
                onChange={(val) => {
                  if (autoCaptionState === 'queued') {
                    if (autoCaptionTimer.current) clearTimeout(autoCaptionTimer.current)
                    autoCaptionTimer.current = null
                    autoCaptionRanRef.current = true
                    setAutoCaptionState('idle')
                  }
                  setCaption(val)
                }}
                minHeight="120px"
              />
              <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-0.5">
                <span>
                  Dica: Use as ferramentas de formatação ou clique nos ganchos magnéticos acima para
                  aplicar em 1 clique.
                </span>
                <span className="font-mono">{caption.length} caracteres</span>
              </div>

              {/* Gerador de Hashtags com IA por rede social (Sempre visível ao redor da legenda + compatível com Labs) */}
              <NetworkHashtagGenerator
                contentSource={`${content} ${caption}`.trim()}
                selectedNetwork={platform}
                onNetworkChange={(net) => {
                  const map: Record<string, string> = {
                    instagram: 'Instagram',
                    tiktok: 'TikTok',
                    linkedin: 'LinkedIn',
                    twitter: 'Twitter/X',
                    youtube: 'YouTube',
                    facebook: 'Facebook',
                  }
                  if (map[net]) setPlatform(map[net])
                }}
                onApplyHashtags={(tags) => {
                  setCaption((prev) => (prev ? `${prev}\n\n${tags}` : tags))
                }}
                currentHashtags={caption}
              />

              {/* Widget de SEO Social em tempo real (Controlado por Labs) */}
              {isLabEnabled('seo-social-widget') && (
                <PostSeoWidget
                  caption={caption || content}
                  network={platform}
                  niche={(selectedBrand as any)?.niche || selectedBrand?.name}
                  tone={(selectedBrand as any)?.tone || 'Profissional'}
                  onApplyImprovement={(improved) => {
                    setCaption(improved)
                    setContent(improved)
                  }}
                  className="mt-3"
                />
              )}
            </div>

            {/* Linha 4: Mídia com Upload e Preview imediato */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <label className="text-xs font-bold text-foreground block">
                  Mídia do Post (Imagem / Vídeo)
                </label>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setAiImagePanelOpen(true)}
                    className="h-7 text-[11px] rounded-lg gap-1.5 border-purple-500/40 text-purple-700 dark:text-purple-300 hover:bg-purple-500/10 font-bold"
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    Gerar com IA
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setAiHistoryOpen(true)}
                    className="h-7 text-[11px] rounded-lg gap-1.5 font-semibold"
                  >
                    <History className="w-3.5 h-3.5" />
                    Histórico
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setEditTemplatesOpen(true)}
                    className="h-7 text-[11px] rounded-lg gap-1.5 font-semibold"
                  >
                    <Layout className="w-3.5 h-3.5" />
                    Templates
                  </Button>
                </div>
              </div>

              {media || mediaPreviewUrl ? (
                <div className="p-3 rounded-xl border border-purple-500/30 bg-purple-50/40 dark:bg-purple-950/20 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-lg bg-muted overflow-hidden shrink-0 border border-border">
                      {mediaPreviewUrl && (
                        <img
                          src={mediaPreviewUrl}
                          alt="Arquivo"
                          className="w-full h-full object-cover"
                        />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate max-w-[200px] sm:max-w-xs">
                        {media ? media.name : 'Mídia do Studio de IA'}
                      </p>
                      <p className="text-[10px] text-muted-foreground">
                        {media
                          ? `${(media.size / 1024).toFixed(1)} KB · Pronto para envio`
                          : 'Importada do Studio · Pronta para envio'}
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={removeMedia}
                    className="text-xs text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 h-8 rounded-lg"
                  >
                    Trocar arquivo
                  </Button>
                </div>
              ) : (
                <div
                  onClick={() => document.getElementById('media-input')?.click()}
                  className="border-2 border-dashed border-border/80 hover:border-purple-500 rounded-2xl p-6 text-center bg-muted/20 hover:bg-purple-500/5 transition-all cursor-pointer group"
                >
                  <div className="w-10 h-10 rounded-2xl bg-purple-500/10 text-purple-600 group-hover:scale-110 flex items-center justify-center mx-auto transition-transform mb-2">
                    <Upload className="w-5 h-5" />
                  </div>
                  <p className="text-xs font-bold text-foreground">
                    Clique para selecionar imagem ou arraste até aqui
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    PNG, JPG, MP4 até 50MB &middot; Ajusta automaticamente ao formato{' '}
                    {displayDimensions}
                  </p>
                  <input
                    id="media-input"
                    type="file"
                    accept="image/*,video/*"
                    className="hidden"
                    onChange={handleMediaChange}
                  />
                </div>
              )}
            </div>

            {/* Bloco de Publicação com contas conectadas (IG/FB por usuário + pacote TikTok) */}
            <ConnectedPublishBlock
              content={content}
              caption={caption}
              mediaPreviewUrl={mediaPreviewUrl}
            />

            {/* Linha 5: Agendamento Integrado (Rede, Data, Horário e Feedback) */}
            <div className="p-4 rounded-2xl bg-purple-500/5 border border-purple-500/20 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <label className="text-xs font-bold text-foreground flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-purple-600" />
                  Agendamento Direto para Redes Sociais
                </label>
                <span className="text-[11px] text-purple-700 dark:text-purple-300 font-semibold flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  Dispara para {platform} na data escolhida
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                <div className="sm:col-span-8">
                  <input
                    aria-label="Data e horário de agendamento"
                    type="datetime-local"
                    value={scheduledDate}
                    onChange={(e) => setScheduledDate(e.target.value)}
                    className="w-full text-xs font-semibold bg-background border border-border rounded-xl px-3 py-2.5 focus:border-purple-500 focus-visible:ring-2 focus-visible:ring-primary focus:outline-hidden"
                  />
                </div>
                <div className="sm:col-span-4">
                  <Button
                    type="button"
                    onClick={() => handleSubmit('scheduled')}
                    disabled={submitting}
                    className="w-full bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold rounded-xl h-10 px-3 gap-2 shadow-sm transition-all"
                  >
                    {submitting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Calendar className="w-4 h-4" />
                    )}
                    <span>{submitting ? 'Agendando...' : 'Agendar Post Agora'}</span>
                  </Button>
                </div>
              </div>

              <p className="text-[10px] text-muted-foreground leading-relaxed">
                O post será salvo na coleção{' '}
                <code className="font-mono bg-muted px-1 py-0.2 rounded">posts</code> e vinculado
                automaticamente à coleção{' '}
                <code className="font-mono bg-muted px-1 py-0.2 rounded">scheduled_posts</code>,
                aparecendo na grade do Calendário e na Fila Completa.
              </p>
            </div>

            {/* Ações Inferiores de Submissão - empilhamento responsivo a partir de 360px */}
            <div className="pt-4 border-t border-border/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => handleSubmit('draft')}
                  disabled={submitting}
                  className="w-full sm:w-auto text-xs font-semibold rounded-xl h-10 px-3 sm:px-4 gap-1.5 border-border hover:bg-muted justify-center"
                >
                  <Save className="w-4 h-4 text-muted-foreground shrink-0" />
                  <span>Salvar Rascunho</span>
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setSaveTemplateOpen(true)}
                  className="w-full sm:w-auto text-xs font-semibold rounded-xl h-10 px-2.5 sm:px-3 gap-1.5 border-dashed border-purple-500/40 text-purple-700 dark:text-purple-300 hover:bg-purple-500/10 justify-center"
                >
                  <Bookmark className="w-3.5 h-3.5 shrink-0" />
                  <span>Como Modelo</span>
                </Button>
              </div>

              <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCollaborationOpen(true)}
                  className="w-full sm:w-auto text-xs font-semibold rounded-xl h-10 px-2.5 sm:px-3.5 gap-1.5 border-border hover:bg-muted justify-center"
                >
                  <Users className="w-4 h-4 text-purple-600 shrink-0" />
                  <span>Colaborar</span>
                </Button>

                <Button
                  type="button"
                  onClick={() => handleSubmit('published')}
                  disabled={submitting}
                  className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl h-10 px-3 sm:px-4 gap-1.5 shadow-sm transition-all justify-center"
                >
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>{submitting ? 'Publicando...' : 'Publicar Agora'}</span>
                </Button>
              </div>
            </div>
          </Card>
        </div>

        {/* Pré-visualização / Canvas adaptativo com Proporção Real */}
        <div className={cn('space-y-3', studioOpen ? 'lg:col-span-4' : 'lg:col-span-5')}>
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
              <Eye className="w-3.5 h-3.5 text-purple-600" />
              Canvas Interativo ({platform})
            </span>
            <Badge
              variant="outline"
              className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full"
            >
              {displayRatio} &middot; {displayDimensions}
            </Badge>
          </div>

          <Card
            className={cn(
              'w-full max-w-sm mx-auto overflow-hidden rounded-2xl border-2 transition-all duration-300 shadow-xl flex flex-col justify-between',
              selectedTemplate ? 'border-purple-500/50' : 'border-border/80',
            )}
            style={{
              background: tplGradient || (tplBg ? tplBg : undefined),
              backgroundColor: tplBg || undefined,
            }}
          >
            {/* Topbar do Canvas: Marca + Rede */}
            <div
              className="p-3 border-b border-border/60 flex items-center justify-between backdrop-blur-xs"
              style={{
                borderColor: tplAccent ? `${tplAccent}30` : undefined,
                backgroundColor: tplBg ? 'rgba(0,0,0,0.2)' : undefined,
              }}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-7 h-7 rounded-full overflow-hidden bg-muted shrink-0 ring-2 ring-purple-500/20">
                  {selectedBrand?.logo ? (
                    <img
                      src={selectedBrand.logo}
                      alt={selectedBrand.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-purple-600 text-white text-[10px] font-black">
                      {selectedBrand?.name?.slice(0, 1) || 'B'}
                    </div>
                  )}
                </div>
                <div className="min-w-0">
                  <span
                    className="font-bold text-xs truncate block"
                    style={{ color: tplText || undefined }}
                  >
                    {selectedBrand?.name || 'Sua Marca'}
                  </span>
                  <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                    <PlatformIcon className="w-3 h-3" />
                    <span>{platform}</span>
                  </span>
                </div>
              </div>

              {selectedTemplate && (
                <Badge
                  className="text-[9px] font-bold px-2 py-0.5 rounded-md uppercase"
                  style={{ backgroundColor: `${tplAccent}30`, color: tplText || '#FFFFFF' }}
                >
                  {selectedTemplate.type}
                </Badge>
              )}
            </div>

            {/* Mídia / Arte Central na proporção correta */}
            <div
              className={cn(
                'w-full bg-muted/60 relative overflow-hidden flex items-center justify-center',
                previewRatioStyle,
              )}
            >
              <img
                src={fallbackMediaUrl}
                alt="Preview do post"
                className="w-full h-full object-cover"
              />

              {/* Overlay estilizado se template estiver ativo */}
              {selectedTemplate && (
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-black/30 p-4 flex flex-col justify-between pointer-events-none">
                  {tplStyles.badgeText && (
                    <span
                      className="self-start text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full text-white backdrop-blur-md"
                      style={{ backgroundColor: tplAccent }}
                    >
                      {tplStyles.badgeText}
                    </span>
                  )}

                  <div className="my-auto text-center space-y-1">
                    <p
                      className="text-sm font-black line-clamp-3 leading-snug drop-shadow-md"
                      style={{ color: tplText || '#FFFFFF' }}
                    >
                      {content || tplLayout.headline || 'Seu conteúdo impactante aqui'}
                    </p>
                  </div>

                  {/* Chamada para ação calibrada */}
                  <div className="flex justify-center pt-2">
                    <div
                      className="px-3.5 py-1.5 rounded-full text-[10px] font-black uppercase text-white shadow-md flex items-center gap-1"
                      style={{ backgroundColor: tplCtaColor }}
                    >
                      <span>{tplLayout.ctaText || 'SAIBA MAIS'}</span>
                      <ArrowRight className="w-3 h-3" />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Rodapé do Canvas com Legenda */}
            <CardContent
              className="p-3.5 space-y-2 border-t border-border/60"
              style={{
                borderColor: tplAccent ? `${tplAccent}30` : undefined,
                backgroundColor: tplBg ? 'rgba(0,0,0,0.15)' : undefined,
              }}
            >
              <p
                className="text-xs line-clamp-3 leading-relaxed whitespace-pre-line"
                style={{ color: tplText || undefined }}
              >
                <span className="font-bold mr-1">{selectedBrand?.name || 'Sua Marca'}:</span>
                {caption || content || 'A sua legenda gerada ou editada aparecerá aqui...'}
              </p>

              <div className="flex items-center justify-between text-[10px] text-muted-foreground pt-1 border-t border-border/40">
                <span>
                  {selectedTemplate ? `Modelo: ${selectedTemplate.name}` : 'Editor padrão'}
                </span>
                <span>{displayDimensions}</span>
              </div>
            </CardContent>
          </Card>

          <p className="text-[11px] text-muted-foreground text-center px-4">
            O post será salvo com o modelo vinculado e aparecerá imediatamente na Biblioteca com
            todos os metadados.
          </p>
        </div>

        {/* Painel lateral do Studio Agent (chat nativo) — ao lado do preview, sem substituir os modais */}
        {studioOpen && (
          <div className="lg:col-span-3 min-h-[560px] lg:max-h-[calc(100vh-3rem)] lg:sticky lg:top-6">
            <StudioAgentPanel
              className="h-full"
              contextHint={`Copiloto de criação · ${platform}`}
              onClose={() => setStudioOpen(false)}
            />
          </div>
        )}
      </div>

      {/* Modal de Assistente de IA */}
      <AIAssistantModal
        open={aiModalOpen}
        onOpenChange={setAiModalOpen}
        onApplyText={(text, hashtags) => {
          setCaption(text)
          if (hashtags) setCaption((prev) => `${prev}\n\n${hashtags.join(' ')}`.trim())
        }}
        platform={platform}
      />

      {/* Modal Seletor de Templates por Rede */}
      <TemplateSelector
        open={templateOpen}
        onOpenChange={setTemplateOpen}
        onSelect={handleTemplateSelect}
        initialNetwork={currentPlatformMeta.networkKey}
      />

      {/* Modal 'O que postar hoje?' */}
      <WhatToPostTodayModal
        open={whatToPostOpen}
        onOpenChange={setWhatToPostOpen}
        brandName={selectedBrand?.name || 'Sua Marca'}
        brandNiche={(selectedBrand as any)?.niche || (selectedBrand as any)?.segment || 'Geral'}
        brandTone={
          (selectedBrand as any)?.tone ||
          (selectedBrand as any)?.voice_tone ||
          'Profissional e dinâmico'
        }
        preferredFormats={
          (selectedBrand as any)?._raw?.visual_style?.includes('Formatos preferidos:')
            ? (selectedBrand as any)._raw.visual_style
                .split('Formatos preferidos:')[1]
                .split(',')
                .map((s: string) => s.trim())
                .filter(Boolean)
            : undefined
        }
        visualStyle={(selectedBrand as any)?._raw?.visual_style}
        network={platform}
        onApplyIdea={(idea: TodayPostIdea) => {
          setContent(idea.title)
          setCaption(idea.caption)
          toast({
            title: 'Ideia aplicada com sucesso!',
            description: `Título e legenda preenchidos com a sugestão estratégica da IA.`,
          })
        }}
      />

      {/* Painel: Gerar imagem com IA — a URL gerada entra SOMENTE em mediaPreviewUrl */}
      <Dialog open={aiImagePanelOpen} onOpenChange={setAiImagePanelOpen}>
        <DialogContent className="max-w-lg max-h-[80dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <Wand2 className="w-4 h-4 text-purple-600" />
              Gerar imagem com IA
            </DialogTitle>
            <DialogDescription>
              Descreva a imagem, escolha um estilo e clique em "Usar no post" para colocá-la na
              pré-visualização de mídia.
            </DialogDescription>
          </DialogHeader>
          <AiImagePanel onUseImage={(url) => setMediaPreviewUrl(url)} />
        </DialogContent>
      </Dialog>

      {/* Histórico de imagens geradas (ai_image_generations) */}
      <AiImageHistoryDialog
        open={aiHistoryOpen}
        onOpenChange={setAiHistoryOpen}
        onPick={(url) => setMediaPreviewUrl(url)}
      />

      {/* Templates de edição (edit_templates) — aplica estrutura sobre o rascunho */}
      <EditTemplatesDialog
        open={editTemplatesOpen}
        onOpenChange={setEditTemplatesOpen}
        draft={{ content, caption }}
        suggestedType={platform === 'TikTok' || platform === 'YouTube' ? 'shorts' : 'feed'}
        onApply={(next) => {
          if (next.content) setContent(next.content)
          if (next.caption) setCaption(next.caption)
        }}
      />

      {/* Gaveta/Modal de Rascunhos Salvos */}
      <SavedDraftsDrawer
        open={savedDraftsOpen}
        onOpenChange={setSavedDraftsOpen}
        currentDraftId={currentDraftId}
        onSelectDraft={(draft: SavedDraftItem) => {
          setCurrentDraftId(draft.id === 'local-session-draft' ? null : draft.id)
          autoCaptionRanRef.current = true // evita sobreescrita de legenda de rascunho
          if (draft.content) setContent(draft.content)
          if (draft.caption) setCaption(draft.caption)
          if (draft.platform) setPlatform(draft.platform)
          if (draft.brandId) setBrandId(draft.brandId)
          if (draft.mediaUrl) setMediaPreviewUrl(draft.mediaUrl)
          if (draft.templateId) {
            getTemplate(draft.templateId)
              .then((tpl) => {
                if (tpl) setSelectedTemplate(tpl as unknown as PostTemplate)
              })
              .catch(() => {})
          }
          toast({
            title: 'Rascunho retomado!',
            description: `Rascunho "${draft.title || draft.content.slice(0, 30)}..." carregado com sucesso no editor.`,
          })
        }}
      />

      {/* Modal Salvar Post como Template Próprio */}
      <SaveAsTemplateModal
        open={saveTemplateOpen}
        onOpenChange={setSaveTemplateOpen}
        currentContent={content}
        currentCaption={caption}
        currentPlatform={platform}
        onSaved={(tpl) => {
          setSelectedTemplate(tpl)
          toast({
            title: 'Modelo salvo!',
            description: `O post foi transformado no modelo "${tpl.name}" e está disponível no catálogo.`,
          })
        }}
      />

      {/* Modal de Colaboração e Revisão no Post */}
      <PostCollaborationModal
        open={collaborationOpen}
        onOpenChange={setCollaborationOpen}
        postId={publishedPostId || currentDraftId}
        postTitle={content || caption?.slice(0, 40) || 'Post em criação'}
        currentReviewerId={assignedReviewerId}
        currentReviewerName={assignedReviewerName}
        onReviewerAssigned={(revId, revName) => {
          setAssignedReviewerId(revId)
          setAssignedReviewerName(revName)
          toast({
            title: 'Revisor vinculado!',
            description: `${revName} agora pode revisar e aprovar este post.`,
          })
        }}
      />

      {/* Feedback de Agendamento Concluído */}
      {scheduleSuccessModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-card border border-purple-500/20 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 text-center">
            <div className="w-14 h-14 rounded-2xl bg-purple-600/10 text-purple-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div className="space-y-1">
              <h3 className="text-lg font-black tracking-tight text-foreground">
                Publicação Agendada com Sucesso!
              </h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                O post para{' '}
                <strong className="text-foreground">{scheduleSuccessModal.network}</strong> está
                programado para{' '}
                <strong className="text-foreground">
                  {new Date(scheduleSuccessModal.date).toLocaleString('pt-BR')}
                </strong>
                . Ele já aparece na sua grade de agendamentos e na Fila Completa.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2 pt-2">
              <Button
                variant="outline"
                onClick={() => setScheduleSuccessModal(null)}
                className="flex-1 rounded-xl text-xs h-10"
              >
                Continuar no Criador
              </Button>
              <Button
                onClick={() => navigate('/app/calendar')}
                className="flex-1 rounded-xl text-xs h-10 bg-purple-600 hover:bg-purple-700 text-white gap-1.5"
              >
                <Calendar className="w-4 h-4" />
                Ver no Calendário
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
