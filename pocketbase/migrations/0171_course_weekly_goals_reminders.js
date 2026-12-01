///
/// MIGRATION 0171 — Metas semanais de estudo + dedupe de lembretes.
///
/// 1) course_weekly_goals: meta do aluno (nº de aulas/semana), uma linha por
///    usuário (unique em user). Exige user relation (regra da casa).
/// 2) course_study_reminders: dedupe de lembretes por e-mail — uma linha por
///    usuário por DIA enviada (unique user+day), usada pelo cron diário
///    (cron_course_study_reminder.js) para nunca reenviar no mesmo dia.
///
/// Idempotente (padrão das migrations 0166/0167/0170): verifica existência
/// antes de criar. Objetos planos {name, type} — JsonField não existe no JSVM.
///
migrate(
  (app) => {
    // ---------- 1) course_weekly_goals ----------
    if (!app.findCollectionByNameOrId('course_weekly_goals')) {
      const usersCol = app.findCollectionByNameOrId('users')
      const coursesCol = app.findCollectionByNameOrId('ctlabs_courses')
      const goals = new Collection({
        name: 'course_weekly_goals',
        type: 'base',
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
        ],
        listRule: 'user = @request.auth.id',
        viewRule: 'user = @request.auth.id',
        createRule: 'user = @request.auth.id',
        updateRule: 'user = @request.auth.id',
        deleteRule: 'user = @request.auth.id',
      })
      // Uma meta por usuário (upsert no client — nunca duas linhas).
      goals.addIndex('idx_course_weekly_goals_user', true, ['user'])
      app.save(goals)
    }

    // ---------- 2) course_study_reminders (dedupe por dia) ----------
    if (!app.findCollectionByNameOrId('course_study_reminders')) {
      const usersCol = app.findCollectionByNameOrId('users')
      const coursesCol = app.findCollectionByNameOrId('ctlabs_courses')
      const reminders = new Collection({
        name: 'course_study_reminders',
        type: 'base',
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
        ],
        listRule: 'user = @request.auth.id',
        viewRule: 'user = @request.auth.id',
        createRule: null,
        updateRule: null,
        deleteRule: null,
      })
      // Unique user+day: garante no banco que o mesmo aluno não recebe dois
      // lembretes no mesmo dia (segundo insert falha e o cron ignora).
      reminders.addIndex('idx_course_study_reminders_user_day', true, ['user', 'reminder_day'])
      app.save(reminders)
    }
  },
  (app) => {
    // Rollback idempotente.
    for (const name of ['course_weekly_goals', 'course_study_reminders']) {
      const col = app.findCollectionByNameOrId(name)
      if (col) app.delete(col)
    }
  },
)
