/**
 * 0185 — Alertas de churn por e-mail (parte 2 do pacote de métricas).
 *
 * Coleção churn_alerts: log imutável de alertas de churn enviados ao
 * PRÓPRIO assinante em risco (cron diário em pocketbase/hooks/churn_alerts.js),
 * com chave ÚNICA user_id + cycle (anti-duplicidade camada 1; a camada 2 é o
 * pre-check no cron — mesmo padrão das migrations 0179/0180/0181).
 *
 * Idempotente: só cria a coleção se ela não existir.
 */
migrate(
  (app) => {
    const hasCollection = (() => {
      try {
        app.findCollectionByNameOrId('churn_alerts')
        return true
      } catch (_) {
        return false
      }
    })()
    if (hasCollection) return

    const alerts = new Collection({
      name: 'churn_alerts',
      type: 'base',
      // Log escrito apenas pelo cron; leitura só pela rota admin do hook
      // (churn_alerts.js) — nenhuma regra de API para clientes.
      listRule: null,
      viewRule: null,
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        // Chave de deduplicação: user_id + cycle (uma execução por ciclo)
        { name: 'dedup_key', type: 'text', required: true, min: 6, max: 200 },
        { name: 'user_id', type: 'text', required: true, max: 40 },
        { name: 'user_email', type: 'text', max: 255 },
        { name: 'user_name', type: 'text', max: 200 },
        // 'pagamento_falhou' | 'vencimento_proximo'
        { name: 'reason', type: 'text', required: true, max: 60 },
        { name: 'reason_detail', type: 'text', max: 400 },
        // ciclo da assinatura no momento do alerta
        { name: 'cycle', type: 'text', max: 40 },
        { name: 'plan_slug', type: 'text', max: 40 },
        { name: 'amount_cents', type: 'number', onlyInt: true, min: 0 },
        { name: 'asaas_payment_id', type: 'text', max: 80 },
        { name: 'next_due_date', type: 'text', max: 10 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
      ],
      indexes: ['CREATE UNIQUE INDEX idx_churn_alerts_dedup ON churn_alerts (dedup_key)'],
    })
    app.save(alerts)
  },
  (app) => {
    try {
      app.delete(app.findCollectionByNameOrId('churn_alerts'))
    } catch (_) {}
  },
)
