// Alertas de churn por e-mail (parte 2 do pacote de métricas) — hooks/cron:
//   1) CRON DIÁRIO 13h UTC: identifica assinantes em risco de churn e envia
//      e-mail de RETENÇÃO ao PRÓPRIO assinante ("notamos um problema com seu
//      pagamento..."). Risco = pagamento recorrente FALHOU/ESTÁ VENCIDO (status
//      failed/overdue) OU assinatura ativa a <= X dias do vencimento sem
//      pagamento (payments.next_due_date, padrão do cron de renovação em
//      asaas_billing.js). Assinatura cancelada (users.subscription_cancelled)
//      NUNCA recebe alerta. Anti-duplicidade em 2 camadas (mesmo padrão da
//      migration 0181/0179):
//        1) coleção churn_alerts com dedup_key ÚNICA user|asaas_payment_id|motivo+data
//        2) pre-check no cron antes de enviar (findRecordById no índice)
//   2) CRON SEMANAL (segunda 12h UTC): resumo ao ADMIN com os assinantes em
//      risco na semana (opcional do pacote — barato: reusa o mesmo levantamento
//      inline; se a lista vier vazia, nada é enviado).
//   3) GET /backend/v1/admin/churn-alerts — lista dos alertas enviados (só
//      admin fail-closed, padrão de admin_subscriber_details.js).
//
// Regra da casa JSVM: TODA a lógica inline no callback (cron/router), Map()
// para lookup, findRecordsByFilter sempre com filtro literal + limite, users
// nunca listado (só findRecordById).
const CHURN_ALERTS_LOG = '[Asaas ChurnAlerts]'

// ---- CRON diário -----------------------------------------------------------
cronAdd('churnAlertsDaily', '0 13 * * *', (e) => {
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
      console.log(CHURN_ALERTS_LOG + ' Erro janela falha/vencido:', err)
    }

    // Janela 2: assinaturas ativas próximas do vencimento sem pagamento.
    let dueSoonRows = []
    try {
      dueSoonRows = e.app.findRecordsByFilter(
        'payments',
        'type = "plan" && status = "paid" && next_due_date != ""',
        'next_due_date',
        500,
        0,
      )
    } catch (err) {
      console.log(CHURN_ALERTS_LOG + ' Erro janela vencimento próximo:', err)
    }

    let alertsColId = ''
    try {
      alertsColId = e.app.findCollectionByNameOrId('churn_alerts').id
    } catch (_) {
      console.log(CHURN_ALERTS_LOG + ' Coleção churn_alerts ausente — migration 0185.')
    }

    const usersCol = e.app.findCollectionByNameOrId('_pb_users_auth_')
    const riskByKey = new Map() // userId -> { reason, detail, paymentId, amountCents, dueDate }

    // Marca risco: falha/vencido vence sobre "vencimento próximo" no mesmo
    // usuário (uma cobrança que falhou já é o alerta mais urgente).
    for (let i = 0; i < failedRows.length; i++) {
      const pay = failedRows[i]
      const userId = String(pay.getString('user') || '')
      if (!userId) continue
      const isFailed = String(pay.getString('status') || '') === 'failed'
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

    for (const [userId, risk] of riskByKey) {
      const dedupKey =
        userId + '|' + risk.paymentId + '|' + risk.reason + '|' + (risk.dueDate || '')

      // Camada 1: pre-check no ledger (reexecução do cron não reenvia).
      if (alertsColId) {
        try {
          e.app.findFirstRecordByFilter('churn_alerts', 'dedup_key = "' + dedupKey + '"')
          skippedCount++
          continue
        } catch (_) {
          // não existe ainda → pode enviar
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
        console.log(CHURN_ALERTS_LOG + ' Erro ao enviar para ' + userEmail + ':', mailErr)
      }

      // Ledger SÓ depois de enviar com sucesso (mesmo padrão da fatura).
      if (sent && alertsColId) {
        try {
          const entry = new Record(e.app.findCollectionByNameOrId('churn_alerts'))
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
          e.app.save(entry)
        } catch (lErr) {
          console.log(CHURN_ALERTS_LOG + ' Erro no ledger (dedup key):', lErr)
        }
        sentCount++
      }
    }

    console.log(
      CHURN_ALERTS_LOG + ' Risco na janela: enviados',
      sentCount,
      '— pulados (já avisados/cancelados):',
      skippedCount,
    )
  } catch (err) {
    console.log(CHURN_ALERTS_LOG + ' Erro geral no cron diário:', err)
  }
})

// ---- CRON semanal (resumo ao admin) ----------------------------------------
cronAdd('churnAlertsWeeklyDigest', '0 12 * * 1', (e) => {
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
      console.log(CHURN_ALERTS_LOG + ' Erro carregando ledger semanal:', err)
    }
    if (!rows || rows.length === 0) {
      console.log(CHURN_ALERTS_LOG + ' Sem alertas na semana — resumo não enviado.')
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
      console.log(CHURN_ALERTS_LOG + ' Resumo semanal enviado para ' + adminEmail)
    } catch (mailErr) {
      console.log(CHURN_ALERTS_LOG + ' Erro ao enviar resumo semanal:', mailErr)
    }
  } catch (err) {
    console.log(CHURN_ALERTS_LOG + ' Erro geral no cron semanal:', err)
  }
})

// ---- Rota admin: lista dos alertas enviados --------------------------------
routerAdd(
  'GET',
  '/backend/v1/admin/churn-alerts',
  async (e) => {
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

    try {
      const rows = e.app.findRecordsByFilter('churn_alerts', 'id != ""', '-created', 100, 0)
      const items = rows.map((r) => {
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
        return {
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
          created: String(r.getString('created') || ''),
        }
      })
      return e.json(200, { alerts: items, total: items.length, error: null })
    } catch (err) {
      console.log(CHURN_ALERTS_LOG + ' Erro na rota admin:', err)
      return e.json(200, { alerts: [], total: 0, error: 'Falha ao carregar alertas.' })
    }
  },
  $apis.requireAuth(),
)
