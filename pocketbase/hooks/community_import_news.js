// =========================================================================
// Edição avançada da comunidade (admin): importar notícia por link.
// Baixa a página no servidor (o navegador não consegue por CORS) e extrai
// título + conteúdo para o admin revisar antes de publicar.
//
// POST /backend/v1/community/import-news { url }
// -> { success: true, title: "...", content: "texto puro ou HTML" }
//
// Padrão da casa: handler com await e.next() antes da lógica, checagem
// admin server-side (users.role = 'admin'), lógica inline no callback
// (callbacks do JSVM não veem funções de top-level).
// =========================================================================
routerAdd(
  'POST',
  '/backend/v1/community/import-news',
  async (e) => {
    await e.next()

    const userId = e.auth?.id
    if (!userId) return e.unauthorizedError('Autenticação necessária.')

    // Checagem admin server-side: além do middleware requireAuth, apenas
    // usuários com role 'admin' podem importar notícias.
    let adminUser = null
    try {
      adminUser = $app.findRecordById('users', userId)
    } catch (_) {
      return e.unauthorizedError('Sessão inválida.')
    }
    if (adminUser.getString('role') !== 'admin') {
      return e.forbiddenError('Apenas administradores podem importar notícias.')
    }

    const body = e.requestInfo().body || {}
    const url = String(body.url || '').trim()
    if (!/^https?:\/\/[^\s]+$/i.test(url)) {
      return e.badRequestError('URL inválida: use o formato https://exemplo.com/noticia.')
    }

    let html = ''
    try {
      const res = $http.fetch(url, {
        method: 'GET',
        headers: {
          'User-Agent':
            'Mozilla/5.0 (compatible; MidiaVivaBot/1.0; +https://midiaviva.app) AppleWebKit/537.36 Chrome/120 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml',
        },
      })
      html = res.body || ''
    } catch (err) {
      return e.badRequestError(
        'Não conseguimos baixar essa página pelo servidor. Verifique o endereço ou cole o conteúdo manualmente.',
      )
    }
    if (!html.trim()) {
      return e.badRequestError('A página retornou vazia. Cole o conteúdo manualmente.')
    }

    // Título: og:title > <title> > <h1>.
    let title = ''
    try {
      const meta = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)
      if (meta && meta[1].trim()) title = meta[1].trim()
      if (!title) {
        const t = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
        if (t && t[1].trim()) title = t[1].trim()
      }
      if (!title) {
        const h = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)
        if (h && h[1].trim()) title = h[1].trim()
      }
      title = title
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 140)
    } catch (_) {
      title = ''
    }

    // Conteúdo: isola o <body>, remove script/style/noscript, converte
    // blocos em quebras de linha e deixa o texto puro (o cliente aplica
    // extractHtmlTitle/htmlToText para separar título x corpo na revisão).
    let content = ''
    try {
      let work = html
      const bodyStart = work.search(/<body[\s>]/i)
      if (bodyStart !== -1) work = work.slice(bodyStart)
      work = work
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
        .replace(/<!--[\s\S]*?-->/g, ' ')
        .replace(/<(h1|H1)[^>]*>/g, '\n\n# ')
        .replace(/<(h2|H2)[^>]*>/g, '\n\n## ')
        .replace(/<(h3|H3)[^>]*>/g, '\n\n### ')
        .replace(/<(p|P)[^>]*>/g, '\n')
        .replace(/<(br|BR)[^>]*\/?>/g, '\n')
        .replace(/<(li|LI)[^>]*>/g, '\n• ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&#(\d+);/g, (m, code) => String.fromCharCode(parseInt(code)))
        .replace(/[ \t]+/g, ' ')
        .replace(/\n\s+\n/g, '\n\n')
        .trim()
      content = work
    } catch (_) {
      content = ''
    }

    if (!content) {
      return e.badRequestError(
        'Não conseguimos extrair texto dessa página (pode ser muito pesada ou bloquear robôs). Cole o conteúdo manualmente.',
      )
    }

    // Teto de conteúdo (~12 mil caracteres, mesmo teto do import do portal).
    if (content.length > 12000) content = content.slice(0, 12000)

    return e.json(200, { success: true, title, content })
  },
  $apis.requireAuth(),
)
