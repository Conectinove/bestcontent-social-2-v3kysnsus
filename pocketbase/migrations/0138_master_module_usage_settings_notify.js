/// <reference path="../pb_data/types.d.ts" />
/**
 * Migration 0138 — Uso de módulos + configurações do Usuário Master.
 *
 * (a) master_module_usage — evento de acesso/uso de módulo por usuário:
 *     {user (relation users, obrig.), module_key (text), action (text),
 *     actor_name (text), created}. Escrita: usuário logado gravando o próprio
 *     acesso; leitura: dono do registro (o master vê agregado pelos próprios
 *     módulos via join no client, precedentes 0136/0137).
 * (b) master_module_settings — configuração única POR USUÁRIO (o master):
 *     {user (relation users, obrig., única), module_access_notify (bool, NUNCA
 *     required), ga_measurement_id (text), created, updated}.
 * (c) notifications.type — adiciona 'module_access' ao enum (update no lugar,
 *     idempotente).
 *
 * Padrões da casa (0136/0137/0128/00090): objetos planos {name, type} dentro
 * de new Collection; idempotente (findCollectionByNameOrId antes de criar);
 * relation user obrigatória; bool NUNCA required.
 */
migrate(
  (app) => {
    const usersCol = app.findCollectionByNameOrId('users')

    // ---- (a) master_module_usage -----------------------------------------
    let usage = null
    try {
      usage = app.findCollectionByNameOrId('master_module_usage')
    } catch (_) {
      usage = null
    }
    if (!usage) {
      usage = new Collection({
        name: 'master_module_usage',
        type: 'base',
        listRule:
          '@request.auth.id != "" && (user = @request.auth.id || @request.auth.is_admin = true)',
        viewRule:
          '@request.auth.id != "" && (user = @request.auth.id || @request.auth.is_admin = true)',
        createRule: '@request.auth.id != "" && @request.body.user = @request.auth.id',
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
          { name: 'module_key', type: 'text', required: true, max: 120 },
          { name: 'action', type: 'text', max: 60 },
          { name: 'actor_name', type: 'text', max: 255 },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        ],
        indexes: [
          'CREATE INDEX idx_mmu_user_module ON master_module_usage (user, module_key, created)',
          'CREATE INDEX idx_mmu_module ON master_module_usage (module_key, created)',
        ],
      })
      app.save(usage)
    }

    // ---- (b) master_module_settings ---------------------------------------
    let settings = null
    try {
      settings = app.findCollectionByNameOrId('master_module_settings')
    } catch (_) {
      settings = null
    }
    if (!settings) {
      settings = new Collection({
        name: 'master_module_settings',
        type: 'base',
        listRule: '@request.auth.id != "" && user = @request.auth.id',
        viewRule: '@request.auth.id != "" && user = @request.auth.id',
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
          { name: 'module_access_notify', type: 'bool', required: false },
          { name: 'ga_measurement_id', type: 'text', max: 60 },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: ['CREATE UNIQUE INDEX idx_mms_user ON master_module_settings (user)'],
      })
      app.save(settings)
    }

    // ---- (c) notifications.type += 'module_access' (idempotente) ----------
    let notif = null
    try {
      notif = app.findCollectionByNameOrId('notifications')
    } catch (_) {
      notif = null
    }
    if (notif) {
      const typeField = notif.fields.getByName('type')
      if (typeField && typeField.type === 'select') {
        const values = typeField.values || []
        if (values.indexOf('module_access') === -1) {
          typeField.values = values.concat(['module_access'])
          app.save(notif)
        }
      }
    }
  },
  (app) => {
    // down: reverte na ordem inversa — remove o valor do enum e apaga as
    // coleções se existirem.
    try {
      const notif = app.findCollectionByNameOrId('notifications')
      const typeField = notif.fields.getByName('type')
      if (typeField && typeField.type === 'select') {
        typeField.values = (typeField.values || []).filter((v) => v !== 'module_access')
        app.save(notif)
      }
    } catch (_) {}
    const names = ['master_module_settings', 'master_module_usage']
    for (let i = 0; i < names.length; i++) {
      try {
        app.delete(app.findCollectionByNameOrId(names[i]))
      } catch (_) {}
    }
  },
)
