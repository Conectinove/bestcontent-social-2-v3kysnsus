// =========================================================================
// Hook de sync de VOLTA do Outlook Calendar (Labs /app/labs) — espelho do
// labs_gcal_sync.js para o Outlook.
//
// REGRA DURA DO JSVM: callbacks de rota/cron rodam num pool separado e NÃO
// veem declarações de nível de topo ("Hook scoping error"). TODA constante e
// lógica vivem DENTRO do corpo de cada callback, inline. Nunca for...of sobre
// Map em callbacks — usar array indexado / new Map().get/.set.
//
// Rota (requireAuth + checagem admin server-side):
//   GET /backend/v1/labs/outlook/sync
//     -> lista eventos do calendário DO DONO (owner mode, toolkit outlook,
//        $connectors.executeAsOwner, ferramenta OUTLOOK_GET_CALENDAR_VIEW —
//        calendário primário: calendar_id OMITIDO) numa janela (-7 dias até
//        +30 dias), grava na coleção labs_outlook_events (upsert por
//        outlook_event_id — dedupe) e devolve os eventos gravados.
//
// Persistência: labs_outlook_events (migration 0203, regras null — só hooks
// gravam). Relation obrigatória `user` (o dono/admin autenticado).
// Falha do Outlook NUNCA quebra a rota: devolve { success, synced: 0,
// items: [], error } com 200 para o frontend mostrar o estado vazio/erro.
// =========================================================================

routerAdd(
  'GET',
  '/backend/v1/labs/outlook/sync',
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
      return e.forbidden('Somente administradores sincronizam o Outlook Calendar do Labs.')
    }

    // Janela: 7 dias de passado até +30 dias (mesma do sync GCal).
    const nowMs = Date.now()
    const startDateTime = new Date(nowMs - 7 * 24 * 60 * 60 * 1000).toISOString()
    const endDateTime = new Date(nowMs + 30 * 24 * 60 * 60 * 1000).toISOString()

    // Owner mode: a conta conectada do DONO — nunca OAuth hand-written.
    // Calendário primário: calendar_id é OMITIDO (mesmo padrão do create).
    let res = null
    try {
      res = $connectors.executeAsOwner('outlook', 'OUTLOOK_GET_CALENDAR_VIEW', {
        start_datetime: startDateTime,
        end_datetime: endDateTime,
        top: 100,
      })
    } catch (cerr) {
      return e.json(200, {
        success: false,
        synced: 0,
        items: [],
        error:
          'Falha ao consultar o Outlook Calendar: ' + String(cerr?.message || cerr).slice(0, 300),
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

    // Normaliza a resposta: { value: [...] } do Graph, com variantes de wrapper
    // do Composio (response_data / events / items / calendar_view).
    const data = res && res.data ? res.data : {}
    let list = data.value || data.events || data.items || data.calendar_view || []
    if (!Array.isArray(list)) {
      const rd = data.response_data || {}
      list = rd.value || rd.events || rd.items || []
      if (!Array.isArray(list)) list = []
    }

    const ocol = $app.findCollectionByNameOrId('labs_outlook_events')
    // Índice de ids já gravados (Map permitido; nunca for...of sobre ele).
    const existing = new Map()
    const known = $app.findRecordsByFilter('labs_outlook_events', 'user = {:userId}', '', 500, 0, {
      userId: userId,
    })
    for (let k = 0; k < known.length; k++) {
      existing.set(String(known[k].getString('outlook_event_id') || ''), known[k])
    }

    const items = []
    let synced = 0
    for (let i = 0; i < list.length && i < 200; i++) {
      const ev = list[i]
      if (!ev || typeof ev !== 'object') continue
      const evId = String(ev.id || ev.event_id || '')
      if (!evId) continue

      // start/end do Graph: { dateTime: "...", timeZone: "..." } (dateTime é
      // naive no fuso indicado). Ou string ISO direta. Alvo-only events vêm
      // como null — são ignorados.
      const st = ev.start && typeof ev.start === 'object' ? ev.start : {}
      const en = ev.end && typeof ev.end === 'object' ? ev.end : {}
      const startRaw = String(st.dateTime || ev.startDateTime || ev.start_at || '')
      const endRaw = String(en.dateTime || ev.endDateTime || ev.end_at || '')
      const tz = String(st.timeZone || en.timeZone || 'UTC')

      // O Graph devolve dateTime sem sufixo de fuso (ex.: "2026-12-10T09:00:00").
      // Se não tem offset/Z, assumimos o fuso indicado (default America/Boa_Vista,
      // mesmo do create de eventos) e convertemos para UTC.
      const toIso = (raw, timeZone) => {
        if (!raw) return ''
        let s = String(raw).trim()
        let ms = NaN
        if (/[Zz]$/.test(s) || /[+-]\d{2}:?\d{2}$/.test(s)) {
          ms = Date.parse(s)
        } else {
          try {
            const fmt = new Intl.DateTimeFormat('en-US', {
              timeZone: timeZone || 'America/Boa_Vista',
              year: 'numeric',
              month: '2-digit',
              day: '2-digit',
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
              hour12: false,
            })
            const parts = {}
            for (let p = 0; p < fmt.formatToParts(new Date(0)).length; p++) {
              const part = fmt.formatToParts(new Date(0))[p]
              parts[part.type] = part.value
            }
            const asUtc = Date.parse(
              parts['year'] +
                '-' +
                parts['month'] +
                '-' +
                parts['day'] +
                'T' +
                (parts['hour'] === '24' ? '00' : parts['hour']) +
                ':' +
                parts['minute'] +
                ':' +
                parts['second'] +
                'Z',
            )
            if (!isNaN(asUtc)) {
              // asUtc é o epoch que, formatado NO fuso alvo, dá o horário local
              // desejado — recua o offset: formatamos asUtc e medimos a diferença.
              const guess = fmt.formatToParts(new Date(asUtc))
              const g = {}
              for (let p = 0; p < guess.length; p++) g[guess[p].type] = guess[p].value
              const asLocalMs = Date.parse(
                g['year'] +
                  '-' +
                  g['month'] +
                  '-' +
                  g['day'] +
                  'T' +
                  (g['hour'] === '24' ? '00' : g['hour']) +
                  ':' +
                  g['minute'] +
                  ':' +
                  g['second'] +
                  'Z',
              )
              const offset = asLocalMs - asUtc
              ms = asUtc - offset
            }
          } catch (_) {
            ms = Date.parse(s)
          }
        }
        if (isNaN(ms)) return ''
        return new Date(ms).toISOString().replace('T', ' ')
      }

      const startIso = toIso(startRaw, tz)
      const endIso = toIso(endRaw, tz)

      // Upsert por outlook_event_id (dedupe; índice único no banco também).
      let rec = existing.get(evId) || null
      if (!rec) {
        rec = new Record(ocol)
        rec.set('user', userId)
      }
      rec.set('outlook_event_id', evId.slice(0, 500))
      rec.set('subject', String(ev.subject || '(sem título)').slice(0, 2000))
      rec.set(
        'body_preview',
        String((ev.body && ev.body.content) || ev.bodyPreview || '').slice(0, 5000),
      )
      rec.set('location', String((ev.location && ev.location.displayName) || '').slice(0, 1000))
      if (startIso) rec.set('start_at', startIso)
      if (endIso) rec.set('end_at', endIso)
      rec.set('web_link', String(ev.webLink || '').slice(0, 2000))
      rec.set('is_cancelled', ev.isCancelled === true)
      try {
        $app.save(rec)
        synced += 1
        items.push({
          id: rec.getString('id'),
          outlookEventId: evId,
          subject: String(ev.subject || '(sem título)'),
          startAt: startIso,
          endAt: endIso,
          webLink: String(ev.webLink || ''),
        })
      } catch (serr) {
        console.log(
          '[labs_outlook_sync] falha ao gravar evento ' + evId + ': ' + (serr?.message || serr),
        )
      }
    }

    console.log('[labs_outlook_sync] admin ' + userId + ': ' + synced + ' eventos sincronizados')
    return e.json(200, { success: true, synced: synced, items: items })
  },
  $apis.requireAuth(),
)
