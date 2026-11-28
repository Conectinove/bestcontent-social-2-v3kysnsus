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
 * Padrões da casa: objetos planos {name, type} nos fields; select values só
 * via MUTAÇÃO in-place com values.push() (reatribuir .values é ignorado
 * silenciosamente no JSVM); toda record exige user/owner.
 */
migrate(
  (app) => {
    const settings = app.findCollectionByNameOrId('master_module_settings')
    const hasField = function (coll, name) {
      for (let i = 0; i < coll.fields.length; i++) {
        if (coll.fields[i].name === name) return true
      }
      return false
    }
    const addField = function (coll, field) {
      if (!hasField(coll, field.name)) {
        coll.fields.push(field)
      }
    }

    addField(settings, { name: 'report_schedule', type: 'text' })
    addField(settings, { name: 'report_emails', type: 'json' })
    addField(settings, { name: 'change_alert_emails', type: 'json' })
    addField(settings, { name: 'report_last_sent', type: 'date' })
    app.save(settings)

    const plans = app.findCollectionByNameOrId('master_plans')
    addField(plans, { name: 'price', type: 'number' })
    app.save(plans)
  },
  (app) => {
    // Down: remove os campos adicionados (idempotente).
    try {
      const settings = app.findCollectionByNameOrId('master_module_settings')
      const keep = []
      const drop = {
        report_schedule: true,
        report_emails: true,
        change_alert_emails: true,
        report_last_sent: true,
      }
      for (let i = 0; i < settings.fields.length; i++) {
        if (!drop[settings.fields[i].name]) keep.push(settings.fields[i])
      }
      settings.fields = keep
      app.save(settings)
    } catch (_) {}
    try {
      const plans = app.findCollectionByNameOrId('master_plans')
      const keep = []
      for (let i = 0; i < plans.fields.length; i++) {
        if (plans.fields[i].name !== 'price') keep.push(plans.fields[i])
      }
      plans.fields = keep
      app.save(plans)
    } catch (_) {}
  },
)
