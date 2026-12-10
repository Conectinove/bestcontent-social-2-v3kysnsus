// =========================================================================
// Hook da página editorial do Labs (/app/labs) — leitura pública, escrita
// só admin (checada server-side). Toda a lógica INLINE no callback
// (limitação de scoping do JSVM: funções top-level não são vistas pelos
// callbacks do PocketBase).
//
// GET  /backend/v1/labs/editorial  -> { sections: {...} }  (público)
// POST /backend/v1/labs/editorial  -> { success: true, sections } (só admin)
//
// Conteúdo esperado: objeto { sections: { chave: { title?, subtitle?,
// description?, visible?, items?: [...] } } } — o front valida as chaves
// e o hook valida o envelope (tamanho e tipo). Escrita exige
// e.auth + users.role = 'admin' (mesmo padrão de community_import_admin.js).
// =========================================================================

// Cópias por lista escrita de nomes — nunca espalhar o body direto no record.
const SECTION_KEYS = ['hero', 'laboratorio', 'destaques', 'artigos', 'brandkit', 'seo', 'footer']
const SECTION_FIELDS = ['title', 'subtitle', 'description', 'visible', 'items']

routerAdd('GET', '/backend/v1/labs/editorial', (e) => {
  let rec = null
  try {
    rec = $app.findFirstRecordByFilter('labs_editorial_content', 'key = {:key}', { key: 'default' })
  } catch (_) {
    rec = null
  }
  if (!rec) return e.json(200, { sections: null })
  let sections = rec.get('sections')
  return e.json(200, { sections: sections || null, updated: rec.getString('updated') })
})

routerAdd('POST', '/backend/v1/labs/editorial', (e) => {
  const userId = e.auth?.id
  if (!userId) return e.unauthorizedError('Autenticação necessária.')

  let me = null
  try {
    me = $app.findRecordById('users', userId)
  } catch (_) {
    return e.unauthorizedError('Sessão inválida.')
  }
  if (me.getString('role') !== 'admin') {
    return e.forbidden('Somente administradores editam a página do Labs.')
  }

  const body = e.requestInfo().body || {}
  const incoming = body.sections
  if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
    return e.badRequest('Formato inválido: envie { sections: { ... } }.')
  }
  const raw = JSON.stringify(incoming)
  if (raw.length > 400000) {
    return e.badRequest('Conteúdo editorial muito grande (limite de 400 KB).')
  }

  // Normaliza: mantém só chaves e campos conhecidos (cópia por lista escrita).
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
        entry.items = Array.isArray(s.items) ? s.items.slice(0, 100) : []
      } else if (typeof s[field] === 'string') {
        entry[field] = String(s[field]).slice(0, 5000)
      }
    }
    clean[sk] = entry
  }

  let rec = null
  try {
    rec = $app.findFirstRecordByFilter('labs_editorial_content', 'key = {:key}', { key: 'default' })
  } catch (_) {
    rec = null
  }
  if (!rec) {
    const col = $app.findCollectionByNameOrId('labs_editorial_content')
    rec = new Record(col)
    rec.set('key', 'default')
  }
  rec.set('sections', clean)
  rec.set('updated_by', userId)
  $app.save(rec)
  return e.json(200, { success: true, sections: rec.get('sections') })
})
