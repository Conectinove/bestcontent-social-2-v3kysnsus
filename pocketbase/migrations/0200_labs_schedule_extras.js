/// <reference path="../pb_data/types.d.ts" />
// 0200: labs_schedule extras — lembretes e Outlook Calendar da DONA (owner
// mode, toolkit outlook — $connectors.executeAsOwner no hook labs_schedule.js):
//   em labs_publication_schedule (padrão aditivo da 0199: NUNCA editar a
//   migration original 0197; campo novo só se ainda não existir):
//     reminder_minutes  — disparar lembrete X min antes (0 = sem lembrete);
//     reminder_sent_at  — idempotência do lembrete (preenchido = já enviado);
//     outlook_event_id  — id do evento criado no Outlook (dedup);
//     outlook_status    — '' | 'synced' | 'failed'.
//   coleção NOVA labs_gcal_events — espelho dos eventos lidos do Google
//   Calendar da dona (sync de volta ao app, dedup por gcal_event_id); escrita
//   só via hook labs_schedule.js (regras travadas em null).
migrate(
  (app) => {
    let col = null
    try {
      col = app.findCollectionByNameOrId('labs_publication_schedule')
    } catch (_) {
      col = null
    }
    if (col) {
      if (!col.fields.getByName('reminder_minutes')) {
        col.fields.add(
          new NumberField({ name: 'reminder_minutes', onlyInt: true, min: 0, max: 20160 }),
        )
      }
      if (!col.fields.getByName('reminder_sent_at')) {
        col.fields.add(new DateField({ name: 'reminder_sent_at' }))
      }
      if (!col.fields.getByName('outlook_event_id')) {
        col.fields.add(new TextField({ name: 'outlook_event_id', required: false, max: 500 }))
      }
      if (!col.fields.getByName('outlook_status')) {
        col.fields.add(new TextField({ name: 'outlook_status', required: false, max: 30 }))
      }
      app.save(col)
    }

    let gcol = null
    try {
      gcol = app.findCollectionByNameOrId('labs_gcal_events')
    } catch (_) {
      gcol = null
    }
    if (!gcol) {
      gcol = new Collection({
        name: 'labs_gcal_events',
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
          { name: 'gcal_event_id', type: 'text', required: true, max: 500 },
          { name: 'calendar_id', type: 'text', max: 300 },
          { name: 'summary', type: 'text', max: 2000 },
          { name: 'description', type: 'text', max: 5000 },
          { name: 'start_at', type: 'date' },
          { name: 'end_at', type: 'date' },
          { name: 'html_link', type: 'text', max: 2000 },
          { name: 'synced_at', type: 'autodate', onCreate: true, onUpdate: false },
        ],
        indexes: [
          'CREATE UNIQUE INDEX idx_labs_gcal_events_eid ON labs_gcal_events (gcal_event_id)',
          'CREATE INDEX idx_labs_gcal_events_user ON labs_gcal_events (user, start_at)',
        ],
      })
      app.save(gcol)
    }
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('labs_publication_schedule')
      if (col.fields.getByName('reminder_minutes')) col.fields.removeByName('reminder_minutes')
      if (col.fields.getByName('reminder_sent_at')) col.fields.removeByName('reminder_sent_at')
      if (col.fields.getByName('outlook_event_id')) col.fields.removeByName('outlook_event_id')
      if (col.fields.getByName('outlook_status')) col.fields.removeByName('outlook_status')
      app.save(col)
    } catch (_) {}
    try {
      app.delete(app.findCollectionByNameOrId('labs_gcal_events'))
    } catch (_) {}
  },
)
