// =========================================================================
// Hook PÚBLICO de verificação de certificados (course_certificates, 0156).
// As API rules da coleção exigem auth, e a página pública de verificação
// (/verificar-certificado) abre DESLOGADA — então expomos rotas de leitura
// pública que devolvem APENAS os campos seguros do certificado (nome do
// aluno, título do curso, data e código): nunca e-mail, telefone ou ids
// internos do aluno.
//
// GET /backend/v1/certificates/verify/{code} ->
//   200 { success: true, certificate: { user_name, course_title, code, issued_at, revoked..., paid... },
//         layout: { ...layout salvo pelos admins (0287), apenas campos de exibição } }
//   404 { error: "..." } — mesmo status/mensagem para código inexistente
//   (não revela se o formato é válido nem lista dados).
//
// GET /backend/v1/certificates/verify-by-name?name=Fulano ->
//   200 { success: true, results: [ { user_name, course_title, code, issued_at, revoked..., paid... } ],
//         layout: { ...mesmo layout público } }
//   Match PARCIAL e case-insensitive no user_name, limitado a 25 resultados.
//   Query vazia/curta -> lista vazia (sem erro, sem vazar dados).
//
// O layout (coleção certificate_layout, migration 0287) viaja junto para a
// página pública renderizar o cartão com a identidade configurada nos Labs
// (cores, logo, textos, assinatura). Lido via findFirst (singleton) — sem
// registro salvo, layout vem {} e o app usa os padrões do código. Só campos
// de EXIBIÇÃO são devolvidos: nunca ids internos, autor ou datas do layout.
//
// 0289 — pagamento por link externo: o estado de cobrança (payment_required,
// paid, paid_at) viaja junto na resposta pública. A URL e as instruções de
// pagamento NUNCA vão pela verificação (o aluno as vê logado no app) — na
// página pública só o estado amigável: pendente / pago.
//
// O LIKE (~) do SQLite só ignora caixa para ASCII, então nomes com acento
// ("José", "Daiane") não casavam. A coleção é pequena: pré-selecionamos com
// LIKE e filtramos EM JAVASCRIPT com toLocaleLowerCase('pt-BR') —
// case-insensitive de verdade para o alfabeto usado nos nomes dos alunos.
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

  // Estado de revogação (0286): revoked + quando/motivo, sem ids internos.
  const revokedAt = cert.getDateTime('revoked_at')
  // Estado de pagamento (0289): pendente quando emitido com cobrança ativa
  // e o admin ainda não marcou como pago.
  const paidAt = cert.getDateTime('paid_at')

  // Layout público (0287): findFirst pega o singleton se existir; só campos
  // de exibição. Falha silenciosa -> {} (a página usa os padrões do código).
  let layout = {}
  try {
    const layoutRecord = $app.findFirstRecordByFilter('certificate_layout', 'id != ""')
    if (layoutRecord) {
      layout = {
        title: layoutRecord.getString('title'),
        opening_text: layoutRecord.getString('opening_text'),
        footer_text: layoutRecord.getString('footer_text'),
        primary_color: layoutRecord.getString('primary_color'),
        accent_color: layoutRecord.getString('accent_color'),
        logo_url: layoutRecord.getString('logo_url'),
        signature_url: layoutRecord.getString('signature_url'),
        signer_name: layoutRecord.getString('signer_name'),
        signer_role: layoutRecord.getString('signer_role'),
        // 0288 — templates prontos: id do preset + estilo da moldura.
        template: layoutRecord.getString('template'),
        frame_style: layoutRecord.getString('frame_style'),
      }
    }
  } catch (_) {
    layout = {}
  }

  // Só campos públicos — sem e-mail, telefone ou ids internos do aluno.
  return e.json(200, {
    success: true,
    certificate: {
      user_name: cert.getString('user_name'),
      course_title: cert.getString('course_title'),
      code: cert.getString('code'),
      issued_at: issuedAt,
      revoked: cert.getBool('revoked'),
      revoked_at: revokedAt && !revokedAt.isZero() ? revokedAt.string() : '',
      revoke_reason: cert.getString('revoke_reason'),
      // 0289 — estado de cobrança (sem URL nem instruções).
      payment_required: cert.getBool('payment_required'),
      paid: cert.getBool('paid'),
      paid_at: paidAt && !paidAt.isZero() ? paidAt.string() : '',
    },
    layout: layout,
  })
})

// -----------------------------------------------------------------------
// Busca por NOME do aluno (pública, 0.0.498): ?name= parte do nome.
// -----------------------------------------------------------------------
routerAdd('GET', '/backend/v1/certificates/verify-by-name', (e) => {
  const name = (e.request.url.query().get('name') || '').trim()

  // Busca vazia ou curta demais: devolve lista vazia (sem erro, sem vazar dados).
  if (name.length < 2) {
    return e.json(200, { success: true, results: [] })
  }

  // Pré-seleção ampla via LIKE (~) para não carregar a coleção inteira; a
  // triagem fina (caixa + acentos via toLocaleLowerCase) é feita em JS.
  const needle = name.toLocaleLowerCase('pt-BR')

  let records = []
  try {
    records = $app.findRecordsByFilter(
      'course_certificates',
      "user_name != '' && user_name ~ {:name}",
      '-created',
      200,
      0,
      { name: name },
    )
  } catch (_) {
    return e.json(200, { success: true, results: [] })
  }

  const results = []
  for (let i = 0; i < records.length && results.length < 25; i++) {
    const cert = records[i]
    const stored = cert.getString('user_name')
    if (stored.toLocaleLowerCase('pt-BR').indexOf(needle) === -1) continue
    const completedAt = cert.getDateTime('completed_at')
    const issuedAt =
      completedAt && !completedAt.isZero() ? completedAt.string() : cert.created().string()
    const revokedAt = cert.getDateTime('revoked_at')
    const paidAt = cert.getDateTime('paid_at')
    // Só campos públicos — nunca e-mail, telefone ou ids internos.
    results.push({
      user_name: stored,
      course_title: cert.getString('course_title'),
      code: cert.getString('code'),
      issued_at: issuedAt,
      revoked: cert.getBool('revoked'),
      revoked_at: revokedAt && !revokedAt.isZero() ? revokedAt.string() : '',
      revoke_reason: cert.getString('revoke_reason'),
      // 0289 — estado de cobrança (sem URL nem instruções).
      payment_required: cert.getBool('payment_required'),
      paid: cert.getBool('paid'),
      paid_at: paidAt && !paidAt.isZero() ? paidAt.string() : '',
    })
  }

  // Mesmo layout público da rota por código (a página renderiza os resultados
  // de busca no cartão com a identidade configurada nos Labs).
  let layout = {}
  try {
    const layoutRecord = $app.findFirstRecordByFilter('certificate_layout', 'id != ""')
    if (layoutRecord) {
      layout = {
        title: layoutRecord.getString('title'),
        opening_text: layoutRecord.getString('opening_text'),
        footer_text: layoutRecord.getString('footer_text'),
        primary_color: layoutRecord.getString('primary_color'),
        accent_color: layoutRecord.getString('accent_color'),
        logo_url: layoutRecord.getString('logo_url'),
        signature_url: layoutRecord.getString('signature_url'),
        signer_name: layoutRecord.getString('signer_name'),
        signer_role: layoutRecord.getString('signer_role'),
        template: layoutRecord.getString('template'),
        frame_style: layoutRecord.getString('frame_style'),
      }
    }
  } catch (_) {
    layout = {}
  }

  return e.json(200, { success: true, results: results, layout: layout })
})
