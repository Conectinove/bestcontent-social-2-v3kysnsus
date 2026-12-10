/// <reference path="../pb_data/types.d.ts" />
/**
 * 0192 — Follows de usuário + notificação de novo seguidor.
 *
 * 1. Cria a coleção user_follows (se não existir): seguidor → seguido,
 *    com índice único (follower, following) para impedir follow duplicado.
 *    Regras: qualquer autenticado cria; só o próprio seguidor lê/apaga o
 *    SEU registro de follow (ou admin).
 * 2. Adiciona 'new_follower' ao enum notifications.type (migration 0158/0160:
 *    14 valores, 'new_follower' ainda não existe).
 *
 * Padrão da casa: idempotente, objetos planos {name, type} nos fields,
 * SelectField com array 'values' explícito (push in-place aqui é sobre um
 * array JS puro do field carregado, não construtor).
 */
migrate(
  (app) => {
    // ---- 1. Coleção user_follows ------------------------------------------
    let followsCol = null
    try {
      followsCol = app.findCollectionByNameOrId('user_follows')
    } catch (_) {
      followsCol = null
    }
    if (!followsCol) {
      const usersCol = app.findCollectionByNameOrId('users')
      followsCol = new Collection({
        name: 'user_follows',
        type: 'base',
        fields: [
          {
            name: 'follower',
            type: 'relation',
            required: true,
            collectionId: usersCol.id,
            maxSelect: 1,
            cascadeDelete: true,
          },
          {
            name: 'following',
            type: 'relation',
            required: true,
            collectionId: usersCol.id,
            maxSelect: 1,
            cascadeDelete: true,
          },
        ],
        listRule:
          '@request.auth.id != "" && (follower = @request.auth.id || following = @request.auth.id || @request.auth.is_admin = true)',
        viewRule:
          '@request.auth.id != "" && (follower = @request.auth.id || following = @request.auth.id || @request.auth.is_admin = true)',
        createRule: '@request.auth.id != "" && @request.body.follower = @request.auth.id',
        updateRule: null,
        deleteRule: '@request.auth.id != "" && follower = @request.auth.id',
      })
      followsCol.indexes = [
        'CREATE UNIQUE INDEX idx_user_follows_pair ON user_follows (follower, following)',
        'CREATE INDEX idx_user_follows_following ON user_follows (following)',
      ]
      app.save(followsCol)
    }

    // ---- 2. 'new_follower' no enum notifications.type ----------------------
    const notifCol = app.findCollectionByNameOrId('notifications')
    const typeField = notifCol.fields.getByName('type')
    if (
      typeField &&
      Array.isArray(typeField.values) &&
      typeField.values.indexOf('new_follower') === -1
    ) {
      typeField.values.push('new_follower')
      app.save(notifCol)
    }
  },
  (app) => {
    const notifCol = app.findCollectionByNameOrId('notifications')
    const typeField = notifCol.fields.getByName('type')
    if (typeField && Array.isArray(typeField.values)) {
      const idx = typeField.values.indexOf('new_follower')
      if (idx !== -1) {
        typeField.values.splice(idx, 1)
        app.save(notifCol)
      }
    }
    try {
      const col = app.findCollectionByNameOrId('user_follows')
      app.delete(col)
    } catch (_) {
      // coleção não existe — nada a reverter
    }
  },
)
