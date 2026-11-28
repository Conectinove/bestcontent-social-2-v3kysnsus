import pb, { pb as pbNamed } from '@/lib/pocketbase/client'
// GUARDA: manter o duplo export (default + nomeado pb) — regressão já ocorreu 15+ vezes.
void pbNamed

const client = pbNamed || pb

const BASE = import.meta.env.VITE_POCKETBASE_URL || ''

export interface PortalColors {
  accentColor: string
  bgColor: string
  textColor: string
  buttonColor: string
}

/** Registro do portal como o painel usa (id do portal + token público). */
export interface BrandPortalRecord {
  portalId: string
  token: string
  published: boolean
  brandName?: string
  accentColor?: string
  bgColor?: string
  textColor?: string
  buttonColor?: string
  logoUrl?: string
  gaMeasurementId?: string
  /** Google Tag Manager (migration 0122) — vazio = sem GTM. */
  gtmContainerId?: string
}

/* ------------------------------------------------------------------ */
/* Link público / embed                                                */
/* ------------------------------------------------------------------ */

export function buildPortalUrl(token: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : BASE || ''
  return `${origin}/portal/${token}`
}

export function buildPortalEmbedCode(token: string): string {
  const url = buildPortalUrl(token)
  return `<iframe src="${url}" width="100%" height="800" frameborder="0" style="border:0;border-radius:12px"></iframe>`
}

/* ------------------------------------------------------------------ */
/* CRUD do portal (rota POST/DELETE /backend/v1/portals/share)         */
/* ------------------------------------------------------------------ */

/** Gera (ou renova) o portal público da marca — rota autenticada do hook. */
export async function createBrandPortal(
  brandId: string,
): Promise<{ token: string; portalId: string; regenerated: boolean }> {
  const res = await client.send<{ token?: string; portalId?: string; regenerated?: boolean }>(
    '/backend/v1/portals/share',
    { method: 'POST', body: { brandId } },
  )
  return {
    token: res?.token || '',
    portalId: res?.portalId || '',
    regenerated: Boolean(res?.regenerated),
  }
}

/** Revoga o link público do portal (share_token volta a vazio). */
export async function revokeBrandPortal(portalId: string): Promise<void> {
  await client.send(`/backend/v1/portals/share/${encodeURIComponent(portalId)}`, {
    method: 'DELETE',
  })
}

/** Busca o portal da marca pelo id (uso no painel, autenticado direto na coleção). */
export async function getBrandPortal(brandId: string): Promise<BrandPortalRecord | null> {
  try {
    const rec = (await client
      .collection('brand_portals')
      .getFirstListItem(`brand="${brandId}" && published=true`)) as Record<string, unknown>
    return mapPortalRecord(rec)
  } catch {
    return null
  }
}

function mapPortalRecord(rec: Record<string, unknown>): BrandPortalRecord {
  const id = String(rec.id || '')
  const logoFile = String(rec.logo_file || '')
  const logoUrl = logoFile ? `${BASE}/api/files/brand_portals/${id}/${logoFile}` : ''
  const snapshot = safeSnapshot(rec.theme_snapshot)
  return {
    portalId: id,
    token: String(rec.share_token || ''),
    published: Boolean(rec.published),
    bgColor: String(rec.bg_color || snapshot.bg_color || ''),
    textColor: String(rec.text_color || snapshot.text_color || ''),
    buttonColor: String(rec.button_color || snapshot.button_color || ''),
    logoUrl,
    gaMeasurementId: String(rec.ga_measurement_id || ''),
    gtmContainerId: String(rec.gtm_container_id || ''),
    accentColor: String(snapshot.accent_color || ''),
  }
}

function safeSnapshot(raw: unknown): Record<string, string> {
  if (!raw) return {}
  if (typeof raw === 'object') return raw as Record<string, string>
  try {
    return JSON.parse(String(raw)) as Record<string, string>
  } catch {
    return {}
  }
}

/* ------------------------------------------------------------------ */
/* Leitura pública (rota GET /backend/v1/portals/share/{token})        */
/* ------------------------------------------------------------------ */

export interface PublicPortalData {
  id: string
  brandId: string
  brandName: string
  description: string
  logoUrl: string
  accentColor: string
  bgColor: string
  textColor: string
  buttonColor: string
  gaMeasurementId: string
  gtmContainerId: string
  website: string
  /** SEO global do portal (migration 0133) — padrão para páginas sem SEO próprio. */
  globalSeo: PortalGlobalSeo
  /** Tema global do portal (migration 0134) — fonte e cores padrão das páginas. */
  globalTheme: PortalGlobalTheme
}

/** GET público pelo token — devolve marca + cores + logo + GA do portal. */
export async function getPortalByToken(token: string): Promise<PublicPortalData> {
  const res = await client.send<Record<string, unknown>>(
    `/backend/v1/portals/share/${encodeURIComponent(token)}`,
    { method: 'GET' },
  )
  return {
    id: String(res?.portal_id || ''),
    brandId: String(res?.brand_id || ''),
    brandName: String(res?.name || 'Portal'),
    description: String(res?.description || ''),
    logoUrl: String(res?.logo || ''),
    accentColor: String(res?.accent_color || ''),
    bgColor: String(res?.bg_color || ''),
    textColor: String(res?.text_color || ''),
    buttonColor: String(res?.button_color || ''),
    gaMeasurementId: String(res?.ga_measurement_id || ''),
    gtmContainerId: String(res?.gtm_container_id || ''),
    website: String(res?.website || ''),
    globalSeo: parseGlobalSeo(res?.global_seo),
    globalTheme: parseGlobalTheme(res?.global_theme),
  }
}

/* ------------------------------------------------------------------ */
/* Cores por marca (rota POST /backend/v1/portals/theme)               */
/* ------------------------------------------------------------------ */

/** Salva as cores do portal da marca — accent grava na marca, extras no portal. */
export async function setBrandThemeColor(
  brandId: string,
  accentColor: string,
  extras?: Partial<Omit<PortalColors, 'accentColor'>>,
): Promise<string> {
  const res = await client.send<{ accent_color?: string } & Record<string, string>>(
    '/backend/v1/portals/theme',
    {
      method: 'POST',
      body: {
        brandId,
        accentColor,
        bgColor: extras?.bgColor || '',
        textColor: extras?.textColor || '',
        buttonColor: extras?.buttonColor || '',
      },
    },
  )
  return res?.accent_color || accentColor
}

/** Lê a cor de destaque atual da marca (fallback pro preset do painel). */
export async function getBrandThemeColor(brandId: string): Promise<string> {
  try {
    const rec = (await client.collection('brands').getOne(brandId, {
      fields: 'accent_color',
    })) as { accent_color?: string }
    return rec?.accent_color || ''
  } catch {
    return ''
  }
}

/* ------------------------------------------------------------------ */
/* Logo por marca (upload direto no PocketBase, file field logo_file)  */
/* ------------------------------------------------------------------ */

/** Envia o logo do portal (file field `logo_file` em brand_portals). */
export async function uploadPortalLogo(portalId: string, file: File) {
  const form = new FormData()
  form.append('logo_file', file)
  return client.collection('brand_portals').update(portalId, form)
}

/** Remove o logo do portal (campo volta a vazio; a URL antiga deixa de existir). */
export async function removePortalLogo(portalId: string) {
  return client.collection('brand_portals').update(portalId, { logo_file: null })
}

/* ------------------------------------------------------------------ */
/* Google Analytics do portal público                                  */
/* ------------------------------------------------------------------ */

/** Valida formato G-XXXXXXXXXX ou UA-XXXXXXXX-X — retorna null se inválido. */
export function validateGaMeasurementId(gaId: string): string | null {
  const raw = gaId.trim()
  if (!raw) return '' // vazio = remover o script
  if (/^G-[A-Z0-9]{6,12}$/i.test(raw) || /^UA-\d{4,10}-\d{1,4}$/i.test(raw)) return raw
  return null
}

/** Salva o Measurement ID do Google Analytics (vazio remove o script). */
export async function savePortalGaId(portalId: string, gaId: string) {
  return client.collection('brand_portals').update(portalId, { ga_measurement_id: gaId.trim() })
}

/** Valida o ID do contêiner do GTM (GTM-XXXXXX); null = válido. */
export function validateGtmContainerId(gtmId: string): string | null {
  const raw = (gtmId || '').trim()
  if (!raw) return null // vazio = remover (válido)
  return /^GTM-[A-Z0-9]{5,10}$/i.test(raw) ? null : 'Formato esperado: GTM-XXXXXX.'
}

/** Salva (ou remove, com '') o ID do Google Tag Manager do portal. */
export async function savePortalGtmId(portalId: string, gtmId: string) {
  return client.collection('brand_portals').update(portalId, { gtm_container_id: gtmId.trim() })
}

/* ------------------------------------------------------------------ */
/* SEO global do portal (migration 0133 — campo json global_seo)       */
/* ------------------------------------------------------------------ */

export interface PortalGlobalSeo {
  title?: string
  description?: string
  robotsNoindex?: boolean
}

function parseGlobalSeo(raw: unknown): PortalGlobalSeo {
  let obj: Record<string, unknown> = {}
  if (raw && typeof raw === 'object') {
    obj = raw as Record<string, unknown>
  } else if (typeof raw === 'string' && raw.trim()) {
    try {
      obj = JSON.parse(raw) as Record<string, unknown>
    } catch {
      obj = {}
    }
  }
  return {
    title: String(obj.title || ''),
    description: String(obj.description || ''),
    robotsNoindex: Boolean(obj.robotsNoindex),
  }
}

/** Lê o SEO global do portal (campo json global_seo em brand_portals). */
export async function getPortalGlobalSeo(portalId: string): Promise<PortalGlobalSeo> {
  try {
    const rec = (await client.collection('brand_portals').getOne(portalId, {
      fields: 'global_seo',
    })) as Record<string, unknown>
    return parseGlobalSeo(rec?.global_seo)
  } catch {
    return {}
  }
}

/** Grava o SEO global do portal (título ≤80, descrição ≤200, robots). */
export async function savePortalGlobalSeo(
  portalId: string,
  seo: PortalGlobalSeo,
): Promise<PortalGlobalSeo> {
  const payload = {
    title: (seo.title || '').trim().slice(0, 80),
    description: (seo.description || '').trim().slice(0, 200),
    robotsNoindex: Boolean(seo.robotsNoindex),
  }
  await client.collection('brand_portals').update(portalId, { global_seo: payload })
  return payload
}

/* ------------------------------------------------------------------ */
/* Tema global do portal (migration 0134 — campo json global_theme)    */
/* ------------------------------------------------------------------ */

export interface PortalGlobalTheme {
  fontFamily?: string
  accentColor?: string
  bgColor?: string
  textColor?: string
}

function parseGlobalTheme(raw: unknown): PortalGlobalTheme {
  let obj: Record<string, unknown> = {}
  if (raw && typeof raw === 'object') {
    obj = raw as Record<string, unknown>
  } else if (typeof raw === 'string' && raw.trim()) {
    try {
      obj = JSON.parse(raw) as Record<string, unknown>
    } catch {
      obj = {}
    }
  }
  return {
    fontFamily: String(obj.fontFamily || ''),
    accentColor: String(obj.accentColor || ''),
    bgColor: String(obj.bgColor || ''),
    textColor: String(obj.textColor || ''),
  }
}

/** Lê o tema global do portal (campo json global_theme em brand_portals). */
export async function getPortalGlobalTheme(portalId: string): Promise<PortalGlobalTheme> {
  try {
    const rec = (await client.collection('brand_portals').getOne(portalId, {
      fields: 'global_theme',
    })) as Record<string, unknown>
    return parseGlobalTheme(rec?.global_theme)
  } catch {
    return {}
  }
}

/** Grava o tema global do portal (fontFamily, accentColor, bgColor, textColor). */
export async function savePortalGlobalTheme(
  portalId: string,
  theme: PortalGlobalTheme,
): Promise<PortalGlobalTheme> {
  const payload: PortalGlobalTheme = {
    fontFamily: (theme.fontFamily || '').trim().slice(0, 100),
    accentColor: (theme.accentColor || '').trim().slice(0, 32),
    bgColor: (theme.bgColor || '').trim().slice(0, 32),
    textColor: (theme.textColor || '').trim().slice(0, 32),
  }
  await client.collection('brand_portals').update(portalId, { global_theme: payload })
  return payload
}
