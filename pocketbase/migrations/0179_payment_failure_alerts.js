/**
 * 0179 — Anti-duplicidade dos e-mails de falha de pagamento (Asaas).
 * - payments.failure_notified (bool opcional): flag setada quando o e-mail de
 *   falha/vencimento já foi enviado para aquele pagamento (webhook reenviado
 *   não reenvia e-mail).
 * - payment_failure_alerts: log imutável de alertas com chave ÚNICA por
 *   asaas_payment_id — segunda camada de anti-duplicidade.
 * Idempotente: só cria o campo/coleção se não existirem.
 */
migrate(
  (app) => {
    const payments = app.findCollectionByNameOrId('payments')
    if (!payments.fields.getByName('failure_notified')) {
      payments.fields.add(new BoolField({ name: 'failure_notified' }))
      app.save(payments)
    }

    const hasAlerts = (() => {
      try {
        app.findCollectionByNameOrId('payment_failure_alerts')
        return true
      } catch (_) {
        return false
      }
    })()

    if (!hasAlerts) {
      const collection = new Collection({
        name: 'payment_failure_alerts',
        type: 'base',
        // Somente superusers/admin via API: escrito apenas pelo webhook do hook.
        listRule: '',
        viewRule: '',
        createRule: '',
        updateRule: '',
        deleteRule: '',
        fields: [
          { name: 'asaas_payment_id', type: 'text', required: true, min: 1, max: 120 },
          { name: 'event', type: 'text', max: 60 },
          { name: 'amount', type: 'number', onlyInt: false },
          { name: 'user_email', type: 'text', max: 255 },
          { name: 'recipients', type: 'text', max: 2000 },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        ],
        indexes: [
          'CREATE UNIQUE INDEX idx_payment_failure_alerts_payment ON payment_failure_alerts (asaas_payment_id)',
        ],
      })
      app.save(collection)
    }
  },
  (app) => {
    const payments = app.findCollectionByNameOrId('payments')
    const field = payments.fields.getByName('failure_notified')
    if (field) {
      payments.fields.removeByName('failure_notified')
      app.save(payments)
    }
    try {
      const alerts = app.findCollectionByNameOrId('payment_failure_alerts')
      app.delete(alerts)
    } catch (_) {}
  },
)
