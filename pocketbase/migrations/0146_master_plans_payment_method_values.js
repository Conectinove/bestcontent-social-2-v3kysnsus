/// <reference path="../pb_data/types.d.ts" />
/**
 * Migration 0146 — completa os valores do select master_plans.payment_method.
 *
 * A 0145 criou o campo mas, no apply, só o valor do construtor persistiu
 * (push em field obtido por iteração/getByName não alcança o field real).
 * Aqui usamos o único padrão que comprovadamente persiste select values:
 * removeByName + fields.add(new Field({...values completos})) — igual a
 * 0109 (users.role) e ao construtor da própria 0145 (persistiu ['pix']).
 *
 * Não há dados a preservar: o campo acabou de ser criado e ninguém preencheu
 * payment_method ainda (select com 1 valor não permite os demais).
 *
 * Idempotente: só reconstrói quando falta algum valor.
 */
migrate(
  (app) => {
    const plans = app.findCollectionByNameOrId('master_plans')
    const wanted = ['pix', 'cartao', 'boleto', 'transferencia', 'dinheiro', 'outro']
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
        values: wanted.slice(),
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
