//
// 0175 — REPARO dos campos de threads do Feed (/app/feed).
//
// A 0173 criou os índices idx_comm_replies_parent/idx_comm_replies_path mas os
// campos parent_reply/reply_path/likes_count NÃO chegaram ao banco vivo — e o
// enum notifications.type ficou sem 'new_reply'/'user_mention'. Causa raiz
// (documentada na 0161, mesma da 0158/0160):
//   - `typeField.type === 'select'` é SEMPRE falso no JSVM (o .type de um field
//     não é string) — o bloco do enum pulava silenciosamente;
//   - `try { fields.getByName(name) } catch` engoliu erros — a existência de
//     campo se verifica por TRUTHY, com loop sobre collection.fields.
//   - NENHUM try/catch engolindo erro: se falhar, o apply falha e aparece.
//
migrate(
  (app) => {
    // ---------- 1. community_replies: campos de aninhamento + likes ----------
    const replies = app.findCollectionByNameOrId('community_replies')

    const hasField = (collection, name) => {
      let found = false
      for (const f of collection.fields) {
        if (f.name === name) found = true
      }
      return found
    }

    if (!hasField(replies, 'parent_reply')) {
      replies.fields.add(
        new RelationField({
          name: 'parent_reply',
          required: false,
          collectionId: replies.id,
          maxSelect: 1,
          cascadeDelete: false,
        }),
      )
    }
    if (!hasField(replies, 'reply_path')) {
      replies.fields.add(new TextField({ name: 'reply_path', required: false, max: 500 }))
    }
    if (!hasField(replies, 'likes_count')) {
      replies.fields.add(new NumberField({ name: 'likes_count', required: false, onlyInt: true }))
    }
    app.save(replies)

    // ---------- 2. notifications.type: 'new_reply' + 'user_mention' ----------
    const notifCol = app.findCollectionByNameOrId('notifications')
    const typeField = notifCol.fields.getByName('type')
    if (!typeField) {
      throw new Error('0175: campo notifications.type não encontrado')
    }
    // NOTA: NÃO comparar typeField.type === 'select' — no JSVM .type não é string.
    // MUTAR values IN-PLACE com push() (reatribuir é ignorado silenciosamente).
    let changed = false
    const wanted = ['new_reply', 'user_mention']
    for (let i = 0; i < wanted.length; i++) {
      if (typeField.values.indexOf(wanted[i]) === -1) {
        typeField.values.push(wanted[i])
        changed = true
      }
    }
    if (changed) {
      app.save(notifCol)
    }
  },
  (app) => {
    // Down idempotente: remove só o que esta migration acrescentou.
    try {
      const replies = app.findCollectionByNameOrId('community_replies')
      const hasField = (name) => {
        let found = false
        for (const f of replies.fields) {
          if (f.name === name) found = true
        }
        return found
      }
      if (hasField('parent_reply')) replies.fields.removeByName('parent_reply')
      if (hasField('reply_path')) replies.fields.removeByName('reply_path')
      if (hasField('likes_count')) replies.fields.removeByName('likes_count')
      app.save(replies)
    } catch (_) {}
    try {
      const notifCol = app.findCollectionByNameOrId('notifications')
      const typeField = notifCol.fields.getByName('type')
      if (typeField) {
        const wanted = ['new_reply', 'user_mention']
        for (let i = wanted.length - 1; i >= 0; i--) {
          const idx = typeField.values.indexOf(wanted[i])
          if (idx !== -1) typeField.values.splice(idx, 1)
        }
        app.save(notifCol)
      }
    } catch (_) {}
  },
)
