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

  cert.set('paid', paid)
  cert.set('paid_at', paid ? new Date().toISOString().replace('T', ' ') : '')
  $app.save(cert)

  return e.json(200, {
    success: true,
    code: cert.getString('code'),
    paid: cert.getBool('paid'),
    paid_at: cert.getString('paid_at') || '',
  })
})
