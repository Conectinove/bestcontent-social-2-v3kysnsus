migrate(
  (app) => {
    const brands = app.findCollectionByNameOrId('brands')

    // Coleção de ideias salvas da Explorar (/app/explorar): cada usuário guarda
    // suas próprias ideias (user = auth.id) com chave estável da ideia (idea_key)
    // para permitir salvar/remover e filtro único por usuário+ideia.
    const collection = new Collection({
      name: 'discover_saved_ideas',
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
        // Chave estável da ideia (título normalizado) para casar com o acervo
        // estático da Explorar mesmo sem relação com a coleção "ideas".
        { name: 'idea_key', type: 'text', required: true, min: 3, max: 300 },
        { name: 'title', type: 'text', required: true, min: 1, max: 300 },
        { name: 'description', type: 'text', max: 3000 },
        { name: 'category', type: 'text', max: 120 },
        { name: 'format', type: 'text', max: 60 },
        { name: 'funnel_objective', type: 'text', max: 60 },
        { name: 'badge', type: 'text', max: 120 },
        { name: 'cover_image', type: 'text', max: 1000 },
        { name: 'target_theme', type: 'text', max: 300 },
        { name: 'hashtags', type: 'json', maxSize: 2000 },
        { name: 'idea_kind', type: 'text', max: 30 },
        { name: 'brand', type: 'relation', collectionId: brands.id, maxSelect: 1 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_discover_saved_user_key ON discover_saved_ideas (user, idea_key)',
        'CREATE INDEX idx_discover_saved_user_created ON discover_saved_ideas (user, created DESC)',
      ],
    })
    app.save(collection)
  },
  (app) => {
    const collection = app.findCollectionByNameOrId('discover_saved_ideas')
    app.delete(collection)
  },
)
