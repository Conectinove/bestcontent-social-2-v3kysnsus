/**
 * 0280 — Preferência "Alertas de novos conteúdos".
 *
 * users.notify_new_content (bool, opcional): quando false, o hook
 * community_news_notify.js pula o usuário no fan-out de new_news.
 * Ausente/true = recebe (default ATIVADO, comportamento atual preservado).
 *
 * Idempotente: só adiciona o campo se não existir.
 */
migrate(
  (app) => {
    const usersCol = app.findCollectionByNameOrId('users')
    if (!usersCol.fields.getByName('notify_new_content')) {
      usersCol.fields.add(new BoolField({ name: 'notify_new_content' }))
      app.save(usersCol)
    }
  },
  (app) => {
    const usersCol = app.findCollectionByNameOrId('users')
    if (usersCol.fields.getByName('notify_new_content')) {
      usersCol.fields.removeByName('notify_new_content')
      app.save(usersCol)
    }
  },
)
