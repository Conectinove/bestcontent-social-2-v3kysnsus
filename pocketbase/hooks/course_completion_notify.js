// =========================================================================
// Notificação de CONCLUSÃO DE CURSO (type course_completed).
//
// onRecordUpdate em course_progress: quando o percent sobe para >= 100
// (recalculado no client ignorando aulas 'rascunho' — o campo percent do
// registro é a fonte de verdade):
//   1. O PRÓPRIO aluno recebe notificação na central (sino + /app/notificacoes),
//      com link direto para /app/cursos/:slug (campo notifications.link, 0285);
//   2. O PROFESSOR (dono do curso, ctlabs_courses.user) recebe notificação
//      "Aluno X concluiu o curso Y" — `instrutor` é texto livre, então o
//      user de autoria é quem recebe. Dedupe igual ao do aluno;
//   3. E-MAIL de parabéns ao aluno (e ao professor) — MailerMessage padrão
//      da casa, respeitando users.notif_email. SEM anexo (anexo exigiria
//      $filesystem.fileFromBytes); o corpo linka a página do curso.
//
// Regras de dedupe:
//  - Notificação do ALUNO por (user, type='course_completed', message);
//  - Notificação do PROFESSOR por (user, type='course_completed', message)
//    — message diferente da do aluno, dedupe independente;
//  - E-mail: disparado no MESMO momento da notificação in-app (mesmo guard
//    de dedupe), para não reenviar em re-save a 100%.
//
// Padrão da casa (new_lesson_notify.js / community_follow_notify.js):
// handler async com await e.next() ANTES da lógica; lógica INLINE no callback
// (o JSVM não vê funções de top-level em hooks — v0.0.188); loops indexados
// (for...of sobre Map é proibido em callbacks); findRecordsByFilter devolve
// lista vazia, não erro; findFirstRecordByFilter lança quando não encontra.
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

    // ---- Curso: título, slug e dono/professor ------------------------------
    let courseTitle = 'o curso'
    let courseSlug = ''
    let ownerId = ''
    try {
      const course = $app.findRecordById('ctlabs_courses', courseId)
      courseTitle = String(course.get('title') || 'o curso')
      courseSlug = String(course.get('slug') || '')
      ownerId = String(course.get('user') || '')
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

    // ---- Dados do aluno (nome/e-mail para notificação e e-mail) ------------
    let studentName = 'Um aluno'
    let studentEmail = ''
    let studentWantsEmail = true
    try {
      const student = $app.findRecordById('users', userId)
      studentName = String(student.get('name') || 'Um aluno')
      try {
        studentEmail = student.email()
      } catch (_) {
        studentEmail = String(student.get('email') || '')
      }
      try {
        studentWantsEmail = student.getBool('notif_email') !== false
      } catch (_) {
        studentWantsEmail = true
      }
    } catch (_) {
      studentName = 'Um aluno'
    }

    const courseLink = courseSlug ? '/app/cursos/' + courseSlug : ''

    // ================= 1. NOTIFICAÇÃO AO ALUNO ==============================
    const studentMessage = ('Parabéns! Você concluiu o curso 🎉 ' + courseTitle).slice(0, 600)

    let studentNotified = false
    const existingStudent = $app.findRecordsByFilter(
      'notifications',
      'user = {:user} && type = "course_completed" && message = {:message}',
      '-created',
      1,
      0,
      { user: userId, message: studentMessage },
    )
    if (existingStudent.length === 0) {
      const n = new Record($app.findCollectionByNameOrId('notifications'))
      n.set('user', userId)
      n.set('type', 'course_completed')
      n.set('message', studentMessage)
      n.set('actor_name', 'Cursos MidiaViva')
      n.set('is_read', false)
      if (courseLink) n.set('link', courseLink)
      $app.save(n)
      studentNotified = true
      console.log(
        'course_completed: notificação enviada ao aluno ' +
          userId +
          ' do curso "' +
          courseTitle +
          '" (link ' +
          (courseLink || '—') +
          ')',
      )
    }

    // ================= 2. NOTIFICAÇÃO AO PROFESSOR ==========================
    // `instrutor` de ctlabs_courses é TEXTO livre (sem relation de user), então
    // quem representa o professor é o dono do curso (campo user da autoria).
    if (ownerId && ownerId !== userId) {
      try {
        const ownerMessage = ('Aluno ' + studentName + ' concluiu o curso 🎓 ' + courseTitle).slice(
          0,
          600,
        )
        const existingOwner = $app.findRecordsByFilter(
          'notifications',
          'user = {:user} && type = "course_completed" && message = {:message}',
          '-created',
          1,
          0,
          { user: ownerId, message: ownerMessage },
        )
        if (existingOwner.length === 0) {
          const no = new Record($app.findCollectionByNameOrId('notifications'))
          no.set('user', ownerId)
          no.set('type', 'course_completed')
          no.set('message', ownerMessage)
          no.set('actor_name', 'Cursos MidiaViva')
          no.set('is_read', false)
          if (courseLink) no.set('link', courseLink)
          $app.save(no)
          console.log(
            'course_completed: professor ' + ownerId + ' notificado da conclusão de ' + studentName,
          )
        }
      } catch (ownerErr) {
        console.warn('course_completed (professor): ' + ownerErr)
      }
    }

    // ================= 3. E-MAIL DE PARABÉNS ================================
    // Só envia quando a notificação do aluno é nova (mesmo guard do dedupe),
    // para um re-save a 100% não reenviar e-mail.
    if (!studentNotified) return

    const esc = (s) =>
      String(s || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')

    const appOrigin = 'https://midiaviva.ai'
    const courseUrl = courseLink ? appOrigin + courseLink : appOrigin + '/app/meus-cursos'

    // ---- 3a. E-mail ao ALUNO ----------------------------------------------
    if (studentEmail && studentWantsEmail) {
      try {
        const html =
          '<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;">' +
          '<h2 style="color:#7c3aed;margin:0 0 4px;">🎉 Parabéns, ' +
          esc(studentName) +
          '!</h2>' +
          '<p style="color:#555;font-size:13px;margin:0 0 16px;">Cursos MidiaViva.ai</p>' +
          '<p style="color:#555;font-size:13px;margin:0 0 14px;">Você concluiu o curso <strong>' +
          esc(courseTitle) +
          '</strong>. Seu certificado de conclusão já está disponível na página do curso — baixe, imprima ou compartilhe.</p>' +
          '<p style="margin:14px 0 0;font-size:13px;"><a href="' +
          esc(courseUrl) +
          '" style="color:#7c3aed;font-weight:bold;">Ver curso e certificado →</a></p>' +
          '<p style="color:#999;font-size:11px;margin-top:16px;">E-mail automático de MidiaViva.ai.</p>' +
          '</div>'
        const message = new MailerMessage({
          fromMail: $app.settings().meta.senderAddress,
          fromName: $app.settings().meta.senderName,
          to: [{ address: studentEmail }],
          subject: ('Parabéns! Você concluiu o curso 🎉 ' + courseTitle).slice(0, 200),
          html: html,
        })
        $app.newMailClient().send(message)
        console.log('course_completed: e-mail de parabéns enviado ao aluno ' + studentEmail)
      } catch (mailErr) {
        console.warn('course_completed (e-mail aluno): ' + mailErr)
      }
    }

    // ---- 3b. E-mail ao PROFESSOR ------------------------------------------
    if (ownerId && ownerId !== userId) {
      let ownerEmail = ''
      let ownerName = 'professor'
      let ownerWantsEmail = true
      try {
        const owner = $app.findRecordById('users', ownerId)
        ownerName = String(owner.get('name') || 'professor')
        try {
          ownerEmail = owner.email()
        } catch (_) {
          ownerEmail = String(owner.get('email') || '')
        }
        try {
          ownerWantsEmail = owner.getBool('notif_email') !== false
        } catch (_) {
          ownerWantsEmail = true
        }
      } catch (_) {
        ownerEmail = ''
      }
      if (ownerEmail && ownerWantsEmail) {
        try {
          const html =
            '<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;">' +
            '<h2 style="color:#7c3aed;margin:0 0 4px;">🎓 Mais uma conclusão no seu curso</h2>' +
            '<p style="color:#555;font-size:13px;margin:0 0 16px;">Cursos MidiaViva.ai</p>' +
            '<p style="color:#555;font-size:13px;margin:0 0 14px;">Olá ' +
            esc(ownerName) +
            ', o aluno <strong>' +
            esc(studentName) +
            '</strong> concluiu 100% do curso <strong>' +
            esc(courseTitle) +
            '</strong>.</p>' +
            '<p style="margin:14px 0 0;font-size:13px;"><a href="' +
            esc(courseUrl) +
            '" style="color:#7c3aed;font-weight:bold;">Abrir página do curso →</a></p>' +
            '<p style="color:#999;font-size:11px;margin-top:16px;">E-mail automático de MidiaViva.ai.</p>' +
            '</div>'
          const message = new MailerMessage({
            fromMail: $app.settings().meta.senderAddress,
            fromName: $app.settings().meta.senderName,
            to: [{ address: ownerEmail }],
            subject: ('🎓 ' + studentName + ' concluiu o curso ' + courseTitle).slice(0, 200),
            html: html,
          })
          $app.newMailClient().send(message)
          console.log('course_completed: e-mail de conclusão enviado ao professor ' + ownerEmail)
        } catch (mailErr) {
          console.warn('course_completed (e-mail professor): ' + mailErr)
        }
      }
    }
  } catch (err) {
    console.warn('course_completed (update): ' + err)
  }
}, 'course_progress')
