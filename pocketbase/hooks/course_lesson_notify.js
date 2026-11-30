///
// hooks/course_lesson_notify.js — Notifica alunos quando o admin ADICIONA
// uma aula nova (item novo no campo json `items`) a um curso.
//
// Padrão do projeto (master_module_changes.js): hook server-side onRecordUpdate,
// compara o estado antes/depois e cria records em notifications
// ("Nova aula disponível"). Roda no servidor — mais robusto que depender do
// client (o aluno recebe a notificação mesmo que o admin salve por outro lugar).
//
// IMPORTANTE (JSVM v0.23+): o handler é async e chama `await e.next()` ANTES
// da lógica — sem e.next() o PocketBase pula a escrita do record enquanto a
// API responde sucesso (warn visto nos logs em 2026-11-30). O estado "antes"
// é capturado de e.original antes do next().
//
// Idempotente por aluno: só cria a notificação se ainda não existir uma com o
// mesmo (user, type='new_lesson', message) — evita duplicar no re-save.
onRecordUpdate(async (e) => {
  const record = e.record
  if (!record) {
    e.next()
    return
  }

  const before = e.original
  const oldItems = before ? before.get('items') : null
  const newItems = record.get('items') || []
  const oldList = Array.isArray(oldItems) ? oldItems : []
  const newList = Array.isArray(newItems) ? newItems : []

  // Deixa a escrita acontecer PRIMEIRO; a notificação é pós-write.
  await e.next()

  if (newList.length === 0 || newList.length <= oldList.length) return

  const oldKeys = {}
  for (let i = 0; i < oldList.length; i++) {
    const it = oldList[i]
    if (it && it.key) oldKeys[it.key] = true
  }

  const addedTitles = []
  for (let i = 0; i < newList.length; i++) {
    const it = newList[i]
    if (it && it.key && !oldKeys[it.key] && it.title) {
      addedTitles.push(it.title)
    }
  }
  if (addedTitles.length === 0) return

  const courseId = record.id
  const courseTitle = record.get('title') || 'o curso'

  // Alunos com progresso no curso (coleção 0155)
  const students = []
  try {
    const rows = $app.findRecordsByFilter(
      'course_progress',
      'course = {:course}',
      '-updated',
      200,
      0,
      { course: courseId },
    )
    for (let i = 0; i < rows.length; i++) {
      const progress = rows[i]
      const userId = progress.get('user')
      if (userId && students.indexOf(userId) === -1) students.push(userId)
    }
  } catch (err) {
    console.log('course_lesson_notify: falha ao buscar alunos: ' + err)
    return
  }
  if (students.length === 0) return

  const first = addedTitles[0]
  const message =
    addedTitles.length === 1
      ? 'Nova aula disponível em "' + courseTitle + '": ' + first
      : addedTitles.length +
        ' novas aulas disponíveis em "' +
        courseTitle +
        '", incluindo "' +
        first +
        '"'

  for (let i = 0; i < students.length; i++) {
    const userId = students[i]
    try {
      const existing = $app.findRecordsByFilter(
        'notifications',
        'user = {:user} && type = "new_lesson" && message = {:message}',
        '-created',
        1,
        0,
        { user: userId, message: message },
      )
      if (existing.length > 0) continue

      const notification = new Record($app.findCollectionByNameOrId('notifications'))
      notification.set('user', userId)
      notification.set('type', 'new_lesson')
      notification.set('message', message)
      notification.set('is_read', false)
      $app.save(notification)
    } catch (err) {
      console.log('course_lesson_notify: falha ao notificar ' + userId + ': ' + err)
    }
  }
}, 'ctlabs_courses')
