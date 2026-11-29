/// <reference path="../pb_data/types.d.ts" />
/**
 * Migration 0148 — REPARO no backend vivo: completa os valores do select
 * master_plans.payment_method (0145/0146 já constam como aplicadas com
 * conteúdo defeituoso — o construtor genérico new Field({type:'select'})
 * persistiu só o 1º valor, ['pix']; reescrevê-las não re-executa).
 *
 * Padrão COMPROVADO em produção (0022 — posts.status): col.fields.getByName
 * → removeById → fields.add(new SelectField({values: [...]})) → app.save.
 * Sem dados a preservar: com só 'pix', nenhum registro pôde gravar as demais
 * formas. Idempotente: se todos os valores já existem, não altera nada.
 */
migrate(
  (app) => {
    const wanted = ['pix', 'cartao', 'boleto', 'transferencia', 'dinheiro', 'outro']
    const plans = app.findCollectionByNameOrId('master_plans')
    let field = null
    try {
      field = plans.fields.getByName('payment_method')
    } catch (_) {
      field = null
    }
    if (!field || field.type !== 'select') return
    let missing = false
    for (let i = 0; i < wanted.length; i++) {
      if (field.values.indexOf(wanted[i]) === -1) missing = true
    }
    if (!missing) return
    plans.fields.removeById(field.getId())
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
