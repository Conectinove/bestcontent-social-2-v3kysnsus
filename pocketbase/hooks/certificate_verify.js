// =========================================================================
// Hook PÚBLICO de verificação de certificados (course_certificates, 0156).
// As API rules da coleção exigem auth, e a página pública de verificação
// (/verificar-certificado/:codigo) abre DESLOGADA — então expomos uma rota
// de leitura pública que devolve APENAS os campos seguros do certificado
// (nome do aluno, título do curso, data e código): nunca e-mail, telefone
// ou ids internos do aluno.
//
// GET /backend/v1/certificates/verify/{code} ->
//   200 { success: true, certificate: { user_name, course_title, code, issued_at } }
//   404 { error: "..." } — mesmo status/mensagem para código inexistente
//   (não revela se o formato é válido nem lista dados).
//
// REGRA DURA DO JSVM: callbacks de rota rodam num pool separado e NÃO veem
// declarações de nível de topo. Toda lógica vive INLINE no callback. Não
// existe e.notFound/e.badRequest neste runtime — respostas de erro usam
// e.json(status, {...}) (padrão dos outros hooks deste projeto).
// =========================================================================

routerAdd('GET', '/backend/v1/certificates/verify/{code}', (e) => {
  // Normaliza: trim + maiúsculas (os códigos são gerados em maiúsculas).
  const raw = (e.request.pathValue('code') || '').trim()
  if (!raw) return e.json(404, { error: 'Certificado não encontrado.' })

  // Formato esperado: LEGC-XXXX-XXXX (letras/números, sem ambíguos).
  if (!/^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/i.test(raw)) {
    return e.json(404, { error: 'Certificado não encontrado.' })
  }
  const code = raw.toUpperCase()

  let records = null
  try {
    records = $app.findRecordsByFilter(
      'course_certificates',
      'code = {:code}',
      '-completed_at',
      1,
      0,
      { code: code },
    )
  } catch (_) {
    return e.json(404, { error: 'Certificado não encontrado.' })
  }
  if (!records || records.length === 0) {
    return e.json(404, { error: 'Certificado não encontrado.' })
  }

  const cert = records[0]
  const completedAt = cert.getDateTime('completed_at')
  const issuedAt =
    completedAt && !completedAt.isZero() ? completedAt.string() : cert.created().string()

  // Só campos públicos — sem e-mail, telefone ou ids internos do aluno.
  return e.json(200, {
    success: true,
    certificate: {
      user_name: cert.getString('user_name'),
      course_title: cert.getString('course_title'),
      code: cert.getString('code'),
      issued_at: issuedAt,
    },
  })
})
