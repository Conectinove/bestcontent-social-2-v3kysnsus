// =========================================================================
// Hook master_module_logs.js — logs automáticos de alterações em
// master_modules (migration 0136) + rota para aplicar um plano a um usuário.
//
// - onRecordCreate/update/delete em master_modules: grava master_module_logs
//   (migration 0137) com o que mudou, quem fez e quando. Toda a lógica é
//   INLINE dentro do callback (limitação de scoping do JSVM — funções de
//   nível superior NÃO são visíveis nos callbacks; 'Hook scoping error').
// - POST /backend/v1/master/plan/apply: vincula um usuário a um plano e
//   copia o conjunto de módulos do plano para o catálogo do usuário
//   (cria/remove records em master_modules do ALVO). Escrita pelo dono do
//   plano (usuário master) autenticado. Também cria a notificação de plano
//   (type 'plan_change') para o dono — v0.0.336.
// =========================================================================

onRecordAfterCreateSuccess((e) => {
  try {
    const rec = e.record
    const byName = e.auth && e.auth.get('name') ? e.auth.get('name') : ''
    const log = new Record($app.findCollectionByNameOrId('master_module_logs'))
    log.set('owner', rec.getString('user'))
    log.set('module', rec.id)
    log.set('module_title', rec.getString('title'))
    log.set('module_key', rec.getString('key'))
    log.set('action', 'criar')
    log.set(
      'details',
      'Módulo "' +
        rec.getString('title') +
        '" criado (categoria ' +
        rec.getString('category') +
        ').',
    )
    if (e.auth && e.auth.id) log.set('by', e.auth.id)
    log.set('by_name', byName)
    $app.save(log)
  } finally {
    e.next()
  }
}, 'master_modules')

onRecordAfterUpdateSuccess((e) => {
  try {
    const rec = e.record
    const changes = []
    // Toda a lógica inline no callback (limitação de scoping do JSVM).
    const fields = [
      ['title', 'Nome'],
      ['description', 'Descrição'],
      ['badge', 'Tag'],
      ['link', 'Rota'],
      ['category', 'Categoria'],
      ['sort_order', 'Ordem'],
    ]
    for (let i = 0; i < fields.length; i++) {
      const f = fields[i]
      if (rec.original().get(f[0]) != rec.get(f[0])) {
        changes.push(f[1] + ': "' + rec.original().get(f[0]) + '" → "' + rec.get(f[0]) + '"')
      }
    }
    const origEnabled = rec.original().getBool('enabled')
    const newEnabled = rec.getBool('enabled')
    let action = 'editar'
    if (origEnabled !== newEnabled) {
      action = newEnabled ? 'ativar' : 'desativar'
    }
    if (changes.length === 0 && action === 'editar') return e.next()

    const byName = e.auth && e.auth.get('name') ? e.auth.get('name') : ''
    const log = new Record($app.findCollectionByNameOrId('master_module_logs'))
    log.set('owner', rec.getString('user'))
    log.set('module', rec.id)
    log.set('module_title', rec.getString('title'))
    log.set('module_key', rec.getString('key'))
    log.set('action', action)
    log.set('details', changes.length > 0 ? changes.join('; ') : '')
    if (e.auth && e.auth.id) log.set('by', e.auth.id)
    log.set('by_name', byName)
    $app.save(log)
  } finally {
    e.next()
  }
}, 'master_modules')

onRecordAfterDeleteSuccess((e) => {
  try {
    const rec = e.record
    const byName = e.auth && e.auth.get('name') ? e.auth.get('name') : ''
    const log = new Record($app.findCollectionByNameOrId('master_module_logs'))
    log.set('owner', rec.getString('user'))
    log.set('module', rec.id)
    log.set('module_title', rec.getString('title'))
    log.set('module_key', rec.getString('key'))
    log.set('action', 'excluir')
    log.set('details', 'Módulo "' + rec.getString('title') + '" excluído do catálogo.')
    if (e.auth && e.auth.id) log.set('by', e.auth.id)
    log.set('by_name', byName)
    $app.save(log)
  } finally {
    e.next()
  }
}, 'master_modules')

// POST /backend/v1/master/plan/apply — aplica o conjunto de módulos de um
// plano ao catálogo de um usuário-alvo (autenticado = dono do plano).
routerAdd('POST', '/backend/v1/master/plan/apply', (e) => {
  const userId = e.auth && e.auth.id ? e.auth.id : ''
  if (!userId) return e.unauthorizedError('Autenticação necessária.')

  const body = e.requestInfo().body || {}
  const planId = String(body.planId || '').trim()
  const targetUserId = String(body.userId || '').trim()
  if (!planId) return e.badRequest('Plano não informado.')
  if (!targetUserId) return e.badRequest('Usuário alvo não informado.')

  let plan = null
  try {
    plan = $app.findRecordById('master_plans', planId)
  } catch (_) {
    return e.notFound('Plano não encontrado.')
  }
  if (plan.getString('owner') !== userId) {
    return e.forbidden('Só o dono do plano pode aplicá-lo.')
  }
  if (!plan.getBool('is_active')) {
    return e.badRequest('Este plano está inativo — ative-o antes de aplicar.')
  }

  let target = null
  try {
    target = $app.findRecordById('users', targetUserId)
  } catch (_) {
    return e.notFound('Usuário alvo não encontrado.')
  }

  // Chaves do plano (json array de strings).
  const rawModules = plan.get('modules') || []
  const planKeys = []
  for (let i = 0; i < rawModules.length; i++) {
    const k = String(rawModules[i] || '').trim()
    if (k) planKeys.push(k)
  }

  // Catálogo atual do usuário alvo.
  const existing = $app.findRecordsByFilter(
    'master_modules',
    'user = {:uid}',
    'sort_order',
    500,
    0,
    { uid: targetUserId },
  )
  const existingByKey = {}
  for (let i = 0; i < existing.length; i++) {
    existingByKey[existing[i].getString('key')] = existing[i]
  }

  const col = $app.findCollectionByNameOrId('master_modules')
  let created = 0
  let removed = 0
  const errors = []

  // 1. Remove módulos que o plano não inclui. O log individual fica por conta
  // do hook onRecordAfterDeleteSuccess em master_modules (dispara também em
  // $app.delete feito aqui, com e.auth = o master da rota).
  for (let i = 0; i < existing.length; i++) {
    const rec = existing[i]
    if (planKeys.indexOf(rec.getString('key')) === -1) {
      try {
        $app.delete(rec)
        removed += 1
      } catch (err) {
        errors.push('Falha ao remover "' + rec.getString('title') + '"')
      }
    }
  }

  // 2. Cria módulos do plano que o usuário ainda não tem.
  for (let i = 0; i < planKeys.length; i++) {
    const key = planKeys[i]
    if (existingByKey[key]) continue
    const record = new Record(col)
    record.set('user', targetUserId)
    record.set('key', key)
    record.set('title', key) // título provisório — master pode refinar depois
    record.set('description', 'Módulo aplicado pelo plano "' + plan.getString('name') + '".')
    record.set('badge', plan.getString('name'))
    record.set('category', 'sistema')
    // Copia os campos do módulo do CATÁLOGO DO DONO (título, descrição, etc.),
    // para o módulo aplicar-se com o mesmo conteúdo que o master configurou.
    let srcSortOrder = 0
    try {
      const srcRec = $app.findFirstRecordByFilter('master_modules', 'user = {:o} && key = {:k}', {
        o: userId,
        k: key,
      })
      srcSortOrder = srcRec.getInt('sort_order')
      record.set('title', srcRec.getString('title'))
      record.set('description', srcRec.getString('description'))
      record.set('badge', srcRec.getString('badge'))
      record.set('link', srcRec.getString('link'))
      record.set('category', srcRec.getString('category'))
      record.set('sort_order', srcRec.getInt('sort_order'))
    } catch (_) {
      // Dono não tem esse módulo — mantém os provisórios definidos acima.
    }
    record.set('enabled', true)
    if (srcSortOrder > 0) record.set('sort_order', srcSortOrder)
    try {
      $app.save(record)
      created += 1
    } catch (err) {
      errors.push('Falha ao criar módulo "' + key + '"')
    }
  }

  // 3. Vincula o usuário ao plano (upsert em user_plans).
  let link = null
  try {
    link = $app.findFirstRecordByFilter('user_plans', 'owner = {:o} && user = {:u}', {
      o: userId,
      u: targetUserId,
    })
  } catch (_) {
    link = null
  }
  if (link) {
    link.set('plan', planId)
    $app.save(link)
  } else {
    const linkRec = new Record($app.findCollectionByNameOrId('user_plans'))
    linkRec.set('owner', userId)
    linkRec.set('user', targetUserId)
    linkRec.set('plan', planId)
    linkRec.set('note', 'Aplicado via painel do Usuário Master.')
    $app.save(linkRec)
  }

  // Log da aplicação do plano.
  const applyLog = new Record($app.findCollectionByNameOrId('master_module_logs'))
  applyLog.set('owner', targetUserId)
  applyLog.set('module', '')
  applyLog.set('module_title', 'Plano: ' + plan.getString('name'))
  applyLog.set('module_key', '')
  applyLog.set('action', 'importar')
  applyLog.set(
    'details',
    'Plano "' +
      plan.getString('name') +
      '" aplicado: ' +
      created +
      ' módulo(s) criado(s), ' +
      removed +
      ' removido(s).',
  )
  if (e.auth && e.auth.id) applyLog.set('by', e.auth.id)
  applyLog.set('by_name', e.auth && e.auth.get('name') ? e.auth.get('name') : '')
  $app.save(applyLog)

  // Notificação de mudança de plano (sino do dono/master). INLINE no callback
  // (regra do JSVM); não notifica o próprio autor da ação. v0.0.339: também
  // envia EMAIL (change_alert_emails + plan_change_notify).
  try {
    if (targetUserId !== userId) {
      let planNotify = false
      let planAlertEmails = []
      try {
        const s = $app.findFirstRecordByFilter('master_module_settings', 'user = {:u}', {
          u: userId,
        })
        if (s) {
          planNotify = s.getBool('plan_change_notify')
          const raw = s.get('change_alert_emails')
          if (raw && raw.length) {
            for (let j = 0; j < raw.length; j++) {
              const v = String(raw[j] || '').trim()
              if (v && v.indexOf('@') > 0) planAlertEmails.push(v)
            }
          }
        }
      } catch (_) {}
      if (planNotify) {
        const targetName = target.getString('name') || target.getString('email')
        const notif = new Record($app.findCollectionByNameOrId('notifications'))
        notif.set('user', userId)
        notif.set('type', 'plan_change')
        notif.set(
          'message',
          'Plano aplicado: "' +
            plan.getString('name') +
            '" atribuído a ' +
            (targetName || 'um usuário') +
            ' (' +
            created +
            ' módulo(s) criado(s), ' +
            removed +
            ' removido(s)).',
        )
        notif.set('actor_name', e.auth && e.auth.get('name') ? e.auth.get('name') : 'Equipe')
        notif.set('is_read', false)
        $app.save(notif)
      }
      if (planAlertEmails.length > 0) {
        const targetNameMail = target.getString('name') || target.getString('email')
        const actorName = e.auth && e.auth.get('name') ? e.auth.get('name') : 'Equipe'
        const htmlPlan =
          '<p style="font-family:Arial,sans-serif;font-size:14px;">O plano <b>' +
          plan.getString('name') +
          '</b> foi <b>aplicado</b> a ' +
          (targetNameMail || 'um usuário') +
          ' por ' +
          actorName +
          ' (' +
          created +
          ' módulo(s) criado(s), ' +
          removed +
          ' removido(s)).</p><p style="font-family:Arial,sans-serif;font-size:12px;color:#777;">MidiaViva · Controle Global</p>'
        const messagePlan = new MailerMessage({
          fromMail: $app.settings().meta.senderAddress,
          fromName: $app.settings().meta.senderName,
          to: planAlertEmails.map(function (m) {
            return { address: m }
          }),
          subject: 'MidiaViva · Plano aplicado: ' + plan.getString('name'),
          html: htmlPlan,
        })
        $app.newMailClient().send(messagePlan)
      }
    }
  } catch (err) {
    console.log('master_module_logs: plan notify: ' + err)
  }

  return e.json(200, {
    success: true,
    created,
    removed,
    errors,
    linkedPlan: planId,
  })
})
