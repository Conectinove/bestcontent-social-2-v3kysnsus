// Migration 0207 — coleção publication_schedules (MidiaViva).
// Agendamento de publicação criado NO EDITOR (/app/content/new): data/hora
// escolhida pelo usuário + snapshot do conteúdo a publicar. O cron publica no
// horário, marca published_at e nunca repete.
// Idempotente (guard por nome), down reversível. Objetos planos {name, type}.

migrate(
  (app) => {
    let collection = null
    try {
      collection = app.findCollectionByNameOrId('publication_schedules')
    } catch (e) {
      collection = null
    }
    if (collection) return

    const users = app.findCollectionByNameOrId('users')

    collection = new Collection({
      name: 'publication_schedules',
      type: 'base',
      fields: [
        {
          name: 'user',
          type: 'relation',
          required: true,
          collectionId: users.id,
          maxSelect: 1,
          cascadeDelete: true,
        },
        { name: 'post', type: 'text', required: false },
        { name: 'network', type: 'text', required: false },
        { name: 'caption', type: 'text', required: false },
        { name: 'media_url', type: 'text', required: false },
        { name: 'scheduled_at', type: 'date', required: true },
        {
          name: 'status',
          type: 'select',
          required: true,
          maxSelect: 1,
          values: ['scheduled', 'published', 'failed'],
        },
        { name: 'published_at', type: 'date', required: false },
        { name: 'error', type: 'text', required: false },
        { name: 'external_id', type: 'text', required: false },
      ],
      listRule: '@request.auth.id != "" && user = @request.auth.id',
      viewRule: '@request.auth.id != "" && user = @request.auth.id',
      createRule: '@request.auth.id != "" && user = @request.auth.id',
      updateRule: '@request.auth.id != "" && user = @request.auth.id',
      deleteRule: '@request.auth.id != "" && user = @request.auth.id',
    })
    app.save(collection)
  },
  (app) => {
    try {
      const collection = app.findCollectionByNameOrId('publication_schedules')
      app.delete(collection)
    } catch (e) {
      // já não existe — idempotente
    }
  },
)
