/**
 * Presença leve no editor de conteúdo (MidiaViva).
 *
 * Envolve o serviço editor-presence.ts (coleção editor_presence, migration
 * 0205): registra o heartbeat do usuário logado no post aberto e expõe a
 * lista de OUTROS presentes (polling ~10s, janela 30s). Também sincroniza a
 * legenda do post em edição (polling — sem websocket; colaboração leve).
 */
import { useEffect, useRef, useState } from 'react'
import { startEditorPresence, startCaptionSync, type EditorPeer } from '@/services/editor-presence'

interface UseEditorPresenceOptions {
  /** Id do post/conteúdo aberto (vazio = presença desligada). */
  contentId: string
  /** Chamado quando a legenda remota muda e o campo local não está em edição. */
  onRemoteCaption?: (caption: string) => void
  /** true enquanto o usuário local digita a legenda (evita sobrescrever). */
  isCaptionEditing?: () => boolean
}

export function useEditorPresence(options: UseEditorPresenceOptions): EditorPeer[] {
  const { contentId } = options
  const [peers, setPeers] = useState<EditorPeer[]>([])

  // Callbacks em ref: o polling não reinicia a cada render do editor.
  const onRemoteRef = useRef(options.onRemoteCaption)
  const editingRef = useRef(options.isCaptionEditing)
  onRemoteRef.current = options.onRemoteCaption
  editingRef.current = options.isCaptionEditing

  useEffect(() => {
    if (!contentId) {
      setPeers([])
      return
    }
    return startEditorPresence(contentId, setPeers)
  }, [contentId])

  useEffect(() => {
    if (!contentId) return
    return startCaptionSync(
      contentId,
      () => editingRef.current?.() ?? false,
      (cap) => onRemoteRef.current?.(cap),
    )
  }, [contentId])

  return peers
}
