/// <reference path="../pb_data/types.d.ts" />
/**
 * Migration 0168 — Notificação "Novo curso" + categoria "importado".
 *
 * 1. notifications.type: novo valor 'new_course' (push IN-PLACE, padrão 0162);
 * 2. ctlabs_courses.course_notified (bool, opcional) — dedupe do envio;
 * 3. ctlabs_courses.category: valor 'importado' no select — o importador
 *    (catalog_import.js) grava category='importado' e o select vivo só aceita
 *    design/marketing/video/ia/geral, o que fazia a importação falhar.
 *
 * Padrões comprovados: campos novos com objetos planos { name, type };
 * existência verificada por TRUTHY (loop nos fields); NÃO comparar
 * typeField.type com string (.type não é string no JSVM); NÃO reatribuir
 * values (mutação in-place com push). Idempotente.
 */
migrate(
  (app) => {
    // 1. notifications.type — 'new_course'
    const notif = app.findCollectionByNameOrId('notifications')
    const typeField = notif.fields.getByName('type')
    if (!typeField) {
      throw new Error('0168: campo notifications.type não encontrado')
    }
    if (typeField.values.indexOf('new_course') === -1) {
      typeField.values.push('new_course')
      app.save(notif)
    }

    // 2 + 3. ctlabs_courses — course_notified (bool) + 'importado' no select
    const courses = app.findCollectionByNameOrId('ctlabs_courses')
    let hasCourseNotified = false
    let catField = null
    for (const f of courses.fields) {
      if (f.name === 'course_notified') hasCourseNotified = true
      if (f.name === 'category') catField = f
    }
    if (!hasCourseNotified) courses.fields.add(new BoolField({ name: 'course_notified' }))
    if (!catField) {
      throw new Error('0168: campo ctlabs_courses.category não encontrado')
    }
    if (catField.values.indexOf('importado') === -1) {
      catField.values.push('importado')
    }
    app.save(courses)
  },
  (app) => {
    // down (best effort): remove o valor/campo adicionados
    try {
      const notif = app.findCollectionByNameOrId('notifications')
      const typeField = notif.fields.getByName('type')
      if (typeField) {
        const vals = typeField.values.filter((v) => v !== 'new_course')
        typeField.values.splice(0, typeField.values.length, ...vals)
        app.save(notif)
      }
    } catch (_) {}
    try {
      const courses = app.findCollectionByNameOrId('ctlabs_courses')
      const keep = []
      for (const f of courses.fields) {
        if (f.name !== 'course_notified') keep.push(f)
      }
      const catField = courses.fields.getByName('category')
      if (catField) {
        const vals = catField.values.filter((v) => v !== 'importado')
        catField.values.splice(0, catField.values.length, ...vals)
      }
      courses.fields.splice(0, courses.fields.length, ...keep)
      app.save(courses)
    } catch (_) {}
  },
)
