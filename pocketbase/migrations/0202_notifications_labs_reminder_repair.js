/// <reference path="../pb_data/types.d.ts" />
/**
 * Migration 0202 — CORRETIVA da 0201: notifications.type ganha 'labs_reminder'.
 *
 * A 0201 não aplicou porque o guard `typeField.type === 'select'` falha no JSVM
 * (field.type não é comparável a string — mesmo sintoma da 0160, reparada pela
 * 0161). Aqui: sem guard de tipo — getByName('type'), lê values, recria o campo
 * com a lista literal se 'labs_reminder' ainda não existe. Padrão literal
 * comprovado (0146/0148/0160/0161): removeByName + add(new SelectField({...})).
 * Idempotente; down volta aos 16 valores atuais.
 */
migrate(
  (app) => {
    try {
      const notifCol = app.findCollectionByNameOrId('notifications')
      const typeField = notifCol.fields.getByName('type')
      const current = (typeField && typeField.values) || []
      if (current.indexOf('labs_reminder') === -1) {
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
              'new_news',
              'new_course',
              'new_reply',
              'user_mention',
              'new_follower',
              'blocked_domain_activated',
              'labs_reminder',
            ],
          }),
        )
        app.save(notifCol)
        console.log('0202: notifications.type recriado com 17 valores (incl. labs_reminder)')
      } else {
        console.log('0202: notifications.type já contém labs_reminder — nada a fazer')
      }
    } catch (e) {
      console.log('0202: erro ao estender notifications.type: ' + e)
    }
  },
  (app) => {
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
            'new_lesson',
            'course_certificate',
            'module_access',
            'module_change',
            'plan_change',
            'new_news',
            'new_course',
            'new_reply',
            'user_mention',
            'new_follower',
            'blocked_domain_activated',
          ],
        }),
      )
      app.save(notifCol)
    } catch (_) {}
  },
)
