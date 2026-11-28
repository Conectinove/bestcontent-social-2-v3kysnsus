/// <reference path="../pb_data/types.d.ts" />
/**
 * Hook do Controle Global (0.0.336) — notificações de alteração de módulo e
 * de plano + leitura de eventos de uso pelo dono.
 *
 * 1) onRecordCreate/Update/Delete em master_modules: se o dono do catálogo
 *    (campo user) tiver master_module_settings.module_change_notify = true,
 *    cria notification {user: dono, type: 'module_change'} — exceto quando o
 *    próprio dono fez a ação (não se notifica a si mesmo).
 *
 * 2) POST /backend/v1/master/plan/apply (complementa o hook master_module_logs.js,
 *    que já grava o log): se o alvo do plano tiver (ou o autor tiver)
 *    plan_change_notify = true, cria notification type 'plan_change' para o
 *    dono/master — exceto quando o próprio autor aplicou.
 *    Este hook roda DEPOIS via e.next() — não registra handler duplicado.
 *
 * 3) onRecordAfterCreate/Update/DeleteSuccess em master_module_permissions:
 *    notifica o dono (type 'module_change') quando outra pessoa altera a
 *    permissão de um usuário em um módulo.
 *
 * 4) GET /backend/v1/master/module-usage: lista master_module_usage de TODOS
 *    os usuários cujo acesso o dono controla (via master_module_permissions),
 *    com filtro opcional ?user=. O client usa quando tem vínculos; o fallback
 *    é a listagem direta (regras do dono do record).
 *
 * Regra da casa (JSVM): toda a lógica vive INLINE dentro do callback —
 * funções de nível superior NÃO são visíveis nos callbacks ('Hook scoping
 * error' da v0.0.188).
 */

// --- 1) Alterações no catálogo de módulos ---------------------------------
// v0.0.339: além do sino, envia EMAIL para master_module_settings
// .change_alert_emails (respeitando module_change_notify e nunca notificando
// o próprio autor). Email INLINE no callback (regra do JSVM).

onRecordAfterCreateSuccess((e) => {
  try {
    const rec = e.record
    const ownerId = rec.getString('user')
    const actorId = e.auth && e.auth.id ? e.auth.id : ''
    // Sem e.auth = save server-side (ex.: aplicar plano, $app.save na rota
    // plan/apply): não notifica aqui (a rota emite 1 notificação 'plan_change'
    // consolidada) — evita N notificações por módulo aplicado.
    if (!e.auth) return e.next()
    if (!ownerId || ownerId === actorId) return e.next()
    let notify = false
    let alertEmails = []
    try {
      const s = $app.findFirstRecordByFilter('master_module_settings', 'user = {:u}', {
        u: ownerId,
      })
      if (s) {
        notify = s.getBool('module_change_notify')
        const raw = s.get('change_alert_emails')
        if (raw && raw.length) {
          for (let j = 0; j < raw.length; j++) {
            const v = String(raw[j] || '').trim()
            if (v && v.indexOf('@') > 0) alertEmails.push(v)
          }
        }
      }
    } catch (_) {}
    const actorName = e.auth && e.auth.get('name') ? e.auth.get('name') : 'Equipe'
    if (notify) {
      const notif = new Record($app.findCollectionByNameOrId('notifications'))
      notif.set('user', ownerId)
      notif.set('type', 'module_change')
      notif.set(
        'message',
        'Módulo criado: "' +
          rec.getString('title') +
          '" foi adicionado ao catálogo por ' +
          actorName +
          '.',
      )
      notif.set('actor_name', actorName)
      notif.set('is_read', false)
      $app.save(notif)
    }
    if (alertEmails.length > 0) {
      const html =
        '<p style="font-family:Arial,sans-serif;font-size:14px;">O módulo <b>' +
        rec.getString('title') +
        '</b> foi <b>criado</b> no catálogo por ' +
        actorName +
        '.</p><p style="font-family:Arial,sans-serif;font-size:12px;color:#777;">MidiaViva · Controle Global</p>'
      const message = new MailerMessage({
        fromMail: $app.settings().meta.senderAddress,
        fromName: $app.settings().meta.senderName,
        to: alertEmails.map(function (m) {
          return { address: m }
        }),
        subject: 'MidiaViva · Módulo criado: ' + rec.getString('title'),
        html: html,
      })
      $app.newMailClient().send(message)
    }
  } catch (err) {
    console.log('master_module_changes: create notify: ' + err)
  } finally {
    e.next()
  }
}, 'master_modules')

onRecordAfterUpdateSuccess((e) => {
  try {
    const rec = e.record
    const ownerId = rec.getString('user')
    const actorId = e.auth && e.auth.id ? e.auth.id : ''
    if (!e.auth) return e.next()
    if (!ownerId || ownerId === actorId) return e.next()
    // Só notifica quando algo de fato mudou (o toggle do próprio master também
    // dispara update — mas aí o autor É o dono e cai no return acima).
    const orig = rec.original()
    const fields = ['title', 'description', 'badge', 'link', 'category', 'sort_order', 'enabled']
    let changed = false
    for (let i = 0; i < fields.length; i++) {
      if (orig.get(fields[i]) != rec.get(fields[i])) {
        changed = true
        break
      }
    }
    if (!changed) return e.next()
    let notify = false
    let alertEmails = []
    try {
      const s = $app.findFirstRecordByFilter('master_module_settings', 'user = {:u}', {
        u: ownerId,
      })
      if (s) {
        notify = s.getBool('module_change_notify')
        const raw = s.get('change_alert_emails')
        if (raw && raw.length) {
          for (let j = 0; j < raw.length; j++) {
            const v = String(raw[j] || '').trim()
            if (v && v.indexOf('@') > 0) alertEmails.push(v)
          }
        }
      }
    } catch (_) {}
    if (!notify) return e.next()
    const origEnabled = rec.original().getBool('enabled')
    const newEnabled = rec.getBool('enabled')
    let what = 'atualizado'
    if (origEnabled !== newEnabled) what = newEnabled ? 'ativado' : 'desativado'
    const actorName = e.auth && e.auth.get('name') ? e.auth.get('name') : 'Equipe'
    const notif = new Record($app.findCollectionByNameOrId('notifications'))
    notif.set('user', ownerId)
    notif.set('type', 'module_change')
    notif.set(
      'message',
      'Módulo ' +
        what +
        ': "' +
        rec.getString('title') +
        '" foi ' +
        what +
        ' por ' +
        actorName +
        '.',
    )
    notif.set('actor_name', actorName)
    notif.set('is_read', false)
    $app.save(notif)
    if (alertEmails.length > 0) {
      const htmlUpd =
        '<p style="font-family:Arial,sans-serif;font-size:14px;">O módulo <b>' +
        rec.getString('title') +
        '</b> foi <b>' +
        what +
        '</b> por ' +
        actorName +
        '.</p><p style="font-family:Arial,sans-serif;font-size:12px;color:#777;">MidiaViva · Controle Global</p>'
      const messageUpd = new MailerMessage({
        fromMail: $app.settings().meta.senderAddress,
        fromName: $app.settings().meta.senderName,
        to: alertEmails.map(function (m) {
          return { address: m }
        }),
        subject: 'MidiaViva · Módulo ' + what + ': ' + rec.getString('title'),
        html: htmlUpd,
      })
      $app.newMailClient().send(messageUpd)
    }
  } catch (err) {
    console.log('master_module_changes: update notify: ' + err)
  } finally {
    e.next()
  }
}, 'master_modules')

onRecordAfterDeleteSuccess((e) => {
  try {
    const rec = e.record
    const ownerId = rec.getString('user')
    const actorId = e.auth && e.auth.id ? e.auth.id : ''
    if (!e.auth) return e.next()
    if (!ownerId || ownerId === actorId) return e.next()
    let notify = false
    let alertEmails = []
    try {
      const s = $app.findFirstRecordByFilter('master_module_settings', 'user = {:u}', {
        u: ownerId,
      })
      if (s) {
        notify = s.getBool('module_change_notify')
        const raw = s.get('change_alert_emails')
        if (raw && raw.length) {
          for (let j = 0; j < raw.length; j++) {
            const v = String(raw[j] || '').trim()
            if (v && v.indexOf('@') > 0) alertEmails.push(v)
          }
        }
      }
    } catch (_) {}
    if (!notify) return e.next()
    const actorName = e.auth && e.auth.get('name') ? e.auth.get('name') : 'Equipe'
    const notif = new Record($app.findCollectionByNameOrId('notifications'))
    notif.set('user', ownerId)
    notif.set('type', 'module_change')
    notif.set(
      'message',
      'Módulo excluído: "' +
        rec.getString('title') +
        '" foi removido do catálogo por ' +
        actorName +
        '.',
    )
    notif.set('actor_name', actorName)
    notif.set('is_read', false)
    $app.save(notif)
    if (alertEmails.length > 0) {
      const htmlDel =
        '<p style="font-family:Arial,sans-serif;font-size:14px;">O módulo <b>' +
        rec.getString('title') +
        '</b> foi <b>excluído</b> do catálogo por ' +
        actorName +
        '.</p><p style="font-family:Arial,sans-serif;font-size:12px;color:#777;">MidiaViva · Controle Global</p>'
      const messageDel = new MailerMessage({
        fromMail: $app.settings().meta.senderAddress,
        fromName: $app.settings().meta.senderName,
        to: alertEmails.map(function (m) {
          return { address: m }
        }),
        subject: 'MidiaViva · Módulo excluído: ' + rec.getString('title'),
        html: htmlDel,
      })
      $app.newMailClient().send(messageDel)
    }
  } catch (err) {
    console.log('master_module_changes: delete notify: ' + err)
  } finally {
    e.next()
  }
}, 'master_modules')

// --- 2) Plano aplicado a um usuário ----------------------------------------
// A notificação de plano vive INLINE na rota POST /backend/v1/master/plan/apply
// (hook master_module_logs.js): os saves lá são server-side ($app.save), então
// um onRecordAfterCreateSuccess em user_plans não teria e.auth para identificar
// o autor. Ver master_module_logs.js, final da rota.

// --- 3) Permissão de módulo alterada ---------------------------------------

onRecordAfterCreateSuccess((e) => {
  try {
    const perm = e.record
    const ownerId = perm.getString('owner')
    const actorId = e.auth && e.auth.id ? e.auth.id : ''
    if (!ownerId || ownerId === actorId) return e.next()
    let notify = false
    let alertEmails = []
    try {
      const s = $app.findFirstRecordByFilter('master_module_settings', 'user = {:u}', {
        u: ownerId,
      })
      if (s) {
        notify = s.getBool('module_change_notify')
        const raw = s.get('change_alert_emails')
        if (raw && raw.length) {
          for (let j = 0; j < raw.length; j++) {
            const v = String(raw[j] || '').trim()
            if (v && v.indexOf('@') > 0) alertEmails.push(v)
          }
        }
      }
    } catch (_) {}
    if (!notify) return e.next()
    let targetName = ''
    try {
      const target = $app.findRecordById('users', perm.getString('user'))
      targetName = target.getString('name') || target.getString('email')
    } catch (_) {}
    const access = perm.getString('access')
    const what = access === 'deny' ? 'bloqueado' : 'liberado'
    const actorName = e.auth && e.auth.get('name') ? e.auth.get('name') : 'Equipe'
    const notif = new Record($app.findCollectionByNameOrId('notifications'))
    notif.set('user', ownerId)
    notif.set('type', 'module_change')
    notif.set(
      'message',
      'Permissão de módulo: acesso ' +
        what +
        ' para ' +
        (targetName || 'um usuário') +
        ' no módulo "' +
        perm.getString('module_key') +
        '" por ' +
        actorName +
        '.',
    )
    notif.set('actor_name', actorName)
    notif.set('is_read', false)
    $app.save(notif)
    if (alertEmails.length > 0) {
      const htmlPerm =
        '<p style="font-family:Arial,sans-serif;font-size:14px;">Acesso <b>' +
        what +
        '</b> para ' +
        (targetName || 'um usuário') +
        ' no módulo <b>' +
        perm.getString('module_key') +
        '</b>, por ' +
        actorName +
        '.</p><p style="font-family:Arial,sans-serif;font-size:12px;color:#777;">MidiaViva · Controle Global</p>'
      const messagePerm = new MailerMessage({
        fromMail: $app.settings().meta.senderAddress,
        fromName: $app.settings().meta.senderName,
        to: alertEmails.map(function (m) {
          return { address: m }
        }),
        subject: 'MidiaViva · Permissão de módulo alterada',
        html: htmlPerm,
      })
      $app.newMailClient().send(messagePerm)
    }
  } catch (err) {
    console.log('master_module_changes: perm create notify: ' + err)
  } finally {
    e.next()
  }
}, 'master_module_permissions')

onRecordAfterDeleteSuccess((e) => {
  try {
    const perm = e.record
    const ownerId = perm.getString('owner')
    const actorId = e.auth && e.auth.id ? e.auth.id : ''
    if (!ownerId || ownerId === actorId) return e.next()
    let notify = false
    let alertEmails = []
    try {
      const s = $app.findFirstRecordByFilter('master_module_settings', 'user = {:u}', {
        u: ownerId,
      })
      if (s) {
        notify = s.getBool('module_change_notify')
        const raw = s.get('change_alert_emails')
        if (raw && raw.length) {
          for (let j = 0; j < raw.length; j++) {
            const v = String(raw[j] || '').trim()
            if (v && v.indexOf('@') > 0) alertEmails.push(v)
          }
        }
      }
    } catch (_) {}
    if (!notify) return e.next()
    let targetName = ''
    try {
      const target = $app.findRecordById('users', perm.getString('user'))
      targetName = target.getString('name') || target.getString('email')
    } catch (_) {}
    const actorName = e.auth && e.auth.get('name') ? e.auth.get('name') : 'Equipe'
    const notif = new Record($app.findCollectionByNameOrId('notifications'))
    notif.set('user', ownerId)
    notif.set('type', 'module_change')
    notif.set(
      'message',
      'Permissão de módulo: permissão individual de ' +
        (targetName || 'um usuário') +
        ' removida no módulo "' +
        perm.getString('module_key') +
        '" por ' +
        actorName +
        ' (volta ao estado global).',
    )
    notif.set('actor_name', actorName)
    notif.set('is_read', false)
    $app.save(notif)
    if (alertEmails.length > 0) {
      const htmlPermDel =
        '<p style="font-family:Arial,sans-serif;font-size:14px;">Permissão individual de ' +
        (targetName || 'um usuário') +
        ' <b>removida</b> no módulo <b>' +
        perm.getString('module_key') +
        '</b> (volta ao estado global), por ' +
        actorName +
        '.</p><p style="font-family:Arial,sans-serif;font-size:12px;color:#777;">MidiaViva · Controle Global</p>'
      const messagePermDel = new MailerMessage({
        fromMail: $app.settings().meta.senderAddress,
        fromName: $app.settings().meta.senderName,
        to: alertEmails.map(function (m) {
          return { address: m }
        }),
        subject: 'MidiaViva · Permissão de módulo removida',
        html: htmlPermDel,
      })
      $app.newMailClient().send(messagePermDel)
    }
  } catch (err) {
    console.log('master_module_changes: perm delete notify: ' + err)
  } finally {
    e.next()
  }
}, 'master_module_permissions')

// --- 4) Leitura de eventos de uso pelo dono --------------------------------

routerAdd('GET', '/backend/v1/master/module-usage', (e) => {
  const userId = e.auth && e.auth.id ? e.auth.id : ''
  if (!userId) return e.unauthorizedError('Autenticação necessária.')

  const q = e.requestInfo().query || {}
  const userFilter = String(q.user || '').trim()

  // Todos os usuários cujo acesso o dono controla (permissões por módulo).
  const perms = $app.findRecordsByFilter(
    'master_module_permissions',
    'owner = {:o}',
    '-created',
    2000,
    0,
    { o: userId },
  )
  const managedUsers = []
  const seen = {}
  for (let i = 0; i < perms.length; i++) {
    const u = perms[i].getString('user')
    if (u && !seen[u]) {
      seen[u] = true
      managedUsers.push(u)
    }
  }

  // Sempre inclui os eventos do próprio dono (catálogo dele).
  if (!seen[userId]) {
    seen[userId] = true
    managedUsers.push(userId)
  }

  const events = []
  for (let i = 0; i < managedUsers.length; i++) {
    if (userFilter && managedUsers[i] !== userFilter) continue
    let rows = []
    try {
      rows = $app.findRecordsByFilter('master_module_usage', 'user = {:u}', '-created', 2000, 0, {
        u: managedUsers[i],
      })
    } catch (_) {
      rows = []
    }
    for (let j = 0; j < rows.length; j++) {
      const r = rows[j]
      let actorName = r.getString('actor_name')
      let actorEmail = ''
      try {
        const actor = $app.findRecordById('users', r.getString('user'))
        if (!actorName) actorName = actor.getString('name')
        actorEmail = actor.getString('email')
      } catch (_) {}
      events.push({
        id: r.id,
        user: r.getString('user'),
        module_key: r.getString('module_key'),
        action: r.getString('action'),
        actor_name: actorName,
        user_email: actorEmail,
        created: r.getString('created'),
      })
    }
  }

  events.sort(function (a, b) {
    return a.created > b.created ? -1 : a.created < b.created ? 1 : 0
  })

  return e.json(200, { events: events.slice(0, 2000), managed_users: managedUsers })
})
