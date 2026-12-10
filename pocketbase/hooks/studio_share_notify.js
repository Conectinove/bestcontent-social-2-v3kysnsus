/// <reference path="../pb_data/types.d.ts" />
/**
 * Hook — E-mail de notificação ao dono sobre o agendamento de compartilhamento
 * de uma criação do Studio.
 *
 * Rota: POST /backend/v1/studio/share-notify
 * Body:
 *   { creationId, event: 'scheduled' | 'rescheduled' | 'canceled',
 *     scheduleAt?: 'ISO', targets?: { toFeed, toLibrary }, recurrence? }
 *
 * Fluxo: o cliente chama ESTA rota DEPOIS de gravar o agendamento com sucesso
 * (fire-and-forget em src/services/studio-collaboration.ts). A rota valida
 * dono fail-closed (só o dono da criação dispara o e-mail), monta o HTML em
 * pt-BR e envia com MailerMessage + $app.newMailClient().send() usando
 * fromMail/fromName de $app.settings().meta — mesmo padrão de churn_alerts.js.
 *
 * Regras:
 *   - Login obrigatório (fail-closed).
 *   - Só o DONO da criação pode disparar a notificação.
 *   - Evento inválido → 400; criação inexistente → 404; não-dono → 403.
 *   - Falha de envio NUNCA derruba a rota (try/catch, resposta 200 com sent:false)
 *     para não bloquear/quebrar o agendamento no cliente.
 *
 * Convenções da casa: TODA a lógica inline no callback (o JSVM não enxerga
 * funções/const de topo — "Hook scoping error"), filtros com {:param}.
 */
routerAdd('POST', '/backend/v1/studio/share-notify', async (e) => {
  const LOG = '[Studio ShareNotify]'
  await e.next()

  const info = e.requestInfo()
  const auth = info?.auth
  if (!auth) {
    return e.json(401, { error: 'Faça login para gerenciar agendamentos.' })
  }
  const userId = String(auth.id || '')
  if (!userId) {
    return e.json(401, { error: 'Faça login para gerenciar agendamentos.' })
  }

  const body = info?.body || {}
  const creationId = String(body.creationId || '')
  const eventRaw = String(body.event || '').trim()

  if (!creationId) {
    return e.json(400, { error: 'Criação não informada.' })
  }

  // Evento → textos do e-mail (pt-BR). Qualquer outra coisa → 400.
  let title = ''
  let headline = ''
  let bodyText = ''
  if (eventRaw === 'scheduled') {
    title = 'Compartilhamento agendado'
    headline = '✅ Compartilhamento agendado com sucesso'
    bodyText = 'Sua criação do Studio será compartilhada na data e hora abaixo.'
  } else if (eventRaw === 'rescheduled') {
    title = 'Agendamento atualizado'
    headline = '🔁 Agendamento do compartilhamento atualizado'
    bodyText = 'O agendamento da sua criação do Studio foi alterado. Nova data e hora:'
  } else if (eventRaw === 'canceled') {
    title = 'Agendamento cancelado'
    headline = '🚫 Agendamento do compartilhamento cancelado'
    bodyText = 'O compartilhamento agendado da sua criação do Studio foi cancelado.'
  } else {
    return e.json(400, {
      error: "Evento inválido (use 'scheduled', 'rescheduled' ou 'canceled').",
    })
  }

  // ---- Criação: precisa existir E pertencer ao usuário logado (dono-only).
  let creation = null
  try {
    creation = $app.findRecordById('studio_creations', creationId)
  } catch (_) {
    creation = null
  }
  if (!creation) {
    return e.json(404, { error: 'Criação não encontrada.' })
  }
  if (String(creation.getString('user') || '') !== userId) {
    return e.json(403, { error: 'Só o dono da criação pode receber a notificação.' })
  }

  // ---- Dados do evento (com fallback para o que está gravado na criação).
  let scheduleAtRaw = String(body.scheduleAt || '').trim()
  if (!scheduleAtRaw && eventRaw !== 'canceled') {
    try {
      scheduleAtRaw = String(creation.getString('scheduled_share_at') || '').trim()
    } catch (_) {
      scheduleAtRaw = ''
    }
  }

  let toFeed = body.targets?.toFeed !== false
  let toLibrary = body.targets?.toLibrary !== false
  try {
    const rawStored = String(creation.getString('share_targets') || '')
    if (rawStored) {
      const parsed = JSON.parse(rawStored)
      if (body.targets && typeof body.targets.toFeed === 'boolean') toFeed = body.targets.toFeed
      else if (typeof parsed.toFeed === 'boolean') toFeed = parsed.toFeed
      if (body.targets && typeof body.targets.toLibrary === 'boolean') {
        toLibrary = body.targets.toLibrary
      } else if (typeof parsed.toLibrary === 'boolean') toLibrary = parsed.toLibrary
    }
  } catch (_) {}

  // ---- Dono: e-mail e nome (fail-closed — sem e-mail, nada é enviado).
  let owner = null
  let ownerEmail = ''
  let ownerName = 'Criador'
  try {
    owner = $app.findRecordById('_pb_users_auth_', userId)
    ownerEmail = String(owner.getString('email') || '').trim()
    ownerName = String(owner.getString('name') || 'Criador')
  } catch (_) {
    owner = null
  }
  if (!ownerEmail) {
    return e.json(200, { sent: false, reason: 'owner_email_missing' })
  }

  // ---- Data/hora em pt-BR (dd/mm/aaaa às hh:mm, fuso do servidor = UTC).
  let whenBRL = ''
  if (scheduleAtRaw) {
    const when = new Date(scheduleAtRaw)
    if (!isNaN(when.getTime())) {
      const pad = (n) => String(n).padStart(2, '0')
      whenBRL =
        pad(when.getUTCDate()) +
        '/' +
        pad(when.getUTCMonth() + 1) +
        '/' +
        when.getUTCFullYear() +
        ' às ' +
        pad(when.getUTCHours()) +
        ':' +
        pad(when.getUTCMinutes())
    }
  }

  let targetsBRL = ''
  if (toFeed && toLibrary) targetsBRL = 'Feed da comunidade e Biblioteca'
  else if (toFeed) targetsBRL = 'Feed da comunidade'
  else if (toLibrary) targetsBRL = 'Biblioteca'
  else targetsBRL = '—'

  const creationTitle = String(creation.getString('title') || '').trim() || 'Criação do Studio'
  const previewUrl = String(creation.getString('preview_url') || '').trim()
  const recurrenceRaw = String(body.recurrence || creation.getString('share_recurrence') || '')
  let recurrenceBRL = ''
  if (recurrenceRaw === 'weekly') recurrenceBRL = 'Semanal (repete toda semana)'
  else if (recurrenceRaw === 'monthly') recurrenceBRL = 'Mensal (repete todo mês)'

  const detailRows =
    '<tr><td style="padding:6px 10px;border-bottom:1px solid #eee;">Criação</td>' +
    '<td style="padding:6px 10px;border-bottom:1px solid #eee;text-align:right;">' +
    creationTitle +
    '</td></tr>' +
    '<tr><td style="padding:6px 10px;border-bottom:1px solid #eee;">Destino</td>' +
    '<td style="padding:6px 10px;border-bottom:1px solid #eee;text-align:right;">' +
    targetsBRL +
    '</td></tr>' +
    (eventRaw !== 'canceled'
      ? '<tr><td style="padding:6px 10px;border-bottom:1px solid #eee;">Data e hora</td>' +
        '<td style="padding:6px 10px;border-bottom:1px solid #eee;text-align:right;">' +
        (whenBRL || '—') +
        '</td></tr>'
      : '') +
    (recurrenceBRL
      ? '<tr><td style="padding:6px 10px;border-bottom:1px solid #eee;">Recorrência</td>' +
        '<td style="padding:6px 10px;border-bottom:1px solid #eee;text-align:right;">' +
        recurrenceBRL +
        '</td></tr>'
      : '')

  // ---- E-mail pt-BR, visual simples alinhado ao MidiaViva (padrão churn_alerts).
  const html =
    '<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;">' +
    '<h2 style="color:#7c3aed;margin:0 0 4px;">' +
    headline +
    '</h2>' +
    '<p style="color:#555;font-size:13px;margin:0 0 16px;">MidiaViva · Studio de Mídia</p>' +
    '<p style="color:#555;font-size:13px;margin:0 0 14px;">Olá ' +
    ownerName +
    ', ' +
    bodyText +
    '</p>' +
    '<table style="border-collapse:collapse;width:100%;font-size:13px;">' +
    '<tr style="background:#f5f3ff;"><th style="padding:6px 10px;text-align:left;">Campo</th><th style="padding:6px 10px;text-align:right;">Detalhe</th></tr>' +
    detailRows +
    '</table>' +
    '<p style="color:#555;font-size:13px;margin:14px 0 0;">Confira em <a href="https://midiaviva.ai/app/studio" style="color:#7c3aed;font-weight:bold;">midiaviva.ai/app/studio</a>.</p>' +
    '<p style="color:#999;font-size:11px;margin-top:16px;">E-mail automático do portal MidiaViva.ai — Studio.</p>' +
    '</div>'

  let sent = false
  try {
    const subject =
      'MidiaViva · ' + title + (whenBRL ? ' para ' + whenBRL : '') + ' — ' + creationTitle
    const message = new MailerMessage({
      fromMail: $app.settings().meta.senderAddress,
      fromName: $app.settings().meta.senderName,
      to: [{ address: ownerEmail }],
      subject: subject,
      html: html,
    })
    $app.newMailClient().send(message)
    sent = true
  } catch (mailErr) {
    // NUNCA bloqueia: falha de e-mail é logada e a rota responde sucesso lógico.
    console.log(LOG + ' Erro ao enviar e-mail para ' + ownerEmail + ':', mailErr)
    return e.json(200, { sent: false, reason: 'mail_failed' })
  }

  return e.json(200, {
    sent: true,
    event: eventRaw,
    creationId: creationId,
    to: ownerEmail,
  })
})
