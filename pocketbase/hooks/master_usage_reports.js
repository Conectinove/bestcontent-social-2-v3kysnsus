/// <reference path="../pb_data/types.d.ts" />
/**
 * Cron de relatórios automáticos por email (0.0.339) — pedido do Usuário
 * Master: "agendar relatórios automáticos por email".
 *
 * - master_module_settings.report_schedule: 'diaria' | 'semanal' | 'mensal'
 *   ('off' ou vazio = desligado).
 * - master_module_settings.report_emails: json array de emails de destino.
 * - Agrega master_module_usage do período (diária=1d, semanal=7d,
 *   mensal=30d) por dono de catálogo e envia HTML pt-BR via
 *   $app.newMailClient(). Registra report_last_sent; falha de SMTP não
 *   quebra o cron (log + erro tratado).
 *
 * Regra da casa (JSVM): toda a lógica vive INLINE no callback do cron —
 * funções de nível superior NÃO são visíveis ('Hook scoping error').
 */
cronAdd('master_usage_reports', '17 7 * * *', () => {
  const now = new Date()
  const freqDays = { diaria: 1, semanal: 7, mensal: 30 }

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

      // Agrega o uso do período para os usuários gerenciados pelo dono.
      const from = new Date(now.getTime() - days * 864e5)
      const fromIso = from.toISOString().replace('T', ' ').slice(0, 19)

      const events = []
      const usageRows = $app.findRecordsByFilter(
        'master_module_usage',
        'created >= {:from}',
        '-created',
        5000,
        0,
        { from: fromIso },
      )
      // Mantém apenas eventos de usuários gerenciados por este dono.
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
      for (let j = 0; j < usageRows.length; j++) {
        if (managed[usageRows[j].getString('user')]) events.push(usageRows[j])
      }

      // Top módulos (até 8) e totais.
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

      const periodLabel =
        schedule === 'diaria'
          ? 'últimas 24h'
          : schedule === 'semanal'
            ? 'últimos 7 dias'
            : 'últimos 30 dias'
      const html =
        '<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;">' +
        '<h2 style="color:#7c3aed;margin:0 0 4px;">Relatório de uso dos módulos</h2>' +
        '<p style="color:#555;font-size:13px;margin:0 0 16px;">MidiaViva · ' +
        periodLabel +
        '</p>' +
        '<table style="border-collapse:collapse;width:100%;font-size:13px;margin-bottom:16px;">' +
        '<tr style="background:#f5f3ff;"><th style="padding:6px 10px;text-align:left;">Métrica</th><th style="padding:6px 10px;text-align:right;">Valor</th></tr>' +
        '<tr><td style="padding:6px 10px;border-bottom:1px solid #eee;">Total de acessos</td><td style="padding:6px 10px;border-bottom:1px solid #eee;text-align:right;font-weight:bold;">' +
        events.length +
        '</td></tr>' +
        '<tr><td style="padding:6px 10px;border-bottom:1px solid #eee;">Usuários distintos</td><td style="padding:6px 10px;border-bottom:1px solid #eee;text-align:right;">' +
        Object.keys(usersSet).length +
        '</td></tr>' +
        '<tr><td style="padding:6px 10px;border-bottom:1px solid #eee;">Módulos usados</td><td style="padding:6px 10px;border-bottom:1px solid #eee;text-align:right;">' +
        top.length +
        '</td></tr>' +
        '</table>' +
        '<h3 style="font-size:14px;margin:0 0 6px;">Top módulos</h3>' +
        '<table style="border-collapse:collapse;width:100%;font-size:13px;">' +
        '<tr style="background:#f5f3ff;"><th style="padding:6px 10px;text-align:left;">Módulo</th><th style="padding:6px 10px;text-align:right;">Acessos</th></tr>' +
        rowsHtml +
        '</table>' +
        '<p style="color:#999;font-size:11px;margin-top:16px;">Relatório automático do Controle Global — configure a frequência em /app/settings.</p>' +
        '</div>'

      const message = new MailerMessage({
        fromMail: $app.settings().meta.senderAddress,
        fromName: $app.settings().meta.senderName,
        to: emails.map(function (m) {
          return { address: m }
        }),
        subject: 'MidiaViva · Relatório de uso dos módulos (' + periodLabel + ')',
        html: html,
      })
      $app.newMailClient().send(message)

      s.set('report_last_sent', now.toISOString().replace('T', ' ').slice(0, 19) + 'Z')
      $app.save(s)
      console.log(
        'master_usage_reports: relatório (' + schedule + ') enviado para ' + emails.join(', '),
      )
    } catch (err) {
      // Falha de SMTP ou de agregação não quebra o cron para os demais donos.
      console.log('master_usage_reports: erro ao enviar relatório: ' + err)
    }
  }
})
