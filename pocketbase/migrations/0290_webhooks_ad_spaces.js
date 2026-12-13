/// <reference path="../pb_data/types.d.ts" />
// =========================================================================
// 0290 — Webhooks admin + Espaços de anúncios do portal.
//
// Coleções:
//  - webhooks        : webhooks registrados pelo admin (nome, url, eventos,
//                      segredo p/ assinatura HMAC, ativo).
//  - webhook_events  : log de cada disparo (payload, status, resposta,
//                      tentativas) — escrita só pelo servidor (reenvio via
//                      rota no hook webhook_dispatcher.js).
//  - ad_spaces       : espaços de anúncio (posição, período, imagem/link,
//                      ativo) + contadores atômicos de impressões/cliques.
// Campos em objetos planos {name, type} (padrão das migrations do projeto).
// Idempotente: só cria se a coleção não existir.
// =========================================================================

migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('users')

    // ---- webhooks ----
    let webhooks
    try {
      webhooks = app.findCollectionByNameOrId('webhooks')
      ality: {
      }
    } catch (_) {
      webhooks = null
    }
    if (!webhooks) {
      webhooks = new Collection({
        name: 'webhooks',
        type: 'base',
        fields: [
          { name: 'name', type: 'text', required: true, max: 120 },
          { name: 'url', type: 'url', required: true },
          { name: 'events', type: 'json' },
          { name: 'secret', type: 'text', max: 200 },
          { name: 'active', type: 'bool' },
          { name: 'user', type: 'relation', required: true, collectionId: users.id, maxSelect: 1 },
        ],
      })
      webhooks.listRule = "user = @request.auth.id || @request.auth.role = 'admin'"
      webhooks.viewRule = "user = @request.auth.id || @request.auth.role = 'admin'"
      webhooks.createRule = '@request.auth.id != "" && user = @request.auth.id'
      webhooks.updateRule = "user = @request.auth.id || @request.auth.role = 'admin'"
      webhooks.deleteRule = "user = @request.auth.id || @request.auth.role = 'admin'"
      app.save(webhooks)
      console.log('0290: coleção webhooks criada')
    }

    // ---- webhook_events ----
    let events
    try {
      events = app.findCollectionByNameOrId('webhook_events')
    } catch (_) {
      events = null
    }
    if (!events) {
      const hooksCol = app.findCollectionByNameOrId('webhooks')
      events = new Collection({
        name: 'webhook_events',
        type: 'base',
        fields: [
          {
            name: 'webhook',
            type: 'relation',
            required: true,
            collectionId: hooksCol.id,
            maxSelect: 1,
            cascadeDelete: true,
          },
          { name: 'event', type: 'text', required: true, max: 80 },
          { name: 'payload', type: 'text' },
          { name: 'status', type: 'select', values: ['pending', 'success', 'error'], maxSelect: 1 },
          { name: 'response_code', type: 'number' },
          { name: 'response', type: 'text', max: 1000 },
          { name: 'attempts', type: 'number' },
          { name: 'user', type: 'relation', required: true, collectionId: users.id, maxSelect: 1 },
        ],
      })
      events.listRule = "user = @request.auth.id || @request.auth.role = 'admin'"
      events.viewRule = "user = @request.auth.id || @request.auth.role = 'admin'"
      events.createRule = null
      events.updateRule = null
      events.deleteRule = null
      app.save(events)
      console.log('0290: coleção webhook_events criada')
    }

    // ---- ad_spaces ----
    let ads
    try {
      ads = app.findCollectionByNameOrId('ad_spaces')
    } catch (_) {
      ads = null
    }
    if (!ads) {
      ads = new Collection({
        name: 'ad_spaces',
        type: 'base',
        fields: [
          { name: 'name', type: 'text', required: true, max: 120 },
          {
            name: 'position',
            type: 'select',
            required: true,
            maxSelect: 1,
            values: ['portal_home', 'course_page', 'landing', 'sidebar'],
          },
          { name: 'image_url', type: 'url' },
          { name: 'html', type: 'text', max: 2000 },
          { name: 'link_url', type: 'url' },
          { name: 'starts_at', type: 'date' },
          { name: 'ends_at', type: 'date' },
          { name: 'active', type: 'bool' },
          { name: 'impressions', type: 'number' },
          { name: 'clicks', type: 'number' },
          { name: 'user', type: 'relation', required: true, collectionId: users.id, maxSelect: 1 },
        ],
      })
      ads.listRule = ''
      ads.viewRule = ''
      ads.createRule = '@request.auth.id != "" && user = @request.auth.id'
      ads.updateRule = "user = @request.auth.id || @request.auth.role = 'admin'"
      ads.deleteRule = "user = @request.auth.id || @request.auth.role = 'admin'"
      app.save(ads)
      console.log('0290: coleção ad_spaces criada')
    }
  },
  (app) => {
    const names = ['ad_spaces', 'webhook_events', 'webhooks']
    for (const n of names) {
      try {
        app.delete(app.findCollectionByNameOrId(n))
      } catch (_) {
        // não existe — nada a fazer
      }
    }
  },
)
