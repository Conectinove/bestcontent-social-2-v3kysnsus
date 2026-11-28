/// <reference path="../pb_data/types.d.ts" />
/**
 * Migration 0134 — Tema global do portal (pedido "customizar fontes e cores
 * globais"): campo json opcional `global_theme` em brand_portals (fontFamily,
 * accentColor, bgColor, textColor). Mesmo padrão idempotente da migration 0133
 * (global_seo). Precedência na pública: tema global < estilo do bloco.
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
    let hasTheme = false
    for (const f of fields) {
      if (f.name === 'global_theme') hasTheme = true
    }
    if (hasTheme) return

    col.fields.add(
      new Field({
        name: 'global_theme',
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
        if (f.name === 'global_theme') {
          fields.removeByName('global_theme')
          break
        }
      }
      app.save(col)
    } catch (_) {}
  },
)
