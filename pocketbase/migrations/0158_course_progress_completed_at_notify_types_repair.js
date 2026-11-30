/// <reference path="../pb_data/types.d.ts" />
/**
 * Migration 0158 — REPARO FINAL das partes da 0156 que não persistiram.
 *
 * A 0157 rodou com o padrão push in-place / new Field genérico e o JSVM
 * ignorou as mudanças silenciosamente (mesmo comportamento das 0138/0140/0146).
 * A 0157 também não pode ser re-aplicada (já consta como aplicada). Este
 * arquivo usa o ÚNICO padrão comprovado em produção (0148 —
 * master_plans.payment_method): fields.removeByName + fields.add(new
 * TypedField({...})) com os valores LITERAIS inline no construtor, e depois
 * app.save. Idempotente: não faz nada se tudo já existe.
 */
migrate(
  (app) => {
    // ------------------------------------------------------------------
    // 1. course_progress.completed_at (date, opcional)
    // ------------------------------------------------------------------
    try {
      const progressCol = app.findCollectionByNameOrId('course_progress')
      let has = false
      try {
        progressCol.fields.getByName('completed_at')
        has = true
      } catch (_) {
        has = false
      }
      if (!has) {
        progressCol.fields.add(new DateField({ name: 'completed_at', required: false }))
        app.save(progressCol)
        console.log('0158: course_progress.completed_at adicionado')
      }
    } catch (e) {
      console.log('0158: erro ao adicionar course_progress.completed_at: ' + e)
    }

    // ------------------------------------------------------------------
    // 2. notifications.type: recria o select com TODOS os valores, incluindo
    //    'new_lesson' e 'course_certificate'
    // ------------------------------------------------------------------
    try {
      const notifCol = app.findCollectionByNameOrId('notifications')
      const typeField = notifCol.fields.getByName('type')
      if (typeField && typeField.type === 'select') {
        const missing = ['new_lesson', 'course_certificate'].filter(function (v) {
          return typeField.values.indexOf(v) === -1
        })
        if (missing.length > 0) {
          const rest = typeField.values.slice()
          notifCol.fields.removeByName('type')
          notifCol.fields.add(
            new SelectField({
              name: 'type',
              required: true,
              maxSelect: 1,
              values: rest.concat(missing),
            }),
          )
          app.save(notifCol)
          console.log('0158: notifications.type estendido com ' + missing.join(', '))
        }
      }
    } catch (e) {
      console.log('0158: erro ao estender notifications.type: ' + e)
    }
  },
  (app) => {
    try {
      const progressCol = app.findCollectionByNameOrId('course_progress')
      progressCol.fields.removeByName('completed_at')
      app.save(progressCol)
    } catch (_) {}
    try {
      const notifCol = app.findCollectionByNameOrId('notifications')
      notifCol.fields.removeByName('type')
      notifCol.fields.add(
        new SelectField({
          name: 'type',
          required: true,
          maxSelect: 1,
          values: [
            'review_assigned',
            'change_requested',
            'approval_flow',
            'page_published',
            'studio_comment',
            'module_access',
            'module_change',
            'plan_change',
          ],
        }),
      )
      app.save(notifCol)
    } catch (_) {}
  },
)
