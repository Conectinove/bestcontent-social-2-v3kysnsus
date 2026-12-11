import { useState, useRef, useEffect } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  Home,
  Award,
  BarChart2,
  BookOpen,
  Calendar as CalendarIcon,
  Compass,
  Settings,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Wand2,
  Users,
  LayoutDashboard,
  CreditCard,
  Plus,
  Check,
  Crown,
  Layers,
  Search,
  Megaphone,
  Palette,
  FlaskConical,
  BarChart3,
  Share2,
  GraduationCap,
  Briefcase,
  Database,
  FileText,
  Receipt,
  BadgeDollarSign,
  Tags,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { useSocial } from '@/context/SocialContext'
import { useAuth } from '@/context/AuthContext'

interface SidebarProps {
  collapsed: boolean
  onToggleCollapse: () => void
  onMobileClose?: () => void
  onOpenQuickOnboarding?: () => void
}

export function Sidebar({
  collapsed,
  onToggleCollapse,
  onMobileClose,
  onOpenQuickOnboarding,
}: SidebarProps) {
  const location = useLocation()
  const navigate = useNavigate()
  const { brands, selectedBrandId, setSelectedBrandId } = useSocial()
  const { user } = useAuth()
  const isAdmin = user?.role === 'admin' || user?.email === 'midiaviva@bestcontent.ai'
  const [brandDropdownOpen, setBrandDropdownOpen] = useState(false)
  const [brandSearch, setBrandSearch] = useState('')
  const dropdownRef = useRef<HTMLDivElement>(null)
  const BRAND_LIMIT = 20
  const filteredBrands = brandSearch.trim()
    ? brands.filter((b: any) =>
        (b.name || '').toLowerCase().includes(brandSearch.trim().toLowerCase()),
      )
    : brands

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setBrandDropdownOpen(false)
      }
    }
    if (brandDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside)
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [brandDropdownOpen])

  // Active brand resolution
  const activeBrand = brands.find((b: any) => b.id === selectedBrandId) || brands[0] || null

  const getBrandAvatar = (brand: any) => {
    if (brand?.logo && !brand.logo.includes('usecurling.com/i?q=brand')) {
      return (
        <img src={brand.logo} alt={brand.name} className="w-full h-full object-cover rounded-lg" />
      )
    }
    const firstLetter = (brand?.name || 'M')[0].toUpperCase()
    return (
      <div className="w-full h-full rounded-lg bg-gradient-to-br from-purple-600 to-indigo-700 text-white flex items-center justify-center font-bold text-xs shadow-subtle">
        {firstLetter}
      </div>
    )
  }

  return (
    <aside
      className={cn(
        'h-full bg-sidebar border-r border-sidebar-border flex flex-col justify-between transition-all duration-300 relative z-30',
        collapsed ? 'w-16' : 'w-64',
      )}
    >
      <div>
        {/* Brand Logo Header */}
        <div className="h-16 flex items-center px-4 border-b border-sidebar-border justify-between">
          <Link
            to="/app/explorar"
            onClick={onMobileClose}
            className="flex items-center gap-2 overflow-hidden group"
          >
            {/* Wordmark MidiaViva.ai */}
            <div className="w-6 h-6 rounded-md bg-gradient-to-br from-pink-500 via-purple-600 to-indigo-600 flex items-center justify-center text-white shadow-sm shrink-0">
              <span className="font-black text-xs leading-none">M</span>
            </div>
            <div className="flex flex-col">
              <div className="flex items-center gap-1.5 font-bold text-lg tracking-tight text-foreground">
                <span className="text-foreground tracking-tight">MidiaViva</span>
                <span className="text-[10px] font-extrabold text-primary uppercase bg-primary/10 px-1 py-0.5 rounded leading-none">
                  .ai
                </span>
              </div>
              <span className="text-[9px] text-muted-foreground font-medium -mt-1">
                Portal MidiaViva.ai
              </span>
            </div>
          </Link>
          <Button
            variant="ghost"
            size="icon"
            onClick={onToggleCollapse}
            className="hidden md:flex h-8 w-8 rounded-full hover:bg-sidebar-accent text-muted-foreground"
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </Button>
        </div>

        {/* Brand Selector Dropdown in Sidebar (Reference 2) */}
        {!collapsed && (
          <div className="px-3 pt-3 relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setBrandDropdownOpen((prev) => !prev)}
              className={cn(
                'w-full flex items-center justify-between p-2 rounded-xl transition-all border text-xs font-semibold group',
                brandDropdownOpen
                  ? 'bg-muted border-primary/30 ring-2 ring-primary/10 shadow-sm'
                  : 'bg-muted/60 hover:bg-muted border-border/60 text-foreground',
              )}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-7 h-7 rounded-lg overflow-hidden shrink-0 flex items-center justify-center ring-1 ring-border/50">
                  {getBrandAvatar(activeBrand)}
                </div>
                <span className="truncate text-[13px] font-bold text-foreground">
                  {activeBrand?.name || 'MidiaViva'}
                </span>
              </div>
              <ChevronDown
                className={cn(
                  'w-4 h-4 text-muted-foreground transition-transform duration-200',
                  brandDropdownOpen && 'rotate-180 text-primary',
                )}
              />
            </button>

            {/* Dropdown Menu Popup (Faithful to Reference 2) */}
            {brandDropdownOpen && (
              <div className="absolute left-3 right-3 top-full mt-2 z-50 bg-popover/98 backdrop-blur-xl border border-border/80 rounded-2xl shadow-2xl p-3 animate-in fade-in zoom-in-95 duration-150 w-[300px]">
                {/* Header: MINHA ORGANIZAÇÃO + MAX + SUA */}
                <div className="flex items-center justify-between pb-2.5 mb-2 border-b border-border/60 px-1">
                  <div className="flex items-center gap-1.5 text-muted-foreground">
                    <Crown className="w-3.5 h-3.5 text-purple-600 fill-purple-600/30" />
                    <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      MINHA ORGANIZAÇÃO
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 tracking-wider uppercase">
                      MAX
                    </span>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-muted text-muted-foreground tracking-wider uppercase">
                      SUA
                    </span>
                  </div>
                </div>

                {/* Contador X de 20 + barra de progresso do plano */}
                <div className="px-1 pb-2.5 mb-2 border-b border-border/60">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[11px] font-bold text-foreground">
                      {brands.length} de {BRAND_LIMIT} no seu plano
                    </span>
                    <span className="text-[10px] font-bold text-muted-foreground">
                      {Math.min(100, Math.round((brands.length / BRAND_LIMIT) * 100))}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className={cn(
                        'h-full rounded-full transition-all duration-300',
                        brands.length >= BRAND_LIMIT
                          ? 'bg-rose-500'
                          : brands.length >= BRAND_LIMIT * 0.8
                            ? 'bg-amber-500'
                            : 'bg-purple-600',
                      )}
                      style={{
                        width: `${Math.min(100, (brands.length / BRAND_LIMIT) * 100)}%`,
                      }}
                    />
                  </div>
                </div>

                {/* Busca de marcas em tempo real */}
                {brands.length > 3 && (
                  <div className="relative px-1 pb-2">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
                    <input
                      type="text"
                      value={brandSearch}
                      onChange={(e) => setBrandSearch(e.target.value)}
                      placeholder="Buscar marca..."
                      className="w-full h-8 pl-8 pr-3 rounded-lg bg-muted/60 border border-border/60 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-purple-500/40"
                    />
                  </div>
                )}

                {/* Brand list */}
                <div className="space-y-1 max-h-[280px] overflow-y-auto pr-0.5 scrollbar-thin">
                  {filteredBrands.length === 0 && brandSearch.trim() && (
                    <p className="text-[11px] text-muted-foreground text-center py-3 italic">
                      Nenhuma marca encontrada para "{brandSearch}"
                    </p>
                  )}
                  {filteredBrands.map((b: any) => {
                    const isSelected = activeBrand?.id === b.id || selectedBrandId === b.id
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => {
                          setSelectedBrandId(b.id)
                          setBrandDropdownOpen(false)
                        }}
                        className={cn(
                          'w-full flex items-center justify-between p-2 rounded-xl text-left transition-colors group',
                          isSelected
                            ? 'bg-purple-500/10 hover:bg-purple-500/15'
                            : 'hover:bg-muted/80',
                        )}
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1 pr-2">
                          <div className="w-7 h-7 rounded-lg overflow-hidden shrink-0 flex items-center justify-center ring-1 ring-border/50">
                            {getBrandAvatar(b)}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-foreground truncate leading-snug">
                              {b.name}
                            </p>
                            <p className="text-[11px] text-muted-foreground truncate leading-tight mt-0.5">
                              {b.description || `${b.name} no MidiaViva`}
                            </p>
                          </div>
                        </div>

                        {isSelected && (
                          <div className="w-5 h-5 rounded-full bg-purple-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                            <Check className="w-3 h-3 stroke-[3]" />
                          </div>
                        )}
                      </button>
                    )
                  })}
                </div>

                {/* Dropdown footer actions */}
                <div className="pt-2 mt-2 border-t border-border/60 space-y-1 px-1">
                  <button
                    type="button"
                    onClick={() => {
                      setBrandDropdownOpen(false)
                      navigate('/app/brand-wizard/new')
                    }}
                    className="w-full flex items-center gap-2 py-1.5 px-2 rounded-lg text-xs font-semibold text-foreground hover:bg-muted transition-colors text-left"
                  >
                    <Plus className="w-4 h-4 text-primary" />
                    <span>Adicionar Nova Marca</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setBrandDropdownOpen(false)
                      navigate('/app/brands')
                    }}
                    className="w-full flex items-center gap-2 py-1.5 px-2 rounded-lg text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors text-left"
                  >
                    <Settings className="w-4 h-4" />
                    <span>Gerenciar Marcas</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Navigation Menu */}
        <nav className="p-2 space-y-1 mt-2">
          {/* Explorar (Home Comece por aqui) */}
          <Link
            to="/app/explorar"
            onClick={onMobileClose}
            className={cn(
              'flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors',
              location.pathname === '/app/explorar' ||
                location.pathname === '/app/discover' ||
                location.pathname === '/app/inspiracao'
                ? 'bg-primary/15 text-primary font-bold shadow-sm border border-primary/20'
                : 'text-foreground hover:bg-muted/80 hover:text-foreground',
            )}
            title={collapsed ? 'Explorar (Comece por aqui)' : undefined}
          >
            <div className="flex items-center gap-3">
              <Compass className="w-4 h-4 shrink-0 text-primary" />
              {!collapsed && <span>Explorar</span>}
            </div>
            {!collapsed && (
              <span className="text-[9px] font-extrabold text-primary bg-primary/15 px-1.5 py-0.5 rounded tracking-wider uppercase border border-primary/30">
                INÍCIO
              </span>
            )}
          </Link>

          {/* Feed da Comunidade */}
          <Link
            to="/app/feed"
            onClick={onMobileClose}
            className={cn(
              'flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors',
              location.pathname === '/app/feed' || location.pathname === '/app/feed-comunidade'
                ? 'bg-primary/15 text-primary font-bold shadow-sm border border-primary/20'
                : 'text-foreground hover:bg-muted/80 hover:text-foreground',
            )}
            title={collapsed ? 'Feed da Comunidade' : undefined}
          >
            <div className="flex items-center gap-3">
              <Home className="w-4 h-4 shrink-0 text-primary" />
              {!collapsed && <span>Feed</span>}
            </div>
          </Link>

          {/* Visão Geral (Central Operacional) */}
          <Link
            to="/app/visao-geral"
            onClick={onMobileClose}
            className={cn(
              'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors',
              location.pathname === '/app/visao-geral'
                ? 'bg-muted text-foreground font-bold shadow-sm'
                : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
            )}
            title={collapsed ? 'Visão Geral' : undefined}
          >
            <div className="grid grid-cols-2 gap-0.5 w-4 h-4 shrink-0 text-muted-foreground">
              <div className="bg-current rounded-[2px]" />
              <div className="bg-current rounded-[2px]" />
              <div className="bg-current rounded-[2px]" />
              <div className="bg-current rounded-[2px]" />
            </div>
            {!collapsed && <span>Visão Geral</span>}
          </Link>

          {/* Criar CTA button */}
          <Link
            to="/app/criar"
            onClick={onMobileClose}
            className={cn(
              'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-all',
              'bg-primary/10 text-primary hover:bg-primary/20',
            )}
            title={collapsed ? 'Criar' : undefined}
          >
            <span className="text-base font-bold leading-none">+</span>
            {!collapsed && <span>Criar</span>}
          </Link>

          {/* AI Media Studio (Estúdio Multimodal Vídeo/Imagem/Áudio) */}
          <Link
            to="/app/studio"
            onClick={onMobileClose}
            className={cn(
              'flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-semibold transition-all',
              location.pathname === '/app/studio'
                ? 'bg-purple-600 text-white shadow-md'
                : 'text-purple-600 dark:text-purple-400 bg-purple-500/10 hover:bg-purple-500/20',
            )}
            title={collapsed ? 'AI Media Studio' : undefined}
          >
            <div className="flex items-center gap-3">
              <Sparkles className="w-4 h-4 shrink-0" />
              {!collapsed && <span>AI Media Studio</span>}
            </div>
            {!collapsed && (
              <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded tracking-wider bg-white/20 text-white dark:bg-purple-900/50">
                PRO
              </span>
            )}
          </Link>

          {/* Biblioteca */}
          <Link
            to="/app/library"
            onClick={onMobileClose}
            className={cn(
              'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors',
              location.pathname === '/app/library' && !location.search.includes('tab=drafts')
                ? 'bg-muted text-foreground font-bold shadow-sm'
                : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
            )}
            title={collapsed ? 'Biblioteca' : undefined}
          >
            <BookOpen className="w-4 h-4 shrink-0" />
            {!collapsed && <span>Biblioteca</span>}
          </Link>

          {/* Rascunhos Salvos */}
          <Link
            to="/app/library?tab=drafts"
            onClick={onMobileClose}
            className={cn(
              'flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors',
              location.pathname === '/app/library' && location.search.includes('tab=drafts')
                ? 'bg-muted text-foreground font-bold shadow-sm'
                : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
            )}
            title={collapsed ? 'Rascunhos Salvos' : undefined}
          >
            <div className="flex items-center gap-3">
              <FileText className="w-4 h-4 shrink-0 text-purple-500" />
              {!collapsed && <span>Rascunhos</span>}
            </div>
            {!collapsed && (
              <span className="text-[9px] font-bold text-purple-600 bg-purple-500/10 px-1.5 py-0.5 rounded tracking-wider uppercase">
                SALVOS
              </span>
            )}
          </Link>

          {/* Calendário */}
          <Link
            to="/app/calendar"
            onClick={onMobileClose}
            className={cn(
              'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors',
              location.pathname === '/app/calendar'
                ? 'bg-muted text-foreground font-bold shadow-sm'
                : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
            )}
            title={collapsed ? 'Calendário' : undefined}
          >
            <CalendarIcon className="w-4 h-4 shrink-0" />
            {!collapsed && <span>Calendário</span>}
          </Link>

          {/* Templates */}
          <Link
            to="/app/templates"
            onClick={onMobileClose}
            className={cn(
              'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors',
              location.pathname === '/app/templates'
                ? 'bg-muted text-foreground font-bold shadow-sm'
                : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
            )}
            title={collapsed ? 'Templates' : undefined}
          >
            <Layers className="w-4 h-4 shrink-0" />
            {!collapsed && <span>Templates</span>}
          </Link>

          {/* Brand Kit (Sistema de Identidade Visual MidiaViva.ai) */}
          <Link
            to="/app/brand-kit"
            onClick={onMobileClose}
            className={cn(
              'flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors',
              location.pathname === '/app/brand-kit'
                ? 'bg-muted text-foreground font-bold shadow-sm'
                : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
            )}
            title={collapsed ? 'Brand Kit (Sistema Visual)' : undefined}
          >
            <div className="flex items-center gap-3">
              <Palette className="w-4 h-4 shrink-0 text-purple-600" />
              {!collapsed && <span>Brand Kit</span>}
            </div>
            {!collapsed && (
              <span className="text-[9px] font-bold text-purple-600 bg-purple-500/10 px-1.5 py-0.5 rounded tracking-wider uppercase">
                NOVO
              </span>
            )}
          </Link>

          {/* MidiaViva Labs (Edição Avançada & Inovação Editorial) */}
          <Link
            to="/app/labs"
            onClick={onMobileClose}
            className={cn(
              'flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors',
              location.pathname === '/app/labs'
                ? 'bg-muted text-foreground font-bold shadow-sm'
                : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
            )}
            title={collapsed ? 'MidiaViva Labs (Edição Avançada)' : undefined}
          >
            <div className="flex items-center gap-3">
              <FlaskConical className="w-4 h-4 shrink-0 text-pink-500" />
              {!collapsed && <span>Labs</span>}
            </div>
            {!collapsed && (
              <span className="text-[9px] font-bold text-pink-600 dark:text-pink-400 bg-pink-500/10 px-1.5 py-0.5 rounded tracking-wider uppercase">
                EXP
              </span>
            )}
          </Link>

          {/* Dashboard de Redes Sociais Hub */}
          <Link
            to="/app/social-hub"
            onClick={onMobileClose}
            className={cn(
              'flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors',
              location.pathname === '/app/social-hub' || location.pathname === '/app/hub-social'
                ? 'bg-muted text-foreground font-bold shadow-sm'
                : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
            )}
            title={collapsed ? 'Hub de Redes Sociais' : undefined}
          >
            <div className="flex items-center gap-3">
              <Share2 className="w-4 h-4 shrink-0 text-purple-600 dark:text-purple-400" />
              {!collapsed && <span>Hub Social (23)</span>}
            </div>
            {!collapsed && (
              <span className="text-[9px] font-bold text-pink-600 bg-pink-500/10 px-1.5 py-0.5 rounded tracking-wider uppercase">
                HUB
              </span>
            )}
          </Link>

          {/* CRM de Clientes (Contatos & Histórico) */}
          <Link
            to="/app/crm"
            onClick={onMobileClose}
            className={cn(
              'flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors',
              location.pathname === '/app/crm' || location.pathname === '/crm'
                ? 'bg-primary/15 text-primary font-bold shadow-sm border border-primary/20'
                : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
            )}
            title={collapsed ? 'CRM de Clientes' : undefined}
          >
            <div className="flex items-center gap-3">
              <Users
                className={cn(
                  'w-4 h-4 shrink-0',
                  location.pathname === '/app/crm' || location.pathname === '/crm'
                    ? 'text-primary'
                    : 'text-purple-600 dark:text-purple-400',
                )}
              />
              {!collapsed && <span>CRM & Contatos</span>}
            </div>
            {!collapsed && (
              <span className="text-[9px] font-bold text-emerald-600 bg-emerald-500/10 px-1.5 py-0.5 rounded tracking-wider uppercase">
                CRM
              </span>
            )}
          </Link>

          {/* Funil de Vendas (CRM & Pipeline de Negócios) */}
          <Link
            to="/app/funnel"
            onClick={onMobileClose}
            className={cn(
              'flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors',
              location.pathname === '/app/funnel' || location.pathname === '/app/funil'
                ? 'bg-primary/15 text-primary font-bold shadow-sm border border-primary/20'
                : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
            )}
            title={collapsed ? 'Funil de Vendas' : undefined}
          >
            <div className="flex items-center gap-3">
              <Briefcase
                className={cn(
                  'w-4 h-4 shrink-0',
                  location.pathname === '/app/funnel' || location.pathname === '/app/funil'
                    ? 'text-primary'
                    : 'text-purple-600 dark:text-purple-400',
                )}
              />
              {!collapsed && <span>Funil de Vendas</span>}
            </div>
            {!collapsed && (
              <span className="text-[9px] font-bold text-purple-600 bg-purple-500/10 px-1.5 py-0.5 rounded tracking-wider uppercase">
                NOVO
              </span>
            )}
          </Link>

          {/* Performance de Campanhas (métricas agregadas por campanha) */}
          <Link
            to="/app/campaigns"
            onClick={onMobileClose}
            className={cn(
              'flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors',
              location.pathname === '/app/campaigns'
                ? 'bg-primary/15 text-primary font-bold shadow-sm border border-primary/20'
                : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
            )}
            title={collapsed ? 'Performance de Campanhas' : undefined}
          >
            <div className="flex items-center gap-3">
              <Megaphone
                className={cn(
                  'w-4 h-4 shrink-0',
                  location.pathname === '/app/campaigns'
                    ? 'text-primary'
                    : 'text-purple-600 dark:text-purple-400',
                )}
              />
              {!collapsed && <span>Performance de Campanhas</span>}
            </div>
            {!collapsed && (
              <span className="text-[9px] font-bold text-purple-600 bg-purple-500/10 px-1.5 py-0.5 rounded tracking-wider uppercase">
                NOVO
              </span>
            )}
          </Link>

          {/* Dashboard de Performance */}
          <Link
            to="/app/performance"
            onClick={onMobileClose}
            className={cn(
              'flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors',
              location.pathname === '/app/performance' ||
                location.pathname === '/app/dashboard-performance'
                ? 'bg-primary/15 text-primary font-bold shadow-sm border border-primary/20'
                : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
            )}
            title={collapsed ? 'Performance' : undefined}
          >
            <div className="flex items-center gap-3">
              <BarChart3
                className={cn(
                  'w-4 h-4 shrink-0',
                  location.pathname === '/app/performance' ||
                    location.pathname === '/app/dashboard-performance'
                    ? 'text-primary'
                    : 'text-purple-600 dark:text-purple-400',
                )}
              />
              {!collapsed && <span>Performance</span>}
            </div>
            {!collapsed && (
              <span className="text-[9px] font-bold text-purple-600 bg-purple-500/10 px-1.5 py-0.5 rounded tracking-wider uppercase">
                NOVO
              </span>
            )}
          </Link>

          {/* Meu perfil (aluno): cursos, progresso e certificados */}
          <Link
            to="/app/meu-perfil"
            onClick={onMobileClose}
            className={cn(
              'flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors',
              location.pathname === '/app/meu-perfil'
                ? 'bg-muted text-foreground font-bold shadow-sm'
                : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
            )}
            title={collapsed ? 'Meu perfil' : undefined}
          >
            <div className="flex items-center gap-3">
              <Award
                className="w-4 h-4 shrink-0 text-purple-600 dark:text-purple-400"
                aria-hidden
              />
              {!collapsed && <span>Meu perfil</span>}
            </div>
            {!collapsed && (
              <span className="text-[9px] font-bold text-purple-600 bg-purple-500/10 px-1.5 py-0.5 rounded tracking-wider uppercase">
                NOVO
              </span>
            )}
          </Link>

          {/* Meus cursos (dashboard do aluno): matrículas, progresso, certificados */}
          <Link
            to="/app/meus-cursos"
            onClick={onMobileClose}
            className={cn(
              'flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors',
              location.pathname === '/app/meus-cursos'
                ? 'bg-muted text-foreground font-bold shadow-sm'
                : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
            )}
            title={collapsed ? 'Meus cursos' : undefined}
          >
            <div className="flex items-center gap-3">
              <GraduationCap
                className="w-4 h-4 shrink-0 text-purple-600 dark:text-purple-400"
                aria-hidden
              />
              {!collapsed && <span>Meus cursos</span>}
            </div>
          </Link>

          {/* Alunos Matriculados (MidiaViva.ai & Educadores) */}
          <Link
            to="/app/students"
            onClick={onMobileClose}
            className={cn(
              'flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors',
              location.pathname === '/app/students' || location.pathname === '/app/alunos'
                ? 'bg-primary/15 text-primary font-bold shadow-sm border border-primary/20'
                : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
            )}
            title={collapsed ? 'Alunos Matriculados' : undefined}
          >
            <div className="flex items-center gap-3">
              <GraduationCap
                className={cn(
                  'w-4 h-4 shrink-0',
                  location.pathname === '/app/students' || location.pathname === '/app/alunos'
                    ? 'text-primary'
                    : 'text-purple-600 dark:text-purple-400',
                )}
              />
              {!collapsed && <span>Alunos</span>}
            </div>
            {!collapsed && (
              <span className="text-[9px] font-bold text-purple-600 bg-purple-500/10 px-1.5 py-0.5 rounded tracking-wider uppercase">
                NOVO
              </span>
            )}
          </Link>

          {/* Analytics */}
          <Link
            to="/app/analytics"
            onClick={onMobileClose}
            className={cn(
              'flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors',
              location.pathname === '/app/analytics'
                ? 'bg-muted text-foreground font-bold shadow-sm'
                : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
            )}
            title={collapsed ? 'Analytics' : undefined}
          >
            <div className="flex items-center gap-3">
              <BarChart2 className="w-4 h-4 shrink-0" />
              {!collapsed && <span>Analytics</span>}
            </div>
            {!collapsed && (
              <span className="text-[9px] font-bold text-primary bg-primary/10 px-1.5 py-0.5 rounded tracking-wider uppercase">
                PRO
              </span>
            )}
          </Link>

          {/* Inspiração */}
          <Link
            to="/app/explorar#inspiracao"
            onClick={onMobileClose}
            className={cn(
              'flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors',
              location.pathname === '/app/inspiracao' ||
                (location.pathname === '/app/explorar' && location.hash === '#inspiracao')
                ? 'bg-muted text-foreground font-bold shadow-sm'
                : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
            )}
            title={collapsed ? 'Inspiração' : undefined}
          >
            <div className="flex items-center gap-3">
              <Sparkles className="w-4 h-4 shrink-0" />
              {!collapsed && <span>Inspiração</span>}
            </div>
            {!collapsed && (
              <span className="text-[9px] font-bold text-primary bg-primary/10 px-1.5 py-0.5 rounded tracking-wider uppercase">
                IA
              </span>
            )}
          </Link>

          {/* Minha Agência section */}
          {!collapsed && (
            <div className="pt-3 pb-1">
              <div className="px-3 py-1 flex items-center justify-between text-xs font-semibold text-muted-foreground">
                <div className="flex items-center gap-2">
                  <Compass className="w-3.5 h-3.5" />
                  <span>Minha Agência</span>
                </div>
                <ChevronDown className="w-3 h-3 text-muted-foreground" />
              </div>
              <div className="space-y-0.5 pl-2 mt-1">
                <Link
                  to="/app/visao-geral"
                  onClick={onMobileClose}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-muted-foreground hover:bg-muted/70 hover:text-foreground transition-colors"
                >
                  <div className="grid grid-cols-2 gap-0.5 w-3.5 h-3.5 shrink-0 opacity-70">
                    <div className="bg-current rounded-[1px]" />
                    <div className="bg-current rounded-[1px]" />
                    <div className="bg-current rounded-[1px]" />
                    <div className="bg-current rounded-[1px]" />
                  </div>
                  <span>Visão Geral</span>
                </Link>
                <Link
                  to="/app/calendar"
                  onClick={onMobileClose}
                  className={cn(
                    'flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors',
                    location.pathname === '/app/calendar'
                      ? 'bg-purple-500/10 text-primary font-bold'
                      : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
                  )}
                >
                  <CalendarIcon className="w-3.5 h-3.5 shrink-0 opacity-70" />
                  <span>Calendário Global</span>
                </Link>
                <Link
                  to="/app/pages"
                  onClick={onMobileClose}
                  className={cn(
                    'flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors',
                    location.pathname === '/app/pages'
                      ? 'bg-purple-500/10 text-primary font-bold'
                      : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
                  )}
                >
                  <div className="flex items-center gap-2.5">
                    <Layers className="w-3.5 h-3.5 shrink-0 opacity-80" />
                    <span>Páginas / Funis</span>
                  </div>
                </Link>
                <Link
                  to="/app/dashboard"
                  onClick={onMobileClose}
                  className={cn(
                    'flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors',
                    location.pathname === '/app/dashboard'
                      ? 'bg-purple-500/10 text-primary font-bold'
                      : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
                  )}
                >
                  <div className="flex items-center gap-2.5">
                    <BarChart2 className="w-3.5 h-3.5 shrink-0 opacity-80" />
                    <span>Testes A/B</span>
                  </div>
                </Link>
                <Link
                  to="/app/labs"
                  onClick={onMobileClose}
                  className={cn(
                    'flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors',
                    location.pathname === '/app/labs'
                      ? 'bg-purple-500/10 text-primary font-bold'
                      : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
                  )}
                >
                  <div className="flex items-center gap-2.5">
                    <FlaskConical className="w-3.5 h-3.5 shrink-0 text-pink-500 opacity-90" />
                    <span>Edição Avançada</span>
                  </div>
                  <span className="text-[9px] font-bold text-pink-500 bg-pink-500/10 px-1 py-0.2 rounded uppercase">
                    LABS
                  </span>
                </Link>
                <Link
                  to="/app/seo"
                  onClick={onMobileClose}
                  className={cn(
                    'flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors',
                    location.pathname === '/app/seo'
                      ? 'bg-purple-500/10 text-primary font-bold'
                      : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
                  )}
                >
                  <div className="flex items-center gap-2.5">
                    <Search className="w-3.5 h-3.5 shrink-0 opacity-80" />
                    <span>SEO Social</span>
                  </div>
                  <span className="text-[9px] font-bold text-purple-600 bg-purple-500/10 px-1 py-0.2 rounded uppercase">
                    NOVO
                  </span>
                </Link>
                <Link
                  to="/app/ads"
                  onClick={onMobileClose}
                  className={cn(
                    'flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors',
                    location.pathname === '/app/ads' || location.pathname === '/app/anuncios'
                      ? 'bg-purple-500/10 text-primary font-bold'
                      : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
                  )}
                >
                  <div className="flex items-center gap-2.5">
                    <Megaphone className="w-3.5 h-3.5 shrink-0 opacity-80" />
                    <span>Anúncios</span>
                  </div>
                  <span className="text-[9px] font-bold text-purple-600 bg-purple-500/10 px-1 py-0.2 rounded uppercase">
                    NOVO
                  </span>
                </Link>
                <Link
                  to="/app/portal-cliente"
                  onClick={onMobileClose}
                  className={cn(
                    'flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors',
                    location.pathname === '/app/portal-cliente'
                      ? 'bg-purple-500/10 text-primary font-bold'
                      : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
                  )}
                >
                  <div className="flex items-center gap-2.5">
                    <Users className="w-3.5 h-3.5 shrink-0 opacity-80" />
                    <span>Portal do cliente</span>
                  </div>
                  <span className="text-[9px] font-bold text-primary bg-primary/10 px-1 py-0.2 rounded uppercase">
                    MAX
                  </span>
                </Link>
                <Link
                  to="/app/data"
                  onClick={onMobileClose}
                  className={cn(
                    'flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors',
                    location.pathname === '/app/data' || location.pathname === '/app/banco-de-dados'
                      ? 'bg-purple-500/10 text-primary font-bold'
                      : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
                  )}
                >
                  <div className="flex items-center gap-2.5">
                    <Database className="w-3.5 h-3.5 shrink-0 text-purple-600 opacity-90" />
                    <span>Banco de Dados</span>
                  </div>
                  <span className="text-[9px] font-bold text-purple-600 bg-purple-500/10 px-1 py-0.2 rounded uppercase">
                    POCKET
                  </span>
                </Link>
              </div>
            </div>
          )}

          {/* Comunidade / Fórum */}
          <Link
            to="/app/community"
            onClick={onMobileClose}
            className={cn(
              'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors',
              location.pathname.startsWith('/app/community')
                ? 'bg-muted text-foreground font-bold shadow-sm'
                : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
            )}
            title={collapsed ? 'Fórum da Comunidade' : undefined}
          >
            <Users className="w-4 h-4 shrink-0" />
            {!collapsed && <span>Fórum & Academy</span>}
          </Link>

          {/* Pagamentos (histórico do usuário logado) */}
          <Link
            to="/app/pagamentos"
            onClick={onMobileClose}
            className={cn(
              'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors',
              location.pathname === '/app/pagamentos'
                ? 'bg-muted text-foreground font-bold shadow-sm'
                : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
            )}
            title={collapsed ? 'Meus pagamentos' : undefined}
          >
            <Receipt className="w-4 h-4 shrink-0" />
            {!collapsed && <span>Meus pagamentos</span>}
          </Link>

          {/* Faturas do usuário logado */}
          <Link
            to="/app/faturas"
            onClick={onMobileClose}
            className={cn(
              'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors',
              location.pathname === '/app/faturas'
                ? 'bg-muted text-foreground font-bold shadow-sm'
                : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
            )}
            title={collapsed ? 'Minhas faturas' : undefined}
          >
            <FileText className="w-4 h-4 shrink-0" />
            {!collapsed && <span>Minhas faturas</span>}
          </Link>

          {/* Dashboard admin — métricas do portal (só para administradores) */}
          {isAdmin && (
            <Link
              to="/app/admin"
              onClick={onMobileClose}
              className={cn(
                'flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors',
                location.pathname === '/app/admin'
                  ? 'bg-primary/15 text-primary font-bold shadow-sm border border-primary/20'
                  : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
              )}
              title={collapsed ? 'Dashboard admin' : undefined}
            >
              <div className="flex items-center gap-3">
                <LayoutDashboard className="w-4 h-4 shrink-0" />
                {!collapsed && <span>Dashboard admin</span>}
              </div>
              {!collapsed && (
                <span className="text-[9px] font-bold text-primary bg-primary/10 px-1.5 py-0.5 rounded tracking-wider uppercase">
                  ADMIN
                </span>
              )}
            </Link>
          )}

          {/* Pagamentos (admin) — só para administradores */}
          {isAdmin && (
            <Link
              to="/app/admin/pagamentos"
              onClick={onMobileClose}
              className={cn(
                'flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors',
                location.pathname === '/app/admin/pagamentos'
                  ? 'bg-primary/15 text-primary font-bold shadow-sm border border-primary/20'
                  : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
              )}
              title={collapsed ? 'Pagamentos (admin)' : undefined}
            >
              <div className="flex items-center gap-3">
                <BadgeDollarSign className="w-4 h-4 shrink-0" />
                {!collapsed && <span>Pagamentos (admin)</span>}
              </div>
              {!collapsed && (
                <span className="text-[9px] font-bold text-primary bg-primary/10 px-1.5 py-0.5 rounded tracking-wider uppercase">
                  ADMIN
                </span>
              )}
            </Link>
          )}

          {/* Planos (admin) — CRUD do catálogo asaas_plans */}
          {isAdmin && (
            <Link
              to="/app/admin/planos"
              onClick={onMobileClose}
              className={cn(
                'flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors',
                location.pathname === '/app/admin/planos'
                  ? 'bg-primary/15 text-primary font-bold shadow-sm border border-primary/20'
                  : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
              )}
              title={collapsed ? 'Planos (admin)' : undefined}
            >
              <div className="flex items-center gap-3">
                <Tags className="w-4 h-4 shrink-0" />
                {!collapsed && <span>Planos (admin)</span>}
              </div>
              {!collapsed && (
                <span className="text-[9px] font-bold text-primary bg-primary/10 px-1.5 py-0.5 rounded tracking-wider uppercase">
                  ADMIN
                </span>
              )}
            </Link>
          )}
        </nav>
      </div>

      {/* Footer User & Credits Info */}
      <div className="p-3 border-t border-sidebar-border space-y-2">
        {/* Quick button to open Vamos Agilizar onboarding if user wants */}
        {!collapsed && onOpenQuickOnboarding && (
          <button
            type="button"
            onClick={onOpenQuickOnboarding}
            className="w-full flex items-center justify-center gap-2 text-xs py-2 px-3 rounded-xl bg-purple-500/10 hover:bg-purple-500/20 text-purple-700 dark:text-purple-300 font-bold transition-all border border-purple-500/20"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Vamos agilizar! (IA)</span>
          </button>
        )}

        {!collapsed && (
          <Link
            to="/app/subscription"
            onClick={onMobileClose}
            className="flex items-center justify-between text-xs px-2.5 py-1.5 bg-muted/60 hover:bg-muted rounded-lg transition-colors group cursor-pointer border border-border/40"
            title="Ver meus créditos e assinatura"
          >
            <div className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-primary" />
              <span className="font-bold text-foreground">3400</span>
              <span className="text-[10px] text-muted-foreground uppercase font-medium">
                créditos
              </span>
            </div>
            <div className="flex items-center gap-1">
              <span className="text-[10px] font-semibold text-primary opacity-0 group-hover:opacity-100 transition-opacity">
                Recarregar
              </span>
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            </div>
          </Link>
        )}
        <Link
          to="/app/settings?edit=profile"
          onClick={onMobileClose}
          className="flex items-center gap-2.5 p-2 rounded-xl hover:bg-muted transition-colors text-left group"
          title="Editar Perfil"
        >
          <div className="w-8 h-8 rounded-full bg-primary/20 text-primary flex items-center justify-center font-bold text-xs shrink-0 ring-1 ring-border group-hover:ring-primary transition-all overflow-hidden">
            {user?.avatar && !user.avatar.includes('seed=') ? (
              <img src={user.avatar} alt={user.name} className="w-full h-full object-cover" />
            ) : (
              <span>{user?.name?.slice(0, 2).toUpperCase() || 'RB'}</span>
            )}
          </div>
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-foreground truncate group-hover:text-primary transition-colors">
                {user?.name || 'Ronaldo Barreto'}
              </p>
              <p className="text-[10px] text-muted-foreground truncate">
                {user?.email || 'ronaldoconectinove@gmail.com'}
              </p>
            </div>
          )}
        </Link>
      </div>
    </aside>
  )
}
