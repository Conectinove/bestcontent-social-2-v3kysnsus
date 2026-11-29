/// <reference path="../pb_data/types.d.ts" />
/**
 * Migration 0146 — completa os valores do select master_plans.payment_method.
 *
 * A 0145 criou o campo select mas o construtor genérico new Field({type:
 * 'select', values:[...]}) persistiu só o PRIMEIRO valor (['pix']) — varrido
 * em db_describe_object após o apply. O padrão COMPROVADO no projeto é o
 * construtor TIPADO SelectField com values inline (0115: users.org_role
 * persistiu os 4 valores no vivo). Usamos removeByName + fields.add(new
 * SelectField({...})) para reconstruir o campo com a lista completa.
 *
 * Sem dados a preservar: com só 'pix' no select, nenhum registro pôde gravar
 * as demais formas de pagamento.
 *
 * Idempotente: se todos os valores já existem, não altera nada (replay safe).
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
      new SelectField({
        name: 'payment_method',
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
