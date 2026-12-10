// =========================================================================
// Edição avançada da comunidade (admin): importar notícia por link.
// Baixa a página no servidor (o navegador não consegue por CORS) e extrai
// título + conteúdo para o admin revisar antes de publicar.
//
// POST /backend/v1/community/import-news { url }
// -> { success: true, title: "...", content: "texto puro ou HTML" }
//
// Cada recusa (endereço interno, próprio servidor, domínio bloqueado, host
// inválido) grava um registro em community_import_rejections antes de
// responder 400 com o motivo. Falha ao gravar o registro não quebra a resposta.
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

    const hostOf = (u) => {
      const m = String(u || '').match(/^https?:\/\/(?:[^@\/]*@)?(\[[^\]]+\]|[^:\/?#]+)/i)
      return m
        ? m[1]
            .toLowerCase()
            .replace(/^\[|\]$/g, '')
            .replace(/\.$/, '')
        : ''
    }
    const targetHost = hostOf(url)

    // Registro da recusa no histórico. Nunca lança: falha ao gravar só loga.
    const recordRejection = (reason) => {
      try {
        const rejCol = $app.findCollectionByNameOrId('community_import_rejections')
        const rej = new Record(rejCol)
        rej.set('user', userId)
        rej.set('user_name', adminUser.getString('name') || '')
        rej.set('url', url.slice(0, 2000))
        rej.set('host', targetHost.slice(0, 255))
        rej.set('reason', reason)
        $app.save(rej)
      } catch (recErr) {
        console.log('[CommunityImportNews] Falha ao gravar recusa:', recErr)
      }
    }
    const refuse = (reason, message) => {
      recordRejection(reason)
      return e.badRequestError(message)
    }

    if (!targetHost) {
      return refuse('invalid_host', 'Endereço inválido: não foi possível ler o host do link.')
    }

    // Bloqueio SSRF antes de qualquer busca. O JSVM do PocketBase não expõe
    // resolução DNS, então a validação é textual: host literal nas faixas
    // privadas/reservadas, formas numéricas alternativas de IP, localhost.
    let internal = false
    const v4 = targetHost.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/)
    if (v4) {
      const a = Number(v4[1])
      const b = Number(v4[2])
      if (
        a === 0 ||
        a === 10 ||
        a === 127 ||
        (a === 169 && b === 254) ||
        (a === 172 && b >= 16 && b <= 31) ||
        (a === 192 && b === 168) ||
        a >= 224
      ) {
        internal = true
      }
    } else if (/^(0x[0-9a-f.]+|[0-9.]+)$/i.test(targetHost)) {
      // IP em forma numérica alternativa (decimal/hex/octal) ou malformado.
      internal = true
    } else if (targetHost.indexOf(':') !== -1) {
      // IPv6: loopback, não especificado, link-local, unique-local e mapeado em IPv4.
      if (
        targetHost === '::1' ||
        targetHost === '::' ||
        targetHost.indexOf('fe80') === 0 ||
        targetHost.indexOf('fc') === 0 ||
        targetHost.indexOf('fd') === 0 ||
        targetHost.indexOf('::ffff:') !== -1
      ) {
        internal = true
      }
    } else if (
      targetHost === 'localhost' ||
      targetHost.slice(-10) === '.localhost' ||
      targetHost === 'metadata.google.internal'
    ) {
      internal = true
    }
    if (internal) {
      return refuse(
        'internal_address',
        'Endereço interno não é permitido. Use o link público da notícia.',
      )
    }

    // Próprio servidor: compara com o host público e o host da instância.
    const selfUrls = [$os.getenv('SITE_URL'), $os.getenv('PB_INSTANCE_URL')]
    for (let i = 0; i < selfUrls.length; i++) {
      const selfHost = hostOf(selfUrls[i])
      if (selfHost && selfHost === targetHost) {
        return refuse('self_server', 'Endereço do próprio servidor não é permitido.')
      }
    }

    // Domínios bloqueados pelo admin: o host e cada sufixo com pelo menos
    // dois rótulos (ex.: a.b.site.com → a.b.site.com, b.site.com, site.com).
    // Bloqueio com agendamento (migration 0194): só vale quando
    // agora >= start_at (e, se houver end_at, agora <= end_at). Enquanto o
    // agendamento não começou (ou já terminou), a importação funciona normal.
    const nowMs = Date.now()
    const hostParts = targetHost.split('.')
    for (let i = 0; i < hostParts.length - 1; i++) {
      const candidate = hostParts.slice(i).join('.')
      const hits = $app.findRecordsByFilter(
        'community_blocked_domains',
        'domain = {:d}',
        '',
        1,
        0,
        { d: candidate },
      )
      if (hits && hits.length > 0) {
        const rec = hits[0]
        const startRaw = rec.getString('start_at')
        // Registros sem start_at (legado): bloqueio vale desde sempre.
        if (startRaw) {
          const startMs = new Date(startRaw).getTime()
          if (isNaN(startMs) || nowMs < startMs) {
            continue // agendamento ainda não começou: domínio liberado
          }
          const endRaw = rec.getString('end_at')
          if (endRaw) {
            const endMs = new Date(endRaw).getTime()
            if (!isNaN(endMs) && nowMs > endMs) {
              continue // bloqueio já expirou: domínio liberado
            }
          }
        }
        return refuse(
          'blocked_domain',
          'Domínio bloqueado pelo administrador (bloqueio vigente). Esta notícia não pode ser importada deste site.',
        )
      }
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
