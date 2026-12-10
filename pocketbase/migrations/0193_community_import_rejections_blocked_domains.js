/// <reference path="../pb_data/types.d.ts" />
/**
 * 0193 — Histórico de importações recusadas + domínios bloqueados da comunidade.
 *
 * 1. community_import_rejections: uma linha por importação de notícia recusada
 *    (endereço interno, próprio servidor, domínio bloqueado, host inválido).
 * 2. community_blocked_domains: domínios que o admin bloqueia manualmente
 *    (match por domínio e subdomínios, feito no hook de importação).
 *
 * Regras null: acesso só por rotas/hooks (superuser nas regras). Idempotente.
 */
migrate(
  (app) => {
    const usersCol = app.findCollectionByNameOrId('users')

    // ---- 1. Histórico de recusas ------------------------------------------
    let rejCol = null
    try {
      rejCol = app.findCollectionByNameOrId('community_import_rejections')
    } catch (_) {
      rejCol = null
    }
    if (!rejCol) {
      rejCol = new Collection({
        name: 'community_import_rejections',
        type: 'base',
        fields: [
          {
            name: 'user',
            type: 'relation',
            required: true,
            collectionId: usersCol.id,
            maxSelect: 1,
            cascadeDelete: true,
          },
          { name: 'user_name', type: 'text' },
          { name: 'url', type: 'text' },
          { name: 'host', type: 'text' },
          { name: 'reason', type: 'text' },
        ],
        listRule: null,
        viewRule: null,
        createRule: null,
        updateRule: null,
        deleteRule: null,
      })
      rejCol.indexes = [
        'CREATE INDEX idx_community_import_rejections_user ON community_import_rejections (user)',
      ]
      app.save(rejCol)
    }

    // ---- 2. Domínios bloqueados -------------------------------------------
    let domCol = null
    try {
      domCol = app.findCollectionByNameOrId('community_blocked_domains')
    } catch (_) {
      domCol = null
    }
    if (!domCol) {
      domCol = new Collection({
        name: 'community_blocked_domains',
        type: 'base',
        fields: [
          { name: 'domain', type: 'text', required: true },
          { name: 'note', type: 'text' },
          {
            name: 'user',
            type: 'relation',
            required: true,
            collectionId: usersCol.id,
            maxSelect: 1,
            cascadeDelete: true,
          },
        ],
        listRule: null,
        viewRule: null,
        createRule: null,
        updateRule: null,
        deleteRule: null,
      })
      domCol.indexes = [
        'CREATE UNIQUE INDEX idx_community_blocked_domains_domain ON community_blocked_domains (domain)',
      ]
      app.save(domCol)
    }
  },
  (app) => {
    try {
      app.delete(app.findCollectionByNameOrId('community_blocked_domains'))
    } catch (_) {
      // nada a reverter
    }
    try {
      app.delete(app.findCollectionByNameOrId('community_import_rejections'))
    } catch (_) {
      // nada a reverter
    }
  },
)
