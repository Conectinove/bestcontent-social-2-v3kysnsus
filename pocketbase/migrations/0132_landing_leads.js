/// <reference path="../pb_data/types.d.ts" />
/**
 * Migration 0132 — Leads do formulário de captura das landing pages.
 * Coleção nova `landing_leads`: um record por envio do formulário da landing,
 * vinculado ao dono (user) e à página (portal_pages). Padrão idempotente da casa.
 */
migrate(
  (app) => {
    let leadsCol = null
    try {
      leadsCol = app.findCollectionByNameOrId('landing_leads')
    } catch (_) {
      leadsCol = null
    }
    if (leadsCol) return

    leadsCol = new Collection({
      name: 'landing_leads',
      type: 'base',
      // Público cria (formulário sem login); só o dono lê/apaga.
      listRule: '@request.auth.id != "" && user = @request.auth.id',
      viewRule: '@request.auth.id != "" && user = @request.auth.id',
      createRule: '@request.body.user != "" && @request.body.portal_page != ""',
      updateRule: null,
      deleteRule: '@request.auth.id != "" && user = @request.auth.id',
      fields: [
        {
          name: 'user',
          type: 'relation',
          required: true,
          collectionId: '_pb_users_auth_',
          maxSelect: 1,
          cascadeDelete: true,
        },
        {
          name: 'portal_page',
          type: 'relation',
          required: true,
          collectionId: app.findCollectionByNameOrId('portal_pages').id,
          maxSelect: 1,
          cascadeDelete: true,
        },
        { name: 'name', type: 'text', required: true, max: 200 },
        { name: 'email', type: 'email', required: true },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
      ],
      indexes: [
        'CREATE INDEX idx_landing_leads_page ON landing_leads (portal_page, created DESC)',
        'CREATE INDEX idx_landing_leads_user ON landing_leads (user)',
      ],
    })
    app.save(leadsCol)
  },
  (app) => {
    try {
      app.delete(app.findCollectionByNameOrId('landing_leads'))
    } catch (_) {}
  },
)
