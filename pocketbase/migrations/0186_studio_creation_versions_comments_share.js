/**
 * Migração 0186 — Recursos de colaboração do Studio:
 * - collection studio_creation_versions (histórico de versões de uma criação)
 * - collection studio_creation_comments (comentários em tempo real)
 * - campos em studio_creations: shared_to_feed (bool), feed_topic_id (text)
 * Idempotente: cria/atualiza só quando o objeto não existe ainda.
 *
 * Regras da casa: user relation obrigatória, objetos planos {name, type},
 * autodate created/updated.
 */
migrate(
  (app) => {
    const usersCol = app.findCollectionByNameOrId('_pb_users_auth_')
    let creationsCol
    try {
      creationsCol = app.findCollectionByNameOrId('studio_creations')
    } catch (_) {
      creationsCol = null
    }

    // 1. studio_creation_versions
    let versionsCol = null
    try {
      versionsCol = app.findCollectionByNameOrId('studio_creation_versions')
    } catch (_) {
      versionsCol = null
    }
    if (!versionsCol) {
      const col = new Collection({
        name: 'studio_creation_versions',
        type: 'base',
        listRule: "@request.auth.id != '' && creation.user = @request.auth.id",
        viewRule: "@request.auth.id != '' && creation.user = @request.auth.id",
        createRule:
          "@request.auth.id != '' && @request.body.creation.user = @request.auth.id && @request.body.user = @request.auth.id",
        updateRule: null,
        deleteRule: "@request.auth.id != '' && creation.user = @request.auth.id",
        fields: [
          {
            name: 'user',
            type: 'relation',
            required: true,
            collectionId: usersCol.id,
            cascadeDelete: false,
            maxSelect: 1,
          },
          {
            name: 'creation',
            type: 'relation',
            required: true,
            collectionId: creationsCol ? creationsCol.id : usersCol.id,
            cascadeDelete: true,
            maxSelect: 1,
          },
          { name: 'prompt', type: 'text' },
          { name: 'preview_url', type: 'text' },
          { name: 'output_content', type: 'text' },
          { name: 'model_id', type: 'text' },
          { name: 'model_name', type: 'text' },
          { name: 'aspect_ratio', type: 'text' },
          { name: 'style_preset', type: 'text' },
          { name: 'label', type: 'text' },
          { name: 'version_number', type: 'number' },
          { name: 'is_original', type: 'bool' },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: [
          'CREATE INDEX idx_studio_versions_creation ON studio_creation_versions (creation)',
          'CREATE INDEX idx_studio_versions_user ON studio_creation_versions (user)',
        ],
      })
      app.save(col)
    }

    // 2. studio_creation_comments
    let commentsCol = null
    try {
      commentsCol = app.findCollectionByNameOrId('studio_creation_comments')
    } catch (_) {
      commentsCol = null
    }
    if (!commentsCol) {
      const col = new Collection({
        name: 'studio_creation_comments',
        type: 'base',
        listRule: "@request.auth.id != '' && creation.user = @request.auth.id",
        viewRule: "@request.auth.id != '' && creation.user = @request.auth.id",
        createRule:
          "@request.auth.id != '' && @request.body.user = @request.auth.id && @request.body.creation.user = @request.auth.id",
        updateRule: "@request.auth.id != '' && user = @request.auth.id",
        deleteRule:
          "@request.auth.id != '' && (user = @request.auth.id || creation.user = @request.auth.id)",
        fields: [
          {
            name: 'user',
            type: 'relation',
            required: true,
            collectionId: usersCol.id,
            cascadeDelete: false,
            maxSelect: 1,
          },
          {
            name: 'creation',
            type: 'relation',
            required: true,
            collectionId: creationsCol ? creationsCol.id : usersCol.id,
            cascadeDelete: true,
            maxSelect: 1,
          },
          { name: 'content', type: 'text', required: true },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: [
          'CREATE INDEX idx_studio_comments_creation ON studio_creation_comments (creation)',
          'CREATE INDEX idx_studio_comments_user ON studio_creation_comments (user)',
        ],
      })
      app.save(col)
    }

    // 3. Campos de compartilhamento em studio_creations
    if (creationsCol) {
      let hasShared = false
      let hasTopic = false
      for (let i = 0; i < creationsCol.fields.length; i++) {
        const f = creationsCol.fields[i]
        if (f && f.name === 'shared_to_feed') hasShared = true
        if (f && f.name === 'feed_topic_id') hasTopic = true
      }
      if (!hasShared) {
        creationsCol.fields.add(new Field({ name: 'shared_to_feed', type: 'bool' }))
      }
      if (!hasTopic) {
        creationsCol.fields.add(new Field({ name: 'feed_topic_id', type: 'text' }))
      }
      app.save(creationsCol)
    }
  },
  (app) => {
    try {
      const c = app.findCollectionByNameOrId('studio_creation_comments')
      app.delete(c)
    } catch (_) {}
    try {
      const v = app.findCollectionByNameOrId('studio_creation_versions')
      app.delete(v)
    } catch (_) {}
    try {
      const sc = app.findCollectionByNameOrId('studio_creations')
      const fields = sc.fields
      const kept = []
      for (let i = 0; i < fields.length; i++) {
        const f = fields[i]
        if (f && f.name !== 'shared_to_feed' && f.name !== 'feed_topic_id') kept.push(f)
      }
      sc.fields = kept
      app.save(sc)
    } catch (_) {}
  },
)
