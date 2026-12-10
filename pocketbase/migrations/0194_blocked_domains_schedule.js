/// <reference path="../pb_data/types.d.ts" />
/**
 * 0194 — Agendamento de bloqueio de domínio (community_blocked_domains).
 *
 * start_at: quando o bloqueio passa a valer (obrigatório; registros antigos
 * ficam com created como início, ou seja, bloqueio já valendo).
 * end_at: quando o bloqueio deixa de valer (opcional; vazio = sem prazo).
 *
 * Idempotente: só adiciona o campo se ainda não existir.
 */
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('community_blocked_domains')

    if (!col.fields.getByName('start_at')) {
      col.fields.add(new DateField({ name: 'start_at' }))
    }
    if (!col.fields.getByName('end_at')) {
      col.fields.add(new DateField({ name: 'end_at' }))
    }
    app.save(col)

    // Backfill idempotente: bloqueios criados antes do agendamento já valem
    // desde a criação (mantém o comportamento anterior sem mudar nada se
    // start_at já estiver preenchido).
    const recs = app.findRecordsByFilter('community_blocked_domains', 'start_at = ""', '', 500, 0)
    for (let i = 0; i < (recs || []).length; i++) {
      const rec = recs[i]
      rec.set('start_at', rec.getString('created'))
      app.save(rec)
    }
  },
  (app) => {
    // Reverter não remove os campos dos registros (dados preservados em
    // novas colunas não é prático no SQLite do PocketBase); apenas remove
    // os campos da coleção se existirem.
    try {
      const col = app.findCollectionByNameOrId('community_blocked_domains')
      if (col.fields.getByName('start_at')) col.fields.removeByName('start_at')
      if (col.fields.getByName('end_at')) col.fields.removeByName('end_at')
      app.save(col)
    } catch (_) {
      // nada a reverter
    }
  },
)
