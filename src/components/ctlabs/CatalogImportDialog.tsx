import { useRef, useState } from 'react'
import { FileUp, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { useToast } from '@/hooks/use-toast'
import { importCatalogCourses, type CatalogImportItem } from '@/services/catalog-import'

interface CatalogImportDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

interface LooseCourse {
  title?: unknown
  titulo?: unknown
  name?: unknown
  description?: unknown
  descricao?: unknown
  atividades?: unknown
  items?: unknown
}

/**
 * Importação do catálogo em JSON (fonte: arquivo enviado pelo usuário, 188
 * cursos com títulos/descrições/atividades). O envio é validado e processado
 * pela rota admin /backend/v1/courses/import, idempotente por slug — re-executar
 * não duplica. A categoria fica "importado" para distinguir dos cursos manuais.
 */
export function CatalogImportDialog({ open, onOpenChange }: CatalogImportDialogProps) {
  const { toast } = useToast()
  const fileRef = useRef<HTMLInputElement>(null)
  const [fileName, setFileName] = useState('')
  const [raw, setRaw] = useState('')
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)

  const reset = () => {
    setFileName('')
    setRaw('')
    setError('')
  }

  const readFile = (file: File) => {
    setFileName(file.name)
    const reader = new FileReader()
    reader.onload = () => setRaw(String(reader.result || ''))
    reader.onerror = () => setError('Não foi possível ler o arquivo.')
    reader.readAsText(file, 'utf-8')
  }

  const parseCourses = (text: string): CatalogImportItem[] => {
    const data = JSON.parse(text) as unknown
    // Formatos aceitos: array direto, { cursos: [...] } ou { courses: [...] }.
    const list: unknown = Array.isArray(data)
      ? data
      : Array.isArray((data as Record<string, unknown>)?.cursos)
        ? (data as Record<string, unknown>).cursos
        : Array.isArray((data as Record<string, unknown>)?.courses)
          ? (data as Record<string, unknown>).courses
          : null
    if (!Array.isArray(list)) throw new Error('JSON não contém uma lista de cursos.')
    return list.map((entry) => {
      const it = (entry || {}) as LooseCourse
      const title = String(it.title ?? it.titulo ?? it.name ?? '').trim()
      const description = String(it.description ?? it.descricao ?? '').trim()
      const rawActivities = it.atividades ?? it.items
      let atividades: string[] = []
      if (Array.isArray(rawActivities)) {
        atividades = rawActivities.map((a) => String(a ?? '').trim()).filter(Boolean)
      } else if (typeof rawActivities === 'string' && rawActivities.trim()) {
        atividades = rawActivities
          .split('\n')
          .map((a) => a.trim())
          .filter(Boolean)
      }
      return { title, description, atividades }
    })
  }

  const handleImport = async () => {
    setError('')
    let courses: CatalogImportItem[]
    try {
      courses = parseCourses(raw)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'JSON inválido.')
      return
    }
    courses = courses.filter((c) => c.title)
    if (courses.length === 0) {
      setError('Nenhum curso com título encontrado no arquivo.')
      return
    }
    setSending(true)
    try {
      const res = await importCatalogCourses(courses)
      toast({
        title: 'Catálogo importado!',
        description: `${res.created} curso(s) criado(s), ${res.updated} atualizado(s)${
          res.failed ? `, ${res.failed} falha(s)` : ''
        }.`,
      })
      reset()
      onOpenChange(false)
      window.setTimeout(() => window.location.reload(), 1200)
    } catch (err) {
      setError(
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Falha na importação. Verifique se você é administrador.',
      )
    } finally {
      setSending(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Importar catálogo de cursos</DialogTitle>
          <DialogDescription>
            Envie o JSON do catálogo (títulos, descrições e atividades). A importação é idempotente
            por slug: reenviar o mesmo arquivo não duplica cursos. Os cursos entram como
            &quot;importado&quot; e publicados.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="catalog-import-file">Arquivo JSON do catálogo</Label>
            <input
              ref={fileRef}
              id="catalog-import-file"
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) readFile(file)
              }}
            />
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => fileRef.current?.click()}
              >
                <FileUp className="mr-2 h-4 w-4" />
                Escolher arquivo…
              </Button>
            </div>
            {fileName && (
              <p className="text-xs text-muted-foreground">
                Selecionado: <span className="font-medium">{fileName}</span>
              </p>
            )}
          </div>
          {error && (
            <p role="alert" className="text-sm font-medium text-destructive">
              {error}
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={sending}>
            Cancelar
          </Button>
          <Button onClick={handleImport} disabled={sending || !raw} data-testid="import-submit">
            {sending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Importando…
              </>
            ) : (
              'Importar cursos'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
