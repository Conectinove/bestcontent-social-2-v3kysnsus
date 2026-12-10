// Métricas do dashboard admin do MidiaViva (agregados, sem exposição de dados
// pessoais). Rota: GET /backend/v1/admin/metrics — SÓ admin.
//
// Agregados do banco LOCAL (funcionam SEM ASAAS_API_KEY):
// - usuários: total, novos no período e pagantes distintos
// - pagamentos: receita total paga, por status, ticket médio, taxa de falha
// - assinaturas: ativas, canceladas e churn % (users com plan != free)
// - MRR: soma do valor mensal equivalente (ciclo anual / 12) dos ativos
// - receita mensal (últimos 12 meses, para o gráfico do dashboard)
// - comparativo vs. mês anterior (calendário) para as métricas comparáveis
//
// Parâmetros: ?days=30 OU ?from=YYYY-MM-DD&to=YYYY-MM-DD (período explícito do
// filtro do dashboard). Sem parâmetros, o comportamento é o de sempre (30 dias).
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
    // Período do filtro: from/to explícitos (YYYY-MM-DD) têm prioridade; sem
    // eles, cai na janela em dias (padrão 30, máx. 365) — comportamento atual.
    const rawFrom = String(q.from || '').trim()
    const rawTo = String(q.to || '').trim()
    const hasExplicit =
      /^\d{4}-\d{2}-\d{2}$/.test(rawFrom) && /^\d{4}-\d{2}-\d{2}$/.test(rawTo) && rawFrom <= rawTo
    let days = parseInt(String(q.days || '30'), 10)
    if (!Number.isFinite(days) || days <= 0) days = 30
    if (days > 365) days = 365
    const periodStart = hasExplicit
      ? rawFrom
      : new Date(Date.now() - days * 86400000).toISOString().slice(0, 10)
    const periodEnd = hasExplicit ? rawTo : new Date().toISOString().slice(0, 10)
    // Janela anterior de MESMO tamanho (base do comparativo do dashboard).
    const spanMs =
      new Date(periodEnd + 'T00:00:00Z').getTime() -
      new Date(periodStart + 'T00:00:00Z').getTime() +
      86400000
    const prevEnd = new Date(new Date(periodStart + 'T00:00:00Z').getTime() - 86400000)
      .toISOString()
      .slice(0, 10)
    const prevStart = new Date(new Date(periodStart + 'T00:00:00Z').getTime() - spanMs)
      .toISOString()
      .slice(0, 10)
    const nowMonth = new Date().toISOString().slice(0, 7)

    // ---- Usuários (agregados — nada de dados pessoais sai daqui) ----
    let totalUsers = 0
    let newUsers = 0
    let prevPeriodUsers = 0
    // Comparativo "vs. mês anterior" (janela de calendário, 1º dia → hoje)
    let monthStart = nowMonth + '-01'
    let usersThisMonth = 0
    let usersPrevMonth = 0
    try {
      const prevMonthDate = new Date()
      prevMonthDate.setDate(1)
      prevMonthDate.setMonth(prevMonthDate.getMonth() - 1)
      const prevMonth = prevMonthDate.toISOString().slice(0, 7)
      const prevMonthEnd =
        new Date(new Date(prevMonth + '-01T00:00:00Z').getTime() + 31 * 86400000)
          .toISOString()
          .slice(0, 7) + '-01'
      totalUsers = $app.count('users', 'id != ""')
      // Limite superior exclusivo = dia seguinte ao fim do período (período inclusivo)
      const periodEndExcl = new Date(new Date(periodEnd + 'T00:00:00Z').getTime() + 86400000)
        .toISOString()
        .slice(0, 10)
      newUsers = $app.count('users', 'created >= {:from} && created < {:to}', {
        from: periodStart,
        to: periodEndExcl,
      })
      prevPeriodUsers = $app.count('users', 'created >= {:from} && created < {:to}', {
        from: prevStart,
        to: periodStart,
      })
      usersThisMonth = $app.count('users', 'created >= {:from}', { from: monthStart })
      usersPrevMonth = $app.count('users', 'created >= {:from} && created < {:to}', {
        from: prevMonth + '-01',
        to: prevMonthEnd,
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
    let paidThisMonth = 0
    let paidPrevMonth = 0
    let revenuePeriod = 0
    let paidPeriod = 0
    let revenuePrevWindow = 0
    let paidPrevWindow = 0
    const payerIds = new Map()
    try {
      // Pagos/confirmados do mês corrente e do anterior (janelas pequenas)
      const monthFilter =
        'created >= "' + nowMonth + '-01 00:00:00" && (status = "paid" || status = "confirmed")'
      const monthRows = e.app.findRecordsByFilter('payments', monthFilter, '-created', 500, 0)
      for (let i = 0; i < monthRows.length; i++) {
        revenueThisMonth += monthRows[i].getFloat('amount') || 0
        paidThisMonth++
      }
      const prevD = new Date()
      prevD.setDate(1)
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
        paidPrevMonth++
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
        const r = paidRows[i]
        const amount = r.getFloat('amount') || 0
        revenueTotal += amount
        payerIds.set(r.getString('user'), true)
        // Receita do período do filtro (e da janela anterior de mesmo tamanho)
        const d10 = String(r.getString('created') || '').slice(0, 10)
        if (d10 >= periodStart && d10 <= periodEnd) {
          revenuePeriod += amount
          paidPeriod++
        } else if (d10 >= prevStart && d10 < periodStart) {
          revenuePrevWindow += amount
          paidPrevWindow++
        }
      }
    } catch (pErr) {
      console.log('[AdminMetrics] Erro agregando pagamentos:', pErr)
    }

    // ---- Série mensal (12 meses) para o gráfico de receita do dashboard ----
    const monthKeys = []
    for (let m = 11; m >= 0; m--) {
      const d = new Date()
      d.setDate(1)
      d.setMonth(d.getMonth() - m)
      monthKeys.push(d.toISOString().slice(0, 7))
    }
    const monthlyRevenue = new Map()
    const monthlyCounts = new Map()
    for (let k = 0; k < monthKeys.length; k++) {
      monthlyRevenue.set(monthKeys[k], 0)
      monthlyCounts.set(monthKeys[k], 0)
    }
    try {
      const yearRows = e.app.findRecordsByFilter(
        'payments',
        'created >= "' +
          monthKeys[0] +
          '-01 00:00:00" && (status = "paid" || status = "confirmed")',
        '-created',
        2000,
        0,
      )
      for (let i = 0; i < yearRows.length; i++) {
        const mk = String(yearRows[i].getString('created') || '').slice(0, 7)
        if (!monthlyRevenue.has(mk)) continue
        monthlyRevenue.set(
          mk,
          (monthlyRevenue.get(mk) || 0) + (yearRows[i].getFloat('amount') || 0),
        )
        monthlyCounts.set(mk, (monthlyCounts.get(mk) || 0) + 1)
      }
    } catch (mErr) {
      console.log('[AdminMetrics] Erro agregando receita mensal:', mErr)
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
    const periodAvgTicket =
      paidPeriod > 0 ? Math.round((revenuePeriod / paidPeriod) * 100) / 100 : 0
    const prevAvgTicket =
      paidPrevWindow > 0 ? Math.round((revenuePrevWindow / paidPrevWindow) * 100) / 100 : 0

    // MRR estimado do mês anterior: receita do mês anterior de calendário
    // (proxy de banco local — MRR real é um instantâneo atual, não histórico).
    const mrrPrevProxy = Math.round(revenuePrevMonth * 100) / 100

    return e.json(200, {
      users: {
        total: totalUsers,
        newInPeriod: newUsers,
        prevPeriod: prevPeriodUsers,
        periodDays: days,
        payingCustomers: payerIds.size,
        thisMonth: usersThisMonth,
        prevMonth: usersPrevMonth,
      },
      revenue: {
        total: Math.round(revenueTotal * 100) / 100,
        thisMonth: Math.round(revenueThisMonth * 100) / 100,
        prevMonth: Math.round(revenuePrevMonth * 100) / 100,
        avgTicket: avgTicket,
        period: Math.round(revenuePeriod * 100) / 100,
        prevWindow: Math.round(revenuePrevWindow * 100) / 100,
        thisMonthCount: paidThisMonth,
        prevMonthCount: paidPrevMonth,
        periodPaidCount: paidPeriod,
        periodAvgTicket: periodAvgTicket,
        prevWindowAvgTicket: prevAvgTicket,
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
        prevProxy: mrrPrevProxy,
      },
      monthly: monthKeys.map((k) => ({
        month: k,
        revenue: Math.round((monthlyRevenue.get(k) || 0) * 100) / 100,
        count: monthlyCounts.get(k) || 0,
      })),
      period: {
        from: periodStart,
        to: periodEnd,
        explicit: hasExplicit,
      },
    })
  } catch (err) {
    console.log('[AdminMetrics] Erro geral:', err)
    return e.json(500, { error: 'Falha ao carregar métricas.' })
  }
})
