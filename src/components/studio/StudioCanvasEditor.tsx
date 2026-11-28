/**
 * Editor em Canvas (estilo Canva simplificado) para o AI Media Studio:
 * superfície onde o material é exibido como fundo e o usuário adiciona e
 * arrasta livremente textos, imagens e formas — com seleção, handles de
 * redimensionar/rodar, ordem de camadas, duplicar e excluir.
 *
 * Persistência: o estado dos elementos vai no campo `text_layers` do snapshot
 * de versões (studio_edit_versions), padrão da casa — sem migration nova.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Copy,
  ImagePlus,
  Link2,
  Loader2,
  RotateCw,
  Save,
  Square,
  Circle,
  Type as TypeIcon,
  Trash2,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { useToast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'
import type { StudioCreationRecord } from '@/services/ai-studio'
import {
  loadCanvasElements,
  saveCanvasComposition,
  type CanvasElement,
} from '@/services/studio-canvas'

// ---------------------------------------------------------------------------
// Modelo de dados local
// ---------------------------------------------------------------------------

type DragMode = 'move' | 'resize' | 'rotate' | null

interface DragState {
  mode: DragMode
  id: string
  startX: number
  startY: number
  origX: number
  origY: number
  origW: number
  origH: number
  origRot: number
  /** Canto do handle de resize (número do 0 a 3, sentido horário). */
  corner?: number
}

const MIN_SIZE = 16

/** Cor padrão por tipo de elemento. */
const SHAPE_DEFAULTS = {
  rect: { fill: '#7c3aed' },
  circle: { fill: '#0ea5e9' },
}

const QUICK_COLORS = ['#ffffff', '#0f172a', '#7c3aed', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444']

// ---------------------------------------------------------------------------
// Helpers de geometria
// ---------------------------------------------------------------------------

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v))
}

// ---------------------------------------------------------------------------
// Componente
// ---------------------------------------------------------------------------

interface StudioCanvasEditorProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  creation: StudioCreationRecord | null
}

export const StudioCanvasEditor: React.FC<StudioCanvasEditorProps> = ({
  open,
  onOpenChange,
  creation,
}) => {
  const { toast } = useToast()
  const surfaceRef = useRef<HTMLDivElement | null>(null)
  const [elements, setElements] = useState<CanvasElement[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [imageUrlInput, setImageUrlInput] = useState('')
  const [isImageDialogOpen, setIsImageDialogOpen] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [imgReady, setImgReady] = useState(false)
  const dragRef = useRef<DragState | null>(null)

  // Reset ao abrir + carregar composição salva (última versão de edição)
  useEffect(() => {
    if (!open || !creation) return
    let cancelled = false
    setElements([])
    setSelectedId(null)
    setImgReady(false)
    loadCanvasElements(creation)
      .then((saved) => {
        if (!cancelled && saved.length > 0) {
          setElements(saved)
        }
      })
      .catch(() => {
        // falha silenciosa: canvas inicia vazio
      })
    return () => {
      cancelled = true
    }
  }, [open, creation])

  const selected = elements.find((e) => e.id === selectedId) || null

  const updateElement = useCallback((id: string, patch: Partial<CanvasElement>) => {
    setElements((prev) => prev.map((el) => (el.id === id ? { ...el, ...patch } : el)))
  }, [])

  const bringForward = (id: string) => {
    setElements((prev) => {
      const idx = prev.findIndex((e) => e.id === id)
      if (idx < 0 || idx === prev.length - 1) return prev
      const next = [...prev]
      const [item] = next.splice(idx, 1)
      next.splice(idx + 1, 0, item)
      return next
    })
  }

  const sendBackward = (id: string) => {
    setElements((prev) => {
      const idx = prev.findIndex((e) => e.id === id)
      if (idx <= 0) return prev
      const next = [...prev]
      const [item] = next.splice(idx, 1)
      next.splice(idx - 1, 0, item)
      return next
    })
  }

  const duplicateElement = (id: string) => {
    setElements((prev) => {
      const el = prev.find((e) => e.id === id)
      if (!el) return prev
      const copy: CanvasElement = {
        ...el,
        id: `el-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        x: clamp(el.x + 12, 0, 100),
        y: clamp(el.y + 12, 0, 100),
      }
      return [...prev, copy]
    })
    setSelectedId(id)
  }

  const removeElement = (id: string) => {
    setElements((prev) => prev.filter((e) => e.id !== id))
    if (selectedId === id) setSelectedId(null)
  }

  const addText = () => {
    const el: CanvasElement = {
      id: `el-${Date.now()}`,
      type: 'text',
      x: 50,
      y: 50,
      w: 40,
      h: 10,
      rot: 0,
      text: 'Seu texto aqui',
      fontSize: 24,
      color: '#ffffff',
      fontWeight: '700',
      align: 'center',
    }
    setElements((prev) => [...prev, el])
    setSelectedId(el.id)
  }

  const addShape = (shape: 'rect' | 'circle') => {
    const el: CanvasElement = {
      id: `el-${Date.now()}`,
      type: shape,
      x: 50,
      y: 50,
      w: 24,
      h: 24,
      rot: 0,
      shape,
      color: SHAPE_DEFAULTS[shape].fill,
    }
    setElements((prev) => [...prev, el])
    setSelectedId(el.id)
  }

  const addImageByUrl = () => {
    const url = imageUrlInput.trim()
    if (!url) {
      toast({ title: 'Informe a URL da imagem', variant: 'destructive' })
      return
    }
    if (!/^https?:\/\//i.test(url) && !url.startsWith('data:')) {
      toast({
        title: 'URL inválida',
        description: 'Informe uma URL http(s) ou cole uma imagem em data URL.',
        variant: 'destructive',
      })
      return
    }
    const el: CanvasElement = {
      id: `el-${Date.now()}`,
      type: 'image',
      x: 50,
      y: 50,
      w: 40,
      h: 30,
      rot: 0,
      src: url,
    }
    setElements((prev) => [...prev, el])
    setSelectedId(el.id)
    setImageUrlInput('')
    setIsImageDialogOpen(false)
    toast({ title: 'Imagem adicionada ao canvas' })
  }

  // -----------------------------------------------------------------------
  // Pointer events — mover / redimensionar / rodar
  // -----------------------------------------------------------------------

  const pointFromEvent = (e: React.PointerEvent): { x: number; y: number } => {
    const rect = surfaceRef.current?.getBoundingClientRect()
    if (!rect) return { x: e.clientX, y: e.clientY }
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }

  const startDrag = (e: React.PointerEvent, el: CanvasElement, mode: DragMode, corner?: number) => {
    e.stopPropagation()
    const p = pointFromEvent(e)
    dragRef.current = {
      mode,
      id: el.id,
      startX: p.x,
      startY: p.y,
      origX: el.x,
      origY: el.y,
      origW: el.w,
      origH: el.h,
      origRot: el.rot || 0,
      corner,
    }
    setSelectedId(el.id)
  }

  const onSurfacePointerMove = (e: React.PointerEvent) => {
    const st = dragRef.current
    if (!st) return
    const p = pointFromEvent(e)
    const dx = p.x - st.startX
    const dy = p.y - st.startY

    if (st.mode === 'move') {
      updateElement(st.id, {
        x: clamp(st.origX + dx, 0, 100),
        y: clamp(st.origY + dy, 0, 100),
      })
      return
    }

    if (st.mode === 'resize' && typeof st.corner === 'number') {
      const c = st.corner
      const signX = c === 0 || c === 3 ? -1 : 1
      const signY = c === 0 || c === 1 ? -1 : 1
      const nextW = clamp(st.origW + signX * dx, MIN_SIZE, 400)
      const nextH = clamp(st.origH + signY * dy, MIN_SIZE, 400)
      // Compensa a âncora no canto oposto (elemento não gira durante o resize)
      const shiftX = ((nextW - st.origW) / 2) * (signX < 0 ? 1 : -1)
      const shiftY = ((nextH - st.origH) / 2) * (signY < 0 ? 1 : -1)
      updateElement(st.id, {
        w: nextW,
        h: nextH,
        x: clamp(st.origX + shiftX, 0, 100),
        y: clamp(st.origY + shiftY, 0, 100),
      })
      return
    }

    if (st.mode === 'rotate') {
      const el = elements.find((x) => x.id === st.id)
      if (!el || !surfaceRef.current) return
      const rect = surfaceRef.current.getBoundingClientRect()
      const cx = rect.left + rect.width * (el.x / 100)
      const cy = rect.top + rect.height * (el.y / 100)
      const ang = (Math.atan2(p.y - (cy - rect.top), p.x - (cx - rect.left)) * 180) / Math.PI
      updateElement(st.id, { rot: Math.round(clamp(ang, -180, 180)) })
    }
  }

  const onSurfacePointerUp = () => {
    dragRef.current = null
  }

  // -----------------------------------------------------------------------
  // Salvar
  // -----------------------------------------------------------------------

  const handleSave = async () => {
    if (!creation) return
    setIsSaving(true)
    try {
      const version = await saveCanvasComposition(creation, elements)
      if (!version) {
        toast({
          title: 'Não foi possível salvar',
          description: 'Verifique se você está autenticado e tente de novo.',
          variant: 'destructive',
        })
        return
      }
      toast({
        title: 'Canvas salvo!',
        description: 'A composição foi registrada no histórico de versões do material.',
      })
      onOpenChange(false)
    } catch {
      toast({
        title: 'Erro ao salvar o canvas',
        description: 'Tente de novo em instantes.',
        variant: 'destructive',
      })
    } finally {
      setIsSaving(false)
    }
  }

  if (!creation) return null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-(--breakpoint-2xl) w-[96vw] max-h-[94vh] overflow-y-auto rounded-3xl">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-black uppercase bg-primary text-primary-foreground px-2 py-0.5 rounded-full">
              Canvas do Studio
            </span>
            <span className="text-xs text-muted-foreground truncate">{creation.title}</span>
          </div>
          <DialogTitle className="font-black text-xl font-heading">
            Composição em canvas
          </DialogTitle>
          <DialogDescription className="text-xs">
            Arraste textos, imagens e formas livremente sobre a mídia. Ajuste tamanho, cor, rotação
            e ordem das camadas — e salve no histórico do material.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-4 items-start">
          {/* Superfície */}
          <div className="space-y-3">
            <div
              ref={surfaceRef}
              role="application"
              aria-label="Superfície do canvas — arraste os elementos para posicioná-los"
              className="relative w-full aspect-video bg-muted rounded-2xl overflow-hidden border border-border select-none touch-none"
              onPointerMove={onSurfacePointerMove}
              onPointerUp={onSurfacePointerUp}
              onPointerLeave={onSurfacePointerUp}
              onPointerDown={(ev) => {
                if (ev.target === ev.currentTarget) setSelectedId(null)
              }}
            >
              {creation.preview_url ? (
                <img
                  src={creation.preview_url}
                  alt={creation.title || creation.prompt}
                  className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                  onLoad={() => setImgReady(true)}
                />
              ) : null}
              {!imgReady && creation.preview_url ? (
                <div className="absolute inset-0 flex items-center justify-center text-muted-foreground">
                  <Loader2 className="w-5 h-5 animate-spin" />
                </div>
              ) : null}

              {elements.map((el, idx) => {
                const isSel = el.id === selectedId
                const z = idx + 1
                return (
                  <div
                    key={el.id}
                    className="absolute"
                    style={{
                      left: `${el.x}%`,
                      top: `${el.y}%`,
                      width: `${el.w}%`,
                      height: `${el.h}%`,
                      transform: `translate(-50%, -50%) rotate(${el.rot || 0}deg)`,
                      zIndex: z,
                    }}
                  >
                    {/* Conteúdo */}
                    {el.type === 'text' ? (
                      <div
                        onPointerDown={(ev) => startDrag(ev, el, 'move')}
                        className="w-full h-full flex items-center justify-center cursor-move"
                        style={{
                          color: el.color,
                          fontSize: `${el.fontSize || 24}px`,
                          fontWeight: Number(el.fontWeight || 700),
                          textAlign: el.align || 'center',
                          lineHeight: 1.2,
                          whiteSpace: 'pre-wrap',
                          padding: 4,
                        }}
                      >
                        {el.text || ''}
                      </div>
                    ) : el.type === 'image' ? (
                      <img
                        src={el.src}
                        alt="Elemento de imagem"
                        draggable={false}
                        onPointerDown={(ev) => startDrag(ev, el, 'move')}
                        className="w-full h-full object-cover cursor-move pointer-events-auto"
                      />
                    ) : (
                      <div
                        onPointerDown={(ev) => startDrag(ev, el, 'move')}
                        className="w-full h-full cursor-move"
                        style={{
                          background: el.color,
                          borderRadius: el.type === 'circle' ? '50%' : 8,
                        }}
                      />
                    )}

                    {/* Seleção + handles */}
                    {isSel && (
                      <>
                        <div className="absolute inset-0 border-2 border-primary/80 pointer-events-none rounded-sm" />
                        {/* Handles de canto: 0=NO, 1=NE, 2=SE, 3=SO */}
                        {[
                          { c: 0, style: 'left-0 top-0 -translate-x-1/2 -translate-y-1/2' },
                          { c: 1, style: 'right-0 top-0 translate-x-1/2 -translate-y-1/2' },
                          { c: 2, style: 'right-0 bottom-0 translate-x-1/2 translate-y-1/2' },
                          { c: 3, style: 'left-0 bottom-0 -translate-x-1/2 translate-y-1/2' },
                        ].map((h) => (
                          <button
                            key={h.c}
                            type="button"
                            aria-label="Redimensionar elemento"
                            className={cn(
                              'absolute w-3 h-3 rounded-full bg-white border-2 border-primary shadow-xs cursor-nwse-resize',
                              h.style,
                            )}
                            style={{ zIndex: z + 1 }}
                            onPointerDown={(ev) => startDrag(ev, el, 'resize', h.c)}
                          />
                        ))}
                        {/* Handle de rotação */}
                        <button
                          type="button"
                          aria-label="Rodar elemento"
                          className="absolute -top-6 left-1/2 -translate-x-1/2 w-4 h-4 rounded-full bg-primary border-2 border-white shadow-xs cursor-grab"
                          style={{ zIndex: z + 1 }}
                          onPointerDown={(ev) => startDrag(ev, el, 'rotate')}
                        />
                      </>
                    )}
                  </div>
                )
              })}
            </div>

            {/* Barra de ferramentas */}
            <div className="flex flex-wrap items-center gap-1.5">
              <Button size="sm" variant="outline" className="gap-1.5 text-xs" onClick={addText}>
                <TypeIcon className="h-3.5 w-3.5" /> Texto
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="gap-1.5 text-xs"
                onClick={() => setIsImageDialogOpen(true)}
              >
                <ImagePlus className="h-3.5 w-3.5" /> Imagem por URL
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="gap-1.5 text-xs"
                onClick={() => addShape('rect')}
              >
                <Square className="h-3.5 w-3.5" /> Retângulo
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="gap-1.5 text-xs"
                onClick={() => addShape('circle')}
              >
                <Circle className="h-3.5 w-3.5" /> Círculo
              </Button>
            </div>
          </div>

          {/* Painel de propriedades */}
          <div className="space-y-3">
            {selected ? (
              <div className="rounded-2xl border border-border/80 bg-card p-3 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black uppercase tracking-tight">
                    {selected.type === 'text'
                      ? 'Texto'
                      : selected.type === 'image'
                        ? 'Imagem'
                        : selected.type === 'circle'
                          ? 'Círculo'
                          : 'Retângulo'}
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 w-7 p-0 text-destructive hover:text-destructive"
                    onClick={() => removeElement(selected.id)}
                    aria-label="Excluir elemento"
                    title="Excluir elemento"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>

                {/* Propriedades de texto */}
                {selected.type === 'text' && (
                  <>
                    <div className="space-y-1.5">
                      <Label htmlFor="canvas-text-content" className="text-[11px] font-bold">
                        Conteúdo do texto
                      </Label>
                      <Input
                        id="canvas-text-content"
                        value={selected.text || ''}
                        onChange={(e) => updateElement(selected.id, { text: e.target.value })}
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="canvas-text-size" className="text-[11px] font-bold">
                          Tamanho da fonte: {selected.fontSize || 24}px
                        </Label>
                        <input
                          id="canvas-text-size"
                          type="range"
                          min={10}
                          max={96}
                          value={selected.fontSize || 24}
                          onChange={(e) =>
                            updateElement(selected.id, { fontSize: Number(e.target.value) })
                          }
                          className="w-full accent-primary"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="canvas-text-align" className="text-[11px] font-bold">
                          Alinhamento
                        </Label>
                        <select
                          id="canvas-text-align"
                          value={selected.align || 'center'}
                          onChange={(e) =>
                            updateElement(selected.id, {
                              align: e.target.value as CanvasElement['align'],
                            })
                          }
                          className="w-full h-8 rounded-lg border border-border bg-background px-2 text-xs"
                        >
                          <option value="left">Esquerda</option>
                          <option value="center">Centro</option>
                          <option value="right">Direita</option>
                        </select>
                      </div>
                    </div>
                  </>
                )}

                {/* Cor */}
                {(selected.type === 'text' ||
                  selected.type === 'rect' ||
                  selected.type === 'circle') && (
                  <div className="space-y-1.5">
                    <Label className="text-[11px] font-bold">Cor</Label>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {QUICK_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          aria-label={`Cor ${c}`}
                          onClick={() => updateElement(selected.id, { color: c })}
                          className={cn(
                            'w-6 h-6 rounded-full border-2 shadow-xs',
                            selected.color === c ? 'border-primary scale-110' : 'border-border',
                          )}
                          style={{ background: c }}
                        />
                      ))}
                      <input
                        type="color"
                        aria-label="Cor personalizada"
                        value={selected.color || '#ffffff'}
                        onChange={(e) => updateElement(selected.id, { color: e.target.value })}
                        className="w-7 h-7 rounded cursor-pointer border border-border bg-transparent p-0.5"
                        title="Cor personalizada"
                      />
                    </div>
                  </div>
                )}

                {/* Posição / rotação */}
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <label className="space-y-1">
                    <span className="font-bold text-muted-foreground">X (%)</span>
                    <Input
                      type="number"
                      inputMode="numeric"
                      value={Math.round(selected.x)}
                      onChange={(e) =>
                        updateElement(selected.id, {
                          x: clamp(Number(e.target.value) || 0, 0, 100),
                        })
                      }
                      className="h-8 text-xs"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-muted-foreground">Y (%)</span>
                    <Input
                      type="number"
                      inputMode="numeric"
                      value={Math.round(selected.y)}
                      onChange={(e) =>
                        updateElement(selected.id, {
                          y: clamp(Number(e.target.value) || 0, 0, 100),
                        })
                      }
                      className="h-8 text-xs"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-muted-foreground">Largura (%)</span>
                    <Input
                      type="number"
                      inputMode="numeric"
                      value={Math.round(selected.w)}
                      onChange={(e) =>
                        updateElement(selected.id, {
                          w: clamp(Number(e.target.value) || MIN_SIZE, MIN_SIZE, 400),
                        })
                      }
                      className="h-8 text-xs"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-muted-foreground">Altura (%)</span>
                    <Input
                      type="number"
                      inputMode="numeric"
                      value={Math.round(selected.h)}
                      onChange={(e) =>
                        updateElement(selected.id, {
                          h: clamp(Number(e.target.value) || MIN_SIZE, MIN_SIZE, 400),
                        })
                      }
                      className="h-8 text-xs"
                    />
                  </label>
                  <label className="col-span-2 space-y-1">
                    <span className="font-bold text-muted-foreground">Rotação (°)</span>
                    <Input
                      type="number"
                      inputMode="numeric"
                      value={Math.round(selected.rot || 0)}
                      onChange={(e) =>
                        updateElement(selected.id, {
                          rot: clamp(Number(e.target.value) || 0, -180, 180),
                        })
                      }
                      className="h-8 text-xs"
                    />
                  </label>
                </div>

                {/* Camadas */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  <Button
                    size="sm"
                    variant="outline"
                    className="gap-1 text-[11px]"
                    onClick={() => bringForward(selected.id)}
                  >
                    <ArrowUp className="h-3 w-3" /> Traz
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="gap-1 text-[11px]"
                    onClick={() => sendBackward(selected.id)}
                  >
                    <ArrowDown className="h-3 w-3" /> Envia
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="gap-1 text-[11px]"
                    onClick={() => duplicateElement(selected.id)}
                  >
                    <Copy className="h-3 w-3" /> Duplicar
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="gap-1 text-[11px]"
                    onClick={() => updateElement(selected.id, { rot: (selected.rot || 0) + 15 })}
                  >
                    <RotateCw className="h-3 w-3" /> +15°
                  </Button>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-border/80 p-4 text-xs text-muted-foreground">
                Selecione um elemento no canvas para editar suas propriedades — ou adicione um novo
                com os botões acima do canvas.
              </div>
            )}

            {/* Lista de camadas */}
            {elements.length > 0 && (
              <div className="rounded-2xl border border-border/80 bg-card p-3 space-y-1.5">
                <span className="text-xs font-black uppercase tracking-tight flex items-center gap-1.5">
                  <Link2 className="w-3.5 h-3.5 text-primary" />
                  Camadas ({elements.length})
                </span>
                {[...elements].reverse().map((el) => (
                  <div
                    key={el.id}
                    className={cn(
                      'flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] cursor-pointer border',
                      el.id === selectedId
                        ? 'border-primary/50 bg-primary/10'
                        : 'border-transparent hover:bg-muted/60',
                    )}
                    onClick={() => setSelectedId(el.id)}
                  >
                    <span className="flex-1 truncate">
                      {el.type === 'text'
                        ? `T: ${el.text?.slice(0, 24) || '(vazio)'}`
                        : el.type === 'image'
                          ? 'Imagem'
                          : el.type === 'circle'
                            ? 'Círculo'
                            : 'Retângulo'}
                    </span>
                    <button
                      type="button"
                      aria-label="Trazer camada para frente"
                      onClick={(ev) => {
                        ev.stopPropagation()
                        bringForward(el.id)
                      }}
                      className="text-muted-foreground hover:text-foreground"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      aria-label="Enviar camada para trás"
                      onClick={(ev) => {
                        ev.stopPropagation()
                        sendBackward(el.id)
                      }}
                      className="text-muted-foreground hover:text-foreground"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      aria-label="Excluir camada"
                      onClick={(ev) => {
                        ev.stopPropagation()
                        removeElement(el.id)
                      }}
                      className="text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <Button
              onClick={handleSave}
              disabled={isSaving || elements.length === 0}
              className="w-full rounded-full font-bold gap-2"
            >
              {isSaving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              {isSaving ? 'Salvando…' : 'Salvar composição'}
            </Button>
            {elements.length === 0 && (
              <p className="text-[11px] text-muted-foreground text-center">
                Adicione ao menos um elemento para salvar.
              </p>
            )}
          </div>
        </div>

        {/* Dialog de imagem por URL */}
        <Dialog open={isImageDialogOpen} onOpenChange={setIsImageDialogOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="text-base font-bold">Adicionar imagem</DialogTitle>
              <DialogDescription className="text-xs">
                Cole a URL de uma imagem (do Segundo Cérebro, banco de imagens ou externa) para
                inserir no canvas.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="canvas-image-url" className="text-[11px] font-bold">
                  URL da imagem
                </Label>
                <Input
                  id="canvas-image-url"
                  type="url"
                  value={imageUrlInput}
                  onChange={(e) => setImageUrlInput(e.target.value)}
                  placeholder="https://…"
                  className="h-9 text-xs"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') addImageByUrl()
                  }}
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setIsImageDialogOpen(false)}
                  className="gap-1 text-xs"
                >
                  <X className="h-3.5 w-3.5" /> Cancelar
                </Button>
                <Button size="sm" onClick={addImageByUrl} className="gap-1 text-xs">
                  <ImagePlus className="h-3.5 w-3.5" /> Adicionar
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </DialogContent>
    </Dialog>
  )
}

export default StudioCanvasEditor
