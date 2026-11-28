/// <reference path="../pb_data/types.d.ts" />
/**
 * Migration 0133 — SEO global do portal (pedidos "editar seo global do portal").
 * Campos json/optionais em brand_portals: global_seo (título, descrição,
 * robotsNoindex) aplicado como padrão na página pública quando a página não tem
 * SEO próprio. Idempotente: só adiciona os campos se ainda não existirem.
 */
migrate(
  (app) => {
    let col = null
    try {
      col = app.findCollectionByNameOrId('brand_portals')
    } catch (_) {
      col = null
    }
    if (!col) return

    const fields = col.fields
    let hasSeo = false
    for (const f of fields) {
      if (f.name === 'global_seo') hasSeo = true
    }
    if (hasSeo) return

    col.fields.add(
      new Field({
        name: 'global_seo',
        type: 'json',
        required: false,
      }),
    )
    app.save(col)
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('brand_portals')
      const fields = col.fields
      for (const f of fields) {
        if (f.name === 'global_seo') {
          fields.removeByName('global_seo')
          break
        }
      }
      app.save(col)
    } catch (_) {}
  },
)
