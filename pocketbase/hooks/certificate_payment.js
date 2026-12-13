// =========================================================================
// Hook ADMIN de pagamento de certificados por link externo (0289).
// Complementa certificate_revoke.js: muda o estado de cobrança do
// certificado, sem tocar em revoked (são estados independentes).
//
// POST /backend/v1/certificates/payment   (auth)
//   body: { code: 'LEGC-…', paid: true }            -> marca como pago
//         { code: 'LEGC-…', paid: false }           -> volta para pendente
//
// Validação de permissão NO SERVIDOR (igual ao revoke): só users.role='admin'
// altera o estado — a API rule da coleção deixa o próprio dono do registro
// atualizar, e o aluno NÃO pode se autodeclarar pago.
//
// Notificações ao aluno (type 'course_certificate', já no enum da coleção):
//   paid=true  -> "Pagamento confirmado! … liberado 🎉" com link /app/cursos/:slug
//   paid=false -> aviso de que voltou para pendente
// Dedupe: só notifica em TRANSIÇÃO de estado (paid anterior != novo) e, mesmo
// assim, só se não existir notificação IDÊNTICA NÃO LIDA para o mesmo evento
// (mesma message) — confirmar duas vezes seguidas não duplica.
//
// REGRA DURA DO JSVM: lógica INLINE no callback (pool separado não enxerga o
// nível de topo) e erros via e.json(status, { error }) — e.notFound NÃO existe.
// =========================================================================

routerAdd('POST', '/backend/v1/certificates/payment', (e) => {
  const userId = e.auth?.id
  if (!userId) return e.json(401, { error: 'Autenticação necessária.' })

  // Defesa extra (mesma do revoke): admin no snapshot gravado no token.
  const role = (e.auth?.get && e.auth.get('role')) || ''
  if (role !== 'admin') {
    return e.json(403, { error: 'Só administradores marcam o pagamento.' })
  }

  const body = e.requestInfo().body || {}
  const code = String(body.code || '')
    .trim()
    .toUpperCase()
  const paid = !!body.paid
  if (!code) return e.json(400, { error: 'Código do certificado não informado.' })

  let cert = null
  try {
    cert = $app.findFirstRecordByFilter('course_certificates', 'code = {:code}', { code: code })
  } catch (_) {
    cert = null
  }
  if (!cert) return e.json(404, { error: 'Certificado não encontrado.' })

  // Só notifica em TRANSIÇÃO de estado: confirmar duas vezes seguidas
  // (paid já era true) não gera notificação duplicada.
  const wasPaid = cert.getBool('paid')

  cert.set('paid', paid)
  cert.set('paid_at', paid ? new Date().toISOString().replace('T', ' ') : '')
  $app.save(cert)

  // ================= NOTIFICAÇÃO AO ALUNO ==============================
  // Dono do certificado: relation `user` (obrigatória). Curso: relation
  // `course` -> ctlabs_courses (slug para o link, título para a mensagem).
  if (paid !== wasPaid) {
    const studentId = String(cert.getString('user') || '')
    const courseId = String(cert.getString('course') || '')

    let courseTitle = String(cert.getString('course_title') || '')
    let courseSlug = ''
    if (courseId) {
      try {
        const course = $app.findRecordById('ctlabs_courses', courseId)
        if (!courseTitle) courseTitle = String(course.get('title') || '')
        courseSlug = String(course.get('slug') || '')
      } catch (_) {
        // curso removido — usa course_title do próprio certificado
      }
    }
    if (!courseTitle) courseTitle = 'o curso'

    const courseLink = courseSlug ? '/app/cursos/' + courseSlug : ''
    const message = paid
      ? ('Pagamento confirmado! Seu certificado de ' + courseTitle + ' está liberado 🎉').slice(
          0,
          600,
        )
      : (
          'Pagamento do certificado de ' +
          courseTitle +
          ' foi revertido — entre em contato se tiver dúvidas.'
        ).slice(0, 600)

    if (studentId) {
      try {
        const existing = $app.findRecordsByFilter(
          'notifications',
          'user = {:user} && type = "course_certificate" && message = {:message} && is_read = false',
          '-created',
          1,
          0,
          { user: studentId, message: message },
        )
        if (existing.length === 0) {
          const n = new Record($app.findCollectionByNameOrId('notifications'))
          n.set('user', studentId)
          n.set('type', 'course_certificate')
          n.set('message', message)
          n.set('actor_name', 'Cursos MidiaViva')
          n.set('is_read', false)
          if (courseLink) n.set('link', courseLink)
          $app.save(n)
          console.log(
            'certificate_payment: notificação (' +
              (paid ? 'pago' : 'pendente') +
              ') enviada ao aluno ' +
              studentId,
          )
        }
      } catch (err) {
        // Notificação é best-effort: não falha a resposta do admin.
        console.log('certificate_payment: falha ao notificar aluno ' + studentId + ' - ' + err)
      }
    }
  }

  return e.json(200, {
    success: true,
    code: cert.getString('code'),
    paid: cert.getBool('paid'),
    paid_at: cert.getString('paid_at') || '',
  })
})
