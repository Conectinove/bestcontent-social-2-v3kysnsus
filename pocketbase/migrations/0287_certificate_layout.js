/// <reference path="../pb_data/types.d.ts" />
// =========================================================================
// 0287 — Layout global dos certificados (personalização, pedido do usuário).
//
// Coleção nova certificate_layout: registro ÚNICO (singleton) com a
// configuração de layout de TODOS os certificados do portal — título, textos
// (abertura/rodapé), cores primária/de destaque, logo (URL), assinatura (URL),
// nome e cargo do assinante. Editada pelos admins no Labs, aba Cursos.
//
// Sem registro salvo, o app usa os padrões do código (layout clássico) —
// nada quebra para quem nunca configurou. Migração idempotente (no-op em
// banco vazio e quando a coleção já existe).
// Convenções da casa: objetos planos {name, type} no new Collection.
// =========================================================================

migrate(
  (app) => {
    let col = null
    try {
      col = app.findCollectionByNameOrId('certificate_layout')
    } catch (_) {
      col = null
    }
    if (col) return // já aplicada (idempotente)

    col = new Collection({
      name: 'certificate_layout',
      fields: [
        { name: 'title', type: 'text', max: 120 }, // ex.: "Certificado de Conclusão"
        { name: 'opening_text', type: 'text', max: 300 }, // ex.: "Certificamos que"
        { name: 'footer_text', type: 'text', max: 300 }, // rodapé livre (opcional)
        { name: 'primary_color', type: 'text', max: 20 }, // hex (#RRGGBB), vazio = tema
        { name: 'accent_color', type: 'text', max: 20 }, // hex, vazio = primary
        { name: 'logo_url', type: 'url' }, // logo no topo (URL de imagem)
        { name: 'signature_url', type: 'url' }, // imagem de assinatura (opcional)
        { name: 'signer_name', type: 'text', max: 120 }, // ex.: "Maria Souza"
        { name: 'signer_role', type: 'text', max: 120 }, // ex.: "Diretora de Ensino"
      ],
      indexes: ['CREATE UNIQUE INDEX idx_certificate_layout_singleton ON certificate_layout (id)'],
    })

    // Leitura por qualquer usuário logado (diálogo do certificado do aluno),
    // escrita só admin (painel dos Labs). Sem regra pública — a página de
    // verificação não usa esta coleção.
    col.listRule = "@request.auth.id != ''"
    col.viewRule = "@request.auth.id != ''"
    col.createRule = "@request.auth.id != '' && @request.auth.role = 'admin'"
    col.updateRule = "@request.auth.id != '' && @request.auth.role = 'admin'"
    col.deleteRule = "@request.auth.id != '' && @request.auth.role = 'admin'"

    app.save(col)
    console.log('0287: coleção certificate_layout criada (singleton de layout)')
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('certificate_layout')
      app.delete(col)
      console.log('0287 (down): certificate_layout removida')
    } catch (_) {
      // coleção não existe — nada a fazer
    }
  },
)
