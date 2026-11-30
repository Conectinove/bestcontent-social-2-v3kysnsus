/// <reference path="../pb_data/types.d.ts" />
/**
 * Migration 0160 — REPARO DAS NOTIFICAÇÕES (parte 2).
 *
 * A 0158 persistiu course_progress.completed_at e recriou notifications.type
 * com 'new_lesson' e 'course_certificate', mas o schema live ainda mostra o
 * enum com apenas os 5 valores antigos — a 0158 provavelmente pulou o bloco 2
 * porque o delete do campo foi aplicado mas o re-add não persistiu no JSVM, ou
 * a verificação via getByName falhou silenciosamente. Aqui uso o padrão
 * comprovado LITERAL (0146/0148): removeByName + add(new SelectField({...}))
 * com o array de values ESCRITO À MÃO no construtor — nenhuma variável JS, sem
 * concat, sem push. Idempotente: só executa se o valor ainda não existe.
 */
migrate(
  (app) => {
    // 1. course_progress.completed_at (date) — garante de novo, é barato
    try {
      const progressCol = app.findCollectionByNameOrId('course_progress')
      let hasCompletedAt = false
      try {
        progressCol.fields.getByName('completed_at')
        hasCompletedAt = true
      } catch (_) {
        hasCompletedAt = false
      }
      if (!hasCompletedAt) {
        progressCol.fields.add(new DateField({ name: 'completed_at', required: false }))
        app.save(progressCol)
        console.log('0160: course_progress.completed_at adicionado')
      }
    } catch (e) {
      console.log('0160: erro course_progress.completed_at: ' + e)
    }

    // 2. notifications.type — recria o select com TODOS os valores LITERAIS,
    //    incluindo new_lesson, module_access, module_change, plan_change
    try {
      const notifCol = app.findCollectionByNameOrId('notifications')
      const typeField = notifCol.fields.getByName('type')
      if (typeField && typeField.type === 'select') {
        const current = typeField.values || []
        const needs =
          current.indexOf('new_lesson') === -1 || current.indexOf('module_change') === -1
        if (needs) {
          // NÃO mutar typeField: recria o campo do zero com a lista literal.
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
                'new_lesson',
                'course_certificate',
                'module_access',
                'module_change',
                'plan_change',
              ],
            }),
          )
          app.save(notifCol)
          console.log('0160: notifications.type recriado com 10 valores (incl. new_lesson)')
        } else {
          console.log('0160: notifications.type já contém new_lesson — nada a fazer')
        }
      } else {
        console.log('0160: notifications.type não é select ou não existe')
      }
    } catch (e) {
      console.log('0160: erro ao recriar notifications.type: ' + e)
    }
  },
  (app) => {
    // down: volta ao estado da 0158 (sem os 4 novos valores)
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
