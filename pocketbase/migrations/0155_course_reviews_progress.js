/// <reference path="../pb_data/types.d.ts" />
/**
 * Migration 0155 — Avaliações e progresso de alunos nos cursos do catálogo.
 *
 *  1. course_reviews — avaliação (1-5 estrelas) + comentário de um usuário em
 *     um curso. Índice ÚNICO (course, user): 1 avaliação por usuário/curso.
 *     Leitura para qualquer usuário autenticado; escrita somente do dono do
 *     record (o usuário da avaliação).
 *
 *  2. course_progress — progresso do aluno em um curso: completed_items (json,
 *     lista de chaves/ids dos itens marcados), percent (0-100), updated.
 *     Índice único (course, user) — 1 registro por aluno/curso.
 *
 *  3. ctlabs_courses ganha o campo `items` (json, opcional): lista de
 *     aulas/itens do curso definida pelo admin no formulário do curso
 *     (ex.: [{key:'aula-1', title:'Introdução'}]). Idempotente.
 *
 * Regras do projeto: SelectField — não há; JsonField com objeto plano
 * {name, type:'json'}; records usam record.id; migrations idempotentes.
 */
migrate(
  (app) => {
    const coursesCol = (() => {
      try {
        return app.findCollectionByNameOrId('ctlabs_courses')
      } catch (_) {
        return null
      }
    })()
    if (!coursesCol) throw new Error('ctlabs_courses não existe — rode a migration 0151 antes')

    // ------------------------------------------------------------------
    // 1. course_reviews
    // ------------------------------------------------------------------
    let reviews = null
    try {
      reviews = app.findCollectionByNameOrId('course_reviews')
    } catch (_) {
      reviews = null
    }
    if (!reviews) {
      reviews = new Collection({
        name: 'course_reviews',
        type: 'base',
        listRule: '@request.auth.id != ""',
        viewRule: '@request.auth.id != ""',
        createRule:
          '@request.auth.id != "" && @request.body.user = @request.auth.id && @request.body.rating >= 1 && @request.body.rating <= 5',
        updateRule: '@request.auth.id != "" && user = @request.auth.id',
        deleteRule: '@request.auth.id != "" && user = @request.auth.id',
        fields: [
          {
            name: 'course',
            type: 'relation',
            required: true,
            collectionId: coursesCol.id,
            maxSelect: 1,
            cascadeDelete: true,
          },
          {
            name: 'user',
            type: 'relation',
            required: true,
            collectionId: '_pb_users_auth_',
            maxSelect: 1,
            cascadeDelete: true,
          },
          { name: 'rating', type: 'number', required: true, min: 1, max: 5, onlyInt: true },
          { name: 'comment', type: 'text', required: false, max: 2000 },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: [
          'CREATE UNIQUE INDEX idx_course_reviews_course_user ON course_reviews (course, user)',
          'CREATE INDEX idx_course_reviews_course ON course_reviews (course)',
        ],
      })
      app.save(reviews)
    }

    // ------------------------------------------------------------------
    // 2. course_progress
    // ------------------------------------------------------------------
    let progress = null
    try {
      progress = app.findCollectionByNameOrId('course_progress')
    } catch (_) {
      progress = null
    }
    if (!progress) {
      progress = new Collection({
        name: 'course_progress',
        type: 'base',
        listRule: '@request.auth.id != ""',
        viewRule: '@request.auth.id != ""',
        createRule:
          '@request.auth.id != "" && @request.body.user = @request.auth.id && @request.body.percent >= 0 && @request.body.percent <= 100',
        updateRule:
          '@request.auth.id != "" && user = @request.auth.id && @request.body.percent >= 0 && @request.body.percent <= 100',
        deleteRule: '@request.auth.id != "" && user = @request.auth.id',
        fields: [
          {
            name: 'course',
            type: 'relation',
            required: true,
            collectionId: coursesCol.id,
            maxSelect: 1,
            cascadeDelete: true,
          },
          {
            name: 'user',
            type: 'relation',
            required: true,
            collectionId: '_pb_users_auth_',
            maxSelect: 1,
            cascadeDelete: true,
          },
          { name: 'completed_items', type: 'json', required: false, maxSize: 2000000 },
          { name: 'percent', type: 'number', required: false, min: 0, max: 100 },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: [
          'CREATE UNIQUE INDEX idx_course_progress_course_user ON course_progress (course, user)',
          'CREATE INDEX idx_course_progress_course ON course_progress (course)',
        ],
      })
      app.save(progress)
    }

    // ------------------------------------------------------------------
    // 3. Campo items (json) em ctlabs_courses — lista de aulas do curso
    // ------------------------------------------------------------------
    let hasItems = false
    try {
      coursesCol.fields.getByName('items')
      hasItems = true
    } catch (_) {
      hasItems = false
    }
    if (!hasItems) {
      coursesCol.fields.add(new JSONField({ name: 'items', required: false, maxSize: 2000000 }))
      app.save(coursesCol)
    }
  },
  (app) => {
    try {
      app.delete(app.findCollectionByNameOrId('course_progress'))
    } catch (_) {}
    try {
      app.delete(app.findCollectionByNameOrId('course_reviews'))
    } catch (_) {}
    try {
      const courses = app.findCollectionByNameOrId('ctlabs_courses')
      try {
        courses.fields.removeByName('items')
        app.save(courses)
      } catch (_) {}
    } catch (_) {}
  },
)
