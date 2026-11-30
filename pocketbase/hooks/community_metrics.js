// Métricas das notícias (dados reais do banco, só admin).
// Rota: GET /backend/v1/community/metrics
//
// JSVM: lógica inline no callback (sem funções de topo) e await e.next() antes.
// v0.23+: o auth vem de e.requestInfo().auth (não existe $apis.requestInfo).

routerAdd('GET', '/backend/v1/community/metrics', async (e) => {
  await e.next()

  const info = e.requestInfo()
  const user = info?.auth
  if (!user || user.get('role') !== 'admin') {
    return e.json(403, { error: 'Somente administradores.' })
  }

  const now = new Date().toISOString().replace('T', ' ')

  // Notícias por status: publicadas (ativas, já na hora), agendadas e desativadas.
  const totalTopics = $app.count('community_topics', '')
  const published = $app.count(
    'community_topics',
    "is_active = true && (scheduled_at = '' || scheduled_at <= {:now})",
    { now: now },
  )
  const scheduled = $app.count(
    'community_topics',
    "is_active = true && scheduled_at != '' && scheduled_at > {:now}",
    { now: now },
  )
  const inactive = $app.count('community_topics', 'is_active = false')

  const totalReplies = $app.count('community_replies', '')
  const scheduledReplies = $app.count(
    'community_replies',
    "scheduled_at != '' && scheduled_at > {:now}",
    { now: now },
  )
  const totalLikes = $app.count('community_likes', '')

  // Métricas por notícia: curtidas (contador do tópico) + comentários reais.
  const topics = $app.findRecordsByFilter('community_topics', '', '-created', 300, 0)
  const perTopic = []
  for (const t of topics) {
    const comments = $app.count('community_replies', 'topic = {:tid}', { tid: t.id })
    perTopic.push({
      id: t.id,
      title: t.get('title'),
      is_active: t.getBool('is_active'),
      scheduled_at: t.get('scheduled_at') || '',
      views_count: t.getInt('views_count'),
      likes_count: t.getInt('likes_count'),
      replies_count: comments,
    })
  }

  return e.json(200, {
    totals: {
      topics: totalTopics,
      published: published,
      scheduled: scheduled,
      inactive: inactive,
      likes: totalLikes,
      replies: totalReplies,
      scheduled_replies: scheduledReplies,
      views: 0,
    },
    per_topic: perTopic,
  })
})
