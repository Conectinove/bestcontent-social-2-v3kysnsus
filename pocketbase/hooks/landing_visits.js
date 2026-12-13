// =========================================================================
// Hook PÚBLICO de analytics das landing pages (kind='landing', builder /app/pages).
// GET  /backend/v1/landing/public/{pageId} já existe em landing_public.js (0.0.504);
// este hook adiciona o REGISTRO DE VISITA e as MÉTRICAS para o dono:
//
// POST /backend/v1/landing/visits/{pageId}   (público) — registra visita
// GET  /backend/v1/landing/visits-metrics/{pageId} (auth, dono/admin) — analytics
//
// As visitas ficam na MESMA coleção portal_visits (0121): portal_visits.portal
// recebe o id do portal_pages (coleção diferente — os índices/agrupamentos do
// painel de portais nunca cruzam, e o dono filtra por page_id). Dedupe por
// session_id igual ao dos portais: a mesma sessão navegando na landing NÃO
// cria visita nova — atualiza a última página vista da visita existente.
//
// REGRA DURA DO JSVM: lógica INLINE no callback e erros via
// e.json(status, { error }) — e.notFound/e.badRequest NÃO existem aqui.
// for...of sobre Map é proibido em callbacks (pool separado) — arrays indexados.
// =========================================================================

// ---------- Registra visita (PÚBLICO, sem dados pessoais) ----------
routerAdd('POST', '/backend/v1/landing/visits/{pageId}', (e) => {
  const pageId = (e.request.pathValue('pageId') || '').trim()
  if (!pageId) return e.json(404, { error: 'Landing page não informada.' })

  let page = null
  try {
    page = $app.findRecordById('portal_pages', pageId)
  } catch (_) {
    return e.json(404, { error: 'Landing page não encontrada.' })
  }
  if (!page.getBool('is_visible')) {
    return e.json(404, { error: 'Esta landing page não está publicada.' })
  }
  let pcontent = {}
  try {
    pcontent = JSON.parse(page.getString('content') || '{}')
  } catch (_) {
    pcontent = {}
  }
  if (!pcontent || pcontent.kind !== 'landing') {
    return e.json(404, { error: 'Esta página não é uma landing page.' })
  }

  const body = e.requestInfo().body || {}
  const referrer = String(body.referrer || '').slice(0, 400)
  const sessionId = String(body.sessionId || '').slice(0, 60)

  const visitsCollection = $app.findCollectionByNameOrId('portal_visits')

  if (sessionId) {
    let existing = null
    try {
      const found = $app.findRecordsByFilter(
        'portal_visits',
        'portal = {:page} && session_id = {:sid}',
        '-created',
        1,
        0,
        { page: page.id, sid: sessionId },
      )
      existing = found && found.length > 0 ? found[0] : null
    } catch (_) {
      existing = null
    }
    if (existing) {
      // Mesma sessão revisitando: só atualiza o referrer (sem visita nova).
      existing.set('referrer', referrer)
      $app.save(existing)
      return e.json(200, { success: true, deduped: true })
    }
  }

  const visit = new Record(visitsCollection)
  visit.set('user', page.getString('user'))
  visit.set('portal', page.id) // landing: o "portal" é a própria página
  visit.set('brand', page.getString('brand'))
  visit.set('page_slug', 'landing')
  visit.set('page_id', page.id)
  visit.set('referrer', referrer)
  visit.set('session_id', sessionId)
  $app.save(visit)

  return e.json(200, { success: true })
})

// ---------- Métricas (SÓ O DONO da página ou admin) ----------
routerAdd('GET', '/backend/v1/landing/visits-metrics/{pageId}', (e) => {
  const userId = e.auth?.id
  if (!userId) return e.json(401, { error: 'Autenticação necessária.' })

  const pageId = (e.request.pathValue('pageId') || '').trim()
  if (!pageId) return e.json(404, { error: 'Landing page não informada.' })

  let page = null
  try {
    page = $app.findRecordById('portal_pages', pageId)
  } catch (_) {
    return e.json(404, { error: 'Landing page não encontrada.' })
  }
  const role = (e.auth?.get && e.auth.get('role')) || ''
  if (page.getString('user') !== userId && role !== 'admin') {
    return e.json(403, { error: 'Só o dono da landing vê as métricas.' })
  }

  const now = new Date()
  const h24 = new Date(now.getTime() - 24 * 3600 * 1000).toISOString().replace('T', ' ')
  const d7 = new Date(now.getTime() - 7 * 86400000).toISOString().replace('T', ' ')
  const d30 = new Date(now.getTime() - 30 * 86400000).toISOString().replace('T', ' ')

  let total = 0
  let last24h = 0
  let last7d = 0
  let last30d = 0
  try {
    total = $app.countRecords('portal_visits', 'portal = {:id} && page_id = {:page}', {
      id: page.id,
      page: page.id,
    })
    last24h = $app.countRecords(
      'portal_visits',
      'portal = {:id} && page_id = {:page} && created >= {:h24}',
      { id: page.id, page: page.id, h24: h24 },
    )
    last7d = $app.countRecords(
      'portal_visits',
      'portal = {:id} && page_id = {:page} && created >= {:d7}',
      { id: page.id, page: page.id, d7: d7 },
    )
    last30d = $app.countRecords(
      'portal_visits',
      'portal = {:id} && page_id = {:page} && created >= {:d30}',
      { id: page.id, page: page.id, d30: d30 },
    )
  } catch (_) {
    total = 0
    last24h = 0
    last7d = 0
    last30d = 0
  }

  // Série diária dos últimos 30 dias (buckets em memória — o JSVM não expõe
  // GROUP BY ao hooks; mesmo padrão do painel de portais).
  const seriesMap = {}
  for (let i = 29; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86400000)
    seriesMap[d.toISOString().slice(0, 10)] = 0
  }
  let dayVisits = []
  try {
    dayVisits = $app.findRecordsByFilter(
      'portal_visits',
      'portal = {:id} && page_id = {:page} && created >= {:d30}',
      '-created',
      10000,
      0,
      { id: page.id, page: page.id, d30: d30 },
    )
  } catch (_) {
    dayVisits = []
  }
  for (let i = 0; i < dayVisits.length; i++) {
    const v = dayVisits[i]
    // created vem em UTC: desloca para o fuso local do servidor antes de
    // agrupar por dia (mesmo padrão do painel de portais).
    const offMin = now.getTimezoneOffset()
    let created = v.getString('created') || ''
    if (created.indexOf('T') === -1) created = created.replace(' ', 'T')
    let dLocal = null
    try {
      dLocal = new Date(created.replace('Z', '') + 'Z')
    } catch (_) {
      dLocal = null
    }
    if (!dLocal || isNaN(dLocal.getTime())) continue
    const local = new Date(dLocal.getTime() - offMin * 60000)
    const key = local.toISOString().slice(0, 10)
    if (seriesMap[key] !== undefined) seriesMap[key] = seriesMap[key] + 1
  }
  const daily_series = []
  for (let i = 29; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86400000)
    daily_series.push({
      date: d.toISOString().slice(0, 10),
      count: seriesMap[d.toISOString().slice(0, 10)] || 0,
    })
  }

  // Visitas recentes (referrer + quando) — sem dados pessoais.
  let recent = []
  try {
    recent = $app.findRecordsByFilter(
      'portal_visits',
      'portal = {:id} && page_id = {:page}',
      '-created',
      10,
      0,
      { id: page.id, page: page.id },
    )
  } catch (_) {
    recent = []
  }
  const recentItems = []
  for (let i = 0; i < recent.length; i++) {
    recentItems.push({
      at: recent[i].get('created'),
      referrer: recent[i].getString('referrer') || '',
    })
  }

  // Leads da landing (landing_leads, 0132) — total e últimos 5, sem conteúdo
  // (o painel de leads já mostra o detalhe; aqui é só o número no analytics).
  let leadsTotal = 0
  const leadItems = []
  try {
    leadsTotal = $app.countRecords('landing_leads', 'portal_page = {:id}', { id: page.id })
    const leads = $app.findRecordsByFilter(
      'landing_leads',
      'portal_page = {:id}',
      '-created',
      5,
      0,
      { id: page.id },
    )
    for (let i = 0; i < leads.length; i++) {
      leadItems.push({
        at: leads[i].get('created'),
        name: leads[i].getString('name') || '',
        email: leads[i].getString('email') || '',
      })
    }
  } catch (_) {
    leadsTotal = 0
  }

  return e.json(200, {
    success: true,
    total: total,
    last_24h: last24h,
    last_7d: last7d,
    last_30d: last30d,
    daily_series: daily_series,
    recent: recentItems,
    leads_total: leadsTotal,
    recent_leads: leadItems,
  })
})
