// =========================================================================
// Hook de agendamento editorial dos Labs (/app/labs).
//
// REGRA DURA DO JSVM: callbacks de rota/cron rodam num pool separado e NÃO
// veem declarações de nível de topo ("Hook scoping error"). TODA constante e
// lógica vivem DENTRO do corpo de cada callback, inline. Nunca for...of sobre
// Map em callbacks — usar array indexado.
//
// Rotas (todas com $apis.requireAuth() e checagem admin server-side):
//   GET  /backend/v1/labs/schedule            -> lista agendamentos do admin
//   POST /backend/v1/labs/schedule            -> cria/atualiza agendamento
//   POST /backend/v1/labs/schedule/delete     -> remove agendamento
//
// Cron (*/5 min): publica agendamentos vencidos (status scheduled ->
// published, published_at) e registra auto_share (auto_shared_at) — sem
// integração real de redes: só o rastro do dado.
//
// Persistência: coleção labs_publication_schedule (migration 0197), regras
// travadas (null) — só este hook grava. Relation obrigatória `user`.
// =========================================================================

routerAdd(
  'GET',
  '/backend/v1/labs/schedule',
  (e) => {
    const userId = e.auth?.id
    if (!userId) return e.unauthorizedError('Autenticação necessária.')

    // Checagem de admin server-side: relê o usuário por id exato (limit 1).
    let me = null
    try {
      me = $app.findRecordById('users', userId)
    } catch (_) {
      return e.unauthorizedError('Sessão inválida.')
    }
    if (me.getString('role') !== 'admin') {
      return e.forbidden('Somente administradores acessam o calendário do Labs.')
    }

    // Sempre filtrado pelo dono + limite (nunca leitura de coleção inteira).
    const recs = $app.findRecordsByFilter(
      'labs_publication_schedule',
      'user = {:userId}',
      'scheduled_at',
      300,
      0,
      { userId: userId },
    )
    const items = []
    for (let i = 0; i < recs.length; i++) {
      const r = recs[i]
      items.push({
        id: r.getString('id'),
        section: r.getString('section'),
        itemId: r.getString('item_id'),
        title: r.getString('title'),
        url: r.getString('url'),
        scheduledAt: r.getDateTime('scheduled_at').string(),
        status: r.getString('status') || 'scheduled',
        autoShare: r.getBool('auto_share'),
        networks: r.get('networks') || [],
        publishedAt: r.getDateTime('published_at').string(),
        autoSharedAt: r.getDateTime('auto_shared_at').string(),
        created: r.getString('created'),
        updated: r.getString('updated'),
      })
    }
    return e.json(200, { success: true, items: items })
  },
  $apis.requireAuth(),
)

routerAdd(
  'POST',
  '/backend/v1/labs/schedule',
  (e) => {
    const userId = e.auth?.id
    if (!userId) return e.unauthorizedError('Autenticação necessária.')

    let me = null
    try {
      me = $app.findRecordById('users', userId)
    } catch (_) {
      return e.unauthorizedError('Sessão inválida.')
    }
    if (me.getString('role') !== 'admin') {
      return e.forbidden('Somente administradores agendam publicações do Labs.')
    }

    const body = e.requestInfo().body || {}
    const id = typeof body.id === 'string' ? body.id : ''
    const section = typeof body.section === 'string' ? body.section.slice(0, 100) : ''
    const itemId = typeof body.itemId === 'string' ? body.itemId.slice(0, 200) : ''
    const title = typeof body.title === 'string' ? body.title.slice(0, 2000) : ''
    const url = typeof body.url === 'string' ? body.url.slice(0, 2000) : ''
    const scheduledAt = typeof body.scheduledAt === 'string' ? body.scheduledAt : ''
    if (!scheduledAt || isNaN(Date.parse(scheduledAt))) {
      return e.badRequest('Informe uma data/hora válida (scheduledAt).')
    }
    // Normaliza para ISO UTC (campo date do PocketBase).
    const scheduledIso = new Date(scheduledAt).toISOString().replace('T', ' ')
    const autoShare = body.autoShare === true
    const networksRaw = Array.isArray(body.networks) ? body.networks : []
    const networks = []
    for (let n = 0; n < networksRaw.length; n++) {
      const v = networksRaw[n]
      if (typeof v === 'string' && v.length > 0) networks.push(String(v).slice(0, 40))
    }

    // Upsert apenas em registros do próprio admin (nunca de outro user).
    let rec = null
    if (id) {
      try {
        rec = $app.findRecordById('labs_publication_schedule', id)
      } catch (_) {
        return e.notFound('Agendamento não encontrado.')
      }
      if (rec.getString('user') !== userId) {
        return e.forbidden('Este agendamento pertence a outro usuário.')
      }
    } else {
      const col = $app.findCollectionByNameOrId('labs_publication_schedule')
      rec = new Record(col)
      rec.set('user', userId)
    }
    rec.set('section', section)
    rec.set('item_id', itemId)
    rec.set('title', title)
    rec.set('url', url)
    rec.set('scheduled_at', scheduledIso)
    rec.set('auto_share', autoShare)
    rec.set('networks', networks)
    // Publicação manual (data no passado) já entra como publicado.
    if (new Date(scheduledAt).getTime() <= Date.now()) {
      rec.set('status', 'published')
      rec.set('published_at', scheduledIso)
    } else {
      rec.set('status', 'scheduled')
      rec.set('published_at', '')
    }
    $app.save(rec)
    return e.json(200, {
      success: true,
      item: {
        id: rec.getString('id'),
        section: rec.getString('section'),
        itemId: rec.getString('item_id'),
        title: rec.getString('title'),
        url: rec.getString('url'),
        scheduledAt: rec.getDateTime('scheduled_at').string(),
        status: rec.getString('status'),
        autoShare: rec.getBool('auto_share'),
        networks: rec.get('networks') || [],
        publishedAt: rec.getDateTime('published_at').string(),
      },
    })
  },
  $apis.requireAuth(),
)

routerAdd(
  'POST',
  '/backend/v1/labs/schedule/delete',
  (e) => {
    const userId = e.auth?.id
    if (!userId) return e.unauthorizedError('Autenticação necessária.')

    let me = null
    try {
      me = $app.findRecordById('users', userId)
    } catch (_) {
      return e.unauthorizedError('Sessão inválida.')
    }
    if (me.getString('role') !== 'admin') {
      return e.forbidden('Somente administradores removem agendamentos do Labs.')
    }

    const body = e.requestInfo().body || {}
    const id = typeof body.id === 'string' ? body.id : ''
    if (!id) return e.badRequest('Informe o id do agendamento.')
    let rec = null
    try {
      rec = $app.findRecordById('labs_publication_schedule', id)
    } catch (_) {
      return e.notFound('Agendamento não encontrado.')
    }
    if (rec.getString('user') !== userId) {
      return e.forbidden('Este agendamento pertence a outro usuário.')
    }
    $app.delete(rec)
    return e.json(200, { success: true })
  },
  $apis.requireAuth(),
)

// Cron a cada 5 minutos: publica vencidos e registra o rastro de auto-share.
cronAdd('labs_publish_scheduled', '*/5 * * * *', () => {
  const nowIso = new Date().toISOString().replace('T', ' ')
  let due = []
  try {
    due = $app.findRecordsByFilter(
      'labs_publication_schedule',
      "status = 'scheduled' && scheduled_at <= {:now}",
      'scheduled_at',
      100,
      0,
      { now: nowIso },
    )
  } catch (err) {
    console.log('[labs_publish_scheduled] erro ao buscar agendamentos: ' + (err?.message || err))
    return
  }
  for (let i = 0; i < due.length; i++) {
    const r = due[i]
    try {
      r.set('status', 'published')
      r.set('published_at', nowIso)
      if (r.getBool('auto_share')) {
        r.set('auto_shared_at', nowIso)
      }
      $app.save(r)
      console.log('[labs_publish_scheduled] publicado: ' + r.getString('id'))
    } catch (err) {
      console.log(
        '[labs_publish_scheduled] falha ao publicar ' +
          r.getString('id') +
          ': ' +
          (err?.message || err),
      )
    }
  }
})
