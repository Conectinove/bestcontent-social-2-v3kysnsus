import React, { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext'
import {
  Compass,
  Home,
  Briefcase,
  BarChart3,
  Menu,
  Plus,
  X,
  Sparkles,
  Video,
  PenSquare,
  Calendar as CalendarIcon,
  Search,
  ChevronRight,
  Share2,
  Megaphone,
  BookOpen,
  Users,
  LayoutGrid,
  Palette,
  FlaskConical,
  Globe,
  CreditCard,
  Layers,
  Award,
  GraduationCap,
  Receipt,
  FileText,
  BadgeDollarSign,
  Tags,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'

interface MobileNavProps {
  onOpenMobileMenu: () => void
}

/** Um segmento do portal — cada área do produto fica claramente separada na navegação móvel. */
interface Segment {
  id: string
  label: string
  path: string
  icon: React.ElementType
  active: boolean
}

/** Itens dentro de um segmento no painel "Segmentos". */
interface SegmentItem {
  label: string
  path: string
  icon: React.ElementType
}

export function MobileNav({ onOpenMobileMenu }: MobileNavProps) {
  const location = useLocation()
  const navigate = useNavigate()
  const { user } = useAuth()
  const isAdmin = user?.role === 'admin' || user?.email === 'midiaviva@bestcontent.ai'
  const [sheetOpen, setSheetOpen] = useState(false)

  const isExplorarActive =
    location.pathname === '/app/explorar' ||
    location.pathname === '/app/discover' ||
    location.pathname === '/app/inspiracao'

  const isFeedActive =
    location.pathname === '/app/feed' || location.pathname === '/app/feed-comunidade'

  const isFunnelActive = location.pathname === '/app/funnel' || location.pathname === '/app/funil'

  const isCommunityActive = location.pathname.startsWith('/app/community')

  const isCoursesActive = location.pathname.startsWith('/app/cursos')

  // Navegação principal: os segmentos principais do portal, cada um separado.
  const navItems: Segment[] = [
    {
      id: 'explorar',
      label: 'Explorar',
      path: '/app/explorar',
      icon: Compass,
      active: isExplorarActive,
    },
    {
      id: 'feed',
      label: 'Feed',
      path: '/app/feed',
      icon: Home,
      active: isFeedActive,
    },
    {
      id: 'community',
      label: 'Comunidade',
      path: '/app/community',
      icon: Users,
      active: isCommunityActive,
    },
    {
      id: 'cursos',
      label: 'Cursos',
      path: '/app/cursos',
      icon: GraduationCap,
      active: isCoursesActive,
    },
    {
      id: 'funnel',
      label: 'Funil',
      path: '/app/funnel',
      icon: Briefcase,
      active: isFunnelActive,
    },
  ]

  // "Segmentos": todos os segmentos do portal agrupados por área, em vez de lista plana.
  const segments: { name: string; items: SegmentItem[] }[] = [
    {
      name: 'Conteúdo',
      items: [
        { label: 'Explorar', path: '/app/explorar', icon: Compass },
        { label: 'Feed', path: '/app/feed', icon: Home },
        { label: 'Criar Post ou Carrossel', path: '/app/content/new', icon: PenSquare },
        { label: 'AI Media Studio', path: '/app/studio', icon: Sparkles },
        { label: 'Criar Vídeo com IA', path: '/app/criar/videos', icon: Video },
        { label: 'Templates', path: '/app/templates', icon: Layers },
        { label: 'Biblioteca & Rascunhos', path: '/app/library', icon: BookOpen },
      ],
    },
    {
      name: 'Publicação',
      items: [
        { label: 'Calendário & Agendamentos', path: '/app/calendar', icon: CalendarIcon },
        { label: 'Hub de Redes & Canais', path: '/app/social-hub', icon: Share2 },
        { label: 'Labs (Edição Avançada)', path: '/app/labs', icon: FlaskConical },
        { label: 'Páginas / Funis', path: '/app/pages', icon: LayoutGrid },
        { label: 'SEO Social', path: '/app/seo', icon: Search },
      ],
    },
    {
      name: 'Negócios',
      items: [
        { label: 'Funil de Vendas', path: '/app/funnel', icon: Briefcase },
        { label: 'CRM & Contatos', path: '/app/crm', icon: Users },
        { label: 'Anúncios', path: '/app/ads', icon: Megaphone },
        { label: 'Performance de Campanhas', path: '/app/campaigns', icon: BarChart3 },
        { label: 'Performance', path: '/app/performance', icon: BarChart3 },
        { label: 'Analytics', path: '/app/analytics', icon: BarChart3 },
      ],
    },
    {
      name: 'Marca & Portal',
      items: [
        { label: 'Brand Kit', path: '/app/brand-kit', icon: Palette },
        { label: 'Portal do Cliente', path: '/app/portal-cliente', icon: Share2 },
        { label: 'Banco de Dados', path: '/app/data', icon: LayoutGrid },
      ],
    },
    {
      name: 'Academy',
      items: [
        { label: 'Cursos', path: '/app/cursos', icon: GraduationCap },
        { label: 'Meus Cursos', path: '/app/meus-cursos', icon: BookOpen },
        { label: 'Meu Perfil (Aluno)', path: '/app/meu-perfil', icon: Award },
        { label: 'Alunos Matriculados', path: '/app/students', icon: GraduationCap },
      ],
    },
    {
      name: 'Conta',
      items: [
        { label: 'Configurações', path: '/app/settings', icon: Globe },
        { label: 'Assinatura & Créditos', path: '/app/subscription', icon: CreditCard },
        { label: 'Meus Pagamentos', path: '/app/pagamentos', icon: Receipt },
        { label: 'Minhas Faturas', path: '/app/faturas', icon: FileText },
        ...(isAdmin
          ? [
              { label: 'Dashboard Admin', path: '/app/admin', icon: LayoutGrid },
              { label: 'Pagamentos (admin)', path: '/app/admin/pagamentos', icon: BadgeDollarSign },
              { label: 'Planos (admin)', path: '/app/admin/planos', icon: Tags },
            ]
          : []),
      ],
    },
  ]

  // Ações rápidas (FAB "+") — criação e atalhos mais usados
  const quickActions = [
    {
      title: 'AI Media Studio (Vídeo/Img/Áudio)',
      desc: 'Gere mídia multimodal com IA e seletor de custo',
      icon: Sparkles,
      iconBg: 'bg-gradient-to-tr from-purple-600 to-pink-500 text-white shadow-xs',
      action: () => navigate('/app/studio'),
    },
    {
      title: 'Criar Post ou Carrossel',
      desc: 'Editor com IA, modelos prontos e formatos',
      icon: PenSquare,
      iconBg: 'bg-purple-500/10 text-purple-600 dark:text-purple-400',
      action: () => navigate('/app/content/new'),
    },
    {
      title: 'Rascunhos Salvos',
      desc: 'Retome posts em progresso com 1 clique',
      icon: BookOpen,
      iconBg: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400',
      action: () => navigate('/app/library?tab=drafts'),
    },
    {
      title: 'Criar Vídeo com IA',
      desc: 'Roteiros magnéticos, TikTok e Reels virais',
      icon: Video,
      iconBg: 'bg-pink-500/10 text-pink-600 dark:text-pink-400',
      action: () => navigate('/app/criar/videos'),
    },
    {
      title: 'Nova Ideia & Tendências',
      desc: 'Explorar banco com IA e insights de funil',
      icon: Sparkles,
      iconBg: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
      action: () => navigate('/app/explorar'),
    },
    {
      title: 'Ver Calendário & Agendamentos',
      desc: 'Cronograma visual das postagens aprovadas',
      icon: CalendarIcon,
      iconBg: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
      action: () => navigate('/app/calendar'),
    },
  ]

  const go = (path: string) => {
    setSheetOpen(false)
    navigate(path)
  }

  return (
    <>
      {/* Floating Action Button (FAB) circular - canto inferior direito */}
      <div className="md:hidden fixed right-4 bottom-20 z-40">
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          aria-label="Abrir ações rápidas e segmentos"
          className="w-14 h-14 rounded-full bg-gradient-to-tr from-purple-700 via-purple-600 to-pink-500 text-white flex items-center justify-center shadow-2xl hover:scale-105 active:scale-95 transition-all duration-200 border-2 border-white/20 ring-4 ring-purple-500/20"
        >
          <Plus className="w-7 h-7 stroke-[2.5]" />
        </button>
      </div>

      {/* Bottom Navigation Bar fixa — segmentos principais do portal */}
      <nav
        aria-label="Navegação mobile por segmento"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-card/95 backdrop-blur-xl border-t border-border/80 px-2 py-1.5 shadow-2xl safe-area-pb"
      >
        <div className="flex items-center justify-around max-w-md mx-auto">
          {navItems.map((item) => {
            const Icon = item.icon
            return (
              <Link
                key={item.id}
                to={item.path}
                aria-current={item.active ? 'page' : undefined}
                className={cn(
                  'flex flex-col items-center justify-center py-1 px-1.5 rounded-2xl min-w-[52px] transition-all',
                  item.active
                    ? 'text-purple-600 dark:text-purple-400 bg-purple-500/15 font-bold shadow-xs'
                    : 'text-muted-foreground hover:text-foreground active:scale-95',
                )}
              >
                <Icon
                  className={cn(
                    'w-5 h-5 mb-0.5 transition-transform',
                    item.active && 'scale-110 stroke-[2.5]',
                  )}
                />
                <span className="text-[10px] leading-tight tracking-tight">{item.label}</span>
              </Link>
            )
          })}

          {/* Botão "Segmentos" — abre o painel com todos os segmentos separados */}
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            className="flex flex-col items-center justify-center py-1 px-1.5 rounded-2xl min-w-[52px] text-muted-foreground hover:text-foreground active:scale-95 transition-all"
            aria-label="Abrir painel de segmentos"
          >
            <LayoutGrid className="w-5 h-5 mb-0.5" />
            <span className="text-[10px] leading-tight tracking-tight">Segmentos</span>
          </button>
        </div>
      </nav>

      {/* Bottom Sheet de Segmentos — navegação hierárquica por segmento */}
      {sheetOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex flex-col justify-end">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200"
            onClick={() => setSheetOpen(false)}
            aria-hidden="true"
          />

          {/* Sheet Container */}
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Segmentos do portal"
            className="relative z-10 w-full max-w-lg mx-auto bg-card rounded-t-3xl border-t border-border shadow-2xl p-5 pb-8 animate-in slide-in-from-bottom duration-300 max-h-[85vh] overflow-y-auto"
          >
            {/* Header do Bottom Sheet */}
            <div className="flex items-center justify-between pb-3 border-b border-border/60">
              <div className="flex items-center gap-2">
                <span className="text-xs font-black tracking-wider uppercase text-muted-foreground">
                  Segmentos do Portal
                </span>
                <Badge
                  variant="outline"
                  className="bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/30 text-[10px] font-bold px-2 py-0.5"
                >
                  MidiaViva.ai
                </Badge>
              </div>

              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                aria-label="Fechar segmentos"
                className="w-8 h-8 rounded-full bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Botão de menu completo (drawer lateral) */}
            <button
              type="button"
              onClick={() => {
                setSheetOpen(false)
                onOpenMobileMenu()
              }}
              className="w-full mt-4 flex items-center justify-between p-3 rounded-2xl text-left bg-purple-500/15 hover:bg-purple-500/20 border border-purple-500/30 shadow-xs transition-all group"
            >
              <div className="flex items-center gap-3.5 min-w-0 flex-1">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 shadow-xs bg-purple-600 text-white">
                  <Menu className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-foreground leading-snug">Menu completo</p>
                  <p className="text-xs text-muted-foreground truncate leading-tight mt-0.5">
                    Lista lateral completa do portal
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0 group-hover:translate-x-0.5 transition-transform" />
            </button>

            {/* Segmentos agrupados */}
            <div className="mt-4 space-y-4">
              {segments.map((seg) => (
                <div key={seg.name}>
                  <p className="text-[11px] font-black uppercase tracking-wider text-muted-foreground px-1 pb-1.5">
                    {seg.name}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {seg.items.map((item) => {
                      const Icon = item.icon
                      const isActive = location.pathname === item.path
                      return (
                        <button
                          key={item.label}
                          type="button"
                          onClick={() => go(item.path)}
                          className={cn(
                            'flex flex-col items-start gap-1.5 p-2.5 rounded-2xl text-left transition-all border',
                            isActive
                              ? 'bg-purple-500/15 hover:bg-purple-500/20 border-purple-500/30 shadow-xs'
                              : 'bg-muted/40 hover:bg-muted/80 border-border/60',
                          )}
                        >
                          <div
                            className={cn(
                              'w-8 h-8 rounded-lg flex items-center justify-center shrink-0 shadow-xs',
                              isActive
                                ? 'bg-purple-600 text-white'
                                : 'bg-muted text-purple-600 dark:text-purple-400',
                            )}
                          >
                            <Icon className="w-4 h-4" />
                          </div>
                          <span className="text-xs font-bold text-foreground leading-tight line-clamp-2">
                            {item.label}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
export default MobileNav
