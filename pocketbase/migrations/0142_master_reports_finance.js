/// <reference path="../pb_data/types.d.ts" />
/**
 * Migration 0142 — Relatórios automáticos por email + alertas de alteração
 * por email + dashboard financeiro por plano (pedidos do Usuário Master).
 *
 * - master_module_settings: report_schedule (off/diaria/semanal/mensal),
 *   report_emails (json array), change_alert_emails (json array),
 *   report_last_sent (date) — idempotente (só adiciona o campo se faltar).
 * - master_plans: price (number, mensal) — receita do dashboard financeiro.
 *
 * Padrão COMPROVADO das migrations 0133/0134/0109: para ADICIONAR campo em
 * coleção existente usar coll.fields.add(new Field({name, type, ...})) —
 * push de objeto JS puro em coleção existente dá "Go type conversion error:
 * could not convert [object Object] to core.Field".
 */
migrate(
  (app) => {
    const settings = app.findCollectionByNameOrId('master_module_settings')
    const settingsAdd = [
      { name: 'report_schedule', type: 'text', required: false },
      { name: 'report_emails', type: 'json', required: false },
      { name: 'change_alert_emails', type: 'json', required: false },
      { name: 'report_last_sent', type: 'date', required: false },
    ]
    let settingsChanged = false
    for (const f of settingsAdd) {
      let exists = false
      for (const existing of settings.fields) {
        if (existing.name === f.name) exists = true
      }
      if (!exists) {
        settings.fields.add(new Field(f))
        settingsChanged = true
      }
    }
    if (settingsChanged) app.save(settings)

    const plans = app.findCollectionByNameOrId('master_plans')
    let priceExists = false
    for (const existing of plans.fields) {
      if (existing.name === 'price') priceExists = true
    }
    if (!priceExists) {
      plans.fields.add(
        new Field({
          name: 'price',
          type: 'number',
          required: false,
          onlyInt: false,
        }),
      )
      app.save(plans)
    }
  },
  (app) => {
    try {
      const settings = app.findCollectionByNameOrId('master_module_settings')
      const drop = ['report_schedule', 'report_emails', 'change_alert_emails', 'report_last_sent']
      for (const name of drop) {
        for (const f of settings.fields) {
          if (f.name === name) {
            settings.fields.removeByName(name)
            break
          }
        }
      }
      app.save(settings)
    } catch (_) {}
    try {
      const plans = app.findCollectionByNameOrId('master_plans')
      for (const f of plans.fields) {
        if (f.name === 'price') {
          plans.fields.removeByName('price')
          break
        }
      }
      app.save(plans)
    } catch (_) {}
  },
)
