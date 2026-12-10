// =========================================================================
// Hook da página editorial do Labs (/app/labs) — leitura pública, escrita
// só admin master (checada server-side aqui, nunca pelas API rules).
//
// REGRA DURA DO JSVM: callbacks de rota/cron rodam num pool separado e NÃO
// veem declarações de nível de topo ("Hook scoping error"). TODA constante
// e lógica vivem DENTRO do corpo de cada callback, inline.
//
// GET  /backend/v1/labs/editorial -> { sections: {...} | null }   (público)
// POST /backend/v1/labs/editorial -> { success: true, sections }  (só admin)
//
// Persistência: coleção labs_page_editorial (migration 0196) — registro
// único page_id='labs', JSON em `settings` e relation obrigatória `user`
// (o admin que salvou). Escrita via API rules travadas (null): só este
// hook grava. Formato do body: { sections: { chave: { title?, subtitle?,
// description?, image?, visible?, items?: [...] } } }.
// =========================================================================

routerAdd('GET', '/backend/v1/labs/editorial', (e) => {
  let rec = null
  try {
    rec = $app.findFirstRecordByFilter('labs_page_editorial', 'page_id = {:pageId}', {
      pageId: 'labs',
    })
  } catch (_) {
    rec = null
  }
  if (!rec) return e.json(200, { sections: null })
  let sections = rec.get('settings')
  return e.json(200, { sections: sections || null, updated: rec.getString('updated') })
})

routerAdd(
  'POST',
  '/backend/v1/labs/editorial',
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
      return e.forbidden('Somente administradores editam a página do Labs.')
    }

    // Constantes INLINE no callback (limitação de scoping do JSVM).
    const SECTION_KEYS = [
      'hero',
      'laboratorio',
      'destaques',
      'artigos',
      'brandkit',
      'seo',
      'footer',
    ]
    const SECTION_FIELDS = ['title', 'subtitle', 'description', 'image', 'visible', 'items']
    const ITEM_FIELDS = [
      'id',
      'date',
      'title',
      'subtitle',
      'image',
      'url',
      'summary',
      'category',
      'author',
      'readTime',
      'targetRoute',
      'featured',
    ]

    const body = e.requestInfo().body || {}
    const incoming = body.sections
    if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
      return e.badRequest('Formato inválido: envie { sections: { ... } }.')
    }
    const raw = JSON.stringify(incoming)
    if (raw.length > 400000) {
      return e.badRequest('Conteúdo editorial muito grande (limite de 400 KB).')
    }

    // Normaliza: mantém só chaves e campos conhecidos (cópia por lista
    // escrita de nomes — nunca espalhar o body direto no record).
    const clean = {}
    const srcKeys = Object.keys(incoming)
    for (let k = 0; k < srcKeys.length; k++) {
      const sk = srcKeys[k]
      if (SECTION_KEYS.indexOf(sk) === -1) continue
      const s = incoming[sk]
      if (!s || typeof s !== 'object' || Array.isArray(s)) continue
      const entry = {}
      for (let f = 0; f < SECTION_FIELDS.length; f++) {
        const field = SECTION_FIELDS[f]
        if (s[field] === undefined) continue
        if (field === 'visible') {
          entry.visible = s.visible === true
        } else if (field === 'items') {
          // Sanitiza cada item por lista escrita de campos.
          const srcItems = Array.isArray(s.items) ? s.items.slice(0, 100) : []
          const items = []
          for (let i = 0; i < srcItems.length; i++) {
            const it = srcItems[i]
            if (!it || typeof it !== 'object' || Array.isArray(it)) continue
            const cleanItem = {}
            for (let g = 0; g < ITEM_FIELDS.length; g++) {
              const itemField = ITEM_FIELDS[g]
              const v = it[itemField]
              if (v === undefined || v === null) continue
              if (itemField === 'featured') {
                if (v === true) cleanItem.featured = true
              } else if (typeof v === 'string') {
                cleanItem[itemField] = String(v).slice(0, 2000)
              }
            }
            if (Object.keys(cleanItem).length > 0) items.push(cleanItem)
          }
          entry.items = items
        } else if (typeof s[field] === 'string') {
          entry[field] = String(s[field]).slice(0, 5000)
        }
      }
      clean[sk] = entry
    }

    let rec = null
    try {
      rec = $app.findFirstRecordByFilter('labs_page_editorial', 'page_id = {:pageId}', {
        pageId: 'labs',
      })
    } catch (_) {
      rec = null
    }
    if (!rec) {
      const col = $app.findCollectionByNameOrId('labs_page_editorial')
      rec = new Record(col)
      rec.set('page_id', 'labs')
    }
    // Relation obrigatória: o admin master que salvou a edição.
    rec.set('user', userId)
    rec.set('settings', clean)
    $app.save(rec)
    return e.json(200, { success: true, sections: rec.get('settings') })
  },
  $apis.requireAuth(),
)
