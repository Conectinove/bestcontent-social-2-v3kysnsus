// =========================================================================
// Administração do importador de notícias da comunidade (migration 0193).
//
// GET  /backend/v1/community/import-rejections   -> { items: [...] } (histórico de recusas)
// GET  /backend/v1/community/blocked-domains     -> { items: [...] } (domínios bloqueados)
// POST /backend/v1/community/blocked-domains     { domain, note, start_at?, end_at? }
//                                                (bloqueia domínio, com agendamento opcional)
// POST /backend/v1/community/blocked-domains/delete { id }          (desbloqueia/cancela)
//
// start_at: quando o bloqueio passa a valer (obrigatório na UI, default agora).
// end_at: quando o bloqueio deixa de valer (opcional). Enquanto start_at é
// futuro, o domínio ainda é aceito pelo importador (validação temporal no
// hook community_import_news.js).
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
        start_at: r.getString('start_at'),
        end_at: r.getString('end_at'),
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
    // Agendamento: start_at obrigatório (default agora), end_at opcional.
    // Aceita "YYYY-MM-DDTHH:MM" (input datetime-local) ou ISO completo.
    const parseDateInput = (raw) => {
      let s = String(raw || '').trim()
      if (!s) return ''
      if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s)) s = s + ':00Z'
      else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(s)) s = s + 'Z'
      else if (/^\d{4}-\d{2}-\d{2}$/.test(s)) s = s + 'T00:00:00Z'
      const d = new Date(s)
      if (isNaN(d.getTime())) return null
      return d.toISOString()
    }
    const startAt = body.start_at ? parseDateInput(body.start_at) : new Date().toISOString()
    if (startAt === null) {
      return e.badRequestError('Data de início inválida.')
    }
    const endAt = body.end_at ? parseDateInput(body.end_at) : ''
    if (endAt === null) {
      return e.badRequestError('Data de fim inválida.')
    }
    if (endAt && new Date(endAt).getTime() <= new Date(startAt).getTime()) {
      return e.badRequestError('A data de fim deve ser posterior à data de início.')
    }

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
      rec.set('start_at', startAt)
      rec.set('end_at', endAt)
      $app.save(rec)
      return e.json(200, {
        success: true,
        id: rec.id,
        domain: domain,
        start_at: startAt,
        end_at: endAt,
      })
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
