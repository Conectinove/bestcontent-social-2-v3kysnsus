/// <reference path="../pb_data/types.d.ts" />
/**
 * Migration 0147 — completa os valores do select master_plans.payment_method.
 *
 * Reparo das 0145/0146: no JSVM, values via variável JS no construtor ou push
 * em field existente é silenciosamente ignorado — persistiu só ['pix']. O
 * padrão comprovado (0145 original, apply real; 0109 users.role) é o
 * construtor `new Field({...})` com a lista de valores LITERAL inline.
 *
 * Sem dados a preservar: com só 'pix' no select, nenhum registro pôde gravar
 * as demais formas de pagamento.
 *
 * Idempotente: só reconstrói quando falta algum valor (e nada muda se todos
 * já existirem — safe em replay).
 */
migrate(
  (app) => {
    const wanted = ['pix', 'cartao', 'boleto', 'transferencia', 'dinheiro', 'outro']
    const plans = app.findCollectionByNameOrId('master_plans')
    let field = null
    for (const f of plans.fields) {
      if (f.name === 'payment_method' && f.type === 'select') field = f
    }
    if (!field) return
    let missing = false
    for (let i = 0; i < wanted.length; i++) {
      if (field.values.indexOf(wanted[i]) === -1) missing = true
    }
    if (!missing) return
    plans.fields.removeByName('payment_method')
    plans.fields.add(
      new Field({
        name: 'payment_method',
        type: 'select',
        required: false,
        maxSelect: 1,
        values: ['pix', 'cartao', 'boleto', 'transferencia', 'dinheiro', 'outro'],
      }),
    )
    app.save(plans)
  },
  (app) => {
    try {
      const plans = app.findCollectionByNameOrId('master_plans')
      plans.fields.removeByName('payment_method')
      app.save(plans)
    } catch (_) {}
  },
)
