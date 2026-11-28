// =========================================================================
// Landing pages de alta conversão — rota pública de SUBMIT de leads.
// O formulário de captura da landing pública grava em landing_leads
// (migration 0132) sem exigir login. Toda lógica INLINE no callback
// (limitação de scoping do JSVM).
//
// POST /backend/v1/landing/lead/{pageId} -> grava o lead da landing
// GET  /backend/v1/landing/leads/{pageId} -> dono lista os leads da página
// =========================================================================

// ---------- SUBMIT público do formulário de captura ----------
routerAdd('POST', '/backend/v1/landing/lead/{pageId}', (e) => {
  const pageId = (e.request.pathValue('pageId') || '').trim()
  if (!pageId) return e.badRequest('Página não informada.')

  let page = null
  try {
    page = $app.findRecordById('portal_pages', pageId)
  } catch (_) {
    return e.notFound('Landing page não encontrada.')
  }
  // Só aceita lead de página publicada (is_visible = publicada).
  if (!page.getBool('is_visible')) {
    return e.notFound('Esta landing page não está publicada.')
  }

  const body = e.requestInfo().body || {}
  const name = String(body.name || '')
    .trim()
    .slice(0, 200)
  const email = String(body.email || '')
    .trim()
    .slice(0, 254)
  if (!name) return e.badRequest('Informe seu nome.')
  if (!email || email.indexOf('@') === -1) return e.badRequest('Informe um email válido.')

  const leadsCollection = $app.findCollectionByNameOrId('landing_leads')
  const lead = new Record(leadsCollection)
  lead.set('user', page.getString('user'))
  lead.set('portal_page', page.id)
  lead.set('name', name)
  lead.set('email', email)
  $app.save(lead)

  return e.json(200, { success: true })
})

// ---------- Lista de leads (SÓ O DONO) ----------
routerAdd('GET', '/backend/v1/landing/leads/{pageId}', (e) => {
  const userId = e.auth?.id
  if (!userId) return e.unauthorizedError('Autenticação necessária.')
  const pageId = (e.request.pathValue('pageId') || '').trim()

  let page = null
  try {
    page = $app.findRecordById('portal_pages', pageId)
  } catch (_) {
    return e.notFound('Landing page não encontrada.')
  }
  if (page.getString('user') !== userId) {
    return e.forbidden('Só o dono da landing page vê os leads.')
  }

  let leads = []
  try {
    leads = $app.findRecordsByFilter('landing_leads', 'portal_page = {:page}', '-created', 500, 0, {
      page: pageId,
    })
  } catch (_) {
    leads = []
  }

  const items = []
  for (const l of leads) {
    items.push({
      id: l.id,
      name: l.getString('name'),
      email: l.getString('email'),
      created: l.get('created'),
    })
  }

  return e.json(200, { success: true, count: items.length, leads: items })
})
