/**
 * Migração 0187 — Coleção studio_projects: canvas do Studio compartilhado com
 * a equipe (colaboração ao vivo de projetos, usado por StudioCollaborationModal).
 *
 * Regras da casa: user relation obrigatória, objetos planos {name, type},
 * autodate created/updated, índices por user. Idempotente.
 */
migrate(
  (app) => {
    const usersCol = app.findCollectionByNameOrId('_pb_users_auth_')

    let existing = null
    try {
      existing = app.findCollectionByNameOrId('studio_projects')
    } catch (_) {
      existing = null
    }
    if (existing) return

    const col = new Collection({
      name: 'studio_projects',
      type: 'base',
      listRule: "@request.auth.id != '' && user = @request.auth.id",
      viewRule: "@request.auth.id != '' && user = @request.auth.id",
      updateRule: "@request.auth.id != '' && user = @request.auth.id",
      deleteRule: "@request.auth.id != '' && user = @request.auth.id",
      createRule: "@request.auth.id != '' && @request.body.user = @request.auth.id",
      fields: [
        {
          name: 'user',
          type: 'relation',
          required: true,
          collectionId: usersCol.id,
          cascadeDelete: false,
          maxSelect: 1,
        },
        { name: 'title', type: 'text', required: true },
        { name: 'current_type', type: 'text' },
        { name: 'prompt', type: 'text' },
        { name: 'model_id', type: 'text' },
        { name: 'attached_assets', type: 'json' },
        { name: 'collaborator_names', type: 'json' },
        { name: 'comments', type: 'json' },
        { name: 'status', type: 'text' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX idx_studio_projects_user ON studio_projects (user)'],
    })
    app.save(col)
  },
  (app) => {
    try {
      const c = app.findCollectionByNameOrId('studio_projects')
      app.delete(c)
    } catch (_) {}
  },
)
