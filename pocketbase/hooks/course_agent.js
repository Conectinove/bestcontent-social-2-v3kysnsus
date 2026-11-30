// Rota do agente nativo de CURSOS (padrão exato de studio_agent.js + checagem
// admin server-side, como community_metrics.js).
routerAdd(
  'POST',
  '/backend/v1/ai/course-chat',
  (e) => {
    try {
      const info = e.requestInfo()
      const body = info.body || {}
      const userId = e.auth?.id
      if (!userId) return e.unauthorizedError('Autenticação necessária.')
      if (!body.message?.trim()) return e.badRequestError('Mensagem é obrigatória.')

      // Admin-only: valida role no servidor (client só esconde o painel).
      const admin = $app.findRecordById('users', userId).get('role')
      if (admin !== 'admin') {
        return e.forbiddenError('Apenas administradores podem usar o agente de cursos.')
      }

      const context =
        typeof body.context === 'string' && body.context.trim()
          ? body.context.trim().slice(0, 4000)
          : ''

      const message = context
        ? `[CONTEXTO DO CURSO ABERTO]\n${context}\n\n${body.message}`
        : body.message

      const result = $ai.agent('course-agent').chat({
        user_id: userId,
        conversation_id: body.conversation_id || null,
        message,
      })

      return e.json(200, {
        conversation_id: result.conversation_id,
        content: result.content,
        citations: result.citations,
        message_id: result.message_id,
      })
    } catch (err) {
      if (err instanceof SkipAiConfigError)
        return e.json(503, { error: 'IA temporariamente indisponível' })
      if (err instanceof SkipAiAgentsError) {
        const status = err.status || 500
        return e.json(status, {
          error: status >= 500 ? 'Falha na resposta do assistente' : err.message,
        })
      }
      if (err instanceof SkipAiError) {
        const status = err.status || 502
        return e.json(status, { error: 'Serviço de IA indisponível no momento' })
      }
      throw err
    }
  },
  $apis.requireAuth(),
)
