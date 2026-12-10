/**
 * Geração de imagens por IA (MidiaViva).
 *
 * Rota: POST /backend/v1/ai/image-generate (hook ai_image_generate.js,
 * requireAuth — dono do post só se identifica pelo token, sem userId no body).
 * Histórico: coleção ai_image_generations (migration 0204) — leitura só do
 * dono pela regra `user = @request.auth.id`.
 */
import pb from '@/lib/pocketbase/client'

export interface AiImageGeneration {
  id: string
  prompt: string
  styleHint: string
  size: string
  url: string
  created: string
}

export interface GenerateImageInput {
  prompt: string
  size?: string
  styleHint?: string
}

export interface GenerateImageResult {
  success: boolean
  id: string
  prompt: string
  url: string
  created: string
  persisted?: boolean
  error?: string
}

/** Sugestões de estilo oferecidas na UI (mesmas chaves do hook). */
export const AI_IMAGE_STYLES: { value: string; label: string }[] = [
  { value: '', label: 'Sem estilo (direto do prompt)' },
  { value: 'photorealistic', label: 'Fotorrealista' },
  { value: 'illustration', label: 'Ilustração' },
  { value: 'minimal', label: 'Minimalista' },
  { value: 'bold', label: 'Ousado / alto contraste' },
  { value: 'product', label: 'Produto (estúdio)' },
]

export const AI_IMAGE_SIZES: { value: string; label: string }[] = [
  { value: '1024x1024', label: 'Quadrado 1:1' },
  { value: '1024x1536', label: 'Vertical 2:3' },
  { value: '1536x1024', label: 'Horizontal 3:2' },
]

/** Gera uma imagem (conta do dono, server-side) e devolve o registro salvo. */
export async function generateAiImage(input: GenerateImageInput): Promise<GenerateImageResult> {
  return pb.send<GenerateImageResult>('/backend/v1/ai/image-generate', {
    method: 'POST',
    body: JSON.stringify({
      prompt: input.prompt,
      size: input.size || '1024x1024',
      styleHint: input.styleHint || '',
    }),
  })
}

/** Histórico de imagens geradas pelo usuário logado (só o próprio, limit). */
export async function listMyAiImages(limit = 24): Promise<AiImageGeneration[]> {
  const res = await pb.collection('ai_image_generations').getList<AiImageGeneration>(1, limit, {
    sort: '-created',
  })
  return res.items
}
