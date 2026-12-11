/// <reference path="../pb_data/types.d.ts" />
/**
 * Migration 0283 — Reparo dos campos de aulas em ctlabs_courses + garantia de
 * course_reviews (avaliações de cursos concluídos).
 *
 * As migrations 0152/0153/0155/0169 constam como aplicadas, mas o banco ao vivo
 * NÃO tem os campos items (json), link_url (text) nem instrutor (text) em
 * ctlabs_courses — sem eles o editor não salva aulas e o aluno não vê o
 * conteúdo. Esta migration recoloca os campos de forma IDEMPOTENTE (só cria
 * quando ausente). Também garante que course_reviews existe com o índice
 * único (course, user) — a avaliação 1-5 do aluno já usa essa coleção
 * (src/services/course-reviews.ts), então NÃO criamos uma coleção duplicada.
 *
 * Regras da casa: objetos planos {name, type}; JSONField (não JsonField);
 * record.id; getByName para checagem idempotente.
 */
migrate(
  (app) => {
    const coursesCol = app.findCollectionByNameOrId('ctlabs_courses')

    // helper inline: campo presente?
    // (JSVM: sem funções top-level em callbacks — declarada dentro de cada uso)

    // ---- items (json): lista de aulas [{key, title, status, prerequisite, module}]
    let hasItems = true
    try {
      coursesCol.fields.getByName('items')
    } catch (_) {
      hasItems = false
    }
    if (!hasItems) {
      coursesCol.fields.add(new JSONField({ name: 'items', required: false, maxSize: 2000000 }))
      app.save(coursesCol)
    }

    // ---- link_url (text): destino do botão "Acessar curso"
    let hasLinkUrl = true
    try {
      coursesCol.fields.getByName('link_url')
    } catch (_) {
      hasLinkUrl = false
    }
    if (!hasLinkUrl) {
      coursesCol.fields.add(new TextField({ name: 'link_url', required: false, max: 1000 }))
      app.save(coursesCol)
    }

    // ---- instrutor (text): nome do instrutor exibido ao aluno
    let hasInstrutor = true
    try {
      coursesCol.fields.getByName('instrutor')
    } catch (_) {
      hasInstrutor = false
    }
    if (!hasInstrutor) {
      coursesCol.fields.add(new TextField({ name: 'instrutor', required: false, max: 200 }))
      app.save(coursesCol)
    }

    // ---- course_reviews: garante coleção + índice único (course, user)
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
  },
  (app) => {
    // Down: não remove campos que podem estar em uso por dados reais —
    // reversão segura = sem operação (migração de reparo).
  },
)
