// =========================================================================
// 0286 — Revogação de certificados (course_certificates, 0156).
//
// Campos novos:
//   revoked (bool, padrão false)  — nunca required (bool required só aceita true)
//   revoked_at (date)             — quando foi revogado
//   revoke_reason (text)          — motivo informado pelo admin (opcional)
//
// Idempotente: cada campo só é adicionado se ainda não existir. Aproveitamos
// para abrir update/delete ao admin server-side (users.role = 'admin') — hoje
// só o dono do registro pode alterar, e a revogação é uma ação administrativa
// (as rotas de revogação também validam admin no servidor, no hook
// certificate_revoke.js; a regra é defesa em profundidade).
// =========================================================================

migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('course_certificates')

    if (!col.fields.getByName('revoked')) {
      col.fields.add(new BoolField({ name: 'revoked', presentable: false }))
    }
    if (!col.fields.getByName('revoked_at')) {
      col.fields.add(new DateField({ name: 'revoked_at' }))
    }
    if (!col.fields.getByName('revoke_reason')) {
      col.fields.add(new TextField({ name: 'revoke_reason', max: 500 }))
    }

    // Admin server-side também pode atualizar (revogar/reativar) e excluir.
    const updateRule =
      "@request.auth.id != '' && (user = @request.auth.id || @request.auth.role = 'admin')"
    const deleteRule =
      "@request.auth.id != '' && (user = @request.auth.id || @request.auth.role = 'admin')"
    if (col.updateRule !== updateRule) col.updateRule = updateRule
    if (col.deleteRule !== deleteRule) col.deleteRule = deleteRule

    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('course_certificates')

    if (col.fields.getByName('revoked')) col.fields.removeByName('revoked')
    if (col.fields.getByName('revoked_at')) col.fields.removeByName('revoked_at')
    if (col.fields.getByName('revoke_reason')) col.fields.removeByName('revoke_reason')
    col.updateRule = "@request.auth.id != '' && user = @request.auth.id"
    col.deleteRule = "@request.auth.id != '' && user = @request.auth.id"
    app.save(col)
  },
)
