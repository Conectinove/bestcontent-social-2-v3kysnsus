/// <reference path="../pb_data/types.d.ts" />
/**
 * Migration 0156 — Certificados de conclusão + comentários em aulas + tipos
 * de notificação de curso.
 *
 *  1. course_certificates — certificado emitido quando o aluno atinge 100% de
 *     progresso: course, user, user_name, course_title (snapshot de texto),
 *     code (hash de verificação), completed_at (date). Índice ÚNICO
 *     (course, user): 1 certificado por aluno/curso. Leitura para
 *     autenticados; escrita somente do próprio aluno (mesmo padrão da 0155).
 *
 *  2. course_comments — comentários por aula/itement (item_id = key do item
 *     do campo json items): course, user, item_id, text. Leitura para
 *     autenticados; escrita somente do próprio autor.
 *
 *  3. course_progress ganha completed_at (date, opcional) — data de conclusão
 *     persistida para o certificado não depender de recomputo.
 *
 *  4. notifications.type ganha 'new_lesson' e 'course_certificate' — padrão
 *     da 0141: MUTAR o array in-place com push() (reatribuição é ignorada
 *     pelo JSVM).
 *
 * Idempotente. Regras do projeto: objetos planos {name, type} dentro de
 * new Collection({fields:[...]}); SelectField com values; records com
 * record.id (nunca .getId()).
 */
migrate(
  (app) => {
    const coursesCol = (() => {
      try {
        return app.findCollectionByNameOrId('ctlabs_courses')
      } catch (_) {
        return null
      }
    })()
    if (!coursesCol) throw new Error('ctlabs_courses não existe — rode a migration 0151 antes')

    // ------------------------------------------------------------------
    // 1. course_certificates
    // ------------------------------------------------------------------
    let certs = null
    try {
      certs = app.findCollectionByNameOrId('course_certificates')
    } catch (_) {
      certs = null
    }
    if (!certs) {
      certs = new Collection({
        name: 'course_certificates',
        type: 'base',
        listRule: '@request.auth.id != ""',
        viewRule: '@request.auth.id != ""',
        createRule: '@request.auth.id != "" && @request.body.user = @request.auth.id',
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
          { name: 'user_name', type: 'text', required: false, max: 200 },
          { name: 'course_title', type: 'text', required: false, max: 200 },
          { name: 'code', type: 'text', required: false, max: 100 },
          { name: 'completed_at', type: 'date', required: false },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: [
          'CREATE UNIQUE INDEX idx_course_certificates_course_user ON course_certificates (course, user)',
          'CREATE INDEX idx_course_certificates_user ON course_certificates (user)',
        ],
      })
      app.save(certs)
    }

    // ------------------------------------------------------------------
    // 2. course_comments
    // ------------------------------------------------------------------
    let comments = null
    try {
      comments = app.findCollectionByNameOrId('course_comments')
    } catch (_) {
      comments = null
    }
    if (!comments) {
      comments = new Collection({
        name: 'course_comments',
        type: 'base',
        listRule: '@request.auth.id != ""',
        viewRule: '@request.auth.id != ""',
        createRule: '@request.auth.id != "" && @request.body.user = @request.auth.id',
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
          { name: 'item_id', type: 'text', required: false, max: 200 },
          { name: 'text', type: 'text', required: true, max: 2000 },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: [
          'CREATE INDEX idx_course_comments_course ON course_comments (course)',
          'CREATE INDEX idx_course_comments_course_item ON course_comments (course, item_id)',
        ],
      })
      app.save(comments)
    }

    // ------------------------------------------------------------------
    // 3. course_progress.completed_at (date, opcional)
    // ------------------------------------------------------------------
    let progressCol = null
    try {
      progressCol = app.findCollectionByNameOrId('course_progress')
    } catch (_) {
      progressCol = null
    }
    if (progressCol) {
      let hasCompletedAt = false
      try {
        progressCol.fields.getByName('completed_at')
        hasCompletedAt = true
      } catch (_) {
        hasCompletedAt = false
      }
      if (!hasCompletedAt) {
        progressCol.fields.add(new DateField({ name: 'completed_at', required: false }))
        app.save(progressCol)
      }
    }

    // ------------------------------------------------------------------
    // 4. notifications.type: 'new_lesson' e 'course_certificate' (push in-place)
    // ------------------------------------------------------------------
    try {
      const notifCol = app.findCollectionByNameOrId('notifications')
      const typeField = notifCol.fields.getByName('type')
      if (typeField && typeField.type === 'select') {
        let changed = false
        const wanted = ['new_lesson', 'course_certificate']
        for (let i = 0; i < wanted.length; i++) {
          if (typeField.values.indexOf(wanted[i]) === -1) {
            typeField.values.push(wanted[i])
            changed = true
          }
        }
        if (changed) app.save(notifCol)
      }
    } catch (e) {
      console.log('0156: erro ao estender notifications.type: ' + e)
    }
  },
  (app) => {
    try {
      app.delete(app.findCollectionByNameOrId('course_comments'))
    } catch (_) {}
    try {
      app.delete(app.findCollectionByNameOrId('course_certificates'))
    } catch (_) {}
    try {
      const progressCol = app.findCollectionByNameOrId('course_progress')
      try {
        progressCol.fields.removeByName('completed_at')
        app.save(progressCol)
      } catch (_) {}
    } catch (_) {}
    try {
      const notifCol = app.findCollectionByNameOrId('notifications')
      const typeField = notifCol.fields.getByName('type')
      if (typeField) {
        const wanted = ['new_lesson', 'course_certificate']
        for (let i = wanted.length - 1; i >= 0; i--) {
          const idx = typeField.values.indexOf(wanted[i])
          if (idx !== -1) typeField.values.splice(idx, 1)
        }
        app.save(notifCol)
      }
    } catch (_) {}
  },
)
