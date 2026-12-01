///
/// CRON COURSE STUDY REMINDER (pedido 1) — roda diariamente às 9h (America/Sao_Paulo)
/// e envia um e-mail amigável para alunos com matrícula ativa que estão sem
/// concluir aulas há X dias (sem novo course_progress). Dedupe por
/// course_study_reminders (user+day, unique da migration 0171): nunca reenvia
/// no mesmo dia para o mesmo aluno.
///
/// Parâmetro editável: REMINDER_INTERVAL_DAYS (abaixo) — dias sem atividade
/// para disparar o lembrete. Padrão: 3 (a cada 3 dias sem atividade).
///
/// Regra da casa: a lógica fica INLINE no callback do cronAdd — o JSVM não
/// enxerga funções top-level de hooks (erro "Hook scoping error").
///

// ===== PARÂMETROS EDITÁVEIS =====
// Dias sem concluir nenhuma aula para o aluno receber o lembrete.
var REMINDER_INTERVAL_DAYS = 3
// Assunto do e-mail (prefixo do portal).
var REMINDER_EMAIL_SUBJECT = 'Sentimos sua falta! Continue seu curso no MidiaViva'

cronAdd('course_study_reminder_daily', '0 12 * * *', function () {
  var today = new Date().toISOString().slice(0, 10)
  var cutoff = new Date(Date.now() - REMINDER_INTERVAL_DAYS * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 19)
    .replace('T', ' ')

  // Matrículas ativas, com o curso publicado (para título/instrutor) e o aluno.
  var enrollments = $app.findRecordsByFilter(
    'course_enrollments',
    'active = true',
    '-created',
    500,
    0,
  )

  var sent = 0
  var skipped = 0

  for (var i = 0; i < enrollments.length; i++) {
    var enrollment = enrollments[i]

    var courseId = enrollment.get('course')
    var userId = enrollment.get('user')
    if (!courseId || !userId) {
      skipped++
      continue
    }

    // Dedupe: já enviou lembrete para este aluno hoje? (unique user+day)
    var dupes = $app.findRecordsByFilter(
      'course_study_reminders',
      "user = '" + userId + "' && reminder_day = '" + today + "'",
      '-created',
      1,
      0,
    )
    if (dupes.length > 0) {
      skipped++
      continue
    }

    // Último progresso do aluno neste curso (qualquer aula concluída).
    var lastProgress = null
    try {
      var progresses = $app.findRecordsByFilter(
        'course_progress',
        "user = '" + userId + "' && course = '" + courseId + "'",
        '-completed_at',
        1,
        0,
      )
      if (progresses.length > 0) lastProgress = progresses[0]
    } catch (e) {
      // course_progress pode não ter registro algum — aluno nunca começou.
    }

    // Aluno nunca concluiu aula nenhuma: usa a data da matrícula como referência.
    var lastActivityDate = null
    var percent = 0
    if (lastProgress) {
      var completedAt = lastProgress.get('completed_at')
      var created = lastProgress.get('created')
      lastActivityDate = completedAt || created
      var itemsDone = lastProgress.get('completed_items')
      if (itemsDone && itemsDone.length) {
        percent = Math.round(
          (itemsDone.length * 100) / Math.max(1, enrollment.get('total_items') || 1),
        )
      }
    } else {
      lastActivityDate = enrollment.get('created')
    }

    if (!lastActivityDate) {
      skipped++
      continue
    }

    var lastMs = new Date(lastActivityDate).getTime()
    var daysInactive = Math.floor((Date.now() - lastMs) / (24 * 60 * 60 * 1000))
    if (daysInactive < REMINDER_INTERVAL_DAYS) {
      skipped++
      continue
    }

    // Dados do curso e do aluno.
    var courseTitle = 'seu curso'
    var course = null
    try {
      course = $app.findRecordById('ctlabs_courses', courseId)
      courseTitle = course.get('title') || courseTitle
    } catch (e) {}

    var studentEmail = ''
    var studentName = ''
    try {
      var student = $app.findRecordById('users', userId)
      studentEmail = student.get('email')
      studentName = student.get('name') || student.email
    } catch (e) {
      skipped++
      continue
    }
    if (!studentEmail) {
      skipped++
      continue
    }

    var firstName = studentName.split(' ')[0]

    // ---------- E-MAIL ----------
    var html =
      '<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#1f2937">' +
      '<div style="background:linear-gradient(135deg,#7c3aed,#db2777);border-radius:16px 16px 0 0;padding:24px;text-align:center">' +
      '<h1 style="color:#fff;margin:0;font-size:22px">🎓 Sentimos sua falta, ' +
      firstName +
      '!</h1>' +
      '</div>' +
      '<div style="border:1px solid #e5e7eb;border-top:0;border-radius:0 0 16px 16px;padding:24px">' +
      '<p style="margin:0 0 12px">Faz <strong>' +
      daysInactive +
      ' dias</strong> que você não conclui uma nova aula de <strong>' +
      courseTitle +
      '</strong>.</p>' +
      '<p style="margin:0 0 12px">Você está em <strong style="color:#7c3aed">' +
      percent +
      '%</strong> do curso. Continue de onde parou — cada aula conta!</p>' +
      '<p style="margin:24px 0;text-align:center">' +
      '<a href="https://midiaviva.ai/app/meus-cursos" style="background:#7c3aed;color:#fff;padding:12px 24px;border-radius:12px;text-decoration:none;font-weight:bold;display:inline-block">Continuar meu curso</a>' +
      '</p>' +
      '<p style="margin:0;color:#6b7280;font-size:12px">Você recebeu este e-mail porque tem uma matrícula ativa no MidiaViva.ai.</p>' +
      '</div>' +
      '</div>'

    try {
      $app.newMailClient().send(
        new MailerMessage({
          from: $app.settings().meta.senderAddress,
          to: [{ address: studentEmail }],
          subject: REMINDER_EMAIL_SUBJECT,
          html: html,
        }),
      )
    } catch (e) {
      console.log('course_study_reminder: falha ao enviar para ' + studentEmail + ': ' + e)
      continue
    }

    // ---------- DEDUPE (gravar o envio de hoje) ----------
    try {
      var remindersCol = $app.findCollectionByNameOrId('course_study_reminders')
      var reminder = new Record(remindersCol)
      reminder.set('user', userId)
      reminder.set('course', courseId)
      reminder.set('reminder_day', today)
      reminder.set('percent_at_send', percent)
      reminder.set('days_inactive', daysInactive)
      $app.save(reminder)
      sent++
    } catch (e) {
      // Unique user+day falhou (corrida) — não conta como enviado.
      console.log('course_study_reminder: dedupe impediu reenvio: ' + e)
    }
  }

  console.log(
    'course_study_reminder: ' + sent + ' lembrete(s) enviado(s), ' + skipped + ' ignorado(s)',
  )
})
