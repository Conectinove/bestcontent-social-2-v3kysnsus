/// <reference path="../pb_data/types.d.ts" />
/**
 * Migration 0135 — Mensagens do bloco "formulário de contato" do portal.
 * Coleção nova `portal_contact_messages`: um record por envio do formulário
 * público (nome + email + mensagem), vinculado ao dono (user), à marca (brand),
 * ao portal (brand_portals) e à página (portal_pages). Padrão idempotente da
 * casa (mesma forma das migrations 0090/0092/0132).
 */
migrate(
  (app) => {
    let col = null
    try {
      col = app.findCollectionByNameOrId('portal_contact_messages')
    } catch (_) {
      col = null
    }
    if (col) return

    const portalPages = app.findCollectionByNameOrId('portal_pages')
    const brands = app.findCollectionByNameOrId('brands')
    const portals = app.findCollectionByNameOrId('brand_portals')

    col = new Collection({
      name: 'portal_contact_messages',
      type: 'base',
      // Visitante cria via rota pública do hook (bypassRule lá); só o dono lê/apaga.
      listRule: '@request.auth.id != "" && user = @request.auth.id',
      viewRule: '@request.auth.id != "" && user = @request.auth.id',
      createRule: null,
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
          name: 'brand',
          type: 'relation',
          required: true,
          collectionId: brands.id,
          maxSelect: 1,
          cascadeDelete: true,
        },
        {
          name: 'portal',
          type: 'relation',
          required: true,
          collectionId: portals.id,
          maxSelect: 1,
          cascadeDelete: true,
        },
        {
          name: 'page',
          type: 'relation',
          required: true,
          collectionId: portalPages.id,
          maxSelect: 1,
          cascadeDelete: true,
        },
        { name: 'name', type: 'text', required: true, max: 200 },
        { name: 'email', type: 'email', required: true },
        { name: 'message', type: 'text', required: true, max: 5000 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
      ],
      indexes: [
        'CREATE INDEX idx_portal_contact_user ON portal_contact_messages (user, created DESC)',
        'CREATE INDEX idx_portal_contact_page ON portal_contact_messages (page, created DESC)',
      ],
    })
    app.save(col)
  },
  (app) => {
    try {
      app.delete(app.findCollectionByNameOrId('portal_contact_messages'))
    } catch (_) {}
  },
)
