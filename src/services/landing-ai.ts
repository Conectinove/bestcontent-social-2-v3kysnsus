// Geração de landing page completa via agente nativo "studio-agent"
// (mesma rota de chat, sem endpoint hand-rolled novo — padrão de labs-ai.ts).
import { ClientResponseError } from 'pocketbase'
import pb, { pb as pbNamed } from '@/lib/pocketbase/client'
// GUARDA: manter o duplo export (default + nomeado pb) — regressão recorrente.
void pbNamed
import { sendStudioAgentChat } from './studio-agent'
import type { LandingSection, LandingSectionKind } from './landing-pages'

const JSON_RULE = ' Responda SOMENTE com um JSON válido (sem markdown, sem texto fora do JSON).'

function extractJson<T>(raw: string): T {
  const cleaned = raw
    .replace(/```json/gi, '')
    .replace(/```/g, '')
    .trim()
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('A resposta da IA não veio no formato esperado. Tente gerar de novo.')
  }
  try {
    return JSON.parse(cleaned.slice(start, end + 1)) as T
  } catch {
    throw new Error('A resposta da IA veio corrompida (JSON inválido). Tente gerar de novo.')
  }
}

const VALID_KINDS: LandingSectionKind[] = [
  'hero',
  'benefits',
  'social-proof',
  'testimonials',
  'faq',
  'cta',
  'capture-form',
]

function normalizeSections(raw: unknown): LandingSection[] {
  if (!Array.isArray(raw)) return []
  const out: LandingSection[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const s = item as Partial<LandingSection> & { type?: string }
    const kind = s.type as LandingSectionKind
    if (!VALID_KINDS.includes(kind) || !s.heading?.trim()) continue
    out.push({
      id: `sec-${Math.random().toString(36).slice(2, 9)}`,
      type: kind,
      heading: s.heading.trim(),
      subheading: s.subheading?.trim() || '',
      items: Array.isArray(s.items) ? s.items.slice(0, 6) : [],
      stats: Array.isArray(s.stats) ? s.stats.slice(0, 6) : [],
      image: s.image?.trim() || '',
      ctaLabel: s.ctaLabel?.trim() || '',
      ctaUrl: s.ctaUrl?.trim() || '',
      buttonColor: s.buttonColor?.trim() || '',
    })
  }
  return out
}

export interface LandingBriefing {
  product: string
  audience: string
  tone: string
}

/** Gera a estrutura completa da landing a partir do briefing. */
export async function generateLandingStructure(
  briefing: LandingBriefing,
): Promise<{ title: string; sections: LandingSection[] }> {
  const message = `[Gerador de Landing Pages] Crie a estrutura completa de uma landing page de ALTA CONVERSÃO, em português do Brasil.
Produto/oferta: ${briefing.product}
Público-alvo: ${briefing.audience}
Tom de voz: ${briefing.tone || 'profissional e persuasivo'}

Devolva {"title": "título curto da página (até 80 caracteres)", "sections": [ ... ]} com as seções NA ORDEM de conversão:
1. {"type":"hero","heading":"headline forte","subheading":"subtítulo com benefício principal","ctaLabel":"texto do botão","ctaUrl":"#capture","image":"descrição curta em inglês da imagem (ex: modern office team)","buttonColor":""}
2. {"type":"benefits","heading":"título","items":[{"title":"benefício","text":"explicação"}]} com 3 a 4 itens
3. {"type":"social-proof","heading":"título","stats":[{"label":"métrica","value":"número"}]} com 3 stats
4. {"type":"testimonials","heading":"título","items":[{"title":"nome da pessoa","text":"depoimento"}]} com 2 a 3 itens
5. {"type":"faq","heading":"perguntas frequentes","items":[{"title":"pergunta","text":"resposta"}]} com 4 a 5 itens
6. {"type":"capture-form","heading":"chamada para captura","subheading":"o que a pessoa recebe ao se cadastrar","ctaLabel":"texto do botão"}
Opcional (se fizer sentido): {"type":"cta","heading":"chamada final","ctaLabel":"texto do botão","ctaUrl":"#capture"} entre testimonials e capture-form.
Use textos persuasivos, específicos ao produto e sem lorem ipsum.${JSON_RULE}`

  let raw: string
  try {
    const result = await sendStudioAgentChat(message)
    raw = result.content
  } catch (err) {
    if (err instanceof ClientResponseError) {
      if (!err.status || err.status === 0) {
        throw new Error('Não foi possível falar com a IA. Verifique sua conexão e tente novamente.')
      }
      throw new Error(
        `O serviço de IA respondeu com erro (${err.status}). Tente novamente em instantes.`,
      )
    }
    throw err
  }
  const data = extractJson<{ title?: string; sections?: unknown }>(raw)
  const sections = normalizeSections(data.sections)
  if (!data.title?.trim() || sections.length === 0) {
    throw new Error(
      'A IA não retornou uma landing completa. Ajuste o briefing e tente gerar de novo.',
    )
  }
  return { title: data.title.trim().slice(0, 80), sections }
}
