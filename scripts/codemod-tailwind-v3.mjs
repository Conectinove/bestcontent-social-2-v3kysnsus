// Codemod TEMPORÁRIO: converte classes Tailwind v4 inválidas (projeto é Tailwind v3)
// para os equivalentes v3 já validados nas rodadas 0.0.462/0.0.463.
// Idempotente: em execução subsequente não altera nada. Será removido após a rodada.
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = join(process.cwd(), 'src')
const EXTENSIONS = ['.tsx', '.ts', '.css']

// Ordem importa: variantes mais longas primeiro para evitar colisão de prefixo.
const RULES = [
  // Ordem: variantes compostas (drop-*, backdrop-*) antes das simples
  // para que `drop-shadow-2xs` não seja capturado pela regra `shadow-2xs`.
  [/drop-shadow-2xs/g, 'drop-shadow-sm'],
  [/drop-shadow-xs/g, 'drop-shadow-sm'],
  [/backdrop-blur-2xs/g, 'backdrop-blur-sm'],
  [/backdrop-blur-xs/g, 'backdrop-blur-sm'],
  [/blur-2xs/g, 'blur-sm'],
  [/(?<![-\w])shadow-2xs/g, 'shadow-subtle'],
  [/(?<![-\w])shadow-xs/g, 'shadow-subtle'],
  [/rounded-xs/g, 'rounded-sm'],
  [/outline-hidden/g, 'outline-none'],
  [/([mp][trblxy]?)-0\.2\b/g, '$1-0.5'],
  [/\bgap-0\.2\b/g, 'gap-0.5'],
  [/h-8\.5\b/g, 'h-9'],
  [/w-8\.5\b/g, 'w-9'],
  [/w-4\.5\b/g, 'w-5'],
  [/h-4\.5\b/g, 'h-5'],
  [/\b((?:sm:|md:|lg:|xl:)?w)-18\b/g, '$1-20'],
  [/\b((?:sm:|md:|lg:|xl:)?h)-18\b/g, '$1-20'],
  [/\b((?:sm:|md:|lg:|xl:)?w)-22\b/g, '$1-24'],
  [/\b((?:sm:|md:|lg:|xl:)?h)-22\b/g, '$1-24'],
  [/\b((?:sm:|md:|lg:|xl:)?w)-88\b/g, '$1-96'],
  [/\b((?:sm:|md:|lg:|xl:)?h)-88\b/g, '$1-96'],
  [/\bscale-102\b/g, 'scale-105'],
  [/\bring-3\b/g, 'ring-2'],
]

function walk(dir) {
  const out = []
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    const st = statSync(full)
    if (st.isDirectory()) out.push(...walk(full))
    else if (EXTENSIONS.some((e) => entry.endsWith(e))) out.push(full)
  }
  return out
}

let totalFiles = 0
let totalReplacements = 0
for (const file of walk(ROOT)) {
  const before = readFileSync(file, 'utf8')
  let after = before
  let count = 0
  for (const [pattern, replacement] of RULES) {
    after = after.replace(pattern, (match, p1) => {
      count++
      return p1 ? replacement.replace('$1', p1) : replacement
    })
  }
  if (after !== before) {
    writeFileSync(file, after)
    totalFiles++
    totalReplacements += count
    console.log(`[codemod] ${file.replace(ROOT, 'src')}: ${count} classe(s) convertida(s)`)
  }
}
console.log(`[codemod] concluído: ${totalReplacements} substituições em ${totalFiles} arquivo(s)`)
