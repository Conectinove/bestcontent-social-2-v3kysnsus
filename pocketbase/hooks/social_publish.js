// =========================================================================
// Publicação no Instagram/Facebook — CONTA DE CADA USUÁRIO (não owner mode).
//
// A conexão com Instagram/Facebook é da conta do USUÁRIO LOGADO (toolkits
// instagram+facebook no app-connectors de usuário). O navegador dispara o
// execute() diretamente (src/services/social-publish.ts) — NÃO existe rota
// aqui para isso, pois hooks só agem com a conta do DONO.
//
// Este hook é o REGISTRO do resultado: POST /backend/v1/social/publish-record
// (requireAuth) anota na coleção social_publishes que o usuário publicou o
// post X na rede Y, para o painel de métricas de conteúdo.
//
// REGRA DURA DO JSVM: lógica inline no callback (sem constantes de topo);
// copiar campos por lista escrita de nomes; nunca repassar o body inteiro.
// =========================================================================

routerAdd(
  'POST',
  '/backend/v1/social/publish-record',
  (e) => {
    const userId = e.auth?.id
    if (!userId) return e.unauthorizedError('Autenticação necessária.')

    const info = e.requestInfo()
    const body = (info && info.body) || {}

    // Lista escrita de nomes — nunca o body inteiro.
    const postId = String(body.post_id || '').trim()
    const network = String(body.network || '')
      .trim()
      .toLowerCase()
    const externalId = String(body.external_id || '')
      .trim()
      .slice(0, 200)
    const status = String(body.status || 'published')
      .trim()
      .toLowerCase()

    const allowed = new Map()
    allowed.set('instagram', true)
    allowed.set('facebook', true)
    allowed.set('tiktok', true)
    if (!allowed.get(network)) {
      throw new BadRequestError('Rede inválida. Use instagram, facebook ou tiktok.')
    }

    // Só 'published' ou 'failed' (select fechado da migration 0206).
    const col = $app.findCollectionByNameOrId('social_publishes')
    const rec = new Record(col)
    rec.set('user', userId)
    if (postId) {
      try {
        // Confirma que o post é do usuário (evita anotar post de outro).
        const post = $app.findRecordById('posts', postId)
        if (post && post.getString('user') !== userId) {
          throw new ForbiddenError('Post não pertence ao usuário logado.')
        }
        rec.set('post', postId)
      } catch (err) {
        if (String(err?.message || '').indexOf('Forbidden') !== -1) throw err
        // Post inexistente: grava sem vínculo (registro apenas histórico).
      }
    }
    rec.set('network', network)
    rec.set('external_id', externalId)
    rec.set('status', status === 'failed' ? 'failed' : 'published')
    $app.save(rec)

    return e.json(200, { success: true, id: rec.getString('id') })
  },
  $apis.requireAuth(),
)
