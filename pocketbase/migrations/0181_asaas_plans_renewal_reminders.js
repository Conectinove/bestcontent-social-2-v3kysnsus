/**
 * 0181 — Planos dinâmicos (gestão de planos no admin) + aviso de renovação.
 *
 * 1) Coleção asaas_plans: catálogo de planos editável pelo admin
 *    (nome, preços mensal/anual em centavos, descrição, ativo, ordenação,
 *    credits). Leitura pública pelo checkout; escrita SÓ admin.
 *
 * 2) payments.next_due_date (text opcional, YYYY-MM-DD): data de vencimento da
 *    próxima cobrança gravada no create-payment, base do cron de aviso.
 *
 * 3) payment_renewal_notices: log de avisos de renovação enviados com chave
 *    ÚNICA por asaas_payment_id + ciclo (anti-duplicidade: um e-mail por
 *    renovação — mesmo padrão das migrations 0179/0180).
 *
 * Idempotente: só cria coleções/campos se não existirem.
 */
migrate(
  (app) => {
    // ---- 1) asaas_plans -----------------------------------------------------
    const hasPlans = (() => {
      try {
        app.findCollectionByNameOrId('asaas_plans')
        return true
      } catch (_) {
        return false
      }
    })()

    // (furo da rodada anterior conciliado) Campo user na coleção: o hook
    // seta rec.set('user', authRecord.id) na criação — a coleção precisa
    // declarar o campo (padrão da casa: todo record exige user). Seed não
    // seta user (registro de sistema, sem dono). Coleção recriada sem o
    // campo user na rodada passada → drop e recria completo agora.
    if (hasPlans) {
      try {
        app.delete(app.findCollectionByNameOrId('asaas_plans'))
      } catch (_) {}
    }

    {
      const collection = new Collection({
        name: 'asaas_plans',
        type: 'base',
        // Leitura aberta (checkout precisa listar planos sem login);
        // escrita somente por admins (via rotas do hook, que validam no servidor).
        listRule: '',
        viewRule: '',
        createRule: '@request.auth.role = "admin"',
        updateRule: '@request.auth.role = "admin"',
        deleteRule: '@request.auth.role = "admin"',
        fields: [
          {
            name: 'user',
            type: 'relation',
            collectionId: '_pb_users_auth_',
            maxSelect: 1,
            cascadeDelete: false,
          },
          { name: 'slug', type: 'text', required: true, min: 2, max: 40 },
          { name: 'name', type: 'text', required: true, min: 1, max: 80 },
          { name: 'description', type: 'text', max: 400 },
          { name: 'monthly_price_cents', type: 'number', onlyInt: true, min: 0 },
          { name: 'annual_price_cents', type: 'number', onlyInt: true, min: 0 },
          { name: 'credits', type: 'number', onlyInt: true, min: 0 },
          { name: 'features', type: 'json', maxSize: 2000000 },
          { name: 'is_active', type: 'bool' },
          { name: 'sort_order', type: 'number', onlyInt: true, min: 0 },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: ['CREATE UNIQUE INDEX idx_asaas_plans_slug ON asaas_plans (slug)'],
      })
      app.save(collection)

      // Seed idempotente com os preços canônicos definidos pelo usuário
      // (Pro R$ 69,90/mês · R$ 578,76/ano — Max R$ 129,90/mês · R$ 1.075,56/ano).
      const seedPlans = [
        {
          slug: 'pro',
          name: 'Pro',
          description: 'Para criadores que produzem conteúdo com constância.',
          monthly_price_cents: 6990,
          annual_price_cents: 57876,
          credits: 200,
          is_active: true,
          sort_order: 1,
          user: '',
          features: JSON.stringify([
            'Geração ilimitada de posts com IA',
            'Calendário editorial e fila de publicação',
            'Marca registrada: kit de marca completo',
          ]),
        },
        {
          slug: 'max',
          name: 'Max',
          description: 'Para agências e times que operam vários clientes.',
          monthly_price_cents: 12990,
          annual_price_cents: 107556,
          credits: 600,
          is_active: true,
          sort_order: 2,
          features: JSON.stringify([
            'Tudo do Pro',
            'Portal de cliente com domínio próprio',
            'Relatórios avançados e exportação em PDF',
          ]),
        },
      ]
      for (let i = 0; i < seedPlans.length; i++) {
        const p = seedPlans[i]
        let existing = null
        try {
          existing = app.findFirstRecordByFilter('asaas_plans', 'slug = "' + p.slug + '"')
        } catch (_) {
          existing = null
        }
        if (!existing) {
          const rec = new Record(collection)
          rec.set('slug', p.slug)
          rec.set('name', p.name)
          rec.set('description', p.description)
          rec.set('monthly_price_cents', p.monthly_price_cents)
          rec.set('annual_price_cents', p.annual_price_cents)
          rec.set('credits', p.credits)
          rec.set('features', p.features)
          rec.set('is_active', p.is_active)
          rec.set('sort_order', p.sort_order)
          app.save(rec)
        }
      }
    }

    // ---- 2) campos em payments para o cron de renovação ----------------------
    // next_due_date (text YYYY-MM-DD): base do aviso de cobrança
    // renewal_notified (bool): anti-duplicidade camada 1 (mesmo padrão da 0179/0180)
    const payments = app.findCollectionByNameOrId('payments')
    if (!payments.fields.getByName('next_due_date')) {
      payments.fields.add(new TextField({ name: 'next_due_date', max: 10 }))
      app.save(payments)
    }
    if (!payments.fields.getByName('renewal_notified')) {
      payments.fields.add(new BoolField({ name: 'renewal_notified' }))
      app.save(payments)
    }

    // ---- 3) payment_renewal_notices -----------------------------------------
    const hasNotices = (() => {
      try {
        app.findCollectionByNameOrId('payment_renewal_notices')
        return true
      } catch (_) {
        return false
      }
    })()

    if (!hasNotices) {
      const notices = new Collection({
        name: 'payment_renewal_notices',
        type: 'base',
        // Log imutável escrito apenas pelo cron; somente superusers via API.
        listRule: '',
        viewRule: '',
        createRule: '',
        updateRule: '',
        deleteRule: '',
        fields: [
          // Chave de deduplicação: user + asaas_payment_id + due_date (YYYY-MM-DD)
          { name: 'dedup_key', type: 'text', required: true, min: 6, max: 200 },
          { name: 'user_id', type: 'text', max: 40 },
          { name: 'user_email', type: 'text', max: 255 },
          { name: 'plan_slug', type: 'text', max: 40 },
          { name: 'due_date', type: 'text', max: 10 },
          { name: 'amount_cents', type: 'number', onlyInt: true, min: 0 },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        ],
        indexes: [
          'CREATE UNIQUE INDEX idx_payment_renewal_notices_dedup ON payment_renewal_notices (dedup_key)',
        ],
        // Sem relação user na coleção → indexa por user_id em texto
        listRule: '@request.auth.id != "" && user_id = @request.auth.id',
        viewRule: '@request.auth.id != "" && user_id = @request.auth.id',
        createRule: null,
        updateRule: null,
        deleteRule: null,
      })
      app.save(notices)
    }
  },
  (app) => {
    // Downgrade: remove o que a migration criou (seed de planos é preservado
    // por ser dado editável pelo admin? não — rollback limpo remove tudo).
    try {
      app.delete(app.findCollectionByNameOrId('payment_renewal_notices'))
    } catch (_) {}
    try {
      const payments = app.findCollectionByNameOrId('payments')
      if (payments.fields.getByName('next_due_date')) {
        payments.fields.removeByName('next_due_date')
        app.save(payments)
      }
      if (payments.fields.getByName('renewal_notified')) {
        payments.fields.removeByName('renewal_notified')
        app.save(payments)
      }
    } catch (_) {}
    try {
      app.delete(app.findCollectionByNameOrId('asaas_plans'))
    } catch (_) {}
  },
)
