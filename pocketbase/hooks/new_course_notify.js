// =========================================================================
// Notificação de NOVO CURSO publicado no catálogo (sino dos alunos).
//
// onRecordUpdate em ctlabs_courses: detecta a transição is_published
// false → true (via e.original) e notifica todos os usuários verificados
// com role = 'member' (alunos). Idempotente por curso (course_notified):
// o flag é marcado após o envio, e o dedupe fino é por (user, type,
// message) — espelha community_news_notify.js.
//
// Padrão da casa: handler async com await e.next() ANTES da lógica (sem
// isso o hook pula a escrita em silêncio); lógica INLINE no callback (o
// JSVM não vê funções de top-level dentro de hooks); findRecordsByFilter
// NÃO lança erro quando não acha — devolve lista vazia.
// =========================================================================

onRecordUpdate(async (e) => {
  await e.next()

  try {
    const record = e.record
    if (!record) return

    // Só interessa a transição não-publicado → publicado.
    const original = e.original
    const wasPublished = original ? original.getBool('is_published') === true : false
    const isPublished = record.getBool('is_published') === true
    if (wasPublished || !isPublished) return
    if (record.getBool('course_notified')) return

    const users = $app.findRecordsByFilter(
      'users',
      "verified = true && role = 'member'",
      '-created',
      500,
      0,
    )
    const authorId = String(record.get('user') || '')
    const courseTitle = String(record.get('title') || 'curso')
    const message = ('Novo curso publicado: ' + courseTitle).slice(0, 600)
    let sent = 0

    for (let i = 0; i < users.length; i++) {
      const u = users[i]
      if (u.id === authorId) continue
      try {
        const existing = $app.findRecordsByFilter(
          'notifications',
          'user = {:user} && type = "new_course" && message = {:message}',
          '-created',
          1,
          0,
          { user: u.id, message: message },
        )
        if (existing.length > 0) continue
        const n = new Record($app.findCollectionByNameOrId('notifications'))
        n.set('user', u.id)
        n.set('type', 'new_course')
        n.set('message', message)
        n.set('actor_name', 'Cursos MidiaViva')
        n.set('is_read', false)
        $app.save(n)
        sent++
      } catch (err) {
        console.log('new_course (item): ' + err)
      }
    }

    record.set('course_notified', true)
    $app.save(record)
    console.log('new_course: ' + sent + ' notificação(ões) para "' + courseTitle + '"')
  } catch (err) {
    console.warn('new_course (update): ' + err)
  }
}, 'ctlabs_courses')
