// =========================================================================
// Notificação de nova notícia da comunidade aos ALUNOS (sino + e-mail).
//
// Três caminhos, todos idempotentes por notícia (news_notified):
//   1. onRecordCreate de community_topics: publicação IMEDIATA (sem
//      scheduled_at no futuro) notifica no ato;
//   2. cron a cada 10 min: pega notícias cujo scheduled_at JÁ PASSOU e que
//      ainda não foram notificadas (news_notified != true) e notifica —
//      é o momento em que a notícia "entra no ar";
//   3. cron news_digest a cada hora no minuto 5: envia os resumos (diário
//      e semanal) para quem chegou a hora/dia escolhido.
//
// Alvo: usuários verificados com role = 'member' (alunos). Admin/gestor
// não recebe (quem publica é a equipe).
//
// E-MAIL: junto da notificação in-app, cada membro recebe um e-mail
// "Nova notícia no feed" — EXCETO:
//   - notify_new_content = false → nem aviso no app, nem e-mail;
//   - notify_email_networks (json, array) → e-mail SOMENTE das redes
//     listadas (vazio/ausente = todas). Vale para instantâneo E digest;
//     o aviso NO APP não é filtrado por rede;
//   - notify_digest_mode = 'daily' (padrão) ou 'weekly' → não recebe o
//     e-mail instantâneo; entra no resumo (cron news_digest, mais abaixo).
//
// REDE (migration 0282): community_topics.network — rede escolhida no
// formulário de publicação. Quando vazia, cai para a inferência heurística
// do título/tags (mesma lista do filtro de plataformas do Feed).
//
// RESUMO DIÁRIO/SEMANAL: cron news_digest roda de hora em hora (minuto 5) e
// envia para cada usuário cuja hora escolhida (notify_digest_hour, padrão 11)
// é a hora atual em UTC: diário todo dia; semanal só às segundas-feiras
// (dia 1 da semana UTC). O marcador users.notify_digest_last_sent evita
// reenvio (diário: mesmo dia; semanal: mesma semana).
//
// Padrão da casa (course_lesson_notify.js): handler async com await e.next()
// antes da lógica; lógica INLINE no callback (o JSVM não vê funções de
// top-level dentro de hooks); findRecordsByFilter NÃO lança erro quando não
// acha — devolve lista vazia; a checagem de duplicata é por length;
// array indexado nos loops (nunca for...of sobre Map).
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

    // Rede da notificação (migration 0282): primeiro a rede ESCOLHIDA no
    // formulário (community_topics.network); sem escolha, inferência do
    // título/tags. Vazio = sem rede.
    let network = String(record.get('network') || '')
      .toLowerCase()
      .trim()
    if (!network) {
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
      for (let p = 0; p < platforms.length; p++) {
        if (platforms[p][1].test(haystack)) {
          network = platforms[p][0]
          break
        }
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

        // Preferências (migrations 0280–0282): ausente = ativado/instantâneo.
        let wantsApp = true
        let wantsDigest = false
        let wantsWeekly = false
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
        try {
          wantsWeekly = String(u.getString('notify_digest_mode') || '') === 'weekly'
        } catch (_) {
          wantsWeekly = false
        }
        // Redes de que quer receber E-MAIL (vazio/ausente = todas).
        let emailNetworks = []
        try {
          const raw = u.get('notify_email_networks')
          if (Array.isArray(raw)) emailNetworks = raw.map((s) => String(s).toLowerCase())
        } catch (_) {
          emailNetworks = []
        }
        if (!wantsApp) continue // nem aviso no app, nem e-mail

        const userEmail = String(u.getString('email') || '').trim()
        const userName = String(u.getString('name') || 'criador')
        const networkAllowed =
          emailNetworks.length === 0 || !network || emailNetworks.indexOf(network) !== -1

        const n = new Record($app.findCollectionByNameOrId('notifications'))
        n.set('user', u.id)
        n.set('type', 'new_news')
        n.set('message', message)
        n.set('actor_name', 'Comunidade MidiaViva')
        n.set('is_read', false)
        n.set('network', network)
        $app.save(n)
        sent++

        // E-mail instantâneo: quem está no digest (diário ou semanal) não
        // recebe este; e o filtro de redes vale aqui.
        if (!wantsDigest && networkAllowed && userEmail) {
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

        // Rede: escolhida no tópico (0282) ou inferida do título/tags.
        let network = String(row.get('network') || '')
          .toLowerCase()
          .trim()
        if (!network) {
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
          for (let p = 0; p < platforms.length; p++) {
            if (platforms[p][1].test(haystack)) {
              network = platforms[p][0]
              break
            }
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
            let wantsWeekly = false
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
            try {
              wantsWeekly = String(u.getString('notify_digest_mode') || '') === 'weekly'
            } catch (_) {
              wantsWeekly = false
            }
            let emailNetworks = []
            try {
              const raw = u.get('notify_email_networks')
              if (Array.isArray(raw)) emailNetworks = raw.map((s) => String(s).toLowerCase())
            } catch (_) {
              emailNetworks = []
            }
            if (!wantsApp) continue

            const userEmail = String(u.getString('email') || '').trim()
            const userName = String(u.getString('name') || 'criador')
            const networkAllowed =
              emailNetworks.length === 0 || !network || emailNetworks.indexOf(network) !== -1

            const n = new Record($app.findCollectionByNameOrId('notifications'))
            n.set('user', u.id)
            n.set('type', 'new_news')
            n.set('message', message)
            n.set('actor_name', 'Comunidade MidiaViva')
            n.set('is_read', false)
            n.set('network', network)
            $app.save(n)
            sent++

            if (!wantsDigest && networkAllowed && userEmail) {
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

// ---- Resumo por e-mail: diário OU semanal (item 2 + item 4) ------------------
// Cron de hora em hora (minuto 5). Para cada usuário com notify_email_digest =
// true e notify_new_content != false, envia quando a hora UTC atual é a hora
// escolhida (notify_digest_hour, padrão 11):
//   - modo 'daily' (padrão): todos os dias, resumo das últimas 24h;
//   - modo 'weekly': só às segundas-feiras (getUTCDay() === 1), resumo dos
//     últimos 7 dias.
// notify_digest_last_sent evita reenvio (diário: mesmo dia; semanal: mesma
// semana, comparando o ano+semana ISO da última execução).
cronAdd('news_digest', '5 * * * *', () => {
  const LOG = '[NewsDigest]'
  try {
    const now = new Date()
    const nowUtcHour = now.getUTCHours()
    const todayD = now.toISOString().slice(0, 10)
    const isMonday = now.getUTCDay() === 1

    // Destinatários: membros verificados no digest, alertas ativados.
    const digestUsers = $app.findRecordsByFilter(
      'users',
      "verified = true && role = 'member' && notify_new_content != false && notify_email_digest = true",
      '-created',
      500,
      0,
    )
    if (digestUsers.length === 0) return

    // Notícias new_news dos últimos 7 dias (cobre diário e semanal; filtra
    // por usuário e janela depois).
    let newsRows = []
    try {
      newsRows = $app.findRecordsByFilter(
        'notifications',
        'type = "new_news" && created >= {:since}',
        '-created',
        500,
        0,
        { since: new Date(Date.now() - 7 * 86400000).toISOString() },
      )
    } catch (err) {
      console.log(LOG + ' Erro ao buscar notificações da janela: ' + err)
      newsRows = []
    }

    let digestsSent = 0
    for (let d = 0; d < digestUsers.length; d++) {
      const u = digestUsers[d]
      try {
        // Modo e hora do resumo (migrations 0281 + 0282); padrão: diário 11h.
        let mode = 'daily'
        let hour = 11
        try {
          const savedMode = String(u.getString('notify_digest_mode') || '').toLowerCase()
          if (savedMode === 'weekly') mode = 'weekly'
        } catch (_) {
          mode = 'daily'
        }
        try {
          const h = u.getInt('notify_digest_hour')
          if (h >= 0 && h <= 23) hour = h
        } catch (_) {
          hour = 11
        }

        // Só na hora escolhida; semanal só às segundas-feiras.
        if (nowUtcHour !== hour) continue
        if (mode === 'weekly' && !isMonday) continue

        const userEmail = String(u.getString('email') || '').trim()
        const userName = String(u.getString('name') || 'criador')
        if (!userEmail) continue

        // Redes de que quer receber E-MAIL (vazio/ausente = todas).
        let emailNetworks = []
        try {
          const raw = u.get('notify_email_networks')
          if (Array.isArray(raw)) emailNetworks = raw.map((s) => String(s).toLowerCase())
        } catch (_) {
          emailNetworks = []
        }

        // Janela: 24h (diário) ou 7 dias (semanal). Reexecução não reenvia
        // (mesmo dia no diário; mesma semana ISO no semanal).
        let lastSent = ''
        try {
          lastSent = String(u.getString('notify_digest_last_sent') || '')
        } catch (_) {
          lastSent = ''
        }
        if (mode === 'daily') {
          if (lastSent.slice(0, 10) === todayD) continue
        } else {
          // Semana ISO (ano + semana), calculado inline por data.
          const weekTag = (function (date) {
            const t = new Date(
              Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
            )
            const dayNum = t.getUTCDay() || 7
            t.setUTCDate(t.getUTCDate() + 4 - dayNum)
            const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1))
            const week = Math.ceil(((t - yearStart) / 86400000 + 1) / 7)
            return t.getUTCFullYear() + '-W' + week
          })(now)
          let lastWeekTag = ''
          try {
            if (lastSent) {
              lastWeekTag = (function (ls) {
                const dt = new Date(ls)
                if (isNaN(dt.getTime())) return ''
                const t = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate()))
                const dayNum = t.getUTCDay() || 7
                t.setUTCDate(t.getUTCDate() + 4 - dayNum)
                const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1))
                const week = Math.ceil(((t - yearStart) / 86400000 + 1) / 7)
                return t.getUTCFullYear() + '-W' + week
              })(lastSent)
            }
          } catch (_) {
            lastWeekTag = ''
          }
          if (lastWeekTag === weekTag) continue
        }

        const windowMs = mode === 'weekly' ? 7 * 86400000 : 86400000
        const windowIso = new Date(Date.now() - windowMs).toISOString()

        // Notificações deste usuário na janela, respeitando o filtro de redes
        // (array indexado, sem for...of).
        const userItems = []
        for (let i = 0; i < newsRows.length; i++) {
          if (String(newsRows[i].get('user') || '') !== u.id) continue
          if (emailNetworks.length > 0) {
            const itNet = String(newsRows[i].getString('network') || '').toLowerCase()
            if (itNet && emailNetworks.indexOf(itNet) === -1) continue
          }
          userItems.push(newsRows[i])
        }
        if (userItems.length === 0) continue

        // Corpo: lista das notícias (até 20), com rede quando houver.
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
        const periodLabel = mode === 'weekly' ? 'últimos 7 dias' : 'últimas 24 horas'
        const subjectPrefix = mode === 'weekly' ? 'Resumo semanal' : 'Resumo diário'
        const html =
          '<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;">' +
          '<h2 style="color:#7c3aed;margin:0 0 4px;">📰 Seu resumo ' +
          (mode === 'weekly' ? 'semanal' : 'diário') +
          ' da comunidade</h2>' +
          '<p style="color:#555;font-size:13px;margin:0 0 16px;">Comunidade MidiaViva</p>' +
          '<p style="color:#555;font-size:13px;margin:0 0 14px;">Olá ' +
          userName +
          ', isto é o que saiu de novo no feed nos ' +
          periodLabel +
          ' (' +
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
          subject: subjectPrefix + ' MidiaViva: ' + userItems.length + ' novidade(s) no feed',
          html: html,
        })
        $app.newMailClient().send(msg)
        digestsSent++

        // Marca o envio (reexecução não reenvia).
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
    console.log(
      LOG + ' ' + digestsSent + ' resumo(s) ' + (digestsSent === 1 ? '' : '') + 'enviado(s).',
    )
  } catch (err) {
    console.warn(LOG + ' Erro geral: ' + err)
  }
})
