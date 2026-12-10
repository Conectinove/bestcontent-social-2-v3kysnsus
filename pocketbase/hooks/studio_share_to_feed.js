/// <reference path="../pb_data/types.d.ts" />
/**
 * Hook — Compartilhar uma criação do Studio no feed da comunidade.
 *
 * Rota: POST /backend/v1/studio/share-to-feed
 * Body: { creationId: string, comment?: string }
 *
 * Por que server-side: community_topics.create é admin-only (regra da coleção),
 * então o cliente comum recebe 403. Aqui o servidor cria o tópico em nome do
 * usuário AUTENTICADO DONO da criação (validado — nunca de terceiros), marca
 * shared_to_feed/feed_topic_id e devolve o id do tópico para o feed.
 *
 * Convenções da casa: TODA a lógica inline no callback (o JSVM não enxerga
 * funções/const de topo), parâmetros de filtro sempre com {:param}, try/catch
 * por bloco para nunca derrubar a rota.
 */
routerAdd('POST', '/backend/v1/studio/share-to-feed', async (e) => {
  await e.next()

  const info = e.requestInfo()
  const auth = info?.auth
  if (!auth) {
    return e.json(401, { error: 'Faça login para compartilhar.' })
  }
  const userId = String(auth.id || '')
  if (!userId) {
    return e.json(401, { error: 'Faça login para compartilhar.' })
  }

  const body = info?.body || {}
  const creationId = String(body.creationId || '')
  const comment = String(body.comment || '').slice(0, 2000)
  if (!creationId) {
    return e.json(400, { error: 'Criação não informada.' })
  }

  // Criação precisa existir e pertencer ao usuário autenticado.
  let creation = null
  try {
    creation = $app.findRecordById('studio_creations', creationId)
  } catch (_) {
    creation = null
  }
  if (!creation) {
    return e.json(404, { error: 'Criação não encontrada.' })
  }
  if (String(creation.getString('user') || '') !== userId) {
    return e.json(403, { error: 'Você só pode compartilhar suas próprias criações.' })
  }

  // Já compartilhada antes? Devolve o tópico existente (idempotente).
  try {
    const existingTopicId = String(creation.getString('feed_topic_id') || '')
    if (existingTopicId) {
      return e.json(200, { topicId: existingTopicId, alreadyShared: true })
    }
  } catch (_) {}

  // Categoria padrão do feed: primeira existente, senão null (campo é opcional?
  // se obrigatório, a criação do tópico falha com erro amigável).
  let categoryId = ''
  try {
    const cats = $app.findRecordsByFilter('community_categories', '', 'created', 1, 0)
    if (cats.length > 0) {
      categoryId = cats[0].id
    }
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

  // Título do tópico (máx 200 chars na coleção — corta com segurança)
  const topicTitle = title.length > 200 ? title.slice(0, 197) + '…' : title

  let topic = null
  try {
    topic = new Record($app.findCollectionByNameOrId('community_topics'))
    topic.set('user', userId)
    if (categoryId) {
      topic.set('category', categoryId)
    }
    topic.set('title', topicTitle)
    topic.set('content', content)
    topic.set('tags', JSON.stringify(['studio', creationType || 'midia']))
    topic.set('image_url', previewUrl)
    topic.set('views_count', 1)
    topic.set('likes_count', 0)
    topic.set('is_pinned', false)
    topic.set('is_active', true)
    $app.save(topic)
  } catch (err) {
    return e.json(500, {
      error: 'Não foi possível publicar no feed: ' + String(err).slice(0, 200),
    })
  }

  // Marca a criação como compartilhada (best-effort — não falha a rota).
  try {
    creation.set('shared_to_feed', true)
    creation.set('feed_topic_id', topic.id)
    $app.save(creation)
  } catch (err) {
    console.log('share-to-feed (marcação): ' + err)
  }

  return e.json(200, { topicId: topic.id, alreadyShared: false })
})
