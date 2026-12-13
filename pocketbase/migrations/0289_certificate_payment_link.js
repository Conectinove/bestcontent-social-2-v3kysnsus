/// <reference path="../pb_data/types.d.ts" />
// =========================================================================
// 0289 — Pagamento de certificado por LINK EXTERNO (decisão do usuário:
// "Link de pagamento manual" — sem gateway automático).
//
// Campos novos:
//  - certificate_layout (0287):
//      payment_url  (url, opcional)  — link externo de pagamento (Mercado Pago,
//                                      Stripe etc.). Vazio = cobrança OFF e o
//                                      comportamento atual (emissão direta) segue.
//      payment_note (text, opcional) — instruções mostradas ao aluno junto do botão.
//  - course_certificates (0156):
//      payment_required (bool)  — true quando o layout tinha payment_url na
//                                 emissão (congelado por certificado: mudar o
//                                 link depois não cobra quem já emitiu sem cobrança).
//      paid             (bool)  — admin marcou como pago (painel de emitidos).
//      paid_at          (date)  — quando o admin marcou.
//
// O certificado continua SENDO EMITIDO normalmente (código de verificação,
// notificação e layout) — muda só o ESTADO de cobrança mostrado ao aluno.
// Migração idempotente: cada campo só é adicionado se ainda não existir.
// =========================================================================

migrate(
  (app) => {
    // ---- certificate_layout: configuração global da cobrança ----
    const layout = app.findCollectionByNameOrId('certificate_layout')
    if (!layout.fields.getByName('payment_url')) {
      layout.fields.add(new URLField({ name: 'payment_url' }))
    }
    if (!layout.fields.getByName('payment_note')) {
      layout.fields.add(new TextField({ name: 'payment_note', max: 500 }))
    }
    app.save(layout)
    console.log('0289: campos payment_url + payment_note adicionados a certificate_layout')

    // ---- course_certificates: estado de pagamento por certificado ----
    const certs = app.findCollectionByNameOrId('course_certificates')
    if (!certs.fields.getByName('payment_required')) {
      certs.fields.add(new BoolField({ name: 'payment_required', presentable: false }))
    }
    if (!certs.fields.getByName('paid')) {
      certs.fields.add(new BoolField({ name: 'paid', presentable: false }))
    }
    if (!certs.fields.getByName('paid_at')) {
      certs.fields.add(new DateField({ name: 'paid_at' }))
    }
    app.save(certs)
    console.log('0289: campos payment_required + paid + paid_at adicionados a course_certificates')
  },
  (app) => {
    try {
      const layout = app.findCollectionByNameOrId('certificate_layout')
      if (layout.fields.getByName('payment_url')) layout.fields.removeByName('payment_url')
      if (layout.fields.getByName('payment_note')) layout.fields.removeByName('payment_note')
      app.save(layout)
    } catch (_) {
      // coleção não existe — nada a fazer
    }
    try {
      const certs = app.findCollectionByNameOrId('course_certificates')
      if (certs.fields.getByName('payment_required')) certs.fields.removeByName('payment_required')
      if (certs.fields.getByName('paid')) certs.fields.removeByName('paid')
      if (certs.fields.getByName('paid_at')) certs.fields.removeByName('paid_at')
      app.save(certs)
    } catch (_) {
      // coleção não existe — nada a fazer
    }
  },
)
