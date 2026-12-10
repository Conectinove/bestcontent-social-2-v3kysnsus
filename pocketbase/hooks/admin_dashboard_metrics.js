// Métricas do dashboard admin do MidiaViva (agregados, sem exposição de dados
// pessoais). Rota: GET /backend/v1/admin/metrics — SÓ admin.
//
// Agregados do banco LOCAL (funcionam SEM ASAAS_API_KEY):
// - usuários: total, novos no período e pagantes distintos
// - pagamentos: receita total paga, por status, ticket médio, taxa de falha
// - assinaturas: ativas, canceladas e churn % (users com plan != free)
// - MRR: soma do valor mensal equivalente (ciclo anual / 12) dos ativos
// - receita mensal (últimos 12 meses) + novos usuários por mês (gráficos)
// - comparativo vs. mês anterior E vs. MESMO PERÍODO DO ANO ANTERIOR
// - receita do período detalhada por plano / cursos / pacotes (type+itemId)
// - motivos de cancelamento (users.cancel_reason, agregado por contagem)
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
    // MESMO PERÍODO do ano anterior (from/to − 1 ano, 29/fev vira 28/fev).
    const lyStart = new Date(periodStart + 'T00:00:00Z')
    const lyEnd = new Date(periodEnd + 'T00:00:00Z')
    const lyWasLeapStart =
      (lyStart.getUTCFullYear() % 4 === 0 && lyStart.getUTCFullYear() % 100 !== 0) ||
      lyStart.getUTCFullYear() % 400 === 0
    lyStart.setUTCFullYear(lyStart.getUTCFullYear() - 1)
    lyEnd.setUTCFullYear(lyEnd.getUTCFullYear() - 1)
    if (!lyWasLeapStart && lyStart.getUTCMonth() === 1 && lyStart.getUTCDate() === 29) {
      lyStart.setUTCDate(28)
    }
    const lastYearStart = lyStart.toISOString().slice(0, 10)
    const lastYearEnd = lyEnd.toISOString().slice(0, 10)
    // Limite superior exclusivo do mesmo período do ano anterior
    const lastYearEndExcl = new Date(new Date(lastYearEnd + 'T00:00:00Z').getTime() + 86400000)
      .toISOString()
      .slice(0, 10)
    const nowMonth = new Date().toISOString().slice(0, 7)

    // ---- Usuários (agregados — nada de dados pessoais sai daqui) ----
    let totalUsers = 0
    let newUsers = 0
    let prevPeriodUsers = 0
    let lastYearUsers = 0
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
      lastYearUsers = $app.count('users', 'created >= {:from} && created < {:to}', {
        from: lastYearStart,
        to: lastYearEndExcl,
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
    let revenueLastYear = 0
    let paidLastYear = 0
    const payerIds = new Map()
    // Receita do período por origem: key = type + '|' + itemId
    const periodRevenueByKey = new Map()
    const periodCountByKey = new Map()
    let periodLabels = new Map()
    let cancelReasonLabels = new Map()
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
        // Receita do período do filtro (e das janelas comparativas)
        const d10 = String(r.getString('created') || '').slice(0, 10)
        const isPeriod = d10 >= periodStart && d10 <= periodEnd
        if (isPeriod) {
          revenuePeriod += amount
          paidPeriod++
          // Detalhamento por produto: type ('plan' | 'credits') + itemId +
          // itemTitle (como o checkout grava). 'plan' = plano de assinatura;
          // 'credits' = compras avulsas (pacotes de créditos); cursos aparecem
          // como itemId/substring quando existirem — nunca inventado.
          const pType = String(r.getString('type') || '').trim()
          const pItemId = String(r.getString('itemId') || '').trim()
          const pTitle = String(r.getString('itemTitle') || '').trim()
          let group = 'outros'
          let label = pTitle || pItemId || 'Outros'
          if (pType === 'plan') {
            group = 'plano:' + (pItemId || pTitle || 'assinatura')
            label = pTitle || 'Plano ' + (pItemId || '')
          } else if (pItemId.indexOf('curso') !== -1 || pTitle.indexOf('Curso') !== -1) {
            group = 'cursos:' + (pItemId || pTitle)
            label = pTitle || pItemId
          } else if (pType === 'credits' || pItemId.indexOf('pacote') !== -1) {
            group = 'pacotes:' + (pItemId || pTitle || 'creditos')
            label = pTitle || 'Pacote de créditos'
          }
          periodRevenueByKey.set(group, (periodRevenueByKey.get(group) || 0) + amount)
          periodCountByKey.set(group, (periodCountByKey.get(group) || 0) + 1)
          if (label && !periodLabels.has(group)) periodLabels.set(group, label)
        } else if (d10 >= prevStart && d10 < periodStart) {
          revenuePrevWindow += amount
          paidPrevWindow++
        } else if (d10 >= lastYearStart && d10 <= lastYearEnd) {
          revenueLastYear += amount
          paidLastYear++
        }
      }
    } catch (pErr) {
      console.log('[AdminMetrics] Erro agregando pagamentos:', pErr)
    }

    // ---- Série mensal (12 meses) para os gráficos do dashboard ----
    const monthKeys = []
    for (let m = 11; m >= 0; m--) {
      const d = new Date()
      d.setDate(1)
      d.setMonth(d.getMonth() - m)
      monthKeys.push(d.toISOString().slice(0, 7))
    }
    const monthlyRevenue = new Map()
    const monthlyCounts = new Map()
    const monthlyUsers = new Map()
    for (let k = 0; k < monthKeys.length; k++) {
      monthlyRevenue.set(monthKeys[k], 0)
      monthlyCounts.set(monthKeys[k], 0)
      monthlyUsers.set(monthKeys[k], 0)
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
    // Novos usuários por mês (mesma janela de 12 meses) — users.created.
    try {
      for (let k = 0; k < monthKeys.length; k++) {
        const mk = monthKeys[k]
        const nextMonth =
          mk.slice(0, 4) +
          '-' +
          (mk.slice(5, 7) === '12' ? '01' : String(Number(mk.slice(5, 7)) + 1).padStart(2, '0'))
        const nextYear =
          mk.slice(5, 7) === '12' ? String(Number(mk.slice(0, 4)) + 1) : mk.slice(0, 4)
        monthlyUsers.set(
          mk,
          $app.count('users', 'created >= {:from} && created < {:to}', {
            from: mk + '-01',
            to: nextYear + '-' + nextMonth.slice(5, 7) + '-01',
          }),
        )
      }
    } catch (muErr) {
      console.log('[AdminMetrics] Erro contando usuários mensais:', muErr)
    }

    // ---- Motivos de cancelamento (users.cancel_reason, agregado) ----
    const cancelReasons = new Map()
    let cancelledWithReason = 0
    try {
      const cancelledRows = e.app.findRecordsByFilter(
        'users',
        'subscription_cancelled = true',
        '-created',
        500,
        0,
      )
      for (let i = 0; i < cancelledRows.length; i++) {
        const raw = String(cancelledRows[i].getString('cancel_reason') || '').trim()
        if (!raw) continue
        cancelledWithReason++
        const key = raw.toLowerCase()
        cancelReasons.set(key, (cancelReasons.get(key) || 0) + 1)
        if (!cancelReasonLabels.has(key)) cancelReasonLabels.set(key, raw)
      }
    } catch (cErr) {
      console.log('[AdminMetrics] Erro agregando motivos de cancelamento:', cErr)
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

    // ---- Retenção mensal de assinantes (coorte, 100% banco local) ----
    // Ativo no mês M = usuário pagou ao menos 1x até o fim de M E (não
    // cancelou OU cancelou depois do início de M). Retenção de M = % dos
    // ativos em M que seguem ativos em M+1. Mês corrente: null (mês seguinte
    // ainda não existe — o gráfico mostra a barra sem valor).
    const retentionByMonth = new Map()
    try {
      const firstPaid = new Map() // userId -> mês (YYYY-MM) do 1º pagamento pago
      try {
        const ascRows = e.app.findRecordsByFilter(
          'payments',
          'status = "paid" || status = "confirmed"',
          'created',
          2000,
          0,
        )
        for (let i = 0; i < ascRows.length; i++) {
          const uid = String(ascRows[i].getString('user') || '')
          const mk = String(ascRows[i].getString('created') || '').slice(0, 7)
          if (uid && mk && !firstPaid.has(uid)) firstPaid.set(uid, mk)
        }
      } catch (fpErr) {
        console.log('[AdminMetrics] Erro mapeando primeiro pagamento:', fpErr)
      }
      const cancelAt = new Map() // userId -> data de cancelamento (YYYY-MM-DD)
      try {
        const cancelledRows2 = e.app.findRecordsByFilter(
          'users',
          'subscription_cancelled = true',
          '',
          1000,
          0,
        )
        for (let i = 0; i < cancelledRows2.length; i++) {
          let cDate = ''
          try {
            cDate = String(cancelledRows2[i].getString('subscription_cancelled_at') || '')
          } catch (_) {
            cDate = ''
          }
          if (!cDate) {
            try {
              cDate = String(cancelledRows2[i].getString('cancel_reason_at') || '')
            } catch (_) {
              cDate = ''
            }
          }
          cancelAt.set(String(cancelledRows2[i].id), String(cDate || '').slice(0, 10))
        }
      } catch (c2Err) {
        console.log('[AdminMetrics] Erro mapeando cancelamentos:', c2Err)
      }
      for (let k = 0; k < monthKeys.length; k++) {
        const mk = monthKeys[k]
        const nk = monthKeys[k + 1]
        if (!nk) {
          retentionByMonth.set(mk, null)
          continue
        }
        let active = 0
        let retained = 0
        const ruids = Array.from(firstPaid.keys())
        for (let u = 0; u < ruids.length; u++) {
          const uid = ruids[u]
          const start = firstPaid.get(uid) || ''
          const cAt = cancelAt.get(uid) || ''
          // Ativo em mk: começou a pagar até mk e não cancelou antes de mk.
          if (!start || start > mk) continue
          if (cAt && cAt <= mk + '-01') continue
          active++
          // Retido em nk: segue ativo no mês seguinte.
          if (!cAt || cAt > nk + '-01') retained++
        }
        retentionByMonth.set(mk, active > 0 ? Math.round((retained / active) * 1000) / 10 : null)
      }
    } catch (rErr) {
      console.log('[AdminMetrics] Erro calculando retenção mensal:', rErr)
    }

    // Lista ordenada da receita por produto (maior → menor).
    const revenueByProduct = []
    const productGroups = Array.from(periodRevenueByKey.keys())
    productGroups.sort(function (a, b) {
      return (periodRevenueByKey.get(b) || 0) - (periodRevenueByKey.get(a) || 0)
    })
    for (let g = 0; g < productGroups.length; g++) {
      const key = productGroups[g]
      const groupType = key.indexOf(':') > 0 ? key.slice(0, key.indexOf(':')) : key
      const groupKey = key.indexOf(':') > 0 ? key.slice(key.indexOf(':') + 1) : key
      revenueByProduct.push({
        group: groupType,
        key: groupKey,
        label: (periodLabels ? periodLabels.get(key) : '') || groupKey || 'Outros',
        revenue: Math.round((periodRevenueByKey.get(key) || 0) * 100) / 100,
        count: periodCountByKey.get(key) || 0,
      })
    }

    const reasonList = []
    const reasonKeys = Array.from(cancelReasons.keys())
    reasonKeys.sort(function (a, b) {
      return (cancelReasons.get(b) || 0) - (cancelReasons.get(a) || 0)
    })
    for (let r = 0; r < reasonKeys.length; r++) {
      const key = reasonKeys[r]
      reasonList.push({
        reason: (cancelReasonLabels ? cancelReasonLabels.get(key) : '') || key,
        count: cancelReasons.get(key) || 0,
      })
    }

    return e.json(200, {
      users: {
        total: totalUsers,
        newInPeriod: newUsers,
        prevPeriod: prevPeriodUsers,
        lastYearPeriod: lastYearUsers,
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
        lastYearPeriod: Math.round(revenueLastYear * 100) / 100,
        lastYearPaidCount: paidLastYear,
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
        users: monthlyUsers.get(k) || 0,
        retention: retentionByMonth.has(k) ? retentionByMonth.get(k) : null,
      })),
      revenueByProduct: revenueByProduct,
      cancelReasons: reasonList,
      cancelReasonsTotal: cancelledWithReason,
      period: {
        from: periodStart,
        to: periodEnd,
        lastYearFrom: lastYearStart,
        lastYearTo: lastYearEnd,
        explicit: hasExplicit,
      },
    })
  } catch (err) {
    console.log('[AdminMetrics] Erro geral:', err)
    return e.json(500, { error: 'Falha ao carregar métricas.' })
  }
})
