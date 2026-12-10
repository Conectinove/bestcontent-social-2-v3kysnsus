/// <reference path="../pb_data/types.d.ts" />
// 0203: labs_outlook_events — espelho dos eventos lidos DO Outlook Calendar do
// dono (sync de volta ao app, espelho da labs_gcal_events da 0200; escrita só
// via hook labs_outlook_sync.js, regras travadas em null). Idempotente: cria
// só se a coleção ainda não existir. Down: remove a coleção.
// Padrão de objetos planos {name, type} comprovado nas migrations 0197-0200.
migrate(
  (app) => {
    let col = null
    try {
      col = app.findCollectionByNameOrId('labs_outlook_events')
    } catch (_) {
      col = null
    }
    if (!col) {
      col = new Collection({
        name: 'labs_outlook_events',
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
          { name: 'outlook_event_id', type: 'text', required: true, max: 500 },
          { name: 'calendar_id', type: 'text', max: 300 },
          { name: 'subject', type: 'text', max: 2000 },
          { name: 'body_preview', type: 'text', max: 5000 },
          { name: 'location', type: 'text', max: 1000 },
          { name: 'start_at', type: 'date' },
          { name: 'end_at', type: 'date' },
          { name: 'web_link', type: 'text', max: 2000 },
          { name: 'is_cancelled', type: 'bool' },
          { name: 'synced_at', type: 'autodate', onCreate: true, onUpdate: false },
        ],
        indexes: [
          'CREATE UNIQUE INDEX idx_labs_outlook_events_eid ON labs_outlook_events (outlook_event_id)',
          'CREATE INDEX idx_labs_outlook_events_user ON labs_outlook_events (user, start_at)',
        ],
      })
      app.save(col)
      console.log('0203: coleção labs_outlook_events criada')
    } else {
      console.log('0203: labs_outlook_events já existe — nada a fazer')
    }
  },
  (app) => {
    try {
      app.delete(app.findCollectionByNameOrId('labs_outlook_events'))
    } catch (_) {}
  },
)
