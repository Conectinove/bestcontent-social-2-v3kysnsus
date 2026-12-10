// Métricas do dashboard admin do MidiaViva (agregados, sem exposição de dados
// pessoais). Rota: GET /backend/v1/admin/metrics — SÓ admin.
//
// Agregados do banco LOCAL (funcionam SEM ASAAS_API_KEY):
// - usuários: total, novos no período (?days, padrão 30) e pagantes distintos
// - pagamentos: receita total paga, por status, ticket médio, taxa de falha
// - assinaturas: ativas, canceladas e churn % (users com plan != free)
// - MRR: soma do valor mensal equivalente (ciclo anual / 12) dos ativos
//
// Convenções da casa: findRecordsByFilter com filtro e limite (nunca varredura
// total), lookup maps com new Map(), campos copiados por lista escrita, lógica
// INLINE no callback (o JSVM não enxerga funções/const do topo do arquivo) e
// checagem de admin server-side (fail-closed).
routerAdd('GET', '/backend/v1/admin/metrics', async (e) => {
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
    const q = info?.query || {}
    // Janela de "novos usuários" em dias (padrão 30, máx. 365)
    let days = parseInt(String(q.days || '30'), 10)
    if (!Number.isFinite(days) || days <= 0) days = 30
    if (days > 365) days = 365
    const sinceDate = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10)
    const nowMonth = new Date().toISOString().slice(0, 7)

    // ---- Usuários (agregados — nada de dados pessoais sai daqui) ----
    let totalUsers = 0
    let newUsers = 0
    let lastMonthUsers = 0
    try {
      totalUsers = $app.count('users', '')
      newUsers = $app.count('users', 'created >= {:since}', { since: sinceDate })
      const prevStart = new Date(Date.now() - days * 2 * 86400000).toISOString().slice(0, 10)
      lastMonthUsers = $app.count('users', 'created >= {:from} && created < {:to}', {
        from: prevStart,
        to: sinceDate,
      })
    } catch (uErr) {
      console.log('[AdminMetrics] Erro contando usuários:', uErr)
    }

    // ---- Pagamentos (receita, status, ticket, falha) ----
    let revenueTotal = 0
    let paidCount = 0
    let pendingCount = 0
    let overdueCount = 0
    let failedCount = 0
    let cancelledCount = 0
    let refundedCount = 0
    let revenueThisMonth = 0
    let revenuePrevMonth = 0
    const payerIds = new Map()
    try {
      // Pagos/confirmados do mês corrente e do anterior (janelas pequenas)
      const monthFilter =
        'created >= "' + nowMonth + '-01 00:00:00" && (status = "paid" || status = "confirmed")'
      const monthRows = e.app.findRecordsByFilter('payments', monthFilter, '-created', 500, 0)
      for (let i = 0; i < monthRows.length; i++) {
        revenueThisMonth += monthRows[i].getFloat('amount') || 0
      }
      const prevD = new Date()
      prevD.setMonth(prevD.getMonth() - 1)
      const prevMonth = prevD.toISOString().slice(0, 7)
      const prevFilter =
        'created >= "' + prevMonth + '-01 00:00:00" && created < "' + nowMonth + '-01 00:00:00"'
      const prevRows = e.app.findRecordsByFilter(
        'payments',
        prevFilter + ' && (status = "paid" || status = "confirmed")',
        '-created',
        500,
        0,
      )
      for (let i = 0; i < prevRows.length; i++) {
        revenuePrevMonth += prevRows[i].getFloat('amount') || 0
      }

      // Por status: janela por status (nunca varredura total sem limite)
      const statuses = [
        'paid',
        'confirmed',
        'pending',
        'overdue',
        'failed',
        'cancelled',
        'refunded',
      ]
      for (let s = 0; s < statuses.length; s++) {
        const st = statuses[s]
        let n = 0
        try {
          n = $app.count('payments', 'status = {:st}', { st: st })
        } catch (_) {
          n = 0
        }
        if (st === 'paid' || st === 'confirmed') paidCount += n
        else if (st === 'pending') pendingCount = n
        else if (st === 'overdue') overdueCount = n
        else if (st === 'failed') failedCount = n
        else if (st === 'cancelled') cancelledCount = n
        else if (st === 'refunded') refundedCount = n
      }

      // Receita total paga: últimos 2000 pagos (histórico consolidado)
      const paidRows = e.app.findRecordsByFilter(
        'payments',
        'status = "paid" || status = "confirmed"',
        '-created',
        2000,
        0,
      )
      for (let i = 0; i < paidRows.length; i++) {
        revenueTotal += paidRows[i].getFloat('amount') || 0
        payerIds.set(paidRows[i].getString('user'), true)
      }
    } catch (pErr) {
      console.log('[AdminMetrics] Erro agregando pagamentos:', pErr)
    }

    // ---- Assinaturas (ativas, canceladas, churn, MRR) ----
    let activeSubs = 0
    let cancelledSubs = 0
    let mrrTotal = 0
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
      try {
        const planRows = e.app.findRecordsByFilter(
          'asaas_plans',
          'is_active = true',
          'sort_order',
          50,
          0,
        )
        for (let p = 0; p < planRows.length; p++) {
          const slug = String(planRows[p].getString('slug') || '').toLowerCase()
          if (slug) {
            subPrices.set(slug, {
              monthly: (planRows[p].getInt('monthly_price_cents') || 0) / 100,
              yearly: (planRows[p].getInt('annual_price_cents') || 0) / 100,
            })
          }
        }
      } catch (_) {
        // coleção ausente: mantém o fallback Pro/Max
      }
      for (let s = 0; s < subscribers.length; s++) {
        const u = subscribers[s]
        const plan = String(u.getString('plan') || '').toLowerCase()
        const cyc =
          String(u.getString('plan_cycle') || 'monthly') === 'annual' ? 'yearly' : 'monthly'
        const priceRow = subPrices.get(plan) || { monthly: 0, yearly: 0 }
        const monthlyEquiv = cyc === 'yearly' ? priceRow.yearly / 12 : priceRow.monthly
        if (u.getBool('subscription_cancelled')) {
          cancelledSubs++
        } else {
          activeSubs++
          mrrTotal += monthlyEquiv
          mrrByPlan[plan] = (mrrByPlan[plan] || 0) + Math.round(monthlyEquiv * 100) / 100
        }
      }
    } catch (sErr) {
      console.log('[AdminMetrics] Erro agregando assinaturas:', sErr)
    }

    const churnBase = activeSubs + cancelledSubs
    const churnRate = churnBase > 0 ? Math.round((cancelledSubs / churnBase) * 1000) / 10 : 0
    const closedTotal = paidCount + failedCount + overdueCount
    const failureRate =
      closedTotal > 0 ? Math.round(((failedCount + overdueCount) / closedTotal) * 1000) / 10 : 0
    const avgTicket = paidCount > 0 ? Math.round((revenueTotal / paidCount) * 100) / 100 : 0

    return e.json(200, {
      users: {
        total: totalUsers,
        newInPeriod: newUsers,
        prevPeriod: lastMonthUsers,
        periodDays: days,
        payingCustomers: payerIds.size,
      },
      revenue: {
        total: Math.round(revenueTotal * 100) / 100,
        thisMonth: Math.round(revenueThisMonth * 100) / 100,
        prevMonth: Math.round(revenuePrevMonth * 100) / 100,
        avgTicket: avgTicket,
      },
      payments: {
        paid: paidCount,
        pending: pendingCount,
        overdue: overdueCount,
        failed: failedCount,
        cancelled: cancelledCount,
        refunded: refundedCount,
        failureRate: failureRate,
      },
      subscriptions: {
        active: activeSubs,
        cancelled: cancelledSubs,
        churnRate: churnRate,
      },
      mrr: {
        total: Math.round(mrrTotal * 100) / 100,
        byPlan: mrrByPlan,
      },
    })
  } catch (err) {
    console.log('[AdminMetrics] Erro geral:', err)
    return e.json(500, { error: 'Falha ao carregar métricas.' })
  }
})
