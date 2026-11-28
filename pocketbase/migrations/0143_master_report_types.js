/// <reference path="../pb_data/types.d.ts" />
/**
 * Migration 0143 — Mais relatórios automáticos no Controle Global (0.0.341).
 *
 * - master_module_settings.report_types (json array): tipos de relatório
 *   automático habilitados pelo master, dentre:
 *   'uso' (acessos a módulos), 'alteracoes' (logs da semana),
 *   'financeiro' (receita por plano × atribuições),
 *   'funil' (leads/negócios por etapa — funnel_deals).
 *   Backfill: registros existentes com agendamento ativo passam a receber
 *   ['uso'] para não perder o comportamento atual (idempotente).
 *
 * Padrão COMPROVADO (0133/0142): adicionar campo com
 * coll.fields.add(new Field({name, type})) — nunca push de objeto puro.
 */
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('master_module_settings')
    let exists = false
    for (const f of col.fields) {
      if (f.name === 'report_types') exists = true
    }
    if (!exists) {
      col.fields.add(new Field({ name: 'report_types', type: 'json', required: false }))
      app.save(col)
    }

    // Backfill idempotente: quem já tinha agendamento ativo ganha o tipo 'uso'.
    let rows = []
    try {
      rows = app.findRecordsByFilter(
        'master_module_settings',
        "report_schedule != '' && report_schedule != 'off'",
        '-updated',
        2000,
        0,
      )
    } catch (_) {
      rows = []
    }
    for (let i = 0; i < rows.length; i++) {
      const rec = rows[i]
      let types = []
      const raw = rec.get('report_types')
      if (raw && raw.length) {
        for (let j = 0; j < raw.length; j++) types.push(String(raw[j] || ''))
      }
      if (types.length === 0) {
        types = ['uso']
        rec.set('report_types', types)
        app.save(rec)
      }
    }
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('master_module_settings')
      for (const f of col.fields) {
        if (f.name === 'report_types') {
          col.fields.removeByName('report_types')
          break
        }
      }
      app.save(col)
    } catch (_) {}
  },
)
