import { pb } from '@/lib/pocketbase/client'

/**
 * Métricas do dashboard admin do MidiaViva (v0.0.403).
 * Consome a rota GET /backend/v1/admin/metrics (hook
 * pocketbase/hooks/admin_dashboard_metrics.js — somente admin): agregados do
 * banco local (usuários, receita, assinaturas, MRR, churn). Nenhum dado
 * pessoal sai da rota — só contagens e somas.
 */

export type AdminDashboardMetrics = {
  users: {
    total: number
    newInPeriod: number
    prevPeriod: number
    periodDays: number
    payingCustomers: number
  }
  revenue: {
    total: number
    thisMonth: number
    prevMonth: number
    avgTicket: number
  }
  payments: {
    paid: number
    pending: number
    overdue: number
    failed: number
    cancelled: number
    refunded: number
    failureRate: number
  }
  subscriptions: {
    active: number
    cancelled: number
    churnRate: number
  }
  mrr: {
    total: number
    byPlan: Record<string, number>
  }
}

export async function getAdminDashboardMetrics(days = 30): Promise<AdminDashboardMetrics> {
  const res = await pb.send<AdminDashboardMetrics>(
    `/backend/v1/admin/metrics?days=${encodeURIComponent(String(days))}`,
    { method: 'GET' },
  )
  return res
}
