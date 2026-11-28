/// <reference path="../pb_data/types.d.ts" />
/**
 * Migration 0139 — valor 'acesso' no enum de master_module_logs.action.
 *
 * O hook master_module_usage.js grava o log de acesso com action 'acesso',
 * mas o enum criado na 0137 só tem criar/editar/ativar/desativar/importar/
 * excluir/permissao — sem o valor, o $app.save do log falha em silêncio.
 * Idempotente: só adiciona quando o valor ainda não existe.
 */
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('master_module_logs')
    const field = col.fields.getByName('action')
    if (field && field.type === 'select') {
      const values = field.values || []
      if (values.indexOf('acesso') === -1) {
        field.values = values.concat(['acesso'])
        app.save(col)
      }
    }
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('master_module_logs')
      const field = col.fields.getByName('action')
      if (field && field.type === 'select') {
        field.values = (field.values || []).filter((v) => v !== 'acesso')
        app.save(col)
      }
    } catch (_) {}
  },
)
