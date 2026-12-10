/**
 * Agendamento de publicação criado no editor (coleção publication_schedules,
 * migration 0207). O cron cron_publication_schedules.js publica no horário
 * (marca published_at, status published) e nunca repete. Serviço client-side.
 */
import pb from '@/lib/pocketbase/client'

export interface PublicationSchedule {
  id: string
  user: string
  post?: string
  network?: string
  caption?: string
  media_url?: string
  scheduled_at: string
  status: 'scheduled' | 'published' | 'failed'
  published_at?: string
  error?: string
  external_id?: string
  created?: string
}

/**
 * Cria o agendamento. `when` vem do input datetime-local ("YYYY-MM-DDTHH:mm")
 * — convertido para Date local e gravado como ISO UTC.
 */
export async function createPublicationSchedule(input: {
  when: string
  post?: string
  network?: string
  caption?: string
  mediaUrl?: string
}): Promise<PublicationSchedule> {
  if (!pb.authStore.record?.id) throw new Error('Faça login para agendar a publicação.')
  if (!input.when) throw new Error('Escolha a data e hora da publicação.')
  const whenDate = new Date(input.when)
  if (isNaN(whenDate.getTime())) throw new Error('Data e hora de publicação inválidas.')
  if (whenDate.getTime() <= Date.now()) {
    throw new Error('Escolha uma data/hora futura para a publicação.')
  }

  const rec = await pb.collection('publication_schedules').create({
    user: pb.authStore.record.id,
    post: input.post || '',
    network: input.network || '',
    caption: input.caption || '',
    media_url: input.mediaUrl || '',
    scheduled_at: whenDate.toISOString(),
    status: 'scheduled',
  })
  return rec as unknown as PublicationSchedule
}

/** Lista os agendamentos do usuário logado (mais próximos primeiro). */
export async function listMyPublicationSchedules(limit = 30): Promise<PublicationSchedule[]> {
  if (!pb.authStore.record?.id) return []
  try {
    const recs = await pb
      .collection('publication_schedules')
      .getList<PublicationSchedule>(1, limit, {
        filter: pb.filter('user = {:user}', { user: pb.authStore.record.id }),
        sort: 'scheduled_at',
      })
    return recs.items
  } catch (err) {
    console.warn('[publication-schedules] falha ao listar', err)
    return []
  }
}

/** Remove um agendamento (só do dono — regra da coleção). */
export async function deletePublicationSchedule(id: string): Promise<void> {
  await pb.collection('publication_schedules').delete(id)
}
