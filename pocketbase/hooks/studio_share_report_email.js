/**
 * POST /backend/v1/studio/share-report-email — envia o relatório de
 * compartilhamentos do Studio por e-mail para o próprio usuário (dono).
 *
 * Corpo (opcional): { range: 'all'|'7d'|'30d'|'90d'|'month', target: 'all'|'feed'|'library' }
 * Mesma semântica de período/destino de src/services/studio-share-export.ts
 * (concluídos entram pela data do evento — proxy updated/created; agendados
 * pendentes são estado atual).
 *
 * Entrega: anexo CSV (padrão da casa: BOM UTF-8 + ponto-e-vírgula + datas
 * pt-BR) via MessageAttachment, com fallback para tabela HTML no corpo quando
 * o anexo falha. E-mail no visual MidiaViva (roxo #7c3aed), mesmo padrão de
 * studio_share_notify.js.
 *
 * Dono-only fail-closed: exige auth e valida que cada criação pertence ao
 * usuário autenticado.
 */
routerAdd(
  'POST',
  '/backend/v1/studio/share-report-email',
  async (e) => {
    const LOG = '[StudioShareReportEmail]'
    await e.next()
    const info = e.requestInfo()
    const auth = info?.auth
    if (!auth) {
      return e.json(401, { sent: false, error: 'Não autorizado.' })
    }
    const userId = String(auth.id || '')

    let range = '30d'
    let target = 'all'
    try {
      const body = info?.body || {}
      const r = String(body.range || '')
      if (['all', '7d', '30d', '90d', 'month'].indexOf(r) !== -1) range = r
      const t = String(body.target || '')
      if (['all', 'feed', 'library'].indexOf(t) !== -1) target = t
    } catch (_) {
      /* padrão: últimos 30 dias, todos os destinos */
    }

    // Janela do período (idêntica a resolveStudioSharesRange no frontend).
    let fromMs = null
    let toMs = null
    let rangeLabel = 'Todo o período'
    if (range !== 'all') {
      const now = new Date()
      toMs = now.getTime()
      if (range === 'month') {
        fromMs = new Date(now.getFullYear(), now.getMonth(), 1).getTime()
        rangeLabel = 'Mês atual'
      } else {
        const days = range === '7d' ? 7 : range === '30d' ? 30 : 90
        fromMs = toMs - days * 86400000
        rangeLabel = 'Últimos ' + days + ' dias'
      }
    }
    const targetLabel =
      target === 'feed' ? 'Só feed' : target === 'library' ? 'Só biblioteca' : 'Todos os destinos'

    try {
      // Dono-only: busca APENAS criações do usuário autenticado (fail-closed).
      const rows = e.app.findRecordsByFilter(
        'studio_creations',
        'user = {:uid}',
        '-updated',
        500,
        0,
        { uid: userId },
      )

      // Normaliza os registros para a mesma forma do frontend.
      const items = []
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i]
        const get = (k, d) => {
          try {
            const v = r.get(k)
            return v === undefined || v === null ? d : v
          } catch (_) {
            return d
          }
        }
        let shareRecurrence = String(get('share_recurrence', '') || '')
        if (shareRecurrence !== 'weekly' && shareRecurrence !== 'monthly') shareRecurrence = ''
        items.push({
          id: String(r.id || ''),
          title: String(get('title', '') || ''),
          type: String(get('type', '') || ''),
          created: String(get('created', '') || ''),
          updated: String(get('updated', '') || ''),
          shared_to_feed: Boolean(get('shared_to_feed', false)),
          shared_to_library: Boolean(get('shared_to_library', false)),
          feed_topic_id: String(get('feed_topic_id', '') || ''),
          share_status: String(get('share_status', '') || ''),
          scheduled_share_at: String(get('scheduled_share_at', '') || ''),
          share_recurrence: shareRecurrence,
        })
      }

      // Filtro período + destino (mesma semântica de buildSharesCsvRows).
      const hasFeedOf = (it) => Boolean(it.shared_to_feed || it.feed_topic_id)
      const hasLibraryOf = (it) => Boolean(it.shared_to_library)
      const tsOf = (it) => {
        if (it.share_status === 'scheduled' && it.scheduled_share_at) {
          const d = new Date(it.scheduled_share_at)
          if (!isNaN(d.getTime())) return d.getTime()
        }
        const d2 = it.updated ? new Date(it.updated) : it.created ? new Date(it.created) : null
        return d2 && !isNaN(d2.getTime()) ? d2.getTime() : Date.now()
      }

      const filtered = []
      for (let i = 0; i < items.length; i++) {
        const it = items[i]
        const hasAny = hasFeedOf(it) || hasLibraryOf(it) || it.share_status !== ''
        if (!hasAny) continue
        if (target === 'feed' && !hasFeedOf(it)) continue
        if (target === 'library' && !hasLibraryOf(it)) continue
        const t = tsOf(it)
        if (fromMs !== null && t < fromMs) continue
        if (toMs !== null && t > toMs) continue
        filtered.push(it)
      }
      // Mais recentes primeiro.
      filtered.sort(function (a, b) {
        return tsOf(b) - tsOf(a)
      })

      // ---- CSV (padrão da casa: BOM + ponto-e-vírgula + datas pt-BR) ------
      const pad = (n) => (n < 10 ? '0' + n : String(n))
      const fmtBr = (iso) => {
        if (!iso) return ''
        const d = new Date(iso)
        if (isNaN(d.getTime())) return ''
        return (
          pad(d.getDate()) +
          '/' +
          pad(d.getMonth() + 1) +
          '/' +
          d.getFullYear() +
          ' ' +
          pad(d.getHours()) +
          ':' +
          pad(d.getMinutes())
        )
      }
      const cell = (v) =>
        '"' + String(v === undefined || v === null ? '' : v).replace(/"/g, '""') + '"'
      const statusLabel = (it) => {
        if (it.share_status === 'scheduled') return 'Agendado'
        if (it.share_status === 'failed') return 'Falhou'
        if (hasFeedOf(it) || hasLibraryOf(it)) return 'Compartilhado'
        return '—'
      }
      const recLabel = (it) =>
        it.share_recurrence === 'weekly'
          ? 'Semanal'
          : it.share_recurrence === 'monthly'
            ? 'Mensal'
            : '—'

      let csv =
        '\uFEFF' +
        [
          'Título',
          'Tipo',
          'Status',
          'Feed',
          'Biblioteca',
          'Data do compartilhamento',
          'Agendado para',
          'Recorrência',
          'Criado em',
          'ID',
        ].join(';') +
        '\n'
      for (let i = 0; i < filtered.length; i++) {
        const it = filtered[i]
        const done = hasFeedOf(it) || hasLibraryOf(it)
        csv +=
          [
            cell(it.title || 'Criação do Studio'),
            cell(it.type),
            cell(statusLabel(it)),
            cell(hasFeedOf(it) ? 'Sim' : 'Não'),
            cell(hasLibraryOf(it) ? 'Sim' : 'Não'),
            cell(done ? fmtBr(it.updated || it.created) : ''),
            cell(
              it.share_status === 'scheduled' && it.scheduled_share_at
                ? fmtBr(it.scheduled_share_at)
                : '',
            ),
            cell(recLabel(it)),
            cell(fmtBr(it.created)),
            cell(it.id),
          ].join(';') + '\n'
      }

      // ---- Destinatário: o próprio dono -----------------------------------
      let ownerEmail = ''
      let ownerName = ''
      try {
        const owner = e.app.findRecordById('users', userId)
        ownerEmail = String(owner.email() || '')
        ownerName = String(owner.get('name') || '')
      } catch (_) {
        ownerEmail = String(auth.get('email') || '')
      }
      if (!ownerEmail) {
        return e.json(400, { sent: false, error: 'Não foi possível identificar seu e-mail.' })
      }

      // ---- Corpo HTML (visual MidiaViva) ----------------------------------
      const periodText = rangeLabel + ' · ' + targetLabel
      let tableRows = ''
      const maxRows = 60
      const shown = Math.min(filtered.length, maxRows)
      for (let i = 0; i < shown; i++) {
        const it = filtered[i]
        const done = hasFeedOf(it) || hasLibraryOf(it)
        tableRows +=
          '<tr>' +
          '<td style="padding:6px 10px;border-bottom:1px solid #e9e4f5;">' +
          String(it.title || 'Criação do Studio') +
          '</td>' +
          '<td style="padding:6px 10px;border-bottom:1px solid #e9e4f5;">' +
          String(it.type || '—') +
          '</td>' +
          '<td style="padding:6px 10px;border-bottom:1px solid #e9e4f5;">' +
          statusLabel(it) +
          '</td>' +
          '<td style="padding:6px 10px;border-bottom:1px solid #e9e4f5;text-align:center;">' +
          (hasFeedOf(it) ? 'Sim' : 'Não') +
          '</td>' +
          '<td style="padding:6px 10px;border-bottom:1px solid #e9e4f5;text-align:center;">' +
          (hasLibraryOf(it) ? 'Sim' : 'Não') +
          '</td>' +
          '<td style="padding:6px 10px;border-bottom:1px solid #e9e4f5;">' +
          (done ? fmtBr(it.updated || it.created) : '—') +
          '</td>' +
          '</tr>'
      }
      const html =
        '<div style="font-family:Arial,Helvetica,sans-serif;max-width:640px;margin:0 auto;color:#1f1235;">' +
        '<div style="background:#7c3aed;border-radius:12px 12px 0 0;padding:20px 24px;">' +
        '<h1 style="color:#ffffff;font-size:18px;margin:0;">MidiaViva · Relatório de compartilhamentos</h1>' +
        '<p style="color:#e9d5ff;font-size:13px;margin:4px 0 0;">' +
        periodText +
        '</p>' +
        '</div>' +
        '<div style="border:1px solid #e9e4f5;border-top:none;border-radius:0 0 12px 12px;padding:20px 24px;">' +
        '<p style="font-size:14px;margin:0 0 12px;">Olá' +
        (ownerName ? ', ' + ownerName : '') +
        '! Aqui está o resumo dos seus compartilhamentos e agendamentos do Studio.</p>' +
        '<p style="font-size:13px;margin:0 0 16px;"><strong>' +
        filtered.length +
        '</strong> registro(s) no período.</p>' +
        (filtered.length === 0
          ? '<p style="font-size:13px;color:#6b7280;">Nenhum compartilhamento ou agendamento neste período/destino.</p>'
          : '<table style="width:100%;border-collapse:collapse;font-size:12px;">' +
            '<thead><tr>' +
            '<th style="text-align:left;padding:6px 10px;border-bottom:2px solid #7c3aed;">Título</th>' +
            '<th style="text-align:left;padding:6px 10px;border-bottom:2px solid #7c3aed;">Tipo</th>' +
            '<th style="text-align:left;padding:6px 10px;border-bottom:2px solid #7c3aed;">Status</th>' +
            '<th style="text-align:center;padding:6px 10px;border-bottom:2px solid #7c3aed;">Feed</th>' +
            '<th style="text-align:center;padding:6px 10px;border-bottom:2px solid #7c3aed;">Biblioteca</th>' +
            '<th style="text-align:left;padding:6px 10px;border-bottom:2px solid #7c3aed;">Data</th>' +
            '</tr></thead><tbody>' +
            tableRows +
            '</tbody></table>' +
            (filtered.length > maxRows
              ? '<p style="font-size:12px;color:#6b7280;margin-top:10px;">(Exibindo ' +
                maxRows +
                ' de ' +
                filtered.length +
                ' registros — o CSV anexo traz a lista completa.)</p>'
              : '')) +
        '</div>' +
        '<p style="font-size:11px;color:#9ca3af;margin:16px 0 0;text-align:center;">Enviado automaticamente pelo MidiaViva Studio.</p>' +
        '</div>'

      // ---- Envio (MailerMessage no padrão de studio_share_notify.js) ------
      // Anexo CSV não é garantido no JSVM — a entrega é a TABELA HTML no corpo
      // (visual MidiaViva #7c3aed); o CSV completo segue disponível no botão
      // "CSV" do Studio. Se o anexo existir, vai junto.
      const meta = $app.settings().meta
      const message = new MailerMessage({
        fromMail: meta.senderAddress,
        fromName: meta.senderName,
        to: [{ address: ownerEmail }],
        subject: 'MidiaViva · Relatório de compartilhamentos (' + periodText + ')',
        html: html,
      })

      // Anexo: attachments é um mapa {nome: io.Reader} — conteúdo em memória
      // via $filesystem.fileFromBytes (padrão da discussão #6609 do PocketBase).
      // Falha aqui NUNCA derruba o envio: o corpo já traz a tabela HTML.
      let attached = false
      const filename =
        'compartilhamentos-studio-' +
        (range === 'all' ? 'todo-periodo' : range) +
        (target === 'all' ? '' : '-' + target) +
        '.csv'
      try {
        const csvFile = $filesystem.fileFromBytes(csv, filename)
        const reader = csvFile.reader.open()
        try {
          message.attachments[filename] = reader
          attached = true
        } finally {
          reader.close()
        }
      } catch (attErr) {
        console.log(LOG + ' Anexo CSV não suportado — só tabela HTML no corpo:', attErr)
      }

      try {
        $app.newMailClient().send(message)
        console.log(
          LOG +
            ' Relatório enviado para ' +
            ownerEmail +
            ' (' +
            periodText +
            ', ' +
            filtered.length +
            ' registros, anexo=' +
            attached +
            ')',
        )
        return e.json(200, {
          sent: true,
          recipient: ownerEmail,
          rows: filtered.length,
          error: null,
        })
      } catch (mailErr) {
        console.log(LOG + ' Erro ao enviar para ' + ownerEmail + ':', mailErr)
        return e.json(200, { sent: false, error: 'Falha ao enviar o e-mail.' })
      }
    } catch (err) {
      console.log(LOG + ' Erro geral:', err)
      return e.json(200, { sent: false, error: 'Falha ao montar o relatório.' })
    }
  },
  $apis.requireAuth(),
)
