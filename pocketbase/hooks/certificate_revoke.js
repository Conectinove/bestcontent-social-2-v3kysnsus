// =========================================================================
// Hook PÚBLICO+ADMIN de revogação de certificados (course_certificates, 0156).
//
// POST /backend/v1/certificates/revoke   (auth, body: { code, revoke: bool, reason?: string })
//   - Exige login e users.role = 'admin' (validado no servidor, fail-closed,
//     mesmo padrão de community_import_admin.js).
//   - revoke=true  -> marca revoked=true, revoked_at=agora, revoke_reason=motivo
//   - revoke=false -> reativa (revoked=false, limpa revoked_at e revoke_reason)
//   - Devolve o estado final: { success, certificate: { code, revoked, revoked_at, revoke_reason } }
//
// REGRA DURA DO JSVM: callbacks de rota rodam num pool separado e NÃO veem
// declarações de nível de topo. Toda lógica vive INLINE no callback. Não
// existe e.notFound/e.badRequest neste runtime — respostas de erro usam
// e.json(status, {...}) e e.unauthorizedError/e.forbiddenError existem
// (padrão de community_import_admin.js). Nunca for...of sobre Map.
// =========================================================================

routerAdd(
  'POST',
  '/backend/v1/certificates/revoke',
  (e) => {
    const userId = e.auth?.id
    if (!userId) return e.unauthorizedError('Autenticação necessária.')

    let me = null
    try {
      me = $app.findRecordById('users', userId)
    } catch (_) {
      return e.unauthorizedError('Sessão inválida.')
    }
    if (me.getString('role') !== 'admin') {
      return e.forbiddenError('Apenas administradores podem revogar certificados.')
    }

    const info = e.requestInfo()
    const body = (info && info.body) || {}
    const code = String(body.code || '')
      .trim()
      .toUpperCase()
    const doRevoke = body.revoke !== false
    let reason = String(body.reason || '').trim()
    if (reason.length > 500) reason = reason.substring(0, 500)

    // Mesmo formato validado na verificação pública: LEGC-XXXX-XXXX.
    if (!/^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code)) {
      return e.json(400, { error: 'Código de certificado inválido.' })
    }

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

    if (doRevoke) {
      cert.set('revoked', true)
      cert.set('revoked_at', new DateTime())
      cert.set('revoke_reason', reason)
    } else {
      cert.set('revoked', false)
      cert.set('revoked_at', null)
      cert.set('revoke_reason', '')
    }

    try {
      $app.save(cert)
    } catch (err) {
      console.log('[CertificateRevoke] Falha ao salvar revogação:', err)
      return e.json(500, { error: 'Não foi possível atualizar o certificado.' })
    }

    const revokedAt = cert.getDateTime('revoked_at')
    return e.json(200, {
      success: true,
      certificate: {
        code: cert.getString('code'),
        revoked: cert.getBool('revoked'),
        revoked_at: revokedAt && !revokedAt.isZero() ? revokedAt.string() : '',
        revoke_reason: cert.getString('revoke_reason'),
      },
    })
  },
  $apis.requireAuth(),
)
