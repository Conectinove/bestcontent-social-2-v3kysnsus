/// <reference path="../pb_data/types.d.ts" />
/**
 * 0195 — Notificação de ativação de bloqueio agendado (community_blocked_domains).
 *
 * activation_notified (bool): marcado pelo cron quando um bloqueio com
 * start_at no passado ainda não notificado dispara o aviso ao admin.
 * notifications.type ganha 'blocked_domain_activated' (aviso in-app).
 *
 * Idempotente: só adiciona campo/valor se ainda não existirem.
 */
migrate(
  (app) => {
    // 1. community_blocked_domains.activation_notified (bool)
    const col = app.findCollectionByNameOrId('community_blocked_domains')
    let hasNotified = false
    for (const f of col.fields) {
      if (f.name === 'activation_notified') hasNotified = true
    }
    if (!hasNotified) col.fields.add(new BoolField({ name: 'activation_notified' }))
    app.save(col)

    // 2. notifications.type — novo valor 'blocked_domain_activated'
    const notif = app.findCollectionByNameOrId('notifications')
    const typeField = notif.fields.getByName('type')
    if (!typeField) {
      throw new Error('0195: campo notifications.type não encontrado')
    }
    if (typeField.values.indexOf('blocked_domain_activated') === -1) {
      typeField.values.push('blocked_domain_activated')
      app.save(notif)
    }
  },
  (app) => {
    // down: best effort — remove o campo e o valor do enum
    try {
      const col = app.findCollectionByNameOrId('community_blocked_domains')
      if (col.fields.getByName('activation_notified')) {
        col.fields.removeByName('activation_notified')
      }
      app.save(col)
    } catch (_) {
      // nada a reverter
    }
    try {
      const notif = app.findCollectionByNameOrId('notifications')
      const typeField = notif.fields.getByName('type')
      if (typeField) {
        const vals = typeField.values.filter((v) => v !== 'blocked_domain_activated')
        typeField.values.splice(0, typeField.values.length, ...vals)
        app.save(notif)
      }
    } catch (_) {
      // nada a reverter
    }
  },
)
