// Importação do catálogo de cursos (JSON do usuário, 188 cursos) e inscrição
// gratuita — rotas server-side, padrão da casa (course_agent.js/community.js).
//
//  POST /backend/v1/courses/import  (admin-only, body: { courses: [...] })
//    Body esperado por item: { title, description?, atividades?: string[] |
//    items?: string[] | [], category? }
//    Idempotente por (user do admin dono, slug): re-executar NÃO duplica —
//    curso existente com mesmo slug é atualizado (título/descrição/itens).
//    Origem marcada com category="importado" (valor válido do select da 0151).
//
//  POST /backend/v1/courses/enroll  (auth, body: { course_id })
//    Inscrição gratuita: cria course_enrollments (sem pagamento). Idempotente —
//    se já existe matrícula, retorna { already: true } em vez de duplicar.
routerAdd(
  'POST',
  '/backend/v1/courses/import',
  (e) => {
    const info = e.requestInfo()
    const body = info.body || {}
    const userId = e.auth?.id
    if (!userId) return e.unauthorizedError('Autenticação necessária.')

    // Admin-only validado no servidor (o client só esconde a UI).
    let role = ''
    try {
      role = String($app.findRecordById('users', userId).get('role') || '')
    } catch (_) {
      role = ''
    }
    if (role !== 'admin') {
      return e.forbiddenError('Apenas administradores podem importar o catálogo.')
    }

    const list = Array.isArray(body.courses) ? body.courses : []
    if (list.length === 0)
      return e.badRequestError('Envie { courses: [...] } com ao menos 1 curso.')

    const slugify = (text) => {
      const base = String(text || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 180)
      return base || 'curso'
    }

    // Cache de slugs já usados por ESTE admin (o índice único é user+slug).
    const existing = {}
    const owned = $app.findRecordsByFilter('ctlabs_courses', 'user = {:uid}', 'sort_order', 0, 0, {
      uid: userId,
    })
    for (const rec of owned) {
      existing[String(rec.get('slug') || '')] = rec
    }

    let created = 0
    let updated = 0
    let failed = 0
    const errors = []
    let nextSort = 0
    for (const rec of owned) {
      const so = Number(rec.get('sort_order') || 0)
      if (so > nextSort) nextSort = so
    }

    for (const raw of list) {
      const item = raw || {}
      const title = String(item.title || '').trim()
      if (!title) {
        failed += 1
        errors.push('item sem título')
        continue
      }
      const description = String(item.description || '').slice(0, 2000)

      // Atividades vêm em "atividades" (JSON do usuário) — aceita também "items".
      let rawItems = []
      if (Array.isArray(item.atividades)) rawItems = item.atividades
      else if (Array.isArray(item.items)) rawItems = item.items
      else if (typeof item.atividades === 'string' && item.atividades.trim())
        rawItems = item.atividades.split('\n')
      else if (typeof item.items === 'string' && item.items.trim())
        rawItems = item.items.split('\n')

      const seen = {}
      const items = []
      for (const rawIt of rawItems) {
        const t = String(rawIt || '').trim()
        if (!t) continue
        let key = slugify(t)
        let n = 2
        while (seen[key]) {
          key = slugify(t) + '-' + n
          n += 1
        }
        seen[key] = true
        items.push({ key: key.slice(0, 200), title: t.slice(0, 200) })
      }

      let slug = slugify(title)
      let suffix = 2
      while (existing[slug] && existing[slug] !== true) {
        // slug ocupado por OUTRO curso do mesmo admin (título repetido) → -2, -3…
        slug = slugify(title) + '-' + suffix
        suffix += 1
        if (suffix > 60) break
      }

      // Conteúdo de origem: categoria "importado" distingue dos cursos manuais.
      const category = 'importado'
      const payload = {
        title: title.slice(0, 200),
        description: description,
        category: category,
        items: items,
        is_published: true,
        featured: false,
      }

      try {
        const hit = existing[slug]
        if (hit && hit !== true) {
          // Idempotência: mesmo slug → atualiza conteúdo, não cria cópia.
          hit.set('title', payload.title)
          hit.set('description', payload.description)
          hit.set('category', category)
          hit.set('items', items)
          hit.set('is_published', true)
          $app.save(hit)
          updated += 1
        } else {
          nextSort += 1
          const rec = new Record($app.findCollectionByNameOrId('ctlabs_courses'))
          rec.set('user', userId)
          rec.set('slug', slug)
          rec.set('thumb_url', '')
          rec.set('link_url', '')
          rec.set('sort_order', nextSort)
          rec.set('featured', false)
          rec.set('is_published', true)
          rec.set('title', payload.title)
          rec.set('description', payload.description)
          rec.set('category', category)
          rec.set('items', items)
          $app.save(rec)
          existing[slug] = rec
          created += 1
        }
      } catch (err) {
        failed += 1
        errors.push(title.slice(0, 80) + ': ' + (err && err.message ? err.message : String(err)))
      }
    }

    return e.json(200, { created, updated, failed, errors: errors.slice(0, 20) })
  },
  $apis.requireAuth(),
)

// Inscrição gratuita em um curso (matrícula sem pagamento).
routerAdd(
  'POST',
  '/backend/v1/courses/enroll',
  (e) => {
    const info = e.requestInfo()
    const body = info.body || {}
    const userId = e.auth?.id
    if (!userId) return e.unauthorizedError('Autenticação necessária.')
    const courseId = String(body.course_id || '')
    if (!courseId) return e.badRequestError('course_id é obrigatório.')

    let course = null
    try {
      course = $app.findRecordById('ctlabs_courses', courseId)
    } catch (_) {
      return e.notFoundError('Curso não encontrado.')
    }
    if (course.get('is_published') !== true) {
      return e.forbiddenError('Este curso não está aberto para inscrições.')
    }

    // Idempotente por usuário+curso (índice único da collection).
    const found = $app.findRecordsByFilter(
      'course_enrollments',
      'course = {:cid} && user = {:uid}',
      'created',
      1,
      0,
      { cid: courseId, uid: userId },
    )
    if (found.length > 0) {
      return e.json(200, { ok: true, already: true, enrollment_id: found[0].id })
    }

    const rec = new Record($app.findCollectionByNameOrId('course_enrollments'))
    rec.set('course', courseId)
    rec.set('user', userId)
    rec.set('source', 'venda')
    $app.save(rec)
    return e.json(200, { ok: true, already: false, enrollment_id: rec.id })
  },
  $apis.requireAuth(),
)
