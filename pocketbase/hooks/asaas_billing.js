/**
 * MidiaViva / BestContent Social 2 - Asaas Integration Hooks
 * - POST /backend/v1/asaas/create-payment (inicia cobrança Asaas ou fallback amigável caso ASAAS_API_KEY não esteja configurada)
 * - POST /backend/v1/asaas/webhook (recebe eventos PAYMENT_RECEIVED / PAYMENT_CONFIRMED do Asaas e credita plano ou créditos)
 * - GET /backend/v1/asaas/status (verifica se gateway está configurado)
 * - POST /backend/v1/asaas/cancel-subscription (cancela a assinatura na Asaas e marca o usuário; exige login + dono)
 * - POST /backend/v1/asaas/update-subscription-plan (mudança de plano/ciclo na Asaas; exige login + dono)
 * - GET /backend/v1/asaas/admin-users (busca de usuários por nome/e-mail, SOMENTE admin)
 *
 * Regra da casa (JSVM do PocketBase): NENHUMA const/function do topo do
 * arquivo é referenciada dentro de callbacks (routerAdd/cronAdd) — toda a
 * lógica fica INLINE no callback. Lookups por variável usam new Map() /
 * Object.create(null), nunca {} indexado.
 */

routerAdd('GET', '/backend/v1/asaas/status', (e) => {
  const apiKey = ($os.getenv('ASAAS_API_KEY') || '').trim()
  const envRaw = ($os.getenv('ASAAS_ENV') || '').trim().toLowerCase()
  const isPrd =
    envRaw === 'production' ||
    envRaw === 'prd' ||
    envRaw === 'live' ||
    apiKey.startsWith('$aact_prod_')
  const environment = isPrd ? 'production' : 'sandbox'
  const isConfigured = Boolean(apiKey && apiKey.length > 5)

  return e.json(200, {
    configured: isConfigured,
    environment: environment,
    mode: isConfigured ? (isPrd ? 'production' : 'sandbox') : 'not_configured',
    canSimulate: !isConfigured || !isPrd,
    keyPrefix: isConfigured ? apiKey.slice(0, 6) + '...' : null,
  })
})

routerAdd(
  'POST',
  '/backend/v1/asaas/create-payment',
  (e) => {
    const authRecord = e.auth
    if (!authRecord) {
      return e.json(401, { error: 'Não autorizado' })
    }

    const body = e.requestInfo().body || {}
    const type = body.type || 'credits' // 'credits' | 'plan'
    const itemId = String(body.itemId || '')
    const itemTitle = String(body.itemTitle || '')
    const amount = Number(body.amount || 0)
    const billingType = String(body.billingType || 'PIX').toUpperCase() // 'PIX' | 'CREDIT_CARD' | 'BOLETO'
    const creditsAmount = Number(body.creditsAmount || 0)
    const cycle = body.cycle || 'monthly' // para planos

    if (!amount || amount <= 0) {
      return e.json(400, { error: 'Valor da cobrança inválido' })
    }

    const apiKey = ($os.getenv('ASAAS_API_KEY') || '').trim()
    const asaasEnv = ($os.getenv('ASAAS_ENV') || '').trim().toLowerCase()
    const isLive =
      asaasEnv === 'production' ||
      asaasEnv === 'prd' ||
      asaasEnv === 'live' ||
      apiKey.startsWith('$aact_prod_')
    const asaasBaseUrl = isLive ? 'https://api.asaas.com/v3' : 'https://sandbox.asaas.com/api/v3'

    const paymentsCol = e.app.findCollectionByNameOrId('payments')
    const usersCol = e.app.findCollectionByNameOrId('_pb_users_auth_')
    const user = e.app.findRecordById(usersCol.id, authRecord.id)

    // Fail-closed: sem ASAAS_API_KEY configurada nos segredos, nenhuma cobrança
    // é gerada e NADA é gravado localmente (mesmo padrão das rotas
    // cancel-subscription/refund). Um PIX fake nunca é devolvido ao usuário.
    if (!apiKey) {
      return e.json(400, {
        error:
          'Pagamento indisponível: a chave ASAAS_API_KEY não está configurada nos segredos do Skip Cloud. Nenhuma cobrança foi gerada.',
      })
    }

    // Se temos apiKey, comunica com a API oficial do Asaas
    try {
      // 1. Localizar ou criar cliente no Asaas
      let asaasCustomerId = user.getString('asaas_customer_id')
      if (!asaasCustomerId) {
        const customerPayload = {
          name: user.getString('name') || 'Cliente MidiaViva',
          email: user.getString('email') || `user_${user.id}@midiaviva.app`,
          externalReference: user.id,
        }

        const custRes = $http.send({
          url: asaasBaseUrl + '/customers',
          method: 'POST',
          headers: {
            access_token: apiKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(customerPayload),
          timeout: 20,
        })

        if (custRes.statusCode >= 200 && custRes.statusCode < 300) {
          const custData = JSON.parse(custRes.raw)
          asaasCustomerId = custData.id
          user.set('asaas_customer_id', asaasCustomerId)
          e.app.save(user)
        }
      }

      if (!asaasCustomerId) {
        asaasCustomerId = 'cus_guest'
      }

      // 2. Data de vencimento (hoje + 3 dias)
      const dueDate = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]

      // 3. Criar a cobrança no Asaas
      const paymentPayload = {
        customer: asaasCustomerId,
        billingType: billingType,
        value: amount,
        dueDate: dueDate,
        description:
          itemTitle || `MidiaViva - ${type === 'plan' ? 'Plano' : 'Créditos'} (${itemId})`,
        externalReference: user.id + '|' + type + '|' + itemId + '|' + creditsAmount,
      }

      // CREDIT_CARD: dados do cartão vão DIRETO para a Asaas nesta chamada
      // (nunca são persistidos localmente — só o nome do titular fica no log
      // de auditoria, sem número/CVV). Campos aceitos pela API v3:
      // creditCard{holderName,number,expiryMonth,expiryYear,ccv} +
      // creditCardHolderInfo{name,email,cpfCnpj,postalCode,addressNumber,
      // addressComplement,phone}.
      let creditCard = null
      if (billingType === 'CREDIT_CARD') {
        const rawCard = body.creditCard || {}
        const holderName = String(rawCard.holderName || '').trim()
        const number = String(rawCard.number || '').replace(/[^0-9]/g, '')
        const expiryMonth = String(rawCard.expiryMonth || '').replace(/[^0-9]/g, '')
        const expiryYear = String(rawCard.expiryYear || '').replace(/[^0-9]/g, '')
        const ccv = String(rawCard.ccv || '').replace(/[^0-9]/g, '')
        const holderCpf = String(rawCard.cpf || '').replace(/[^0-9]/g, '')
        const holderInfo = body.creditCardHolderInfo || {}

        if (
          !holderName ||
          number.length < 13 ||
          number.length > 19 ||
          !expiryMonth ||
          !expiryYear ||
          !ccv
        ) {
          return e.json(400, {
            error:
              'Dados do cartão incompletos: informe número, validade (MM/AAAA), CVV e nome do titular.',
          })
        }
        if (holderCpf.length !== 11) {
          return e.json(400, { error: 'CPF do titular do cartão inválido (11 dígitos).' })
        }
        if (!/\S+@\S+\.\S+/.test(String(holderInfo.email || ''))) {
          return e.json(400, { error: 'E-mail do titular do cartão inválido.' })
        }

        creditCard = {
          holderName: holderName,
          number: number,
          expiryMonth: expiryMonth,
          expiryYear: expiryYear,
          ccv: ccv,
        }
        paymentPayload.creditCard = creditCard
        paymentPayload.creditCardHolderInfo = {
          name: String(holderInfo.name || holderName).trim(),
          email: String(holderInfo.email || '').trim(),
          cpfCnpj: holderCpf,
          postalCode: String(holderInfo.postalCode || '').replace(/[^0-9]/g, ''),
          addressNumber: String(holderInfo.addressNumber || '0').trim(),
          addressComplement: String(holderInfo.addressComplement || '').trim(),
          phone: String(holderInfo.phone || '').replace(/[^0-9]/g, ''),
        }
        if (
          !paymentPayload.creditCardHolderInfo.postalCode ||
          !paymentPayload.creditCardHolderInfo.phone
        ) {
          return e.json(400, {
            error: 'A Asaas exige CEP e telefone do titular para pagamento com cartão.',
          })
        }
      }

      const payRes = $http.send({
        url: asaasBaseUrl + '/payments',
        method: 'POST',
        headers: {
          access_token: apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(paymentPayload),
        timeout: 25,
      })

      if (payRes.statusCode < 200 || payRes.statusCode >= 300) {
        console.log('Asaas Payment Error:', payRes.raw)
        // Recusa de cartão: traduz o erro da Asaas para algo legível
        let declineMessage = 'Erro ao gerar cobrança no Asaas. Verifique sua chave de API.'
        try {
          const errData = JSON.parse(payRes.raw)
          if (errData && Array.isArray(errData.errors) && errData.errors.length > 0) {
            const codes = (errData.errors || [])
              .map(function (er) {
                return String(er.code || '') + ': ' + String(er.description || '')
              })
              .join(' · ')
            declineMessage = 'Cobrança recusada pela Asaas — ' + codes
          }
        } catch (_) {}
        return e.json(502, { error: declineMessage })
      }

      const asaasPayment = JSON.parse(payRes.raw)
      const asaasId = asaasPayment.id
      // Cartão é cobrado na hora: a Asaas confirma (status RECEIVED/CONFIRMED)
      // ou recusa; PIX fica aguardando pagamento.
      let resolvedStatus = 'pending'
      const asaasStatus = String(asaasPayment.status || '').toUpperCase()
      if (billingType === 'CREDIT_CARD') {
        if (
          asaasStatus === 'RECEIVED' ||
          asaasStatus === 'CONFIRMED' ||
          asaasStatus === 'RECEIVED_IN_CASH'
        ) {
          resolvedStatus = 'paid'
        } else if (asaasStatus === 'DECLINED') {
          resolvedStatus = 'failed'
        }
      }

      // 4. Se for PIX, buscar QR Code e copia e cola
      let pixQrCode = ''
      let pixCopyPaste = ''
      if (billingType === 'PIX' && asaasId) {
        try {
          const qrRes = $http.send({
            url: asaasBaseUrl + '/payments/' + asaasId + '/pixQrCode',
            method: 'GET',
            headers: {
              access_token: apiKey,
            },
            timeout: 15,
          })
          if (qrRes.statusCode >= 200 && qrRes.statusCode < 300) {
            const qrData = JSON.parse(qrRes.raw)
            pixQrCode = qrData.encodedImage || ''
            pixCopyPaste = qrData.payload || ''
          }
        } catch (qrErr) {
          console.log('Asaas PixQrCode Error:', qrErr)
        }
      }

      // 5. Salvar na coleção local de payments (sem NENHUM dado do cartão —
      //    número, CVV e CPF do titular ficam apenas na Asaas).
      const newPayment = new Record(paymentsCol)
      newPayment.set('user', user.id)
      newPayment.set('type', type)
      newPayment.set('item_id', itemId)
      newPayment.set('item_title', itemTitle)
      newPayment.set('amount', amount)
      newPayment.set('billing_type', billingType)
      newPayment.set('status', resolvedStatus)
      newPayment.set('asaas_payment_id', asaasId)
      newPayment.set('asaas_invoice_url', asaasPayment.invoiceUrl || '')
      newPayment.set('bank_slip_url', asaasPayment.bankSlipUrl || '')
      newPayment.set('pix_qr_code', pixQrCode)
      newPayment.set('pix_copy_paste', pixCopyPaste)
      newPayment.set('credits_amount', creditsAmount)
      if (resolvedStatus === 'paid') {
        newPayment.set('paid_at', new Date().toISOString())
      }
      newPayment.set('next_due_date', asaasPayment.nextDueDate || dueDate)
      newPayment.set(
        'metadata',
        JSON.stringify({
          asaasPayload: asaasPayment,
          cycle: cycle,
        }),
      )
      e.app.save(newPayment)

      // Cartão confirmado na hora: aplica o efeito local (plano/créditos) sem
      // esperar o webhook (que também fará isso de forma idempotente).
      if (resolvedStatus === 'paid') {
        try {
          if (type === 'credits' && creditsAmount > 0) {
            const curCredits = user.getInt('extra_credits') || 0
            user.set('extra_credits', curCredits + creditsAmount)
            e.app.save(user)
          } else if (type === 'plan' && itemId) {
            user.set('plan', itemId)
            e.app.save(user)
          }
        } catch (applyErr) {
          console.log('[Asaas CreatePayment] Erro ao aplicar efeito do pagamento pago:', applyErr)
        }
      }

      return e.json(200, {
        success: true,
        mockMode: false,
        environment: isLive ? 'production' : 'sandbox',
        paymentId: newPayment.id,
        asaasId: asaasId,
        status: resolvedStatus,
        declined: resolvedStatus === 'failed',
        details: {
          billingType,
          amount,
          itemTitle,
          status: asaasStatus,
          pix:
            billingType === 'PIX'
              ? {
                  copyPaste: pixCopyPaste,
                  qrCodeBase64: pixQrCode,
                }
              : null,
          bankSlipUrl: asaasPayment.bankSlipUrl || null,
          invoiceUrl: asaasPayment.invoiceUrl || null,
        },
      })
    } catch (err) {
      console.log('Asaas Fatal Error:', err)
      return e.json(500, { error: 'Falha na comunicação com o gateway Asaas' })
    }
  },
  $apis.requireAuth(),
)

/**
 * Webhook do Asaas (chamado pelo Asaas em POST /backend/v1/asaas/webhook)
 * Eventos suportados:
 * - PAYMENT_CREATED: cobrança criada no Asaas
 * - PAYMENT_CONFIRMED / PAYMENT_RECEIVED: pagamento aprovado → credita créditos ou ativa plano (idempotente)
 * - PAYMENT_RECEIVED_IN_CASH_UNDONE_CHANGED: recebimento desfeito
 * - PAYMENT_OVERDUE: cobrança vencida
 * - PAYMENT_REFUNDED / PAYMENT_REFUND_IN_PROGRESS: cobrança estornada
 * - PAYMENT_DELETED / PAYMENT_FAILED: cobrança removida ou falha
 */
routerAdd('POST', '/backend/v1/asaas/webhook', (e) => {
  // Autenticação do webhook: o Asaas envia o token configurado no cabeçalho "asaas-access-token".
  // Falha fechada: sem segredo configurado ou com token ausente/divergente, a requisição é recusada
  // antes de qualquer alteração de pagamento, créditos ou plano.
  const webhookToken = ($os.getenv('ASAAS_WEBHOOK_TOKEN') || '').trim()
  const receivedToken = String(e.request.header.get('asaas-access-token') || '').trim()
  if (!webhookToken || !receivedToken || receivedToken !== webhookToken) {
    console.log('[Asaas Webhook] Requisição recusada: token inválido ou ausente')
    return e.json(401, { error: 'Não autorizado' })
  }

  const body = e.requestInfo().body || {}
  const event = String(body.event || '').toUpperCase()
  const payment = body.payment || {}
  const asaasPaymentId = payment.id || ''

  console.log('[Asaas Webhook] Evento recebido:', event, 'PaymentId:', asaasPaymentId)

  if (!asaasPaymentId) {
    return e.json(200, { received: true, note: 'no payment id' })
  }

  const paymentsCol = e.app.findCollectionByNameOrId('payments')
  const usersCol = e.app.findCollectionByNameOrId('_pb_users_auth_')

  let paymentRecord = null
  try {
    paymentRecord = e.app.findFirstRecordByData('payments', 'asaas_payment_id', asaasPaymentId)
  } catch (_) {
    console.log('[Asaas Webhook] Pagamento não localizado pelo asaas_payment_id:', asaasPaymentId)
  }

  // Se não achou pelo asaas_payment_id, tenta pelo externalReference se disponível
  if (!paymentRecord) {
    const extRef = payment.externalReference || ''
    if (extRef && extRef.includes('|')) {
      const parts = extRef.split('|')
      const userId = parts[0]
      const type = parts[1]
      const itemId = parts[2]
      const credits = Number(parts[3] || 0)
      try {
        const userRec = e.app.findRecordById(usersCol.id, userId)
        paymentRecord = new Record(paymentsCol)
        paymentRecord.set('user', userRec.id)
        paymentRecord.set('type', type)
        paymentRecord.set('item_id', itemId)
        paymentRecord.set('amount', payment.value || 0)
        paymentRecord.set('billing_type', payment.billingType || 'PIX')
        paymentRecord.set('status', 'pending')
        paymentRecord.set('asaas_payment_id', asaasPaymentId)
        paymentRecord.set('credits_amount', credits)
        paymentRecord.set('asaas_invoice_url', payment.invoiceUrl || '')
        paymentRecord.set('bank_slip_url', payment.bankSlipUrl || '')
        e.app.save(paymentRecord)
      } catch (recErr) {
        console.log('[Asaas Webhook] Erro ao criar registro fallback:', recErr)
      }
    }
  }

  if (!paymentRecord) {
    return e.json(200, { received: true, note: 'payment record not found' })
  }

  const isConfirmed = event === 'PAYMENT_RECEIVED' || event === 'PAYMENT_CONFIRMED'
  const isCreated = event === 'PAYMENT_CREATED'
  const isOverdue = event === 'PAYMENT_OVERDUE'
  const isRefunded =
    event === 'PAYMENT_REFUNDED' ||
    event === 'PAYMENT_REFUND_IN_PROGRESS' ||
    event === 'PAYMENT_RECEIVED_IN_CASH_UNDONE_CHANGED'
  const isFailedOrDeleted = event === 'PAYMENT_DELETED' || event === 'PAYMENT_FAILED'

  const currentStatus = paymentRecord.getString('status')
  const userId = paymentRecord.getString('user')
  const type = paymentRecord.getString('type')
  const itemId = paymentRecord.getString('item_id')
  const creditsAmount = paymentRecord.getInt('credits_amount') || 0

  // notifyPaymentFailure — INLINE no callback (o JSVM do PocketBase não expõe
  // funções declaradas no topo do arquivo dentro de routerAdd; causou o erro
  // "Hook scoping error" no deploy v0.0.395). Anti-duplicidade: flag
  // payments.failure_notified + coleção payment_failure_alerts (chave única
  // por asaas_payment_id). MailerMessage padrão da casa (violeta #7c3aed).
  const notifyPaymentFailure = function (
    e,
    paymentRecord,
    usersCol,
    userId,
    asaasPaymentId,
    event,
    failureLabel,
  ) {
    try {
      // Anti-duplicidade 1: flag no próprio pagamento
      if (paymentRecord.getBool('failure_notified')) {
        return
      }

      const amount = paymentRecord.getFloat('amount') || 0
      const amountBRL = 'R$ ' + amount.toFixed(2).replace('.', ',')
      const itemTitle =
        paymentRecord.getString('item_title') ||
        paymentRecord.getString('item_id') ||
        'Assinatura MidiaViva'

      let userEmail = ''
      let userName = ''
      try {
        const owner = e.app.findRecordById(usersCol.id, userId)
        userEmail = owner.getString('email') || ''
        userName = owner.getString('name') || 'Cliente'
      } catch (_) {}

      // Anti-duplicidade 2: registro de alerta com chave única por pagamento
      let alertColId = ''
      try {
        alertColId = e.app.findCollectionByNameOrId('payment_failure_alerts').id
      } catch (_) {
        console.log(
          '[Asaas FailureEmail] Coleção payment_failure_alerts ausente — rodar a migration 0179.',
        )
      }

      let adminEmails = []
      try {
        const admins = e.app.findRecordsByFilter(
          'users',
          'role = "admin" || email = "midiaviva@bestcontent.ai"',
          '-created',
          10,
          0,
        )
        const seen = new Map()
        for (let i = 0; i < admins.length; i++) {
          const mail = String(admins[i].getString('email') || '').trim()
          if (mail && !seen.has(mail)) {
            seen.set(mail, true)
            adminEmails.push(mail)
          }
        }
      } catch (admErr) {
        console.log('[Asaas FailureEmail] Erro ao buscar admins:', admErr)
      }

      const detailRows =
        '<tr><td style="padding:6px 10px;border-bottom:1px solid #eee;">Pagamento (Asaas)</td><td style="padding:6px 10px;border-bottom:1px solid #eee;text-align:right;"><code>' +
        asaasPaymentId +
        '</code></td></tr>' +
        '<tr><td style="padding:6px 10px;border-bottom:1px solid #eee;">Produto</td><td style="padding:6px 10px;border-bottom:1px solid #eee;text-align:right;">' +
        itemTitle +
        '</td></tr>' +
        '<tr><td style="padding:6px 10px;border-bottom:1px solid #eee;">Valor</td><td style="padding:6px 10px;border-bottom:1px solid #eee;text-align:right;">' +
        amountBRL +
        '</td></tr>' +
        '<tr><td style="padding:6px 10px;border-bottom:1px solid #eee;">Cliente</td><td style="padding:6px 10px;border-bottom:1px solid #eee;text-align:right;">' +
        userName +
        (userEmail ? ' &lt;' + userEmail + '&gt;' : '') +
        '</td></tr>' +
        '<tr><td style="padding:6px 10px;border-bottom:1px solid #eee;">Evento</td><td style="padding:6px 10px;border-bottom:1px solid #eee;text-align:right;">' +
        event +
        '</td></tr>' +
        '<tr><td style="padding:6px 10px;border-bottom:1px solid #eee;">Motivo</td><td style="padding:6px 10px;border-bottom:1px solid #eee;text-align:right;">' +
        failureLabel +
        '</td></tr>'

      const buildHtml = function (isUser) {
        const greeting = isUser
          ? '<p style="color:#555;font-size:13px;margin:0 0 14px;">Olá ' +
            userName +
            ', identificamos um problema com a cobrança da sua assinatura MidiaViva.</p>'
          : '<p style="color:#555;font-size:13px;margin:0 0 14px;">Uma cobrança falhou ou venceu no gateway Asaas. Confira os dados abaixo para agir rápido (reenvio ou contato com o cliente).</p>'
        const action = isUser
          ? '<p style="color:#555;font-size:13px;margin:0;">Atualize sua forma de pagamento em <a href="https://midiaviva.ai/app/assinatura" style="color:#7c3aed;font-weight:bold;">midiaviva.ai/app/assinatura</a> para manter o acesso aos recursos do plano.</p>'
          : ''
        return (
          '<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;">' +
          '<h2 style="color:#7c3aed;margin:0 0 4px;">⚠️ Falha no pagamento</h2>' +
          '<p style="color:#555;font-size:13px;margin:0 0 16px;">MidiaViva · Notificação automática</p>' +
          greeting +
          '<table style="border-collapse:collapse;width:100%;font-size:13px;">' +
          '<tr style="background:#f5f3ff;"><th style="padding:6px 10px;text-align:left;">Campo</th><th style="padding:6px 10px;text-align:right;">Detalhe</th></tr>' +
          detailRows +
          '</table>' +
          action +
          '<p style="color:#999;font-size:11px;margin-top:16px;">E-mail automático do portal MidiaViva.ai — integração Asaas.</p>' +
          '</div>'
        )
      }

      let recipientCount = 0
      const sendTo = function (mail, isUser) {
        if (!mail) return
        try {
          const message = new MailerMessage({
            fromMail: $app.settings().meta.senderAddress,
            fromName: $app.settings().meta.senderName,
            to: [{ address: mail }],
            subject: 'MidiaViva · Falha no pagamento — ' + amountBRL + ' (' + itemTitle + ')',
            html: buildHtml(isUser),
          })
          $app.newMailClient().send(message)
          recipientCount++
        } catch (mailErr) {
          console.log('[Asaas FailureEmail] Erro ao enviar para ' + mail + ':', mailErr)
        }
      }

      for (let i = 0; i < adminEmails.length; i++) {
        sendTo(adminEmails[i], false)
      }
      sendTo(userEmail, true)

      paymentRecord.set('failure_notified', true)
      e.app.save(paymentRecord)

      if (alertColId) {
        try {
          const alert = new Record(e.app.findCollectionByNameOrId('payment_failure_alerts'))
          alert.set('asaas_payment_id', asaasPaymentId)
          alert.set('event', event)
          alert.set('amount', amount)
          alert.set('user_email', userEmail)
          alert.set(
            'recipients',
            adminEmails.join(', ') +
              (userEmail ? (adminEmails.length ? ', ' : '') + userEmail : ''),
          )
          e.app.save(alert)
        } catch (aErr) {
          console.log('[Asaas FailureEmail] Erro ao registrar alerta:', aErr)
        }
      }

      console.log(
        '[Asaas FailureEmail] Alerta de falha enviado para',
        recipientCount,
        'destinatário(s) — pagamento',
        asaasPaymentId,
      )
    } catch (err) {
      console.log('[Asaas FailureEmail] Erro geral (webhook preservado):', err)
    }
  }

  // sendPaymentInvoiceEmail — INLINE no callback (regra da casa: o JSVM não
  // enxerga declarações do topo do arquivo). Envia a fatura ao usuário quando
  // um pagamento é confirmado. Anti-duplicidade em DUAS camadas (mesmo padrão
  // do notifyPaymentFailure): flag payments.invoice_sent + coleção
  // payment_invoice_mails (chave ÚNICA por asaas_payment_id, migration 0180).
  const sendPaymentInvoiceEmail = function (
    e,
    paymentRecord,
    userRec,
    usersCol,
    asaasPaymentId,
    event,
  ) {
    try {
      // Camada 1: flag no próprio pagamento
      if (paymentRecord.getBool('invoice_sent')) {
        console.log('[Asaas InvoiceEmail] Fatura já enviada para:', asaasPaymentId)
        return
      }

      const amount = paymentRecord.getFloat('amount') || 0
      const amountBRL = 'R$ ' + amount.toFixed(2).replace('.', ',')
      const itemTitle =
        paymentRecord.getString('item_title') ||
        paymentRecord.getString('item_id') ||
        'Assinatura MidiaViva'
      const paidAt = paymentRecord.getString('paid_at') || ''
      const paidAtBRL = paidAt
        ? new Date(paidAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
        : new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
      const billingType = paymentRecord.getString('billing_type') || ''
      const billingLabel =
        billingType === 'PIX'
          ? 'PIX'
          : billingType === 'CREDIT_CARD'
            ? 'Cartão de crédito'
            : billingType === 'BOLETO'
              ? 'Boleto bancário'
              : billingType || '—'
      const asaasInvoiceUrl = paymentRecord.getString('asaas_invoice_url') || ''
      const userEmail = String(userRec.getString('email') || '').trim()
      const userName = userRec.getString('name') || 'Cliente'
      if (!userEmail) {
        console.log('[Asaas InvoiceEmail] Sem e-mail no usuário do pagamento:', asaasPaymentId)
        return
      }

      // Camada 2: registro imutável com chave única por pagamento
      let ledgerColId = ''
      try {
        ledgerColId = e.app.findCollectionByNameOrId('payment_invoice_mails').id
      } catch (_) {
        console.log(
          '[Asaas InvoiceEmail] Coleção payment_invoice_mails ausente — rodar a migration 0180.',
        )
      }

      const detailRows =
        '<tr><td style="padding:6px 10px;border-bottom:1px solid #eee;">Produto</td><td style="padding:6px 10px;border-bottom:1px solid #eee;text-align:right;">' +
        itemTitle +
        '</td></tr>' +
        '<tr><td style="padding:6px 10px;border-bottom:1px solid #eee;">Valor pago</td><td style="padding:6px 10px;border-bottom:1px solid #eee;text-align:right;font-weight:bold;color:#7c3aed;">' +
        amountBRL +
        '</td></tr>' +
        '<tr><td style="padding:6px 10px;border-bottom:1px solid #eee;">Forma de pagamento</td><td style="padding:6px 10px;border-bottom:1px solid #eee;text-align:right;">' +
        billingLabel +
        '</td></tr>' +
        '<tr><td style="padding:6px 10px;border-bottom:1px solid #eee;">Data do pagamento</td><td style="padding:6px 10px;border-bottom:1px solid #eee;text-align:right;">' +
        paidAtBRL +
        '</td></tr>' +
        '<tr><td style="padding:6px 10px;border-bottom:1px solid #eee;">Pagamento (Asaas)</td><td style="padding:6px 10px;border-bottom:1px solid #eee;text-align:right;"><code>' +
        asaasPaymentId +
        '</code></td></tr>'

      const html =
        '<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;">' +
        '<h2 style="color:#7c3aed;margin:0 0 4px;">✅ Pagamento confirmado — fatura</h2>' +
        '<p style="color:#555;font-size:13px;margin:0 0 16px;">MidiaViva · Nota fiscal simples</p>' +
        '<p style="color:#555;font-size:13px;margin:0 0 14px;">Olá ' +
        userName +
        ', recebemos seu pagamento com sucesso. Segue a fatura da sua cobrança:</p>' +
        '<table style="border-collapse:collapse;width:100%;font-size:13px;">' +
        '<tr style="background:#f5f3ff;"><th style="padding:6px 10px;text-align:left;">Campo</th><th style="padding:6px 10px;text-align:right;">Detalhe</th></tr>' +
        detailRows +
        '</table>' +
        (asaasInvoiceUrl
          ? '<p style="margin:14px 0 0;"><a href="' +
            asaasInvoiceUrl +
            '" style="display:inline-block;background:#7c3aed;color:#fff;padding:10px 18px;border-radius:10px;font-size:13px;font-weight:bold;text-decoration:none;">Ver fatura completa na Asaas</a></p>'
          : '') +
        '<p style="color:#555;font-size:13px;margin:14px 0 0;">Histórico completo em <a href="https://midiaviva.ai/app/pagamentos" style="color:#7c3aed;font-weight:bold;">midiaviva.ai/app/pagamentos</a>.</p>' +
        '<p style="color:#999;font-size:11px;margin-top:16px;">E-mail automático do portal MidiaViva.ai — integração Asaas.</p>' +
        '</div>'

      let sent = false
      try {
        const message = new MailerMessage({
          fromMail: $app.settings().meta.senderAddress,
          fromName: $app.settings().meta.senderName,
          to: [{ address: userEmail }],
          subject: 'MidiaViva · Pagamento confirmado — ' + amountBRL + ' (' + itemTitle + ')',
          html: html,
        })
        $app.newMailClient().send(message)
        sent = true
      } catch (mailErr) {
        console.log('[Asaas InvoiceEmail] Erro ao enviar fatura para ' + userEmail + ':', mailErr)
      }

      // Marca as flags APENAS se o e-mail realmente saiu (reenvio seguro num
      // webhook reenviado pela Asaas enquanto o envio estiver falhando).
      if (sent) {
        paymentRecord.set('invoice_sent', true)
        e.app.save(paymentRecord)

        if (ledgerColId) {
          try {
            const entry = new Record(e.app.findCollectionByNameOrId('payment_invoice_mails'))
            entry.set('asaas_payment_id', asaasPaymentId)
            entry.set('event', event)
            entry.set('amount', amount)
            entry.set('user_email', userEmail)
            e.app.save(entry)
          } catch (lErr) {
            console.log('[Asaas InvoiceEmail] Erro ao registrar no ledger:', lErr)
          }
        }
      }

      if (sent) {
        console.log(
          '[Asaas InvoiceEmail] Fatura enviada para',
          userEmail,
          '— pagamento',
          asaasPaymentId,
        )
      }
    } catch (err) {
      console.log('[Asaas InvoiceEmail] Erro geral (webhook preservado):', err)
    }
  }

  // 1. EVENTO: PAGAMENTO CONFIRMADO
  if (isConfirmed) {
    // IDEMPOTÊNCIA: Se já foi marcado como pago/confirmado, não credita novamente!
    if (currentStatus === 'paid' || currentStatus === 'confirmed') {
      console.log('[Asaas Webhook] Pagamento já processado anteriormente:', asaasPaymentId)
      return e.json(200, { received: true, alreadyProcessed: true })
    }

    paymentRecord.set('status', 'paid')
    paymentRecord.set('paid_at', new Date().toISOString())
    e.app.save(paymentRecord)

    try {
      const userRec = e.app.findRecordById(usersCol.id, userId)
      if (type === 'credits' && creditsAmount > 0) {
        const currentExtra = userRec.getInt('extra_credits') || 0
        userRec.set('extra_credits', currentExtra + creditsAmount)
        e.app.save(userRec)
        console.log(
          '[Asaas Webhook] Creditados',
          creditsAmount,
          'créditos extras para o usuário',
          userId,
        )
      } else if (type === 'plan') {
        userRec.set('plan', itemId)
        e.app.save(userRec)
        console.log('[Asaas Webhook] Plano atualizado para', itemId, 'para o usuário', userId)
      }

      // Fatura por e-mail (automática na confirmação), com anti-duplicidade.
      sendPaymentInvoiceEmail(e, paymentRecord, userRec, usersCol, asaasPaymentId, event)
    } catch (userErr) {
      console.log('[Asaas Webhook] Erro ao creditar usuário:', userErr)
    }

    return e.json(200, { success: true, processed: true, event: 'paid' })
  }

  // 2. EVENTO: COBRANÇA CRIADA
  if (isCreated) {
    if (paymentRecord.getString('status') !== 'paid') {
      paymentRecord.set('status', 'pending')
      if (payment.invoiceUrl) paymentRecord.set('asaas_invoice_url', payment.invoiceUrl)
      if (payment.bankSlipUrl) paymentRecord.set('bank_slip_url', payment.bankSlipUrl)
      e.app.save(paymentRecord)
    }
    return e.json(200, { received: true, event: 'pending' })
  }

  // 3. EVENTO: COBRANÇA VENCIDA OU FALHA — notifica admin(s) + usuário, sem duplicar
  if (isOverdue || isFailedOrDeleted) {
    const newStatus = isOverdue ? 'overdue' : 'failed'
    const failureLabel = isOverdue
      ? 'Pagamento vencido (sem pagamento até a data limite)'
      : 'Pagamento não processado (falha na cobrança)'
    const alreadyFailed =
      currentStatus === newStatus || currentStatus === 'failed' || currentStatus === 'overdue'
    paymentRecord.set('status', newStatus)
    e.app.save(paymentRecord)
    console.log('[Asaas Webhook] Pagamento marcado como', newStatus + ':', asaasPaymentId)
    // Anti-duplicidade: só notifica na PRIMEIRA transição para falha/vencido
    if (!alreadyFailed) {
      notifyPaymentFailure(e, paymentRecord, usersCol, userId, asaasPaymentId, event, failureLabel)
    } else {
      console.log('[Asaas Webhook] Falha já notificada anteriormente para:', asaasPaymentId)
    }
    return e.json(200, { received: true, event: isOverdue ? 'overdue' : 'failed' })
  }

  return e.json(200, { received: true, note: 'unhandled event ' + event })
})

/**
 * Endpoint para listar histórico de pagamentos do usuário autenticado
 * GET /backend/v1/asaas/my-payments
 */
routerAdd(
  'GET',
  '/backend/v1/asaas/my-payments',
  (e) => {
    const authRecord = e.auth
    if (!authRecord) {
      return e.json(401, { error: 'Não autorizado' })
    }

    try {
      const records = e.app.findRecordsByFilter(
        'payments',
        `user = "${authRecord.id}"`,
        '-created',
        50,
        0,
      )

      const items = records.map((r) => ({
        id: r.id,
        type: r.getString('type'),
        itemId: r.getString('item_id'),
        itemTitle: r.getString('item_title'),
        amount: r.getFloat('amount'),
        billingType: r.getString('billing_type'),
        status: r.getString('status'),
        asaasPaymentId: r.getString('asaas_payment_id'),
        asaasInvoiceUrl: r.getString('asaas_invoice_url'),
        bankSlipUrl: r.getString('bank_slip_url'),
        creditsAmount: r.getInt('credits_amount'),
        paidAt: r.getString('paid_at'),
        created: r.getString('created'),
      }))

      return e.json(200, { payments: items })
    } catch (err) {
      console.log('Erro ao buscar pagamentos do usuário:', err)
      return e.json(200, { payments: [] })
    }
  },
  $apis.requireAuth(),
)

/**
 * Rota auxiliar para simulação/teste do usuário no painel quando em modo sandbox/configuração
 * Permite marcar um pagamento pendente como pago para testar o fluxo de créditos em tela
 */
routerAdd(
  'POST',
  '/backend/v1/asaas/simulate-confirm',
  (e) => {
    const authRecord = e.auth
    if (!authRecord) return e.json(401, { error: 'Não autorizado' })

    const body = e.requestInfo().body || {}
    const paymentId = body.paymentId
    if (!paymentId) return e.json(400, { error: 'paymentId é obrigatório' })

    const paymentsCol = e.app.findCollectionByNameOrId('payments')
    const usersCol = e.app.findCollectionByNameOrId('_pb_users_auth_')

    const pay = e.app.findRecordById(paymentsCol.id, paymentId)
    if (pay.getString('user') !== authRecord.id) {
      return e.json(403, { error: 'Não autorizado para este pagamento' })
    }

    if (pay.getString('status') === 'paid') {
      return e.json(200, { success: true, message: 'Já estava pago' })
    }

    pay.set('status', 'paid')
    pay.set('paid_at', new Date().toISOString())
    e.app.save(pay)

    const userRec = e.app.findRecordById(usersCol.id, authRecord.id)
    const type = pay.getString('type')
    const credits = pay.getInt('credits_amount') || 0
    const itemId = pay.getString('item_id')

    if (type === 'credits' && credits > 0) {
      const cur = userRec.getInt('extra_credits') || 0
      userRec.set('extra_credits', cur + credits)
      e.app.save(userRec)
    } else if (type === 'plan') {
      userRec.set('plan', itemId)
      e.app.save(userRec)
    }

    return e.json(200, {
      success: true,
      message: 'Pagamento confirmado e saldo creditado com sucesso!',
    })
  },
  $apis.requireAuth(),
)

/**
 * GET /backend/v1/asaas/subscription — status da assinatura do usuário logado.
 * Lê o plano/ciclo do próprio registro users + o último pagamento pago da
 * coleção payments para derivar situação e data de renovação. Só leitura.
 */
routerAdd(
  'GET',
  '/backend/v1/asaas/subscription',
  (e) => {
    const authRecord = e.auth
    if (!authRecord) {
      return e.json(401, { error: 'Não autorizado' })
    }

    try {
      const usersCol = e.app.findCollectionByNameOrId('_pb_users_auth_')
      const user = e.app.findRecordById(usersCol.id, authRecord.id)
      const plan = user.getString('plan') || 'free'
      const planCycle = user.getString('plan_cycle') || 'monthly'
      const isActive = plan !== '' && plan !== 'free'

      let lastPaidAt = ''
      let lastAmount = 0
      let billingType = ''
      let asaasInvoiceUrl = ''
      let renewsAt = ''
      let lastPaidItemTitle = ''

      try {
        const paid = e.app.findRecordsByFilter(
          'payments',
          'user = "' + user.id + '" && status = "paid"',
          '-paid_at',
          1,
          0,
        )
        if (paid.length > 0) {
          const last = paid[0]
          lastPaidAt = last.getString('paid_at')
          lastAmount = last.getFloat('amount')
          billingType = last.getString('billing_type')
          asaasInvoiceUrl = last.getString('asaas_invoice_url')
          lastPaidItemTitle = last.getString('item_title')

          // Renovação: 1 ciclo após o último pagamento de PLANO pago
          if (last.getString('type') === 'plan' && lastPaidAt) {
            const d = new Date(lastPaidAt)
            if (!isNaN(d.getTime())) {
              if (planCycle === 'annual') {
                d.setFullYear(d.getFullYear() + 1)
              } else {
                d.setMonth(d.getMonth() + 1)
              }
              renewsAt = d.toISOString()
            }
          }
        }
      } catch (payErr) {
        console.log('[Asaas Subscription] Erro ao buscar último pagamento:', payErr)
      }

      const cancelled = user.getBool('subscription_cancelled')
      return e.json(200, {
        plan: plan,
        planCycle: planCycle,
        planTitle: lastPaidItemTitle || plan,
        status: isActive ? 'active' : plan === 'free' ? 'free' : 'inactive',
        isActive: isActive,
        cancelled: cancelled,
        renewsAt: renewsAt,
        lastPaidAt: lastPaidAt,
        lastAmount: lastAmount,
        billingType: billingType,
        asaasInvoiceUrl: asaasInvoiceUrl,
        extraCredits: user.getInt('extra_credits') || 0,
        planCredits: user.getInt('plan_credits') || 0,
      })
    } catch (err) {
      console.log('[Asaas Subscription] Erro:', err)
      return e.json(200, {
        plan: 'free',
        planCycle: 'monthly',
        planTitle: 'free',
        status: 'free',
        isActive: false,
        renewsAt: '',
        lastPaidAt: '',
        lastAmount: 0,
        billingType: '',
        asaasInvoiceUrl: '',
        extraCredits: 0,
        planCredits: 0,
      })
    }
  },
  $apis.requireAuth(),
)

/**
 * GET /backend/v1/asaas/payments — histórico de pagamentos do usuário logado.
 * Query: page, perPage, status. Admins podem passar ?userId= para ver de
 * qualquer usuário; usuário comum SEMPRE é filtrado pelo próprio e.auth.id.
 */
routerAdd(
  'GET',
  '/backend/v1/asaas/payments',
  (e) => {
    const authRecord = e.auth
    if (!authRecord) {
      return e.json(401, { error: 'Não autorizado' })
    }

    try {
      const q = e.requestInfo().query || {}
      const page = Math.max(1, parseInt(String(q.page || '1'), 10) || 1)
      const perPage = Math.min(100, Math.max(1, parseInt(String(q.perPage || '50'), 10) || 50))
      const statusFilter = String(q.status || '').trim()
      const wantUser = String(q.userId || '').trim()

      const isAdmin =
        authRecord.getString('role') === 'admin' ||
        String(authRecord.getString('email') || '') === 'midiaviva@bestcontent.ai'

      let targetUserId = authRecord.id
      if (isAdmin && wantUser) {
        targetUserId = wantUser
      }

      let filter = 'user = "' + targetUserId + '"'
      if (statusFilter && statusFilter !== 'all') {
        filter += ' && status = "' + statusFilter.replace(/[^a-z_]/g, '') + '"'
      }
      // Filtro por período (data de criação): ?from=YYYY-MM-DD&to=YYYY-MM-DD
      const fromDate = String(q.from || '').trim()
      const toDate = String(q.to || '').trim()
      if (/^\d{4}-\d{2}-\d{2}$/.test(fromDate)) {
        filter += ' && created >= "' + fromDate + ' 00:00:00"'
      }
      if (/^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
        filter += ' && created <= "' + toDate + ' 23:59:59"'
      }

      const records = e.app.findRecordsByFilter(
        'payments',
        filter,
        '-created',
        perPage,
        (page - 1) * perPage,
      )

      // Admins veem quem pagou: resolve nome/e-mail dos usuários envolvidos
      // (new Map() — lookup por variável em {} é recusado pelo guard de deploy)
      const usersMap = new Map()
      if (isAdmin) {
        const ids = []
        for (let i = 0; i < records.length; i++) {
          const uid = records[i].getString('user')
          if (uid && !usersMap.has(uid)) {
            usersMap.set(uid, null)
            ids.push(uid)
          }
        }
        if (ids.length > 0) {
          try {
            const orFilter = ids.map((id) => 'id = "' + id + '"').join(' || ')
            const users = e.app.findRecordsByFilter('users', orFilter, '', 100, 0)
            for (let j = 0; j < users.length; j++) {
              usersMap.set(users[j].id, {
                id: users[j].id,
                name: users[j].getString('name'),
                email: users[j].getString('email'),
                plan: users[j].getString('plan'),
              })
            }
          } catch (uErr) {
            console.log('[Asaas Payments] Erro ao resolver usuários:', uErr)
          }
        }
      }

      const items = records.map((r) => ({
        id: r.id,
        type: r.getString('type'),
        itemId: r.getString('item_id'),
        itemTitle: r.getString('item_title'),
        amount: r.getFloat('amount'),
        billingType: r.getString('billing_type'),
        status: r.getString('status'),
        asaasPaymentId: r.getString('asaas_payment_id'),
        asaasInvoiceUrl: r.getString('asaas_invoice_url'),
        bankSlipUrl: r.getString('bank_slip_url'),
        creditsAmount: r.getInt('credits_amount'),
        paidAt: r.getString('paid_at'),
        created: r.getString('created'),
        user: usersMap.get(r.getString('user')) || null,
      }))

      return e.json(200, { payments: items, page: page, perPage: perPage })
    } catch (err) {
      console.log('[Asaas Payments] Erro:', err)
      return e.json(200, { payments: [], page: 1, perPage: 50 })
    }
  },
  $apis.requireAuth(),
)

/**
 * POST /backend/v1/asaas/cancel-subscription — cancela a assinatura do usuário
 * logado. Fluxo: exige login; lê a assinatura do Asaas (GET /subscriptions,
 * filtrando pelo externalReference/own id) para achar o id de assinatura do
 * usuário; chama POST /subscriptions/{id} (cancelamento na Asaas) e SÓ DEPOIS
 * de confirmar marca o status local. Sem ASAAS_API_KEY: erro claro (400) e
 * NADA é marcado como cancelado. Sem assinatura ativa na Asaas: só desliga a
 * renovação local (plano volta a ficar sem renovação automática).
 */

routerAdd(
  'POST',
  '/backend/v1/asaas/cancel-subscription',
  (e) => {
    const authRecord = e.auth
    if (!authRecord) {
      return e.json(401, { error: 'Não autorizado' })
    }

    try {
      const usersCol = e.app.findCollectionByNameOrId('_pb_users_auth_')
      const user = e.app.findRecordById(usersCol.id, authRecord.id)

      // Checagem server-side: só o DONO da assinatura pode cancelá-la
      const plan = user.getString('plan') || 'free'
      if (plan === 'free') {
        return e.json(400, {
          error: 'Você não possui uma assinatura ativa para cancelar.',
        })
      }
      const planCycle = user.getString('plan_cycle') || 'monthly'
      const planTitle = plan
      const customerId = String(user.getString('asaas_customer_id') || '')

      const apiKey = ($os.getenv('ASAAS_API_KEY') || '').trim()
      if (!apiKey) {
        return e.json(400, {
          error:
            'Cancelamento indisponível: a chave ASAAS_API_KEY não está configurada nos segredos do Skip Cloud.',
        })
      }

      const asaasEnv = ($os.getenv('ASAAS_ENV') || '').trim().toLowerCase()
      const isLive =
        asaasEnv === 'production' ||
        asaasEnv === 'prd' ||
        asaasEnv === 'live' ||
        apiKey.startsWith('$aact_prod_')
      const asaasBaseUrl = isLive ? 'https://api.asaas.com/v3' : 'https://sandbox.asaas.com/api/v3'

      let asaasCancelled = false

      if (!customerId) {
        return e.json(400, {
          error: 'Nenhuma assinatura Asaas vinculada a esta conta. Nada foi cancelado.',
        })
      }

      // 1) Busca a assinatura ATIVA na Asaas pelo customer do usuário logado
      let listRes = null
      try {
        listRes = $http.send({
          url:
            asaasBaseUrl +
            '/subscriptions?customer=' +
            encodeURIComponent(customerId) +
            '&limit=10',
          method: 'GET',
          headers: { access_token: apiKey },
          timeout: 20,
        })
      } catch (listErr) {
        console.log('[Asaas Cancel] Falha na chamada GET subscriptions:', listErr)
        return e.json(502, {
          error: 'Falha na comunicação com o gateway Asaas. Status mantido.',
        })
      }
      if (listRes.statusCode < 200 || listRes.statusCode >= 300) {
        console.log('[Asaas Cancel] Asaas não listou assinaturas:', listRes.raw)
        return e.json(502, {
          error: 'A Asaas não retornou as assinaturas. Nada foi cancelado.',
        })
      }

      // Escolhe a assinatura ativa/pendente mais recente do customer
      let activeSub = null
      try {
        const parsed = JSON.parse(listRes.raw)
        const items = (parsed && parsed.data) || []
        for (let i = 0; i < items.length; i++) {
          const s = items[i]
          const st = String(s.status || '').toUpperCase()
          const wanted = st === 'ACTIVE' || st === 'PENDING'
          if (wanted && (!activeSub || st === 'ACTIVE')) {
            activeSub = s
            if (st === 'ACTIVE') break
          }
        }
      } catch (parseErr) {
        console.log('[Asaas Cancel] Resposta inválida da Asaas:', parseErr)
        return e.json(502, {
          error: 'Resposta inválida do gateway Asaas. Nada foi cancelado.',
        })
      }

      if (activeSub && activeSub.id) {
        // 2) Pede o cancelamento à Asaas (só para a assinatura do próprio user)
        let cancelRes = null
        try {
          cancelRes = $http.send({
            url: asaasBaseUrl + '/subscriptions/' + activeSub.id,
            method: 'POST',
            headers: {
              access_token: apiKey,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({}),
            timeout: 20,
          })
        } catch (cancelErr) {
          console.log('[Asaas Cancel] Falha na chamada POST subscription:', cancelErr)
          return e.json(502, {
            error: 'Falha na comunicação com o gateway Asaas. Status mantido.',
          })
        }
        if (cancelRes.statusCode < 200 || cancelRes.statusCode >= 300) {
          console.log('[Asaas Cancel] Asaas recusou o cancelamento:', cancelRes.raw)
          return e.json(502, {
            error: 'A Asaas recusou o cancelamento. Assinatura mantida como está.',
          })
        }
        asaasCancelled = true
      } else {
        // Não há assinatura remota ativa: sem o que cancelar na Asaas
        return e.json(400, {
          error: 'Nenhuma assinatura ativa encontrada na Asaas para esta conta.',
        })
      }

      // 3) A Asaas confirmou: grava o motivo informado (opcional) e marca o cancelamento
      let cancelReason = ''
      try {
        const body = e.requestInfo().body || {}
        cancelReason = String(body.reason || '')
          .trim()
          .slice(0, 500)
      } catch (_) {}
      if (cancelReason) {
        user.set('subscription_cancel_reason', cancelReason)
      }
      user.set('subscription_cancelled', true)
      user.set('subscription_cancelled_at', new Date().toISOString())
      e.app.save(user)

      console.log(
        '[Asaas Cancel] Assinatura cancelada para o usuário',
        user.id,
        '(asaasCancelled=' + asaasCancelled + ')',
      )
      return e.json(200, {
        subscription: {
          plan: plan,
          planCycle: planCycle,
          planTitle: planTitle,
          status: 'cancelled',
          isActive: false,
          cancelled: true,
          renewsAt: '',
          lastPaidAt: '',
          lastAmount: 0,
          billingType: '',
          asaasInvoiceUrl: '',
          extraCredits: user.getInt('extra_credits') || 0,
          planCredits: user.getInt('plan_credits') || 0,
        },
      })
    } catch (err) {
      console.log('[Asaas Cancel] Erro:', err)
      return e.json(500, { error: 'Falha ao processar cancelamento' })
    }
  },
  $apis.requireAuth(),
)

/**
 * POST /backend/v1/asaas/admin-cancel-subscription — admin cancela a
 * assinatura de QUALQUER usuário (body: { userId }). Mesmo padrão fail-closed
 * do refund e do cancelamento próprio: exige login + checagem de admin NO
 * SERVIDOR, chama a Asaas primeiro e SÓ marca o local se ela confirmar.
 * Sem ASAAS_API_KEY: 400 claro e nada é alterado.
 */

routerAdd(
  'POST',
  '/backend/v1/asaas/admin-cancel-subscription',
  (e) => {
    const authRecord = e.auth
    if (!authRecord) {
      return e.json(401, { error: 'Não autorizado' })
    }

    const isAdmin =
      authRecord.getString('role') === 'admin' ||
      String(authRecord.getString('email') || '') === 'midiaviva@bestcontent.ai'
    if (!isAdmin) {
      return e.json(403, { error: 'Acesso restrito a administradores' })
    }

    try {
      const body = e.requestInfo().body || {}
      const targetUserId = String(body.userId || '').trim()
      if (!targetUserId) {
        return e.json(400, { error: 'userId é obrigatório.' })
      }

      const usersCol = e.app.findCollectionByNameOrId('_pb_users_auth_')
      let user = null
      try {
        user = e.app.findRecordById(usersCol.id, targetUserId)
      } catch (findErr) {
        return e.json(404, { error: 'Usuário não encontrado.' })
      }

      const plan = user.getString('plan') || 'free'
      if (plan === 'free') {
        return e.json(400, {
          error: 'Este usuário não possui assinatura paga para cancelar.',
        })
      }
      if (user.getBool('subscription_cancelled')) {
        return e.json(400, { error: 'A assinatura deste usuário já está cancelada.' })
      }

      const customerId = String(user.getString('asaas_customer_id') || '')
      if (!customerId) {
        return e.json(400, {
          error: 'Nenhuma assinatura Asaas vinculada a este usuário. Nada foi cancelado.',
        })
      }

      const apiKey = ($os.getenv('ASAAS_API_KEY') || '').trim()
      if (!apiKey) {
        return e.json(400, {
          error:
            'Cancelamento indisponível: a chave ASAAS_API_KEY não está configurada nos segredos do Skip Cloud.',
        })
      }

      const asaasEnv = ($os.getenv('ASAAS_ENV') || '').trim().toLowerCase()
      const isLive =
        asaasEnv === 'production' ||
        asaasEnv === 'prd' ||
        asaasEnv === 'live' ||
        apiKey.startsWith('$aact_prod_')
      const asaasBaseUrl = isLive ? 'https://api.asaas.com/v3' : 'https://sandbox.asaas.com/api/v3'

      // 1) Busca a assinatura ATIVA na Asaas pelo customer do usuário alvo
      let listRes = null
      try {
        listRes = $http.send({
          url:
            asaasBaseUrl +
            '/subscriptions?customer=' +
            encodeURIComponent(customerId) +
            '&limit=10',
          method: 'GET',
          headers: { access_token: apiKey },
          timeout: 20,
        })
      } catch (listErr) {
        console.log('[Asaas AdminCancel] Falha na chamada GET subscriptions:', listErr)
        return e.json(502, {
          error: 'Falha na comunicação com o gateway Asaas. Status mantido.',
        })
      }
      if (listRes.statusCode < 200 || listRes.statusCode >= 300) {
        console.log('[Asaas AdminCancel] Asaas não listou assinaturas:', listRes.raw)
        return e.json(502, {
          error: 'A Asaas não retornou as assinaturas. Nada foi cancelado.',
        })
      }

      let activeSub = null
      try {
        const parsed = JSON.parse(listRes.raw)
        const items = (parsed && parsed.data) || []
        for (let i = 0; i < items.length; i++) {
          const s = items[i]
          const st = String(s.status || '').toUpperCase()
          const wanted = st === 'ACTIVE' || st === 'PENDING'
          if (wanted && (!activeSub || st === 'ACTIVE')) {
            activeSub = s
            if (st === 'ACTIVE') break
          }
        }
      } catch (parseErr) {
        console.log('[Asaas AdminCancel] Resposta inválida da Asaas:', parseErr)
        return e.json(502, {
          error: 'Resposta inválida do gateway Asaas. Nada foi cancelado.',
        })
      }

      if (!activeSub || !activeSub.id) {
        return e.json(400, {
          error: 'Nenhuma assinatura ativa encontrada na Asaas para este usuário.',
        })
      }

      // 2) Pede o cancelamento à Asaas
      let cancelRes = null
      try {
        cancelRes = $http.send({
          url: asaasBaseUrl + '/subscriptions/' + activeSub.id,
          method: 'POST',
          headers: {
            access_token: apiKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({}),
          timeout: 20,
        })
      } catch (cancelErr) {
        console.log('[Asaas AdminCancel] Falha na chamada POST subscription:', cancelErr)
        return e.json(502, {
          error: 'Falha na comunicação com o gateway Asaas. Status mantido.',
        })
      }
      if (cancelRes.statusCode < 200 || cancelRes.statusCode >= 300) {
        console.log('[Asaas AdminCancel] Asaas recusou o cancelamento:', cancelRes.raw)
        return e.json(502, {
          error: 'A Asaas recusou o cancelamento. Assinatura mantida como está.',
        })
      }

      // 3) A Asaas confirmou: marca o cancelamento localmente
      user.set('subscription_cancelled', true)
      e.app.save(user)

      console.log(
        '[Asaas AdminCancel] Assinatura cancelada pelo admin',
        authRecord.id,
        'para o usuário',
        user.id,
      )
      return e.json(200, {
        ok: true,
        userId: user.id,
        subscription: {
          plan: plan,
          cancelled: true,
          isActive: false,
        },
      })
    } catch (err) {
      console.log('[Asaas AdminCancel] Erro:', err)
      return e.json(500, { error: 'Falha ao processar cancelamento' })
    }
  },
  $apis.requireAuth(),
)

/**
 * POST /backend/v1/asaas/update-subscription-plan — mudança de plano
 * (upgrade Pro→Max ou downgrade Max→Pro, mensal↔anual). Requer auth; atualiza
 * PRIMEIRO a assinatura ATIVA na Asaas e só depois reflete o plano localmente
 * (padrão do cancelamento: a Asaas confirma, o local muda). Preços canônicos
 * do checkout (src/pages/Subscription.tsx):
 *   Pro  R$ 69,90/mês  · R$ 578,76/ano
 *   Max  R$ 129,90/mês · R$ 1.075,56/ano
 * Sem ASAAS_API_KEY: 400 claro, nada é alterado.
 */

routerAdd(
  'POST',
  '/backend/v1/asaas/update-subscription-plan',
  (e) => {
    const authRecord = e.auth
    if (!authRecord) {
      return e.json(401, { error: 'Não autorizado' })
    }

    try {
      const usersCol = e.app.findCollectionByNameOrId('_pb_users_auth_')
      const user = e.app.findRecordById(usersCol.id, authRecord.id)

      const body = e.requestInfo().body || {}
      const targetPlan = String(body.plan || '')
        .trim()
        .toLowerCase()
      const targetCycle = String(body.cycle || '')
        .trim()
        .toLowerCase()

      // Preços canônicos do checkout (src/pages/Subscription.tsx) — INLINE no
      // callback (o JSVM do PocketBase não expõe consts de topo em routerAdd)
      const planPrices = new Map()
      planPrices.set('pro', { monthly: 69.9, yearly: 578.76 })
      planPrices.set('max', { monthly: 129.9, yearly: 1075.56 })
      if (!planPrices.has(targetPlan)) {
        return e.json(400, { error: 'Plano inválido. Opções: pro, max.' })
      }
      if (targetCycle !== 'monthly' && targetCycle !== 'yearly') {
        return e.json(400, { error: 'Ciclo inválido. Opções: monthly, yearly.' })
      }

      const currentPlan = user.getString('plan') || 'free'
      const currentCycle = user.getString('plan_cycle') || 'monthly'
      if (currentPlan === targetPlan && currentCycle === targetCycle) {
        return e.json(400, { error: 'Você já está neste plano e ciclo.' })
      }

      const apiKey = ($os.getenv('ASAAS_API_KEY') || '').trim()
      if (!apiKey) {
        return e.json(400, {
          error:
            'Mudança de plano indisponível: a chave ASAAS_API_KEY não está configurada nos segredos do Skip Cloud.',
        })
      }

      const customerId = String(user.getString('asaas_customer_id') || '')
      if (!customerId) {
        return e.json(400, {
          error: 'Nenhuma assinatura Asaas vinculada a esta conta para atualizar.',
        })
      }

      const asaasEnv = ($os.getenv('ASAAS_ENV') || '').trim().toLowerCase()
      const isLive =
        asaasEnv === 'production' ||
        asaasEnv === 'prd' ||
        asaasEnv === 'live' ||
        apiKey.startsWith('$aact_prod_')
      const asaasBaseUrl = isLive ? 'https://api.asaas.com/v3' : 'https://sandbox.asaas.com/api/v3'

      // 1) Busca a assinatura ATIVA na Asaas pelo customer do usuário logado
      let listRes = null
      try {
        listRes = $http.send({
          url:
            asaasBaseUrl +
            '/subscriptions?customer=' +
            encodeURIComponent(customerId) +
            '&limit=10',
          method: 'GET',
          headers: { access_token: apiKey },
          timeout: 20,
        })
      } catch (listErr) {
        console.log('[Asaas PlanChange] Falha na chamada GET subscriptions:', listErr)
        return e.json(502, { error: 'Falha na comunicação com o gateway Asaas. Plano mantido.' })
      }
      if (listRes.statusCode < 200 || listRes.statusCode >= 300) {
        console.log('[Asaas PlanChange] Asaas não listou assinaturas:', listRes.raw)
        return e.json(502, { error: 'A Asaas não retornou as assinaturas. Plano mantido.' })
      }

      let activeSub = null
      try {
        const parsed = JSON.parse(listRes.raw)
        const items = (parsed && parsed.data) || []
        for (let i = 0; i < items.length; i++) {
          if (String(items[i].status || '').toUpperCase() === 'ACTIVE') {
            activeSub = items[i]
            break
          }
        }
      } catch (parseErr) {
        console.log('[Asaas PlanChange] Resposta inválida da Asaas:', parseErr)
        return e.json(502, { error: 'Resposta inválida do gateway Asaas. Plano mantido.' })
      }

      if (!activeSub || !activeSub.id) {
        return e.json(400, {
          error: 'Nenhuma assinatura ativa encontrada na Asaas para atualizar.',
        })
      }

      // 2) Atualiza valor/ciclo na Asaas (só para a assinatura do próprio user)
      const cyclePrices = planPrices.get(targetPlan) || { monthly: 0, yearly: 0 }
      const newValue = targetCycle === 'yearly' ? cyclePrices.yearly : cyclePrices.monthly
      const asaasCycle = targetCycle === 'yearly' ? 'YEARLY' : 'MONTHLY'
      let updRes = null
      try {
        updRes = $http.send({
          url: asaasBaseUrl + '/subscriptions/' + activeSub.id,
          method: 'PUT',
          headers: {
            access_token: apiKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ value: newValue, cycle: asaasCycle }),
          timeout: 20,
        })
      } catch (updErr) {
        console.log('[Asaas PlanChange] Falha na chamada PUT subscription:', updErr)
        return e.json(502, { error: 'Falha na comunicação com o gateway Asaas. Plano mantido.' })
      }
      if (updRes.statusCode < 200 || updRes.statusCode >= 300) {
        console.log('[Asaas PlanChange] Asaas recusou a mudança de plano:', updRes.raw)
        return e.json(502, {
          error: 'A Asaas recusou a mudança de plano. Assinatura mantida como está.',
        })
      }

      // 3) A Asaas confirmou: reflete o plano localmente
      user.set('plan', targetPlan)
      user.set('plan_cycle', targetCycle)
      user.set('subscription_cancelled', false)
      e.app.save(user)

      const isUpgrade =
        currentPlan === 'free' ||
        (currentPlan === 'pro' && targetPlan === 'max') ||
        (currentCycle === 'monthly' && targetCycle === 'yearly')

      console.log(
        '[Asaas PlanChange] Usuário',
        user.id,
        currentPlan + '/' + currentCycle,
        '->',
        targetPlan + '/' + targetCycle,
        '(upgrade=' + isUpgrade + ')',
      )
      return e.json(200, {
        subscription: {
          plan: targetPlan,
          planCycle: targetCycle,
          planTitle: targetPlan,
          status: 'active',
          isActive: true,
          cancelled: false,
          renewsAt: String((updRes.json && updRes.json.nextDueDate) || activeSub.nextDueDate || ''),
          lastPaidAt: '',
          lastAmount: newValue,
          billingType: activeSub.billingType || '',
          asaasInvoiceUrl: '',
          extraCredits: user.getInt('extra_credits') || 0,
          planCredits: user.getInt('plan_credits') || 0,
          upgrade: isUpgrade,
        },
      })
    } catch (err) {
      console.log('[Asaas PlanChange] Erro:', err)
      return e.json(500, { error: 'Falha ao atualizar o plano' })
    }
  },
  $apis.requireAuth(),
)

/**
 * GET /backend/v1/asaas/admin-users — busca de usuários por nome/e-mail
 * (SOMENTE admin). Query: ?q=texto&limit=5 (limite 1..10). Segue o padrão
 * permitido: findRecordsByFilter com filtro string literal, sort literal,
 * limit pequeno literal e params objeto literal na chamada.
 */
routerAdd(
  'GET',
  '/backend/v1/asaas/admin-users',
  (e) => {
    const authRecord = e.auth
    if (!authRecord) {
      return e.json(401, { error: 'Não autorizado' })
    }

    const isAdmin =
      authRecord.getString('role') === 'admin' ||
      String(authRecord.getString('email') || '') === 'midiaviva@bestcontent.ai'
    if (!isAdmin) {
      return e.json(403, { error: 'Acesso restrito a administradores' })
    }

    try {
      const q = e.requestInfo().query || {}
      const term = String(q.q || '').trim()
      if (!term) {
        return e.json(200, { users: [] })
      }
      const limit = Math.min(10, Math.max(1, parseInt(String(q.limit || '5'), 10) || 5))
      const safeTerm = term.replace(/["\\]/g, ' ').trim().slice(0, 120)
      if (!safeTerm) {
        return e.json(200, { users: [] })
      }

      const params = { param: safeTerm }
      const byEmail = e.app.findRecordsByFilter(
        'users',
        'email ~ {:param} || name ~ {:param}',
        '-created',
        limit,
        0,
        params,
      )

      const usersMap = new Map()
      for (let i = 0; i < byEmail.length; i++) {
        usersMap.set(byEmail[i].id, {
          id: byEmail[i].id,
          name: byEmail[i].getString('name'),
          email: byEmail[i].getString('email'),
          plan: byEmail[i].getString('plan'),
          role: byEmail[i].getString('role'),
        })
      }

      return e.json(200, { users: Array.from(usersMap.values()) })
    } catch (err) {
      console.log('[Asaas AdminUsers] Erro:', err)
      return e.json(500, { error: 'Falha na busca de usuários' })
    }
  },
  $apis.requireAuth(),
)

/**
 * POST /backend/v1/asaas/refund — reembolso de pagamento confirmado
 * (SOMENTE admin). Chama a API da Asaas primeiro; só marca o status local
 * quando a Asaas confirma (fail-closed, padrão do cancelamento).
 */
routerAdd(
  'POST',
  '/backend/v1/asaas/refund',
  (e) => {
    const authRecord = e.auth
    if (!authRecord) {
      return e.json(401, { error: 'Não autorizado' })
    }

    // Checagem de role admin OBRIGATÓRIA server-side (mesmo padrão de admin-summary)
    const isAdmin =
      authRecord.getString('role') === 'admin' ||
      String(authRecord.getString('email') || '') === 'midiaviva@bestcontent.ai'
    if (!isAdmin) {
      return e.json(403, { error: 'Acesso restrito a administradores' })
    }

    const body = e.requestInfo().body || {}
    const paymentId = String(body.paymentId || '').trim()
    if (!paymentId) {
      return e.json(400, { error: 'paymentId é obrigatório' })
    }

    // Segredo da Asaas: se ausente, resposta clara — sem valor no código
    const apiKey = ($os.getenv('ASAAS_API_KEY') || '').trim()
    if (!apiKey) {
      return e.json(400, {
        error:
          'Reembolso indisponível: a chave ASAAS_API_KEY não está configurada nos segredos do Skip Cloud.',
      })
    }

    const asaasEnv = ($os.getenv('ASAAS_ENV') || '').trim().toLowerCase()
    const isLive =
      asaasEnv === 'production' ||
      asaasEnv === 'prd' ||
      asaasEnv === 'live' ||
      apiKey.startsWith('$aact_prod_')
    const asaasBaseUrl = isLive ? 'https://api.asaas.com/v3' : 'https://sandbox.asaas.com/api/v3'

    try {
      const paymentsCol = e.app.findCollectionByNameOrId('payments')
      const pay = e.app.findRecordById(paymentsCol.id, paymentId)

      const status = pay.getString('status')
      const asaasId = pay.getString('asaas_payment_id')
      if (!asaasId) {
        return e.json(400, {
          error: 'Pagamento sem identificador Asaas (cobrança local/simulada) — não reembolsável.',
        })
      }
      if (status !== 'paid' && status !== 'confirmed') {
        return e.json(400, {
          error:
            'Somente pagamentos confirmados podem ser reembolsados (status atual: ' + status + ').',
        })
      }

      // Chama a API da Asaas para criar o reembolso
      let refundRes
      try {
        refundRes = $http.send({
          url: asaasBaseUrl + '/payments/' + asaasId + '/refund',
          method: 'POST',
          headers: {
            access_token: apiKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ value: pay.getFloat('amount') }),
          timeout: 20,
        })
      } catch (httpErr) {
        console.log('[Asaas Refund] Falha na chamada HTTP:', httpErr)
        return e.json(502, { error: 'Falha na comunicação com o gateway Asaas. Status mantido.' })
      }

      if (refundRes.statusCode < 200 || refundRes.statusCode >= 300) {
        console.log('[Asaas Refund] Asaas recusou o reembolso:', refundRes.raw)
        // Não muda o status quando a Asaas não confirma
        return e.json(502, {
          error: 'A Asaas recusou o reembolso. Status do pagamento mantido em ' + status + '.',
        })
      }

      // Asaas confirmou: marca como refundado localmente (o webhook também
      // trata PAYMENT_REFUNDED, e este set é idempotente com ele)
      pay.set('status', 'refunded')
      e.app.save(pay)

      console.log('[Asaas Refund] Pagamento', asaasId, 'reembolsado por admin')
      return e.json(200, {
        success: true,
        paymentId: pay.id,
        status: 'refunded',
      })
    } catch (err) {
      console.log('[Asaas Refund] Erro:', err)
      return e.json(500, { error: 'Falha ao processar reembolso' })
    }
  },
  $apis.requireAuth(),
)

/**
 * GET /backend/v1/asaas/admin-summary — dashboard consolidado (SÓ admin).
 * Totais globais (receita, por status, por plano), usuários pagantes e lista
 * dos últimos pagamentos. `?status=` filtra apenas a lista, não os totais.
 * `?from=YYYY-MM-DD&to=YYYY-MM-DD` filtra também a lista por período.
 */
routerAdd(
  'GET',
  '/backend/v1/asaas/admin-summary',
  (e) => {
    const authRecord = e.auth
    if (!authRecord) {
      return e.json(401, { error: 'Não autorizado' })
    }

    const isAdmin =
      authRecord.getString('role') === 'admin' ||
      String(authRecord.getString('email') || '') === 'midiaviva@bestcontent.ai'
    if (!isAdmin) {
      return e.json(403, { error: 'Acesso restrito a administradores' })
    }

    try {
      const q = e.requestInfo().query || {}
      const statusFilter = String(q.status || '').trim()
      const perPage = Math.min(100, Math.max(1, parseInt(String(q.perPage || '50'), 10) || 50))

      // Totais: SEMPRE sobre todos os pagamentos
      const all = e.app.findRecordsByFilter('payments', '', '-created', 1000, 0)

      let revenue = 0
      let paidCount = 0
      let pendingCount = 0
      let overdueCount = 0
      let failedCount = 0
      let cancelledCount = 0
      let refundedCount = 0
      const byStatus = Object.create(null)
      const byPlan = Object.create(null)
      const payerIds = new Map()

      for (let i = 0; i < all.length; i++) {
        const r = all[i]
        const st = r.getString('status')
        byStatus[st] = (byStatus[st] || 0) + 1

        if (st === 'paid' || st === 'confirmed') {
          paidCount++
          revenue += r.getFloat('amount')
          if (r.getString('type') === 'plan') {
            const key = r.getString('item_title') || r.getString('item_id') || 'plano'
            byPlan[key] = (byPlan[key] || 0) + r.getFloat('amount')
          }
          payerIds.set(r.getString('user'), true)
        } else if (st === 'pending') {
          pendingCount++
        } else if (st === 'overdue') {
          overdueCount++
        } else if (st === 'failed') {
          failedCount++
        } else if (st === 'cancelled') {
          cancelledCount++
        } else if (st === 'refunded') {
          refundedCount++
        }
      }

      // Lista paginada (com filtro opcional de status e período)
      let listFilter = ''
      const fromDate = String(q.from || '').trim()
      const toDate = String(q.to || '').trim()
      if (/^\d{4}-\d{2}-\d{2}$/.test(fromDate)) {
        listFilter += 'created >= "' + fromDate + ' 00:00:00"'
      }
      if (/^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
        if (listFilter) listFilter += ' && '
        listFilter += 'created <= "' + toDate + ' 23:59:59"'
      }
      if (statusFilter && statusFilter !== 'all') {
        if (listFilter) listFilter += ' && '
        listFilter = listFilter + 'status = "' + statusFilter.replace(/[^a-z_]/g, '') + '"'
      }
      const records = e.app.findRecordsByFilter('payments', listFilter, '-created', perPage, 0)

      // Resolve usuários da lista (new Map() — lookup por variável em {} é
      // recusado pelo guard de deploy)
      const usersMap = new Map()
      const ids = []
      for (let i = 0; i < records.length; i++) {
        const uid = records[i].getString('user')
        if (uid && !usersMap.has(uid)) {
          usersMap.set(uid, null)
          ids.push(uid)
        }
      }
      if (ids.length > 0) {
        try {
          const orFilter = ids.map((id) => 'id = "' + id + '"').join(' || ')
          const users = e.app.findRecordsByFilter('users', orFilter, '', 100, 0)
          for (let j = 0; j < users.length; j++) {
            usersMap.set(users[j].id, {
              id: users[j].id,
              name: users[j].getString('name'),
              email: users[j].getString('email'),
              plan: users[j].getString('plan'),
            })
          }
        } catch (uErr) {
          console.log('[Asaas AdminSummary] Erro ao resolver usuários:', uErr)
        }
      }

      const items = records.map((r) => ({
        id: r.id,
        type: r.getString('type'),
        itemId: r.getString('item_id'),
        itemTitle: r.getString('item_title'),
        amount: r.getFloat('amount'),
        billingType: r.getString('billing_type'),
        status: r.getString('status'),
        asaasPaymentId: r.getString('asaas_payment_id'),
        asaasInvoiceUrl: r.getString('asaas_invoice_url'),
        bankSlipUrl: r.getString('bank_slip_url'),
        creditsAmount: r.getInt('credits_amount'),
        paidAt: r.getString('paid_at'),
        created: r.getString('created'),
        user: usersMap.get(r.getString('user')) || null,
      }))

      const payingUsers = payerIds.size

      return e.json(200, {
        totals: {
          revenue: Math.round(revenue * 100) / 100,
          paidCount: paidCount,
          pendingCount: pendingCount,
          overdueCount: overdueCount,
          failedCount: failedCount + cancelledCount,
          refundedCount: refundedCount,
          byStatus: byStatus,
          byPlan: byPlan,
        },
        payingUsers: payingUsers,
        payments: items,
        page: 1,
        perPage: perPage,
      })
    } catch (err) {
      console.log('[Asaas AdminSummary] Erro:', err)
      return e.json(500, { error: 'Falha ao consolidar pagamentos' })
    }
  },
  $apis.requireAuth(),
)

/**
 * GET /backend/v1/asaas/admin-analytics — analytics de pagamentos (SÓ admin).
 * Agregações sobre a coleção payments (máx. 5000 registros, findRecordsByFilter):
 * - receita por mês (últimos 12 meses, pagos/confirmados)
 * - distribuição por status no período
 * - ticket médio, taxa de falha e comparativo com o período anterior
 * Query: ?months=12
 */
routerAdd(
  'GET',
  '/backend/v1/asaas/admin-analytics',
  (e) => {
    const authRecord = e.auth
    if (!authRecord) {
      return e.json(401, { error: 'Não autorizado' })
    }

    const isAdmin =
      authRecord.getString('role') === 'admin' ||
      String(authRecord.getString('email') || '') === 'midiaviva@bestcontent.ai'
    if (!isAdmin) {
      return e.json(403, { error: 'Acesso restrito a administradores' })
    }

    try {
      const q = e.requestInfo().query || {}
      const months = Math.min(24, Math.max(3, parseInt(String(q.months || '12'), 10) || 12))

      // Filtro de período opcional (?from=YYYY-MM-DD&to=YYYY-MM-DD): quando
      // aplicado, receita/ticket/falha/LTV e o comparativo refletem SOMENTE a
      // janela pedida (e a janela imediatamente anterior, de mesmo tamanho).
      // MRR/churn seguem globais (são estado atual, não histórico).
      const fromDate = String(q.from || '').trim()
      const toDate = String(q.to || '').trim()
      const hasPeriod =
        /^\d{4}-\d{2}-\d{2}$/.test(fromDate) &&
        /^\d{4}-\d{2}-\d{2}$/.test(toDate) &&
        fromDate <= toDate
      let prevFromDate = ''
      let prevToDate = ''
      if (hasPeriod) {
        const fMs = new Date(fromDate + 'T00:00:00Z').getTime()
        const tMs = new Date(toDate + 'T00:00:00Z').getTime()
        const lenMs = Math.max(86400000, tMs - fMs)
        prevToDate = new Date(fMs - 86400000).toISOString().slice(0, 10)
        prevFromDate = new Date(fMs - 86400000 - lenMs).toISOString().slice(0, 10)
      }

      const all = e.app.findRecordsByFilter('payments', '', '-created', 5000, 0)

      // Chaves dos últimos N meses + janela anterior (comparativo)
      const now = new Date()
      const monthKeys = []
      for (let i = months - 1; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
        monthKeys.push(d.toISOString().slice(0, 7))
      }
      const currentStart = new Date(now.getFullYear(), now.getMonth() - (months - 1), 1)
      const prevStart = new Date(currentStart)
      prevStart.setMonth(prevStart.getMonth() - months)

      const monthlyRevenue = new Map()
      const monthlyCounts = new Map()
      for (let i = 0; i < monthKeys.length; i++) {
        monthlyRevenue.set(monthKeys[i], 0)
        monthlyCounts.set(monthKeys[i], 0)
      }

      let curRevenue = 0
      let curCount = 0
      let prevRevenue = 0
      let prevCount = 0
      let paidTotal = 0
      let failedTotal = 0
      let overallTotal = 0
      let curFailures = 0
      let prevFailures = 0
      const byStatus = Object.create(null)

      for (let i = 0; i < all.length; i++) {
        const r = all[i]
        const created = r.getString('created') || ''
        const period = created.slice(0, 7)
        const amount = r.getFloat('amount') || 0
        const st = r.getString('status')
        const isPaid = st === 'paid' || st === 'confirmed'
        overallTotal++
        byStatus[st] = (byStatus[st] || 0) + 1

        if (isPaid) {
          paidTotal++
          if (monthlyRevenue.has(period)) {
            monthlyRevenue.set(period, (monthlyRevenue.get(period) || 0) + amount)
            monthlyCounts.set(period, (monthlyCounts.get(period) || 0) + 1)
          }
          if (created >= currentStart.toISOString().slice(0, 10)) {
            curRevenue += amount
            curCount++
          } else if (created >= prevStart.toISOString().slice(0, 10)) {
            prevRevenue += amount
            prevCount++
          }
        } else if (st === 'failed' || st === 'overdue') {
          failedTotal++
          if (created >= currentStart.toISOString().slice(0, 10)) {
            curFailures++
          }
          if (
            created >= prevStart.toISOString().slice(0, 10) &&
            created < currentStart.toISOString().slice(0, 10)
          ) {
            prevFailures++
          }
        }
      }

      // Taxa de falha por janela: falhas / (pagos + falhas)
      const curDenom = curCount + curFailures
      const prevDenom = prevCount + prevFailures
      const failureRate = curDenom > 0 ? Math.round((curFailures / curDenom) * 1000) / 10 : 0
      const prevFailureRate = prevDenom > 0 ? Math.round((prevFailures / prevDenom) * 1000) / 10 : 0
      const avgTicket = curCount > 0 ? Math.round((curRevenue / curCount) * 100) / 100 : 0
      const prevAvgTicket = prevCount > 0 ? Math.round((prevRevenue / prevCount) * 100) / 100 : 0

      // MRR e churn (assinaturas): users com plan != free. MRR = soma do valor
      // mensal equivalente (anual/12). Churn = canceladas / (ativas+canceladas).
      let mrrTotal = 0
      let activeSubs = 0
      let cancelledSubs = 0
      const mrrByPlan = Object.create(null)
      try {
        const subscribers = e.app.findRecordsByFilter(
          'users',
          'plan != "" && plan != "free"',
          '',
          1000,
          0,
        )
        // Preços canônicos do checkout — INLINE (JSVM não vê símbolos de topo)
        const subPrices = new Map()
        subPrices.set('pro', { monthly: 69.9, yearly: 578.76 })
        subPrices.set('max', { monthly: 129.9, yearly: 1075.56 })
        // Planos gerenciados no admin sobrescrevem os preços canônicos (fallback
        // acima mantém MRR correto se a coleção estiver vazia).
        try {
          const planRows = e.app.findRecordsByFilter(
            'asaas_plans',
            'is_active = true',
            'sort_order',
            50,
            0,
          )
          for (let pIdx = 0; pIdx < planRows.length; pIdx++) {
            const pr = planRows[pIdx]
            const slug = String(pr.getString('slug') || '').toLowerCase()
            if (slug) {
              subPrices.set(slug, {
                monthly: (pr.getInt('monthly_price_cents') || 0) / 100,
                yearly: (pr.getInt('annual_price_cents') || 0) / 100,
              })
            }
          }
        } catch (_) {
          // coleção ausente (migration 0181 não aplicada): mantém o fallback
        }
        for (let s = 0; s < subscribers.length; s++) {
          const u = subscribers[s]
          const p = String(u.getString('plan') || '').toLowerCase()
          // plan_cycle no DB é 'monthly' | 'annual' (enum real da coleção users)
          const cyc =
            String(u.getString('plan_cycle') || 'monthly') === 'annual' ? 'yearly' : 'monthly'
          const priceRow = subPrices.get(p) || { monthly: 0, yearly: 0 }
          const monthlyEquiv = cyc === 'yearly' ? priceRow.yearly / 12 : priceRow.monthly
          const isCancelled = u.getBool('subscription_cancelled')
          if (isCancelled) {
            cancelledSubs++
          } else {
            activeSubs++
            mrrTotal += monthlyEquiv
            mrrByPlan[p] = (mrrByPlan[p] || 0) + Math.round(monthlyEquiv * 100) / 100
          }
        }
      } catch (subErr) {
        console.log('[Asaas AdminAnalytics] Erro ao calcular MRR/churn:', subErr)
      }
      const churnBase = activeSubs + cancelledSubs
      const churnRate = churnBase > 0 ? Math.round((cancelledSubs / churnBase) * 1000) / 10 : 0

      // Agregados do período pedido (e da janela anterior de mesmo tamanho) +
      // LTV: receita paga dividida pelos clientes pagantes distintos.
      let perRevenue = 0
      let perCount = 0
      let perFailures = 0
      let prevPerRevenue = 0
      let prevPerCount = 0
      let prevPerFailures = 0
      let ltvRevenue = 0
      const ltvPayers = new Map()
      for (let i = 0; i < all.length; i++) {
        const r = all[i]
        const d10 = String(r.getString('created') || '').slice(0, 10)
        const amount = r.getFloat('amount') || 0
        const st = r.getString('status')
        const isPaid = st === 'paid' || st === 'confirmed'
        if (!hasPeriod) {
          // LTV global: todo pagamento confirmado de toda a história
          if (isPaid) {
            ltvRevenue += amount
            ltvPayers.set(r.getString('user'), true)
          }
          continue
        }
        if (d10 >= fromDate && d10 <= toDate) {
          if (isPaid) {
            perRevenue += amount
            perCount++
            ltvRevenue += amount
            ltvPayers.set(r.getString('user'), true)
          } else if (st === 'failed' || st === 'overdue') {
            perFailures++
          }
        } else if (d10 >= prevFromDate && d10 <= prevToDate) {
          if (isPaid) {
            prevPerRevenue += amount
            prevPerCount++
          } else if (st === 'failed' || st === 'overdue') {
            prevPerFailures++
          }
        }
      }
      const kpiRevenue = hasPeriod ? perRevenue : curRevenue
      const kpiCount = hasPeriod ? perCount : curCount
      const kpiFailures = hasPeriod ? perFailures : curFailures
      const kpiPrevRevenue = hasPeriod ? prevPerRevenue : prevRevenue
      const kpiPrevCount = hasPeriod ? prevPerCount : prevCount
      const kpiPrevFailures = hasPeriod ? prevPerFailures : prevFailures
      const kpiDenom = kpiCount + kpiFailures
      const kpiFailureRate = kpiDenom > 0 ? Math.round((kpiFailures / kpiDenom) * 1000) / 10 : 0
      const kpiAvgTicket = kpiCount > 0 ? Math.round((kpiRevenue / kpiCount) * 100) / 100 : 0
      const kpiPrevDenom = kpiPrevCount + kpiPrevFailures
      const kpiPrevFailureRate =
        kpiPrevDenom > 0 ? Math.round((kpiPrevFailures / kpiPrevDenom) * 1000) / 10 : 0
      const kpiPrevAvgTicket =
        kpiPrevCount > 0 ? Math.round((kpiPrevRevenue / kpiPrevCount) * 100) / 100 : 0
      const ltvPayerCount = ltvPayers.size
      const ltvValue = ltvPayerCount > 0 ? Math.round((ltvRevenue / ltvPayerCount) * 100) / 100 : 0

      return e.json(200, {
        mrr: {
          total: Math.round(mrrTotal * 100) / 100,
          activeSubscriptions: activeSubs,
          byPlan: mrrByPlan,
        },
        churn: {
          activeSubscriptions: activeSubs,
          cancelledSubscriptions: cancelledSubs,
          churnRate: churnRate,
        },
        months: months,
        monthlyRevenue: monthKeys.map((k) => ({
          month: k,
          revenue: Math.round((monthlyRevenue.get(k) || 0) * 100) / 100,
          count: monthlyCounts.get(k) || 0,
        })),
        byStatus: byStatus,
        current: {
          revenue: Math.round(kpiRevenue * 100) / 100,
          paidCount: kpiCount,
          avgTicket: kpiAvgTicket,
          failureRate: kpiFailureRate,
        },
        previous: {
          revenue: Math.round(kpiPrevRevenue * 100) / 100,
          paidCount: kpiPrevCount,
          avgTicket: kpiPrevAvgTicket,
          failureRate: kpiPrevFailureRate,
        },
        ltv: {
          value: ltvValue,
          totalRevenue: Math.round(ltvRevenue * 100) / 100,
          payingCustomers: ltvPayerCount,
        },
        period: {
          from: hasPeriod ? fromDate : '',
          to: hasPeriod ? toDate : '',
          applied: hasPeriod,
        },
      })
    } catch (err) {
      console.log('[Asaas AdminAnalytics] Erro:', err)
      return e.json(500, { error: 'Falha ao calcular analytics' })
    }
  },
  $apis.requireAuth(),
)

/**
 * GET /backend/v1/asaas/plans — lista de planos para o CHECKOUT e o seletor
 * "Mudar de plano". Público (não exige login) e tolerante: se a coleção
 * asaas_plans estiver vazia ou ausente, devolve os preços canônicos Pro/Max
 * (fallback) para não quebrar assinaturas existentes.
 */
routerAdd('GET', '/backend/v1/asaas/plans', (e) => {
  const fallbackPlans = [
    {
      slug: 'pro',
      name: 'Pro',
      description: 'Para criadores que produzem conteúdo com constância.',
      monthlyPriceCents: 6990,
      annualPriceCents: 57876,
      credits: 200,
      features: [
        'Geração ilimitada de posts com IA',
        'Calendário editorial e fila de publicação',
        'Kit de marca completo',
      ],
      isActive: true,
      sortOrder: 1,
      source: 'fallback',
    },
    {
      slug: 'max',
      name: 'Max',
      description: 'Para agências e times que operam vários clientes.',
      monthlyPriceCents: 12990,
      annualPriceCents: 107556,
      credits: 600,
      features: [
        'Tudo do Pro',
        'Portal de cliente com domínio próprio',
        'Relatórios avançados e exportação em PDF',
      ],
      isActive: true,
      sortOrder: 2,
      source: 'fallback',
    },
  ]

  try {
    const rows = e.app.findRecordsByFilter('asaas_plans', 'is_active = true', 'sort_order', 50, 0)
    const plans = []
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i]
      let features = []
      try {
        const parsed = JSON.parse(r.getString('features') || '[]')
        if (Array.isArray(parsed)) features = parsed.map(String)
      } catch (_) {}
      plans.push({
        id: r.id,
        slug: String(r.getString('slug') || '').toLowerCase(),
        name: r.getString('name'),
        description: r.getString('description'),
        monthlyPriceCents: r.getInt('monthly_price_cents') || 0,
        annualPriceCents: r.getInt('annual_price_cents') || 0,
        credits: r.getInt('credits') || 0,
        features: features,
        isActive: r.getBool('is_active'),
        sortOrder: r.getInt('sort_order') || 0,
        source: 'admin',
      })
    }
    if (plans.length === 0) {
      return e.json(200, { plans: fallbackPlans, source: 'fallback' })
    }
    return e.json(200, { plans: plans, source: 'admin' })
  } catch (err) {
    // Coleção ausente (migration 0181 não aplicada) → fallback canônico
    return e.json(200, { plans: fallbackPlans, source: 'fallback' })
  }
})

/**
 * ROTAS ADMIN DE GESTÃO DE PLANOS (SÓ admin — checado NO SERVIDOR):
 * - POST   /backend/v1/asaas/admin/plans         cria plano
 * - PUT    /backend/v1/asaas/admin/plans/{id}    edita plano
 * - DELETE /backend/v1/asaas/admin/plans/{id}    remove plano
 * Lógica 100% INLINE em cada callback (JSVM não enxerga o topo do arquivo).
 * Gestão de planos é dado local (não toca na Asaas) — o fail-closed da chave
 * fica nas rotas de cobrança.
 */
/**
 * GET /backend/v1/asaas/admin/plans — lista TODOS os planos (inclusive
 * inativos) para o CRUD admin (SÓ admin — checado NO SERVIDOR).
 * Lógica 100% INLINE (JSVM não enxerga o topo do arquivo).
 */
routerAdd(
  'GET',
  '/backend/v1/asaas/admin/plans',
  (e) => {
    const authRecord = e.auth
    if (!authRecord) {
      return e.json(401, { error: 'Não autorizado' })
    }
    const isAdmin =
      authRecord.getString('role') === 'admin' ||
      String(authRecord.getString('email') || '') === 'midiaviva@bestcontent.ai'
    if (!isAdmin) {
      return e.json(403, { error: 'Acesso restrito a administradores' })
    }

    try {
      const rows = e.app.findRecordsByFilter('asaas_plans', '', 'sort_order', 200, 0)
      const plans = []
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i]
        let features = []
        try {
          const parsed = JSON.parse(r.getString('features') || '[]')
          if (Array.isArray(parsed)) features = parsed.map(String)
        } catch (_) {}
        plans.push({
          id: r.id,
          slug: String(r.getString('slug') || '').toLowerCase(),
          name: r.getString('name'),
          description: r.getString('description'),
          monthlyPriceCents: r.getInt('monthly_price_cents') || 0,
          annualPriceCents: r.getInt('annual_price_cents') || 0,
          credits: r.getInt('credits') || 0,
          features: features,
          isActive: r.getBool('is_active'),
          sortOrder: r.getInt('sort_order') || 0,
          source: 'admin',
        })
      }
      return e.json(200, { plans: plans, source: 'admin' })
    } catch (err) {
      console.log('[Asaas AdminPlans] Erro ao listar:', err)
      return e.json(500, { error: 'Falha ao listar os planos (migration 0181 aplicada?)' })
    }
  },
  $apis.requireAuth(),
)

routerAdd(
  'POST',
  '/backend/v1/asaas/admin/plans',
  (e) => {
    const authRecord = e.auth
    if (!authRecord) {
      return e.json(401, { error: 'Não autorizado' })
    }
    const isAdmin =
      authRecord.getString('role') === 'admin' ||
      String(authRecord.getString('email') || '') === 'midiaviva@bestcontent.ai'
    if (!isAdmin) {
      return e.json(403, { error: 'Acesso restrito a administradores' })
    }

    try {
      const plansCol = e.app.findCollectionByNameOrId('asaas_plans')
      const body = e.requestInfo().body || {}
      // Campos copiados por LISTA ESCRITA de nomes (regra da casa)
      const slug = String(body.slug || '')
        .toLowerCase()
        .replace(/[^a-z0-9-]/g, '')
      const name = String(body.name || '').trim()
      const description = String(body.description || '').trim()
      const monthlyPriceCents = Math.max(0, Math.round(Number(body.monthlyPriceCents || 0)))
      const annualPriceCents = Math.max(0, Math.round(Number(body.annualPriceCents || 0)))
      const credits = Math.max(0, Math.round(Number(body.credits || 0)))
      const isActive = body.isActive !== false
      const sortOrder = Math.max(0, Math.round(Number(body.sortOrder || 0)))
      let features = []
      if (Array.isArray(body.features)) {
        features = body.features.map(String).filter(function (f) {
          return f.trim().length > 0
        })
      }

      if (!slug || !name) {
        return e.json(400, { error: 'Slug e nome do plano são obrigatórios.' })
      }
      if (monthlyPriceCents <= 0 && annualPriceCents <= 0) {
        return e.json(400, { error: 'Informe pelo menos um preço (mensal ou anual).' })
      }

      let dup = null
      try {
        dup = e.app.findFirstRecordByFilter('asaas_plans', 'slug = "' + slug + '"')
      } catch (_) {
        dup = null
      }
      if (dup) {
        return e.json(409, { error: 'Já existe um plano com esse slug: ' + slug })
      }

      const rec = new Record(plansCol)
      rec.set('user', authRecord.id) // todo record da casa exige user
      rec.set('slug', slug)
      rec.set('name', name)
      rec.set('description', description)
      rec.set('monthly_price_cents', monthlyPriceCents)
      rec.set('annual_price_cents', annualPriceCents)
      rec.set('credits', credits)
      rec.set('features', JSON.stringify(features))
      rec.set('is_active', isActive)
      rec.set('sort_order', sortOrder)
      e.app.save(rec)

      return e.json(200, {
        success: true,
        plan: {
          id: rec.id,
          slug: slug,
          name: name,
          description: description,
          monthlyPriceCents: monthlyPriceCents,
          annualPriceCents: annualPriceCents,
          credits: credits,
          features: features,
          isActive: isActive,
          sortOrder: sortOrder,
          source: 'admin',
        },
      })
    } catch (err) {
      console.log('[Asaas AdminPlans] Erro:', err)
      return e.json(500, { error: 'Falha ao criar o plano (migration 0181 aplicada?)' })
    }
  },
  $apis.requireAuth(),
)

routerAdd(
  'PUT',
  '/backend/v1/asaas/admin/plans/{id}',
  (e) => {
    const authRecord = e.auth
    if (!authRecord) {
      return e.json(401, { error: 'Não autorizado' })
    }
    const isAdmin =
      authRecord.getString('role') === 'admin' ||
      String(authRecord.getString('email') || '') === 'midiaviva@bestcontent.ai'
    if (!isAdmin) {
      return e.json(403, { error: 'Acesso restrito a administradores' })
    }

    try {
      const planId = e.request.pathValue('id')
      const plansCol = e.app.findCollectionByNameOrId('asaas_plans')
      const rec = e.app.findRecordById(plansCol.id, planId)
      const body = e.requestInfo().body || {}
      // Campos copiados por LISTA ESCRITA de nomes (regra da casa)
      const slug = String(body.slug || '')
        .toLowerCase()
        .replace(/[^a-z0-9-]/g, '')
      const name = String(body.name || '').trim()
      const description = String(body.description || '').trim()
      const monthlyPriceCents = Math.max(0, Math.round(Number(body.monthlyPriceCents || 0)))
      const annualPriceCents = Math.max(0, Math.round(Number(body.annualPriceCents || 0)))
      // credits não vem do painel: preserva o valor atual quando ausente
      const credits =
        body.credits === undefined
          ? rec.getInt('credits') || 0
          : Math.max(0, Math.round(Number(body.credits || 0)))
      const isActive = body.isActive !== false
      const sortOrder = Math.max(0, Math.round(Number(body.sortOrder || 0)))
      let features = []
      if (Array.isArray(body.features)) {
        features = body.features.map(String).filter(function (f) {
          return f.trim().length > 0
        })
      }

      if (!slug || !name) {
        return e.json(400, { error: 'Slug e nome do plano são obrigatórios.' })
      }
      if (monthlyPriceCents <= 0 && annualPriceCents <= 0) {
        return e.json(400, { error: 'Informe pelo menos um preço (mensal ou anual).' })
      }

      // Slug único (exceto o próprio registro)
      let dup = null
      try {
        dup = e.app.findFirstRecordByFilter(
          'asaas_plans',
          'slug = "' + slug + '" && id != "' + planId + '"',
        )
      } catch (_) {
        dup = null
      }
      if (dup) {
        return e.json(409, { error: 'Já existe um plano com esse slug: ' + slug })
      }

      rec.set('slug', slug)
      rec.set('name', name)
      rec.set('description', description)
      rec.set('monthly_price_cents', monthlyPriceCents)
      rec.set('annual_price_cents', annualPriceCents)
      rec.set('credits', credits)
      rec.set('features', JSON.stringify(features))
      rec.set('is_active', isActive)
      rec.set('sort_order', sortOrder)
      e.app.save(rec)

      return e.json(200, {
        success: true,
        plan: {
          id: rec.id,
          slug: slug,
          name: name,
          description: description,
          monthlyPriceCents: monthlyPriceCents,
          annualPriceCents: annualPriceCents,
          credits: credits,
          features: features,
          isActive: isActive,
          sortOrder: sortOrder,
          source: 'admin',
        },
      })
    } catch (err) {
      console.log('[Asaas AdminPlans] Erro:', err)
      return e.json(500, { error: 'Falha ao salvar o plano' })
    }
  },
  $apis.requireAuth(),
)

routerAdd(
  'DELETE',
  '/backend/v1/asaas/admin/plans/{id}',
  (e) => {
    const authRecord = e.auth
    if (!authRecord) {
      return e.json(401, { error: 'Não autorizado' })
    }
    const isAdmin =
      authRecord.getString('role') === 'admin' ||
      String(authRecord.getString('email') || '') === 'midiaviva@bestcontent.ai'
    if (!isAdmin) {
      return e.json(403, { error: 'Acesso restrito a administradores' })
    }

    try {
      const planId = e.request.pathValue('id')
      const plansCol = e.app.findCollectionByNameOrId('asaas_plans')
      const rec = e.app.findRecordById(plansCol.id, planId)
      e.app.delete(rec)
      return e.json(200, { success: true, deleted: planId })
    } catch (err) {
      console.log('[Asaas AdminPlans] Erro ao remover:', err)
      return e.json(500, { error: 'Falha ao remover o plano' })
    }
  },
  $apis.requireAuth(),
)

/**
 * GET /backend/v1/asaas/admin/churn-report — relatório detalhado de churn
 * (SÓ admin). Lista assinaturas canceladas (subscription_cancelled=true) com
 * usuário, plano, valor mensal equivalente, data de início (último pagamento
 * de plano pago) e data do cancelamento. Query: ?from&to (YYYY-MM-DD, filtra
 * pela data de cancelamento) &limit.
 */
routerAdd(
  'GET',
  '/backend/v1/asaas/admin/churn-report',
  (e) => {
    const authRecord = e.auth
    if (!authRecord) {
      return e.json(401, { error: 'Não autorizado' })
    }
    const isAdmin =
      authRecord.getString('role') === 'admin' ||
      String(authRecord.getString('email') || '') === 'midiaviva@bestcontent.ai'
    if (!isAdmin) {
      return e.json(403, { error: 'Acesso restrito a administradores' })
    }

    try {
      const q = e.requestInfo().query || {}
      const fromDate = String(q.from || '').trim()
      const toDate = String(q.to || '').trim()
      const hasPeriod =
        /^\d{4}-\d{2}-\d{2}$/.test(fromDate) &&
        /^\d{4}-\d{2}-\d{2}$/.test(toDate) &&
        fromDate <= toDate
      const limit = Math.min(500, Math.max(10, parseInt(String(q.limit || '200'), 10) || 200))

      const cancelled = e.app.findRecordsByFilter(
        'users',
        'subscription_cancelled = true',
        '-updated',
        1000,
        0,
      )

      const subPrices = new Map()
      subPrices.set('pro', { monthly: 69.9, yearly: 578.76 })
      subPrices.set('max', { monthly: 129.9, yearly: 1075.56 })
      try {
        const planRows = e.app.findRecordsByFilter(
          'asaas_plans',
          'is_active = true',
          'sort_order',
          50,
          0,
        )
        for (let pIdx = 0; pIdx < planRows.length; pIdx++) {
          const pr = planRows[pIdx]
          const slug = String(pr.getString('slug') || '').toLowerCase()
          if (slug) {
            subPrices.set(slug, {
              monthly: (pr.getInt('monthly_price_cents') || 0) / 100,
              yearly: (pr.getInt('annual_price_cents') || 0) / 100,
            })
          }
        }
      } catch (_) {}

      const items = []
      let lostMrr = 0
      const byPlanCounts = Object.create(null)
      for (let i = 0; i < cancelled.length; i++) {
        const u = cancelled[i]
        const cancelledAt = String(u.getString('subscription_cancelled_at') || '')
        const c10 = cancelledAt ? cancelledAt.slice(0, 10) : ''
        if (hasPeriod && (!c10 || c10 < fromDate || c10 > toDate)) continue

        const plan = String(u.getString('plan') || '').toLowerCase() || 'free'
        const cyc =
          String(u.getString('plan_cycle') || 'monthly') === 'annual' ? 'yearly' : 'monthly'
        const priceRow = subPrices.get(plan) || { monthly: 0, yearly: 0 }
        const monthlyEquiv =
          Math.round((cyc === 'yearly' ? priceRow.yearly / 12 : priceRow.monthly) * 100) / 100

        // Início da assinatura: último pagamento de plano pago do usuário
        let startedAt = ''
        try {
          const paid = e.app.findRecordsByFilter(
            'payments',
            'user = "' + u.id + '" && type = "plan" && status = "paid"',
            '-paid_at',
            1,
            0,
          )
          if (paid.length > 0) startedAt = String(paid[0].getString('paid_at') || '')
        } catch (_) {}

        lostMrr += monthlyEquiv
        byPlanCounts[plan] = (byPlanCounts[plan] || 0) + 1

        items.push({
          userId: u.id,
          userName: u.getString('name'),
          userEmail: u.getString('email'),
          plan: plan,
          cycle: cyc,
          monthlyAmount: monthlyEquiv,
          startedAt: startedAt,
          cancelledAt: cancelledAt,
          // Motivo canônico: subscription_cancel_reason (0184); fallback para
          // cancel_reason (0183) de quem já tinha cancelado antes.
          cancelReason: String(
            u.getString('subscription_cancel_reason') || u.getString('cancel_reason') || '',
          ),
        })
      }

      return e.json(200, {
        items: items,
        summary: {
          cancelledCount: items.length,
          lostMrr: Math.round(lostMrr * 100) / 100,
          byPlan: byPlanCounts,
        },
        period: {
          from: hasPeriod ? fromDate : '',
          to: hasPeriod ? toDate : '',
          applied: hasPeriod,
        },
      })
    } catch (err) {
      console.log('[Asaas ChurnReport] Erro:', err)
      return e.json(500, { error: 'Falha ao gerar relatório de churn' })
    }
  },
  $apis.requireAuth(),
)

/**
 * CRON diário de aviso de renovação/cobrança por e-mail — 12h UTC.
 * Encontra assinaturas ativas cuja próxima renovação está a <= X dias
 * (padrão 3, configurável em RENEWAL_REMINDER_DAYS) e envia UM e-mail por
 * ciclo de renovação (anti-duplicidade em 2 camadas, mesmo padrão da fatura):
 *   1) flag payments.renewal_notified do último pagamento pago de plano
 *   2) coleção payment_renewal_notices com dedup_key ÚNICA
 *      user|asaas_payment_id|due_date
 * Lógica 100% INLINE no callback (JSVM não enxerga o topo do arquivo).
 */
cronAdd('renewalReminders', '0 12 * * *', (e) => {
  try {
    const daysAhead = Math.max(
      1,
      parseInt(($os.getenv('RENEWAL_REMINDER_DAYS') || '3').trim(), 10) || 3,
    )

    // Janela: assinaturas cujo último pagamento de plano pago vence/renova
    // nos próximos `daysAhead` dias (ou já venceu hoje).
    const today = new Date()
    const horizon = new Date(today.getTime() + daysAhead * 86400000)
    const todayD = today.toISOString().slice(0, 10)
    const horizonD = horizon.toISOString().slice(0, 10)

    const paidPlanPayments = e.app.findRecordsByFilter(
      'payments',
      'type = "plan" && status = "paid" && next_due_date != ""',
      'next_due_date',
      500,
      0,
    )

    let noticesColId = ''
    try {
      noticesColId = e.app.findCollectionByNameOrId('payment_renewal_notices').id
    } catch (_) {
      console.log('[Asaas RenewalCron] Coleção payment_renewal_notices ausente — migration 0181.')
    }

    const usersCol = e.app.findCollectionByNameOrId('_pb_users_auth_')
    let sentCount = 0
    let skippedCount = 0

    for (let i = 0; i < paidPlanPayments.length; i++) {
      const pay = paidPlanPayments[i]
      const dueDate = String(pay.getString('next_due_date') || '')
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate) || dueDate < todayD || dueDate > horizonD) {
        continue
      }

      const userId = pay.getString('user')
      const asaasPaymentId = pay.getString('asaas_payment_id') || pay.id
      const amount = pay.getFloat('amount') || 0
      const amountBRL = 'R$ ' + amount.toFixed(2).replace('.', ',')
      const itemTitle =
        pay.getString('item_title') || pay.getString('item_id') || 'Assinatura MidiaViva'
      const dueDateBRL = dueDate.split('-').reverse().join('/')

      const dedupKey = userId + '|' + asaasPaymentId + '|' + dueDate

      // Camada 1: flag no pagamento (reenvio do cron não reenvia)
      if (pay.getBool('renewal_notified')) {
        skippedCount++
        continue
      }
      // Camada 2: ledger com índice único por dedup_key
      if (noticesColId) {
        try {
          e.app.findFirstRecordByFilter('payment_renewal_notices', 'dedup_key = "' + dedupKey + '"')
          skippedCount++
          continue
        } catch (_) {
          // não existe ainda → pode enviar
        }
      }

      // Usuário ainda precisa ter plano ativo (não cancelou)
      let userRec = null
      let userEmail = ''
      let userName = ''
      try {
        userRec = e.app.findRecordById(usersCol.id, userId)
        userEmail = String(userRec.getString('email') || '').trim()
        userName = userRec.getString('name') || 'Cliente'
      } catch (_) {
        continue
      }
      if (!userEmail || userRec.getBool('subscription_cancelled')) {
        skippedCount++
        continue
      }

      const html =
        '<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;">' +
        '<h2 style="color:#7c3aed;margin:0 0 4px;">🔔 Sua assinatura MidiaViva renova em breve</h2>' +
        '<p style="color:#555;font-size:13px;margin:0 0 16px;">MidiaViva · Aviso de cobrança</p>' +
        '<p style="color:#555;font-size:13px;margin:0 0 14px;">Olá ' +
        userName +
        ', passando para avisar que a cobrança da sua assinatura será processada em <b>' +
        dueDateBRL +
        '</b>:</p>' +
        '<table style="border-collapse:collapse;width:100%;font-size:13px;">' +
        '<tr style="background:#f5f3ff;"><th style="padding:6px 10px;text-align:left;">Campo</th><th style="padding:6px 10px;text-align:right;">Detalhe</th></tr>' +
        '<tr><td style="padding:6px 10px;border-bottom:1px solid #eee;">Produto</td><td style="padding:6px 10px;border-bottom:1px solid #eee;text-align:right;">' +
        itemTitle +
        '</td></tr>' +
        '<tr><td style="padding:6px 10px;border-bottom:1px solid #eee;">Valor</td><td style="padding:6px 10px;border-bottom:1px solid #eee;text-align:right;font-weight:bold;color:#7c3aed;">' +
        amountBRL +
        '</td></tr>' +
        '<tr><td style="padding:6px 10px;border-bottom:1px solid #eee;">Data da cobrança</td><td style="padding:6px 10px;border-bottom:1px solid #eee;text-align:right;">' +
        dueDateBRL +
        '</td></tr>' +
        '<tr><td style="padding:6px 10px;border-bottom:1px solid #eee;">Cobrança (Asaas)</td><td style="padding:6px 10px;border-bottom:1px solid #eee;text-align:right;"><code>' +
        asaasPaymentId +
        '</code></td></tr>' +
        '</table>' +
        '<p style="color:#555;font-size:13px;margin:14px 0 0;">Gerencie sua assinatura em <a href="https://midiaviva.ai/app/assinatura" style="color:#7c3aed;font-weight:bold;">midiaviva.ai/app/assinatura</a>.</p>' +
        '<p style="color:#999;font-size:11px;margin-top:16px;">E-mail automático do portal MidiaViva.ai — integração Asaas.</p>' +
        '</div>'

      let sent = false
      try {
        const message = new MailerMessage({
          fromMail: $app.settings().meta.senderAddress,
          fromName: $app.settings().meta.senderName,
          to: [{ address: userEmail }],
          subject: 'MidiaViva · Sua assinatura renova em ' + dueDateBRL + ' — ' + amountBRL,
          html: html,
        })
        $app.newMailClient().send(message)
        sent = true
      } catch (mailErr) {
        console.log('[Asaas RenewalCron] Erro ao enviar para ' + userEmail + ':', mailErr)
      }

      // Flags/ledger SÓ depois de enviar com sucesso (mesmo padrão da fatura)
      if (sent) {
        pay.set('renewal_notified', true)
        e.app.save(pay)
        if (noticesColId) {
          try {
            const entry = new Record(e.app.findCollectionByNameOrId('payment_renewal_notices'))
            entry.set('dedup_key', dedupKey)
            entry.set('user_id', userId)
            entry.set('user_email', userEmail)
            entry.set('plan_slug', itemTitle)
            entry.set('due_date', dueDate)
            entry.set('amount_cents', Math.round(amount * 100))
            e.app.save(entry)
          } catch (lErr) {
            console.log('[Asaas RenewalCron] Erro no ledger (dedup key):', lErr)
          }
        }
        sentCount++
      }
    }

    console.log(
      '[Asaas RenewalCron] Renovações na janela: enviados',
      sentCount,
      '— pulados (já avisados/cancelados):',
      skippedCount,
    )
  } catch (err) {
    console.log('[Asaas RenewalCron] Erro geral:', err)
  }
})
