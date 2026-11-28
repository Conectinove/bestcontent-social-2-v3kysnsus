// =========================================================================
// Hook público de landing pages (kind='landing') — leitura PÚBLICA da
// landing publicada + tema da marca, para a rota /portal/pages/:pageId.
// Toda lógica INLINE no callback (limitação de scoping do JSVM).
//
// GET /backend/v1/landing/public/{pageId} ->
//   { success, page: { id, title, sections }, brand: { name, accent, bg, text } }
// Só responde landing publicada (is_visible=true), igual ao submit de leads.
// =========================================================================

routerAdd('GET', '/backend/v1/landing/public/{pageId}', (e) => {
  const pageId = (e.request.pathValue('pageId') || '').trim()
  if (!pageId) return e.notFound('Landing page não informada.')

  let page = null
  try {
    page = $app.findRecordById('portal_pages', pageId)
  } catch (_) {
    return e.notFound('Landing page não encontrada.')
  }
  // Igual ao hook de leads: só landing PUBLICADA fica visível no link público.
  if (!page.getBool('is_visible')) {
    return e.notFound('Esta landing page não está publicada.')
  }

  let content = {}
  try {
    content = JSON.parse(page.getString('content') || '{}')
  } catch (_) {
    content = {}
  }
  if (!content || content.kind !== 'landing') {
    return e.notFound('Esta página não é uma landing page.')
  }

  // Tema da marca (cores escolhidas no brand kit) para colorir a landing.
  let brand = { name: '', accent: '', bg: '', text: '' }
  const brandId = page.getString('brand')
  if (brandId) {
    try {
      const b = $app.findRecordById('brands', brandId)
      brand = {
        name: b.getString('name'),
        accent:
          b.getString('accent_color') ||
          b.getString('color_accent') ||
          b.getString('color_primary'),
        bg: b.getString('color_secondary'),
        text: b.getString('color_theme'),
      }
    } catch (_) {
      // marca removida: segue com tema padrão
    }
  }

  return e.json(200, {
    success: true,
    page: {
      id: page.id,
      title: page.getString('title'),
      sections: Array.isArray(content.sections) ? content.sections : [],
    },
    brand,
  })
})
