/// <reference path="../pb_data/types.d.ts" />
// 0163: moderação de comentários da comunidade — regras API de community_replies.
// Admin (users.role = "admin") pode editar/excluir comentários de QUALQUER usuário
// direto pela API; usuário comum continua limitado aos próprios comentários.
// Idempotente: sempre reescreve as rules para o estado desejado.
migrate(
  (app) => {
    const replies = app.findCollectionByNameOrId('community_replies')
    replies.updateRule = 'user = @request.auth.id || @request.auth.role = "admin"'
    replies.deleteRule = 'user = @request.auth.id || @request.auth.role = "admin"'
    app.save(replies)
  },
  (app) => {
    const replies = app.findCollectionByNameOrId('community_replies')
    replies.updateRule = 'user = @request.auth.id'
    replies.deleteRule = 'user = @request.auth.id'
    app.save(replies)
  },
)
