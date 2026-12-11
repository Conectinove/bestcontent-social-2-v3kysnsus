migrate(
  (app) => {
    // Coleção de favoritos de filtros do Feed (sincronização entre
    // dispositivos): cada registro é uma combinação salva de um usuário
    // (user = auth.id). O combo (author/period/sort/platform) vai em json
    // para o app renderizar sem conversão por campo.
    const collection = new Collection({
      name: 'feed_filter_favorites',
      type: 'base',
      listRule: "@request.auth.id != '' && user = @request.auth.id",
      viewRule: "@request.auth.id != '' && user = @request.auth.id",
      createRule: "@request.auth.id != '' && user = @request.auth.id",
      updateRule: "@request.auth.id != '' && user = @request.auth.id",
      deleteRule: "@request.auth.id != '' && user = @request.auth.id",
      fields: [
        {
          name: 'user',
          type: 'relation',
          required: true,
          collectionId: '_pb_users_auth_',
          cascadeDelete: true,
          maxSelect: 1,
        },
        { name: 'name', type: 'text', required: true, min: 1, max: 120 },
        { name: 'combo', type: 'json', maxSize: 2000 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_feed_fav_user_created ON feed_filter_favorites (user, created DESC)',
      ],
    })
    app.save(collection)
  },
  (app) => {
    const collection = app.findCollectionByNameOrId('feed_filter_favorites')
    app.delete(collection)
  },
)
