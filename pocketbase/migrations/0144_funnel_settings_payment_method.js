/// <reference path="../pb_data/types.d.ts" />
/**
 * Migration 0144 — Funil: metas mensais + forma de pagamento no financeiro.
 *
 * - funnel_settings (nova coleção): meta mensal de receita por usuário.
 *   user = text (id do auth record, um settings por usuário), monthly_goal number.
 * - master_module_permissions.payment_method (text opcional): forma de
 *   pagamento da atribuição — filtro do dashboard financeiro (MasterFinanceDialog).
 *
 * Padrão COMPROVADO (0133/0142/0143): col.fields.add(new Field({name, type}))
 * para coleções existentes; objetos planos {name, type} em new Collection.
 */
migrate(
  (app) => {
    // 1) funnel_settings — meta mensal de receita do funil (por usuário)
    let settingsCol = null
    try {
      settingsCol = app.findCollectionByNameOrId('funnel_settings')
    } catch (_) {
      settingsCol = null
    }
    if (!settingsCol) {
      settingsCol = new Collection({
        name: 'funnel_settings',
        type: 'base',
        fields: [
          { name: 'user', type: 'text', required: true },
          { name: 'monthly_goal', type: 'number' },
        ],
      })
      settingsCol.listRule = 'user = @request.auth.id'
      settingsCol.viewRule = 'user = @request.auth.id'
      settingsCol.createRule = '@request.auth.id != "" && @request.body.user = @request.auth.id'
      settingsCol.updateRule = 'user = @request.auth.id'
      settingsCol.deleteRule = 'user = @request.auth.id'
      app.save(settingsCol)
    }

    // Índice único: um registro de settings por usuário (idempotente)
    try {
      app
        .db()
        .newQuery(
          'CREATE UNIQUE INDEX IF NOT EXISTS idx_funnel_settings_user ON funnel_settings (user)',
        )
        .execute()
    } catch (_) {}

    // 2) payment_method em master_module_permissions (forma de pagamento)
    const permsCol = app.findCollectionByNameOrId('master_module_permissions')
    let exists = false
    for (const f of permsCol.fields) {
      if (f.name === 'payment_method') exists = true
    }
    if (!exists) {
      permsCol.fields.add(new Field({ name: 'payment_method', type: 'text', required: false }))
      app.save(permsCol)
    }
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('master_module_permissions')
      for (const f of col.fields) {
        if (f.name === 'payment_method') {
          col.fields.removeByName('payment_method')
          break
        }
      }
      app.save(col)
    } catch (_) {}
    try {
      const col = app.findCollectionByNameOrId('funnel_settings')
      app.delete(col)
    } catch (_) {}
  },
)
