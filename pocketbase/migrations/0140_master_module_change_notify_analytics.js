/// <reference path="../pb_data/types.d.ts" />
/**
 * Migration 0140 — Controle Global: notificações de alteração/plano +
 * integrações de analytics externas por ID (sem OAuth).
 *
 * - master_module_settings: novos toggles module_change_notify e
 *   plan_change_notify (bool, nunca required) e campos de ID de terceiros:
 *   meta_pixel_id, gtm_container_id, hotjar_site_id (text).
 *   Backfill: quem já tem configuração salva passa a receber os novos avisos
 *   (true) — o toggle pode ser desligado depois no painel.
 * - notifications: valores 'module_change' e 'plan_change' no enum type.
 *
 * Idempotente: só adiciona campo/valor quando ainda não existe.
 */
migrate(
  (app) => {
    // 1) master_module_settings — novos campos.
    const settings = app.findCollectionByNameOrId('master_module_settings')
    let changedSettings = false
    if (!settings.fields.getByName('module_change_notify')) {
      settings.fields.add(new BoolField({ name: 'module_change_notify' }))
      changedSettings = true
    }
    if (!settings.fields.getByName('plan_change_notify')) {
      settings.fields.add(new BoolField({ name: 'plan_change_notify' }))
      changedSettings = true
    }
    if (!settings.fields.getByName('meta_pixel_id')) {
      settings.fields.add(new TextField({ name: 'meta_pixel_id', max: 120 }))
      changedSettings = true
    }
    if (!settings.fields.getByName('gtm_container_id')) {
      settings.fields.add(new TextField({ name: 'gtm_container_id', max: 120 }))
      changedSettings = true
    }
    if (!settings.fields.getByName('hotjar_site_id')) {
      settings.fields.add(new TextField({ name: 'hotjar_site_id', max: 120 }))
      changedSettings = true
    }
    if (changedSettings) app.save(settings)

    // 2) Backfill: liga os novos avisos para configurações já existentes.
    const rows = app.findRecordsByFilter('master_module_settings', '', '', 2000, 0)
    for (let i = 0; i < rows.length; i++) {
      const rec = rows[i]
      if (!rec.getBool('module_change_notify') || !rec.getBool('plan_change_notify')) {
        rec.set('module_change_notify', true)
        rec.set('plan_change_notify', true)
        app.save(rec)
      }
    }

    // 3) notifications — novos tipos no enum.
    try {
      const notif = app.findCollectionByNameOrId('notifications')
      const tf = notif.fields.getByName('type')
      if (tf && tf.type === 'select') {
        const values = tf.values || []
        let changed = false
        if (values.indexOf('module_change') === -1) {
          values.push('module_change')
          changed = true
        }
        if (values.indexOf('plan_change') === -1) {
          values.push('plan_change')
          changed = true
        }
        if (changed) {
          tf.values = values
          app.save(notif)
        }
      }
    } catch (err) {
      console.log('migration 0140: notifications skip: ' + err)
    }
  },
  (app) => {
    try {
      const settings = app.findCollectionByNameOrId('master_module_settings')
      const names = [
        'module_change_notify',
        'plan_change_notify',
        'meta_pixel_id',
        'gtm_container_id',
        'hotjar_site_id',
      ]
      let changed = false
      for (let i = 0; i < names.length; i++) {
        if (settings.fields.getByName(names[i])) {
          settings.fields.removeByName(names[i])
          changed = true
        }
      }
      if (changed) app.save(settings)
    } catch (_) {}
    try {
      const notif = app.findCollectionByNameOrId('notifications')
      const tf = notif.fields.getByName('type')
      if (tf && tf.type === 'select') {
        tf.values = (tf.values || []).filter((v) => v !== 'module_change' && v !== 'plan_change')
        app.save(notif)
      }
    } catch (_) {}
  },
)
