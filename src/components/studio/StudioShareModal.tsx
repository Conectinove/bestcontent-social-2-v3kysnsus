/**
 * Modal "Compartilhar criação" do Studio (/app/studio): publica no feed da
 * comunidade (rota server-side /backend/v1/studio/share-to-feed, pois
 * community_topics é admin-only no cliente) e salva na biblioteca (coleção
 * posts com origin='studio', padrão da migration 0077).
 * Também permite AGENDAR o compartilhamento para data/hora futura: grava
 * share_status='scheduled' na criação e o cron process_studio_scheduled_shares
 * (hooks/studio_scheduled_shares.js) executa no horário.
 */
import { useEffect, useState } from 'react'
import { BookPlus, CalendarClock, Loader2, Repeat, Share2, Users } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/hooks/use-toast'
import {
  scheduleStudioShare,
  saveStudioCreationToLibrary,
  shareStudioCreationToFeed,
} from '@/services/studio-collaboration'
import type { StudioCreationRecord } from '@/services/ai-studio'

interface StudioShareModalProps {
  open: boolean
  onOpenChange: (v: boolean) => void
  creation: StudioCreationRecord | null
  /** Chamado depois de compartilhar/salvar — a página pode recarregar a galeria. */
  onDone?: () => void
}

/** Mínimo agendável: 5 minutos no futuro (valor do input datetime-local). */
function minScheduleValue(): string {
  const d = new Date(Date.now() + 5 * 60 * 1000)
  d.setSeconds(0, 0)
  const pad = (n: number) => String(n).padStart(2, '0')
  return (
    d.getFullYear() +
    '-' +
    pad(d.getMonth() + 1) +
    '-' +
    pad(d.getDate()) +
    'T' +
    pad(d.getHours()) +
    ':' +
    pad(d.getMinutes())
  )
}

export function StudioShareModal({ open, onOpenChange, creation, onDone }: StudioShareModalProps) {
  const [toFeed, setToFeed] = useState(true)
  const [toLibrary, setToLibrary] = useState(true)
  const [comment, setComment] = useState('')
  const [busy, setBusy] = useState(false)
  const [alreadyInFeed, setAlreadyInFeed] = useState(false)
  const [schedule, setSchedule] = useState(false)
  const [scheduleAt, setScheduleAt] = useState('')
  const [recurrence, setRecurrence] = useState<'none' | 'weekly' | 'monthly'>('none')
  const { toast } = useToast()

  useEffect(() => {
    if (open) {
      setComment('')
      setAlreadyInFeed(Boolean(creation?.shared_to_feed))
      setSchedule(false)
      setScheduleAt('')
      setRecurrence('none')
    }
  }, [open, creation])

  const isLocal = Boolean(creation && creation.id.startsWith('studio-local-'))
  const canSubmit =
    !busy && !isLocal && (toFeed || toLibrary) && !(toFeed && alreadyInFeed && !toLibrary)

  const handleShare = async () => {
    if (!creation) return
    setBusy(true)
    try {
      // ---- Modo agendado: uma única chamada server-side grava o agendamento.
      if (schedule) {
        const when = scheduleAt ? new Date(scheduleAt) : null
        if (!when || isNaN(when.getTime()) || when.getTime() <= Date.now()) {
          toast({
            title: 'Agendamento inválido',
            description: 'Escolha uma data e hora futuras para agendar o compartilhamento.',
            variant: 'destructive',
          })
          return
        }
        await scheduleStudioShare(
          creation,
          when,
          { toFeed, toLibrary },
          comment,
          recurrence === 'none' ? '' : recurrence,
        )
        toast({
          title: 'Compartilhamento agendado!',
          description:
            'Será publicado em ' +
            when.toLocaleString('pt-BR', {
              day: '2-digit',
              month: '2-digit',
              hour: '2-digit',
              minute: '2-digit',
            }) +
            (recurrence === 'weekly'
              ? ', e semanalmente a partir daí.'
              : recurrence === 'monthly'
                ? ', e mensalmente a partir daí.'
                : '.'),
        })
        onOpenChange(false)
        onDone?.()
        return
      }

      // ---- Modo imediato (fluxo de sempre).
      const errors: string[] = []
      if (toFeed && !isLocal) {
        try {
          const res = await shareStudioCreationToFeed(creation, comment)
          if (res?.alreadyShared) setAlreadyInFeed(true)
        } catch {
          errors.push('não foi possível publicar no feed')
        }
      }
      if (toLibrary && !isLocal) {
        try {
          await saveStudioCreationToLibrary(creation)
        } catch {
          errors.push('não foi possível salvar na biblioteca')
        }
      }
      if (isLocal) {
        errors.push('esta criação ainda não foi sincronizada com o servidor')
      }
      if (errors.length > 0) {
        toast({
          title: 'Compartilhamento parcial',
          description: errors.join('; ') + '.',
          variant: 'destructive',
        })
      } else {
        toast({
          title: 'Criação compartilhada!',
          description:
            toFeed && toLibrary
              ? 'Publicada no feed e salva na biblioteca.'
              : toFeed
                ? 'Publicada no feed da comunidade.'
                : 'Salva na sua biblioteca.',
        })
        onOpenChange(false)
        onDone?.()
      }
    } catch (err) {
      toast({
        title: 'Erro ao compartilhar',
        description: err instanceof Error ? err.message : 'Tente novamente em instantes.',
        variant: 'destructive',
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Share2 className="h-4 w-4 text-primary" />
            Compartilhar criação
          </DialogTitle>
          <DialogDescription>
            {creation?.title || creation?.prompt
              ? `"${(creation?.title || creation?.prompt || '').slice(0, 80)}"`
              : 'Escolha onde publicar esta mídia.'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="flex items-start justify-between gap-3 rounded-lg border border-border/60 p-3">
            <div className="space-y-0.5">
              <Label htmlFor="share-feed" className="flex items-center gap-1.5 text-sm">
                <Users className="h-3.5 w-3.5 text-primary" />
                Publicar no feed
              </Label>
              <p className="text-xs text-muted-foreground">
                {alreadyInFeed
                  ? 'Esta criação já foi publicada no feed.'
                  : 'Cria um tópico na comunidade com a mídia e o comentário abaixo.'}
              </p>
            </div>
            <Switch
              id="share-feed"
              checked={toFeed}
              onCheckedChange={setToFeed}
              disabled={alreadyInFeed || isLocal}
              aria-label="Publicar no feed da comunidade"
            />
          </div>

          <div className="flex items-start justify-between gap-3 rounded-lg border border-border/60 p-3">
            <div className="space-y-0.5">
              <Label htmlFor="share-library" className="flex items-center gap-1.5 text-sm">
                <BookPlus className="h-3.5 w-3.5 text-primary" />
                Salvar na biblioteca
              </Label>
              <p className="text-xs text-muted-foreground">
                Adiciona à biblioteca como rascunho com origem "studio".
              </p>
            </div>
            <Switch
              id="share-library"
              checked={toLibrary}
              onCheckedChange={setToLibrary}
              disabled={isLocal}
              aria-label="Salvar na biblioteca"
            />
          </div>

          {(toFeed && !alreadyInFeed) || (schedule && toLibrary) ? (
            <div className="space-y-1.5">
              <Label htmlFor="share-comment" className="text-xs">
                Comentário do post (opcional)
              </Label>
              <Textarea
                id="share-comment"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Escreva o texto que acompanha a mídia no feed…"
                rows={3}
                className="text-sm"
                maxLength={500}
              />
            </div>
          ) : null}

          {/* Agendar: grava o agendamento e o cron publica no horário */}
          <div className="rounded-lg border border-border/60 p-3 space-y-2">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-0.5">
                <Label htmlFor="share-schedule" className="flex items-center gap-1.5 text-sm">
                  <CalendarClock className="h-3.5 w-3.5 text-primary" />
                  Agendar
                </Label>
                <p className="text-xs text-muted-foreground">
                  Publica automaticamente na data e hora escolhidas.
                </p>
              </div>
              <Switch
                id="share-schedule"
                checked={schedule}
                onCheckedChange={setSchedule}
                disabled={isLocal}
                aria-label="Agendar compartilhamento"
              />
            </div>
            {schedule && (
              <div className="space-y-1.5">
                <Label htmlFor="share-schedule-at" className="text-xs">
                  Data e hora
                </Label>
                <Input
                  id="share-schedule-at"
                  type="datetime-local"
                  value={scheduleAt}
                  min={minScheduleValue()}
                  onChange={(e) => setScheduleAt(e.target.value)}
                  autoComplete="off"
                />
                <div className="space-y-1.5 pt-1">
                  <Label htmlFor="share-recurrence" className="flex items-center gap-1.5 text-xs">
                    <Repeat className="h-3 w-3 text-primary" />
                    Repetir
                  </Label>
                  <select
                    id="share-recurrence"
                    value={recurrence}
                    onChange={(e) => setRecurrence(e.target.value as 'none' | 'weekly' | 'monthly')}
                    className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs focus-visible:border-ring focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    <option value="none">Não repetir</option>
                    <option value="weekly">Semanalmente</option>
                    <option value="monthly">Mensalmente</option>
                  </select>
                  {recurrence !== 'none' && (
                    <p className="text-[11px] text-muted-foreground">
                      {recurrence === 'weekly'
                        ? 'O compartilhamento se repete a cada 7 dias, no mesmo horário.'
                        : 'O compartilhamento se repete a cada mês, no mesmo dia e horário.'}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>

          {isLocal && (
            <p className="rounded-md bg-destructive/10 p-2 text-xs text-destructive">
              Esta criação ainda não foi sincronizada com o servidor — gere-a novamente para
              compartilhar.
            </p>
          )}
        </div>

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            type="button"
            size="sm"
            className="gap-1.5"
            disabled={busy || !canSubmit || (schedule && !scheduleAt)}
            onClick={handleShare}
          >
            {busy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : schedule ? (
              <CalendarClock className="h-3.5 w-3.5" />
            ) : (
              <Share2 className="h-3.5 w-3.5" />
            )}
            {schedule ? 'Agendar' : 'Compartilhar'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

export default StudioShareModal
