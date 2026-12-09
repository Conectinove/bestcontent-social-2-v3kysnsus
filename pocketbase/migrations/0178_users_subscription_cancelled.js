/**
 * 0178 — users.subscription_cancelled (bool opcional).
 * Flag que marca que o dono da conta cancelou a assinatura Asaas (renovação
 * automática desativada). Idempotente: só adiciona o campo se ele não existir.
 */
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('users')
    if (!col.fields.getByName('subscription_cancelled')) {
      col.fields.add(new BoolField({ name: 'subscription_cancelled' }))
      app.save(col)
    }
  },
  (app) => {
    const col = app.findCollectionByNameOrId('users')
    const field = col.fields.getByName('subscription_cancelled')
    if (field) {
      col.fields.removeByName('subscription_cancelled')
      app.save(col)
    }
  },
)
