/// <reference path="../pb_data/types.d.ts" />
// 0197: labs_publication_schedule — agendamento de publicações editoriais dos
// Labs (/app/labs) + intenção de auto-share nas redes (rastro registrado no
// próprio registro: auto_shared_at). Leitura/escrita SOMENTE via hook
// labs_editorial.js (regras travadas em null), admin checado server-side.
// Padrão idempotente da casa (0124/0196): coleção nova só se não existir,
// objetos planos nos fields, relation user obrigatória (padrão 00090/00092).
migrate(
  (app) => {
    let col = null
    try {
      col = app.findCollectionByNameOrId('labs_publication_schedule')
    } catch (_) {
      col = null
    }
    if (!col) {
      col = new Collection({
        name: 'labs_publication_schedule',
        type: 'base',
        listRule: null,
        viewRule: null,
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          {
            name: 'user',
            type: 'relation',
            required: true,
            collectionId: '_pb_users_auth_',
            maxSelect: 1,
            cascadeDelete: true,
          },
          { name: 'section', type: 'text', max: 100 },
          { name: 'item_id', type: 'text', max: 200 },
          { name: 'title', type: 'text', max: 2000 },
          { name: 'url', type: 'text', max: 2000 },
          { name: 'scheduled_at', type: 'date', required: true },
          { name: 'status', type: 'text', max: 20 },
          { name: 'auto_share', type: 'bool' },
          { name: 'networks', type: 'json' },
          { name: 'published_at', type: 'date' },
          { name: 'auto_shared_at', type: 'date' },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: [
          'CREATE INDEX idx_labs_sched_user ON labs_publication_schedule (user, scheduled_at)',
          'CREATE INDEX idx_labs_sched_status ON labs_publication_schedule (status, scheduled_at)',
        ],
      })
      app.save(col)
    }
  },
  (app) => {
    try {
      app.delete(app.findCollectionByNameOrId('labs_publication_schedule'))
    } catch (_) {}
  },
)
