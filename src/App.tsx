import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from '@/components/ui/toaster'
import { Toaster as Sonner } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { AuthProvider } from '@/context/AuthContext'
import { SocialProvider } from '@/context/SocialContext'
import { CustomizationProvider } from '@/context/CustomizationContext'

import Layout from './components/Layout'
import Index from './pages/Index'
import LandingPage from './pages/LandingPage'
import NotFound from './pages/NotFound'

import Feed from './pages/Feed'
import Brands from './pages/Brands'
import BrandDetail from './pages/BrandDetail'
import CreatePost from './pages/CreatePost'
import PostEditor from './pages/PostEditor'
import GuidedCreator from './pages/GuidedCreator'
import CreateHub from './pages/CreateHub'
import ImageCreator from './pages/ImageCreator'
import FlyerCreator from './pages/FlyerCreator'
import CalendarPage from './pages/CalendarPage'
import Library from './pages/Library'
import AiMediaStudioPage from './pages/AiMediaStudioPage'
import Discover from './pages/Discover'
import Dashboard from './pages/Dashboard'
import VisaoGeral from './pages/VisaoGeral'
import ClientPortal from './pages/ClientPortal'
import Settings from './pages/Settings'
import Subscription from './pages/Subscription'
import ReferralPage from './pages/ReferralPage'
import Analytics from './pages/Analytics'
import TemplatesPage from './pages/TemplatesPage'
import { BrandKitPage } from './pages/BrandKitPage'
import { LabsPage } from './pages/LabsPage'
import LandingPagesBuilder from './pages/LandingPagesBuilder'
import LandingPublicPage from './pages/LandingPublicPage'
import CrmPage from './pages/CrmPage'
import CommunityDashboard from './pages/community/CommunityDashboard'
import TopicDetail from './pages/community/TopicDetail'
import { SeoTools } from './pages/SeoTools'
import { AdsPage } from './pages/AdsPage'
import PerformanceDashboard from './pages/PerformanceDashboard'
import SocialHubPage from './pages/SocialHubPage'
import { CampaignsDashboard } from './pages/CampaignsDashboard'
import CampaignPerformancePage from './pages/CampaignPerformancePage'
import StudentsPage from './pages/StudentsPage'
import SalesFunnelPage from './pages/SalesFunnelPage'
import DatabasePage from './pages/DatabasePage'

import Onboarding from './pages/Onboarding'
import BrandWizard from './components/brands/BrandWizard'
import Login from './pages/auth/Login'
import Register from './pages/auth/Register'
import ForgotPassword from './pages/auth/ForgotPassword'
import ClientApprovalPage from './pages/ClientApprovalPage'
import ImportPresetPage from './pages/ImportPresetPage'
import BrandPortalPage from './pages/BrandPortalPage'
import OrgInviteAcceptPage from './pages/OrgInviteAcceptPage'
import { AdminUsersPage } from './pages/admin/AdminUsersPage'
import PaymentHistoryPage from './pages/PaymentHistoryPage'
import SubscriptionDetailsPage from './pages/SubscriptionDetailsPage'
import InvoicesPage from './pages/InvoicesPage'
import { AdminPaymentsPage } from './pages/admin/AdminPaymentsPage'
import AdminDashboardPage from './pages/admin/AdminDashboardPage'
import { AdminPlansPage } from './pages/admin/AdminPlansPage'
import AdminSubscriberDetailPage from './pages/admin/AdminSubscriberDetailPage'
import PlanComparisonPage from './pages/PlanComparisonPage'
import AdminRoute from './components/navigation/AdminRoute'
import MasterModulePage from './components/master/MasterModulePage'
import CoursesCatalogPage from './pages/CoursesCatalogPage'
import CourseDetailPage from './pages/CourseDetailPage'
import CourseSalesPage from './pages/CourseSalesPage'
import StudentProfilePage from './pages/StudentProfilePage'
import CertificateVerifyPage from './pages/CertificateVerifyPage'
import MyCoursesPage from './pages/MyCoursesPage'
import NotificationsPage from './pages/NotificationsPage'
import ContentMetricsPage from './pages/ContentMetricsPage'

// QueryClient único na raiz: painéis que usam react-query (ex. painel de
// membros/permissões da organização) são montados em rotas distintas
// (/app/calendar, /app/settings) e exigem o provider na árvore inteira.
const queryClient = new QueryClient()

const App = () => (
  <QueryClientProvider client={queryClient}>
    <BrowserRouter>
      <AuthProvider>
        <CustomizationProvider>
          <SocialProvider>
            <TooltipProvider>
              <Toaster />
              <Sonner />
              <Routes>
                {/* Public routes — no auth required */}
                <Route path="/landing" element={<LandingPage />} />
                <Route path="/waitlist" element={<LandingPage />} />
                <Route path="/review/:slug" element={<ClientApprovalPage />} />
                {/* Link externo de preset (pedido 2): página pública de importação */}
                <Route path="/importar-preset" element={<ImportPresetPage />} />
                {/* Portal público de marca: servido FORA do layout autenticado */}
                <Route path="/portal/:token" element={<BrandPortalPage />} />
                {/* Landing pública de alta conversão (link copiado no builder) */}
                <Route path="/portal/pages/:pageId" element={<LandingPublicPage />} />
                {/* Aceite público de convite de organização (fora do layout autenticado) */}
                <Route path="/convite/:token" element={<OrgInviteAcceptPage />} />
                {/* Verificação PÚBLICA de certificados (sem login; código opcional na URL) */}
                <Route path="/verificar-certificado" element={<CertificateVerifyPage />} />
                <Route path="/verificar-certificado/:codigo" element={<CertificateVerifyPage />} />

                {/* Onboarding / Assistente de Marca independente e imersivo */}
                <Route path="/app/onboarding" element={<Onboarding />} />
                <Route path="/app/brand-wizard" element={<Onboarding />} />
                <Route path="/app/wizard-marca" element={<Onboarding />} />
                {/* Wizard de marca (v2): /new = criação com formulário vazio, /:id = edição */}
                <Route path="/app/brand-wizard/new" element={<BrandWizard />} />
                <Route path="/app/brand-wizard/:id" element={<BrandWizard />} />

                {/* Authenticated routes inside Layout */}
                <Route element={<Layout />}>
                  <Route path="/" element={<Index />} />
                  <Route path="/app" element={<Navigate to="/app/explorar" replace />} />
                  <Route path="/app/feed" element={<Feed />} />
                  <Route
                    path="/app/feed-comunidade"
                    element={<Navigate to="/app/feed" replace />}
                  />
                  <Route path="/app/visao-geral" element={<VisaoGeral />} />
                  <Route path="/app/portal-cliente" element={<ClientPortal />} />
                  <Route path="/app/criar" element={<CreateHub />} />
                  <Route path="/app/criar/imagens" element={<ImageCreator />} />
                  <Route path="/app/criar/flyers" element={<FlyerCreator />} />
                  <Route path="/app/criar/videos" element={<GuidedCreator />} />
                  <Route
                    path="/app/image-creator"
                    element={<Navigate to="/app/criar/imagens" replace />}
                  />
                  <Route path="/app/guided" element={<Navigate to="/app/criar/videos" replace />} />
                  <Route path="/app/brands" element={<Brands />} />
                  <Route path="/app/brands/:id" element={<BrandDetail />} />
                  <Route path="/app/library" element={<Library />} />
                  <Route path="/app/studio" element={<AiMediaStudioPage />} />
                  <Route path="/app/ai-studio" element={<Navigate to="/app/studio" replace />} />
                  <Route path="/app/media-studio" element={<Navigate to="/app/studio" replace />} />
                  <Route path="/app/content/new" element={<CreatePost />} />
                  <Route path="/app/editor/:postId" element={<PostEditor />} />
                  <Route path="/app/calendar" element={<CalendarPage />} />
                  <Route path="/app/community" element={<CommunityDashboard />} />
                  <Route path="/app/community/topic/:id" element={<TopicDetail />} />
                  <Route path="/app/dashboard" element={<Dashboard />} />
                  {/* Métricas de conteúdo (v0.0.449): visão do usuário logado */}
                  <Route path="/app/metricas-conteudo" element={<ContentMetricsPage />} />
                  <Route path="/app/social-hub" element={<SocialHubPage />} />
                  <Route path="/app/hub-social" element={<SocialHubPage />} />
                  <Route path="/app/campaigns" element={<CampaignPerformancePage />} />
                  <Route path="/app/campaigns-dashboard" element={<CampaignsDashboard />} />
                  <Route path="/app/dash-campanhas" element={<CampaignsDashboard />} />
                  <Route path="/app/performance" element={<PerformanceDashboard />} />
                  <Route path="/app/dashboard-performance" element={<PerformanceDashboard />} />
                  <Route path="/app/funnel" element={<SalesFunnelPage />} />
                  <Route path="/app/funil" element={<SalesFunnelPage />} />
                  <Route path="/app/crm" element={<CrmPage />} />
                  <Route path="/crm" element={<Navigate to="/app/crm" replace />} />
                  <Route path="/app/metricas" element={<Analytics />} />
                  <Route path="/metricas" element={<Navigate to="/app/analytics" replace />} />
                  <Route path="/app/data" element={<DatabasePage />} />
                  <Route path="/app/banco-de-dados" element={<DatabasePage />} />
                  <Route path="/app/students" element={<StudentsPage />} />
                  <Route path="/app/alunos" element={<StudentsPage />} />
                  <Route path="/app/analytics" element={<Analytics />} />
                  <Route path="/app/templates" element={<TemplatesPage />} />
                  <Route path="/app/brand-kit" element={<BrandKitPage />} />
                  <Route path="/app/labs" element={<LabsPage />} />
                  <Route path="/app/seo" element={<SeoTools />} />
                  <Route path="/app/ads" element={<AdsPage />} />
                  <Route path="/app/anuncios" element={<AdsPage />} />
                  <Route path="/app/pages" element={<LandingPagesBuilder />} />
                  <Route path="/app/discover" element={<Discover />} />
                  <Route path="/app/explorar" element={<Discover />} />
                  <Route path="/app/inspiracao" element={<Discover />} />
                  {/* Catálogo público de cursos + detalhe (busca avançada) */}
                  <Route path="/app/cursos" element={<CoursesCatalogPage />} />
                  {/* Página de VENDA do curso (inscrição gratuita, sem pagamento) */}
                  <Route path="/app/cursos/:slug/venda" element={<CourseSalesPage />} />
                  <Route path="/app/cursos/:slug" element={<CourseDetailPage />} />
                  {/* Perfil do aluno: cursos, % de progresso e certificados */}
                  <Route path="/app/meu-perfil" element={<StudentProfilePage />} />
                  {/* Dashboard do aluno: matrículas, progresso e certificados */}
                  <Route path="/app/meus-cursos" element={<MyCoursesPage />} />
                  {/* Página NATIVA de um módulo criado com conteúdo (embed/html/json) */}
                  <Route path="/app/module/:key" element={<MasterModulePage />} />
                  <Route path="/app/settings" element={<Settings />} />
                  <Route path="/app/indicar" element={<ReferralPage />} />
                  <Route path="/app/subscription" element={<Subscription />} />
                  <Route path="/app/assinatura" element={<Subscription />} />
                  {/* Dashboard admin — métricas do portal (só admin) */}
                  <Route
                    path="/app/admin"
                    element={
                      <AdminRoute>
                        <AdminDashboardPage />
                      </AdminRoute>
                    }
                  />
                  <Route
                    path="/app/admin/users"
                    element={
                      <AdminRoute>
                        <AdminUsersPage />
                      </AdminRoute>
                    }
                  />
                  {/* Página de notificações do usuário logado (sino do header → "ver todas") */}
                  <Route path="/app/notificacoes" element={<NotificationsPage />} />
                  {/* Histórico de pagamentos do usuário logado */}
                  <Route path="/app/pagamentos" element={<PaymentHistoryPage />} />
                  {/* Detalhes da assinatura do usuário logado */}
                  <Route path="/app/assinatura-detalhes" element={<SubscriptionDetailsPage />} />
                  {/* Faturas do usuário logado (abre fatura PDF/link por cobrança) */}
                  <Route path="/app/faturas" element={<InvoicesPage />} />
                  {/* Dashboard admin de pagamentos (visão consolidada) */}
                  <Route
                    path="/app/admin/pagamentos"
                    element={
                      <AdminRoute>
                        <AdminPaymentsPage />
                      </AdminRoute>
                    }
                  />
                  {/* Gestão de planos (CRUD asaas_plans — só admin) */}
                  <Route
                    path="/app/admin/planos"
                    element={
                      <AdminRoute>
                        <AdminPlansPage />
                      </AdminRoute>
                    }
                  />
                  {/* Comparação de planos lado a lado (pacote 2, parte 2) */}
                  <Route path="/app/planos-comparacao" element={<PlanComparisonPage />} />
                  {/* Detalhes do assinante (só admin) */}
                  <Route
                    path="/app/admin/assinantes/:userId"
                    element={
                      <AdminRoute>
                        <AdminSubscriberDetailPage />
                      </AdminRoute>
                    }
                  />
                </Route>

                {/* Public Auth routes */}
                <Route path="/login" element={<Login />} />
                <Route path="/signup" element={<Register />} />
                <Route path="/forgot-password" element={<ForgotPassword />} />

                {/* Fallback */}
                <Route path="*" element={<NotFound />} />
              </Routes>
            </TooltipProvider>
          </SocialProvider>
        </CustomizationProvider>
      </AuthProvider>
    </BrowserRouter>
  </QueryClientProvider>
)

export default App
