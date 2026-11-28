// =========================================================================
// Hook público do bloco "formulário de contato" do portal — recebe o envio
// do visitante (nome + e-mail + mensagem) e grava em portal_contact_messages
// (migration 0134… na verdade 0135). Toda lógica INLINE no callback
// (limitação de scoping do JSVM).
//
// POST /backend/v1/portals/contact/{token}
//   body: { pageId, name, email, message }
//   -> { success: true } | erro pt-BR
// GET /backend/v1/portals/contact/messages?page={pageId}  (autenticado, dono)
//   -> { messages: [{id, page, name, email, message, created}] }
// Autenticação: token público do portal (brand_portals.share_token, mesmo
// padrão das rotas de visitas/vídeo) + pageId publicado naquele portal.
// =========================================================================

// Lista das mensagens recebidas — só o dono do portal (autenticado).
routerAdd('GET', '/backend/v1/portals/contact/messages', (e) => {
  const userId = e.auth?.id
  if (!userId) return e.unauthorizedError('Autenticação necessária.')

  const pageId = (e.request.url().query().get('page') || '').trim()
  if (!pageId) return e.badRequest('Página não informada.')

  let page = null
  try {
    page = $app.findRecordById('portal_pages', pageId)
  } catch (_) {
    return e.notFound('Página não encontrada.')
  }
  if (page.getString('user') !== userId) {
    return e.forbidden('Só o dono da página pode ver as mensagens.')
  }

  // Toda a lógica inline no callback (limitação de scoping do JSVM).
  const records = $app.findRecordsByFilter(
    'portal_contact_messages',
    'page = {:page}',
    '-created',
    200,
    0,
    { page: pageId },
  )
  const messages = []
  for (const rec of records) {
    messages.push({
      id: rec.id,
      page: rec.getString('page'),
      name: rec.getString('name'),
      email: rec.getString('email'),
      message: rec.getString('message'),
      created: rec.getString('created'),
    })
  }
  return e.json(200, { messages })
})

routerAdd('POST', '/backend/v1/portals/contact/{token}', (e) => {
  const token = (e.request.pathValue('token') || '').trim()
  if (!token) return e.badRequest('Token do portal ausente.')

  const body = e.requestInfo().body || {}
  const pageId = String(body.pageId || '').trim()
  const name = String(body.name || '').trim()
  const email = String(body.email || '').trim()
  const message = String(body.message || '').trim()

  if (!name || name.length > 200) {
    return e.badRequest('Informe seu nome (até 200 caracteres).')
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return e.badRequest('Informe um e-mail válido.')
  }
  if (!message || message.length > 5000) {
    return e.badRequest('Escreva sua mensagem (até 5000 caracteres).')
  }
  if (!pageId) {
    return e.badRequest('Página não informada.')
  }

  // Portal pelo token público (mesmo padrão do hook portal_share).
  let portal = null
  try {
    portal = $app.findFirstRecordByFilter(
      'brand_portals',
      'share_token = {:token} && published = true',
      { token },
    )
  } catch (_) {
    return e.notFound('Este portal não existe mais ou foi despublicado.')
  }

  // Página tem de pertencer ao portal e estar publicada.
  let page = null
  try {
    page = $app.findRecordById('portal_pages', pageId)
  } catch (_) {
    return e.notFound('Página não encontrada.')
  }
  if (page.getString('brand') !== portal.getString('brand') || !page.getBool('is_visible')) {
    return e.forbidden('Esta página não está publicada.')
  }

  const coll = $app.findCollectionByNameOrId('portal_contact_messages')
  const rec = new Record(coll)
  rec.set('user', portal.getString('user'))
  rec.set('brand', portal.getString('brand'))
  rec.set('portal', portal.id)
  rec.set('page', pageId)
  rec.set('name', name)
  rec.set('email', email)
  rec.set('message', message)
  $app.save(rec)

  return e.json(200, { success: true })
})
