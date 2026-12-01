//
// 0173 — Threads de comentários e interações do Feed (/app/feed):
//   1. community_replies: parent_reply (relation, auto-resp), reply_path (text,
//      caminho de raiz p/ resposta, ex. "0001.0002."), likes_count (number).
//   2. community_reply_likes: 1 curtida por usuário por comentário (índice único).
//   3. community_saved_posts: posts salvos pelo usuário (índice único user+topic).
// Padrão da casa: coleções com campos planos {name, type}, idempotente (if !exists
// no down), user relation em create (record@pb não é aceito em campos relation
// sem opção options).
//
migrate(
  (app) => {
    // ---------- 1. community_replies: aninhamento + likes ----------
    const replies = app.findCollectionByNameOrId('community_replies')

    const hasField = (collection, name) => {
      try {
        collection.fields.getByName(name)
        return true
      } catch (_) {
        return false
      }
    }

    if (!hasField(replies, 'parent_reply')) {
      replies.fields.add(
        new RelationField({
          name: 'parent_reply',
          required: false,
          collectionId: replies.id,
          maxSelect: 1,
          cascadeDelete: false,
        }),
      )
    }
    if (!hasField(replies, 'reply_path')) {
      replies.fields.add(new TextField({ name: 'reply_path', required: false, max: 500 }))
    }
    if (!hasField(replies, 'likes_count')) {
      replies.fields.add(new NumberField({ name: 'likes_count', required: false, onlyInt: true }))
    }

    // Índices de busca rápida por thread.
    const existingIdx = {}
    try {
      for (const idx of replies.indexes) existingIdx[String(idx).split(' ')[2]] = true
    } catch (_) {}
    const wantIdx = {
      idx_comm_replies_parent:
        'CREATE INDEX `idx_comm_replies_parent` ON community_replies (parent_reply)',
      idx_comm_replies_path:
        'CREATE INDEX `idx_comm_replies_path` ON community_replies (reply_path)',
    }
    let indexes = replies.indexes
    for (const name of Object.keys(wantIdx)) {
      if (!existingIdx[name]) indexes = [...indexes, wantIdx[name]]
    }
    replies.indexes = indexes
    app.save(replies)

    // ---------- 2. community_reply_likes ----------
    let likes
    try {
      likes = app.findCollectionByNameOrId('community_reply_likes')
    } catch (_) {
      likes = new Collection({
        name: 'community_reply_likes',
        type: 'base',
        listRule: "@request.auth.id != '' && user = @request.auth.id",
        viewRule: "@request.auth.id != ''",
        createRule: "@request.auth.id != '' && user = @request.auth.id",
        updateRule: null,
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
          {
            name: 'reply',
            type: 'relation',
            required: true,
            collectionId: replies.id,
            cascadeDelete: true,
            maxSelect: 1,
          },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        ],
        indexes: [
          'CREATE UNIQUE INDEX idx_reply_likes_unique ON community_reply_likes (user, reply)',
          'CREATE INDEX idx_reply_likes_reply ON community_reply_likes (reply)',
        ],
      })
      app.save(likes)
    }

    // ---------- 3. community_saved_posts ----------
    let saved
    try {
      saved = app.findCollectionByNameOrId('community_saved_posts')
    } catch (_) {
      saved = new Collection({
        name: 'community_saved_posts',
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
          {
            name: 'topic',
            type: 'relation',
            required: true,
            collectionId: app.findCollectionByNameOrId('community_topics').id,
            cascadeDelete: true,
            maxSelect: 1,
          },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        ],
        indexes: [
          'CREATE UNIQUE INDEX idx_saved_posts_unique ON community_saved_posts (user, topic)',
          'CREATE INDEX idx_saved_posts_user ON community_saved_posts (user, created DESC)',
        ],
      })
      app.save(saved)
    }
  },
  (app) => {
    // Down idempotente: remove só o que esta migration criou.
    try {
      const saved = app.findCollectionByNameOrId('community_saved_posts')
      app.delete(saved)
    } catch (_) {}
    try {
      const likes = app.findCollectionByNameOrId('community_reply_likes')
      app.delete(likes)
    } catch (_) {}
    try {
      const replies = app.findCollectionByNameOrId('community_replies')
      const hasField = (name) => {
        try {
          replies.fields.getByName(name)
          return true
        } catch (_) {
          return false
        }
      }
      if (hasField('parent_reply')) replies.fields.removeByName('parent_reply')
      if (hasField('reply_path')) replies.fields.removeByName('reply_path')
      if (hasField('likes_count')) replies.fields.removeByName('likes_count')
      app.save(replies)
    } catch (_) {}
  },
)
