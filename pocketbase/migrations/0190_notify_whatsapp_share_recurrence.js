/**
 * 0190 — Preferência WhatsApp e recorrência de compartilhamentos.
 *
 * 1) users.notify_whatsapp (bool, opcional): quando false, os hooks de
 *    WhatsApp (churn_alerts.js, studio_creation_comment_notify.js) pulam o
 *    envio. Ausente/true = recebe (comportamento atual preservado).
 * 2) studio_creations.share_recurrence (text opcional): 'weekly' | 'monthly' —
 *    o cron de shares agendados (studio_scheduled_shares.js) reagenda a
 *    próxima ocorrência (+7 dias / +1 mês) em vez de apenas finalizar.
 *
 * Idempotente: só adiciona os campos se não existirem.
 */
migrate(
  (app) => {
    const usersCol = app.findCollectionByNameOrId('users')
    if (!usersCol.fields.getByName('notify_whatsapp')) {
      usersCol.fields.add(new BoolField({ name: 'notify_whatsapp' }))
      app.save(usersCol)
    }

    const creationsCol = app.findCollectionByNameOrId('studio_creations')
    if (!creationsCol.fields.getByName('share_recurrence')) {
      creationsCol.fields.add(new TextField({ name: 'share_recurrence' }))
      app.save(creationsCol)
    }
  },
  (app) => {
    const usersCol = app.findCollectionByNameOrId('users')
    if (usersCol.fields.getByName('notify_whatsapp')) {
      usersCol.fields.removeByName('notify_whatsapp')
      app.save(usersCol)
    }

    const creationsCol = app.findCollectionByNameOrId('studio_creations')
    if (creationsCol.fields.getByName('share_recurrence')) {
      creationsCol.fields.removeByName('share_recurrence')
      app.save(creationsCol)
    }
  },
)
