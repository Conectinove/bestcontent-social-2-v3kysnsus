/// <reference path="../pb_data/types.d.ts" />
/**
 * Cron de relatórios automáticos por email (0.0.339, ampliado na 0.0.341).
 *
 * - master_module_settings.report_schedule: 'diaria' | 'semanal' | 'mensal'
 *   ('off' ou vazio = desligado).
 * - master_module_settings.report_types (json array, 0143): tipos habilitados
 *   — 'uso' (acessos a módulos), 'alteracoes' (logs da semana),
 *   'financeiro' (receita por plano × atribuições), 'funil' (negócios por
 *   etapa do funnel_deals). Vazio/sem campo = ['uso'] (comportamento antigo).
 * - master_module_settings.report_emails: json array de emails de destino.
 * - Agrega o período (diária=1d, semanal=7d, mensal=30d) POR DONO, envia um
 *   email HTML pt-BR com cada seção habilitada via $app.newMailClient().
 * - Dedupe: report_last_sent — só reenvia após o intervalo configurado.
 *   Falha de SMTP não quebra o cron (log + catch por dono).
 *
 * Regra da casa (JSVM): toda a lógica vive INLINE no callback do cron —
 * funções de nível superior NÃO são visíveis ('Hook scoping error').
 */
cronAdd('master_usage_reports', '17 7 * * *', () => {
  const now = new Date()
  const freqDays = { diaria: 1, semanal: 7, mensal: 30 }
  const ALL_TYPES = ['uso', 'alteracoes', 'financeiro', 'funil']

  // Todos os registros de settings com agendamento ativo.
  let rows = []
  try {
    rows = $app.findRecordsByFilter(
      'master_module_settings',
      "report_schedule != '' && report_schedule != 'off'",
      '-updated',
      500,
      0,
    )
  } catch (err) {
    console.log('master_usage_reports: falha ao ler settings: ' + err)
    return
  }

  for (let i = 0; i < rows.length; i++) {
    const s = rows[i]
    try {
      const schedule = s.getString('report_schedule')
      const days = freqDays[schedule]
      if (!days) continue

      // Tipos habilitados: json array; vazio → ['uso'] (compatibilidade).
      let types = []
      const rawTypes = s.get('report_types')
      if (rawTypes && rawTypes.length) {
        for (let j = 0; j < rawTypes.length; j++) {
          const v = String(rawTypes[j] || '')
          if (ALL_TYPES.indexOf(v) >= 0 && types.indexOf(v) < 0) types.push(v)
        }
      }
      if (types.length === 0) types = ['uso']

      // Destinatários: json array; aceita array ou string com vírgulas.
      let emails = []
      const raw = s.get('report_emails')
      if (raw && raw.length) {
        for (let j = 0; j < raw.length; j++) {
          const v = String(raw[j] || '').trim()
          if (v && v.indexOf('@') > 0) emails.push(v)
        }
      }
      if (emails.length === 0) continue

      // Só reenvia depois do intervalo (proteção contra reinícios do server).
      const last = s.getString('report_last_sent')
      if (last) {
        const elapsed = (now.getTime() - new Date(last).getTime()) / 864e5
        if (elapsed < days * 0.9) continue
      }

      const ownerId = s.getString('user')
      const from = new Date(now.getTime() - days * 864e5)
      const fromIso = from.toISOString().replace('T', ' ').slice(0, 19)

      // Usuários gerenciados por este dono (ele + permissões concedidas).
      const managed = {}
      managed[ownerId] = true
      try {
        const perms = $app.findRecordsByFilter(
          'master_module_permissions',
          'owner = {:o}',
          '-created',
          2000,
          0,
          { o: ownerId },
        )
        for (let j = 0; j < perms.length; j++) managed[perms[j].getString('user')] = true
      } catch (_) {}

      const periodLabel =
        schedule === 'diaria'
          ? 'últimas 24h'
          : schedule === 'semanal'
            ? 'últimos 7 dias'
            : 'últimos 30 dias'

      let sectionsHtml = ''
      let sentCount = 0

      // ---------- Seção: uso dos módulos ----------
      if (types.indexOf('uso') >= 0) {
        sentCount++
        let events = []
        try {
          const usageRows = $app.findRecordsByFilter(
            'master_module_usage',
            'created >= {:from}',
            '-created',
            5000,
            0,
            { from: fromIso },
          )
          for (let j = 0; j < usageRows.length; j++) {
            if (managed[usageRows[j].getString('user')]) events.push(usageRows[j])
          }
        } catch (_) {}

        const byModule = {}
        const usersSet = {}
        for (let j = 0; j < events.length; j++) {
          const key = events[j].getString('module_key') || '(sem módulo)'
          if (!byModule[key]) byModule[key] = 0
          byModule[key] += 1
          usersSet[events[j].getString('user')] = true
        }
        const top = []
        for (const k in byModule) top.push([k, byModule[k]])
        top.sort(function (a, b) {
          return b[1] - a[1]
        })
        const topRows = top.slice(0, 8)

        let rowsHtml = ''
        for (let j = 0; j < topRows.length; j++) {
          rowsHtml +=
            '<tr><td style="padding:6px 10px;border-bottom:1px solid #eee;">' +
            topRows[j][0] +
            '</td><td style="padding:6px 10px;border-bottom:1px solid #eee;text-align:right;">' +
            topRows[j][1] +
            '</td></tr>'
        }
        if (topRows.length === 0) {
          rowsHtml =
            '<tr><td colspan="2" style="padding:10px;color:#777;">Nenhum acesso registrado no período.</td></tr>'
        }

        sectionsHtml +=
          '<h3 style="font-size:14px;color:#7c3aed;margin:20px 0 6px;">📈 Uso dos módulos</h3>' +
          '<table style="border-collapse:collapse;width:100%;font-size:13px;margin-bottom:8px;">' +
          '<tr><td style="padding:6px 10px;background:#f5f3ff;">Total de acessos</td><td style="padding:6px 10px;background:#f5f3ff;text-align:right;font-weight:bold;">' +
          events.length +
          '</td></tr>' +
          '<tr><td style="padding:6px 10px;border-bottom:1px solid #eee;">Usuários distintos</td><td style="padding:6px 10px;border-bottom:1px solid #eee;text-align:right;">' +
          Object.keys(usersSet).length +
          '</td></tr>' +
          '<tr><td style="padding:6px 10px;border-bottom:1px solid #eee;">Módulos usados</td><td style="padding:6px 10px;border-bottom:1px solid #eee;text-align:right;">' +
          top.length +
          '</td></tr>' +
          '</table>' +
          '<table style="border-collapse:collapse;width:100%;font-size:13px;">' +
          '<tr style="background:#f5f3ff;"><th style="padding:6px 10px;text-align:left;">Módulo</th><th style="padding:6px 10px;text-align:right;">Acessos</th></tr>' +
          rowsHtml +
          '</table>'
      }

      // ---------- Seção: alterações (logs) do período ----------
      if (types.indexOf('alteracoes') >= 0) {
        sentCount++
        let logs = []
        try {
          logs = $app.findRecordsByFilter(
            'master_module_logs',
            'owner = {:o} && created >= {:from}',
            '-created',
            300,
            0,
            { o: ownerId, from: fromIso },
          )
        } catch (_) {}

        let rowsHtml = ''
        for (let j = 0; j < Math.min(logs.length, 15); j++) {
          const lg = logs[j]
          const when = String(lg.get('created') || '')
            .slice(0, 16)
            .replace('T', ' ')
          rowsHtml +=
            '<tr><td style="padding:6px 10px;border-bottom:1px solid #eee;">' +
            (lg.getString('module_title') || lg.getString('module_key') || '(módulo)') +
            '</td><td style="padding:6px 10px;border-bottom:1px solid #eee;">' +
            (lg.getString('action') || '') +
            '</td><td style="padding:6px 10px;border-bottom:1px solid #eee;">' +
            (lg.getString('by_name') || '') +
            '</td><td style="padding:6px 10px;border-bottom:1px solid #eee;color:#888;">' +
            when +
            '</td></tr>'
        }
        if (logs.length === 0) {
          rowsHtml =
            '<tr><td colspan="4" style="padding:10px;color:#777;">Nenhuma alteração registrada no período.</td></tr>'
        }

        sectionsHtml +=
          '<h3 style="font-size:14px;color:#7c3aed;margin:20px 0 6px;">🛠️ Alterações nos módulos</h3>' +
          '<p style="color:#777;font-size:12px;margin:0 0 6px;">' +
          logs.length +
          ' alteração(ões) no período' +
          (logs.length > 15 ? ' (15 mais recentes)' : '') +
          '.</p>' +
          '<table style="border-collapse:collapse;width:100%;font-size:13px;">' +
          '<tr style="background:#f5f3ff;"><th style="padding:6px 10px;text-align:left;">Módulo</th><th style="padding:6px 10px;text-align:left;">Ação</th><th style="padding:6px 10px;text-align:left;">Por</th><th style="padding:6px 10px;text-align:left;">Quando</th></tr>' +
          rowsHtml +
          '</table>'
      }

      // ---------- Seção: financeiro por plano ----------
      if (types.indexOf('financeiro') >= 0) {
        sentCount++
        let plans = []
        let assignments = []
        try {
          plans = $app.findRecordsByFilter('master_plans', 'owner = {:o}', '-price', 200, 0, {
            o: ownerId,
          })
          assignments = $app.findRecordsByFilter(
            'user_plans',
            'owner = {:o}',
            '-created',
            2000,
            0,
            {
              o: ownerId,
            },
          )
        } catch (_) {}

        const byPlan = {}
        for (let j = 0; j < plans.length; j++) {
          byPlan[plans[j].getString('id')] = {
            name: plans[j].getString('name'),
            price: plans[j].getFloat('price'),
            count: 0,
          }
        }
        for (let j = 0; j < assignments.length; j++) {
          const pid = assignments[j].getString('plan')
          if (byPlan[pid]) byPlan[pid].count++
        }

        let totalRev = 0
        let totalAssign = 0
        let rowsHtml = ''
        for (const pid in byPlan) {
          const p = byPlan[pid]
          const rev = p.price * p.count
          totalRev += rev
          totalAssign += p.count
          rowsHtml +=
            '<tr><td style="padding:6px 10px;border-bottom:1px solid #eee;">' +
            p.name +
            '</td><td style="padding:6px 10px;border-bottom:1px solid #eee;text-align:right;">R$ ' +
            p.price.toFixed(2).replace('.', ',') +
            '</td><td style="padding:6px 10px;border-bottom:1px solid #eee;text-align:right;">' +
            p.count +
            '</td><td style="padding:6px 10px;border-bottom:1px solid #eee;text-align:right;font-weight:bold;color:#059669;">R$ ' +
            rev.toFixed(2).replace('.', ',') +
            '</td></tr>'
        }
        if (rowsHtml === '') {
          rowsHtml =
            '<tr><td colspan="4" style="padding:10px;color:#777;">Nenhum plano cadastrado.</td></tr>'
        }

        sectionsHtml +=
          '<h3 style="font-size:14px;color:#7c3aed;margin:20px 0 6px;">💰 Financeiro por plano</h3>' +
          '<table style="border-collapse:collapse;width:100%;font-size:13px;margin-bottom:8px;">' +
          '<tr><td style="padding:6px 10px;background:#f5f3ff;">Receita estimada total</td><td style="padding:6px 10px;background:#f5f3ff;text-align:right;font-weight:bold;color:#059669;">R$ ' +
          totalRev.toFixed(2).replace('.', ',') +
          '</td></tr>' +
          '<tr><td style="padding:6px 10px;border-bottom:1px solid #eee;">Atribuições de plano</td><td style="padding:6px 10px;border-bottom:1px solid #eee;text-align:right;">' +
          totalAssign +
          '</td></tr>' +
          '</table>' +
          '<table style="border-collapse:collapse;width:100%;font-size:13px;">' +
          '<tr style="background:#f5f3ff;"><th style="padding:6px 10px;text-align:left;">Plano</th><th style="padding:6px 10px;text-align:right;">Preço</th><th style="padding:6px 10px;text-align:right;">Assinantes</th><th style="padding:6px 10px;text-align:right;">Receita</th></tr>' +
          rowsHtml +
          '</table>'
      }

      // ---------- Seção: funil / negócios por etapa ----------
      if (types.indexOf('funil') >= 0) {
        sentCount++
        let deals = []
        try {
          deals = $app.findRecordsByFilter(
            'funnel_deals',
            'created >= {:from}',
            '-created',
            2000,
            0,
            { from: fromIso },
          )
        } catch (_) {}
        const stageByUser = {}
        const stageTotals = {}
        for (let j = 0; j < deals.length; j++) {
          if (!managed[deals[j].getString('user')]) continue
          const stage = deals[j].getString('stage') || 'lead_captado'
          const val = deals[j].getFloat('value')
          if (!stageTotals[stage]) stageTotals[stage] = { count: 0, value: 0 }
          stageTotals[stage].count++
          stageTotals[stage].value += val
        }
        for (const st in stageTotals) stageByUser[st] = true

        const STAGE_LABELS = {
          lead_captado: 'Lead captado',
          contato_feito: 'Contato feito',
          proposta_enviada: 'Proposta enviada',
          negociacao: 'Negociação',
          fechado_ganho: 'Fechado (ganho)',
          fechado_perdido: 'Fechado (perdido)',
        }
        let rowsHtml = ''
        for (const st in STAGE_LABELS) {
          if (!stageTotals[st]) continue
          rowsHtml +=
            '<tr><td style="padding:6px 10px;border-bottom:1px solid #eee;">' +
            STAGE_LABELS[st] +
            '</td><td style="padding:6px 10px;border-bottom:1px solid #eee;text-align:right;">' +
            stageTotals[st].count +
            '</td><td style="padding:6px 10px;border-bottom:1px solid #eee;text-align:right;">R$ ' +
            stageTotals[st].value.toFixed(2).replace('.', ',') +
            '</td></tr>'
        }
        if (rowsHtml === '') {
          rowsHtml =
            '<tr><td colspan="3" style="padding:10px;color:#777;">Nenhum negócio registrado pelos usuários gerenciados no período.</td></tr>'
        }

        sectionsHtml +=
          '<h3 style="font-size:14px;color:#7c3aed;margin:20px 0 6px;">🎯 Funil de vendas (novos negócios)</h3>' +
          '<table style="border-collapse:collapse;width:100%;font-size:13px;">' +
          '<tr style="background:#f5f3ff;"><th style="padding:6px 10px;text-align:left;">Etapa</th><th style="padding:6px 10px;text-align:right;">Negócios</th><th style="padding:6px 10px;text-align:right;">Valor</th></tr>' +
          rowsHtml +
          '</table>'
      }

      if (sentCount === 0) continue

      const html =
        '<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;">' +
        '<h2 style="color:#7c3aed;margin:0 0 4px;">Relatório do Controle Global</h2>' +
        '<p style="color:#555;font-size:13px;margin:0 0 16px;">MidiaViva · ' +
        periodLabel +
        '</p>' +
        sectionsHtml +
        '<p style="color:#999;font-size:11px;margin-top:16px;">Relatório automático do Controle Global — configure tipos e frequência em /app/settings.</p>' +
        '</div>'

      const typeLabels = {
        uso: 'uso',
        alteracoes: 'alterações',
        financeiro: 'financeiro',
        funil: 'funil',
      }
      const typeList = types
        .map(function (t) {
          return typeLabels[t] || t
        })
        .join(', ')

      const message = new MailerMessage({
        fromMail: $app.settings().meta.senderAddress,
        fromName: $app.settings().meta.senderName,
        to: emails.map(function (m) {
          return { address: m }
        }),
        subject: 'MidiaViva · Relatório (' + typeList + ') — ' + periodLabel,
        html: html,
      })
      $app.newMailClient().send(message)

      s.set('report_last_sent', now.toISOString().replace('T', ' ').slice(0, 19) + 'Z')
      $app.save(s)
      console.log(
        'master_usage_reports: relatório (' +
          typeList +
          ' · ' +
          schedule +
          ') enviado para ' +
          emails.join(', '),
      )
    } catch (err) {
      // Falha de SMTP ou de agregação não quebra o cron para os demais donos.
      console.log('master_usage_reports: erro ao enviar relatório: ' + err)
    }
  }
})
