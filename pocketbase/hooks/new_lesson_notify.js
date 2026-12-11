// =========================================================================
// Notificação de NOVA AULA publicada (type new_lesson).
//
// onRecordUpdate em ctlabs_courses: compara o JSON `items` (lista PLANA de
// aulas [{key, title, status, prerequisite}]) antes/depois (e.original) e,
// para cada aula que passou de rascunho → publicada (ou entrou já publicada),
// notifica os alunos INSCRITOS (course_enrollments) com type 'new_lesson'.
// Dedupe fino por (user, type, message) — a mensagem contém curso+aula, o que
// equivale ao dedupe por curso+aula+usuário. Não notifica o autor do curso.
//
// Padrão da casa: handler async com await e.next() ANTES da lógica; lógica
// INLINE no callback (o JSVM não vê funções top-level nem helpers externos
// dentro de hooks — v0.0.188); for...of sobre Map proibido — loops indexados;
// findRecordsByFilter não lança erro quando não acha — devolve lista vazia.
// Com o campo `link` (migration 0285) cada notificação grava também
// /app/cursos/:slug — o cliente navega por `link` quando presente.
// =========================================================================

onRecordUpdate(async (e) => {
  await e.next()

  try {
    const record = e.record
    if (!record) return
    if (record.getBool('is_published') !== true) return

    const authorId = String(record.get('user') || '')
    const courseTitle = String(record.get('title') || 'curso')
    const courseId = String(record.id || '')

    // ---- Helpers INLINE (o JSVM não resolve funções top-level em hooks) ----
    // Mapa key → {title} das aulas PUBLICADAS do JSON `items` do curso.
    const extractPublished = (itemsRaw) => {
      const titles = {}
      try {
        const items = JSON.parse(itemsRaw || '[]')
        for (let i = 0; i < items.length; i++) {
          const item = items[i] || {}
          if (item.status === 'publicada' && item.key)
            titles[String(item.key)] = String(item.title || item.key)
        }
      } catch (_) {
        /* json inválido → sem aulas publicadas */
      }
      return titles
    }

    // Aulas publicadas antes (original) e agora (novo JSON).
    const before = extractPublished(e.original ? e.original.get('items') : null)
    const after = extractPublished(record.get('items'))
    const fresh = []
    for (const key in after) {
      if (!before[key]) fresh.push(key)
    }
    if (fresh.length === 0) return

    // Alunos inscritos (course_enrollments — migration 0166).
    const enrollments = $app.findRecordsByFilter(
      'course_enrollments',
      'course = {:course}',
      '-created',
      1000,
      0,
      { course: courseId },
    )
    if (enrollments.length === 0) return

    // Link direto para a página do curso (migration 0285).
    const courseLink = '/app/cursos/' + String(record.get('slug') || courseId)

    let sent = 0
    for (let i = 0; i < fresh.length; i++) {
      const key = fresh[i]
      const lessonTitle = after[key] || key
      const message = ('Nova aula publicada em "' + courseTitle + '": ' + lessonTitle).slice(0, 600)

      for (let j = 0; j < enrollments.length; j++) {
        const userId = String(enrollments[j].get('user') || '')
        if (!userId || userId === authorId) continue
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
          const n = new Record($app.findCollectionByNameOrId('notifications'))
          n.set('user', userId)
          n.set('type', 'new_lesson')
          n.set('message', message)
          n.set('actor_name', 'Cursos MidiaViva')
          n.set('is_read', false)
          n.set('link', courseLink)
          $app.save(n)
          sent++
        } catch (err) {
          console.log('new_lesson (item): ' + err)
        }
      }
    }
    console.log(
      'new_lesson: ' +
        sent +
        ' notificação(ões) — ' +
        fresh.length +
        ' aula(s) nova(s) em "' +
        courseTitle +
        '"',
    )
  } catch (err) {
    console.warn('new_lesson (update): ' + err)
  }
}, 'ctlabs_courses')
