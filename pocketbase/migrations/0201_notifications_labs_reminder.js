/// <reference path="../pb_data/types.d.ts" />
/**
 * Migration 0201 — notifications.type ganha o valor 'labs_reminder'.
 *
 * Lembretes de publicações agendadas dos Labs (cron do hook labs_schedule.js
 * cria notification in-app desse tipo + envia e-mail). Padrão literal
 * comprovado das 0146/0148/0160: removeByName + add(new SelectField({...}))
 * com o array de values ESCRITO À MÃO — idempotente, só executa quando o
 * valor ainda não existe. down volta aos 16 valores atuais (sem o novo).
 */
migrate(
  (app) => {
    try {
      const notifCol = app.findCollectionByNameOrId('notifications')
      const typeField = notifCol.fields.getByName('type')
      if (typeField && typeField.type === 'select') {
        const current = typeField.values || []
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
          console.log('0201: notifications.type recriado com 17 valores (incl. labs_reminder)')
        } else {
          console.log('0201: notifications.type já contém labs_reminder — nada a fazer')
        }
      } else {
        console.log('0201: notifications.type não é select ou não existe')
      }
    } catch (e) {
      console.log('0201: erro ao estender notifications.type: ' + e)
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
