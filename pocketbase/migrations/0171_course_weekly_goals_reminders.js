// /// migration file: 0171_course_weekly_goals_reminders.js
// Metas semanais de estudo + dedupe de lembretes por e-mail.
//
// 1) course_weekly_goals: meta do aluno (nº de aulas/semana), uma linha por
//    usuário (unique em user).
// 2) course_study_reminders: dedupe — uma linha por usuário por DIA enviado
//    (unique user+day), usada pelo cron diário (cron_course_study_reminder.js)
//    para nunca reenviar no mesmo dia.
//
// Padrões do projeto: Collection com fields em objetos planos {name, type};
// relation com collectionId; find com try/catch ("sql: no rows in result set"
// quando não existe — nunca usar o retorno como teste de existência);
// migrations idempotentes.
migrate(
  (app) => {
    const usersCol = app.findCollectionByNameOrId('_pb_users_auth_')
    const coursesCol = app.findCollectionByNameOrId('ctlabs_courses')

    // ---------- 1) course_weekly_goals ----------
    let goals = null
    try {
      goals = app.findCollectionByNameOrId('course_weekly_goals')
    } catch (_) {
      goals = null
    }
    if (!goals) {
      goals = new Collection({
        name: 'course_weekly_goals',
        type: 'base',
        listRule: 'user = @request.auth.id',
        viewRule: 'user = @request.auth.id',
        createRule: '@request.auth.id != "" && @request.body.user = @request.auth.id',
        updateRule: '@request.auth.id != "" && user = @request.auth.id',
        deleteRule: '@request.auth.id != "" && user = @request.auth.id',
        fields: [
          {
            name: 'user',
            type: 'relation',
            required: true,
            collectionId: usersCol.id,
            maxSelect: 1,
            cascadeDelete: true,
          },
          {
            name: 'course',
            type: 'relation',
            required: false,
            collectionId: coursesCol.id,
            maxSelect: 1,
            cascadeDelete: true,
          },
          { name: 'target', type: 'number', required: true, onlyInt: true, min: 1, max: 70 },
          { name: 'note', type: 'text', required: false, max: 500 },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: [
          // Uma meta por usuário (upsert no client — nunca duas linhas).
          'CREATE UNIQUE INDEX idx_course_weekly_goals_user ON course_weekly_goals (user)',
        ],
      })
      app.save(goals)
    }

    // ---------- 2) course_study_reminders (dedupe por dia) ----------
    let reminders = null
    try {
      reminders = app.findCollectionByNameOrId('course_study_reminders')
    } catch (_) {
      reminders = null
    }
    if (!reminders) {
      reminders = new Collection({
        name: 'course_study_reminders',
        type: 'base',
        // A coleção só registra envios feitos pelo cron (sem API de create).
        listRule: 'user = @request.auth.id',
        viewRule: 'user = @request.auth.id',
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          {
            name: 'user',
            type: 'relation',
            required: true,
            collectionId: usersCol.id,
            maxSelect: 1,
            cascadeDelete: true,
          },
          {
            name: 'course',
            type: 'relation',
            required: false,
            collectionId: coursesCol.id,
            maxSelect: 1,
            cascadeDelete: true,
          },
          { name: 'reminder_day', type: 'text', required: true, max: 10 },
          { name: 'percent_at_send', type: 'number', required: false, onlyInt: true },
          { name: 'days_inactive', type: 'number', required: false, onlyInt: true },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: [
          // Unique user+day: o mesmo aluno nunca recebe dois lembretes no
          // mesmo dia (segundo insert falha e o cron ignora).
          'CREATE UNIQUE INDEX idx_course_study_reminders_user_day ON course_study_reminders (user, reminder_day)',
        ],
      })
      app.save(reminders)
    }
  },
  (app) => {
    // Rollback idempotente.
    try {
      app.delete(app.findCollectionByNameOrId('course_weekly_goals'))
    } catch (_) {}
    try {
      app.delete(app.findCollectionByNameOrId('course_study_reminders'))
    } catch (_) {}
  },
)
