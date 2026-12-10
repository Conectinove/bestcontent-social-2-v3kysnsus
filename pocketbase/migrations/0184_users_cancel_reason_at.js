/**
 * 0184 — users.subscription_cancel_reason (text opcional) e
 * users.subscription_cancelled_at (date opcional).
 * Campos gravados pelo hook asaas_billing.js ao cancelar a assinatura
 * (POST /backend/v1/asaas/cancel-subscription, após a Asaas confirmar): o
 * motivo vem do diálogo de cancelamento do SubscriptionStatusCard e é
 * agregado no dashboard admin; a data alimenta o relatório de churn
 * (/backend/v1/asaas/churn-report). Idempotente: só adiciona cada campo se
 * ele não existir.
 */
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('users')
    let changed = false
    if (!col.fields.getByName('subscription_cancel_reason')) {
      col.fields.add(new TextField({ name: 'subscription_cancel_reason' }))
      changed = true
    }
    if (!col.fields.getByName('subscription_cancelled_at')) {
      col.fields.add(new DateField({ name: 'subscription_cancelled_at' }))
      changed = true
    }
    if (changed) {
      app.save(col)
    }
  },
  (app) => {
    const col = app.findCollectionByNameOrId('users')
    let changed = false
    if (col.fields.getByName('subscription_cancel_reason')) {
      col.fields.removeByName('subscription_cancel_reason')
      changed = true
    }
    if (col.fields.getByName('subscription_cancelled_at')) {
      col.fields.removeByName('subscription_cancelled_at')
      changed = true
    }
    if (changed) {
      app.save(col)
    }
  },
)
