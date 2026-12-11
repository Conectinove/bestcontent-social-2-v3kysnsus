/**
 * 0284 — notifications.type recebe 'course_completed' (idempotente).
 *
 * Novo valor no enum do campo `type` da coleção notifications, usado pelo hook
 * course_completion_notify.js: quando o progresso do aluno chega a 100% ele
 * recebe "Parabéns! Você concluiu o curso 🎉" na central de notificações.
 *
 * Padrões do projeto: seleção por condição, no-op em banco vazio, campos
 * planos {name, type} (SelectField: mutar `values` com push, NUNCA
 * reatribuir — v0.0.145–0.150), record.id e não .getId().
 */
migrate(
  (app) => {
    let col
    try {
      col = app.findCollectionByNameOrId('notifications')
    } catch (_) {
      console.log('0284: coleção notifications não existe — no-op')
      return
    }

    const field = col.fields.getByName('type')
    if (!field) {
      console.log('0284: campo type não encontrado — no-op')
      return
    }

    if (!field.values.includes('course_completed')) {
      field.values.push('course_completed')
      app.save(col)
      console.log('0284: notifications.type += course_completed')
    }
  },
  (app) => {
    // Down: remove o valor se presente.
    try {
      const col = app.findCollectionByNameOrId('notifications')
      const field = col.fields.getByName('type')
      if (!field) return
      const idx = field.values.indexOf('course_completed')
      if (idx !== -1) {
        field.values.splice(idx, 1)
        app.save(col)
      }
    } catch (_) {
      // banco vazio / coleção ausente — no-op
    }
  },
)
