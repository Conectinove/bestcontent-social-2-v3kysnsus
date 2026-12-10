// Alertas de churn por e-mail (parte 2 do pacote de métricas) — hooks/cron:
//   1) CRON DIÁRIO 13h UTC: identifica assinantes em risco de churn e envia
//      e-mail de RETENÇÃO ao PRÓPRIO assinante ("notamos um problema com seu
//      pagamento..."). Risco = pagamento recorrente FALHOU/ESTÁ VENCIDO (status
//      failed/overdue) OU assinatura ativa a <= X dias do vencimento sem
//      pagamento (payments.next_due_date, padrão do cron de renovação em
//      asaas_billing.js). Assinatura cancelada (users.subscription_cancelled)
//      NUNCA recebe alerta. Anti-duplicidade em 2 camadas (mesmo padrão das
//      migrations 0179/0180/0181):
//        1) coleção churn_alerts com dedup_key ÚNICA (índice da migration 0185)
//        2) pre-check no cron antes de enviar (findFirstRecordByFilter)
//   2) CRON SEMANAL (segunda 12h UTC): resumo ao ADMIN com os assinantes em
//      risco na semana (se a lista vier vazia, nada é enviado).
//   3) GET /backend/v1/admin/churn-alerts — lista dos alertas enviados (só
//      admin fail-closed, padrão de admin_dashboard_metrics.js).
//
// WHATSAPP (complemento): para cada assinante em risco com users.phone
// preenchido, envia também mensagem de texto via WhatsApp usando a CONTA DO
// DONO conectada (owner_toolkits: ["whatsapp"], $connectors.executeAsOwner
// com WHATSAPP_SEND_MESSAGE). O Phone Number ID do número do dono vem do env
// WHATSAPP_PHONE_NUMBER_ID (set_env); sem ele, o WhatsApp é pulado com log.
// Dedup próprio: mesma dedup_key da camada 1 com sufixo "|wa" (o índice
// único da 0185 aceita, é outra chave) — reexecução do cron não reenvia.
// Falha de WhatsApp NUNCA aborta o fluxo do assinante (try/catch próprio) e
// o ledger só grava após envio com sucesso.
//
// REGRA DA CASA JSVM: NENHUMA constante/função de topo do arquivo pode ser
// referenciada dentro de callbacks (cron/router) — o JSVM executa callbacks em
// um pool separado e o deploy falha com "Hook scoping error". TODA a lógica e
// todo os literals vivem DENTRO de cada callback. findRecordsByFilter sempre
// com filtro + limite; users nunca listado (só findRecordById).

// ---- CRON diário -----------------------------------------------------------
cronAdd('churnAlertsDaily', '0 13 * * *', (e) => {
  const LOG = '[Asaas ChurnAlerts]'
  try {
    const daysAhead = Math.max(
      1,
      parseInt(($os.getenv('CHURN_ALERT_DAYS_AHEAD') || '3').trim(), 10) || 3,
    )

    const today = new Date()
    const horizon = new Date(today.getTime() + daysAhead * 86400000)
    const todayD = today.toISOString().slice(0, 10)
    const horizonD = horizon.toISOString().slice(0, 10)

    // Janela 1: pagamentos de plano em falha/vencidos (risco imediato).
    let failedRows = []
    try {
      failedRows = e.app.findRecordsByFilter(
        'payments',
        'type = "plan" && (status = "failed" || status = "overdue")',
        '-created',
        500,
        0,
      )
    } catch (err) {
      console.log(LOG + ' Erro janela falha/vencido:', err)
    }

    // Janela 2: assinaturas ativas próximas do vencimento sem pagamento —
    // já filtradas no banco pela janela [hoje, hoje+daysAhead].
    let dueSoonRows = []
    try {
      dueSoonRows = e.app.findRecordsByFilter(
        'payments',
        'type = "plan" && status = "paid" && next_due_date >= "' +
          todayD +
          '" && next_due_date <= "' +
          horizonD +
          '"',
        'next_due_date',
        500,
        0,
      )
    } catch (err) {
      console.log(LOG + ' Erro janela vencimento próximo:', err)
    }

    let alertsColId = ''
    try {
      alertsColId = e.app.findCollectionByNameOrId('churn_alerts').id
    } catch (_) {
      console.log(LOG + ' Coleção churn_alerts ausente — migration 0185.')
    }

    const usersCol = e.app.findCollectionByNameOrId('_pb_users_auth_')
    // userId -> risco consolidado (falha vence sobre vencimento próximo).
    // A lista de chaves permite loop indexado (JSVM não itera Map com for...of).
    const riskByKey = new Map()
    const riskUserIds = []

    // Marca risco: falha/vencido vence sobre "vencimento próximo" no mesmo
    // usuário (uma cobrança que falhou já é o alerta mais urgente).
    for (let i = 0; i < failedRows.length; i++) {
      const pay = failedRows[i]
      const userId = String(pay.getString('user') || '')
      if (!userId) continue
      const isFailed = String(pay.getString('status') || '') === 'failed'
      if (!riskByKey.has(userId)) riskUserIds.push(userId)
      riskByKey.set(userId, {
        reason: isFailed ? 'pagamento_falhou' : 'pagamento_vencido',
        detail: isFailed
          ? 'A cobrança recorrente do seu plano não foi processada.'
          : 'A cobrança do seu plano venceu sem pagamento até a data limite.',
        paymentId: String(pay.getString('asaas_payment_id') || pay.id || ''),
        amountCents: Math.round((pay.getFloat('amount') || 0) * 100),
        dueDate: String(pay.getString('next_due_date') || ''),
        itemTitle: String(
          pay.getString('item_title') || pay.getString('item_id') || 'Assinatura MidiaViva',
        ),
      })
    }

    for (let i = 0; i < dueSoonRows.length; i++) {
      const pay = dueSoonRows[i]
      const dueDate = String(pay.getString('next_due_date') || '')
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate) || dueDate < todayD || dueDate > horizonD) {
        continue
      }
      const userId = String(pay.getString('user') || '')
      if (!userId || riskByKey.has(userId)) continue // falha/vencido tem prioridade
      riskUserIds.push(userId)
      riskByKey.set(userId, {
        reason: 'vencimento_proximo',
        detail:
          'Sua assinatura vence em ' +
          dueDate.split('-').reverse().join('/') +
          ' e ainda não temos o pagamento.',
        paymentId: String(pay.getString('asaas_payment_id') || pay.id || ''),
        amountCents: Math.round((pay.getFloat('amount') || 0) * 100),
        dueDate: dueDate,
        itemTitle: String(
          pay.getString('item_title') || pay.getString('item_id') || 'Assinatura MidiaViva',
        ),
      })
    }

    let sentCount = 0
    let skippedCount = 0

    for (let ui = 0; ui < riskUserIds.length; ui++) {
      const userId = riskUserIds[ui]
      const risk = riskByKey.get(userId)
      const dedupKey =
        userId + '|' + risk.paymentId + '|' + risk.reason + '|' + (risk.dueDate || '')

      // Camada 1: pre-check no ledger (reexecução do cron não reenvia).
      // Registros com email_status = 'failed' NÃO bloqueiam: a tentativa
      // falhada é atualizada (não duplicada) na reexecução.
      if (alertsColId) {
        try {
          e.app.findFirstRecordByFilter(
            'churn_alerts',
            'dedup_key = {:k} && email_status != "failed"',
            { k: dedupKey },
          )
          skippedCount++
          continue
        } catch (_) {
          // não existe (ou só existe tentativa falhada) → pode enviar
        }
      }

      // Assinante ainda precisa existir, ter e-mail e NÃO ter cancelado.
      let userRec = null
      let userEmail = ''
      let userName = 'Cliente'
      try {
        userRec = e.app.findRecordById(usersCol.id, userId)
        userEmail = String(userRec.getString('email') || '').trim()
        userName = String(userRec.getString('name') || 'Cliente')
      } catch (_) {
        continue
      }
      if (!userEmail || userRec.getBool('subscription_cancelled')) {
        skippedCount++
        continue
      }

      let userPhone = ''
      try {
        userPhone = String(userRec.getString('phone') || '').trim()
      } catch (_) {
        userPhone = '' // campo phone ainda não existe — migration 0189
      }
      // Preferência do usuário (migration 0190): notify_whatsapp ausente ou
      // true = recebe; false = WhatsApp pulado (e-mail segue normal).
      let waOptIn = true
      try {
        waOptIn = userRec.getBool('notify_whatsapp') !== false
      } catch (_) {
        waOptIn = true
      }
      if (!waOptIn) userPhone = ''
      // Status do WhatsApp deste alerta (exibido no painel admin):
      // 'sent' | 'failed' | 'skipped_no_phone' | 'skipped_no_phone_number_id'
      // | 'skipped_opt_out' | '' (registros antigos, migration 0191).
      let waStatus = ''
      if (!waOptIn) {
        waStatus = 'skipped_opt_out'
      } else if (!userPhone) {
        waStatus = 'skipped_no_phone'
      }
      // Normaliza para formato internacional: só dígitos; BR sem DDI
      // (10-11 dígitos) ganha prefixo 55 — Meta API exige E.164 completo.
      if (userPhone) {
        const digits = userPhone.replace(/\D/g, '')
        if (digits.length === 10 || digits.length === 11) {
          userPhone = '55' + digits
        } else {
          userPhone = digits
        }
      }

      const amountBRL = 'R$ ' + (risk.amountCents / 100).toFixed(2).replace('.', ',')
      const dueDateBRL = risk.dueDate ? risk.dueDate.split('-').reverse().join('/') : ''

      const html =
        '<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;">' +
        '<h2 style="color:#7c3aed;margin:0 0 4px;">⚠️ Notamos um problema com seu pagamento</h2>' +
        '<p style="color:#555;font-size:13px;margin:0 0 16px;">MidiaViva · Alerta de retenção</p>' +
        '<p style="color:#555;font-size:13px;margin:0 0 14px;">Olá ' +
        userName +
        ', ' +
        risk.detail +
        ' Atualize sua forma de pagamento para não perder seu plano ' +
        risk.itemTitle +
        ':</p>' +
        '<table style="border-collapse:collapse;width:100%;font-size:13px;">' +
        '<tr style="background:#f5f3ff;"><th style="padding:6px 10px;text-align:left;">Campo</th><th style="padding:6px 10px;text-align:right;">Detalhe</th></tr>' +
        '<tr><td style="padding:6px 10px;border-bottom:1px solid #eee;">Plano</td><td style="padding:6px 10px;border-bottom:1px solid #eee;text-align:right;">' +
        risk.itemTitle +
        '</td></tr>' +
        '<tr><td style="padding:6px 10px;border-bottom:1px solid #eee;">Valor</td><td style="padding:6px 10px;border-bottom:1px solid #eee;text-align:right;font-weight:bold;color:#7c3aed;">' +
        amountBRL +
        '</td></tr>' +
        (dueDateBRL
          ? '<tr><td style="padding:6px 10px;border-bottom:1px solid #eee;">Vencimento</td><td style="padding:6px 10px;border-bottom:1px solid #eee;text-align:right;">' +
            dueDateBRL +
            '</td></tr>'
          : '') +
        '<tr><td style="padding:6px 10px;border-bottom:1px solid #eee;">Cobrança (Asaas)</td><td style="padding:6px 10px;border-bottom:1px solid #eee;text-align:right;"><code>' +
        risk.paymentId +
        '</code></td></tr>' +
        '</table>' +
        '<p style="color:#555;font-size:13px;margin:14px 0 0;">Regularize em <a href="https://midiaviva.ai/app/subscription" style="color:#7c3aed;font-weight:bold;">midiaviva.ai/app/subscription</a> — leva menos de 2 minutos.</p>' +
        '<p style="color:#999;font-size:11px;margin-top:16px;">E-mail automático do portal MidiaViva.ai — integração Asaas.</p>' +
        '</div>'

      let sent = false
      try {
        const message = new MailerMessage({
          fromMail: $app.settings().meta.senderAddress,
          fromName: $app.settings().meta.senderName,
          to: [{ address: userEmail }],
          subject:
            'MidiaViva · Ação necessária: pagamento do seu plano ' +
            (dueDateBRL ? '(vence ' + dueDateBRL + ')' : '(falhou)'),
          html: html,
        })
        $app.newMailClient().send(message)
        sent = true
      } catch (mailErr) {
        console.log(LOG + ' Erro ao enviar para ' + userEmail + ':', mailErr)
      }

      // ---- WhatsApp (conta do dono, owner_toolkits) -------------------------
      // Só quando há phone preenchido e o Phone Number ID está no env.
      // Dedup próprio (sufixo |wa) + ledger após sucesso; erro isolado.
      // O desfecho fica em waStatus (lido pelo ledger e pela rota admin).
      try {
        const waDedupKey = dedupKey + '|wa'
        let waAlreadySent = false
        if (alertsColId && userPhone) {
          try {
            e.app.findFirstRecordByFilter('churn_alerts', 'dedup_key = {:k}', { k: waDedupKey })
            waAlreadySent = true
          } catch (_) {
            waAlreadySent = false
          }
        }

        if (userPhone && waAlreadySent) {
          waStatus = 'sent' // já enviado em execução anterior
        }

        if (userPhone && !waAlreadySent) {
          const phoneNumberId = ($os.getenv('WHATSAPP_PHONE_NUMBER_ID') || '').trim()
          if (!phoneNumberId) {
            waStatus = 'skipped_no_phone_number_id'
            console.log(LOG + ' WHATSAPP_PHONE_NUMBER_ID ausente — WhatsApp pulado para ' + userId)
          } else {
            const waText =
              '⚠️ MidiaViva · Notamos um problema com seu pagamento\n\n' +
              'Olá ' +
              userName +
              ', ' +
              risk.detail +
              '\n\n' +
              'Plano: ' +
              risk.itemTitle +
              '\n' +
              'Valor: ' +
              amountBRL +
              (dueDateBRL ? '\nVencimento: ' + dueDateBRL : '') +
              '\n\nRegularize em midiaviva.ai/app/subscription — leva menos de 2 minutos.'

            let waOk = false
            try {
              const waRes = $connectors.executeAsOwner('whatsapp', 'WHATSAPP_SEND_MESSAGE', {
                text: waText,
                to_number: userPhone,
                phone_number_id: phoneNumberId,
              })
              if (waRes && waRes.successful) {
                waOk = true
              } else {
                waStatus = 'failed'
                console.log(LOG + ' WhatsApp falhou p/ ' + userId + ':', waRes && waRes.error)
              }
            } catch (waErr) {
              waStatus = 'failed'
              console.log(LOG + ' Erro de conector WhatsApp p/ ' + userId + ':', waErr)
            }

            if (waOk) {
              waStatus = 'sent'
            }

            if (waOk && alertsColId) {
              try {
                const waEntry = new Record(e.app.findCollectionByNameOrId('churn_alerts'))
                waEntry.set('dedup_key', waDedupKey)
                waEntry.set('user_id', userId)
                waEntry.set('user_email', userEmail)
                waEntry.set('user_name', userName)
                waEntry.set('reason', risk.reason)
                waEntry.set('reason_detail', risk.detail)
                waEntry.set('plan_slug', risk.itemTitle)
                waEntry.set('amount_cents', risk.amountCents)
                waEntry.set('asaas_payment_id', risk.paymentId)
                waEntry.set('next_due_date', risk.dueDate)
                waEntry.set('wa_status', 'sent')
                waEntry.set('email_status', '')
                e.app.save(waEntry)
              } catch (waLErr) {
                console.log(LOG + ' Erro no ledger WhatsApp (dedup |wa):', waLErr)
              }
            }
          }
        }
      } catch (waOuterErr) {
        console.log(LOG + ' Erro inesperado no bloco WhatsApp p/ ' + userId + ':', waOuterErr)
      }

      // Ledger: grava após o envio. Sucesso cria o registro; falha de e-mail
      // TAMBÉM grava (email_status = 'failed', wa_status do WhatsApp) para o
      // admin ver — e a reexecução do cron ATUALIZA esse registro em vez de
      // duplicar (chave única da 0185).
      if (alertsColId) {
        try {
          let entry = null
          let hadFailedAttempt = false
          try {
            entry = e.app.findFirstRecordByFilter(
              'churn_alerts',
              'dedup_key = {:k} && email_status = "failed"',
              { k: dedupKey },
            )
            hadFailedAttempt = true
          } catch (_) {
            entry = null
          }
          if (!entry && sent) {
            entry = new Record(e.app.findCollectionByNameOrId('churn_alerts'))
            entry.set('dedup_key', dedupKey)
            entry.set('user_id', userId)
            entry.set('user_email', userEmail)
            entry.set('user_name', userName)
            entry.set('reason', risk.reason)
            entry.set('reason_detail', risk.detail)
            entry.set('plan_slug', risk.itemTitle)
            entry.set('amount_cents', risk.amountCents)
            entry.set('asaas_payment_id', risk.paymentId)
            entry.set('next_due_date', risk.dueDate)
          }
          if (entry) {
            entry.set('email_status', sent ? 'sent' : 'failed')
            entry.set('wa_status', waStatus || '')
            e.app.save(entry)
            if (!sent) hadFailedAttempt = true
          }
          if (!hadFailedAttempt) sentCount++
        } catch (lErr) {
          console.log(LOG + ' Erro no ledger (dedup key):', lErr)
        }
      }
    }

    console.log(
      LOG + ' Risco na janela: enviados',
      sentCount,
      '— pulados (já avisados/cancelados):',
      skippedCount,
    )
  } catch (err) {
    console.log(LOG + ' Erro geral no cron diário:', err)
  }
})

// ---- CRON semanal (resumo ao admin) ----------------------------------------
cronAdd('churnAlertsWeeklyDigest', '0 12 * * 1', (e) => {
  const LOG = '[Asaas ChurnAlerts]'
  try {
    const adminEmail = ($os.getenv('ADMIN_ALERT_EMAIL') || 'midiaviva@bestcontent.ai').trim()
    if (!adminEmail) return

    // Alertas enviados nos últimos 7 dias (ledger churn_alerts).
    const since = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10)
    let rows = []
    try {
      rows = e.app.findRecordsByFilter('churn_alerts', 'created >= {:since}', '-created', 200, 0, {
        since: since,
      })
    } catch (err) {
      console.log(LOG + ' Erro carregando ledger semanal:', err)
    }
    if (!rows || rows.length === 0) {
      console.log(LOG + ' Sem alertas na semana — resumo não enviado.')
      return
    }

    let listHtml = ''
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i]
      const reasonLabel =
        String(r.getString('reason') || '') === 'pagamento_falhou'
          ? 'Pagamento falhou'
          : String(r.getString('reason') || '') === 'pagamento_vencido'
            ? 'Pagamento vencido'
            : 'Vencimento próximo'
      listHtml +=
        '<tr><td style="padding:6px 10px;border-bottom:1px solid #eee;">' +
        String(r.getString('user_name') || '') +
        ' &lt;' +
        String(r.getString('user_email') || '') +
        '&gt;</td><td style="padding:6px 10px;border-bottom:1px solid #eee;text-align:right;">' +
        reasonLabel +
        '</td></tr>'
    }

    const html =
      '<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;">' +
      '<h2 style="color:#7c3aed;margin:0 0 4px;">📊 Resumo semanal — assinantes em risco de churn</h2>' +
      '<p style="color:#555;font-size:13px;margin:0 0 16px;">MidiaViva · ' +
      rows.length +
      ' alerta(s) enviado(s) nos últimos 7 dias</p>' +
      '<table style="border-collapse:collapse;width:100%;font-size:13px;"><tr style="background:#f5f3ff;"><th style="padding:6px 10px;text-align:left;">Assinante</th><th style="padding:6px 10px;text-align:right;">Motivo</th></tr>' +
      listHtml +
      '</table>' +
      '<p style="color:#999;font-size:11px;margin-top:16px;">E-mail automático do portal MidiaViva.ai.</p>' +
      '</div>'

    try {
      const message = new MailerMessage({
        fromMail: $app.settings().meta.senderAddress,
        fromName: $app.settings().meta.senderName,
        to: [{ address: adminEmail }],
        subject: 'MidiaViva · ' + rows.length + ' assinante(s) em risco de churn (semana)',
        html: html,
      })
      $app.newMailClient().send(message)
      console.log(LOG + ' Resumo semanal enviado para ' + adminEmail)
    } catch (mailErr) {
      console.log(LOG + ' Erro ao enviar resumo semanal:', mailErr)
    }
  } catch (err) {
    console.log(LOG + ' Erro geral no cron semanal:', err)
  }
})

// ---- Rota admin: reenvio de WhatsApp de um alerta falho ---------------------
// POST /backend/v1/admin/churn-alerts/{id}/resend-whatsapp
// Reenvia a mensagem de WhatsApp do alerta (owner-mode, WHATSAPP_SEND_MESSAGE)
// e atualiza wa_status: 'sent' | 'failed' (com motivo) | 'skipped_no_phone_number_id'.
routerAdd(
  'POST',
  '/backend/v1/admin/churn-alerts/{id}/resend-whatsapp',
  async (e) => {
    const LOG = '[Asaas ChurnAlerts]'
    await e.next()
    const info = e.requestInfo()
    const auth = info?.auth
    if (!auth) {
      return e.json(401, { error: 'Não autorizado.' })
    }
    const isAdmin =
      String(auth.get('role') || '') === 'admin' ||
      String(auth.get('email') || '') === 'midiaviva@bestcontent.ai'
    if (!isAdmin) {
      return e.json(403, { error: 'Acesso restrito a administradores.' })
    }

    const alertId = (e.request.pathValue('id') || '').trim()
    if (!alertId) {
      return e.json(400, { error: 'ID do alerta não informado.' })
    }

    let alert = null
    try {
      alert = e.app.findRecordById('churn_alerts', alertId)
    } catch (_) {
      return e.json(404, { error: 'Alerta não encontrado.' })
    }

    const userId = String(alert.getString('user_id') || '')
    let userPhone = ''
    let userName = String(alert.getString('user_name') || 'Cliente')
    if (userId) {
      try {
        const userRec = e.app.findRecordById('users', userId)
        userName = String(userRec.getString('name') || userName)
        try {
          userPhone = String(userRec.getString('phone') || '').trim()
        } catch (_) {
          userPhone = ''
        }
        try {
          if (userRec.getBool('notify_whatsapp') === false) userPhone = ''
        } catch (_) {
          // preferência ausente = opt-in
        }
      } catch (_) {
        userPhone = ''
      }
    }

    if (!userPhone) {
      const status = 'skipped_no_phone'
      try {
        alert.set('wa_status', status)
        e.app.save(alert)
      } catch (sErr) {
        console.log(LOG + ' Erro ao gravar wa_status skipped:', sErr)
      }
      return e.json(200, {
        ok: false,
        status: status,
        error: 'Assinante sem telefone válido ou opt-out.',
      })
    }

    // Normaliza para E.164 (mesma regra do cron).
    const digits = userPhone.replace(/\D/g, '')
    userPhone = digits.length === 10 || digits.length === 11 ? '55' + digits : digits

    const phoneNumberId = ($os.getenv('WHATSAPP_PHONE_NUMBER_ID') || '').trim()
    if (!phoneNumberId) {
      const status = 'skipped_no_phone_number_id'
      try {
        alert.set('wa_status', status)
        e.app.save(alert)
      } catch (sErr) {
        console.log(LOG + ' Erro ao gravar wa_status skipped:', sErr)
      }
      return e.json(200, {
        ok: false,
        status: status,
        error: 'WHATSAPP_PHONE_NUMBER_ID não configurado no servidor.',
      })
    }

    const reason = String(alert.getString('reason') || '')
    const reasonLabel =
      reason === 'pagamento_falhou'
        ? 'Pagamento falhou'
        : reason === 'pagamento_vencido'
          ? 'Pagamento vencido'
          : 'Vencimento próximo'
    const amountCents = alert.getInt('amount_cents') || 0
    const amountBRL = 'R$ ' + (amountCents / 100).toFixed(2).replace('.', ',')
    const dueDate = String(alert.getString('next_due_date') || '')
    const dueDateBRL = dueDate ? dueDate.split('-').reverse().join('/') : ''
    const plan = String(alert.getString('plan_slug') || 'Assinatura MidiaViva')
    const detail = String(alert.getString('reason_detail') || '')

    const waText =
      '⚠️ MidiaViva · Notamos um problema com seu pagamento\n\n' +
      'Olá ' +
      userName +
      ', ' +
      detail +
      '\n\n' +
      'Plano: ' +
      plan +
      '\n' +
      'Valor: ' +
      amountBRL +
      (dueDateBRL ? '\nVencimento: ' + dueDateBRL : '') +
      '\n\nRegularize em midiaviva.ai/app/subscription — leva menos de 2 minutos.'

    let waStatus = 'failed'
    let waError = ''
    try {
      const waRes = $connectors.executeAsOwner('whatsapp', 'WHATSAPP_SEND_MESSAGE', {
        text: waText,
        to_number: userPhone,
        phone_number_id: phoneNumberId,
      })
      if (waRes && waRes.successful) {
        waStatus = 'sent'
      } else {
        waError = String((waRes && waRes.error) || 'Falha no envio.')
      }
    } catch (waErr) {
      waError = String((waErr && waErr.message) || waErr || 'Erro de conector.')
    }

    try {
      alert.set('wa_status', waStatus)
      e.app.save(alert)
    } catch (sErr) {
      console.log(LOG + ' Erro ao atualizar wa_status:', sErr)
      return e.json(200, {
        ok: waStatus === 'sent',
        status: waStatus,
        error: waError || 'Falha ao gravar status.',
      })
    }
    if (waStatus !== 'sent') {
      console.log(LOG + ' Reenvio de WhatsApp falhou p/ ' + userId + ':', waError)
    }
    return e.json(200, { ok: true, status: 'sent', error: null })
  },
  $apis.requireAuth(),
)

// ---- Rota admin: lista dos alertas enviados --------------------------------
routerAdd(
  'GET',
  '/backend/v1/admin/churn-alerts',
  async (e) => {
    const LOG = '[Asaas ChurnAlerts]'
    await e.next()
    const info = e.requestInfo()
    const auth = info?.auth
    if (!auth) {
      return e.json(401, { error: 'Não autorizado.' })
    }
    // Checagem admin server-side fail-closed (padrão admin_dashboard_metrics.js)
    const isAdmin =
      String(auth.get('role') || '') === 'admin' ||
      String(auth.get('email') || '') === 'midiaviva@bestcontent.ai'
    if (!isAdmin) {
      return e.json(403, { error: 'Acesso restrito a administradores.' })
    }

    try {
      const rows = e.app.findRecordsByFilter('churn_alerts', 'id != ""', '-created', 100, 0)
      const items = []
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i]
        let reason = ''
        try {
          reason = String(r.getString('reason') || '')
        } catch (_) {
          reason = ''
        }
        let detail = ''
        try {
          detail = String(r.getString('reason_detail') || '')
        } catch (_) {
          detail = ''
        }
        items.push({
          id: String(r.id || ''),
          userId: String(r.getString('user_id') || ''),
          userName: String(r.getString('user_name') || ''),
          userEmail: String(r.getString('user_email') || ''),
          reason: reason,
          reasonDetail: detail,
          planSlug: String(r.getString('plan_slug') || ''),
          amountCents: r.getInt('amount_cents') || 0,
          asaasPaymentId: String(r.getString('asaas_payment_id') || ''),
          nextDueDate: String(r.getString('next_due_date') || ''),
          waStatus: String(r.getString('wa_status') || ''),
          emailStatus: String(r.getString('email_status') || ''),
          created: String(r.getString('created') || ''),
        })
      }
      return e.json(200, { alerts: items, total: items.length, error: null })
    } catch (err) {
      console.log(LOG + ' Erro na rota admin:', err)
      return e.json(200, { alerts: [], total: 0, error: 'Falha ao carregar alertas.' })
    }
  },
  $apis.requireAuth(),
)
