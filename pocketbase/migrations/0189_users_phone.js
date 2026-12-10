/**
 * 0189 — users.phone (text opcional).
 * Telefone do assinante em formato internacional (ex.: +5511999998888), usado
 * pelos alertas de churn e pelo aviso de comentários do Studio via WhatsApp
 * (hooks churn_alerts.js e studio_creation_comment_notify.js, $connectors).
 * Idempotente: só adiciona o campo se ele não existir.
 */
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('users')
    if (!col.fields.getByName('phone')) {
      col.fields.add(new TextField({ name: 'phone' }))
      app.save(col)
    }
  },
  (app) => {
    const col = app.findCollectionByNameOrId('users')
    const field = col.fields.getByName('phone')
    if (field) {
      col.fields.removeByName('phone')
      app.save(col)
    }
  },
)
