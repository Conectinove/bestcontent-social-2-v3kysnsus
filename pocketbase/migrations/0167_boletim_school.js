/// <reference path="../pb_data/types.d.ts" />
// Migration 0167 — "Automação de Desempenho Real — Boletim Escolar Automático por Aluno"
// Idempotente: toda criação/alteração usa if (!hasX) para poder reprocessar.
// Convenções: objetos planos {name, type} no new Collection, 'values' explícito
// nos selects, record.id (nunca .getId()), coleção nova no padrão da casa.

migrate(
  (app) => {
    // ------------------------------------------------------------------
    // 1) notifications.type: adicionar 'boletim' ao enum (values explícitos)
    // ------------------------------------------------------------------
    try {
      const notifCol = app.findCollectionByNameOrId('notifications')
      const typeField = notifCol.fields.find((f) => f.name === 'type')
      if (typeField && typeField.type === 'select') {
        // SelectField: mutar o array in-place (push), nunca reatribuir
        if (!typeField.values.includes('boletim')) typeField.values.push('boletim')
        app.save(notifCol)
      }
    } catch (e) {
      console.log('0167: notifications.type (boletim) — ' + e)
    }

    // ------------------------------------------------------------------
    // 2) boletim_reports — histórico auditável de cada disparo do boletim
    //    (data/hora, aluno, origem, modelo, período, status + snapshot json)
    // ------------------------------------------------------------------
    let boletimCol = null
    try {
      boletimCol = app.findCollectionByNameOrId('boletim_reports')
    } catch {
      boletimCol = null
    }
    if (!boletimCol) {
      const col = new Collection({
        name: 'boletim_reports',
        fields: [
          { name: 'user', type: 'relation', required: true, maxSelect: 1, collectionId: '' },
          { name: 'kind', type: 'text' }, // monthly | daily | conclusion | test | welcome | payment | admin
          { name: 'origin', type: 'text' }, // cron-monthly | cron-daily | course-complete | manual-builder | test
          { name: 'model', type: 'text' }, // colorido | formal | minimalista
          { name: 'color_mode', type: 'text' }, // light | dark | auto
          { name: 'period', type: 'text' }, // 2026-02 | 2026-02-17 | course:<id>
          { name: 'status', type: 'text' }, // enviado | erro | pendente
          { name: 'channel', type: 'text' }, // email | app | pendente-whatsapp
          { name: 'subject', type: 'text' },
          { name: 'detail', type: 'json' },
        ],
        indexes: [
          'CREATE UNIQUE INDEX idx_boletim_reports_dedupe ON boletim_reports (user, kind, period)',
          'CREATE INDEX idx_boletim_reports_user ON boletim_reports (user)',
          'CREATE INDEX idx_boletim_reports_created ON boletim_reports (created)',
        ],
      })
      // collectionId da relação users — resolvido do app (evita hardcode)
      try {
        const usersCol = app.findCollectionByNameOrId('users')
        const userField = col.fields.find((f) => f.name === 'user')
        userField.collectionId = usersCol.id
      } catch (e) {
        console.log('0167: users collectionId — ' + e)
      }
      app.save(col)
      console.log('0167: coleção boletim_reports criada')
    }

    // ------------------------------------------------------------------
    // 3) boletim_interactions — abertura/clique em tempo real (1 por report)
    // ------------------------------------------------------------------
    let interCol = null
    try {
      interCol = app.findCollectionByNameOrId('boletim_interactions')
    } catch {
      interCol = null
    }
    if (!interCol) {
      const col = new Collection({
        name: 'boletim_interactions',
        fields: [
          { name: 'report', type: 'relation', required: true, maxSelect: 1, collectionId: '' },
          { name: 'user', type: 'relation', maxSelect: 1, collectionId: '' },
          { name: 'event', type: 'text' }, // opened | clicked | read
          { name: 'source', type: 'text' }, // portal | email
          { name: 'meta', type: 'json' },
        ],
        indexes: [
          'CREATE INDEX idx_boletim_int_report ON boletim_interactions (report)',
          'CREATE INDEX idx_boletim_int_user ON boletim_interactions (user)',
        ],
      })
      try {
        const usersCol = app.findCollectionByNameOrId('users')
        const reportsCol = app.findCollectionByNameOrId('boletim_reports')
        const rf = col.fields.find((f) => f.name === 'report')
        rf.collectionId = reportsCol.id
        const uf = col.fields.find((f) => f.name === 'user')
        uf.collectionId = usersCol.id
      } catch (e) {
        console.log('0167: relations boletim_interactions — ' + e)
      }
      app.save(col)
      console.log('0167: coleção boletim_interactions criada')
    }

    // ------------------------------------------------------------------
    // 4) boletim_settings — configuração global (um único record, id fixo)
    //    Sem relation: só admin edita (regra list/view pública p/ preview
    //    do aluno logado ler o modelo ativo).
    // ------------------------------------------------------------------
    let settingsCol = null
    try {
      settingsCol = app.findCollectionByNameOrId('boletim_settings')
    } catch {
      settingsCol = null
    }
    if (!settingsCol) {
      const col = new Collection({
        name: 'boletim_settings',
        fields: [
          { name: 'model', type: 'text' }, // colorido | formal | minimalista
          { name: 'color_mode', type: 'text' }, // light | dark | auto
          { name: 'monthly_day', type: 'number' }, // dia do mês (1-28)
          { name: 'monthly_time', type: 'text' }, // HH:mm
          { name: 'daily_time', type: 'text' }, // HH:mm
          { name: 'monthly_summary_enabled', type: 'bool' },
          { name: 'monthly_summary_day', type: 'number' },
          { name: 'monthly_summary_time', type: 'text' },
          { name: 'monthly_summary_emails', type: 'text' }, // csv de emails
          { name: 'monthly_summary_contracts', type: 'bool' }, // seção Contratações
          { name: 'weekly_summary_enabled', type: 'bool' },
          { name: 'weekly_summary_day', type: 'number' }, // 0=dom 1=seg...
          { name: 'weekly_summary_time', type: 'text' },
          { name: 'drop_threshold', type: 'number' }, // % de queda
          { name: 'results_token', type: 'text' }, // chave pública /resultados
          { name: 'results_authorized_emails', type: 'text' }, // csv (atas)
          { name: 'advanced_config', type: 'json' }, // refino blog/web/email/post
        ],
        indexes: ['CREATE UNIQUE INDEX idx_boletim_settings_singleton ON boletim_settings (id)'],
      })
      app.save(col)

      // record singleton com os padrões
      const rec = new Record(settingsCol || col)
      rec.set('model', 'colorido')
      rec.set('color_mode', 'auto')
      rec.set('monthly_day', 1)
      rec.set('monthly_time', '08:00')
      rec.set('daily_time', '20:00')
      rec.set('monthly_summary_enabled', true)
      rec.set('monthly_summary_day', 1)
      rec.set('monthly_summary_time', '07:00')
      rec.set('monthly_summary_emails', '')
      rec.set('monthly_summary_contracts', true)
      rec.set('weekly_summary_enabled', true)
      rec.set('weekly_summary_day', 1)
      rec.set('weekly_summary_time', '08:00')
      rec.set('drop_threshold', 10)
      rec.set('results_token', 'mc_socio_investor_2026')
      rec.set('results_authorized_emails', '')
      rec.set(
        'advanced_config',
        JSON.stringify({
          blog: { sections: true, coverStyle: 'institucional', font: 'serif', autoCta: true },
          web: { sections: true, heroStyle: 'gradiente', font: 'sans', autoSeo: true },
          email: { sections: true, headerStyle: 'violeta', buttonStyle: 'pill', autoFooter: true },
          post: { sections: true, hashtagEngine: true, autoEmoji: true, hookSuggestions: true },
        }),
      )
      app.save(rec)
      console.log('0167: coleção boletim_settings criada + record singleton')
    }

    // ------------------------------------------------------------------
    // 5) results_exports — histórico de atas exportadas (/resultados)
    // ------------------------------------------------------------------
    let resultsCol = null
    try {
      resultsCol = app.findCollectionByNameOrId('results_exports')
    } catch {
      resultsCol = null
    }
    if (!resultsCol) {
      const col = new Collection({
        name: 'results_exports',
        fields: [
          { name: 'months_compared', type: 'text' }, // "2026-01 vs 2026-02"
          { name: 'author', type: 'text' }, // nome/email de quem exportou
          { name: 'kind', type: 'text' }, // pdf | ata | csv
          { name: 'snapshot', type: 'json' }, // KPIs do momento
          { name: 'user', type: 'relation', maxSelect: 1, collectionId: '' },
        ],
        indexes: ['CREATE INDEX idx_results_exports_created ON results_exports (created)'],
      })
      try {
        const usersCol = app.findCollectionByNameOrId('users')
        const uf = col.fields.find((f) => f.name === 'user')
        uf.collectionId = usersCol.id
      } catch (e) {
        console.log('0167: results_exports user relation — ' + e)
      }
      app.save(col)
      console.log('0167: coleção results_exports criada')
    }

    // ------------------------------------------------------------------
    // 6) Regras de acesso da casa:
    //    boletim_reports/interactions/exports — dono do registro ou admin.
    //    boletim_settings — todos leem (preview), ninguém escreve via API
    //    (escrita só server-side, rota admin em hooks/boletim_crons.js).
    // ------------------------------------------------------------------
    try {
      const reports = app.findCollectionByNameOrId('boletim_reports')
      reports.listRule =
        '@request.auth.id != "" && (user = @request.auth.id || @request.auth.role = "admin")'
      reports.viewRule = reports.listRule
      reports.createRule = null
      reports.updateRule = null
      reports.deleteRule = '@request.auth.id != "" && @request.auth.role = "admin"'
      app.save(reports)

      const inters = app.findCollectionByNameOrId('boletim_interactions')
      inters.listRule =
        '@request.auth.id != "" && (user = @request.auth.id || @request.auth.role = "admin")'
      inters.viewRule = inters.listRule
      inters.createRule = null // escrita só server-side (rota /boletim/interact)
      inters.updateRule = null
      inters.deleteRule = '@request.auth.id != "" && @request.auth.role = "admin"'
      app.save(inters)

      const exportsCol = app.findCollectionByNameOrId('results_exports')
      exportsCol.listRule = '@request.auth.id != "" && @request.auth.role = "admin"'
      exportsCol.viewRule = exportsCol.listRule
      exportsCol.createRule = null // escrita só server-side (rota /results/export)
      exportsCol.updateRule = null
      exportsCol.deleteRule = exportsCol.listRule
      app.save(exportsCol)

      const settings = app.findCollectionByNameOrId('boletim_settings')
      settings.listRule = '' // público (leitura do modelo ativo na página de resultados)
      settings.viewRule = ''
      settings.createRule = null
      settings.updateRule = null
      settings.deleteRule = null
      app.save(settings)
    } catch (e) {
      console.log('0167: regras de acesso — ' + e)
    }
  },
  (app) => {
    // rollback seguro (best-effort)
    try {
      app.delete(app.findCollectionByNameOrId('boletim_reports'))
    } catch {}
    try {
      app.delete(app.findCollectionByNameOrId('boletim_interactions'))
    } catch {}
    try {
      app.delete(app.findCollectionByNameOrId('results_exports'))
    } catch {}
    try {
      const s = app.findCollectionByNameOrId('boletim_settings')
      app.delete(s)
    } catch {}
  },
)
