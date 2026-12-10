/**
 * Presença e sincronização leve no editor de conteúdo (MidiaViva).
 *
 * Nível LEVE (pedido do usuário): nada de websocket nem CRDT.
 * - Presença: registro na coleção editor_presence (migration 0205, regra
 *   create/update pelo próprio usuário, leitura por qualquer autenticado) com
 *   content_id. Polling a cada ~10s: upsert do próprio heartbeat e leitura dos
 *   outros (created/updated nos últimos 30s) para mostrar avatar/iniciais.
 * - Legenda: polling do registro do post (só campos caption/updated); se o
 *   `updated` remoto mudou e o campo local NÃO está em edição, o valor é
 *   aplicado. Em edição, o valor remoto é ignorado (e o local vence no próximo
 *   save normal do editor).
 *
 * Regras de casa: só o client PocketBase (src/lib/pocketbase/client.ts); nenhum
 * userId hard-coded; nenhuma coleção inteira lida (filtro por content_id).
 */
import pb from '@/lib/pocketbase/client'

const HEARTBEAT_MS = 10_000
const PRESENCE_WINDOW_MS = 30_000

export interface EditorPeer {
  id: string
  name: string
  initials: string
  avatarUrl: string
  isMe: boolean
}

function initialsOf(name: string): string {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (parts.length === 0) return '?'
  const first = parts[0][0] || ''
  const last = parts.length > 1 ? parts[parts.length - 1][0] : ''
  return (first + last).toUpperCase()
}

/**
 * Liga a presença do usuário logado num conteúdo. Retorna um cancelador.
 * Devolve os pares via callback `onPeers` a cada ciclo (array completo).
 */
export function startEditorPresence(
  contentId: string,
  onPeers: (peers: EditorPeer[]) => void,
): () => void {
  let stopped = false
  let timer: ReturnType<typeof setInterval> | null = null
  let myRecordId = ''

  const me = pb.authStore.record
  const myId = me?.id || ''

  const tick = async () => {
    if (stopped || !myId || !contentId) return
    try {
      // Upsert do próprio heartbeat (uma linha por usuário+conteúdo).
      if (myRecordId) {
        try {
          const rec = await pb.collection('editor_presence').getOne(myRecordId)
          await pb.collection('editor_presence').update(rec.id, {
            content_id: contentId,
            seen_at: new Date().toISOString(),
          })
        } catch {
          myRecordId = ''
        }
      }
      if (!myRecordId) {
        // Procura a minha linha existente para este conteúdo (limit 1).
        const mine = await pb.collection('editor_presence').getList(1, 1, {
          filter: pb.filter('user = {:user} && content_id = {:cid}', {
            user: myId,
            cid: contentId,
          }),
        })
        if (mine.items.length > 0) {
          myRecordId = mine.items[0].id
        } else {
          try {
            const created = await pb.collection('editor_presence').create({
              user: myId,
              content_id: contentId,
              seen_at: new Date().toISOString(),
            })
            myRecordId = created.id
          } catch {
            // Corrida de create (índice único) — o próximo tick tenta update.
          }
        }
      }

      // Leitura dos pares (regra de leitura: qualquer autenticado; filtro
      // por content_id, nunca a coleção inteira).
      const cutoff = new Date(Date.now() - PRESENCE_WINDOW_MS).toISOString()
      const rows = await pb.collection('editor_presence').getFullList<Record<string, unknown>>({
        filter: pb.filter('content_id = {:cid} && updated >= {:cutoff} && user != {:me}', {
          cid: contentId,
          cutoff,
          me: myId,
        }),
        limit: 20,
        sort: '-updated',
        expand: 'user',
      })

      const peers: EditorPeer[] = []
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i]
        const user = (row['expand'] as Record<string, unknown> | undefined)?.['user'] as
          | Record<string, unknown>
          | undefined
        const name = String(user?.['name'] || user?.['email'] || 'Alguém')
        peers.push({
          id: String(row['id'] || ''),
          name,
          initials: initialsOf(name),
          avatarUrl: String(user?.['avatar'] || ''),
          isMe: false,
        })
      }
      onPeers(peers)
    } catch (err) {
      // Falha silenciosa: presença nunca quebra o editor.
      console.warn('[editor-presence] ciclo falhou', err)
    }
  }

  void tick()
  timer = setInterval(() => void tick(), HEARTBEAT_MS)

  return () => {
    stopped = true
    if (timer) clearInterval(timer)
    onPeers([])
  }
}

/**
 * Polling leve do campo legenda (caption) de um post.
 * - onRemote(caption) é chamado SÓ quando o `updated` remoto mudou e o editor
 *   NÃO está com o campo em edição (isEditing() falso).
 * - Devolve um cancelador.
 */
export function startCaptionSync(
  postId: string,
  isEditing: () => boolean,
  onRemote: (caption: string) => void,
): () => void {
  let stopped = false
  let lastUpdated = ''

  const tick = async () => {
    if (stopped || !postId) return
    try {
      const rec = await pb.collection('posts').getOne<Record<string, unknown>>(postId)
      const remoteUpdated = String(rec['updated'] || '')
      const remoteCaption = String(rec['caption'] ?? '')
      if (!lastUpdated) {
        lastUpdated = remoteUpdated // primeira leitura: baseline, não aplica
        return
      }
      if (remoteUpdated && remoteUpdated !== lastUpdated && !isEditing()) {
        lastUpdated = remoteUpdated
        onRemote(remoteCaption)
      } else if (remoteUpdated) {
        lastUpdated = remoteUpdated
      }
    } catch {
      // Post pode ter sido apagado; silencioso.
    }
  }

  void tick()
  const timer = setInterval(() => void tick(), HEARTBEAT_MS)
  return () => {
    stopped = true
    clearInterval(timer)
  }
}
