// =========================================================================
// Notificação de CONCLUSÃO DE CURSO (type course_completed).
//
// onRecordUpdate em course_progress: quando o percent sobe para >= 100
// (recalculado no client ignorando aulas 'rascunho' — o campo percent do
// registro é a fonte de verdade), o PRÓPRIO aluno que completou recebe
// uma notificação na central (sino + /app/notificacoes).
//
// Regras do pedido:
//  - Notifica SOMENTE o dono do progresso (nada de fan-out);
//  - Dedupe por (user, type='course_completed', message) — re-salvar o
//    progresso a 100% NÃO duplica;
//  - Certificado (course_certificates, migration 0156) não é gatilho:
//    ele é emitido pelo MESMO momento (client chama ensureCertificate quando
//    percent >= 100), então o progresso é a ÚNICA fonte de verdade — não há
//    como duplicar entre os dois gatilhos. Se um certificado existir e a
//    notificação não existir (ex.: emitido antes deste hook existir), o hook
//    ainda manda na primeira vez que o progresso é salvo a 100%.
//
// Padrão da casa (new_lesson_notify.js / community_news_notify.js):
// handler async com await e.next() ANTES da lógica (sem isso a escrita é
// pulada em silêncio); lógica INLINE no callback (o JSVM não vê funções de
// top-level em hooks — v0.0.188); loops indexados (for...of sobre Map é
// proibido em callbacks); findRecordsByFilter devolve lista vazia, não erro;
// findFirstRecordByFilter lança quando não encontra (usado p/ exigir matrícula).
// A coleção notifications NÃO tem campo link — o roteamento do sino é feito
// pelo campo `type` (course_completed) no Header/NotificationsPage.
// =========================================================================

onRecordUpdate(async (e) => {
  await e.next()

  try {
    const record = e.record
    if (!record) return
    if (record.get('percent') < 100) return

    const userId = String(record.get('user') || '')
    const courseId = String(record.get('course') || '')
    if (!userId || !courseId) return

    // Não notifica quando o percent já era 100 antes (re-save / re-check).
    const original = e.original
    if (original && original.get('percent') >= 100) return

    // Título do curso (fallback se o curso foi apagado depois).
    let courseTitle = 'o curso'
    try {
      const course = $app.findRecordById('ctlabs_courses', courseId)
      courseTitle = String(course.get('title') || 'o curso')
    } catch (_) {
      courseTitle = 'o curso'
    }

    // Só quem está matriculado (course_enrollments, migration 0166) recebe —
    // um progresso criado sem matrícula (API direta) não gera notificação.
    try {
      $app.findFirstRecordByFilter('course_enrollments', 'course = {:course} && user = {:user}', {
        course: courseId,
        user: userId,
      })
    } catch (_) {
      return
    }

    const message = ('Parabéns! Você concluiu o curso 🎉 ' + courseTitle).slice(0, 600)

    // Dedupe: já existe notificação de conclusão deste curso para este aluno?
    const existing = $app.findRecordsByFilter(
      'notifications',
      'user = {:user} && type = "course_completed" && message = {:message}',
      '-created',
      1,
      0,
      { user: userId, message: message },
    )
    if (existing.length > 0) return

    const n = new Record($app.findCollectionByNameOrId('notifications'))
    n.set('user', userId)
    n.set('type', 'course_completed')
    n.set('message', message)
    n.set('actor_name', 'Cursos MidiaViva')
    n.set('is_read', false)
    $app.save(n)
    console.log(
      'course_completed: notificação enviada ao aluno ' +
        userId +
        ' do curso "' +
        courseTitle +
        '"',
    )
  } catch (err) {
    console.warn('course_completed (update): ' + err)
  }
}, 'course_progress')
