// Preenche a hierarquia da thread ao criar uma resposta em community_replies:
//   - parent_reply vazio  => raiz (reply_path = '')
//   - com parent_reply    => reply_path = path do pai + id do pai, likes_count = 0
// Padrão do projeto (JSVM): callbacks não veem funções de topo — lógica inline.

onRecordCreateRequest(
  'community_replies',
  (e) => {
    try {
      const parentId = String(e.record.get('parent_reply') || '')
      if (parentId && parentId !== e.record.id) {
        let parent = null
        try {
          parent = $app.findRecordById('community_replies', parentId)
        } catch (_) {
          parent = null
        }
        if (parent) {
          // O pai precisa pertencer ao mesmo tópico (evita thread cruzada).
          if (String(parent.get('topic') || '') === String(e.record.get('topic') || '')) {
            const parentPath = String(parent.get('reply_path') || '')
            e.record.set('reply_path', `${parentPath}${parentId}.`)
          } else {
            // Pai de outro tópico: trata como comentário raiz.
            e.record.set('parent_reply', '')
            e.record.set('reply_path', '')
          }
        } else {
          // Pai inexistente: trata como comentário raiz.
          e.record.set('parent_reply', '')
          e.record.set('reply_path', '')
        }
      } else {
        e.record.set('parent_reply', '')
        e.record.set('reply_path', '')
      }
      if (!e.record.get('likes_count')) e.record.set('likes_count', 0)
    } catch (err) {
      console.log('[community_replies_thread] erro ao montar thread:', err)
    }
    e.next()
  },
  'community_replies_thread',
)
