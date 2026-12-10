/**
 * 0183 — users.cancel_reason (text opcional).
 * Guarda o motivo informado pelo usuário ao cancelar a assinatura (diálogo de
 * cancelamento em SubscriptionStatusCard), para agregação por motivo no
 * dashboard admin (rota /backend/v1/admin/metrics, bloco "Motivos de
 * cancelamento"). Idempotente: só adiciona o campo se ele não existir.
 */
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('users')
    if (!col.fields.getByName('cancel_reason')) {
      col.fields.add(new TextField({ name: 'cancel_reason' }))
      app.save(col)
    }
  },
  (app) => {
    const col = app.findCollectionByNameOrId('users')
    const field = col.fields.getByName('cancel_reason')
    if (field) {
      col.fields.removeByName('cancel_reason')
      app.save(col)
    }
  },
)
