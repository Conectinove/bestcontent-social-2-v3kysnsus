import { LayoutTemplate, ExternalLink, ChevronRight } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import type { PortalBlock } from '@/services/portal-pages'

export interface PortalPageTemplate {
  key: string
  title: string
  slugHint: string
  description: string
  /** Blocos prontos que entram no rascunho da página nova. */
  blocks: () => import('@/services/portal-pages').PortalBlock[]
}

/** Helpers de bloco — ids únicos por instância (template aplicável várias vezes). */
let seq = 0
const uid = (t: string) => {
  seq += 1
  return `blk-tpl-${t}-${Date.now()}-${seq}`
}
// Tipagem explícita: garante que `text` dos blocos é SEMPRE string (nunca função) —
// regressão TS2322 já ocorrida no QA (bloco recebendo o helper em vez do valor).
const title = (text: string): PortalBlock => ({ id: uid('t'), type: 'title', text })
const text = (t: string): PortalBlock => ({ id: uid('x'), type: 'text', text: t })
const cta = (text: string, url: string): PortalBlock => ({ id: uid('c'), type: 'cta', text, url })

/** Páginas-prontas constantes em código (pedido: galeria de templates). */
export const PORTAL_PAGE_TEMPLATES: PortalPageTemplate[] = [
  {
    key: 'home',
    title: 'Home',
    slugHint: 'inicio',
    description: 'Boas-vindas + destaques + CTA principal',
    blocks: () => [
      title('Bem-vindo à nossa casa'),
      text(
        'Aqui você encontra tudo o que precisamos para trabalhar juntos: materiais, atualizações e próximos passos. Navegue pelas páginas do menu para começar.',
      ),
      cta('Fale com a gente', '#contato'),
    ],
  },
  {
    key: 'sobre',
    title: 'Sobre',
    slugHint: 'sobre',
    description: 'História, missão e diferenciais da marca',
    blocks: () => [
      title('Nossa história'),
      text(
        'Começamos com um objetivo simples: entregar qualidade em cada detalhe. Ao longo do tempo, construímos uma relação de confiança com cada cliente.',
      ),
      title('Missão'),
      text('Transformar ideias em resultados visíveis, com transparência e parceria.'),
      title('Diferenciais'),
      text('Atendimento próximo, prazos respeitados e um time que entende do assunto.'),
    ],
  },
  {
    key: 'servicos',
    title: 'Serviços',
    slugHint: 'servicos',
    description: 'O que fazemos + como contratar',
    blocks: () => [
      title('O que fazemos'),
      text(
        'Trabalhamos em três frentes: consultoria, produção e acompanhamento contínuo. Cada projeto é desenhado sob medida para o seu momento.',
      ),
      cta('Quero um orçamento', '#contato'),
    ],
  },
  {
    key: 'contato',
    title: 'Contato',
    slugHint: 'contato',
    description: 'Página com formulário de contato pronto',
    blocks: () => [
      title('Fale com a gente'),
      text('Preencha o formulário abaixo e responderemos o mais breve possível.'),
      {
        id: uid('f'),
        type: 'form' as const,
        formTitle: 'Envie sua mensagem',
        formHelpText: 'Respondemos em até 1 dia útil.',
      },
      cta('Conheça nossos serviços', '#servicos'),
    ],
  },
  {
    key: 'lancamento',
    title: 'Lançamento',
    slugHint: 'lancamento',
    description: 'Página de lançamento com urgência e CTA',
    blocks: () => [
      title('Estamos lançando!'),
      text(
        'Uma novidade que vai mudar a sua rotina: mais praticidade, mais resultado e condições especiais para os primeiros clientes.',
      ),
      title('Por que agora?'),
      text(
        'Vagas e condições limitadas para a primeira turma / primeiro lote. Garanta o seu lugar.',
      ),
      cta('Garantir minha vaga', '#contato'),
    ],
  },
]

interface PortalPageTemplatesDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Recebe o template escolhido; o gerenciador cria a página preenchida. */
  onPick: (template: PortalPageTemplate) => void
}

/** Dialog "Templates" do gerenciador de páginas do portal. */
export function PortalPageTemplatesDialog({
  open,
  onOpenChange,
  onPick,
}: PortalPageTemplatesDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <LayoutTemplate className="w-4 h-4 text-primary" />
            Templates de página
          </DialogTitle>
          <DialogDescription>
            Escolha uma página-pronta: ela abre no editor já preenchida — revise, ajuste e salve.
          </DialogDescription>
        </DialogHeader>
        <ul className="space-y-2">
          {PORTAL_PAGE_TEMPLATES.map((tpl) => (
            <li key={tpl.key}>
              <button
                type="button"
                onClick={() => onPick(tpl)}
                className="w-full text-left rounded-xl border border-border bg-card p-3 transition-colors hover:border-primary/50 hover:bg-accent/40"
              >
                <span className="flex items-start justify-between gap-3">
                  <span className="min-w-0">
                    <span className="flex items-center gap-2">
                      <span className="text-sm font-bold">{tpl.title}</span>
                      <Badge variant="secondary" className="text-[10px] font-mono">
                        /{tpl.slugHint}
                      </Badge>
                    </span>
                    <span className="block text-xs text-muted-foreground mt-0.5">
                      {tpl.description}
                    </span>
                  </span>
                  <ChevronRight className="w-4 h-4 shrink-0 text-muted-foreground mt-1" />
                </span>
              </button>
            </li>
          ))}
        </ul>
        <p className="text-[11px] text-muted-foreground flex items-center gap-1.5">
          <ExternalLink className="w-3 h-3" />
          Os blocos ficam totalmente editáveis — nada é publicado sem revisão.
        </p>
      </DialogContent>
    </Dialog>
  )
}
