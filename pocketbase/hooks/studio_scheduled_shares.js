// =========================================================================
// Hook: Cron de compartilhamentos agendados do Studio.
// Roda a cada minuto e processa studio_creations com:
//   share_status = 'scheduled' && scheduled_share_at <= agora
// Para cada criação vencida:
//   - share_targets.toFeed    → cria tópico em community_topics (mesma lógica
//     da rota /backend/v1/studio/share-to-feed) e marca shared_to_feed.
//   - share_targets.toLibrary → cria post origin='studio' (biblioteca).
// Depois grava share_status='shared' (ou 'failed').
//
// ATENÇÃO (regras da casa, JSVM): callbacks não enxergam funções/const de
// topo — TUDO inline no corpo do callback; nunca iterar Map com for...of;
// parâmetros de filtro sempre com {:param}.
// =========================================================================

cronAdd('process_studio_scheduled_shares', '* * * * *', () => {
  const now = new Date()

  let due = []
  try {
    due = $app.findRecordsByFilter(
      'studio_creations',
      'share_status = "scheduled" && scheduled_share_at <= @now',
      'scheduled_share_at',
      50,
      0,
    )
  } catch (err) {
    $app.logger().error('cron studio shares (busca): ' + String(err))
    return
  }

  for (let i = 0; i < due.length; i++) {
    const creation = due[i]

    try {
      const userId = String(creation.getString('user') || '')
      if (!userId) continue

      // Alvos do agendamento (json): {toFeed, toLibrary, comment}
      let toFeed = true
      let toLibrary = true
      let comment = ''
      try {
        const raw = creation.getString('share_targets') || ''
        if (raw) {
          const t = JSON.parse(raw)
          if (typeof t.toFeed === 'boolean') toFeed = t.toFeed
          if (typeof t.toLibrary === 'boolean') toLibrary = t.toLibrary
          if (t.comment) comment = String(t.comment).slice(0, 2000)
        }
      } catch (_) {}

      let hadError = false

      // ---------- 1) Feed da comunidade (mesma lógica da rota share-to-feed)
      if (toFeed && !String(creation.getString('feed_topic_id') || '')) {
        let categoryId = ''
        try {
          const cats = $app.findRecordsByFilter('community_categories', '', 'created', 1, 0)
          if (cats.length > 0) categoryId = cats[0].id
        } catch (_) {
          categoryId = ''
        }

        const title = String(creation.getString('title') || '').trim() || 'Criação do Studio'
        const prompt = String(creation.getString('prompt') || '')
        const modelName = String(creation.getString('model_name') || '')
        const previewUrl = String(creation.getString('preview_url') || '')
        const creationType = String(creation.getString('type') || '')

        const content =
          (comment.trim() || prompt || 'Compartilhado do AI Media Studio') +
          (previewUrl ? '\n\nMídia: ' + previewUrl : '') +
          (modelName ? '\n\nGerado com ' + modelName + ' no AI Media Studio.' : '')

        const topicTitle = title.length > 200 ? title.slice(0, 197) + '…' : title

        try {
          const topic = new Record($app.findCollectionByNameOrId('community_topics'))
          topic.set('user', userId)
          if (categoryId) topic.set('category', categoryId)
          topic.set('title', topicTitle)
          topic.set('content', content)
          topic.set('tags', JSON.stringify(['studio', creationType || 'midia']))
          topic.set('image_url', previewUrl)
          topic.set('views_count', 1)
          topic.set('likes_count', 0)
          topic.set('is_pinned', false)
          topic.set('is_active', true)
          $app.save(topic)
          creation.set('shared_to_feed', true)
          creation.set('feed_topic_id', topic.id)
        } catch (err) {
          hadError = true
          $app.logger().error('cron studio shares (feed): ' + String(err))
        }
      } else if (toFeed) {
        creation.set('shared_to_feed', true)
      }

      // ---------- 2) Biblioteca (coleção posts, origin='studio', padrão 0077)
      if (toLibrary && !String(creation.getString('shared_to_library') || '')) {
        // posts.brand é relation obrigatória: usa a primeira marca do dono.
        let brandId = ''
        try {
          const brands = $app.findRecordsByFilter('brands', 'user = {:u}', 'created', 1, 0, {
            u: userId,
          })
          if (brands.length > 0) brandId = brands[0].id
        } catch (_) {
          brandId = ''
        }

        try {
          const post = new Record($app.findCollectionByNameOrId('posts'))
          post.set('user', userId)
          if (brandId) post.set('brand', brandId)
          post.set(
            'title',
            '[Studio] ' + (String(creation.getString('title') || '') || 'Criação do Studio'),
          )
          post.set('caption', String(creation.getString('title') || '') || 'Criação do Studio')
          post.set('content', String(creation.getString('prompt') || '') || 'Criação do Studio')
          post.set('platform', 'Instagram')
          post.set('status', 'draft')
          post.set('origin', 'studio')
          post.set(
            'tags',
            JSON.stringify(['studio', String(creation.getString('type') || 'midia')]),
          )
          post.set(
            'studio_metadata',
            JSON.stringify({
              studio_creation_id: creation.id,
              preview_url: creation.getString('preview_url'),
              model_name: creation.getString('model_name'),
              aspect_ratio: creation.getString('aspect_ratio'),
              style_preset: creation.getString('style_preset'),
            }),
          )
          post.set('target_networks', JSON.stringify([]))
          $app.save(post)
          creation.set('shared_to_library', true)
        } catch (err) {
          hadError = true
          $app.logger().error('cron studio shares (biblioteca): ' + String(err))
        }
      } else if (toLibrary) {
        creation.set('shared_to_library', true)
      }

      // ---------- 3) Estado final
      creation.set('share_status', hadError ? 'failed' : 'shared')
      creation.set('scheduled_share_at', null)
      $app.save(creation)
    } catch (err) {
      $app.logger().error('cron studio shares (item): ' + String(err))
    }
  }
})
