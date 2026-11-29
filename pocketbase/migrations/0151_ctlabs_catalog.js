/// <reference path="../pb_data/types.d.ts" />
/**
 * Migration 0151 — Catálogo de Cursos (/ctlabs) + templates de portal compartilhados.
 *
 * Cria duas coleções (idempotente: no-op se já existirem):
 *
 *  1. ctlabs_courses — cursos exibidos no hub de cursos do Labs:
 *     user (relation, OBRIGATÓRIO — padrão 00090/00092), title, slug (único por
 *     user), description, category (select), thumb_url, featured, is_published,
 *     sort_order (number) para reordenação persistida.
 *
 *  2. ctlabs_portal_templates — modelos de layout compartilháveis entre os
 *     labs: user, name, description, scope (select ctlabs|typing-lab|lab-aulas|
 *     shared), settings (json — snapshot do tema do editor avançado),
 *     is_public (bool). Índice (scope, is_public).
 *
 * Regras: leitura para qualquer usuário autenticado; escrita apenas do dono do
 * record (o admin/master que o criou). Regra do projeto: SelectField exige
 * array 'values' LITERAL inline no construtor; objetos planos {name, type}
 * dentro de new Collection({fields:[...]}); records usam record.id.
 */
migrate(
  (app) => {
    // ------------------------------------------------------------------
    // 1. ctlabs_courses
    // ------------------------------------------------------------------
    let courses = null
    try {
      courses = app.findCollectionByNameOrId('ctlabs_courses')
    } catch (_) {
      courses = null
    }
    if (!courses) {
      courses = new Collection({
        name: 'ctlabs_courses',
        type: 'base',
        listRule: '@request.auth.id != ""',
        viewRule: '@request.auth.id != ""',
        createRule: '@request.auth.id != "" && @request.body.user = @request.auth.id',
        updateRule: '@request.auth.id != "" && user = @request.auth.id',
        deleteRule: '@request.auth.id != "" && user = @request.auth.id',
        fields: [
          {
            name: 'user',
            type: 'relation',
            required: true,
            collectionId: '_pb_users_auth_',
            maxSelect: 1,
            cascadeDelete: true,
          },
          { name: 'title', type: 'text', required: true, max: 200 },
          { name: 'slug', type: 'text', required: true, max: 220 },
          { name: 'description', type: 'text', required: false, max: 2000 },
          {
            name: 'category',
            type: 'select',
            required: false,
            values: ['design', 'marketing', 'video', 'ia', 'geral'],
            maxSelect: 1,
          },
          { name: 'thumb_url', type: 'text', required: false, max: 1000 },
          { name: 'featured', type: 'bool', required: false },
          { name: 'is_published', type: 'bool', required: false },
          { name: 'sort_order', type: 'number', required: false, onlyInt: true },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: [
          'CREATE UNIQUE INDEX idx_ctlabs_courses_user_slug ON ctlabs_courses (user, slug)',
          'CREATE INDEX idx_ctlabs_courses_user_sort ON ctlabs_courses (user, sort_order)',
        ],
      })
      app.save(courses)
    }

    // ------------------------------------------------------------------
    // 2. ctlabs_portal_templates
    // ------------------------------------------------------------------
    let templates = null
    try {
      templates = app.findCollectionByNameOrId('ctlabs_portal_templates')
    } catch (_) {
      templates = null
    }
    if (!templates) {
      templates = new Collection({
        name: 'ctlabs_portal_templates',
        type: 'base',
        listRule: '@request.auth.id != ""',
        viewRule: '@request.auth.id != ""',
        createRule: '@request.auth.id != "" && @request.body.user = @request.auth.id',
        updateRule: '@request.auth.id != "" && user = @request.auth.id',
        deleteRule: '@request.auth.id != "" && user = @request.auth.id',
        fields: [
          {
            name: 'user',
            type: 'relation',
            required: true,
            collectionId: '_pb_users_auth_',
            maxSelect: 1,
            cascadeDelete: true,
          },
          { name: 'name', type: 'text', required: true, max: 200 },
          { name: 'description', type: 'text', required: false, max: 1000 },
          {
            name: 'scope',
            type: 'select',
            required: true,
            values: ['ctlabs', 'typing-lab', 'lab-aulas', 'shared'],
            maxSelect: 1,
          },
          { name: 'settings', type: 'json', required: false, maxSize: 2000000 },
          { name: 'is_public', type: 'bool', required: false },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: [
          'CREATE INDEX idx_ctlabs_portal_templates_scope ON ctlabs_portal_templates (scope, is_public)',
          'CREATE INDEX idx_ctlabs_portal_templates_user ON ctlabs_portal_templates (user)',
        ],
      })
      app.save(templates)
    }
  },
  (app) => {
    try {
      app.delete(app.findCollectionByNameOrId('ctlabs_portal_templates'))
    } catch (_) {}
    try {
      app.delete(app.findCollectionByNameOrId('ctlabs_courses'))
    } catch (_) {}
  },
)
