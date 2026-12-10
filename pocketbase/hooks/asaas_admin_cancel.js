/**
 * POST /backend/v1/asaas/admin-cancel-subscription — SÓ admin: cancela a
 * assinatura de UM usuário na Asaas e só depois marca localmente.
 * Body: { userId }
 * Padrão fail-closed: sem ASAAS_API_KEY nos segredos → 400 e nada muda.
 * Mesmo fluxo da rota de refund: Asaas primeiro, local depois.
 * Lógica inline no callback (JSVM não enxerga símbolos de topo).
 */
routerAdd(
  'POST',
  '/backend/v1/asaas/admin-cancel-subscription',
  (e) => {
    const authRecord = e.auth
    if (!authRecord) {
      return e.json(401, { error: 'Não autorizado' })
    }
    try {
      const usersCol = e.app.findCollectionByNameOrId('_pb_users_auth_')
      const admin = e.app.findRecordById(usersCol.id, authRecord.id)
      const adminRole = String(admin.getString('role') || '')
      const adminEmail = String(admin.getString('email') || '')
      const isAdmin = adminRole === 'admin' || adminEmail === 'midiaviva@bestcontent.ai'
      if (!isAdmin) {
        return e.json(403, { error: 'Acesso restrito a administradores.' })
      }

      const body = e.requestInfo().body || {}
      const targetUserId = String(body.userId || '').trim()
      if (!targetUserId) {
        return e.json(400, { error: 'userId é obrigatório.' })
      }

      const user = e.app.findRecordById(usersCol.id, targetUserId)
      const plan = String(user.getString('plan') || 'free')
      if (plan === 'free') {
        return e.json(400, { error: 'Este usuário não possui assinatura paga.' })
      }
      if (user.getBool('subscription_cancelled')) {
        return e.json(400, {
          error: 'Assinatura deste usuário já está cancelada.',
          alreadyCancelled: true,
        })
      }
      const customerId = String(user.getString('asaas_customer_id') || '')
      if (!customerId) {
        return e.json(400, { error: 'Usuário sem assinatura Asaas vinculada. Nada foi cancelado.' })
      }

      const apiKey = ($os.getenv('ASAAS_API_KEY') || '').trim()
      if (!apiKey) {
        return e.json(400, {
          error:
            'Cancelamento indisponível: ASAAS_API_KEY não configurada nos segredos do Skip Cloud.',
        })
      }
      const asaasEnv = ($os.getenv('ASAAS_ENV') || '').trim().toLowerCase()
      const isLive =
        asaasEnv === 'production' ||
        asaasEnv === 'prd' ||
        asaasEnv === 'live' ||
        apiKey.startsWith('$aact_prod_')
      const asaasBaseUrl = isLive ? 'https://api.asaas.com/v3' : 'https://sandbox.asaas.com/api/v3'

      // 1) Lista as assinaturas do customer na Asaas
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
        console.log('[Asaas AdminCancel] Falha no GET subscriptions:', listErr)
        return e.json(502, {
          error: 'Falha na comunicação com o gateway Asaas. Status mantido.',
        })
      }
      if (listRes.statusCode < 200 || listRes.statusCode >= 300) {
        console.log('[Asaas AdminCancel] Asaas não listou assinaturas:', listRes.raw)
        return e.json(502, { error: 'A Asaas não retornou as assinaturas. Nada foi cancelado.' })
      }

      // 2) Escolhe a assinatura ATIVA (ou pendente) mais recente
      let activeSub = null
      try {
        const parsed = JSON.parse(listRes.raw)
        const items = (parsed && parsed.data) || []
        for (let i = 0; i < items.length; i++) {
          const s = items[i]
          const st = String(s.status || '').toUpperCase()
          if (st === 'ACTIVE' || st === 'PENDING') {
            activeSub = s
            if (st === 'ACTIVE') break
          }
        }
      } catch (parseErr) {
        console.log('[Asaas AdminCancel] Resposta inválida da Asaas:', parseErr)
        return e.json(502, { error: 'Resposta inválida do gateway Asaas. Nada foi cancelado.' })
      }

      if (!activeSub || !activeSub.id) {
        return e.json(400, {
          error: 'Nenhuma assinatura ativa encontrada na Asaas para este usuário.',
        })
      }

      // 3) Pede o cancelamento à Asaas (fail-closed: só marca local se 2xx)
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
        console.log('[Asaas AdminCancel] Falha no POST subscription:', cancelErr)
        return e.json(502, { error: 'Falha na comunicação com o gateway Asaas. Status mantido.' })
      }
      if (cancelRes.statusCode < 200 || cancelRes.statusCode >= 300) {
        console.log('[Asaas AdminCancel] Asaas recusou o cancelamento:', cancelRes.raw)
        return e.json(502, {
          error: 'A Asaas recusou o cancelamento. Assinatura mantida como está.',
        })
      }

      // 4) Asaas confirmou: marca localmente
      user.set('subscription_cancelled', true)
      e.app.save(user)

      console.log(
        '[Asaas AdminCancel] Assinatura cancelada pelo admin',
        admin.id,
        'para o usuário',
        user.id,
      )
      return e.json(200, {
        ok: true,
        subscriptionId: String(activeSub.id || ''),
        plan: plan,
        userId: user.id,
      })
    } catch (err) {
      console.log('[Asaas AdminCancel] Erro:', err)
      return e.json(500, { error: 'Falha ao processar cancelamento admin' })
    }
  },
  $apis.requireAuth(),
)
