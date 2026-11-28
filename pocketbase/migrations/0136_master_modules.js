/// <reference path="../pb_data/types.d.ts" />
/**
 * Migration 0136 — master_modules: catálogo editável de módulos do Usuário Master.
 *
 * Um record por módulo do Controle Global (nome, descrição, categoria, badge,
 * link "Abrir módulo", enabled). Os 12 módulos atuais são semeados aqui;
 * o usuário master pode criar, importar (JSON), refinar e excluir via /app/settings.
 *
 * Campos:
 *  - user (relation users, OBRIGATÓRIO — padrão das migrations 00090/00092).
 *  - key (text): slug estável do módulo (chave dos toggles em extra_settings.master_features).
 *  - title, description, badge, link (text) — link é rota interna (/app/...) ou URL externa.
 *  - category (select criacao|negocio|engajamento|sistema).
 *  - enabled (bool — NUNCA required, false é valor válido).
 *  - sort_order (number) para ordenação estável.
 *
 * Regras: leitura para qualquer usuário autenticado (estados de toggle como hoje);
 * escrita (create/update/delete) apenas do dono do registro (o usuário master
 * que o criou/gestiona).
 *
 * Toda lógica é inline no callback (limitação do JSVM do PocketBase).
 */
migrate(
  (app) => {
    const existing = (() => {
      try {
        return app.findCollectionByNameOrId('master_modules')
      } catch (_) {
        return null
      }
    })()

    let collection = null
    if (existing) {
      collection = existing
    } else {
      collection = new Collection({
        name: 'master_modules',
        type: 'base',
        listRule: '@request.auth.id != ""',
        viewRule: '@request.auth.id != ""',
        createRule: '@request.auth.id != "" && @request.body.user = @request.auth.id',
        updateRule: '@request.auth.id != "" && user = @request.auth.id',
        deleteRule: '@request.auth.id != "" && user = @request.auth.id',
        fields: [
          { name: 'key', type: 'text', required: true, max: 120 },
          { name: 'title', type: 'text', required: true, max: 255 },
          { name: 'description', type: 'text', required: false, max: 2000 },
          { name: 'badge', type: 'text', required: false, max: 80 },
          { name: 'link', type: 'text', required: false, max: 1000 },
          {
            name: 'category',
            type: 'select',
            required: true,
            values: ['criacao', 'negocio', 'engajamento', 'sistema'],
            maxSelect: 1,
          },
          { name: 'enabled', type: 'bool', required: false },
          { name: 'sort_order', type: 'number', required: false, onlyInt: true },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: [],
      })

      collection.fields.add(
        new RelationField({
          name: 'user',
          required: true,
          collectionId: '_pb_users_auth_',
          maxSelect: 1,
          cascadeDelete: true,
        }),
      )

      app.save(collection)
    }

    // Guardas idempotentes: campos podem faltar se a coleção já existia parcialmente.
    const guards = [
      ['description', new TextField({ name: 'description', required: false, max: 2000 })],
      ['badge', new TextField({ name: 'badge', required: false, max: 80 })],
      ['link', new TextField({ name: 'link', required: false, max: 1000 })],
      ['enabled', new BoolField({ name: 'enabled', required: false })],
      ['sort_order', new NumberField({ name: 'sort_order', required: false, onlyInt: true })],
    ]
    for (let i = 0; i < guards.length; i++) {
      if (!collection.fields.getByName(guards[i][0])) {
        collection.fields.add(guards[i][1])
      }
    }

    // Seed idempotente dos 12 módulos do catálogo (um record por usuário sem módulos).
    const seed = [
      {
        key: 'ai_media_studio',
        title: 'AI Media Studio & Criação de Mídia',
        description: 'Gerador inteligente de imagens, vídeos, áudios e templates de IA.',
        category: 'criacao',
        badge: 'Core IA',
        link: '/app/ai-studio',
        sort: 1,
      },
      {
        key: 'second_brain',
        title: 'Segundo Cérebro & Documentação',
        description: 'Gestor de conhecimento, notas estruturadas, bases de conteúdo e conectores.',
        category: 'criacao',
        badge: 'IA & Docs',
        link: '/app/second-brain',
        sort: 2,
      },
      {
        key: 'analytics_performance',
        title: 'Analytics & Performance Avançada',
        description:
          'Painel com métricas consolidadas, relatórios customizados, taxa de engajamento e exportação CSV.',
        category: 'negocio',
        badge: 'Métricas',
        link: '/app/performance',
        sort: 3,
      },
      {
        key: 'crm_pipeline',
        title: 'CRM, Funil de Vendas & Contatos',
        description:
          'Gestão de leads, etapas de funil configuráveis, automações e histórico de interações.',
        category: 'negocio',
        badge: 'Vendas',
        link: '/app/crm',
        sort: 4,
      },
      {
        key: 'calendar_scheduler',
        title: 'Calendário & Agendamento em Massa',
        description:
          'Planejamento editorial, agendamento de posts com recorrência e fila inteligente.',
        category: 'negocio',
        badge: 'Automação',
        link: '/app/calendar',
        sort: 5,
      },
      {
        key: 'ads_manager',
        title: 'Gestor de Anúncios Multirede (Ads)',
        description:
          'Metas, campanhas de tráfego, orçamentos e conversões de Meta, Google, TikTok e LinkedIn Ads.',
        category: 'negocio',
        badge: 'Tráfego',
        link: '/app/ads',
        sort: 6,
      },
      {
        key: 'client_portal',
        title: 'Portal do Cliente & Aprovações',
        description:
          'Área externa para clientes revisarem e aprovarem publicações com histórico auditado.',
        category: 'negocio',
        badge: 'Agência',
        link: '/app/portal-cliente',
        sort: 7,
      },
      {
        key: 'community',
        title: 'Comunidade de Criadores',
        description:
          'Fórum de criadores, tópicos compartilhados, curtidas e trocas de experiências.',
        category: 'engajamento',
        badge: 'Social',
        link: '/app/comunidade',
        sort: 8,
      },
      {
        key: 'academy',
        title: 'Academy & Módulos de Aprendizado',
        description: 'Aulas, treinamentos, trilhas de crescimento e materiais educativos.',
        category: 'engajamento',
        badge: 'Educação',
        link: '/app/students',
        sort: 9,
      },
      {
        key: 'journey_gamification',
        title: 'Jornada, Níveis & Conquistas',
        description: 'Gamificação, badges, pontos de experiência (XP), missões diárias e ranking.',
        category: 'engajamento',
        badge: 'XP & Badges',
        link: '/app/jornada',
        sort: 10,
      },
      {
        key: 'seo_tools',
        title: 'Ferramentas de SEO e Auditoria de Posts',
        description: 'Análise de gancho, densidade de hashtags, legibilidade e score de busca.',
        category: 'criacao',
        badge: 'SEO',
        link: '/app/seo',
        sort: 11,
      },
      {
        key: 'notifications_center',
        title: 'Central de Notificações Inteligente',
        description:
          'Avisos em tempo real de aprovações, conquistas, comentários e alertas do sistema.',
        category: 'sistema',
        badge: 'Realtime',
        link: '',
        sort: 12,
      },
    ]

    const users = app.findRecordsByFilter('users', 'id != ""', '-created', 500, 0)
    for (let u = 0; u < users.length; u++) {
      const user = users[u]
      const already = app.findRecordsByFilter(
        'master_modules',
        'user = "' + user.id + '"',
        '',
        1,
        0,
      )
      if (already.length > 0) continue

      for (let s = 0; s < seed.length; s++) {
        const item = seed[s]
        const dup = app.findRecordsByFilter(
          'master_modules',
          'user = "' + user.id + '" && key = "' + item.key + '"',
          '',
          1,
          0,
        )
        if (dup.length > 0) continue
        const record = new Record('master_modules')
        record.set('user', user.id)
        record.set('key', item.key)
        record.set('title', item.title)
        record.set('description', item.description)
        record.set('badge', item.badge)
        record.set('link', item.link)
        record.set('category', item.category)
        record.set('enabled', true)
        record.set('sort_order', item.sort)
        app.save(record)
      }
    }
  },
  (app) => {
    try {
      const collection = app.findCollectionByNameOrId('master_modules')
      app.delete(collection)
    } catch (_) {}
  },
)
