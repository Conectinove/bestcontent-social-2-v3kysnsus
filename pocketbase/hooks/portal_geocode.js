// =========================================================================
// Endpoint: geocodificação para o bloco de MAPA do portal (pedido
// "adicionar bloco de mapa"). Resolve um endereço em texto livre para
// lat/lng via OpenStreetMap Nominatim — feito no servidor para não expor
// fetch hand-rolled no cliente e para respeitar a policy do Nominatim
// (User-Agent identificável). Sem chave de API.
//
// POST /backend/v1/portals/geocode  { address: "Av. Paulista 1000, São Paulo" }
//  -> { lat, lng, label }  |  422 quando o endereço não resolve
//
// Toda lógica é inline no callback (limitação de scoping do JSVM).
// =========================================================================
routerAdd(
  'POST',
  '/backend/v1/portals/geocode',
  (e) => {
    const userId = e.auth?.id
    if (!userId) return e.unauthorizedError('Autenticação necessária.')
    const body = e.requestInfo().body || {}
    const address = String(body.address || '').trim()
    if (!address) return e.badRequest('Informe um endereço para buscar.')

    // Nominatim exige um User-Agent identificável (política de uso).
    const res = $http.send({
      url:
        'https://nominatim.openstreetmap.org/search?format=json&limit=1&accept-language=pt-BR&q=' +
        encodeURIComponent(address),
      method: 'GET',
      headers: {
        'User-Agent': 'MidiaViva-Portal/1.0 (contato@midiaviva.app)',
        'Accept-Language': 'pt-BR,pt;q=0.9',
      },
      timeout: 12,
    })

    let hits = []
    try {
      hits = res.body ? JSON.parse(res.body) : res.json || []
    } catch (_) {
      hits = []
    }
    if (!Array.isArray(hits) || hits.length === 0) {
      return e.json(422, {
        error:
          'Não encontramos esse endereço. Tente incluir cidade/estado ou cole o link do OpenStreetMap.',
      })
    }

    const hit = hits[0]
    const lat = parseFloat(hit.lat)
    const lng = parseFloat(hit.lon)
    if (isNaN(lat) || isNaN(lng)) {
      return e.json(422, { error: 'Resposta inválida do serviço de mapas. Tente novamente.' })
    }

    return e.json(200, { lat, lng, label: String(hit.display_name || '') })
  },
  $apis.requireAuth(),
)
