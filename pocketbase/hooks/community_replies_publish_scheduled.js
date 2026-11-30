// Cron que publica comentários agendados cuja hora chegou.
// Padrão do news_scheduled_notify (0162, já deployado): cronAdd com lógica
// 100% inline no callback (JSVM não vê funções de topo).

cronAdd('community_replies_publish_scheduled', '*/5 * * * *', () => {
  const now = new Date().toISOString().replace('T', ' ')
  const due = $app.findRecordsByFilter(
    'community_replies',
    "scheduled_at != '' && scheduled_at <= {:now}",
    '',
    200,
    0,
    { now: now },
  )

  let published = 0
  for (const rec of due) {
    // Publicar = limpar scheduled_at (o comentário passa a valer a data de agora
    // para ordenação e a regra de leitura volta a exibi-lo para todos).
    rec.set('scheduled_at', '')
    rec.set('updated', new Date().toISOString().replace('T', ' '))
    $app.save(rec)
    published++
  }

  if (published > 0) {
    console.log(
      '[community_replies_publish_scheduled] publicados',
      published,
      'comentários agendados',
    )
  }
})
