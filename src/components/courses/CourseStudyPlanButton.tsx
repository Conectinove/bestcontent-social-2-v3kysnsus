import { BookOpen, Download } from 'lucide-react'
import { Button } from '@/components/ui/button'

/**
 * PLANO DE ESTUDO EM PDF (client-side, janela de impressão): capa com
 * título/instrutor, explicação da distribuição pelas aulas/semana (meta),
 * lista das aulas em ordem com checklist e dicas de estudo — branding
 * MidiaViva (violeta/rosa). window.print é o padrão mais confiável aqui
 * (mesma abordagem do certificado visual).
 */

export interface CourseStudyPlanButtonProps {
  courseTitle: string
  instrutor?: string
  items: { key: string; title: string }[]
  /** Meta semanal do aluno (aulas/semana) — usado no cálculo de semanas. */
  weeklyGoal?: number | null
  /** Aulas já concluídas (keys) — vêm marcadas no checklist impresso. */
  completedItems?: string[]
  className?: string
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function buildStudyPlanHtml(opts: {
  courseTitle: string
  instrutor?: string
  items: { key: string; title: string }[]
  weeklyGoal?: number | null
  completedItems?: string[]
}): string {
  const { courseTitle, instrutor, items, weeklyGoal, completedItems } = opts
  const total = items.length
  const doneSet = new Set(completedItems || [])
  const done = items.filter((it) => doneSet.has(it.key)).length
  const goal = weeklyGoal && weeklyGoal > 0 ? weeklyGoal : 3
  const remaining = Math.max(0, total - done)
  const weeks = goal > 0 ? Math.max(1, Math.ceil(remaining / goal)) : 1
  const perWeek = goal
  const today = new Date().toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  })

  const rows = items
    .map((it, idx) => {
      const checked = doneSet.has(it.key)
      return (
        '<tr>' +
        '<td style="width:36px;padding:6px 8px;border-bottom:1px solid #e9d5ff;color:#7c3aed;font-weight:bold;">' +
        (idx + 1) +
        '</td>' +
        '<td style="width:32px;padding:6px 8px;border-bottom:1px solid #e9d5ff;font-size:16px;color:' +
        (checked ? '#7c3aed' : '#c4b5fd') +
        ';">' +
        (checked ? '☑' : '☐') +
        '</td>' +
        '<td style="padding:6px 8px;border-bottom:1px solid #e9d5ff;color:#1f2937;' +
        (checked ? 'text-decoration:line-through;color:#9ca3af;' : '') +
        '">' +
        escapeHtml(it.title || 'Aula ' + (idx + 1)) +
        '</td></tr>'
      )
    })
    .join('')

  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8" />
<title>Plano de estudo — ${escapeHtml(courseTitle)}</title>
<style>
  @page { margin: 14mm; }
  body { font-family: Arial, Helvetica, sans-serif; color: #1f2937; margin: 0; }
  .cover { background: linear-gradient(135deg,#7c3aed,#db2777); color:#fff;
           padding: 28px; border-radius: 14px; margin-bottom: 24px; }
  .cover h1 { margin: 0 0 6px; font-size: 24px; }
  .cover p { margin: 0; opacity: .9; font-size: 13px; }
  h2 { color:#7c3aed; font-size:15px; margin: 22px 0 8px; }
  p { font-size: 13px; line-height: 1.6; }
  table { width:100%; border-collapse: collapse; font-size: 12px; }
  .tips li { font-size: 12px; line-height: 1.7; margin-bottom: 4px; }
  .footer { margin-top: 26px; font-size: 10px; color:#9ca3af; text-align:center; }
  .badge { display:inline-block; background:#f3e8ff; color:#7c3aed; border-radius:999px;
           padding:3px 10px; font-size:11px; font-weight:bold; margin-right:6px; }
</style></head>
<body>
  <div class="cover">
    <h1>📚 Plano de estudo</h1>
    <h1 style="font-size:18px;">${escapeHtml(courseTitle)}</h1>
    <p>${instrutor ? 'Instrutor: ' + escapeHtml(instrutor) + ' · ' : ''}MidiaViva.ai · Gerado em ${today}</p>
  </div>

  <h2>Seu plano, explicado</h2>
  <p>
    Este curso tem <strong>${total}</strong> aula${total === 1 ? '' : 's'} e você já concluiu
    <strong>${done}</strong> (${total > 0 ? Math.round((done / total) * 100) : 0}%).
    ${
      remaining === 0
        ? '🎉 Você já concluiu todas as aulas — parabéns!'
        : `Com sua meta de <strong>${perWeek} aula${perWeek === 1 ? '' : 's'} por semana</strong>, você conclui as ${remaining} aula${remaining === 1 ? '' : 's'} restantes em <strong>~${weeks} semana${weeks === 1 ? '' : 's'}</strong>.`
    }
  </p>
  <p>
    <span class="badge">Meta: ${perWeek} aulas/semana</span>
    <span class="badge">Restam: ${remaining} aulas</span>
    <span class="badge">Previsão: ${weeks} semana${weeks === 1 ? '' : 's'}</span>
  </p>

  <h2>Aulas (em ordem) — marque conforme avançar</h2>
  <table><tbody>${rows || '<tr><td>Nenhuma aula cadastrada neste curso.</td></tr>'}</tbody></table>

  <h2>Dicas de estudo</h2>
  <ul class="tips">
    <li>Estude em blocos curtos (25–30 min) com pausas — funciona melhor que uma maratona.</li>
    <li>Reserve dias fixos na semana (ex.: seg/qua/sex) para não deixar acumular.</li>
    <li>Anote 1 ideia por aula e aplique no mesmo dia — é o que fixa o conteúdo.</li>
    <li>Companheiro de estudo: conte para alguém o que aprendeu; ensinar consolida.</li>
    <li>Se perder um dia, não compense em dobro: retome no ritmo da sua meta.</li>
  </ul>

  <p class="footer">Gerado pelo MidiaViva.ai — portal de formação em comunicação e mídia.</p>
</body></html>`
}

export function CourseStudyPlanButton({
  courseTitle,
  instrutor,
  items,
  weeklyGoal,
  completedItems,
  className,
}: CourseStudyPlanButtonProps) {
  const openStudyPlan = () => {
    const html = buildStudyPlanHtml({ courseTitle, instrutor, items, weeklyGoal, completedItems })
    const w = window.open('', '_blank', 'width=840,height=1000')
    if (!w) return
    w.document.open()
    w.document.write(html)
    w.document.close()
    w.focus()
    // Aguarda o layout assentar antes de imprimir.
    setTimeout(() => {
      try {
        w.print()
      } catch {
        /* usuário imprime manualmente (Ctrl+P) */
      }
    }, 350)
  }

  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      className={className || 'rounded-xl'}
      onClick={openStudyPlan}
    >
      <Download className="mr-1.5 h-4 w-4" aria-hidden />
      <BookOpen className="hidden" aria-hidden />
      Plano de estudo (PDF)
    </Button>
  )
}
