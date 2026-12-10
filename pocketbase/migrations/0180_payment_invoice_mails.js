/**
 * 0180 — Fatura por e-mail automática na confirmação de pagamento (Asaas).
 * - payments.invoice_sent (bool opcional): flag setada quando a fatura daquele
 *   pagamento já foi enviada (webhook reenviado não reenvia o e-mail).
 * - payment_invoice_mails: log imutável de faturas enviadas com chave ÚNICA por
 *   asaas_payment_id — segunda camada de anti-duplicidade (mesmo padrão da 0179).
 * Idempotente: só cria o campo/coleção se não existirem.
 */
migrate(
  (app) => {
    const payments = app.findCollectionByNameOrId('payments')
    if (!payments.fields.getByName('invoice_sent')) {
      payments.fields.add(new BoolField({ name: 'invoice_sent' }))
      app.save(payments)
    }

    const hasLedger = (() => {
      try {
        app.findCollectionByNameOrId('payment_invoice_mails')
        return true
      } catch (_) {
        return false
      }
    })()

    if (!hasLedger) {
      const collection = new Collection({
        name: 'payment_invoice_mails',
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
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        ],
        indexes: [
          'CREATE UNIQUE INDEX idx_payment_invoice_mails_payment ON payment_invoice_mails (asaas_payment_id)',
        ],
      })
      app.save(collection)
    }
  },
  (app) => {
    const payments = app.findCollectionByNameOrId('payments')
    const field = payments.fields.getByName('invoice_sent')
    if (field) {
      payments.fields.removeByName('invoice_sent')
      app.save(payments)
    }
    try {
      const ledger = app.findCollectionByNameOrId('payment_invoice_mails')
      app.delete(ledger)
    } catch (_) {}
  },
)
