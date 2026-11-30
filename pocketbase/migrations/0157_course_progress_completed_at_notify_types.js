/// <reference path="../pb_data/types.d.ts" />
/**
 * Migration 0157 — REPARO da 0156 (aplicada parcialmente).
 *
 * As coleções course_certificates e course_comments foram criadas, mas as
 * partes 3 e 4 da 0156 NÃO persistiram no banco live:
 *  - course_progress ficou SEM o campo completed_at (service já grava ele);
 *  - notifications.type ficou sem 'new_lesson' e 'course_certificate'
 *    (o hook course_lesson_notify.js cria records com type='new_lesson' e
 *    quebraria no select sem os valores).
 *
 * Padrão COMPROVADO em produção (0148 — master_plans.payment_method; a
 * reatribuição e o push in-place são silenciosamente ignorados pelo JSVM):
 * fields.removeByName + fields.add(new TypedField({...})) com os valores
 * LITERAIS inline no construtor. Idempotente.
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
      }
    } catch (e) {
      console.log('0157: erro ao adicionar course_progress.completed_at: ' + e)
    }

    // ------------------------------------------------------------------
    // 2. notifications.type: recria o select com TODOS os valores literais
    // ------------------------------------------------------------------
    try {
      const notifCol = app.findCollectionByNameOrId('notifications')
      const wanted = [
        'review_assigned',
        'change_requested',
        'approval_flow',
        'page_published',
        'studio_comment',
        'module_access',
        'module_change',
        'plan_change',
        'new_lesson',
        'course_certificate',
      ]
      const typeField = notifCol.fields.getByName('type')
      if (typeField && typeField.type === 'select') {
        let missing = false
        for (let i = 0; i < wanted.length; i++) {
          if (typeField.values.indexOf(wanted[i]) === -1) missing = true
        }
        if (missing) {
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
                'new_lesson',
                'course_certificate',
              ],
            }),
          )
          app.save(notifCol)
        }
      }
    } catch (e) {
      console.log('0157: erro ao recriar notifications.type: ' + e)
    }
  },
  (app) => {
    try {
      const progressCol = app.findCollectionByNameOrId('course_progress')
      try {
        progressCol.fields.removeByName('completed_at')
        app.save(progressCol)
      } catch (_) {}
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
          ],
        }),
      )
      app.save(notifCol)
    } catch (_) {}
  },
)
