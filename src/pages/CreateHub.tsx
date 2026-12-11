import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Sparkles,
  Instagram,
  Facebook,
  Linkedin,
  Printer,
  FileText,
  Smartphone,
  Share2,
  ArrowRight,
  Layers,
  Bot,
  PenLine,
  CheckCircle2,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { CreateCampaignModal } from '@/components/campaigns/CreateCampaignModal'
import { CreateAgentDock } from '@/components/create/CreateAgentDock'
import { AiImagePanel } from '@/components/create/AiImagePanel'
import {
  ImagesCardIllustration,
  VideoCardIllustration,
  FlyerCardIllustration,
} from '@/components/create/create-illustrations'

// Custom WhatsApp SVG icon
export function WhatsAppIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M12.031 6.172c-3.181 0-5.767 2.586-5.768 5.766-.001 1.298.38 2.27 1.019 3.287l-.582 2.128 2.182-.573c.978.58 1.911.928 3.145.929 3.178 0 5.767-2.587 5.768-5.766 0-3.18-2.586-5.771-5.764-5.771zm3.392 8.244c-.144.405-.837.774-1.17.824-.299.045-.677.063-1.092-.069-.252-.08-.575-.187-.988-.365-1.739-.751-2.874-2.502-2.961-2.617-.087-.116-.708-.94-.708-1.793s.448-1.273.607-1.446c.159-.173.346-.217.462-.217l.332.007c.106.005.249-.04.39.299.144.347.491 1.2.534 1.287.043.087.072.188.014.303-.058.116-.087.188-.173.289l-.26.303c-.087.087-.179.182-.077.357.101.174.45 1.053 1.107 1.638.846.753 1.558.986 1.777 1.095.219.109.347.094.477-.055.13-.149.558-.65.707-.874.149-.224.298-.187.5-.112.203.075 1.288.607 1.51.718.222.111.37.166.425.26.055.094.055.549-.089.954z" />
    </svg>
  )
}

// Custom TikTok SVG icon
export function TikTokIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.99-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.24 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" />
    </svg>
  )
}

// Custom YouTube SVG icon
export function YouTubeIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
    </svg>
  )
}

const CREATE_STEPS: Array<{ icon: React.ElementType; label: string; detail: string }> = [
  { icon: Bot, label: 'Converse com o agente', detail: 'Ideia, ângulo e copy com IA' },
  { icon: PenLine, label: 'Edite no editor de posts', detail: 'Formato, visual e legenda' },
  { icon: Share2, label: 'Publique e acompanhe', detail: 'Agenda, biblioteca e métricas' },
]

const CREATE_CARDS: Array<{
  id: string
  href: string
  title: string
  cost: string
  description: string
  Illustration: React.ComponentType
  beta?: boolean
  icons: Array<{ key: string; node: React.ReactNode }>
}> = [
  {
    id: 'imagens',
    href: '/app/criar/imagens',
    title: 'Posts de Imagens',
    cost: '10 cr.',
    description: 'Crie posts únicos, carrosséis e stories prontos para publicar nas redes sociais.',
    Illustration: ImagesCardIllustration,
    icons: [
      { key: 'ig', node: <Instagram className="w-4 h-4" /> },
      { key: 'fb', node: <Facebook className="w-4 h-4" /> },
      { key: 'in', node: <Linkedin className="w-4 h-4" /> },
      { key: 'wa', node: <WhatsAppIcon className="w-4 h-4" /> },
    ],
  },
  {
    id: 'videos',
    href: '/app/criar/videos',
    title: 'Posts de Vídeo',
    cost: '15–1.765 cr.',
    description: 'Gere Reels, Shorts e vídeos animados com IA, com cortes, legendas e trilha.',
    Illustration: VideoCardIllustration,
    beta: true,
    icons: [
      { key: 'ig', node: <Instagram className="w-4 h-4" /> },
      { key: 'tt', node: <TikTokIcon className="w-4 h-4" /> },
      { key: 'yt', node: <YouTubeIcon className="w-4 h-4" /> },
      { key: 'fb', node: <Facebook className="w-4 h-4" /> },
    ],
  },
  {
    id: 'flyers',
    href: '/app/criar/flyers',
    title: 'Flyers / Panfletos',
    cost: '10 cr.',
    description:
      'Monte panfletos de promoções, eventos, cardápios e imóveis prontos para imprimir.',
    Illustration: FlyerCardIllustration,
    icons: [
      { key: 'pr', node: <Printer className="w-4 h-4" /> },
      { key: 'ft', node: <FileText className="w-4 h-4" /> },
      { key: 'ls', node: <div className="w-3.5 h-3.5 border border-current rounded-sm" /> },
      { key: 'sm', node: <Smartphone className="w-4 h-4" /> },
    ],
  },
]

// Wordmark MidiaViva.ai (mesmo padrão do Sidebar)
function MidiaVivaMark() {
  return (
    <div className="flex items-center gap-2">
      <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-pink-500 via-purple-600 to-indigo-600 flex items-center justify-center text-white shadow-subtle">
        <span className="font-black text-sm leading-none">M</span>
      </div>
      <div className="flex items-center gap-1 font-bold text-xl tracking-tight">
        <span className="text-foreground">MidiaViva</span>
        <span className="text-[11px] font-extrabold text-primary uppercase bg-primary/10 px-1 py-0.5 rounded leading-none">
          .ai
        </span>
      </div>
    </div>
  )
}

export default function CreateHub() {
  const navigate = useNavigate()
  const [campaignModalOpen, setCampaignModalOpen] = useState(false)
  const [agentDockOpen, setAgentDockOpen] = useState(false)
  const [aiPanelOpen, setAiPanelOpen] = useState(false)

  return (
    <div className="min-h-full flex flex-col max-w-6xl mx-auto px-4 py-4 md:py-8 animate-fade-in">
      {/* Top Header com marca MidiaViva.ai */}
      <div className="flex flex-col items-center gap-3 mb-6 text-center">
        <MidiaVivaMark />
        <h1 className="text-3xl sm:text-4xl md:text-5xl font-black tracking-tight text-foreground">
          O que você quer criar?
        </h1>
        <p className="text-sm sm:text-base text-muted-foreground font-normal">
          Escolha o tipo de conteúdo que deseja gerar com a IA do MidiaViva.ai.
        </p>
      </div>

      {/* Etapas do fluxo de criação */}
      <ol
        className="grid grid-cols-1 sm:grid-cols-3 gap-2 mb-8"
        aria-label="Etapas do fluxo de criação no MidiaViva.ai"
      >
        {CREATE_STEPS.map((step, i) => (
          <li
            key={step.label}
            className="flex items-center gap-3 rounded-2xl border border-border/70 bg-muted/30 px-3.5 py-2.5"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <step.icon className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold text-foreground leading-tight">
                {i + 1}. {step.label}
              </p>
              <p className="text-[11px] text-muted-foreground leading-tight truncate">
                {step.detail}
              </p>
            </div>
          </li>
        ))}
      </ol>

      {/* 3 Main Selection Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
        {CREATE_CARDS.map((card) => (
          <div key={card.id} className="flex flex-col">
            <button
              type="button"
              onClick={() => navigate(card.href)}
              className="text-left group relative bg-white dark:bg-card border border-border/80 hover:border-primary/60 rounded-3xl p-5 shadow-subtle hover:shadow-xl transition-all duration-300 cursor-pointer flex flex-col flex-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              {card.beta && (
                <div className="absolute top-7 right-7 z-10">
                  <Badge className="bg-[#7c3aed] hover:bg-[#6d28d9] text-white text-[10px] font-bold px-2 py-0.5 rounded-md shadow-subtle uppercase tracking-wider flex items-center gap-1">
                    <Sparkles className="w-2.5 h-2.5" /> BETA
                  </Badge>
                </div>
              )}
              <div className="group-hover:scale-[1.02] transition-transform duration-300">
                <card.Illustration />
              </div>
              <div className="flex items-center justify-between gap-2 mt-5">
                <h3 className="text-lg font-bold text-foreground group-hover:text-primary transition-colors">
                  {card.title}
                </h3>
                <span className="text-xs font-semibold text-muted-foreground">{card.cost}</span>
              </div>
              <p className="text-xs sm:text-[13px] text-muted-foreground mt-2 leading-relaxed">
                {card.description}
              </p>
              <div className="flex items-center gap-2.5 mt-4 text-muted-foreground/80">
                {card.icons.map((ic) => (
                  <span key={ic.key} className="hover:text-foreground transition-colors">
                    {ic.node}
                  </span>
                ))}
              </div>
            </button>
            <Link
              to="/app/content/new"
              className="inline-flex items-center justify-center gap-1.5 text-xs text-muted-foreground hover:text-primary font-medium mt-3 transition-colors py-1"
            >
              <Sparkles className="w-3.5 h-3.5 text-primary/70" />
              <span>ou comece do zero no editor MidiaViva.ai</span>
            </Link>
          </div>
        ))}
      </div>

      {/* Banner Inferior: Criar campanha Multi-formato (ATIVO) */}
      <div className="mt-8">
        <button
          type="button"
          onClick={() => setCampaignModalOpen(true)}
          className="w-full text-left bg-gradient-to-r from-purple-600 via-purple-700 to-indigo-700 text-white rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 transition-all duration-300 hover:shadow-xl hover:shadow-purple-500/20 cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 focus-visible:ring-offset-2"
        >
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center text-white shrink-0 shadow-inner group-hover:scale-105 transition-transform">
              <Layers className="w-6 h-6" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="text-base sm:text-lg font-black text-white tracking-tight">
                  Criar Campanha Multi-formato
                </h4>
                <Badge className="bg-white/20 hover:bg-white/25 text-white border-white/30 text-[10px] font-bold px-2 py-0 uppercase tracking-wider">
                  5-em-1 • IA Integrada
                </Badge>
              </div>
              <p className="text-xs sm:text-sm text-purple-100 mt-1 max-w-2xl leading-relaxed">
                Gere reels, story, feed, carrossel e flyer de uma vez só, a partir do mesmo
                briefing.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
            <span className="text-xs font-bold text-white group-hover:translate-x-1 transition-transform flex items-center gap-1.5 bg-white/10 px-4 py-2 rounded-xl backdrop-blur-sm border border-white/20">
              <span>Iniciar agora</span>
              <ArrowRight className="w-4 h-4" />
            </span>
          </div>
        </button>
      </div>

      {/* Criação avançada com agente IA */}
      <div className="mt-6 mb-6">
        <div className="rounded-3xl border border-purple-500/30 bg-purple-50/60 dark:bg-purple-950/20 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-purple-600 text-white flex items-center justify-center shrink-0 shadow-sm">
              <Bot className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="text-base sm:text-lg font-black text-foreground tracking-tight">
                  Criação avançada com agente IA
                </h4>
                <Badge className="bg-purple-600/15 text-purple-700 dark:text-purple-300 border border-purple-500/30 text-[10px] font-bold px-2 py-0 uppercase tracking-wider">
                  MidiaViva.ai
                </Badge>
              </div>
              <p className="text-xs sm:text-sm text-muted-foreground mt-1 max-w-2xl leading-relaxed">
                Converse com o agente sobre ideias, legendas e roteiros — e leve a resposta direto
                para o editor de posts como rascunho.
              </p>
              <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                {[
                  'Ideias de post',
                  'Legendas prontas',
                  'Roteiros de Reels',
                  'Mini calendário editorial',
                ].map((item) => (
                  <li key={item} className="flex items-center gap-1">
                    <CheckCircle2 className="h-3 w-3 text-purple-600" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div className="shrink-0 self-start lg:self-center">
            <Button
              onClick={() => setAgentDockOpen((v) => !v)}
              className="rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs h-10 px-4 gap-2 shadow-sm"
              aria-expanded={agentDockOpen}
              aria-controls="create-agent-dock"
            >
              <Sparkles className="w-4 h-4" />
              {agentDockOpen ? 'Fechar agente' : 'Abrir agente de IA'}
            </Button>
          </div>
        </div>
      </div>

      {/* Dock do agente IA */}
      {agentDockOpen && (
        <div id="create-agent-dock">
          <CreateAgentDock onClose={() => setAgentDockOpen(false)} />
        </div>
      )}

      {/* Gerar imagem com IA (owner mode OpenAI) — painel em aba recolhível */}
      <div className="mt-6 mb-6">
        <details
          className="rounded-3xl border border-border/70 bg-muted/30 p-5 sm:p-6"
          open={aiPanelOpen}
        >
          <summary
            className="flex items-center gap-3 cursor-pointer list-none select-none"
            onClick={(e) => {
              e.preventDefault()
              setAiPanelOpen((v) => !v)
            }}
            aria-expanded={aiPanelOpen}
          >
            <span className="w-10 h-10 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm sm:text-base font-bold text-foreground">
                Gerar imagem com IA
              </span>
              <span className="block text-xs text-muted-foreground mt-0.5">
                Descreva a imagem, escolha um estilo e use direto no post ou baixe.
              </span>
            </span>
            <Button variant="outline" size="sm" className="rounded-xl shrink-0" tabIndex={-1}>
              {aiPanelOpen ? 'Fechar' : 'Abrir'}
            </Button>
          </summary>
          {aiPanelOpen && (
            <div className="mt-5 max-w-2xl">
              <AiImagePanel />
            </div>
          )}
        </details>
      </div>

      {/* Modal Criar Campanha */}
      <CreateCampaignModal open={campaignModalOpen} onOpenChange={setCampaignModalOpen} />

      {/* Bottom Footer inside Hub */}
      <div className="border-t border-border/60 pt-4 mt-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-muted-foreground">
        <div className="flex items-center gap-2 font-medium">
          <span className="font-bold text-foreground">MidiaViva.ai</span>
          <span>·</span>
          <span>Powered by BestContent AI</span>
        </div>
        <div className="flex items-center gap-3">
          <Link
            to="/app/metricas-conteudo"
            className="hover:text-foreground transition-colors font-medium text-purple-700 dark:text-purple-300"
          >
            Ver métricas
          </Link>
          <span>·</span>
          <Link to="/app/feed" className="hover:text-foreground transition-colors">
            Novidades
          </Link>
          <span>·</span>
          <Link to="/app/settings" className="hover:text-foreground transition-colors">
            Termos
          </Link>
          <span>·</span>
          <Link to="/app/settings" className="hover:text-foreground transition-colors">
            Privacidade
          </Link>
        </div>
      </div>
    </div>
  )
}
