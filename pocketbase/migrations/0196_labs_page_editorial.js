/// <reference path="../pb_data/types.d.ts" />
// 0196: labs_page_editorial — conteúdo editorial da página /app/labs editável
// pelo admin master (hero, seções, destaques da semana). Leitura pública
// (listRule/viewRule vazias), escrita SOMENTE via hook /backend/v1/labs/editorial
// com checagem admin server-side — as regras de escrita da coleção ficam
// travadas (null). Padrão idempotente da casa (0124): coleção nova só se não
// existir, objetos planos nos fields.
migrate(
  (app) => {
    let col = null
    try {
      col = app.findCollectionByNameOrId('labs_page_editorial')
    } catch (_) {
      col = null
    }
    if (!col) {
      col = new Collection({
        name: 'labs_page_editorial',
        type: 'base',
        listRule: '',
        viewRule: '',
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          {
            name: 'user',
            type: 'relation',
            required: true,
            collectionId: '_pb_users_auth_',
            maxSelect: 1,
            cascadeDelete: true,
          },
          { name: 'page_id', type: 'text', required: true, max: 100 },
          { name: 'settings', type: 'json' },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: [
          'CREATE UNIQUE INDEX idx_labs_page_editorial_page ON labs_page_editorial (page_id)',
        ],
      })
      app.save(col)
    } else {
      if (!col.fields.getByName('page_id')) {
        col.fields.add(new TextField({ name: 'page_id', required: true, max: 100 }))
      }
      if (!col.fields.getByName('settings')) {
        col.fields.add(new JSONField({ name: 'settings' }))
      }
      app.save(col)
    }
  },
  (app) => {
    try {
      app.delete(app.findCollectionByNameOrId('labs_page_editorial'))
    } catch (_) {}
  },
)
