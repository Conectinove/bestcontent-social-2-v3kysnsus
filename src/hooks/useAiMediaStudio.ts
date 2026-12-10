/**
 * Estado e motor do AI Media Studio (/app/studio):
 * - tema do app via useGlobalAppTheme (mesmo motor do Header/Layout: temas,
 *   escopo, rede social ativa e applyNetworkAccent — aplicar + persistir)
 * - modo de janela (normal/maximizado) persistido
 * - criações recentes (studio_creations) + geração de mídia
 * Nenhuma lógica de IA aqui: quem gera é src/services/ai-studio.ts
 * (API externa quando configurada + fallback local) e o agente de designer
 * é o StudioAgentPanel (/backend/v1/ai/studio-chat).
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  createStudioMedia,
  deleteStudioCreation,
  getStudioCreations,
  STUDIO_MODELS,
  type StudioCreationRecord,
  type StudioMediaType,
  type StudioQualityTier,
} from '@/services/ai-studio'
import type { Brand } from '@/types'
import { useAuth } from '@/context/AuthContext'
import { useGlobalAppTheme } from '@/hooks/use-global-app-theme'

export type StudioTab = StudioMediaType

export const STUDIO_TABS: { id: StudioTab; label: string }[] = [
  { id: 'geral', label: 'Geral' },
  { id: 'video', label: 'Vídeo' },
  { id: 'image', label: 'Imagem' },
  { id: 'audio', label: 'Áudio' },
  { id: '3d', label: '3D' },
]

export const ASPECT_RATIOS = ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9'] as const

const GENERATION_MIN_MS = 400

export function useAiMediaStudio(brands: Brand[]) {
  const { user } = useAuth()

  // Motor de tema do app (idêntico ao do Header) — preserva os presets de
  // tema por rede (applyNetworkAccent aplica + persiste o accent).
  const appTheme = useGlobalAppTheme(brands)

  // Modo de janela (normal/maximizado)
  const [windowMode, setWindowMode] = useState<'normal' | 'maximized'>(() => {
    try {
      return localStorage.getItem('midiaviva_studio_window_mode') === 'maximized'
        ? 'maximized'
        : 'normal'
    } catch {
      return 'normal'
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem('midiaviva_studio_window_mode', windowMode)
    } catch {
      /* armazenamento indisponível: modo fica só em memória */
    }
  }, [windowMode])

  // Gerador
  const [activeTab, setActiveTab] = useState<StudioTab>('geral')
  const [prompt, setPrompt] = useState('')
  const [selectedModelId, setSelectedModelId] = useState<string>(STUDIO_MODELS.geral[0]?.id || '')
  const [aspectRatio, setAspectRatio] = useState<string>('16:9')
  const [stylePreset, setStylePreset] = useState('')
  const [qualityTier, setQualityTier] = useState<StudioQualityTier>('padrao')
  const [isGenerating, setIsGenerating] = useState(false)
  const [generateError, setGenerateError] = useState<string | null>(null)
  const clearGenerateError = useCallback(() => setGenerateError(null), [])

  // Galeria
  const [creations, setCreations] = useState<StudioCreationRecord[]>([])
  const [isLoadingCreations, setIsLoadingCreations] = useState(true)
  const [creationsError, setCreationsError] = useState<string | null>(null)

  const loadCreations = useCallback(async () => {
    setIsLoadingCreations(true)
    setCreationsError(null)
    try {
      const list = await getStudioCreations(user?.id)
      setCreations(list)
    } catch {
      setCreationsError('Não foi possível carregar suas criações. Tente novamente.')
    } finally {
      setIsLoadingCreations(false)
    }
  }, [user?.id])

  useEffect(() => {
    if (!user?.id) return
    loadCreations()
  }, [user?.id, loadCreations])

  const models = useMemo(() => STUDIO_MODELS[activeTab] ?? STUDIO_MODELS.geral, [activeTab])

  // Garante um modelo válido da aba ativa ao trocar de aba
  useEffect(() => {
    if (!models.some((m) => m.id === selectedModelId)) {
      setSelectedModelId(models[0]?.id || '')
    }
  }, [models, selectedModelId])

  const selectedModel = useMemo(
    () => models.find((m) => m.id === selectedModelId) || models[0],
    [models, selectedModelId],
  )

  const generate = useCallback(async () => {
    if (!user?.id || !prompt.trim() || isGenerating || !selectedModel) return false
    setIsGenerating(true)
    setGenerateError(null)
    const startedAt = Date.now()
    try {
      const created = await createStudioMedia({
        userId: user.id,
        type: activeTab,
        prompt: prompt.trim(),
        model: selectedModel,
        qualityTier,
        aspectRatio: activeTab === 'audio' || activeTab === '3d' ? undefined : aspectRatio,
        stylePreset: stylePreset.trim() || undefined,
      })
      // createStudioMedia retorna { creation, postSyncedId, isExternalApi }
      setCreations((prev) => [created.creation, ...prev].slice(0, 24))
      setPrompt('')
      setStylePreset('')
      return true
    } catch (e) {
      setGenerateError(
        e instanceof Error && e.message
          ? `Falha na geração: ${e.message}`
          : 'Falha na geração da mídia. Tente novamente.',
      )
      return false
    } finally {
      // evita flash de loading em respostas instantâneas
      const elapsed = Date.now() - startedAt
      const wait = Math.max(0, GENERATION_MIN_MS - elapsed)
      window.setTimeout(() => setIsGenerating(false), wait)
    }
  }, [
    user?.id,
    prompt,
    isGenerating,
    selectedModel,
    activeTab,
    qualityTier,
    aspectRatio,
    stylePreset,
  ])

  const removeCreation = useCallback(
    async (creation: StudioCreationRecord) => {
      if (creation.id.startsWith('studio-local-')) {
        setCreations((prev) => prev.filter((c) => c.id !== creation.id))
        return
      }
      // Otimista: remove da UI primeiro; falha de rede restaura a lista.
      const snapshot = creations
      setCreations((prev) => prev.filter((c) => c.id !== creation.id))
      try {
        await deleteStudioCreation(creation.id)
      } catch {
        setCreations(snapshot)
      }
    },
    [creations],
  )

  return {
    // tema (mesmo motor do Header — NetworkThemePresets preservado)
    appTheme,
    // janela
    windowMode,
    toggleMaximize: () => setWindowMode((m) => (m === 'maximized' ? 'normal' : 'maximized')),
    // gerador
    activeTab,
    setActiveTab,
    prompt,
    setPrompt,
    models,
    selectedModelId,
    setSelectedModelId,
    selectedModel,
    aspectRatio,
    setAspectRatio,
    stylePreset,
    setStylePreset,
    qualityTier,
    setQualityTier,
    isGenerating,
    generateError,
    setGenerateError,
    clearGenerateError,
    generate,
    // galeria
    creations,
    isLoadingCreations,
    creationsError,
    reloadCreations: loadCreations,
    removeCreation,
  }
}

export default useAiMediaStudio
