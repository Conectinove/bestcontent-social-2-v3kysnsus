/// <reference path="../pb_data/types.d.ts" />
// =========================================================================
// 0288 — Templates prontos de certificado (pedido do usuário).
//
// Dois campos novos na coleção certificate_layout (0287):
//  - template: id do template escolhido nos Labs (classic, modern, minimal,
//    elegant, corporate, premium). Vazio = layout clássico do código.
//  - frame_style: estilo da moldura do certificado (double | solid | side-band
//    | ornate | header-bar | dark). O seletor de templates preenche os dois;
//    o admin pode trocar a moldura isoladamente depois.
//
// Migração idempotente: só roda quando o campo não existe ainda. Os campos
// de texto são OPCIONAIS (sem required) para não rejeitar registros antigos.
// =========================================================================

migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('certificate_layout')

    if (!col.fields.getByName('template')) {
      col.fields.add(new TextField({ name: 'template', max: 40 }))
    }
    if (!col.fields.getByName('frame_style')) {
      col.fields.add(new TextField({ name: 'frame_style', max: 20 }))
    }

    app.save(col)
    console.log('0288: campos template + frame_style adicionados a certificate_layout')
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('certificate_layout')
      if (col.fields.getByName('template')) col.fields.removeByName('template')
      if (col.fields.getByName('frame_style')) col.fields.removeByName('frame_style')
      app.save(col)
      console.log('0288 (down): campos template/frame_style removidos')
    } catch (_) {
      // coleção não existe — nada a fazer
    }
  },
)
