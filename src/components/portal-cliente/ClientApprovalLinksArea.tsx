import { useState, useEffect, useMemo, type FormEvent } from 'react'
import { Search, Plus, Star, Crown, Sparkles, ExternalLink, Copy, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import { toast } from '@/hooks/use-toast'
import { useSocial } from '@/context/SocialContext'
import {
  DICAS_MAX,
  LINKS_STORAGE_KEY,
  loadStoredLinks,
  slugifyCalendarTitle,
  type ClientCalendarLink,
  type LinksView,
} from './links-data'

const VIEWS: { id: LinksView; label: string }[] = [
  { id: 'foco', label: 'Foco' },
  { id: 'grid', label: 'Grid' },
  { id: 'lista', label: 'Lista' },
  { id: 'rascunhos', label: 'Rascunhos' },
  { id: 'arquivados', label: 'Arquivados' },
]

/**
 * Área "Links de aprovação" do Portal do Cliente: visualizações Foco/Grid/Lista/Rascunhos/
 * Arquivados, criação e compartilhamento de links de calendário (integração com a página
 * pública /review/:slug via localStorage) e modais de busca/filtro/feedback.
 */
export function ClientApprovalLinksArea({ onOpenOnboarding }: { onOpenOnboarding: () => void }) {
  const { brands } = useSocial()
  const [view, setView] = useState<LinksView>('foco')
  const [currentTipIndex, setCurrentTipIndex] = useState(5) // Inicia na dica "Preview no celular..."
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [newLinkOpen, setNewLinkOpen] = useState(false)

  // Form de novo link
  const [calendarTitle, setCalendarTitle] = useState('')
  const [selectedBrand, setSelectedBrand] = useState('')
  const [clientName, setClientName] = useState('')
  const [requirePassword, setRequirePassword] = useState(false)
  const [password, setPassword] = useState('')
  const [createdLinks, setCreatedLinks] = useState<ClientCalendarLink[]>(loadStoredLinks)

  // Sincroniza com a página pública /review/:slug (ClientApprovalPage lê a mesma chave)
  useEffect(() => {
    localStorage.setItem(LINKS_STORAGE_KEY, JSON.stringify(createdLinks))
  }, [createdLinks])

  // Rotação automática das dicas MAX a cada 6 segundos
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTipIndex((prev) => (prev + 1) % DICAS_MAX.length)
    }, 6000)
    return () => clearInterval(timer)
  }, [])

  const handleCreateLink = (e: FormEvent) => {
    e.preventDefault()
    if (!calendarTitle.trim()) {
      toast({
        title: 'Nome obrigatório',
        description: 'Dê um nome para o link do calendário.',
        variant: 'destructive',
      })
      return
    }

    const bMatch = brands.find((b: { id: string; name: string }) => b.id === selectedBrand)

    const newLink: ClientCalendarLink = {
      id: `link-${Date.now()}`,
      title: calendarTitle,
      clientName: clientName || (bMatch ? bMatch.name : 'Cliente VIP'),
      brandId: selectedBrand || undefined,
      brandName: bMatch ? bMatch.name : 'Geral',
      slug: slugifyCalendarTitle(calendarTitle),
      postsCount: 6,
      status: 'active',
      createdAt: 'Agora',
      passwordProtected: requirePassword,
      approvalRate: '0%',
      lastActivity: 'Criado agora',
    }

    setCreatedLinks((prev) => [newLink, ...prev])
    toast({
      title: 'Link de aprovação criado!',
      description: 'Copie e compartilhe com seu cliente para revisão.',
    })

    setCalendarTitle('')
    setClientName('')
    setPassword('')
    setRequirePassword(false)
    setNewLinkOpen(false)
  }

  const handleCopyLink = (slug: string) => {
    const fullUrl = `${window.location.origin}/review/${slug}`
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(fullUrl).catch(() => {})
    }
    toast({
      title: 'Link copiado!',
      description: fullUrl,
    })
  }

  const handleOpenLink = (slug: string) => {
    window.open(`/review/${slug}`, '_blank', 'noopener,noreferrer')
  }

  const handleDeleteLink = (id: string) => {
    setCreatedLinks((prev) => prev.filter((item) => item.id !== id))
    toast({
      title: 'Link removido',
      description: 'O link do calendário foi excluído do portal.',
    })
  }

  // Links da visualização ativa + busca
  const filteredLinks = useMemo(() => {
    return createdLinks.filter((item) => {
      if (view === 'foco' && item.status !== 'active') return false
      if (view === 'rascunhos' && item.status !== 'draft') return false
      if (view === 'arquivados' && item.status !== 'archived') return false

      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase()
        const matchTitle = item.title.toLowerCase().includes(q)
        const matchClient = item.clientName.toLowerCase().includes(q)
        const matchBrand = (item.brandName || '').toLowerCase().includes(q)
        if (!matchTitle && !matchClient && !matchBrand) return false
      }

      return true
    })
  }, [createdLinks, view, searchTerm])

  // Estatísticas do mês
  const totalCalendars = createdLinks.length
  const uniqueClients = new Set(createdLinks.map((l) => l.clientName)).size

  return (
    <div className="space-y-5">
      {/* Barra de visualizações + ações */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Visualizações dos links de aprovação"
          className="flex items-center gap-1 p-1 rounded-xl bg-muted/60 border border-border/60 w-fit max-w-full overflow-x-auto scrollbar-none"
        >
          {VIEWS.map((v) => {
            const isActive = view === v.id
            const count =
              v.id === 'foco'
                ? createdLinks.filter((l) => l.status === 'active').length
                : v.id === 'rascunhos'
                  ? createdLinks.filter((l) => l.status === 'draft').length
                  : v.id === 'arquivados'
                    ? createdLinks.filter((l) => l.status === 'archived').length
                    : undefined
            return (
              <button
                key={v.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setView(v.id)}
                className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-background text-foreground font-bold shadow-sm border border-border/80'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {v.label}
                {typeof count === 'number' && (
                  <span className={isActive ? 'text-primary' : 'text-muted-foreground/70'}>
                    {count}
                  </span>
                )}
              </button>
            )
          })}
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={() => setSearchOpen(true)}
            className="rounded-xl border-border bg-card hover:bg-muted text-xs sm:text-sm font-medium h-9 px-3 gap-2"
          >
            <Search className="w-4 h-4 text-muted-foreground" />
            <span>{searchTerm ? `"${searchTerm}"` : 'Buscar'}</span>
          </Button>
          <Button
            onClick={() => setNewLinkOpen(true)}
            className="rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-purple-600 dark:hover:bg-purple-700 text-white font-semibold text-xs sm:text-sm h-9 px-3.5 gap-2"
          >
            <Plus className="w-4 h-4" />
            <span>Novo Link</span>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* COLUNA ESQUERDA */}
        <div className="lg:col-span-2 space-y-6">
          {filteredLinks.length === 0 ? (
            <Card className="rounded-3xl border border-border/80 bg-card shadow-xs">
              <CardContent className="py-16 text-center space-y-3">
                <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mx-auto text-muted-foreground">
                  <Star className="w-6 h-6 opacity-40" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm text-foreground font-bold">
                    Nenhum calendário encontrado nesta visualização.
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Crie um novo link para começar a coletar aprovações com seu cliente.
                  </p>
                </div>
                <Button
                  size="sm"
                  onClick={() => setNewLinkOpen(true)}
                  className="bg-primary text-white rounded-xl text-xs gap-1.5 mt-2"
                >
                  <Plus className="w-3.5 h-3.5" /> Criar Primeiro Link
                </Button>
              </CardContent>
            </Card>
          ) : view === 'grid' ? (
            /* Visualização Grid */
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {filteredLinks.map((link) => (
                <Card
                  key={link.id}
                  className="rounded-3xl border border-border/80 bg-card p-5 shadow-xs hover:shadow-md transition-all flex flex-col justify-between group"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="w-9 h-9 rounded-xl bg-purple-500/10 text-primary flex items-center justify-center font-bold text-xs ring-1 ring-purple-500/20">
                        {link.brandName ? link.brandName[0]?.toUpperCase() : 'C'}
                      </div>
                      <Badge variant="outline" className="text-[10px] font-medium bg-muted/60">
                        {link.clientName}
                      </Badge>
                    </div>

                    <div>
                      <h4 className="font-bold text-sm text-foreground group-hover:text-primary transition-colors line-clamp-1">
                        {link.title}
                      </h4>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {link.postsCount} posts · {link.lastActivity || link.createdAt}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 text-xs">
                      {link.passwordProtected ? (
                        <span className="flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full font-medium">
                          <ShieldCheck className="w-3 h-3" /> Protegido com senha
                        </span>
                      ) : (
                        <span className="text-[11px] text-muted-foreground">Link aberto</span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-4 mt-4 border-t border-border/60">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleCopyLink(link.slug)}
                      className="h-8 text-xs gap-1.5 rounded-xl"
                    >
                      <Copy className="w-3 h-3" /> Copiar
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleOpenLink(link.slug)}
                      className="h-8 text-xs gap-1 text-primary hover:text-primary rounded-xl"
                    >
                      <span>Abrir</span>
                      <ExternalLink className="w-3 h-3" />
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          ) : (
            /* Visualização Lista / Foco / Rascunhos */
            <div className="space-y-3">
              {filteredLinks.map((link) => (
                <Card
                  key={link.id}
                  className="rounded-2xl border border-border/80 bg-card p-4 shadow-xs hover:shadow-md transition-shadow group"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start sm:items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-purple-500/10 text-primary flex items-center justify-center font-bold text-sm ring-1 ring-purple-500/20 shrink-0">
                        {link.brandName ? link.brandName[0]?.toUpperCase() : 'C'}
                      </div>
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="font-bold text-sm text-foreground group-hover:text-primary transition-colors">
                            {link.title}
                          </h4>
                          <Badge variant="outline" className="text-[10px] bg-muted/40 font-medium">
                            {link.clientName}
                          </Badge>
                          {link.passwordProtected && (
                            <span className="text-[10px] text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded font-medium flex items-center gap-0.5">
                              <ShieldCheck className="w-2.5 h-2.5" /> Senha
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {link.postsCount} posts inclusos · Criado {link.createdAt} · Status:{' '}
                          <span className="capitalize font-medium text-foreground">
                            {link.status === 'active' ? 'Ativo' : link.status}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-auto">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleCopyLink(link.slug)}
                        className="h-8 text-xs gap-1.5 rounded-xl"
                      >
                        <Copy className="w-3 h-3" /> Copiar Link
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleOpenLink(link.slug)}
                        className="h-8 text-xs gap-1.5 rounded-xl hover:bg-muted"
                      >
                        <ExternalLink className="w-3 h-3" /> Ver
                      </Button>
                      <button
                        type="button"
                        onClick={() => handleDeleteLink(link.id)}
                        className="text-muted-foreground hover:text-rose-500 transition-colors p-1 text-xs"
                        aria-label={`Remover link ${link.title}`}
                        title="Remover link"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}

          {/* Atalhos rápidos */}
          <div className="space-y-3 pt-2">
            <h2 className="text-sm font-bold text-foreground">Atalhos</h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              <button
                type="button"
                onClick={() => setNewLinkOpen(true)}
                className="w-full h-[170px] rounded-3xl bg-card border border-border/80 p-5 shadow-xs hover:shadow-md hover:border-primary/40 transition-all group flex flex-col items-center justify-center text-center"
              >
                <div className="w-12 h-12 rounded-full bg-muted/70 group-hover:bg-primary/10 text-muted-foreground group-hover:text-primary flex items-center justify-center transition-colors mb-3">
                  <Plus className="w-6 h-6 stroke-[2]" />
                </div>

                <h3 className="font-bold text-sm text-foreground group-hover:text-primary transition-colors">
                  Novo Link
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">Compartilhar calendário</p>
              </button>

              <button
                type="button"
                onClick={onOpenOnboarding}
                className="w-full h-[170px] rounded-3xl bg-purple-500/5 border border-purple-300/40 dark:border-purple-800/40 p-5 shadow-xs hover:shadow-md hover:border-purple-500/60 transition-all group flex flex-col items-center justify-center text-center"
              >
                <div className="w-12 h-12 rounded-full bg-purple-100 dark:bg-purple-950 text-purple-600 dark:text-purple-400 flex items-center justify-center transition-colors mb-3 group-hover:scale-105">
                  <Sparkles className="w-6 h-6 stroke-[2]" />
                </div>

                <h3 className="font-bold text-sm text-foreground group-hover:text-purple-600 dark:group-hover:text-purple-400 transition-colors">
                  Vamos agilizar!
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">Configurar marca com IA</p>
              </button>
            </div>
          </div>
        </div>

        {/* COLUNA DIREITA */}
        <div className="space-y-5">
          {/* Stats do mês */}
          <Card className="rounded-3xl border border-border/80 bg-card p-5 sm:p-6 shadow-xs">
            <h3 className="text-xs font-bold tracking-wider text-muted-foreground uppercase mb-4 sm:mb-5">
              STATS DO MÊS
            </h3>

            <div className="grid grid-cols-2 gap-4 sm:gap-6">
              <div className="space-y-0.5">
                <p className="text-2xl sm:text-3xl font-black text-foreground">{totalCalendars}</p>
                <p className="text-xs text-muted-foreground font-medium">Calendários</p>
              </div>
              <div className="space-y-0.5">
                <p className="text-2xl sm:text-3xl font-black text-foreground">85%</p>
                <p className="text-xs text-muted-foreground font-medium">Taxa de aprov.</p>
              </div>
              <div className="space-y-0.5">
                <p className="text-2xl sm:text-3xl font-black text-foreground">4h</p>
                <p className="text-xs text-muted-foreground font-medium">Resposta média</p>
              </div>
              <div className="space-y-0.5">
                <p className="text-2xl sm:text-3xl font-black text-foreground">{uniqueClients}</p>
                <p className="text-xs text-muted-foreground font-medium">Clientes ativos</p>
              </div>
            </div>
          </Card>

          {/* Clientes */}
          <Card className="rounded-3xl border border-border/80 bg-card p-6 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-foreground">Clientes</h3>
              <Badge variant="outline" className="text-[10px] font-semibold">
                {uniqueClients} {uniqueClients === 1 ? 'cliente' : 'clientes'}
              </Badge>
            </div>

            {createdLinks.length === 0 ? (
              <p className="text-xs text-muted-foreground">Nenhum cliente ainda.</p>
            ) : (
              <div className="space-y-2.5">
                {Array.from(new Set(createdLinks.map((l) => l.clientName))).map((cName) => (
                  <div
                    key={cName}
                    className="flex items-center justify-between p-2 rounded-xl bg-muted/40 hover:bg-muted/70 transition-colors text-xs font-medium"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-6 h-6 rounded-md bg-purple-500/20 text-purple-700 dark:text-purple-300 flex items-center justify-center font-bold text-[11px] shrink-0">
                        {cName[0]?.toUpperCase()}
                      </div>
                      <span className="truncate text-foreground font-semibold">{cName}</span>
                    </div>
                    <span className="text-[10px] text-muted-foreground">
                      {createdLinks.filter((l) => l.clientName === cName).length} links
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Dica MAX */}
          <div className="rounded-3xl bg-slate-900 text-white p-6 shadow-md relative flex flex-col justify-between min-h-[190px]">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-bold text-purple-400 uppercase tracking-wider mb-3">
                <span>+</span>
                <span>DICA MAX</span>
              </div>

              <p className="text-sm font-medium leading-relaxed text-slate-100 pr-2">
                {DICAS_MAX[currentTipIndex]}
              </p>
            </div>

            <div className="flex items-center gap-1.5 pt-6">
              {DICAS_MAX.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setCurrentTipIndex(idx)}
                  className={`h-1.5 rounded-full transition-all duration-300 motion-safe:animate-in ${
                    idx === currentTipIndex
                      ? 'w-5 bg-purple-400'
                      : 'w-1.5 bg-slate-600 hover:bg-slate-400'
                  }`}
                  aria-label={`Mostrar dica ${idx + 1}`}
                />
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* MODAL: NOVO LINK DO CALENDÁRIO */}
      <Dialog open={newLinkOpen} onOpenChange={setNewLinkOpen}>
        <DialogContent className="sm:max-w-md rounded-3xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Crown className="w-4 h-4 text-primary" />
              Novo Link de Aprovação do Cliente
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleCreateLink} className="space-y-4 py-2">
            <div>
              <label
                htmlFor="calendar-title"
                className="text-xs font-semibold text-foreground block mb-1"
              >
                Título do Calendário / Campanha *
              </label>
              <Input
                id="calendar-title"
                placeholder="Ex: Calendário Setembro 2026 - Lançamento"
                value={calendarTitle}
                onChange={(e) => setCalendarTitle(e.target.value)}
                className="text-xs rounded-xl"
                required
              />
            </div>

            <div>
              <label
                htmlFor="client-name"
                className="text-xs font-semibold text-foreground block mb-1"
              >
                Nome do Cliente
              </label>
              <Input
                id="client-name"
                placeholder="Ex: Conectinove / MidiaViva.ai"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                className="text-xs rounded-xl"
                autoComplete="off"
              />
            </div>

            <div>
              <label
                htmlFor="brand-select"
                className="text-xs font-semibold text-foreground block mb-1"
              >
                Marca Vinculada
              </label>
              <select
                id="brand-select"
                value={selectedBrand}
                onChange={(e) => setSelectedBrand(e.target.value)}
                className="w-full text-xs rounded-xl border border-input bg-background px-3 py-2.5 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
              >
                <option value="">Todas as marcas ou Geral</option>
                {brands.map((b: { id: string; name: string }) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="pt-2 border-t border-border">
              <label className="flex items-center gap-2 cursor-pointer text-xs font-medium">
                <input
                  aria-label="Proteger link com senha de acesso"
                  type="checkbox"
                  checked={requirePassword}
                  onChange={(e) => setRequirePassword(e.target.checked)}
                  className="rounded text-primary focus-visible:ring-2 focus-visible:ring-primary"
                />
                <span>Proteger link com senha de acesso</span>
              </label>

              {requirePassword && (
                <div className="mt-2">
                  <label
                    htmlFor="link-password"
                    className="text-xs font-semibold text-foreground block mb-1"
                  >
                    Senha de acesso
                  </label>
                  <Input
                    id="link-password"
                    type="password"
                    autoComplete="new-password"
                    aria-label="Senha de acesso do link"
                    placeholder="Digite uma senha simples para o cliente"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="text-xs rounded-xl"
                  />
                </div>
              )}
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setNewLinkOpen(false)}
                className="rounded-xl"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                size="sm"
                className="bg-primary text-white hover:bg-primary/90 rounded-xl"
              >
                Gerar Link
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL: BUSCAR */}
      <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
        <DialogContent className="sm:max-w-md rounded-3xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">
              Buscar Calendários de Clientes
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <Input
              aria-label="Buscar calendários por cliente, campanha ou marca"
              placeholder="Digite o nome do cliente, campanha ou marca..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="text-xs rounded-xl"
              autoFocus
            />
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{filteredLinks.length} resultados encontrados</span>
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="text-primary hover:underline text-xs"
                >
                  Limpar busca
                </button>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
