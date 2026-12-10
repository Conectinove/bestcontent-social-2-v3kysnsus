// Migration 0208 — coleção edit_templates (MidiaViva): biblioteca de templates
// de edição de conteúdo (legenda + estrutura + hashtags por tipo de post).
// Seed idempotente de ~8 templates em português (owner = o usuário dono do app,
// escolhido por e-mail exato — 1 registro, params object literal na chamada).
// Idempotente (guard por nome), down reversível. Objetos planos {name, type}.

migrate(
  (app) => {
    let collection = null
    try {
      collection = app.findCollectionByNameOrId('edit_templates')
    } catch (e) {
      collection = null
    }

    if (!collection) {
      const users = app.findCollectionByNameOrId('users')

      collection = new Collection({
        name: 'edit_templates',
        type: 'base',
        fields: [
          {
            name: 'user',
            type: 'relation',
            required: true,
            collectionId: users.id,
            maxSelect: 1,
            cascadeDelete: true,
          },
          { name: 'name', type: 'text', required: true },
          {
            name: 'type',
            type: 'select',
            required: true,
            maxSelect: 1,
            values: ['feed', 'story', 'reels', 'carrossel', 'shorts'],
          },
          { name: 'structure', type: 'text', required: true },
          { name: 'hashtags', type: 'text', required: false },
        ],
        listRule: '@request.auth.id != "" && user = @request.auth.id',
        viewRule: '@request.auth.id != "" && user = @request.auth.id',
        createRule: '@request.auth.id != "" && user = @request.auth.id',
        updateRule: '@request.auth.id != "" && user = @request.auth.id',
        deleteRule: '@request.auth.id != "" && user = @request.auth.id',
      })
      app.save(collection)
    }

    // ---- Seed idempotente: só entra se o usuário ainda não tem nenhum template.
    // 1 registro por campo exato, params object literal escrito na chamada.
    let ownerId = ''
    // is_admin não existe no users deste projeto — o papel admin vive no select `role`.
    const adminRecs = app.findRecordsByFilter('users', 'role = "admin"', '-created', 1, 0)
    if (adminRecs.length > 0) {
      ownerId = adminRecs[0].id
    } else {
      const byEmail = app.findRecordsByFilter('users', 'email = {:email}', '-created', 1, 0, {
        email: 'contato@midiaviva.ai',
      })
      if (byEmail.length > 0) ownerId = byEmail[0].id
    }
    if (!ownerId) return

    const existing = app.findRecordsByFilter('edit_templates', 'user = {:user}', 'created', 1, 0, {
      user: ownerId,
    })
    if (existing.length > 0) return

    const seeds = [
      {
        name: 'Lançamento de produto (feed)',
        type: 'feed',
        structure:
          '🚀 {produto} chegou!\n\nO que resolve: {benefício principal em 1 linha}\nPara quem é: {público}\nDiferencial: {o que ninguém tem}\n\n👉 {CTA: saiba mais no link da bio}',
        hashtags: '#lancamento #novidade #novoproduto',
      },
      {
        name: 'Dica rápida (feed)',
        type: 'feed',
        structure:
          '💡 Dica rápida: {tema}\n\n1. {passo 1}\n2. {passo 2}\n3. {passo 3}\n\nSalve este post para não esquecer! 📌',
        hashtags: '#dica #produtividade #dicasrapidas',
      },
      {
        name: 'Story enquete',
        type: 'story',
        structure:
          'Story 1: pergunta direta — "{pergunta para a audiência}?"\nStory 2: enquete com 2 opções\nStory 3: resposta + CTA "responde aqui 👇"',
        hashtags: '',
      },
      {
        name: 'Story bastidores',
        type: 'story',
        structure:
          'Story 1: cena do dia a dia (vídeo curto)\nStory 2: "preparando algo novo…" (teaser)\nStory 3: revelação + contagem regressiva',
        hashtags: '',
      },
      {
        name: 'Reels tutorial 3 passos',
        type: 'reels',
        structure:
          'GANCHO (0–3s): "{frase que prende na primeira frase falada}"\nPASSO 1 (3–10s): {ação + resultado na tela}\nPASSO 2 (10–20s): {ação + close no detalhe}\nPASSO 3 (20–30s): {açãoo final + proof}\nCTA (30s+): "Segue pra mais tutorials como esse!"',
        hashtags: '#tutorial #reels #aprenda comigo',
      },
      {
        name: 'Reels antes e depois',
        type: 'reels',
        structure:
          'GANCHO (0–3s): "Antes x Depois — olha essa transformação!"\nANTES (3–8s): {estado inicial, sem edição}\nPROCESSO (8–20s): {acelerado, 2–3 cortes}\nDEPOIS (20–30s): {resultado final + CTA}',
        hashtags: '#antesedepois #transformacao #reels',
      },
      {
        name: 'Carrossel educativo 5 slides',
        type: 'carrossel',
        structure:
          'Slide 1 (capa): "{título forte + número}"\nSlide 2: contexto — por que isso importa\nSlide 3: ponto 1 com exemplo real\nSlide 4: ponto 2 com exemplo real\nSlide 5: resumo + CTA "compartilha com quem precisa"',
        hashtags: '#carrossel #conteudoeducativo',
      },
      {
        name: 'Shorts dica de 30 segundos',
        type: 'shorts',
        structure:
          'GANCHO (0–2s): "Ninguém te conta isso sobre {tema}"\nCORPO (2–25s): {explicação direta, 3 frases curtas}\nFECHAMENTO (25–30s): "Inscreve-se pra não perder o próximo!"',
        hashtags: '#shorts #dica #youtube',
      },
    ]

    for (let i = 0; i < seeds.length; i++) {
      const rec = new Record(collection)
      rec.set('user', ownerId)
      rec.set('name', seeds[i].name)
      rec.set('type', seeds[i].type)
      rec.set('structure', seeds[i].structure)
      rec.set('hashtags', seeds[i].hashtags)
      app.save(rec)
    }
    console.log('[edit_templates] seed criado com', seeds.length, 'templates')
  },
  (app) => {
    try {
      const collection = app.findCollectionByNameOrId('edit_templates')
      app.delete(collection)
    } catch (e) {
      // já não existe — idempotente
    }
  },
)
