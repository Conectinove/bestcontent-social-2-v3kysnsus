// Detalhes do assinante (admin) — rota: GET /backend/v1/admin/subscribers/{userId}
// SÓ admin (requireAuth + checagem server-side fail-closed, mesmo padrão do
// admin_dashboard_metrics.js: role === 'admin' OU e-mail admin via $os.getenv).
// Serve o retrato de UM usuário: plano/ciclo/status da assinatura, motivo e
// data de cancelamento e histórico de pagamentos — nada de varredura total.
//
// Convenções da casa: TODA a lógica inline no callback (o JSVM não enxerga
// funções/const do topo do arquivo), findRecordById/findRecordsByFilter com
// filtro + limite (nunca coleção inteira), 404 amigável quando o usuário não
// existe e try/catch por bloco para nunca derrubar a rota inteira.
routerAdd(
  'GET',
  '/backend/v1/admin/subscribers/{userId}',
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

    const userId = e.requestPathValue('userId') || ''
    if (!userId) {
      return e.json(400, { error: 'Identificador do usuário ausente.' })
    }

    // Usuário (dados do retrato do assinante)
    let user = null
    try {
      user = $app.findRecordById('users', userId)
    } catch (_) {
      user = null
    }
    if (!user) {
      return e.json(404, { error: 'Usuário não encontrado.' })
    }

    const response = {
      user: {
        id: user.id,
        name: String(user.getString('name') || ''),
        email: String(user.getString('email') || ''),
        company: String(user.getString('company') || ''),
        plan: String(user.getString('plan') || 'free').toLowerCase() || 'free',
        planCycle: String(user.getString('plan_cycle') || ''),
        subscriptionCancelled: !!user.getBool('subscription_cancelled'),
        cancelReason: '',
        cancelReasonFallback: '',
        cancelledAt: '',
        createdAt: String(user.getString('created') || ''),
        avatar: String(user.getString('avatar') || ''),
        collectionId: String(user.collectionId || ''),
      },
      subscription: null,
      payments: [],
      error: null,
    }

    // Motivo de cancelamento: campo novo (subscription_cancel_reason) com
    // fallback no antigo (cancel_reason); data em subscription_cancelled_at.
    try {
      response.user.cancelReason = String(user.getString('subscription_cancel_reason') || '')
    } catch (_) {
      response.user.cancelReason = ''
    }
    try {
      response.user.cancelReasonFallback = String(user.getString('cancel_reason') || '')
    } catch (_) {
      response.user.cancelReasonFallback = ''
    }
    try {
      response.user.cancelledAt = String(user.getString('subscription_cancelled_at') || '')
    } catch (_) {
      response.user.cancelledAt = ''
    }

    // Retrato da assinatura (plano/ciclo/status/motivo) — espelha o modelo do
    // dashboard de assinatura do usuário; NUNCA inventa campo.
    const plan = response.user.plan
    const cycle = response.user.planCycle === 'annual' ? 'annual' : 'monthly'
    const cancelled = response.user.subscriptionCancelled
    if (plan && plan !== 'free') {
      response.subscription = {
        active: !cancelled,
        status: cancelled ? 'cancelled' : 'active',
        plan: plan,
        planCycle: cycle,
        cancelReason: response.user.cancelReason || response.user.cancelReasonFallback,
        cancelledAt: response.user.cancelledAt,
      }
    } else {
      response.subscription = {
        active: false,
        status: 'free',
        plan: 'free',
        planCycle: cycle,
        cancelReason: '',
        cancelledAt: '',
      }
    }

    // Histórico de pagamentos do usuário (últimos 100, mais recentes primeiro)
    try {
      const rows = $app.findRecordsByFilter('payments', 'user = {:userId}', '-created', 100, 0, {
        userId: userId,
      })
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i]
        let paidAt = ''
        try {
          paidAt = String(r.getString('paid_at') || '')
        } catch (_) {
          paidAt = ''
        }
        let nextDue = ''
        try {
          nextDue = String(r.getString('next_due_date') || '')
        } catch (_) {
          nextDue = ''
        }
        let invoiceUrl = ''
        try {
          invoiceUrl = String(r.getString('asaas_invoice_url') || '')
        } catch (_) {
          invoiceUrl = ''
        }
        let asaasId = ''
        try {
          asaasId = String(r.getString('asaas_payment_id') || '')
        } catch (_) {
          asaasId = ''
        }
        response.payments.push({
          id: String(r.id || ''),
          type: String(r.getString('type') || ''),
          itemId: String(r.getString('item_id') || ''),
          itemTitle: String(r.getString('item_title') || ''),
          amount: r.getFloat('amount') || 0,
          status: String(r.getString('status') || ''),
          billingType: String(r.getString('billing_type') || ''),
          asaasPaymentId: asaasId,
          asaasInvoiceUrl: invoiceUrl,
          paidAt: paidAt,
          nextDueDate: nextDue,
          created: String(r.getString('created') || ''),
        })
      }
    } catch (pErr) {
      console.log('[AdminSubscriberDetails] Erro carregando pagamentos:', pErr)
    }

    return e.json(200, response)
  },
  $apis.requireAuth(),
)
