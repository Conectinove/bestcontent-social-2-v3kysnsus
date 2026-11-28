/// <reference path="../pb_data/types.d.ts" />
/**
 * Migration 0137 — Permissões por usuário, logs e planos de assinatura de módulos.
 *
 * (a) master_module_permissions — por usuário, por módulo (chave), por DONO
 *     (usuário master que controla). fields: {owner (relation users, obrig.),
 *     user (relation users, obrig.), module_key (text), access (select
 *     'allow'|'deny'), created, updated}. Regra de leitura: dono OU o usuário
 *     alvo (ele consulta o próprio acesso). Escrita: só o dono.
 * (b) master_module_logs — log automático de alterações (onRecordCreate/Update/
 *     Delete em master_modules → hook master_module_logs.js). fields: {owner
 *     (relation users), module (text), module_title (text), module_key (text),
 *     action (select), details (text), by (relation users), by_name (text),
 *     created}. Escrita feita pelo hook (superuser interno), leitura: dono.
 * (c) master_plans — planos de assinatura: {owner (relation, obrig.), name,
 *     description, modules (json — array de chaves), is_active (bool, NUNCA
 *     required), created, updated}. Escrita: só o dono.
 * (d) user_plans — vínculo usuário↔plano: {owner (relation, obrig.),
 *     user (relation, obrig.), plan (relation master_plans, obrig.), note,
 *     created, updated}. Escrita: só o dono.
 *
 * Padrões da casa (0136/0128/00090): objetos planos {name, type} dentro de
 * new Collection; idempotente (findCollectionByNameOrId antes de criar);
 * relation user obrigatória; bool NUNCA required.
 */
migrate(
  (app) => {
    const usersCol = app.findCollectionByNameOrId('users')

    // ---- (a) master_module_permissions ----------------------------------
    let perms = null
    try {
      perms = app.findCollectionByNameOrId('master_module_permissions')
    } catch (_) {
      perms = null
    }
    if (!perms) {
      perms = new Collection({
        name: 'master_module_permissions',
        type: 'base',
        listRule:
          '@request.auth.id != "" && (owner = @request.auth.id || user = @request.auth.id || @request.auth.is_admin = true)',
        viewRule:
          '@request.auth.id != "" && (owner = @request.auth.id || user = @request.auth.id || @request.auth.is_admin = true)',
        createRule:
          '@request.auth.id != "" && @request.body.owner = @request.auth.id && user != @request.auth.id',
        updateRule:
          '@request.auth.id != "" && owner = @request.auth.id && user != @request.auth.id',
        deleteRule: '@request.auth.id != "" && owner = @request.auth.id',
        fields: [
          {
            name: 'owner',
            type: 'relation',
            required: true,
            collectionId: usersCol.id,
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
          { name: 'module_key', type: 'text', required: true, max: 120 },
          {
            name: 'access',
            type: 'select',
            required: true,
            values: ['allow', 'deny'],
            maxSelect: 1,
          },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: [
          'CREATE UNIQUE INDEX idx_mmp_owner_user_key ON master_module_permissions (owner, user, module_key)',
          'CREATE INDEX idx_mmp_user ON master_module_permissions (user, module_key)',
        ],
      })
      app.save(perms)
    }

    // ---- (b) master_module_logs -----------------------------------------
    let logs = null
    try {
      logs = app.findCollectionByNameOrId('master_module_logs')
    } catch (_) {
      logs = null
    }
    if (!logs) {
      logs = new Collection({
        name: 'master_module_logs',
        type: 'base',
        listRule: '@request.auth.id != "" && owner = @request.auth.id',
        viewRule: '@request.auth.id != "" && owner = @request.auth.id',
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          {
            name: 'owner',
            type: 'relation',
            required: true,
            collectionId: usersCol.id,
            maxSelect: 1,
            cascadeDelete: true,
          },
          { name: 'module', type: 'text', max: 255 },
          { name: 'module_title', type: 'text', max: 255 },
          { name: 'module_key', type: 'text', max: 120 },
          {
            name: 'action',
            type: 'select',
            required: true,
            values: ['criar', 'editar', 'ativar', 'desativar', 'importar', 'excluir', 'permissao'],
            maxSelect: 1,
          },
          { name: 'details', type: 'text', max: 3000 },
          {
            name: 'by',
            type: 'relation',
            collectionId: usersCol.id,
            maxSelect: 1,
            cascadeDelete: true,
          },
          { name: 'by_name', type: 'text', max: 255 },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        ],
        indexes: ['CREATE INDEX idx_mml_owner ON master_module_logs (owner, created)'],
      })
      app.save(logs)
    }

    // ---- (c) master_plans ------------------------------------------------
    let plans = null
    try {
      plans = app.findCollectionByNameOrId('master_plans')
    } catch (_) {
      plans = null
    }
    if (!plans) {
      plans = new Collection({
        name: 'master_plans',
        type: 'base',
        listRule: '@request.auth.id != "" && owner = @request.auth.id',
        viewRule: '@request.auth.id != "" && owner = @request.auth.id',
        createRule: '@request.auth.id != "" && @request.body.owner = @request.auth.id',
        updateRule: '@request.auth.id != "" && owner = @request.auth.id',
        deleteRule: '@request.auth.id != "" && owner = @request.auth.id',
        fields: [
          {
            name: 'owner',
            type: 'relation',
            required: true,
            collectionId: usersCol.id,
            maxSelect: 1,
            cascadeDelete: true,
          },
          { name: 'name', type: 'text', required: true, max: 120 },
          { name: 'description', type: 'text', required: false, max: 1000 },
          { name: 'modules', type: 'json', required: false, maxSize: 2000000 },
          { name: 'is_active', type: 'bool', required: false },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: ['CREATE INDEX idx_mp_owner ON master_plans (owner, created)'],
      })
      app.save(plans)
    }

    // ---- (d) user_plans ---------------------------------------------------
    let uplans = null
    try {
      uplans = app.findCollectionByNameOrId('user_plans')
    } catch (_) {
      uplans = null
    }
    if (!uplans) {
      let plansColId = ''
      try {
        plansColId = app.findCollectionByNameOrId('master_plans').id
      } catch (_) {
        plansColId = usersCol.id // improvável — master_plans criado acima
      }
      uplans = new Collection({
        name: 'user_plans',
        type: 'base',
        listRule:
          '@request.auth.id != "" && (owner = @request.auth.id || user = @request.auth.id || @request.auth.is_admin = true)',
        viewRule:
          '@request.auth.id != "" && (owner = @request.auth.id || user = @request.auth.id || @request.auth.is_admin = true)',
        createRule: '@request.auth.id != "" && @request.body.owner = @request.auth.id',
        updateRule: '@request.auth.id != "" && owner = @request.auth.id',
        deleteRule: '@request.auth.id != "" && owner = @request.auth.id',
        fields: [
          {
            name: 'owner',
            type: 'relation',
            required: true,
            collectionId: usersCol.id,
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
          {
            name: 'plan',
            type: 'relation',
            required: true,
            collectionId: plansColId,
            maxSelect: 1,
            cascadeDelete: true,
          },
          { name: 'note', type: 'text', required: false, max: 500 },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: ['CREATE UNIQUE INDEX idx_user_plans_owner_user ON user_plans (owner, user)'],
      })
      app.save(uplans)
    }
  },
  (app) => {
    const names = ['user_plans', 'master_plans', 'master_module_logs', 'master_module_permissions']
    for (let i = 0; i < names.length; i++) {
      try {
        app.delete(app.findCollectionByNameOrId(names[i]))
      } catch (_) {}
    }
  },
)
