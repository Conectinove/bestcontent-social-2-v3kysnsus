// /// migration file: 0166_course_enrollments.js
// Matrícula gratuita nos cursos do catálogo (decisão do usuário: inscrição
// SEM pagamento — nada de Stripe/preço). 1 registro por usuário+curso,
// garantido por índice único. `source` marca a origem da matrícula.
migrate(
  (app) => {
    let col = null
    try {
      col = app.findCollectionByNameOrId('course_enrollments')
    } catch (_) {
      col = null
    }
    if (col) return

    const coursesCol = app.findCollectionByNameOrId('ctlabs_courses')

    col = new Collection({
      name: 'course_enrollments',
      type: 'base',
      listRule: '@request.auth.id != ""',
      viewRule: '@request.auth.id != ""',
      createRule:
        '@request.auth.id != "" && @request.body.user = @request.auth.id && @request.body.course != ""',
      updateRule: null,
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
        { name: 'source', type: 'text', required: false, max: 40 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_course_enrollments_course_user ON course_enrollments (course, user)',
        'CREATE INDEX idx_course_enrollments_user ON course_enrollments (user)',
      ],
    })
    app.save(col)
  },
  (app) => {
    try {
      app.delete(app.findCollectionByNameOrId('course_enrollments'))
    } catch (_) {}
  },
)
