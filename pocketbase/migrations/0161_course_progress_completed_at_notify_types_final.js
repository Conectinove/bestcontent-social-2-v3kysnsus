/// <reference path="../pb_data/types.d.ts" />
/**
 * Migration 0161 — REPARO FINAL (padrões comprovados do projeto).
 *
 * A 0158 e a 0160 falharam silenciosamente no JSVM: try/catch engoliu os
 * erros e o schema live ficou sem course_progress.completed_at e sem os
 * novos valores do enum notifications.type. Padrões usados aqui (comprovados
 * em 0130/0146/0148):
 *   - Existência verificada por TRUTHY (fieldFound), não por getByName+catch;
 *   - completed_at: DateField com data LITERAL;
 *   - notifications.type: MUTAR o select IN-PLACE com values.push(...)
 *     (reatribuir values é ignorado silenciosamente no JSVM);
 *   - NENHUM try/catch engolindo erro — se falhar, o apply falha e aparece.
 */
migrate(
  (app) => {
    // 1. course_progress.completed_at (date, opcional)
    const progressCol = app.findCollectionByNameOrId('course_progress')
    let hasCompletedAt = false
    for (const f of progressCol.fields) {
      if (f.name === 'completed_at') hasCompletedAt = true
    }
    if (!hasCompletedAt) {
      progressCol.fields.add(new DateField({ name: 'completed_at' }))
      app.save(progressCol)
    }

    // 2. notifications.type — acrescenta os valores novos IN-PLACE com push()
    const notifCol = app.findCollectionByNameOrId('notifications')
    const typeField = notifCol.fields.getByName('type')
    if (!typeField) {
      throw new Error('0161: campo notifications.type não encontrado')
    }
    // NOTA: NÃO comparar typeField.type === 'select' — no JSVM `.type` de um
    // field não é string (foi o motivo de 0158/0160 pularem o bloco).
    const wanted = [
      'new_lesson',
      'course_certificate',
      'module_access',
      'module_change',
      'plan_change',
    ]
    let changed = false
    for (const v of wanted) {
      if (typeField.values.indexOf(v) === -1) {
        typeField.values.push(v)
        changed = true
      }
    }
    if (changed) {
      app.save(notifCol)
    }
  },
  (app) => {
    // down: remove os valores adicionados (best effort, sem recriar o campo)
    const notifCol = app.findCollectionByNameOrId('notifications')
    const typeField = notifCol.fields.getByName('type')
    if (typeField && typeField.type === 'select') {
      const keep = typeField.values.filter(
        (v) =>
          v !== 'new_lesson' &&
          v !== 'course_certificate' &&
          v !== 'module_access' &&
          v !== 'module_change' &&
          v !== 'plan_change',
      )
      typeField.values.splice(0, typeField.values.length, ...keep)
      app.save(notifCol)
    }
  },
)
