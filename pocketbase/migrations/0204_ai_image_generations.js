// =========================================================================
// Migration 0204 — coleção ai_image_generations (histórico de imagens geradas
// por IA, CONTA DO DONO via owner mode OpenAI no hook ai_image_generate.js).
//
// Idempotente (guard por findCollectionByNameOrId) e com down reversível.
// Regras: leitura só do dono do registro (@request.auth.id e relation user);
// escrita é do hook (create/update/delete null = superuser/hooks).
// Campos planos {name, type} — padrão das migrations 00090/00092.
// =========================================================================

migrate(
  (app) => {
    try {
      app.findCollectionByNameOrId('ai_image_generations')
      return // já aplicada — idempotente
    } catch (_) {
      // não existe ainda — cria abaixo
    }

    const collection = new Collection({
      name: 'ai_image_generations',
      type: 'base',
      listRule: "@request.auth.id != '' && user = @request.auth.id",
      viewRule: "@request.auth.id != '' && user = @request.auth.id",
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        {
          name: 'user',
          type: 'relation',
          required: true,
          collectionId: '_pb_users_auth_',
          cascadeDelete: true,
          maxSelect: 1,
        },
        { name: 'prompt', type: 'text', required: true, max: 4000 },
        { name: 'style_hint', type: 'text', max: 200 },
        { name: 'size', type: 'text', max: 20 },
        { name: 'url', type: 'url', required: true },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
    })
    app.save(collection)
  },
  (app) => {
    // Down reversível: remove a coleção se existir.
    try {
      const col = app.findCollectionByNameOrId('ai_image_generations')
      app.delete(col)
    } catch (_) {
      // já não existe — nada a fazer
    }
  },
)
