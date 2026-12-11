import { useState } from 'react'
import { Link } from 'react-router-dom'
import { LayoutTemplate, Star, MessageSquare, Sparkles, Crown } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { toast } from '@/hooks/use-toast'
import { useAuth } from '@/context/AuthContext'
import { useSocial } from '@/context/SocialContext'
import { QuickOnboardingModal } from '@/components/QuickOnboardingModal'
import { PortalPagesManager } from '@/components/portal-cliente/PortalPagesManager'
import { ClientApprovalLinksArea } from '@/components/portal-cliente/ClientApprovalLinksArea'

type ActiveTab = 'paginas' | 'links'

const TABS: { id: ActiveTab; label: string; icon: typeof LayoutTemplate }[] = [
  { id: 'paginas', label: 'Páginas do portal', icon: LayoutTemplate },
  { id: 'links', label: 'Links de aprovação', icon: Star },
]

export default function ClientPortal() {
  const { brands } = useSocial()
  const { user } = useAuth()
  const [activeTab, setActiveTab] = useState<ActiveTab>('paginas')
  const [feedbackOpen, setFeedbackOpen] = useState(false)
  const [quickOnboardOpen, setQuickOnboardOpen] = useState(false)

  // Marca/organização do usuário logado alimenta o gerenciador de páginas do portal
  const brandId = brands[0]?.id || ''
  const userId = user?.id || ''

  return (
    <div className="space-y-6 pb-12 animate-fade-in text-foreground">
      {/* =========================================================================
          CABEÇALHO DO PORTAL DO CLIENTE
          ========================================================================= */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl sm:text-4xl font-black font-heading tracking-tight text-foreground">
              Portal do Cliente
            </h1>
            <Badge
              variant="outline"
              className="text-[10px] uppercase font-mono px-2 py-0.5 border-emerald-500/30 text-emerald-600 dark:text-emerald-400 bg-emerald-500/5"
            >
              Dados Oficiais
            </Badge>

            {/* Badge roxo claro com coroa "👑 MAX" */}
            <Badge
              variant="secondary"
              className="bg-purple-100 dark:bg-purple-950/70 text-purple-700 dark:text-purple-300 font-bold tracking-wide text-xs px-2.5 py-0.5 rounded-full border border-purple-200/60 dark:border-purple-800/60 flex items-center gap-1 shadow-sm"
            >
              <Crown className="w-3.5 h-3.5 fill-purple-600 text-purple-600 dark:fill-purple-400 dark:text-purple-400" />
              <span>MAX</span>
            </Badge>

            {/* Quick onboarding button */}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setQuickOnboardOpen(true)}
              className="text-xs text-purple-600 dark:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-950/40 gap-1 h-7 rounded-lg"
              title="Abrir Onboarding IA Vamos Agilizar"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Vamos agilizar!</span>
            </Button>

            {/* Ícone de balão de comentário */}
            <button
              type="button"
              onClick={() => setFeedbackOpen(true)}
              className="text-muted-foreground hover:text-foreground transition-colors p-1.5 rounded-lg hover:bg-muted"
              title="Feedback sobre o Portal do Cliente"
              aria-label="Feedback sobre o Portal do Cliente"
            >
              <MessageSquare className="w-4 h-4" />
            </button>
          </div>

          <p className="text-sm text-muted-foreground">
            Gerencie as páginas do portal e os links de aprovação dos seus clientes
          </p>
        </div>
      </div>

      {/* =========================================================================
          BARRA DE ABAS (feedback visual claro: ativa com fundo + borda primária)
          ========================================================================= */}
      <div
        role="tablist"
        aria-label="Áreas do Portal do Cliente"
        className="flex items-center gap-2 overflow-x-auto scrollbar-none"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon
          const active = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-1.5 h-9 px-4 rounded-full border text-sm font-medium whitespace-nowrap transition-colors ${
                active
                  ? 'bg-primary text-primary-foreground border-primary shadow-sm'
                  : 'bg-card text-muted-foreground border-border hover:text-foreground hover:bg-muted'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          )
        })}
      </div>

      {/* =========================================================================
          CONTEÚDO DA ABA ATIVA
          ========================================================================= */}
      {activeTab === 'paginas' ? (
        brandId && userId ? (
          <PortalPagesManager brandId={brandId} userId={userId} />
        ) : (
          <Card className="rounded-3xl border border-dashed border-border/80 bg-card">
            <CardContent className="py-16 text-center space-y-3">
              <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mx-auto text-muted-foreground">
                <LayoutTemplate className="w-6 h-6 opacity-40" />
              </div>
              <p className="text-sm text-foreground font-bold">Nenhuma marca encontrada</p>
              <p className="text-xs text-muted-foreground">
                Crie uma marca para gerenciar as páginas do portal.
              </p>
            </CardContent>
          </Card>
        )
      ) : (
        <ClientApprovalLinksArea onOpenOnboarding={() => setQuickOnboardOpen(true)} />
      )}

      {/* =========================================================================
          RODAPÉ DA PÁGINA
          ========================================================================= */}
      <div className="border-t border-border/70 pt-6 mt-12 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-muted-foreground">
        {/* Esquerda: logo bestcontent AI + Social 2 Powered by BestContent AI */}
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-1.5 font-bold tracking-tight text-foreground">
            {/* Ícone estilizado Bestcontent */}
            <div className="w-5 h-5 rounded-md bg-gradient-to-br from-pink-500 via-purple-600 to-indigo-600 flex items-center justify-center text-white text-[10px] font-black shadow-sm">
              b
            </div>
            <span className="font-extrabold text-sm">bestcontent</span>
            <span className="text-[10px] font-bold text-primary uppercase bg-primary/10 px-1 py-0.2 rounded">
              AI
            </span>
          </div>

          <span className="text-muted-foreground/60 hidden sm:inline">|</span>

          <span>Social 2 Powered by BestContent AI</span>
        </div>

        {/* Direita: 📣 Novidades · Termos · Privacidade · v2.6.0 */}
        <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
          <button
            type="button"
            onClick={() =>
              toast({
                title: 'Novidades v0.0.76',
                description:
                  'Portal do Cliente MAX integrado, aprovações dinâmicas, proteção por senha e links compartilháveis em tempo real.',
              })
            }
            className="hover:text-foreground transition-colors flex items-center gap-1"
          >
            <span>📣</span>
            <span>Novidades</span>
          </button>
          <span>·</span>
          <Link to="/app/settings" className="hover:text-foreground transition-colors">
            Termos
          </Link>
          <span>·</span>
          <Link to="/app/settings" className="hover:text-foreground transition-colors">
            Privacidade
          </Link>
          <span>·</span>
          <span className="font-mono text-muted-foreground/70">v0.0.76</span>
        </div>
      </div>

      {/* Modal: Feedback */}
      <Dialog open={feedbackOpen} onOpenChange={setFeedbackOpen}>
        <DialogContent className="sm:max-w-md rounded-3xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">
              Feedback Portal do Cliente MAX
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <p className="text-muted-foreground">
              Quer sugerir novas funcionalidades ou relatar algo no portal de aprovação dos
              clientes?
            </p>
            <div className="space-y-1.5">
              <Label htmlFor="portal-feedback">Sua mensagem</Label>
              <Textarea
                id="portal-feedback"
                rows={4}
                placeholder="Digite aqui sua mensagem..."
                className="text-xs rounded-xl"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setFeedbackOpen(false)}
                className="rounded-xl"
              >
                Fechar
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  toast({ title: 'Feedback recebido!', description: 'Obrigado por sua mensagem.' })
                  setFeedbackOpen(false)
                }}
                className="bg-primary text-white rounded-xl"
              >
                Enviar
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Quick Onboarding "Vamos agilizar!" Modal */}
      <QuickOnboardingModal open={quickOnboardOpen} onOpenChange={setQuickOnboardOpen} />
    </div>
  )
}
