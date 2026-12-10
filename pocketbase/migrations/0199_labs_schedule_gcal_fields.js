/// <reference path="../pb_data/types.d.ts" />
// 0199: labs_publication_schedule ganha o rastro da sincronização com o Google
// Calendar do DONO (owner mode, toolkit googlecalendar — $connectors
// .executeAsOwner no hook labs_schedule.js):
//   gcal_event_id — id do evento criado (dedup: reexecução do cron não
//                   duplica o evento quando já está preenchido);
//   gcal_status   — '' | 'synced' | 'failed'.
// Padrão idempotente da casa: NUNCA editar a migration original (0197);
// campos novos só se ainda não existirem.
migrate(
  (app) => {
    let col = null
    try {
      col = app.findCollectionByNameOrId('labs_publication_schedule')
    } catch (_) {
      return
    }
    if (!col.fields.getByName('gcal_event_id')) {
      col.fields.add(new TextField({ name: 'gcal_event_id', required: false, max: 200 }))
    }
    if (!col.fields.getByName('gcal_status')) {
      col.fields.add(new TextField({ name: 'gcal_status', required: false, max: 20 }))
    }
    app.save(col)
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('labs_publication_schedule')
      if (col.fields.getByName('gcal_event_id')) col.fields.removeByName('gcal_event_id')
      if (col.fields.getByName('gcal_status')) col.fields.removeByName('gcal_status')
      app.save(col)
    } catch (_) {}
  },
)
