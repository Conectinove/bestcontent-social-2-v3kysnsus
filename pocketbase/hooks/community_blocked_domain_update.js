/// <reference path="../pb_data/types.d.ts" />
// =========================================================================
// Rota de EDIÇÃO de bloqueio de domínio (migration 0195).
//
// POST /backend/v1/community/blocked-domains/update
//   body: { id, start_at?, end_at?, note? }
//   - Campos ausentes preservam o valor atual; string vazia limpa o campo
//     (start_at "" = bloqueio imediato; end_at "" = sem prazo).
//   - Reset de activation_notified quando start_at volta a ser FUTURO
//     (o cron de ativação re-notifica na nova data); quando start_at passa
//     a ser passado/presente e ainda não notificado, o cron notifica.
//   - Não permite editar: domínio vazio/inexistente; end_at <= start_at.
//   - Se activation_notified era true e o novo start_at é futuro, reset para
//     false (reagendamento); se era false e start_at ficou no passado, marca
//     true logo após criar a notificação in-app (evita re-notificar a cada
//     ciclo do cron).
//
// Fail-closed: exige login + role 'admin', como as demais rotas do arquivo.
// Toda lógica INLINE no callback (limitação de scoping do JSVM).
// =========================================================================

routerAdd(
  'POST',
  '/backend/v1/community/blocked-domains/update',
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
      return e.forbiddenError('Apenas administradores podem editar bloqueios.')
    }
    const body = e.requestInfo().body || {}
    const id = String(body.id || '').trim()
    if (!id) return e.badRequestError('Bloqueio não informado.')

    let rec = null
    try {
      rec = $app.findRecordById('community_blocked_domains', id)
    } catch (_) {
      return e.notFoundError('Domínio bloqueado não encontrado.')
    }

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

    const curStart = String(rec.getString('start_at') || '')
    const curEnd = String(rec.getString('end_at') || '')
    const curNote = String(rec.getString('note') || '')

    // Início: só altera se veio no body; "" = imediato (agora).
    let newStart = curStart
    if (body.start_at !== undefined) {
      const parsed = parseDateInput(body.start_at)
      if (parsed === null) return e.badRequestError('Data de início inválida.')
      newStart = parsed ? parsed : new Date().toISOString()
    }

    // Fim: só altera se veio no body; "" = remove o prazo.
    let newEnd = curEnd
    if (body.end_at !== undefined) {
      const parsed = parseDateInput(body.end_at)
      if (parsed === null) return e.badRequestError('Data de fim inválida.')
      newEnd = parsed
    }

    if (newEnd && new Date(newEnd).getTime() <= new Date(newStart).getTime()) {
      return e.badRequestError('A data de fim deve ser posterior à data de início.')
    }

    let newNote = curNote
    if (body.note !== undefined) {
      newNote = String(body.note || '')
        .trim()
        .slice(0, 300)
    }

    const wasNotified = rec.getBool('activation_notified')
    const startIsFuture = new Date(newStart).getTime() > Date.now()

    try {
      rec.set('start_at', newStart)
      rec.set('end_at', newEnd)
      rec.set('note', newNote)
      // Reagendamento para o futuro: volta a "aguardando ativação" para o cron
      // notificar de novo na nova data. Se já estava notificado e continua
      // vigente, mantém true (não re-notifica).
      if (wasNotified && startIsFuture) {
        rec.set('activation_notified', false)
      } else if (!wasNotified && !startIsFuture) {
        // Ativação imediata por edição: notifica agora (mesmo fluxo do cron).
        const notifCol = $app.findCollectionByNameOrId('notifications')
        let admins = []
        try {
          admins = $app.findRecordsByFilter('users', "role = 'admin'", 'created', 10, 0)
        } catch (_) {
          admins = []
        }
        const domain = String(rec.getString('domain') || '')
        for (let j = 0; j < admins.length; j++) {
          try {
            const notif = new Record(notifCol)
            notif.set('user', admins[j].id)
            notif.set('type', 'blocked_domain_activated')
            notif.set('actor_name', 'Comunidade')
            notif.set('message', 'O bloqueio do domínio ' + domain + ' está ativo desde agora.')
            notif.set('is_read', false)
            $app.save(notif)
          } catch (nErr) {
            console.log('[CommunityImportAdmin] Erro ao criar notificação de ativação:', nErr)
          }
        }
        rec.set('activation_notified', true)
      }
      $app.save(rec)
      return e.json(200, {
        success: true,
        id: rec.id,
        domain: String(rec.getString('domain') || ''),
        start_at: newStart,
        end_at: newEnd,
        note: newNote,
        activation_notified: rec.getBool('activation_notified'),
      })
    } catch (err) {
      console.log('[CommunityImportAdmin] Falha ao editar bloqueio:', err)
      return e.badRequestError('Não foi possível salvar a edição do bloqueio.')
    }
  },
  $apis.requireAuth(),
)
