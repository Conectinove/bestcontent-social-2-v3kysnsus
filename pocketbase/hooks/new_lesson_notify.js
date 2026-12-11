// =========================================================================
// Notificação de NOVA AULA publicada (type new_lesson).
//
// onRecordUpdate em ctlabs_courses: compara o JSON de módulos antes/depois
// (e.original) e, para cada aula que passou de rascunho → publicada, notifica
// os alunos INSCRITOS (course_enrollments) com type 'new_lesson'.
// Dedupe fino por (user, type, message) — espelha new_course_notify.js.
// Não notifica o autor do curso.
//
// Padrão da casa: handler async com await e.next() ANTES da lógica; lógica
// INLINE no callback (o JSVM não vê funções top-level nem helpers externos
// dentro de hooks — v0.0.188); findRecordsByFilter não lança erro quando não
// acha — devolve lista vazia. O roteamento do sino é feito pelo campo `type`
// (new_lesson); a coleção notifications NÃO tem campo link.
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
    // Extrai as keys das aulas PUBLICADAS do JSON de módulos de um curso.
    const extractPublishedKeys = (modulesRaw) => {
      const keys = []
      try {
        const modules = JSON.parse(modulesRaw || '[]')
        for (let m = 0; m < modules.length; m++) {
          const lessons = (modules[m] && modules[m].lessons) || []
          for (let l = 0; l < lessons.length; l++) {
            const lesson = lessons[l] || {}
            if (lesson.status === 'publicada' && lesson.key) keys.push(String(lesson.key))
          }
        }
      } catch (_) {
        /* json inválido → sem aulas publicadas */
      }
      return keys
    }
    // Mapa key → título das aulas publicadas do JSON de módulos.
    const extractLessonTitles = (modulesRaw) => {
      const titles = {}
      try {
        const modules = JSON.parse(modulesRaw || '[]')
        for (let m = 0; m < modules.length; m++) {
          const lessons = (modules[m] && modules[m].lessons) || []
          for (let l = 0; l < lessons.length; l++) {
            const lesson = lessons[l] || {}
            if (lesson.status === 'publicada' && lesson.key)
              titles[String(lesson.key)] = String(lesson.title || lesson.key)
          }
        }
      } catch (_) {
        /* json inválido */
      }
      return titles
    }

    // Aulas publicadas antes (original) e agora (novo JSON).
    const before = extractPublishedKeys(e.original ? e.original.get('modules') : null)
    const after = extractPublishedKeys(record.get('modules'))
    const fresh = after.filter((k) => before.indexOf(k) === -1)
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

    // Título da aula: procurar no JSON de módulos pelo item com essa key.
    const lessons = extractLessonTitles(record.get('modules'))

    for (let i = 0; i < fresh.length; i++) {
      const key = fresh[i]
      const lessonTitle = lessons[key] || key
      const message = ('Nova aula em "' + courseTitle + '": ' + lessonTitle).slice(0, 600)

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
          $app.save(n)
        } catch (err) {
          console.log('new_lesson (item): ' + err)
        }
      }
    }
    console.log(
      'new_lesson: ' + fresh.length + ' aula(s) nova(s) notificada(s) em "' + courseTitle + '"',
    )
  } catch (err) {
    console.warn('new_lesson (update): ' + err)
  }
}, 'ctlabs_courses')
