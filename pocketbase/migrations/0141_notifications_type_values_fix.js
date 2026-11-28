/// <reference path="../pb_data/types.d.ts" />
/**
 * Migration 0141 — REPARO do enum notifications.type.
 *
 * As migrations 0138 e 0140 reatribuíram typeField.values (= values.concat(...))
 * e o JSVM ignorou o setter silenciosamente — os valores 'module_access',
 * 'module_change' e 'plan_change' NÃO chegaram ao banco. O padrão que funcionou
 * (0130, 'studio_comment') é MUTAR O ARRAY IN-PLACE com push().
 *
 * Idempotente: só faz push quando o valor ainda não existe.
 */
migrate(
  (app) => {
    try {
      const notifCol = app.findCollectionByNameOrId('notifications')
      const typeField = notifCol.fields.getByName('type')
      if (typeField && typeField.type === 'select') {
        let changed = false
        const wanted = ['module_access', 'module_change', 'plan_change']
        for (let i = 0; i < wanted.length; i++) {
          if (typeField.values.indexOf(wanted[i]) === -1) {
            typeField.values.push(wanted[i])
            changed = true
          }
        }
        if (changed) app.save(notifCol)
      }
    } catch (e) {
      console.log('0141: erro ao estender notifications.type: ' + e)
    }
  },
  (app) => {
    try {
      const notifCol = app.findCollectionByNameOrId('notifications')
      const typeField = notifCol.fields.getByName('type')
      if (typeField) {
        const wanted = ['module_access', 'module_change', 'plan_change']
        for (let i = wanted.length - 1; i >= 0; i--) {
          const idx = typeField.values.indexOf(wanted[i])
          if (idx !== -1) typeField.values.splice(idx, 1)
        }
        app.save(notifCol)
      }
    } catch (_) {}
  },
)
