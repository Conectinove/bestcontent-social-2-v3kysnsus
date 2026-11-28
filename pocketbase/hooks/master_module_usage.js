/// <reference path="../pb_data/types.d.ts" />
/**
 * Hook do Controle Global (0.0.334) — uso de módulos + notificação de acesso.
 *
 * onRecordCreate('master_module_usage'):
 *  - grava master_module_logs (action 'acesso') para o dono do catálogo;
 *  - se o dono tiver master_module_settings.module_access_notify = true,
 *    cria notification {user: dono, type: 'module_access'} — exceto quando o
 *    próprio dono acessou (não se notifica a si mesmo).
 *
 * Regra da casa (JSVM): toda a lógica vive INLINE dentro do callback —
 * funções de nível superior NÃO são visíveis nos callbacks (erro
 * 'Hook scoping error' da v0.0.188).
 */
onRecordAfterCreateSuccess((e) => {
  const record = e.record
  const ownerId = record.getString('owner')
  const actorId = record.getString('user')
  const moduleKey = record.getString('module_key')
  const actorName = record.getString('actor_name') || 'Um usuário'
  const action = record.getString('action') || 'open'

  // 1) Log de auditoria (mesma coleção do hook master_module_logs.js).
  try {
    let moduleTitle = moduleKey
    try {
      const mod = $app.findFirstRecordByFilter(
        'master_modules',
        'owner = {:owner} && key = {:key}',
        { owner: ownerId, key: moduleKey },
      )
      if (mod) moduleTitle = mod.getString('title') || moduleKey
    } catch (_) {}

    const logsCol = $app.findCollectionByNameOrId('master_module_logs')
    const log = new Record(logsCol)
    log.set('owner', ownerId)
    log.set('module', moduleTitle)
    log.set('module_title', moduleTitle)
    log.set('module_key', moduleKey)
    log.set('action', 'acesso')
    log.set('details', 'Módulo acessado (' + action + ') por ' + actorName)
    log.set('by', actorId)
    log.set('by_name', actorName)
    $app.save(log)
  } catch (err) {
    console.log('master_module_usage: falha ao gravar log: ' + err)
  }

  // 2) Notificação de acesso — só quando o dono ligou o aviso e não é ele mesmo.
  try {
    if (!ownerId || ownerId === actorId) return e.next()
    let settings = null
    try {
      settings = $app.findFirstRecordByFilter('master_module_settings', 'user = {:user}', {
        user: ownerId,
      })
    } catch (_) {
      settings = null
    }
    if (!settings || !settings.getBool('module_access_notify')) return e.next()

    let moduleTitle = moduleKey
    try {
      const mod2 = $app.findFirstRecordByFilter(
        'master_modules',
        'owner = {:owner} && key = {:key}',
        { owner: ownerId, key: moduleKey },
      )
      if (mod2) moduleTitle = mod2.getString('title') || moduleKey
    } catch (_) {}

    const notifCol = $app.findCollectionByNameOrId('notifications')
    const notif = new Record(notifCol)
    notif.set('user', ownerId)
    notif.set('type', 'module_access')
    notif.set('message', 'Acesso a módulo: ' + actorName + ' acessou "' + moduleTitle + '".')
    notif.set('actor_name', actorName)
    notif.set('is_read', false)
    $app.save(notif)
  } catch (err) {
    console.log('master_module_usage: falha ao notificar: ' + err)
  }

  return e.next()
}, 'master_module_usage')
