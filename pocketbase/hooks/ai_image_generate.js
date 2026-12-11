// =========================================================================
// Geração de imagens por IA (MidiaViva) — CONTA DO DONO (owner mode OpenAI).
//
// REGRA DURA DO JSVM: callbacks de rota/cron rodam num pool separado e NÃO
// veem declarações de nível de topo ("Hook scoping error"). TODA constante e
// lógica vivem DENTRO do corpo de cada callback, inline. Nunca for...of sobre
// Map em callbacks — usar array indexado / new Map().get/.set.
//
// Rota (requireAuth):
//   POST /backend/v1/ai/image-generate
//     body: { prompt: string, size?: string, styleHint?: string }
//     -> chama $connectors.executeAsOwner('openai', 'OPENAI_CREATE_IMAGE',
//        { model: 'gpt-image-1', prompt, n: 1, size }) — imagem NOVA criada
//        pelo prompt do usuário: nenhuma id/lista de item do dono vem do
//        request (é geração, não leitura de item existente).
//     -> grava em ai_image_generations (migration 0204, rules que permitem
//        só leitura do próprio dono — escrita é do hook) e devolve o registro
//        { id, prompt, url, created }.
//
// Não passa r.error do provedor ao cliente (pode carregar detalhes da conta
// do dono): mensagem genérica + log server-side com o detalhe.
// =========================================================================

routerAdd(
  'POST',
  '/backend/v1/ai/image-generate',
  (e) => {
    const userId = e.auth?.id
    if (!userId) return e.unauthorizedError('Autenticação necessária.')

    const info = e.requestInfo()
    const body = (info && info.body) || {}

    // Copia campos por lista escrita de nomes — nunca repassa o body inteiro.
    const prompt = String(body.prompt || '')
      .trim()
      .slice(0, 4000)
    const size = String(body.size || '1024x1024')
    let styleHint = String(body.styleHint || '')
      .trim()
      .slice(0, 200)

    if (!prompt) {
      throw new BadRequestError('Informe um prompt para gerar a imagem.')
    }

    // Tamanhos aceitos (lista fechada no hook — o resto vira 400).
    const allowedSizes = new Map()
    allowedSizes.set('1024x1024', true)
    allowedSizes.set('1024x1536', true)
    allowedSizes.set('1536x1024', true)
    if (!allowedSizes.get(size)) {
      throw new BadRequestError('Tamanho inválido. Use 1024x1024, 1024x1536 ou 1536x1024.')
    }

    // Sugestão de estilo vira parte do prompt (texto curto, controlado).
    const styleMap = new Map()
    styleMap.set('photorealistic', 'Fotorrealista, alta qualidade, luz natural')
    styleMap.set('illustration', 'Ilustração digital moderna, cores vibrantes')
    styleMap.set('minimal', 'Design minimalista, fundo limpo, muito espaço negativo')
    styleMap.set('bold', 'Estilo gráfico ousado, alto contraste, tipografia forte')
    styleMap.set(
      'product',
      'Fotografia de produto profissional, fundo neutro, iluminação de estúdio',
    )
    const styleText = styleMap.get(styleHint) || ''

    const finalPrompt = (prompt + (styleText ? ' — ' + styleText : '')).slice(0, 4000)

    // Owner mode: a conta OpenAI conectada DO DONO. Imagem nova a partir do
    // prompt: nenhuma id/lista de item do dono vem do request.
    let res = null
    try {
      res = $connectors.executeAsOwner({
        toolkit: 'openai',
        action: 'OPENAI_CREATE_IMAGE',
        params: {
          model: 'gpt-image-1',
          prompt: finalPrompt,
          n: 1,
          size: size,
        },
      })
    } catch (cerr) {
      console.log(
        '[ai_image_generate] exceção do conector: ' + String(cerr?.message || cerr).slice(0, 300),
      )
      return e.json(502, {
        success: false,
        error:
          'Não foi possível gerar a imagem agora (serviço de IA indisponível). Tente novamente.',
      })
    }
    if (!res || res.successful === false) {
      console.log(
        '[ai_image_generate] falha do provedor: ' +
          String(res && res.error ? res.error : '').slice(0, 300),
      )
      throw new BadRequestError(
        'O serviço de IA recusou a geração. Ajuste o prompt e tente novamente.',
      )
    }

    // Normaliza a resposta: Composio devolve o hosted image URL e metadata.
    const data = res && res.data ? res.data : {}
    let imageUrl = ''
    const keys = Object.keys(data)
    for (let k = 0; k < keys.length; k++) {
      const key = keys[k]
      const v = data[key]
      if (typeof v === 'string' && v.indexOf('http') === 0 && !imageUrl) {
        imageUrl = v
      }
    }
    // Formato alternativo: { data: [ { url } ] } (estilo OpenAI API).
    if (!imageUrl && data.data && data.data.length > 0 && data.data[0]) {
      const first = data.data[0]
      if (typeof first === 'string') {
        imageUrl = first
      } else if (typeof first.url === 'string') {
        imageUrl = first.url
      } else if (typeof first.image_url === 'string') {
        imageUrl = first.image_url
      }
    }
    if (!imageUrl) {
      console.log(
        '[ai_image_generate] resposta sem URL de imagem; chaves recebidas: ' + keys.join(','),
      )
      throw new BadRequestError('A geração não devolveu uma imagem utilizável. Tente novamente.')
    }

    // Grava na coleção (regras permitem só leitura do dono; escrita é do hook).
    const col = $app.findCollectionByNameOrId('ai_image_generations')
    const rec = new Record(col)
    rec.set('user', userId)
    rec.set('prompt', prompt)
    rec.set('style_hint', styleHint)
    rec.set('size', size)
    rec.set('url', imageUrl)
    try {
      $app.save(rec)
    } catch (serr) {
      console.log(
        '[ai_image_generate] falha ao gravar registro: ' +
          String(serr?.message || serr).slice(0, 300),
      )
      // A imagem existe (URL válida) — devolve mesmo sem persistir o histórico.
      return e.json(200, {
        success: true,
        id: '',
        prompt: prompt,
        url: imageUrl,
        created: '',
        persisted: false,
      })
    }

    console.log('[ai_image_generate] user ' + userId + ': imagem gerada (' + size + ')')
    return e.json(200, {
      success: true,
      id: rec.getString('id'),
      prompt: prompt,
      url: imageUrl,
      created: rec.getString('created'),
      persisted: true,
    })
  },
  $apis.requireAuth(),
)
