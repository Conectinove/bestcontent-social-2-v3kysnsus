// =========================================================================
// Hook de sync de VOLTA do Google Calendar (Labs /app/labs).
//
// REGRA DURA DO JSVM: callbacks de rota/cron rodam num pool separado e NÃO
// veem declarações de nível de topo ("Hook scoping error"). TODA constante e
// lógica vivem DENTRO do corpo de cada callback, inline. Nunca for...of sobre
// Map em callbacks — usar array indexado / new Map().get/.set.
//
// Rota (requireAuth + checagem admin server-side):
//   GET /backend/v1/labs/gcal/sync
//     -> lista eventos do calendário do DONO (owner mode, toolkit
//        googlecalendar, $connectors.executeAsOwner, ferramenta
//        GOOGLECALENDAR_EVENTS_LIST com calendar_id = env
//        LABS_GCAL_CALENDAR_ID) numa janela (agora + 30 dias, e -7 dias de
//        passado recente), grava na coleção labs_gcal_events (upsert por
//        gcal_event_id — dedupe) e devolve os eventos gravados.
//
// Persistência: labs_gcal_events (migration 0200, regras null — só hooks
// gravam). Relation obrigatória `user` (o dono/admin autenticado).
// Falha do GCal NUNCA quebra a rota: devolve { success, synced: 0, items: [],
// error } com 200 para o frontend mostrar o estado vazio/erro na aba.
// =========================================================================

routerAdd(
  'GET',
  '/backend/v1/labs/gcal/sync',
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
      return e.forbidden('Somente administradores sincronizam o Google Calendar do Labs.')
    }

    const calId = ($os.getenv('LABS_GCAL_CALENDAR_ID') || '').trim()
    if (!calId) {
      return e.json(200, {
        success: false,
        synced: 0,
        items: [],
        error: 'Calendário do Google não configurado (LABS_GCAL_CALENDAR_ID ausente).',
      })
    }

    // Janela: 7 dias de passado até +30 dias.
    const nowMs = Date.now()
    const timeMin = new Date(nowMs - 7 * 24 * 60 * 60 * 1000).toISOString()
    const timeMax = new Date(nowMs + 30 * 24 * 60 * 60 * 1000).toISOString()

    // Owner mode: a conta conectada do DONO — nunca OAuth hand-written.
    let res = null
    try {
      res = $connectors.executeAsOwner('googlecalendar', 'GOOGLECALENDAR_EVENTS_LIST', {
        calendarId: calId,
        timeMin: timeMin,
        timeMax: timeMax,
        singleEvents: true,
        orderBy: 'startTime',
        maxResults: 250,
      })
    } catch (cerr) {
      return e.json(200, {
        success: false,
        synced: 0,
        items: [],
        error:
          'Falha ao consultar o Google Calendar: ' + String(cerr?.message || cerr).slice(0, 300),
      })
    }
    if (res && res.successful === false && res.error) {
      return e.json(200, {
        success: false,
        synced: 0,
        items: [],
        error: String(res.error).slice(0, 300),
      })
    }

    // Normaliza a resposta: { items | events | events: [...], response_data... }
    const data = res && res.data ? res.data : {}
    let list = data.items || data.events || []
    if (!Array.isArray(list)) {
      const rd = data.response_data || {}
      list = rd.items || rd.events || []
      if (!Array.isArray(list)) list = []
    }

    const gcol = $app.findCollectionByNameOrId('labs_gcal_events')
    // Índice de ids já gravados (Map permitido; nunca for...of sobre ele).
    const existing = new Map()
    const known = $app.findRecordsByFilter('labs_gcal_events', 'user = {:userId}', '', 500, 0, {
      userId: userId,
    })
    for (let k = 0; k < known.length; k++) {
      existing.set(String(known[k].getString('gcal_event_id') || ''), known[k])
    }

    const items = []
    let synced = 0
    for (let i = 0; i < list.length && i < 250; i++) {
      const ev = list[i]
      if (!ev || typeof ev !== 'object') continue
      const evId = String(ev.id || ev.event_id || '')
      if (!evId) continue

      // start/end: { dateTime, date } do Calendar API.
      const st = ev.start && typeof ev.start === 'object' ? ev.start : {}
      const en = ev.end && typeof ev.end === 'object' ? ev.end : {}
      const startRaw = String(st.dateTime || st.date || '')
      const endRaw = String(en.dateTime || en.date || '')
      let startIso = ''
      if (startRaw) {
        const ms = Date.parse(startRaw)
        if (!isNaN(ms)) startIso = new Date(ms).toISOString().replace('T', ' ')
      }
      let endIso = ''
      if (endRaw) {
        const ms = Date.parse(endRaw)
        if (!isNaN(ms)) endIso = new Date(ms).toISOString().replace('T', ' ')
      }

      // Upsert por gcal_event_id (dedupe; índice único no banco também).
      let rec = existing.get(evId) || null
      if (!rec) {
        rec = new Record(gcol)
        rec.set('user', userId)
      }
      rec.set('gcal_event_id', evId.slice(0, 500))
      rec.set('calendar_id', calId.slice(0, 300))
      rec.set('summary', String(ev.summary || '(sem título)').slice(0, 2000))
      rec.set('description', String(ev.description || '').slice(0, 5000))
      if (startIso) rec.set('start_at', startIso)
      if (endIso) rec.set('end_at', endIso)
      rec.set('html_link', String(ev.htmlLink || '').slice(0, 2000))
      try {
        $app.save(rec)
        synced += 1
        items.push({
          id: rec.getString('id'),
          gcalEventId: evId,
          summary: String(ev.summary || '(sem título)'),
          startAt: startIso,
          endAt: endIso,
          htmlLink: String(ev.htmlLink || ''),
        })
      } catch (serr) {
        console.log(
          '[labs_gcal_sync] falha ao gravar evento ' + evId + ': ' + (serr?.message || serr),
        )
      }
    }

    console.log('[labs_gcal_sync] admin ' + userId + ': ' + synced + ' eventos sincronizados')
    return e.json(200, { success: true, synced: synced, items: items })
  },
  $apis.requireAuth(),
)
