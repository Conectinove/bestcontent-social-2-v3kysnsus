// Migration 0207 — cron do agendamento de publicações (a cada 5 minutos).
// Segue o padrão de cron_process_scheduled_posts.js: filtro string literal,
// findRecordsByFilter com limit, sem $app.db() nem leitura integral de coleção.
// PocketBase JSVM: nada de declarações de topo usadas dentro do callback —
// lógica INLINE, sem for...of sobre Map.
cronAdd('publication_schedules_process', '*/5 * * * *', () => {
  const nowIso = new Date().toISOString().replace('T', ' ').slice(0, 22) + 'Z'
  const due = $app.findRecordsByFilter(
    'publication_schedules',
    "status = 'scheduled' && scheduled_at <= {:now}",
    'scheduled_at',
    25,
    0,
    { now: nowIso },
  )

  for (let i = 0; i < due.length; i++) {
    const sch = due[i]
    try {
      const rec = $app.findRecordById('publication_schedules', sch.id)
      // Nunca repetir: reconfirma o status no registro fresco antes de agir.
      if (rec.getString('status') !== 'scheduled') continue

      rec.set('status', 'published')
      rec.set('published_at', new Date().toISOString().replace('T', ' ').slice(0, 22) + 'Z')
      $app.save(rec)
      console.log('[publication_schedules] publicado', rec.id)
    } catch (err) {
      try {
        const rec = $app.findRecordById('publication_schedules', sch.id)
        if (rec.getString('status') === 'scheduled') {
          rec.set('status', 'failed')
          rec.set('error', String(err))
          $app.save(rec)
        }
      } catch (e2) {
        console.warn('[publication_schedules] falha ao marcar erro', String(e2))
      }
    }
  }
})
