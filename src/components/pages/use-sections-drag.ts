// Drag-and-drop nativo (HTML5) para reordenar as seções do editor de landing.
// Sem dependência nova: dataTransfer + índices; teclado continua pelas setas.
import { useState } from 'react'
import type { LandingSection } from '@/services/landing-pages'

export function useSectionsDrag(
  sections: LandingSection[],
  setSections: (next: LandingSection[]) => void,
  markDirty: () => void,
) {
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const [overIndex, setOverIndex] = useState<number | null>(null)

  const handlePropsFor = (index: number) => ({
    draggable: true,
    onDragStart: (e: React.DragEvent) => {
      setDragIndex(index)
      try {
        e.dataTransfer.setData('text/plain', String(index))
      } catch {
        /* alguns navegadores bloqueiam setData em testes — ignorar */
      }
      e.dataTransfer.effectAllowed = 'move'
    },
    onDragEnd: () => {
      setDragIndex(null)
      setOverIndex(null)
    },
  })

  const dropPropsFor = (index: number) => ({
    onDragOver: (e: React.DragEvent) => {
      e.preventDefault()
      e.dataTransfer.dropEffect = 'move'
      if (dragIndex !== null && dragIndex !== index) setOverIndex(index)
    },
    onDragLeave: () => setOverIndex((cur) => (cur === index ? null : cur)),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault()
      const raw = e.dataTransfer.getData('text/plain')
      const from = raw !== '' ? Number(raw) : dragIndex
      setDragIndex(null)
      setOverIndex(null)
      if (from === null || !Number.isFinite(from)) return
      const f = Number(from)
      if (f < 0 || f >= sections.length || f === index) return
      const next = [...sections]
      const [moved] = next.splice(f, 1)
      next.splice(index, 0, moved)
      setSections(next)
      markDirty()
    },
  })

  return { dragIndex, overIndex, handlePropsFor, dropPropsFor }
}
