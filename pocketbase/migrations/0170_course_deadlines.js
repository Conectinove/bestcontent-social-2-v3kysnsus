// /// migration file: 0170_course_deadlines.js
// Prazos planejados pelo aluno para as aulas de um curso (integração Google
// Calendar, modo "conta do próprio usuário"). O aluno agenda a data em que vai
// estudar cada aula/item; o dashboard "Meus cursos" lista os próximos prazos e
// a UI envia o evento ao Google Calendar conectado do PRÓPRIO usuário
// (ConnectorButton/skipConnectors — nada de hooks executando como owner).
//
// 1 registro por (user, course, item_key): índice único idempotente.
//
// Padrões do projeto: Collection com fields em objetos planos; relation com
// collectionId; record.id; upsert por find + fallback; migrations idempotentes.
migrate(
  (app) => {
    const coursesCol = app.findCollectionByNameOrId('ctlabs_courses')
    const usersCol = app.findCollectionByNameOrId('_pb_users_auth_')

    let col = null
    try {
      col = app.findCollectionByNameOrId('course_deadlines')
    } catch (_) {
      col = null
    }
    if (col) return

    col = new Collection({
      name: 'course_deadlines',
      type: 'base',
      listRule: '@request.auth.id != ""',
      viewRule: '@request.auth.id != ""',
      createRule:
        '@request.auth.id != "" && @request.body.user = @request.auth.id && @request.body.course != ""',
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
          collectionId: usersCol.id,
          maxSelect: 1,
          cascadeDelete: true,
        },
        // Chave do item/aula (course_progress.completed_items usa as mesmas keys)
        { name: 'item_key', type: 'text', required: true, max: 200 },
        // Título da aula/itens — copiado para não depender do course.items
        { name: 'item_title', type: 'text', required: false, max: 300 },
        // Prazo (yyyy-mm-dd)
        { name: 'due_date', type: 'text', required: false, max: 10 },
        // Enviado ao Google Calendar do usuário conectado (true após sucesso)
        { name: 'sent_to_calendar', type: 'bool', required: false },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_course_deadlines_user_course_item ON course_deadlines (user, course, item_key)',
        'CREATE INDEX idx_course_deadlines_user_due ON course_deadlines (user, due_date)',
      ],
    })
    app.save(col)
  },
  (app) => {
    try {
      app.delete(app.findCollectionByNameOrId('course_deadlines'))
    } catch (_) {}
  },
)
