// =========================================================================
// Administração do importador de notícias da comunidade (migration 0193).
//
// GET  /backend/v1/community/import-rejections   -> { items: [...] } (histórico de recusas)
// GET  /backend/v1/community/blocked-domains     -> { items: [...] } (domínios bloqueados)
// POST /backend/v1/community/blocked-domains     { domain, note }   (bloqueia domínio)
// POST /backend/v1/community/blocked-domains/delete { id }          (desbloqueia)
//
// Fail-closed: exige login ($apis.requireAuth) e role 'admin' no servidor.
// Toda lógica INLINE no callback — limitação de scoping do JSVM.
// =========================================================================

routerAdd(
  'GET',
  '/backend/v1/community/import-rejections',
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
      return e.forbiddenError('Apenas administradores podem ver o histórico.')
    }
    let items = []
    try {
      const recs = $app.findRecordsByFilter(
        'community_import_rejections',
        'id != ""',
        '-created',
        100,
        0,
      )
      items = (recs || []).map((r) => ({
        id: r.id,
        url: r.getString('url'),
        host: r.getString('host'),
        reason: r.getString('reason'),
        user_name: r.getString('user_name'),
        created: r.getString('created'),
      }))
    } catch (err) {
      console.log('[CommunityImportAdmin] Falha ao listar recusas:', err)
      items = []
    }
    return e.json(200, { items: items })
  },
  $apis.requireAuth(),
)

routerAdd(
  'GET',
  '/backend/v1/community/blocked-domains',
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
      return e.forbiddenError('Apenas administradores podem ver os domínios bloqueados.')
    }
    let items = []
    try {
      const recs = $app.findRecordsByFilter(
        'community_blocked_domains',
        'id != ""',
        'domain',
        500,
        0,
      )
      items = (recs || []).map((r) => ({
        id: r.id,
        domain: r.getString('domain'),
        note: r.getString('note'),
        created: r.getString('created'),
      }))
    } catch (err) {
      console.log('[CommunityImportAdmin] Falha ao listar domínios:', err)
      items = []
    }
    return e.json(200, { items: items })
  },
  $apis.requireAuth(),
)

routerAdd(
  'POST',
  '/backend/v1/community/blocked-domains',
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
      return e.forbiddenError('Apenas administradores podem bloquear domínios.')
    }
    const body = e.requestInfo().body || {}
    // Normaliza: minúsculas, sem protocolo, caminho, porta nem ponto final.
    let domain = String(body.domain || '')
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/^www\./, '')
      .replace(/[\/?#:].*$/, '')
      .replace(/\.$/, '')
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domain) || domain.length > 253) {
      return e.badRequestError('Domínio inválido. Use o formato exemplo.com.')
    }
    const note = String(body.note || '')
      .trim()
      .slice(0, 300)
    let existing = []
    try {
      existing = $app.findRecordsByFilter('community_blocked_domains', 'domain = {:d}', '', 1, 0, {
        d: domain,
      })
    } catch (_) {
      existing = []
    }
    if (existing && existing.length > 0) {
      return e.badRequestError('Este domínio já está bloqueado.')
    }
    try {
      const col = $app.findCollectionByNameOrId('community_blocked_domains')
      const rec = new Record(col)
      rec.set('domain', domain)
      rec.set('note', note)
      rec.set('user', userId)
      $app.save(rec)
      return e.json(200, { success: true, id: rec.id, domain: domain })
    } catch (err) {
      console.log('[CommunityImportAdmin] Falha ao bloquear domínio:', err)
      return e.badRequestError('Não foi possível salvar o domínio bloqueado.')
    }
  },
  $apis.requireAuth(),
)

routerAdd(
  'POST',
  '/backend/v1/community/blocked-domains/delete',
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
      return e.forbiddenError('Apenas administradores podem desbloquear domínios.')
    }
    const body = e.requestInfo().body || {}
    const id = String(body.id || '').trim()
    if (!id) return e.badRequestError('Domínio não informado.')
    try {
      const rec = $app.findRecordById('community_blocked_domains', id)
      $app.delete(rec)
      return e.json(200, { success: true })
    } catch (err) {
      return e.notFoundError('Domínio bloqueado não encontrado.')
    }
  },
  $apis.requireAuth(),
)
