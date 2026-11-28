/// <reference path="../pb_data/types.d.ts" />
/**
 * Migration 0145 — Forma de pagamento no plano (select em master_plans).
 *
 * Reparo da 0144: ela adicionou payment_method como TEXT em
 * master_module_permissions (coleção errada — o financeiro real vive em
 * user_plans → master_plans.price). Aqui:
 *  1) master_plans.payment_method: select com os valores oficiais
 *     (pix/cartao/boleto/transferencia/dinheiro/outro). Para selects, o JSVM
 *     IGNORA reatribuição de .values — o padrão que persiste é MUTAR
 *     in-place com values.push() (comprovado em 0130/0141).
 *  2) Remove o campo texto órfão payment_method de master_module_permissions
 *     (nunca teve uso — os dados vivem no plano).
 *
 * Idempotente: só cria/muda quando falta.
 */
migrate(
  (app) => {
    // 1) select payment_method em master_plans
    const plans = app.findCollectionByNameOrId('master_plans')
    let pmField = null
    for (const f of plans.fields) {
      if (f.name === 'payment_method') pmField = f
    }
    const wanted = ['pix', 'cartao', 'boleto', 'transferencia', 'dinheiro', 'outro']
    let changed = false
    if (!pmField) {
      // Select exige values não-vazio no construtor — cria já com TODOS os
      // valores (o push em field recém-adicionado é ignorado: fields.add
      // copia o objeto; comprovado no apply da própria 0145).
      pmField = new Field({
        name: 'payment_method',
        type: 'select',
        required: false,
        maxSelect: 1,
        values: wanted.slice(),
      })
      plans.fields.add(pmField)
      changed = true
    }
    if (pmField.type === 'select') {
      for (let i = 0; i < wanted.length; i++) {
        if (pmField.values.indexOf(wanted[i]) === -1) {
          pmField.values.push(wanted[i])
          changed = true
        }
      }
    }
    if (changed) app.save(plans)

    // 2) remove o texto órfão de master_module_permissions
    try {
      const perms = app.findCollectionByNameOrId('master_module_permissions')
      let had = false
      for (const f of perms.fields) {
        if (f.name === 'payment_method' && f.type === 'text') had = true
      }
      if (had) {
        perms.fields.removeByName('payment_method')
        app.save(perms)
      }
    } catch (_) {}
  },
  (app) => {
    try {
      const perms = app.findCollectionByNameOrId('master_module_permissions')
      let has = false
      for (const f of perms.fields) {
        if (f.name === 'payment_method') has = true
      }
      if (!has) {
        perms.fields.add(new Field({ name: 'payment_method', type: 'text', required: false }))
        app.save(perms)
      }
    } catch (_) {}
    try {
      const plans = app.findCollectionByNameOrId('master_plans')
      for (const f of plans.fields) {
        if (f.name === 'payment_method') {
          plans.fields.removeByName('payment_method')
          break
        }
      }
      app.save(plans)
    } catch (_) {}
  },
)
