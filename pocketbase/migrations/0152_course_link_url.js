/// <reference path="../pb_data/types.d.ts" />
/**
 * Migration 0152 — link_url (text, opcional) em ctlabs_courses.
 *
 * Destino do botão "Acessar curso" na página de detalhe pública
 * (/app/cursos/:slug): o admin do catálogo informa a URL do curso
 * (rota interna /app/… ou link externo). Idempotente: no-op se o campo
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

    let hasLinkUrl = false
    try {
      courses.fields.getByName('link_url')
      hasLinkUrl = true
    } catch (_) {
      hasLinkUrl = false
    }
    if (!hasLinkUrl) {
      courses.fields.add(new Field({ name: 'link_url', type: 'text', required: false, max: 1000 }))
      app.save(courses)
    }
  },
  (app) => {
    // Down: remove o campo link_url se existir.
    let courses = null
    try {
      courses = app.findCollectionByNameOrId('ctlabs_courses')
    } catch (_) {
      courses = null
    }
    if (!courses) return
    try {
      courses.fields.removeByName('link_url')
      app.save(courses)
    } catch (_) {
      // campo já ausente — nada a fazer
    }
  },
)
