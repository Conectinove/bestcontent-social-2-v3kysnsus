/**
 * Migração 0188 — Agendamento de compartilhamento do Studio:
 * adiciona a studio_creations:
 *   - shared_to_library  (bool)   — biblioteca já feita (cron ou manual)
 *   - scheduled_share_at (date)   — data/hora futura escolhida no modal
 *   - share_targets      (json)   — {toFeed,toLibrary,comment} do agendamento
 *   - share_status       (select) — '' | scheduled | shared | failed
 * Idempotente: só adiciona o campo quando ele ainda não existe.
 *
 * Regras da casa: objetos planos {name, type}; SelectField com 'values'
 * explícito e maxSelect 1; record.id (não .getId()).
 */
migrate(
  (app) => {
    let col = null
    try {
      col = app.findCollectionByNameOrId('studio_creations')
    } catch (_) {
      col = null
    }
    if (!col) return

    const wanted = [
      { name: 'shared_to_library', type: 'bool' },
      { name: 'scheduled_share_at', type: 'date' },
      { name: 'share_targets', type: 'json' },
      {
        name: 'share_status',
        type: 'select',
        required: false,
        values: ['scheduled', 'shared', 'failed'],
        maxSelect: 1,
      },
    ]

    let dirty = false
    for (let w = 0; w < wanted.length; w++) {
      const spec = wanted[w]
      let exists = false
      for (let i = 0; i < col.fields.length; i++) {
        const f = col.fields[i]
        if (f && f.name === spec.name) exists = true
      }
      if (!exists) {
        col.fields.add(new Field(spec))
        dirty = true
      }
    }

    // Índice do cron (idempotente: só concatena se ainda não existe)
    const idxName = 'idx_studio_creations_share_status'
    let hasIdx = false
    const currentIdx = col.indexes || []
    for (let i = 0; i < currentIdx.length; i++) {
      if (String(currentIdx[i]).indexOf(idxName) !== -1) hasIdx = true
    }
    if (!hasIdx) {
      col.indexes = currentIdx.concat([
        'CREATE INDEX idx_studio_creations_share_status ON studio_creations (share_status, scheduled_share_at)',
      ])
      dirty = true
    }

    if (dirty) app.save(col)
  },
  (app) => {
    try {
      const sc = app.findCollectionByNameOrId('studio_creations')
      const fields = sc.fields
      const kept = []
      for (let i = 0; i < fields.length; i++) {
        const f = fields[i]
        if (
          f &&
          f.name !== 'shared_to_library' &&
          f.name !== 'scheduled_share_at' &&
          f.name !== 'share_targets' &&
          f.name !== 'share_status'
        ) {
          kept.push(f)
        }
      }
      sc.fields = kept
      app.save(sc)
    } catch (_) {}
  },
)
