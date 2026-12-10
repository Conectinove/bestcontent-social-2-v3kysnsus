// Migration 0206 — coleção social_publishes (MidiaViva).
// Registra o resultado da publicação de um post do usuário em
// instagram/facebook/tiktok(pacote manual), para o painel de métricas.
// Idempotente (guard por nome), down reversível. Objetos planos {name, type}.

migrate(
  (app) => {
    let collection = null
    try {
      collection = app.findCollectionByNameOrId('social_publishes')
    } catch (e) {
      collection = null
    }
    if (collection) return

    const users = app.findCollectionByNameOrId('users')
    const posts = app.findCollectionByNameOrId('posts')

    collection = new Collection({
      name: 'social_publishes',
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
        {
          name: 'post',
          type: 'relation',
          required: false,
          collectionId: posts.id,
          maxSelect: 1,
          cascadeDelete: true,
        },
        {
          name: 'network',
          type: 'select',
          required: true,
          maxSelect: 1,
          values: ['instagram', 'facebook', 'tiktok'],
        },
        { name: 'external_id', type: 'text', required: false },
        {
          name: 'status',
          type: 'select',
          required: true,
          maxSelect: 1,
          values: ['published', 'failed'],
        },
      ],
      listRule: '@request.auth.id != "" && user = @request.auth.id',
      viewRule: '@request.auth.id != "" && user = @request.auth.id',
      createRule: '@request.auth.id != "" && user = @request.auth.id',
      updateRule: null,
      deleteRule: null,
    })
    app.save(collection)
  },
  (app) => {
    try {
      const collection = app.findCollectionByNameOrId('social_publishes')
      app.delete(collection)
    } catch (e) {
      // já não existe — idempotente
    }
  },
)
