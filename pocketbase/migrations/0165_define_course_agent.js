/// <reference path="../pb_data/types.d.ts" />
/**
 * Migration 0165 — Agente NATIVO Skip Cloud "course-agent"
 * Mesmo padrão do studio-agent (0129): $ai.agents.define + tools sobre coleções reais.
 * Idempotente: só cria se o slug ainda não existir.
 */
migrate(
  (app) => {
    try {
      $ai.agents.get('course-agent')
      // Já existe — nada a fazer (idempotente)
    } catch (err) {
      $ai.agents.define('course-agent', {
        model: 'gpt-4o-mini',
        system:
          'Você é o Course Agent do MidiaViva, assistente avançado de criação e gestão de cursos. ' +
          'Responda SEMPRE em português brasileiro, de forma direta e prática.\n' +
          'Você tem tools para ler, criar, editar, publicar e despublicar cursos reais ' +
          '(coleção ctlabs_courses) e para criar módulos em second_brain_docs (docs tipo curso).\n' +
          'Quando o pedido envolver uma AÇÃO em registro (criar, editar, publicar, despublicar, criar módulo), ' +
          'NUNCA execute a tool direto: PRIMEIRO descreva em texto a ação proposta (resumo + valores atuais → novos), ' +
          'e EMITA um bloco final EXATAMENTE neste formato:\n' +
          '[AÇÃO]\n' +
          'operacao: criar_curso | editar_curso | publicar | despublicar | criar_modulo\n' +
          'curso_id: <id se existir>\n' +
          'titulo: <título>\n' +
          'descricao: <descrição>\n' +
          'modulo_titulo: <para criar_modulo>\n' +
          'modulo_conteudo: <resumo/estrutura para criar_modulo>\n' +
          '[/AÇÃO]\n' +
          'Use as tools de leitura para dar contexto real nas respostas. Nunca invente ids.',
        tools: [
          {
            name: 'listar_cursos',
            description:
              'Lista cursos da coleção ctlabs_courses com id, título, status e categoria',
            parameters: {},
            handler: function () {
              const records = $app.findRecordsByFilter('ctlabs_courses', '', '-created', 30, 0)
              return records.map(function (r) {
                return {
                  id: r.id,
                  titulo: r.get('title'),
                  categoria: r.get('categoria'),
                  publicado: r.get('publicado'),
                  destaque: r.get('destaque'),
                }
              })
            },
          },
          {
            name: 'ler_curso',
            description: 'Lê um curso por id (título, descrição, categoria, status, link)',
            parameters: {
              type: 'object',
              properties: { id: { type: 'string' } },
              required: ['id'],
            },
            handler: function (args) {
              const r = $app.findRecordById('ctlabs_courses', args.id)
              return {
                id: r.id,
                titulo: r.get('title'),
                descricao: r.get('description'),
                categoria: r.get('categoria'),
                publicar: r.get('publicado'),
                link_url: r.get('link_url'),
              }
            },
          },
          {
            name: 'atualizar_curso',
            description: 'Edita campos de um curso (título/descrição/categoria)',
            parameters: {
              type: 'object',
              properties: { id: { type: 'string' } },
              required: ['id'],
            },
            handler: function (args) {
              const r = $app.findRecordById('ctlabs_courses', args.id)
              return { id: r.id, titulo: r.get('title'), descricao: r.get('description') }
            },
          },
        ],
      })
    }
  },
  (app) => {
    // Reverso: remove o agente se existir
    try {
      $ai.agents.get('course-agent')
      $ai.agents.undefine('course-agent')
    } catch (err) {}
  },
)
