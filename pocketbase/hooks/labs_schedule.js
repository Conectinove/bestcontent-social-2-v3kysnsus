// =========================================================================
// Hook de agendamento editorial dos Labs (/app/labs).
//
// REGRA DURA DO JSVM: callbacks de rota/cron rodam num pool separado e NÃO
// veem declarações de nível de topo ("Hook scoping error"). TODA constante e
// lógica vivem DENTRO do corpo de cada callback, inline. Nunca for...of sobre
// Map em callbacks — usar array indexado.
//
// Rotas (todas com $apis.requireAuth() e checagem admin server-side):
//   GET  /backend/v1/labs/schedule            -> lista agendamentos do admin
//   POST /backend/v1/labs/schedule            -> cria/atualiza agendamento
//   POST /backend/v1/labs/schedule/update     -> edita data/hora, redes e
//                                                recorrência de um existente
//   POST /backend/v1/labs/schedule/delete     -> remove agendamento
//
// Cron (*/5 min): publica agendamentos vencidos (status scheduled ->
// published, published_at), registra auto_share (auto_shared_at) e sincroniza
// um evento no Google Calendar DO DONO (owner mode, toolkit googlecalendar,
// $connectors.executeAsOwner — nunca OAuth hand-written). Falha de sync é
// logada e registrada em gcal_status='failed' sem quebrar a publicação.
// gcal_event_id preenchido impede duplicação em reexecuções.
//
//   POST /backend/v1/labs/schedule e /update aceitam reminderMinutes (0 = sem
//   lembrete; qualquer inteiro entre 1 e 20160 = 14 dias — minutos
//   personalizados) e gravam em reminder_minutes; LabsScheduleDialog manda o
//   valor do select OU o número digitado (modo personalizado).
//
// Cron (a cada 5 min): publica agendamentos vencidos, cria o evento no Google
// Calendar DO DONO (owner mode googlecalendar) e no Outlook Calendar DO DONO
// (owner mode outlook, OUTLOOK_CALENDAR_CREATE_EVENT — o antigo
// OUTLOOK_CREATE_CALENDAR_EVENT está deprecado; calendário primário OMITIR
// calendar_id). Grava outlook_event_id/outlook_status ('synced'/'failed');
// falha de sync NUNCA quebra a publicação.
//
// Cron labs_reminders (a cada 5 min): para cada agendamento com
// reminder_minutes > 0 que publica nos próximos reminder_minutes e ainda sem
// reminder_sent_at — cria notification in-app tipo 'labs_reminder' (enum
// estendido pela migration 0201) + e-mail (MailerMessage). Idempotente:
// reminder_sent_at é gravado no MESMO passo; e-mail falho não quebra e não
// repete (o flag marca enviado antes do retry do e-mail).
//
// Persistência: coleção labs_publication_schedule (migrations 0197/0199/0200),
// regras travadas (null) — só este hook grava. Relation obrigatória `user`.
// =========================================================================

routerAdd(
  'GET',
  '/backend/v1/labs/schedule',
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
      return e.forbidden('Somente administradores acessam o calendário do Labs.')
    }

    // Sempre filtrado pelo dono + limite (nunca leitura de coleção inteira).
    const recs = $app.findRecordsByFilter(
      'labs_publication_schedule',
      'user = {:userId}',
      'scheduled_at',
      300,
      0,
      { userId: userId },
    )
    const items = []
    for (let i = 0; i < recs.length; i++) {
      const r = recs[i]
      items.push({
        id: r.getString('id'),
        section: r.getString('section'),
        itemId: r.getString('item_id'),
        title: r.getString('title'),
        url: r.getString('url'),
        scheduledAt: r.getDateTime('scheduled_at').string(),
        status: r.getString('status') || 'scheduled',
        autoShare: r.getBool('auto_share'),
        networks: r.get('networks') || [],
        recurrence: r.getString('recurrence') || 'none',
        reminderMinutes: r.getInt('reminder_minutes') || 0,
        reminderSentAt: r.getDateTime('reminder_sent_at').string(),
        gcalStatus: r.getString('gcal_status') || '',
        gcalEventId: r.getString('gcal_event_id') || '',
        outlookStatus: r.getString('outlook_status') || '',
        outlookEventId: r.getString('outlook_event_id') || '',
        publishedAt: r.getDateTime('published_at').string(),
        autoSharedAt: r.getDateTime('auto_shared_at').string(),
        created: r.getString('created'),
        updated: r.getString('updated'),
      })
    }
    return e.json(200, { success: true, items: items })
  },
  $apis.requireAuth(),
)

routerAdd(
  'POST',
  '/backend/v1/labs/schedule',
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
      return e.forbidden('Somente administradores agendam publicações do Labs.')
    }

    const body = e.requestInfo().body || {}
    const id = typeof body.id === 'string' ? body.id : ''
    const section = typeof body.section === 'string' ? body.section.slice(0, 100) : ''
    const itemId = typeof body.itemId === 'string' ? body.itemId.slice(0, 200) : ''
    const title = typeof body.title === 'string' ? body.title.slice(0, 2000) : ''
    const url = typeof body.url === 'string' ? body.url.slice(0, 2000) : ''
    const scheduledAt = typeof body.scheduledAt === 'string' ? body.scheduledAt : ''
    if (!scheduledAt || isNaN(Date.parse(scheduledAt))) {
      return e.badRequest('Informe uma data/hora válida (scheduledAt).')
    }
    // Normaliza para ISO UTC (campo date do PocketBase).
    const scheduledIso = new Date(scheduledAt).toISOString().replace('T', ' ')
    const autoShare = body.autoShare === true
    const recurrenceRaw = typeof body.recurrence === 'string' ? body.recurrence : 'none'
    const recurrence = ['none', 'weekly', 'monthly'].includes(recurrenceRaw)
      ? recurrenceRaw
      : 'none'
    const networksRaw = Array.isArray(body.networks) ? body.networks : []
    const networks = []
    for (let n = 0; n < networksRaw.length; n++) {
      const v = networksRaw[n]
      if (typeof v === 'string' && v.length > 0) networks.push(String(v).slice(0, 40))
    }
    // Lembrete: 0 = nenhum; qualquer inteiro entre 1 e 20160 (14 dias antes).
    // Aceita número ou string numérica (o input personalizado manda texto).
    let reminderRaw = typeof body.reminderMinutes === 'number' ? body.reminderMinutes : NaN
    if (typeof body.reminderMinutes === 'string' && body.reminderMinutes.trim() !== '') {
      reminderRaw = Number(body.reminderMinutes.trim())
    }
    if (
      typeof body.reminderMinutes === 'undefined' ||
      body.reminderMinutes === null ||
      body.reminderMinutes === ''
    ) {
      reminderRaw = 0
    }
    if (
      typeof reminderRaw !== 'number' ||
      !isFinite(reminderRaw) ||
      reminderRaw < 0 ||
      reminderRaw > 20160
    ) {
      return e.badRequest('Lembrete inválido: informe minutos entre 0 e 20160 (14 dias).')
    }
    const reminderMinutes = Math.floor(reminderRaw)

    // Upsert apenas em registros do próprio admin (nunca de outro user).
    let rec = null
    if (id) {
      try {
        rec = $app.findRecordById('labs_publication_schedule', id)
      } catch (_) {
        return e.notFound('Agendamento não encontrado.')
      }
      if (rec.getString('user') !== userId) {
        return e.forbidden('Este agendamento pertence a outro usuário.')
      }
    } else {
      const col = $app.findCollectionByNameOrId('labs_publication_schedule')
      rec = new Record(col)
      rec.set('user', userId)
    }
    rec.set('section', section)
    rec.set('item_id', itemId)
    rec.set('title', title)
    rec.set('url', url)
    rec.set('scheduled_at', scheduledIso)
    rec.set('auto_share', autoShare)
    rec.set('networks', networks)
    rec.set('recurrence', recurrence)
    rec.set('reminder_minutes', reminderMinutes)
    // Publicação manual (data no passado) já entra como publicado.
    if (new Date(scheduledAt).getTime() <= Date.now()) {
      rec.set('status', 'published')
      rec.set('published_at', scheduledIso)
    } else {
      rec.set('status', 'scheduled')
      rec.set('published_at', '')
    }
    $app.save(rec)
    return e.json(200, {
      success: true,
      item: {
        id: rec.getString('id'),
        section: rec.getString('section'),
        itemId: rec.getString('item_id'),
        title: rec.getString('title'),
        url: rec.getString('url'),
        scheduledAt: rec.getDateTime('scheduled_at').string(),
        status: rec.getString('status'),
        autoShare: rec.getBool('auto_share'),
        networks: rec.get('networks') || [],
        recurrence: rec.getString('recurrence') || 'none',
        reminderMinutes: reminderMinutes,
      },
    })
  },
  $apis.requireAuth(),
)

// Edição de um agendamento existente: data/hora, redes de auto-share e
// recorrência. Mesmas garantias das rotas acima (auth + admin + dono do
// registro); nunca altera título/section/item (esses vêm do item editorial).
routerAdd(
  'POST',
  '/backend/v1/labs/schedule/update',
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
      return e.forbidden('Somente administradores editam agendamentos do Labs.')
    }

    const body = e.requestInfo().body || {}
    const id = typeof body.id === 'string' ? body.id : ''
    if (!id) return e.badRequest('Informe o id do agendamento (id).')

    const scheduledAt = typeof body.scheduledAt === 'string' ? body.scheduledAt : ''
    if (!scheduledAt || isNaN(Date.parse(scheduledAt))) {
      return e.badRequest('Informe uma data/hora válida (scheduledAt).')
    }
    const scheduledIso = new Date(scheduledAt).toISOString().replace('T', ' ')
    const autoShare = body.autoShare === true
    const recurrenceRaw = typeof body.recurrence === 'string' ? body.recurrence : 'none'
    const recurrence = ['none', 'weekly', 'monthly'].includes(recurrenceRaw)
      ? recurrenceRaw
      : 'none'
    const networksRaw = Array.isArray(body.networks) ? body.networks : []
    const networks = []
    for (let n = 0; n < networksRaw.length; n++) {
      const v = networksRaw[n]
      if (typeof v === 'string' && v.length > 0) networks.push(String(v).slice(0, 40))
    }
    // Lembrete: 0 = nenhum; qualquer inteiro entre 1 e 20160 (14 dias antes).
    // Aceita número ou string numérica (o input personalizado manda texto).
    let reminderRaw = typeof body.reminderMinutes === 'number' ? body.reminderMinutes : NaN
    if (typeof body.reminderMinutes === 'string' && body.reminderMinutes.trim() !== '') {
      reminderRaw = Number(body.reminderMinutes.trim())
    }
    if (
      typeof body.reminderMinutes === 'undefined' ||
      body.reminderMinutes === null ||
      body.reminderMinutes === ''
    ) {
      reminderRaw = 0
    }
    if (
      typeof reminderRaw !== 'number' ||
      !isFinite(reminderRaw) ||
      reminderRaw < 0 ||
      reminderRaw > 20160
    ) {
      return e.badRequest('Lembrete inválido: informe minutos entre 0 e 20160 (14 dias).')
    }
    const reminderMinutes = Math.floor(reminderRaw)

    let rec = null
    try {
      rec = $app.findRecordById('labs_publication_schedule', id)
    } catch (_) {
      return e.notFound('Agendamento não encontrado.')
    }
    if (rec.getString('user') !== userId) {
      return e.forbidden('Este agendamento pertence a outro usuário.')
    }
    // Cancelado não é editável: reabrir é criar novo agendamento.
    if ((rec.getString('status') || '') === 'cancelled') {
      return e.badRequest('Agendamento cancelado não pode ser editado.')
    }

    const oldScheduled = rec.getDateTime('scheduled_at').string()
    rec.set('scheduled_at', scheduledIso)
    rec.set('auto_share', autoShare)
    rec.set('networks', networks)
    rec.set('recurrence', recurrence)
    // Lembrete: valor do select (0 = nenhum). Mudança de lembrete ou de data
    // reabre a janela — limpa reminder_sent_at para o cron reenviar 1×.
    rec.set('reminder_minutes', reminderMinutes)
    rec.set('reminder_sent_at', '')

    const isPast = new Date(scheduledAt).getTime() <= Date.now()
    const wasPublished = (rec.getString('status') || '') === 'published'
    if (isPast && !wasPublished) {
      // Data movida para o passado: publica na próxima passada do cron.
      rec.set('status', 'scheduled')
      rec.set('published_at', '')
    } else if (!isPast && wasPublished) {
      // Data movida para o futuro: volta a ficar pendente de publicação.
      rec.set('status', 'scheduled')
      rec.set('published_at', '')
      rec.set('auto_shared_at', '')
    }
    $app.save(rec)
    return e.json(200, {
      success: true,
      item: {
        id: rec.getString('id'),
        section: rec.getString('section'),
        itemId: rec.getString('item_id'),
        title: rec.getString('title'),
        url: rec.getString('url'),
        scheduledAt: rec.getDateTime('scheduled_at').string(),
        status: rec.getString('status'),
        autoShare: rec.getBool('auto_share'),
        networks: rec.get('networks') || [],
        recurrence: rec.getString('recurrence') || 'none',
        reminderMinutes: reminderMinutes,
      },
      rescheduled: oldScheduled !== scheduledIso,
    })
  },
  $apis.requireAuth(),
)

routerAdd(
  'POST',
  '/backend/v1/labs/schedule/delete',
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
      return e.forbidden('Somente administradores removem agendamentos do Labs.')
    }

    const body = e.requestInfo().body || {}
    const id = typeof body.id === 'string' ? body.id : ''
    if (!id) return e.badRequest('Informe o id do agendamento.')
    let rec = null
    try {
      rec = $app.findRecordById('labs_publication_schedule', id)
    } catch (_) {
      return e.notFound('Agendamento não encontrado.')
    }
    if (rec.getString('user') !== userId) {
      return e.forbidden('Este agendamento pertence a outro usuário.')
    }
    $app.delete(rec)
    return e.json(200, { success: true })
  },
  $apis.requireAuth(),
)

// Cron a cada 5 minutos: publica vencidos, registra o rastro de auto-share e
// cria o evento no Google Calendar do DONO (owner mode). Falha de sync nunca
// quebra a publicação; gcal_event_id evita duplicar evento em reexecução.
cronAdd('labs_publish_scheduled', '*/5 * * * *', () => {
  const nowIso = new Date().toISOString().replace('T', ' ')
  let due = []
  try {
    due = $app.findRecordsByFilter(
      'labs_publication_schedule',
      "status = 'scheduled' && scheduled_at <= {:now}",
      'scheduled_at',
      100,
      0,
      { now: nowIso },
    )
  } catch (err) {
    console.log('[labs_publish_scheduled] erro ao buscar agendamentos: ' + (err?.message || err))
    return
  }
  for (let i = 0; i < due.length; i++) {
    const r = due[i]
    try {
      r.set('status', 'published')
      r.set('published_at', nowIso)
      if (r.getBool('auto_share')) {
        r.set('auto_shared_at', nowIso)
      }
      $app.save(r)
      console.log('[labs_publish_scheduled] publicado: ' + r.getString('id'))
    } catch (err) {
      console.log(
        '[labs_publish_scheduled] falha ao publicar ' +
          r.getString('id') +
          ': ' +
          (err?.message || err),
      )
      continue
    }

    // Google Calendar do dono — só quando o registro ainda não tem evento
    // (gcal_event_id vazio). Toda falha é silenciosa/logada.
    try {
      if (String(r.getString('gcal_event_id') || '') !== '') continue
      const calId = ($os.getenv('LABS_GCAL_CALENDAR_ID') || '').trim()
      if (!calId) continue
      const scheduledIsoFull = r.getDateTime('scheduled_at').string()
      const startMs = Date.parse(String(scheduledIsoFull).replace(' ', 'T') + 'Z')
      if (isNaN(startMs)) continue
      const startIso = new Date(startMs).toISOString()
      const endIso = new Date(startMs + 30 * 60 * 1000).toISOString()
      const url = String(r.getString('url') || '')
      const section = String(r.getString('section') || '')
      const desc =
        'Publicado pelo Labs (MidiaViva).\nSeção: ' + section + (url ? '\nLink: ' + url : '')
      const res = $connectors.executeAsOwner('googlecalendar', 'GOOGLECALENDAR_CREATE_EVENT', {
        calendar_id: calId,
        summary: '[Labs] ' + String(r.getString('title') || 'Publicação'),
        description: desc,
        start_datetime: startIso,
        end_datetime: endIso,
        timezone: 'America/Boa_Vista',
      })
      if (res && res.successful === false && res.error) {
        throw new Error(String(res.error))
      }
      let eventId = ''
      const data = res && res.data ? res.data : {}
      const rd = data.response_data || data.event || data
      if (rd && typeof rd === 'object') {
        eventId = String(rd.id || rd.event_id || '')
      }
      if (eventId) {
        r.set('gcal_event_id', eventId.slice(0, 200))
        r.set('gcal_status', 'synced')
        $app.save(r)
        console.log('[labs_publish_scheduled] gcal synced: ' + r.getString('id'))
      } else {
        r.set('gcal_status', 'failed')
        $app.save(r)
        console.log(
          '[labs_publish_scheduled] gcal sem id: ' +
            r.getString('id') +
            ' — ' +
            JSON.stringify(data).slice(0, 300),
        )
      }
    } catch (gerr) {
      try {
        r.set('gcal_status', 'failed')
        $app.save(r)
      } catch (_) {}
      console.log(
        '[labs_publish_scheduled] gcal falhou p/ ' +
          r.getString('id') +
          ': ' +
          (gerr?.message || gerr),
      )
    }

    // Outlook Calendar do dono — owner mode, OUTLOOK_CALENDAR_CREATE_EVENT
    // (o antigo OUTLOOK_CREATE_CALENDAR_EVENT está deprecado). Para o
    // calendário primário, calendar_id é OMITIDO. Mesma regra: falha não
    // quebra nada; outlook_event_id evita duplicar em reexecução.
    try {
      if (String(r.getString('outlook_event_id') || '') !== '') continue
      const schedIso = r.getDateTime('scheduled_at').string()
      const startMs = Date.parse(String(schedIso).replace(' ', 'T') + 'Z')
      if (isNaN(startMs)) continue
      const startIso = new Date(startMs).toISOString()
      const endIso = new Date(startMs + 30 * 60 * 1000).toISOString()
      const res = $connectors.executeAsOwner('outlook', 'OUTLOOK_CALENDAR_CREATE_EVENT', {
        subject: '[Labs] ' + String(r.getString('title') || 'Publicação'),
        time_zone: 'America/Boa_Vista',
        start_datetime: startIso,
        end_datetime: endIso,
      })
      if (res && res.successful === false && res.error) {
        throw new Error(String(res.error))
      }
      let outlookId = ''
      const odata = res && res.data ? res.data : {}
      const ord = odata.response_data || odata.event || odata
      if (ord && typeof ord === 'object') {
        outlookId = String(ord.id || ord.event_id || '')
      }
      if (outlookId) {
        r.set('outlook_event_id', outlookId.slice(0, 300))
        r.set('outlook_status', 'synced')
        $app.save(r)
        console.log('[labs_publish_scheduled] outlook synced: ' + r.getString('id'))
      } else {
        r.set('outlook_status', 'failed')
        $app.save(r)
        console.log(
          '[labs_publish_scheduled] outlook sem id: ' +
            r.getString('id') +
            ' — ' +
            JSON.stringify(odata).slice(0, 300),
        )
      }
    } catch (oerr) {
      try {
        r.set('outlook_status', 'failed')
        $app.save(r)
      } catch (_) {}
      console.log(
        '[labs_publish_scheduled] outlook falhou p/ ' +
          r.getString('id') +
          ': ' +
          (oerr?.message || oerr),
      )
    }
  }
})

// Cron de lembretes (5 min): agendamentos com reminder_minutes > 0 que
// publicam dentro da janela do lembrete e ainda sem reminder_sent_at recebem
// notification in-app 'labs_reminder' + e-mail. reminder_sent_at é gravado no
// MESMO passo (idempotente); e-mail falho é só log — não quebra nem repete.
cronAdd('labs_reminders', '*/5 * * * *', () => {
  const nowMs = Date.now()
  const nowIso = new Date(nowMs).toISOString().replace('T', ' ')
  // Janela larga (14 dias = maior reminder_minutes possível, 20160 min) — o
  // filtro de minutos é feito em código por registro, contra o reminder_minutes.
  const horizonIso = new Date(nowMs + 20160 * 60 * 1000).toISOString().replace('T', ' ')
  let upcoming = []
  try {
    upcoming = $app.findRecordsByFilter(
      'labs_publication_schedule',
      "status = 'scheduled' && scheduled_at > {:now} && scheduled_at <= {:horizon}",
      'scheduled_at',
      100,
      0,
      { now: nowIso, horizon: horizonIso },
    )
  } catch (err) {
    console.log('[labs_reminders] erro ao buscar agendamentos: ' + (err?.message || err))
    return
  }

  for (let i = 0; i < upcoming.length; i++) {
    const r = upcoming[i]
    try {
      const reminderMinutes = r.getInt('reminder_minutes') || 0
      if (reminderMinutes <= 0) continue
      if (String(r.getString('reminder_sent_at') || '') !== '') continue
      const schedMs = Date.parse(
        String(r.getDateTime('scheduled_at').string()).replace(' ', 'T') + 'Z',
      )
      if (isNaN(schedMs)) continue
      const dueAtMs = schedMs - reminderMinutes * 60 * 1000
      if (nowMs < dueAtMs) continue // ainda não entrou na janela do lembrete
      if (nowMs > schedMs) continue // já passou da hora de publicar — lembrete perdeu a graça

      // Grava o flag ANTES do envio: nunca reenvia em enxurrada se algo falhar.
      const sentIso = new Date(nowMs).toISOString().replace('T', ' ')
      r.set('reminder_sent_at', sentIso)
      $app.save(r)

      const ownerId = r.getString('user')
      const title = String(r.getString('title') || 'Publicação')
      const schedReadable = new Date(schedMs).toISOString().replace('T', ' ').slice(0, 16)
      const msgTxt =
        'Lembrete do Labs: "' +
        title +
        '" publica em ' +
        new Date(schedMs).toLocaleString('pt-BR', { timeZone: 'America/Boa_Vista' }) +
        '.'

      // 1) Notification in-app (tipo liberado pela migration 0201).
      try {
        const ncol = $app.findCollectionByNameOrId('notifications')
        const nrec = new Record(ncol)
        nrec.set('user', ownerId)
        nrec.set('type', 'labs_reminder')
        nrec.set('message', msgTxt)
        nrec.set('is_read', false)
        $app.save(nrec)
      } catch (nerr) {
        console.log('[labs_reminders] notification falhou: ' + (nerr?.message || nerr))
      }

      // 2) E-mail (MailerMessage, padrão da casa). Falha só loga.
      try {
        let owner = null
        try {
          owner = $app.findRecordById('users', ownerId)
        } catch (_) {
          owner = null
        }
        const toEmail = owner ? String(owner.email() || '') : ''
        if (toEmail) {
          const message = new MailerMessage({
            from: {
              address: $app.settings().meta.senderAddress,
              name: $app.settings().meta.senderName,
            },
            to: [{ address: toEmail }],
            subject: '[MidiaViva Labs] Lembrete de publicação — ' + schedReadable,
            html:
              '<p>' +
              msgTxt +
              '</p><p style="color:#64748b;font-size:12px">Você recebe este e-mail porque ativou o lembrete de publicação nos Labs.</p>',
          })
          $app.newMailClient().send(message)
          console.log('[labs_reminders] e-mail enviado p/ ' + toEmail)
        }
      } catch (mailerr) {
        console.log('[labs_reminders] e-mail falhou (seguindo): ' + (mailerr?.message || mailerr))
      }
    } catch (rerr) {
      console.log(
        '[labs_reminders] erro no registro ' + r.getString('id') + ': ' + (rerr?.message || rerr),
      )
    }
  }
})
