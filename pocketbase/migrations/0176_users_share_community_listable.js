/// <reference path="../pb_data/types.d.ts" />
//
// 0176: @menções no Feed — membros da comunidade visíveis ao autocomplete.
//
// As rules da 0110 deixam cada usuário ver só a si mesmo (salvo admin da org).
// O autocomplete de @menções do Feed (ReplyTree/MentionAutocomplete) lista
// usuários via listOrgMembers — com a regra antiga um usuário `member` (o caso
// real desta instância) via apenas a si mesmo e nunca sugeria ninguém.
//
// Aqui list/view passam a incluir também usuários que OPTARAM por aparecer na
// comunidade (users.share_community = true, campo de perfil desde a criação da
// coleção). Escrita (update) NÃO muda. E-mails continuam privados
// (emailVisibility=false no perfil). Idempotente: sempre reescreve as rules.
//
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('users')

    const adminBranch =
      '@request.auth.role = "admin" && (@request.auth.company != "" && (company = @request.auth.company || company = ""))'

    users.listRule = 'id = @request.auth.id || ' + adminBranch + ' || share_community = true'
    users.viewRule = 'id = @request.auth.id || ' + adminBranch + ' || share_community = true'

    app.save(users)
  },
  (app) => {
    // Revert: volta ao estado da 0110 (self + admin da org).
    const users = app.findCollectionByNameOrId('users')
    users.listRule =
      'id = @request.auth.id || @request.auth.role = "admin" && (@request.auth.company != "" && (company = @request.auth.company || company = ""))'
    users.viewRule =
      'id = @request.auth.id || @request.auth.role = "admin" && (@request.auth.company != "" && (company = @request.auth.company || company = ""))'
    app.save(users)
  },
)
