/// <reference path="../pb_data/types.d.ts" />
/**
 * Hook — Editar/cancelar o agendamento de compartilhamento de uma criação.
 *
 * Rota: POST /backend/v1/studio/share-schedule-update
 * Body:
 *   { creationId, scheduleAt?: 'ISO', targets?: {toFeed,toLibrary}, comment?,
 *     recurrence?: '' | 'weekly' | 'monthly', cancel?: boolean }
 *
 * Por que server-side: a galeria só permite ao dono escrever; porém a edição
 * pode acontecer a partir de contextos onde o cliente não tem as regras de
 * update da coleção carregadas — e o cancelamento limpa campos (share_status,
 * scheduled_share_at) de forma atômica no servidor, fail-closed com login.
 *
 * Regras:
 *   - Login obrigatório (fail-closed).
 *   - Só o DONO da criação pode alterar o agendamento.
 *   - cancel=true limpa scheduled_share_at/share_status/share_recurrence.
 *   - scheduleAt futuro grava o novo agendamento (share_status='scheduled').
 *
 * Convenções da casa: TODA a lógica inline no callback (o JSVM não enxerga
 * funções/const de topo), fail-closed, try/catch por bloco.
 */
routerAdd('POST', '/backend/v1/studio/share-schedule-update', async (e) => {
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
  const cancel = body.cancel === true
  const scheduleAtRaw = String(body.scheduleAt || '').trim()
  const recurrenceRaw = String(body.recurrence || '').trim()
  const targets = body.targets || {}

  if (!creationId) {
    return e.json(400, { error: 'Criação não informada.' })
  }
  if (recurrenceRaw && recurrenceRaw !== 'weekly' && recurrenceRaw !== 'monthly') {
    return e.json(400, { error: 'Recorrência inválida (use weekly ou monthly).' })
  }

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
    return e.json(403, { error: 'Só o dono da criação pode alterar o agendamento.' })
  }

  // ---- Cancelamento: limpa o agendamento, mantém histórico de compartilhamento.
  if (cancel) {
    try {
      creation.set('scheduled_share_at', null)
      creation.set('share_status', '')
      creation.set('share_recurrence', '')
      $app.save(creation)
    } catch (err) {
      return e.json(500, { error: 'Não foi possível cancelar: ' + String(err).slice(0, 200) })
    }
    return e.json(200, { canceled: true, message: 'Agendamento cancelado.' })
  }

  // ---- Sem nova data: nada a alterar além da recorrência (permitido).
  if (!scheduleAtRaw) {
    return e.json(400, {
      error: 'Informe a nova data/hora, ou use cancel para remover o agendamento.',
    })
  }

  const when = new Date(scheduleAtRaw)
  if (isNaN(when.getTime())) {
    return e.json(400, { error: 'Data de agendamento inválida.' })
  }
  if (when.getTime() <= Date.now()) {
    return e.json(400, { error: 'Escolha uma data e hora futuras.' })
  }

  const toFeed = targets.toFeed !== false
  const toLibrary = targets.toLibrary !== false
  if (!toFeed && !toLibrary) {
    return e.json(400, { error: 'Escolha ao menos um destino (feed ou biblioteca).' })
  }

  // Preserva o comentário anterior quando o body não traz targets.
  let prevTargets = { toFeed: toFeed, toLibrary: toLibrary, comment: '' }
  try {
    const raw = String(creation.getString('share_targets') || '')
    if (raw) {
      const parsed = JSON.parse(raw)
      if (typeof parsed.comment === 'string') prevTargets.comment = parsed.comment
    }
  } catch (_) {}

  try {
    creation.set('scheduled_share_at', when.toISOString())
    creation.set('share_status', 'scheduled')
    creation.set('share_recurrence', recurrenceRaw)
    creation.set(
      'share_targets',
      JSON.stringify({
        toFeed: toFeed,
        toLibrary: toLibrary,
        comment: typeof targets.comment === 'string' ? targets.comment : prevTargets.comment,
      }),
    )
    $app.save(creation)
  } catch (err) {
    return e.json(500, { error: 'Não foi possível reagendar: ' + String(err).slice(0, 200) })
  }

  return e.json(200, {
    scheduled: true,
    scheduledAt: when.toISOString(),
    recurrence: recurrenceRaw,
    message: 'Agendamento atualizado.',
  })
})
