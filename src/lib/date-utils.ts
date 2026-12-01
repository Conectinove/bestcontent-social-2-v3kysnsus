/** Converte uma Date local (fuso do navegador) para 'yyyy-mm-dd'. */
export function localeDateToIso(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/** Converte 'yyyy-mm-dd' (ou ISO completo) para Date local (meio-dia, evita borda de fuso). */
export function isoToLocaleDate(iso: string): Date | undefined {
  if (!iso) return undefined
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  if (!m) {
    const d = new Date(iso)
    return Number.isNaN(d.getTime()) ? undefined : d
  }
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0)
}
