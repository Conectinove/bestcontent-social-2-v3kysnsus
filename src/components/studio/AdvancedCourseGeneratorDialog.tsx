import { useCallback, useState } from 'react'
import { Loader2, RefreshCw, Sparkles, Wand2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Slider } from '@/components/ui/slider'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { toast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'
import {
  generateCourseStructure,
  generatedToModules,
  regenerateModule,
  type CourseGenerationProgress,
  type CourseGenerationResult,
} from '@/services/course-structure-ai'
import type { SecondBrainModule } from '@/services/second-brain'

/**
 * AdvancedCourseGeneratorDialog — frente 2: fluxo de geração avançada de
 * curso dentro do editor MagicAuthor. Tema/objetivo → IA (agente nativo
 * studio-agent) → estrutura completa (módulos + aulas) editável, com
 * progresso por estágio e regeneração de módulo específico.
 */

interface AdvancedCourseGeneratorDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Título atual do documento — sugestão inicial de tema. */
  docTitle?: string
  onApply: (modules: SecondBrainModule[], result: CourseGenerationResult) => void
}

export function AdvancedCourseGeneratorDialog({
  open,
  onOpenChange,
  docTitle,
  onApply,
}: AdvancedCourseGeneratorDialogProps) {
  const [topic, setTopic] = useState(docTitle || '')
  const [audience, setAudience] = useState('')
  const [moduleCount, setModuleCount] = useState(4)
  const [generating, setGenerating] = useState(false)
  const [progress, setProgress] = useState<CourseGenerationProgress | null>(null)
  const [result, setResult] = useState<CourseGenerationResult | null>(null)
  const [regeneratingIdx, setRegeneratingIdx] = useState<number | null>(null)

  const handleGenerate = useCallback(async () => {
    if (!topic.trim()) {
      toast({
        title: 'Informe o tema do curso',
        description: 'Ex.: "Elétrica predial básica para iniciantes".',
        variant: 'destructive',
      })
      return
    }
    setGenerating(true)
    setResult(null)
    try {
      const generated = await generateCourseStructure(
        { topic: topic.trim(), audience: audience.trim() || undefined, moduleCount },
        setProgress,
      )
      setResult(generated)
      setProgress({
        stage: 'done',
        label: 'Estrutura pronta!',
        modulesDone: generated.modules.length,
        modulesTotal: generated.modules.length,
      })
      toast({
        title: 'Estrutura gerada',
        description: `${generated.modules.length} módulos prontos para revisão.`,
      })
    } catch (err) {
      toast({
        title: 'Não foi possível gerar agora',
        description: err instanceof Error ? err.message : 'Tente novamente em instantes.',
        variant: 'destructive',
      })
      setProgress(null)
    } finally {
      setGenerating(false)
    }
  }, [topic, audience, moduleCount])

  const handleRegenerateModule = useCallback(
    async (idx: number) => {
      if (!result) return
      setRegeneratingIdx(idx)
      try {
        const fresh = await regenerateModule(result.modules[idx].title, topic.trim())
        setResult({
          ...result,
          modules: result.modules.map((m, i) => (i === idx ? fresh : m)),
        })
        toast({ title: 'Módulo regenerado', description: fresh.title })
      } catch (err) {
        toast({
          title: 'Falha ao regerar o módulo',
          description: err instanceof Error ? err.message : 'Tente novamente.',
          variant: 'destructive',
        })
      } finally {
        setRegeneratingIdx(null)
      }
    },
    [result, topic],
  )

  const handleApply = useCallback(() => {
    if (!result) return
    onApply(generatedToModules(result), result)
    toast({
      title: 'Estrutura aplicada ao editor',
      description: 'Revise títulos, durações e publique as aulas quando quiser.',
    })
    onOpenChange(false)
    setResult(null)
    setProgress(null)
  }, [result, onApply, onOpenChange])

  const stageLabel = progress?.label || ''

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[85dvh] overflow-y-auto rounded-3xl border-purple-500/30 bg-slate-950 text-slate-100">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-black">
            <Wand2 className="h-5 w-5 text-purple-400" aria-hidden />
            Geração avançada de curso
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-400">
            Descreva o tema/objetivo: a IA cria a estrutura completa — módulos e aulas com títulos,
            descrições e duração — pronta para editar no MagicAuthor.
          </DialogDescription>
        </DialogHeader>

        {!result ? (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="course-topic" className="text-xs font-bold text-slate-300">
                Tema ou objetivo do curso
              </Label>
              <Textarea
                id="course-topic"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                rows={3}
                placeholder="Ex.: Formação de eletricista predial — do zero à instalação residencial segura"
                className="rounded-xl border-slate-700 bg-slate-900 text-sm text-white placeholder:text-slate-500"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="course-audience" className="text-xs font-bold text-slate-300">
                Público-alvo (opcional)
              </Label>
              <Input
                id="course-audience"
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
                placeholder="Ex.: iniciantes absolutos"
                className="rounded-xl border-slate-700 bg-slate-900 text-sm text-white placeholder:text-slate-500"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-xs font-bold text-slate-300">
                Quantidade de módulos:{' '}
                <span className="text-purple-300 tabular-nums">{moduleCount}</span>
              </Label>
              <Slider
                value={[moduleCount]}
                min={2}
                max={8}
                step={1}
                onValueChange={(v) => setModuleCount(v[0] ?? 4)}
                aria-label="Quantidade de módulos"
              />
            </div>

            <Button
              onClick={handleGenerate}
              disabled={generating}
              className="w-full rounded-xl bg-purple-600 font-bold text-white hover:bg-purple-500"
            >
              {generating ? (
                <>
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden />
                  Gerando…
                </>
              ) : (
                <>
                  <Sparkles className="mr-1.5 h-4 w-4" aria-hidden />
                  Gerar estrutura completa
                </>
              )}
            </Button>
            {generating && stageLabel && (
              <p
                className="text-center text-xs font-semibold text-purple-300"
                role="status"
                aria-live="polite"
              >
                {stageLabel}
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="rounded-2xl border border-purple-500/30 bg-purple-950/40 p-3">
              <p className="text-sm font-black text-white">{result.title}</p>
              {result.description && (
                <p className="mt-0.5 text-xs text-purple-200/80">{result.description}</p>
              )}
              <p className="mt-1 text-[11px] font-bold uppercase tracking-wider text-purple-300">
                {result.modules.length} módulos ·{' '}
                {result.modules.reduce((acc, m) => acc + m.lessons.length, 0)} aulas
              </p>
            </div>

            <ul className="space-y-2" aria-label="Módulos gerados">
              {result.modules.map((mod, idx) => (
                <li
                  key={`${mod.title}-${idx}`}
                  className="rounded-xl border border-slate-800 bg-slate-900/60 p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-black uppercase tracking-wider text-purple-300">
                        Módulo {idx + 1}
                      </p>
                      <p className="truncate text-sm font-bold text-white">{mod.title}</p>
                      {mod.description && (
                        <p className="truncate text-[11px] text-slate-400">{mod.description}</p>
                      )}
                    </div>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 shrink-0 text-slate-400 hover:text-purple-300"
                      disabled={regeneratingIdx === idx}
                      aria-label={`Regerar módulo ${idx + 1}`}
                      onClick={() => void handleRegenerateModule(idx)}
                    >
                      {regeneratingIdx === idx ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                      ) : (
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden />
                      )}
                    </Button>
                  </div>
                  <ul className={cn('mt-1.5 space-y-1 border-l border-purple-500/30 pl-3')}>
                    {mod.lessons.map((lesson, lIdx) => (
                      <li key={lIdx} className="text-[11px] text-slate-300">
                        <span className="font-bold text-slate-200">{lIdx + 1}.</span> {lesson.title}
                        {lesson.duration_min > 0 && (
                          <span className="ml-1 text-slate-500">· {lesson.duration_min} min</span>
                        )}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>

            <div className="flex gap-2 pt-1">
              <Button
                variant="outline"
                className="flex-1 rounded-xl border-slate-700 text-slate-300 hover:bg-slate-800"
                onClick={() => {
                  setResult(null)
                  setProgress(null)
                }}
              >
                <X className="mr-1 h-4 w-4" aria-hidden />
                Descartar
              </Button>
              <Button
                className="flex-1 rounded-xl bg-purple-600 font-bold text-white hover:bg-purple-500"
                onClick={handleApply}
              >
                Aplicar no editor
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

export default AdvancedCourseGeneratorDialog
