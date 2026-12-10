/// <reference path="../pb_data/types.d.ts" />
/**
 * Hook — Notificação de novo comentário em criação do Studio.
 *
 * Quando um comentário é criado em studio_creation_comments (migration 0186),
 * notifica o DONO da criação via notifications (tipo 'studio_comment', migration
 * 0130 — mesmo tipo usado pelo hook studio_edit_comments, que cobre
 * studio_edit_comments/posts; este cobre as criações da galeria).
 *
 * A coleção notifications tem createRule '@request.auth.id = user' — criação
 * cross-user pelo cliente é bloqueada, por isso a notificação é server-side.
 *
 * ATENÇÃO (limitação do JSVM — erro 'Hook scoping error' na v0.0.188):
 * callbacks de hook NÃO enxergam funções/const de nível superior — toda a
 * lógica vive inline dentro do corpo do callback.
 *
 * Regra: nunca notifica o próprio autor do comentário (auto-notificação).
 * O comentário tem a regra de leitura por dono da criação OU colaborador —
 * quem comenta sempre é um usuário autenticado distinto do dono na prática.
 *
 * WHATSAPP: se users.phone do dono estiver preenchido, envia também mensagem
 * de texto via WhatsApp usando a CONTA DO DONO conectada (owner_toolkits:
 * ["whatsapp"], $connectors.executeAsOwner com WHATSAPP_SEND_MESSAGE e o
 * Phone Number ID do env WHATSAPP_PHONE_NUMBER_ID). Sem phone ou sem env,
 * o WhatsApp é pulado com log — e-mail/in-app NUNCA são interrompidos
 * (try/catch próprio).
 */
onRecordAfterCreateSuccess((e) => {
  // Destino e conteúdo do WhatsApp resolvidos cedo: usados no final do hook.
  let ownerPhone = ''
  let waText = ''
  let waUserId = ''
  try {
    const creationId = String(e.record.getString('creation') || '')
    const authorId = String(e.record.getString('user') || '')
    if (!creationId || !authorId) {
      return e.next()
    }

    // Nome do autor: do users (usado na notificação in-app e no WhatsApp).
    let authorName = ''
    let ownerUserId = ''
    let creationTitle = ''
    try {
      const creation = $app.findRecordById('studio_creations', creationId)
      ownerUserId = String(creation.getString('user') || '')
      creationTitle = String(creation.getString('title') || '')
    } catch (_) {
      ownerUserId = ''
    }

    // Sem dono identificável, ou o comentário é do próprio dono: nada a fazer.
    if (!ownerUserId || ownerUserId === authorId) {
      return e.next()
    }

    // Nome do autor: do users (para notificação in-app e WhatsApp).
    try {
      const author = $app.findRecordById('users', authorId)
      authorName = String(author.getString('name') || '')
    } catch (_) {
      authorName = ''
    }

    const content = String(e.record.getString('content') || '').slice(0, 120)
    const notifCol = $app.findCollectionByNameOrId('notifications')
    const notif = new Record(notifCol)
    notif.set('user', ownerUserId)
    notif.set('type', 'studio_comment')
    notif.set('actor_name', authorName || 'Um colaborador')
    notif.set(
      'message',
      'novo comentário em "' +
        (creationTitle || 'sua criação') +
        '": ' +
        (content || '(sem texto)'),
    )
    notif.set('is_read', false)
    $app.save(notif)

    // ---- WhatsApp ao dono (conta do dono, owner_toolkits) ------------------
    // Resolvido dentro do MESMO try que já carregou a criação: phone/name do
    // users do dono + texto da mensagem. Falha aqui NÃO interrompe o fluxo.
    // (waUserId copia ownerUserId p/ fora do escopo do try — usado no log.)
    try {
      if (ownerUserId) {
        waUserId = ownerUserId
        const ownerRec = $app.findRecordById('users', ownerUserId)
        try {
          ownerPhone = String(ownerRec.getString('phone') || '').trim()
        } catch (_) {
          ownerPhone = '' // campo phone ainda não existe — migration 0189
        }
        // Preferência do dono (migration 0190): notify_whatsapp ausente ou
        // true = recebe; false = WhatsApp pulado (notificação in-app segue).
        try {
          if (ownerRec.getBool('notify_whatsapp') === false) ownerPhone = ''
        } catch (_) {
          // campo ainda não existe — comporta-se como opt-in
        }
      }
    } catch (_) {
      ownerPhone = ''
    }
    // Normaliza para formato internacional: só dígitos; BR sem DDI (10-11
    // dígitos) ganha prefixo 55 — Meta API exige E.164 completo.
    if (ownerPhone) {
      const waDigits = ownerPhone.replace(/\D/g, '')
      ownerPhone = waDigits.length === 10 || waDigits.length === 11 ? '55' + waDigits : waDigits
      waText =
        '💬 MidiaViva · Novo comentário no Studio\n\n' +
        (authorName || 'Um colaborador') +
        ' comentou em "' +
        (creationTitle || 'sua criação') +
        '":\n\n' +
        (content || '(sem texto)') +
        '\n\nAbra o Studio para responder: midiaviva.ai/app/studio'
    }
  } catch (err) {
    $app.logger().error('studio_creation_comment_notify falhou: ' + String(err))
  }

  // Envio WhatsApp FORA do try principal: qualquer exceção aqui (conector
  // offline, env ausente) fica presa neste bloco — e-mail/in-app já saíram.
  if (ownerPhone && waText) {
    try {
      const phoneNumberId = ($os.getenv('WHATSAPP_PHONE_NUMBER_ID') || '').trim()
      if (!phoneNumberId) {
        $app
          .logger()
          .warn(
            'studio_creation_comment_notify: WHATSAPP_PHONE_NUMBER_ID ausente — WhatsApp pulado p/ ' +
              waUserId,
          )
      } else {
        const waRes = $connectors.executeAsOwner('whatsapp', 'WHATSAPP_SEND_MESSAGE', {
          text: waText,
          to_number: ownerPhone,
          phone_number_id: phoneNumberId,
        })
        if (!waRes || !waRes.successful) {
          $app
            .logger()
            .warn(
              'studio_creation_comment_notify: WhatsApp falhou p/ ' +
                waUserId +
                ': ' +
                String((waRes && waRes.error) || 'desconhecido'),
            )
        }
      }
    } catch (waErr) {
      $app
        .logger()
        .error('studio_creation_comment_notify: erro inesperado no WhatsApp: ' + String(waErr))
    }
  }

  return e.next()
}, 'studio_creation_comments')
