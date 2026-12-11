// =========================================================================
// Notificação de nova notícia da comunidade aos ALUNOS (sino + e-mail).
//
// Dois caminhos, ambos idempotentes por notícia (news_notified):
//   1. onRecordCreate de community_topics: publicação IMEDIATA (sem
//      scheduled_at no futuro) notifica no ato;
//   2. cron a cada 10 min: pega notícias cujo scheduled_at JÁ PASSOU e que
//      ainda não foram notificadas (news_notified != true) e notifica —
//      é o momento em que a notícia "entra no ar".
//
// Alvo: usuários verificados com role = 'member' (alunos). Admin/gestor
// não recebe (quem publica é a equipe).
//
// E-MAIL (item 1 do pedido): junto da notificação in-app, cada membro recebe
// um e-mail "Nova notícia no feed" — EXCETO:
//   - notify_new_content = false  → nem aviso no app, nem e-mail;
//   - notify_email_digest = true  → não recebe o e-mail instantâneo; em vez
//     disso entra no resumo diário (cron news_daily_digest, mais abaixo).
// O aviso no app é criado para TODO mundo com notify_new_content != false.
//
// REDE (item 3 do pedido): a notificação guarda notifications.network
// (migration 0281) — a rede citada no título/tags do tópico, inferida aqui
// com a MESMA lista de plataformas do feed (src/lib/feed-filter-favorites.ts).
//
// DIGEST DIÁRIO (item 2 do pedido): cron 11h UTC agrega as notificações
// new_news das últimas 24h por usuário (quem tem notify_email_digest = true
// E notify_new_content != false) e envia UM e-mail com o resumo. O marcador
// users.notify_digest_last_sent evita reenvio em reexecução.
//
// Padrão da casa (course_lesson_notify.js): handler async com await e.next()
// antes da lógica; lógica INLINE no callback (o JSVM não vê funções de
// top-level dentro de hooks); findRecordsByFilter NÃO lança erro quando não
// acha — devolve lista vazia; a checagem de duplicata é por length.
// =========================================================================

onRecordCreate(async (e) => {
  await e.next()

  try {
    const record = e.record
    if (!record) return
    const scheduledAt = String(record.get('scheduled_at') || '')
    if (record.getBool('news_notified')) return
    // Agendada para o futuro: quem notifica é o cron (mais abaixo).
    if (scheduledAt && new Date(scheduledAt.replace(' ', 'T')).getTime() > Date.now() + 60000) {
      return
    }

    const users = $app.findRecordsByFilter(
      'users',
      "verified = true && role = 'member' && notify_new_content != false",
      '-created',
      500,
      0,
    )
    const authorId = String(record.get('user') || '')
    const newsTitle = String(record.get('title') || 'notícia')
    const newsContent = String(record.get('content') || '')
    const newsTags = String(record.get('tags') || '')
    const message = ('Nova notícia publicada: ' + newsTitle).slice(0, 600)

    // Rede da notificação: primeira rede citada no título/tags do tópico
    // (mesma lista do filtro de plataformas do Feed). Vazio = sem rede.
    const haystack = (newsTitle + ' ' + newsTags).toLowerCase()
    const platforms = [
      ['instagram', /instagram|\binsta\b/],
      ['tiktok', /tiktok/],
      ['facebook', /facebook/],
      ['linkedin', /linkedin/],
      ['x', /twitter|\bx\b/],
      ['whatsapp', /whatsapp/],
      ['youtube', /youtube/],
      ['threads', /threads/],
      ['pinterest', /pinterest/],
    ]
    let network = ''
    for (let p = 0; p < platforms.length; p++) {
      if (platforms[p][1].test(haystack)) {
        network = platforms[p][0]
        break
      }
    }

    let sent = 0
    let emailed = 0

    for (let i = 0; i < users.length; i++) {
      const u = users[i]
      if (u.id === authorId) continue
      try {
        const existing = $app.findRecordsByFilter(
          'notifications',
          'user = {:user} && type = "new_news" && message = {:message}',
          '-created',
          1,
          0,
          { user: u.id, message: message },
        )
        if (existing.length > 0) continue

        // Preferências (migration 0280 + 0281): ausente = ativado/instantâneo.
        let wantsApp = true
        let wantsDigest = false
        try {
          wantsApp = u.getBool('notify_new_content') !== false
        } catch (_) {
          wantsApp = true
        }
        try {
          wantsDigest = u.getBool('notify_email_digest') === true
        } catch (_) {
          wantsDigest = false
        }
        if (!wantsApp) continue // nem aviso no app, nem e-mail

        const userEmail = String(u.getString('email') || '').trim()
        const userName = String(u.getString('name') || 'criador')

        const n = new Record($app.findCollectionByNameOrId('notifications'))
        n.set('user', u.id)
        n.set('type', 'new_news')
        n.set('message', message)
        n.set('actor_name', 'Comunidade MidiaViva')
        n.set('is_read', false)
        n.set('network', network)
        $app.save(n)
        sent++

        // E-mail instantâneo: quem está no digest diário não recebe este.
        if (!wantsDigest && userEmail) {
          try {
            const html =
              '<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;">' +
              '<h2 style="color:#7c3aed;margin:0 0 4px;">📰 Nova notícia no feed</h2>' +
              '<p style="color:#555;font-size:13px;margin:0 0 16px;">Comunidade MidiaViva</p>' +
              '<p style="color:#555;font-size:13px;margin:0 0 14px;">Olá ' +
              userName +
              ', entrou conteúdo novo no feed da comunidade:</p>' +
              '<p style="color:#333;font-size:14px;font-weight:bold;margin:0 0 14px;">' +
              newsTitle +
              '</p>' +
              '<p style="margin:14px 0 0;font-size:13px;"><a href="https://midiaviva.ai/app/feed" style="color:#7c3aed;font-weight:bold;">Ler no feed →</a></p>' +
              '<p style="color:#999;font-size:11px;margin-top:16px;">MidiaViva.ai · Powered by BestContent AI</p>' +
              '</div>'
            const msg = new MailerMessage({
              fromMail: $app.settings().meta.senderAddress,
              fromName: $app.settings().meta.senderName,
              to: [{ address: userEmail }],
              subject: 'Nova notícia no feed: ' + newsTitle.slice(0, 60),
              html: html,
            })
            $app.newMailClient().send(msg)
            emailed++
          } catch (mailErr) {
            console.log('new_news email (create, item): ' + mailErr)
          }
        }
      } catch (err) {
        console.log('new_news (create, item): ' + err)
      }
    }

    record.set('news_notified', true)
    $app.save(record)
    console.log(
      'new_news: ' +
        sent +
        ' notificação(ões) e ' +
        emailed +
        ' e-mail(s) para "' +
        newsTitle +
        '"',
    )
  } catch (err) {
    console.warn('new_news (create): ' + err)
  }
}, 'community_topics')

cronAdd('news_scheduled_notify', '*/10 * * * *', () => {
  try {
    const now = new Date().toISOString().replace('T', ' ')
    const rows = $app.findRecordsByFilter(
      'community_topics',
      "scheduled_at != '' && scheduled_at <= {:now} && news_notified != true",
      '-created',
      50,
      0,
      { now: now },
    )
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r]
      try {
        const users = $app.findRecordsByFilter(
          'users',
          "verified = true && role = 'member' && notify_new_content != false",
          '-created',
          500,
          0,
        )
        const authorId = String(row.get('user') || '')
        const newsTitle = String(row.get('title') || 'notícia')
        const newsTags = String(row.get('tags') || '')
        const message = ('Nova notícia publicada: ' + newsTitle).slice(0, 600)

        const haystack = (newsTitle + ' ' + newsTags).toLowerCase()
        const platforms = [
          ['instagram', /instagram|\binsta\b/],
          ['tiktok', /tiktok/],
          ['facebook', /facebook/],
          ['linkedin', /linkedin/],
          ['x', /twitter|\bx\b/],
          ['whatsapp', /whatsapp/],
          ['youtube', /youtube/],
          ['threads', /threads/],
          ['pinterest', /pinterest/],
        ]
        let network = ''
        for (let p = 0; p < platforms.length; p++) {
          if (platforms[p][1].test(haystack)) {
            network = platforms[p][0]
            break
          }
        }

        let sent = 0
        let emailed = 0
        for (let i = 0; i < users.length; i++) {
          const u = users[i]
          if (u.id === authorId) continue
          try {
            const existing = $app.findRecordsByFilter(
              'notifications',
              'user = {:user} && type = "new_news" && message = {:message}',
              '-created',
              1,
              0,
              { user: u.id, message: message },
            )
            if (existing.length > 0) continue

            let wantsApp = true
            let wantsDigest = false
            try {
              wantsApp = u.getBool('notify_new_content') !== false
            } catch (_) {
              wantsApp = true
            }
            try {
              wantsDigest = u.getBool('notify_email_digest') === true
            } catch (_) {
              wantsDigest = false
            }
            if (!wantsApp) continue

            const userEmail = String(u.getString('email') || '').trim()
            const userName = String(u.getString('name') || 'criador')

            const n = new Record($app.findCollectionByNameOrId('notifications'))
            n.set('user', u.id)
            n.set('type', 'new_news')
            n.set('message', message)
            n.set('actor_name', 'Comunidade MidiaViva')
            n.set('is_read', false)
            n.set('network', network)
            $app.save(n)
            sent++

            if (!wantsDigest && userEmail) {
              try {
                const html =
                  '<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;">' +
                  '<h2 style="color:#7c3aed;margin:0 0 4px;">📰 Nova notícia no feed</h2>' +
                  '<p style="color:#555;font-size:13px;margin:0 0 16px;">Comunidade MidiaViva</p>' +
                  '<p style="color:#555;font-size:13px;margin:0 0 14px;">Olá ' +
                  userName +
                  ', entrou conteúdo novo no feed da comunidade:</p>' +
                  '<p style="color:#333;font-size:14px;font-weight:bold;margin:0 0 14px;">' +
                  newsTitle +
                  '</p>' +
                  '<p style="margin:14px 0 0;font-size:13px;"><a href="https://midiaviva.ai/app/feed" style="color:#7c3aed;font-weight:bold;">Ler no feed →</a></p>' +
                  '<p style="color:#999;font-size:11px;margin-top:16px;">MidiaViva.ai · Powered by BestContent AI</p>' +
                  '</div>'
                const msg = new MailerMessage({
                  fromMail: $app.settings().meta.senderAddress,
                  fromName: $app.settings().meta.senderName,
                  to: [{ address: userEmail }],
                  subject: 'Nova notícia no feed: ' + newsTitle.slice(0, 60),
                  html: html,
                })
                $app.newMailClient().send(msg)
                emailed++
              } catch (mailErr) {
                console.log('new_news email (cron, item): ' + mailErr)
              }
            }
          } catch (err) {
            console.log('new_news (cron, item): ' + err)
          }
        }
        row.set('news_notified', true)
        $app.save(row)
        console.log(
          'new_news (cron): ' +
            sent +
            ' notificação(ões) e ' +
            emailed +
            ' e-mail(s) para "' +
            newsTitle +
            '"',
        )
      } catch (err) {
        console.warn('new_news (cron, item): ' + err)
      }
    }
  } catch (err) {
    console.warn('new_news cron scan: ' + err)
  }
})

// ---- Digest diário (item 2) -------------------------------------------------
// 11h UTC (8h de Brasília): um e-mail por usuário com o resumo das
// notificações new_news das últimas 24h. Só quem tem notify_email_digest =
// true E notify_new_content != false. notify_digest_last_sent guarda o início
// da janela enviada — reexecução no mesmo dia não reenvia.
cronAdd('news_daily_digest', '0 11 * * *', () => {
  const LOG = '[NewsDigest]'
  try {
    const windowStart = new Date(Date.now() - 86400000)
    const windowIso = windowStart.toISOString()
    const todayD = new Date().toISOString().slice(0, 10)

    // Destinatários: membros verificados no digest, alertas ativados.
    const digestUsers = $app.findRecordsByFilter(
      'users',
      "verified = true && role = 'member' && notify_new_content != false && notify_email_digest = true",
      '-created',
      500,
      0,
    )
    if (digestUsers.length === 0) return

    // Notícias new_news das últimas 24h (todas — filtra por usuário depois).
    let newsRows = []
    try {
      newsRows = $app.findRecordsByFilter(
        'notifications',
        'type = "new_news" && created >= {:since}',
        '-created',
        500,
        0,
        { since: windowIso },
      )
    } catch (err) {
      console.log(LOG + ' Erro ao buscar notificações da janela: ' + err)
      newsRows = []
    }
    if (newsRows.length === 0) return // nada saiu de novo — ninguém é incomodado

    const usersColId = $app.findCollectionByNameOrId('notifications').id
    void usersColId

    let digestsSent = 0
    for (let d = 0; d < digestUsers.length; d++) {
      const u = digestUsers[d]
      try {
        // Reexecução no mesmo dia: já enviou o digest de hoje.
        let lastSent = ''
        try {
          lastSent = String(u.getString('notify_digest_last_sent') || '')
        } catch (_) {
          lastSent = ''
        }
        if (lastSent.slice(0, 10) === todayD) continue

        // Notificações deste usuário na janela (array indexado, sem for...of).
        const userItems = []
        for (let i = 0; i < newsRows.length; i++) {
          if (String(newsRows[i].get('user') || '') === u.id) userItems.push(newsRows[i])
        }
        if (userItems.length === 0) continue

        const userEmail = String(u.getString('email') || '').trim()
        const userName = String(u.getString('name') || 'criador')
        if (!userEmail) continue

        // Corpo: lista das notícias do dia (até 20), com rede quando houver.
        const platformLabels = {
          instagram: 'Instagram',
          tiktok: 'TikTok',
          facebook: 'Facebook',
          linkedin: 'LinkedIn',
          x: 'X / Twitter',
          whatsapp: 'WhatsApp',
          youtube: 'YouTube',
          threads: 'Threads',
          pinterest: 'Pinterest',
        }
        let listHtml = ''
        const maxItems = Math.min(userItems.length, 20)
        for (let i = 0; i < maxItems; i++) {
          const it = userItems[i]
          const itNet = String(it.getString('network') || '')
          const netLabel = itNet && platformLabels[itNet] ? platformLabels[itNet] : ''
          listHtml +=
            '<tr><td style="padding:8px 10px;border-bottom:1px solid #eee;font-size:13px;color:#333;">' +
            (netLabel
              ? '<span style="color:#7c3aed;font-weight:bold;">[' + netLabel + ']</span> '
              : '') +
            String(it.getString('message') || '').replace(/[<>]/g, '') +
            '</td></tr>'
        }
        const html =
          '<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;">' +
          '<h2 style="color:#7c3aed;margin:0 0 4px;">📰 Seu resumo diário da comunidade</h2>' +
          '<p style="color:#555;font-size:13px;margin:0 0 16px;">Comunidade MidiaViva</p>' +
          '<p style="color:#555;font-size:13px;margin:0 0 14px;">Olá ' +
          userName +
          ', isto é o que saiu de novo no feed nas últimas 24 horas (' +
          userItems.length +
          ' novidade' +
          (userItems.length > 1 ? 's' : '') +
          '):</p>' +
          '<table style="border-collapse:collapse;width:100%;">' +
          listHtml +
          '</table>' +
          '<p style="margin:14px 0 0;font-size:13px;"><a href="https://midiaviva.ai/app/feed" style="color:#7c3aed;font-weight:bold;">Abrir o feed →</a></p>' +
          '<p style="color:#999;font-size:11px;margin-top:16px;">MidiaViva.ai · Powered by BestContent AI</p>' +
          '</div>'

        const msg = new MailerMessage({
          fromMail: $app.settings().meta.senderAddress,
          fromName: $app.settings().meta.senderName,
          to: [{ address: userEmail }],
          subject: 'Resumo diário MidiaViva: ' + userItems.length + ' novidade(s) no feed',
          html: html,
        })
        $app.newMailClient().send(msg)
        digestsSent++

        // Marca o envio (a reexecução no mesmo dia não reenvia).
        try {
          u.set('notify_digest_last_sent', new Date().toISOString())
          $app.save(u)
        } catch (markErr) {
          console.log(LOG + ' Erro ao marcar notify_digest_last_sent: ' + markErr)
        }
      } catch (uErr) {
        console.log(LOG + ' Erro no digest do usuário: ' + uErr)
      }
    }
    console.log(LOG + ' ' + digestsSent + ' resumo(s) diário(s) enviado(s).')
  } catch (err) {
    console.warn(LOG + ' Erro geral: ' + err)
  }
})
