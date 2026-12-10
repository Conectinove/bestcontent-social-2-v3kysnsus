/** Hashtags extraídas de uma legenda (util de TikTok package e publicação). */

/** Extrai hashtags de uma legenda (sem duplicatas, máx 10). */
export function extractHashtags(caption: string): string[] {
  const found = String(caption || '').match(/#[\p{L}\p{N}_]+/gu) || []
  const uniq: string[] = []
  for (const h of found) {
    const key = h.toLowerCase()
    if (!uniq.includes(key)) uniq.push(key)
  }
  return uniq.slice(0, 10)
}
