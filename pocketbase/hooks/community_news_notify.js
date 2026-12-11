// =========================================================================
// Notificação de nova notícia da comunidade aos ALUNOS (sino).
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
    const message = ('Nova notícia publicada: ' + newsTitle).slice(0, 600)
    let sent = 0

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
        const n = new Record($app.findCollectionByNameOrId('notifications'))
        n.set('user', u.id)
        n.set('type', 'new_news')
        n.set('message', message)
        n.set('actor_name', 'Comunidade MidiaViva')
        n.set('is_read', false)
        $app.save(n)
        sent++
      } catch (err) {
        console.log('new_news (create, item): ' + err)
      }
    }

    record.set('news_notified', true)
    $app.save(record)
    console.log('new_news: ' + sent + ' notificação(ões) para "' + newsTitle + '"')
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
        const message = ('Nova notícia publicada: ' + newsTitle).slice(0, 600)
        let sent = 0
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
            const n = new Record($app.findCollectionByNameOrId('notifications'))
            n.set('user', u.id)
            n.set('type', 'new_news')
            n.set('message', message)
            n.set('actor_name', 'Comunidade MidiaViva')
            n.set('is_read', false)
            $app.save(n)
            sent++
          } catch (err) {
            console.log('new_news (cron, item): ' + err)
          }
        }
        row.set('news_notified', true)
        $app.save(row)
        console.log('new_news (cron): ' + sent + ' notificação(ões) para "' + newsTitle + '"')
      } catch (err) {
        console.warn('new_news (cron, item): ' + err)
      }
    }
  } catch (err) {
    console.warn('new_news cron scan: ' + err)
  }
})
