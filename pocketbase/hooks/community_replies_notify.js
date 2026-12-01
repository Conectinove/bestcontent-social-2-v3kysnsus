/// <reference path="../pb_data/types.d.ts" />
/**
 * Hook — Notificações de threads de comentários do Feed (/app/feed).
 *
 * Ao criar um comentário em community_replies:
 *  - resposta a um pai (parent_reply) → notificação type 'new_reply'
 *    para o autor do comentário pai;
 *  - @menções no texto (regex @([\p{L}\p{N}._-]+)/gu, resolvida por NOME
 *    normalizado — minúsculas, sem acento, mesma do frontend em
 *    src/lib/comment-mentions.ts) → type 'user_mention' para cada usuário
 *    mencionado.
 *
 * Não notifica o próprio autor; dedupe: o mesmo usuário não recebe duas
 * notificações pelo mesmo comentário.
 *
 * ATENÇÃO (limitação do JSVM — 'Hook scoping error' da v0.0.188):
 * callbacks de hook NÃO enxergam funções de nível superior — toda a lógica
 * vive inline dentro do corpo do callback.
 */
onRecordAfterCreateSuccess((e) => {
  try {
    var authorId = String(e.record.getString('user') || '')
    var content = String(e.record.getString('content') || '')
    var parentId = String(e.record.getString('parent_reply') || '')
    var authorName = ''
    try {
      authorName = $app.findRecordById('users', authorId).getString('name') || 'Alguém'
    } catch (_) {
      authorName = 'Alguém'
    }
    if (!authorName) authorName = 'Alguém'

    var snippet = content ? String(content).slice(0, 120) : '(sem texto)'

    // ---------- normalização de nome (mesma do frontend) ----------
    // minúsculas + NFD + remove diacríticos (manual: \p{M} em range Unicode)
    var normalizeName = function (s) {
      var out = String(s || '').toLowerCase()
      var decomposed = ''
      try {
        decomposed = out.normalize('NFD')
      } catch (_) {
        decomposed = out
      }
      var result = ''
      for (var i = 0; i < decomposed.length; i++) {
        var ch = decomposed.charAt(i)
        var code = decomposed.charCodeAt(i)
        // remove combining diacritical marks U+0300..U+036F
        if (code >= 0x0300 && code <= 0x036f) continue
        result += ch
      }
      return result
    }

    // ---------- 1) resposta a um pai → new_reply ----------
    if (parentId) {
      var parentAuthorId = ''
      try {
        var parent = $app.findRecordById('community_replies', parentId)
        parentAuthorId = String(parent.getString('user') || '')
      } catch (_) {}
      if (parentAuthorId && parentAuthorId !== authorId) {
        try {
          var notifColReply = $app.findCollectionByNameOrId('notifications')
          var notifReply = new Record(notifColReply)
          notifReply.set('user', parentAuthorId)
          notifReply.set('type', 'new_reply')
          notifReply.set('actor_name', authorName)
          notifReply.set('message', authorName + ' respondeu seu comentário: ' + snippet)
          notifReply.set('is_read', false)
          $app.save(notifReply)
        } catch (err) {
          console.log('[community_replies_notify] falha ao notificar new_reply: ' + err)
        }
      }
    }

    // ---------- 2) @menções → user_mention ----------
    var mentioned = content.match(/@([\p{L}\p{N}._-]+)/gu) || []
    if (mentioned.length) {
      // índice nome normalizado -> id (primeiro usuário com o nome ganha,
      // mesmo critério do buildMentionIndex do frontend)
      var index = {}
      try {
        var users = $app.findRecordsByFilter('users', 'id != ""', '-updated', 200, 0)
        for (var u = 0; u < users.length; u++) {
          var name = normalizeName(users[u].getString('name'))
          if (name && !index[name]) index[name] = String(users[u].id)
        }
      } catch (_) {}

      var notified = {}
      for (var m = 0; m < mentioned.length; m++) {
        var raw = String(mentioned[m] || '').slice(1) // sem o '@'
        var targetId = index[normalizeName(raw)] || ''
        if (!targetId || targetId === authorId) continue
        if (notified[targetId]) continue // dedupe
        notified[targetId] = true

        try {
          var notifColMention = $app.findCollectionByNameOrId('notifications')
          var notifMention = new Record(notifColMention)
          notifMention.set('user', targetId)
          notifMention.set('type', 'user_mention')
          notifMention.set('actor_name', authorName)
          notifMention.set('message', authorName + ' mencionou você: ' + snippet)
          notifMention.set('is_read', false)
          $app.save(notifMention)
        } catch (err) {
          console.log('[community_replies_notify] falha ao notificar user_mention: ' + err)
        }
      }
    }
  } catch (err) {
    console.log('[community_replies_notify] erro: ' + err)
  }

  return e.next()
}, 'community_replies')
