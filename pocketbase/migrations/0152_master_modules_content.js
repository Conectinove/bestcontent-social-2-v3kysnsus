/// <reference path="../pb_data/types.d.ts" />
/**
 * Migration 0152 — conteúdo de páginas nativas nos módulos do Usuário Master.
 *
 * Estende master_modules (migration 0136) com:
 *  - content_type (select: '' nenhum | embed | html | json) — módulos criados
 *    com conteúdo abrem como PÁGINA NATIVA em /app/module/:key.
 *  - content (text) — o payload: URL/código de embed, HTML(CSS) ou JSON de
 *    definição de página (array de seções/blocos: título, texto, imagem...).
 *
 * Opcional (pode ser nulo) para não tocar nos 12+ módulos existentes: os
 * seeds e os módulos de rota continuam apontando para telas reais do app.
 *
 * Padrões da casa: objetos planos {name, type} (JSVM), SelectField SEMPRE com
 * array 'values' explícito INLINE (0130/0138/0145-0150), bool nunca required,
 * migration idempotente (guarda fields.getByName), record.id (nunca .getId()).
 */
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('master_modules')

    if (!col.fields.getByName('content_type')) {
      col.fields.add(
        new Field({
          name: 'content_type',
          type: 'select',
          required: false,
          values: ['', 'embed', 'html', 'json'],
          maxSelect: 1,
        }),
      )
    }
    if (!col.fields.getByName('content')) {
      col.fields.add(new Field({ name: 'content', type: 'text', required: false, max: 200000 }))
    }

    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('master_modules')
    if (col.fields.getByName('content_type')) col.fields.removeByName('content_type')
    if (col.fields.getByName('content')) col.fields.removeByName('content')
    app.save(col)
  },
)
