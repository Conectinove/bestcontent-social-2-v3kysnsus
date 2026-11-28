/**
 * Reexporta o cliente PocketBase em `@/lib/client` com DUPLO EXPORT + guarda.
 *
 * Regressão recorrente deste projeto (v0.0.179…v0.0.341, ~12×): módulos
 * importam { pb } nomeado de '@/lib/client' e o arquivo some ou perde o
 * export nomeado → build quebra. Este arquivo mantém SEMPRE as duas formas:
 *
 *   import pb from '@/lib/client'         // default
 *   import { pb } from '@/lib/client'     // nomeado
 *
 * A fonte única continua sendo src/lib/pocketbase/client.ts — nunca
 * reinstanciar o PocketBase aqui.
 */
import pocketbase from '@/lib/pocketbase/client'

if (!pocketbase) {
  // Nunca deve acontecer — guarda contra uma futura perda do export na fonte.
  throw new Error(
    'src/lib/pocketbase/client.ts não exportou o cliente PocketBase (nem default, nem nomeado). Restaure o duplo export.',
  )
}

const pb = pocketbase

export { pb }
export default pb
