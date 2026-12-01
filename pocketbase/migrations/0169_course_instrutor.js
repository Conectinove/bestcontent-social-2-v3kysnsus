/// <reference path="../pb_data/types.d.ts" />
/**
 * Migration 0169 — instrutor (text, opcional) em ctlabs_courses.
 *
 * Nome do instrutor do curso, exibido no catálogo/detalhe e usado como filtro
 * da aba Cursos do painel (CatalogCursosPanel). Idempotente: no-op se o campo
 * já existir. Padrão do projeto: campos em objetos planos {name, type}.
 */
migrate(
  (app) => {
    let courses = null
    try {
      courses = app.findCollectionByNameOrId('ctlabs_courses')
    } catch (_) {
      courses = null
    }
    if (!courses) return

    let hasInstructor = false
    try {
      courses.fields.getByName('instrutor')
      hasInstructor = true
    } catch (_) {
      hasInstructor = false
    }
    if (!hasInstructor) {
      courses.fields.add(new TextField({ name: 'instrutor', required: false, max: 200 }))
      app.save(courses)
    }
  },
  (app) => {
    // Down: remove o campo instrutor se existir.
    let courses = null
    try {
      courses = app.findCollectionByNameOrId('ctlabs_courses')
    } catch (_) {
      courses = null
    }
    if (!courses) return
    try {
      courses.fields.removeByName('instrutor')
      app.save(courses)
    } catch (_) {
      // campo já ausente — nada a fazer
    }
  },
)
