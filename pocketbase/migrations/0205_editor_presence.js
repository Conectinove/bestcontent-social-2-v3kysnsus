/// <reference path="../pb_data/types.d.ts" />
/**
 * Migration 0205 — coleção editor_presence (MidiaViva).
 *
 * Presença leve no editor de conteúdo: uma linha por (user, content_id) com
 * heartbeat `seen_at`. Create/update pelo PRÓPRIO usuário; leitura por
 * qualquer autenticado (para ver quem mais está no mesmo conteúdo —
 * mostra só nome/avatar, nunca o conteúdo em si).
 * Idempotente: pula se a coleção já existir.
 */
migrate(
  (app) => {
    // Idempotente: findCollectionByNameOrId LANÇA quando não existe — try/catch.
    try {
      app.findCollectionByNameOrId('editor_presence')
      return // já aplicada — no-op
    } catch (_) {
      // não existe ainda — cria abaixo
    }

    const collection = new Collection({
      name: 'editor_presence',
      // Regras de escrita: só o próprio usuário; leitura: autenticado.
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != '' && user = @request.auth.id",
      updateRule: "@request.auth.id != '' && user = @request.auth.id",
      deleteRule: "@request.auth.id != '' && user = @request.auth.id",
      fields: [
        {
          name: 'user',
          type: 'relation',
          required: true,
          maxSelect: 1,
          collectionId: '_pb_users_auth_',
        },
        { name: 'content_id', type: 'text', required: true },
        { name: 'seen_at', type: 'date' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_editor_presence_user_content ON editor_presence (user, content_id)',
        'CREATE INDEX idx_editor_presence_content ON editor_presence (content_id)',
      ],
    })

    app.save(collection)
  },
  (app) => {
    // Down reversível: remove a coleção se existir.
    try {
      const col = app.findCollectionByNameOrId('editor_presence')
      if (col) app.delete(col)
    } catch (_) {
      // Coleção já não existe — no-op.
    }
  },
)
