// =========================================================================
// Notificação de novo seguidor (migration 0192: user_follows + enum
// notifications.type 'new_follower').
//
// A gravação do follow é feita pelo CLIENTE em user_follows (padrão
// community_likes). Este hook dispara APÓS o create e:
//   1. Cria notificação in-app (coleção notifications, type 'new_follower').
//   2. Envia e-mail "Você tem um novo seguidor" ao seguido (MailerMessage).
//
// Não notifica auto-follow (seguir a si mesmo).
// Toda lógica INLINE no callback — limitação de scoping do JSVM.
// =========================================================================

onRecordAfterCreateSuccess('user_follows', (e) => {
  const LOG = '[CommunityFollowNotify]'
  try {
    const rec = e.record
    const followerId = rec.getString('follower')
    const followingId = rec.getString('following')

    // Auto-follow: não notifica (e não deveria existir, mas garante).
    if (!followerId || !followingId || followerId === followingId) {
      return e.next()
    }

    // Dados do seguidor (nome para a notificação/e-mail) e do seguido.
    let followerName = 'Alguém'
    let followerEmail = ''
    let followingEmail = ''
    let followingName = ''
    let followingWantsEmail = true
    try {
      const follower = $app.findRecordById('users', followerId)
      followerName = follower.getString('name') || 'Alguém'
    } catch (_) {
      followerName = 'Alguém'
    }
    try {
      const following = $app.findRecordById('users', followingId)
      followingEmail = following.getString('email') || ''
      followingName = following.getString('name') || ''
      try {
        followingWantsEmail = following.getBool('notif_email') !== false
      } catch (_) {
        followingWantsEmail = true
      }
      try {
        followingEmail = following.email()
      } catch (_) {
        followingEmail = following.getString('email') || ''
      }
    } catch (_) {
      // seguido removido — nada a notificar
      return e.next()
    }

    // ---- 1. Notificação in-app --------------------------------------------
    try {
      const notifCol = $app.findCollectionByNameOrId('notifications')
      const notif = new Record(notifCol)
      notif.set('user', followingId)
      notif.set('type', 'new_follower')
      notif.set('actor_name', followerName)
      notif.set('message', followerName + ' começou a seguir você.')
      notif.set('is_read', false)
      $app.save(notif)
    } catch (nErr) {
      console.log(LOG + ' Erro ao criar notificação in-app:', nErr)
    }

    // ---- 2. E-mail ----------------------------------------------------------
    if (followingEmail && followingWantsEmail) {
      const html =
        '<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;">' +
        '<h2 style="color:#7c3aed;margin:0 0 4px;">🎉 Você tem um novo seguidor</h2>' +
        '<p style="color:#555;font-size:13px;margin:0 0 16px;">Comunidade MidiaViva</p>' +
        '<p style="color:#555;font-size:13px;margin:0 0 14px;">Olá ' +
        (followingName || 'criador') +
        ', <strong>' +
        followerName +
        '</strong> começou a seguir você na comunidade MidiaViva.</p>' +
        '<p style="margin:14px 0 0;font-size:13px;"><a href="https://midiaviva.ai/app/community" style="color:#7c3aed;font-weight:bold;">Veja o que ele publicou →</a></p>' +
        '<p style="color:#999;font-size:11px;margin-top:16px;">E-mail automático da comunidade MidiaViva.ai.</p>' +
        '</div>'
      try {
        const message = new MailerMessage({
          fromMail: $app.settings().meta.senderAddress,
          fromName: $app.settings().meta.senderName,
          to: [{ address: followingEmail }],
          subject: 'Você tem um novo seguidor — ' + followerName,
          html: html,
        })
        $app.newMailClient().send(message)
        console.log(LOG + ' E-mail de novo seguidor enviado para ' + followingEmail)
      } catch (mailErr) {
        console.log(LOG + ' Erro ao enviar e-mail de novo seguidor:', mailErr)
      }
    }
  } catch (err) {
    console.log(LOG + ' Erro geral no hook de follow:', err)
  }
  return e.next()
})
