/**
 * 0191 — Status de envio por alerta de churn (WhatsApp / e-mail).
 *
 * Campos text opcionais na coleção churn_alerts (migration 0185), preenchidos
 * pelo cron em pocketbase/hooks/churn_alerts.js no momento do envio:
 *   - wa_status: 'sent' | 'failed' | 'skipped_no_phone' | 'skipped_no_phone_number_id'
 *     | 'skipped_opt_out' | '' (registros antigos)
 *   - email_status: 'sent' | 'failed'
 *
 * Idempotente: só adiciona cada campo se ele não existir.
 */
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('churn_alerts')
    let changed = false
    if (!col.fields.getByName('wa_status')) {
      col.fields.add(new TextField({ name: 'wa_status', max: 60 }))
      changed = true
    }
    if (!col.fields.getByName('email_status')) {
      col.fields.add(new TextField({ name: 'email_status', max: 60 }))
      changed = true
    }
    if (changed) app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('churn_alerts')
    if (col.fields.getByName('wa_status')) col.fields.removeByName('wa_status')
    if (col.fields.getByName('email_status')) col.fields.removeByName('email_status')
    app.save(col)
  },
)
