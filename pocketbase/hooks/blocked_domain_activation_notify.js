// =========================================================================
// Cron de ativação de bloqueio de domínio (migration 0195).
//
// Roda a cada 15 min: encontra bloqueios agendados (community_blocked_domains)
// cujo start_at já chegou (agora >= start_at) e que ainda não foram
// notificados (activation_notified != true), e para cada um:
//   1. Cria notificação in-app ao ADMIN (coleção notifications, type
//      'blocked_domain_activated').
//   2. Envia e-mail de aviso ao admin (MailerMessage).
//   3. Marca activation_notified = true (idempotente: reexecução não reenvia).
//
// Bloqueios sem start_at (legado) ou já marcados são ignorados. Falha de
// e-mail NUNCA impede a marcação (evita reenvio em loop); a notificação
// in-app é criada antes da marcação.
//
// REGRA DA CASA JSVM: NENHUMA constante/função de topo do arquivo pode ser
// referenciada dentro de callbacks (cron/router) — o JSVM executa callbacks
// em um pool separado e o deploy falha com "Hook scoping error". TODA a
// lógica vive DENTRO do callback. findRecordsByFilter sempre com filtro +
// limite; loops por índice (nunca for...of sobre Map).
// =========================================================================

cronAdd('blockedDomainActivationNotify', '*/15 * * * *', (e) => {
  const LOG = '[BlockedDomainActivation]'
  try {
    const nowIso = new Date().toISOString()

    // Bloqueios cujo início já chegou e ainda não foram notificados.
    let pending = []
    try {
      pending = e.app.findRecordsByFilter(
        'community_blocked_domains',
        'start_at != "" && start_at <= {:now} && activation_notified != true',
        'start_at',
        200,
        0,
        { now: nowIso },
      )
    } catch (err) {
      console.log(LOG + ' Erro ao buscar bloqueios pendentes:', err)
    }

    if (!pending || pending.length === 0) return e.next()

    // Admin(es) que recebem o aviso (role 'admin').
    let admins = []
    try {
      admins = e.app.findRecordsByFilter('users', "role = 'admin'", 'created', 10, 0)
    } catch (err) {
      console.log(LOG + ' Erro ao buscar admins:', err)
    }
    if (!admins || admins.length === 0) {
      console.log(LOG + ' Nenhum admin encontrado — nada a notificar.')
      // Marca como notificado mesmo assim para não reprocessar a cada 15 min.
      for (let i = 0; i < pending.length; i++) {
        try {
          pending[i].set('activation_notified', true)
          e.app.save(pending[i])
        } catch (_) {
          // ignora falha individual
        }
      }
      return e.next()
    }

    let notifCol = null
    try {
      notifCol = e.app.findCollectionByNameOrId('notifications')
    } catch (err) {
      console.log(LOG + ' Coleção notifications ausente:', err)
    }

    for (let i = 0; i < pending.length; i++) {
      const rec = pending[i]
      const domain = String(rec.getString('domain') || '')
      const endAt = String(rec.getString('end_at') || '')
      const startAt = String(rec.getString('start_at') || '')
      const prazoTxt = endAt
        ? 'Vale até ' + new Date(endAt).toLocaleString('pt-BR') + '.'
        : 'Sem data de fim (válido por tempo indeterminado).'

      // ---- 1. Notificação in-app para cada admin -------------------------
      if (notifCol) {
        for (let j = 0; j < admins.length; j++) {
          try {
            const notif = new Record(notifCol)
            notif.set('user', admins[j].id)
            notif.set('type', 'blocked_domain_activated')
            notif.set('actor_name', 'Comunidade')
            notif.set('message', 'O bloqueio do domínio ' + domain + ' está ativo desde agora.')
            notif.set('is_read', false)
            e.app.save(notif)
          } catch (nErr) {
            console.log(LOG + ' Erro ao criar notificação in-app:', nErr)
          }
        }
      }

      // ---- 2. E-mail ao admin (primeiro da lista) ------------------------
      let adminEmail = ''
      try {
        adminEmail = admins[0].email()
      } catch (_) {
        adminEmail = String(admins[0].getString('email') || '')
      }
      if (adminEmail) {
        const html =
          '<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;">' +
          '<h2 style="color:#7c3aed;margin:0 0 4px;">🛡️ Bloqueio de domínio ativado</h2>' +
          '<p style="color:#555;font-size:13px;margin:0 0 16px;">Comunidade MidiaViva</p>' +
          '<p style="color:#555;font-size:13px;margin:0 0 14px;">O bloqueio agendado do domínio <strong>' +
          domain +
          '</strong> entrou em vigor agora (' +
          new Date(startAt).toLocaleString('pt-BR') +
          ').</p>' +
          '<p style="color:#555;font-size:13px;margin:0 0 14px;">' +
          prazoTxt +
          '</p>' +
          '<p style="margin:14px 0 0;font-size:13px;"><a href="https://midiaviva.ai/app/community" style="color:#7c3aed;font-weight:bold;">Gerenciar domínios bloqueados →</a></p>' +
          '<p style="color:#999;font-size:11px;margin-top:16px;">E-mail automático da comunidade MidiaViva.ai.</p>' +
          '</div>'
        try {
          const message = new MailerMessage({
            fromMail: e.app.settings().meta.senderAddress,
            fromName: e.app.settings().meta.senderName,
            to: [{ address: adminEmail }],
            subject: '🛡️ Bloqueio ativado: ' + domain,
            html: html,
          })
          e.app.newMailClient().send(message)
          console.log(LOG + ' E-mail de ativação enviado para ' + adminEmail)
        } catch (mailErr) {
          console.log(LOG + ' Erro ao enviar e-mail de ativação:', mailErr)
        }
      }

      // ---- 3. Marca como notificado (idempotência do cron) ---------------
      try {
        rec.set('activation_notified', true)
        e.app.save(rec)
      } catch (mErr) {
        console.log(LOG + ' Erro ao marcar activation_notified:', mErr)
      }
    }
  } catch (err) {
    console.log(LOG + ' Erro geral no cron de ativação:', err)
  }
  return e.next()
})
