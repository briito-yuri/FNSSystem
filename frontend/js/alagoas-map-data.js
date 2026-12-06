/**
 * Geometria vetorial oficial do Mapa Coroplético de Alagoas (21 regiões · 102 municípios)
 * e Bandeira de Alagoas extraídos diretamente do FigCraft `V7.1.6 · Alagoas × Portfólio`
 * e `V7.1.3 · Animações`.
 *
 * REGRA DE DOMÍNIO INVIOLÁVEL:
 * O Fundo Estadual de Saúde (`AL`) é estritamente separado do Município de Maceió (`2704302`).
 * `AL` não pertence a nenhum polígono municipal e deve ser exibido no card lateral ("Fora do Mapa Municipal").
 */

/** ViewBox completo do canvas do mapa na aba 01 Visão Geral (com grade, bússola, callouts e inset AL). */
export const ALAGOAS_MAP_VIEWBOX = '0 0 792 366';

/** ViewBox ajustado exclusivamente ao contorno de Alagoas (ideal para o mini-mapa da aba 02 Município e Mobile M01). */
export const ALAGOAS_MAP_TIGHT_VIEWBOX = '28 56 524 268';

/** Sombra rígida deslocada Neo-Pop do contorno completo de Alagoas (extraída de `Map AL Offset Shadow`). */
export const ALAGOAS_MAP_SHADOW_PATH = "M 59.8 131.52 L 118.1 111.64 L 181.7 105.96 L 240.0 114.48 L 303.6 105.96 L 367.2 97.44 L 430.8 83.24 L 489.1 71.88 L 542.1 77.56 L 520.9 117.32 L 483.8 151.4 L 446.7 179.8 L 414.9 211.04 L 383.1 242.28 L 356.6 273.52 L 319.5 313.28 L 282.4 293.4 L 245.3 270.68 L 202.9 250.8 L 149.9 233.76 L 96.9 211.04 L 43.9 182.64 Z";

/** Escala coroplética oficial V7.1.6 (4 faixas azuis + Dourado exclusivo para Maceió/destaque). */
export const ALAGOAS_MAP_CHOROPLETH_SCALE = Object.freeze([
  { id: 'faixa-1', label: '<2mi', minCentavos: 0, maxCentavos: 200_000_000, fill: '#DCEAF7' },
  { id: 'faixa-2', label: '2–6mi', minCentavos: 200_000_000, maxCentavos: 600_000_000, fill: '#94C1E8' },
  { id: 'faixa-3', label: '6–20mi', minCentavos: 600_000_000, maxCentavos: 2_000_000_000, fill: '#1D70B8' },
  { id: 'faixa-4', label: '>20mi', minCentavos: 2_000_000_000, maxCentavos: Number.POSITIVE_INFINITY, fill: '#142B5B' },
]);

export const ALAGOAS_MAP_COLORS = Object.freeze({
  canvasBg: '#F7F2E4',
  gridLine: '#E2D9C2',
  shadow: '#22281E',
  stroke: '#22281E',
  capitalHighlight: '#DEB03C',
  hoverHighlight: '#DEB03C',
  emptyFill: '#EFE8D5',
  geoLabel: '#64748B',
});

/** Rótulos geográficos fixos no canvas completo (792×366). */
export const ALAGOAS_MAP_GEO_LABELS = Object.freeze([
  { id: 'sertao', text: 'SERTÃO', x: 54, y: 26 },
  { id: 'agreste', text: 'AGRESTE', x: 254, y: 26 },
  { id: 'litoral', text: 'LITORAL · ATLÂNTICO', x: 614, y: 26 },
  { id: 'sao-francisco', text: 'RIO SÃO FRANCISCO', x: 22, y: 350 },
]);

/** Coordenadas dos 4 callouts principais do mapa desktop (Maceió, Santana do Ipanema, Arapiraca, São Miguel dos Campos). */
export const ALAGOAS_MAP_CALLOUTS = Object.freeze([
  {
    regiaoId: 'maceio',
    codigoIbge: '2704302',
    pin: { x: 446, y: 156.76, r: 6, core: '#142B5B' },
    line: 'M 454 154.76 L 550 82 L 574 82',
    box: { x: 574, y: 56, width: 204, height: 54 },
    variant: 'hero',
  },
  {
    regiaoId: 'santana-do-ipanema',
    codigoIbge: '2708006',
    pin: { x: 202.2, y: 136.88, r: 4.5, core: '#1D70B8' },
    line: 'M 202.2 129.88 L 202.2 58 L 206 58',
    box: { x: 20, y: 40, width: 186, height: 42 },
    variant: 'light',
  },
  {
    regiaoId: 'arapiraca',
    codigoIbge: '2700300',
    pin: { x: 292.3, y: 185.16, r: 5, core: '#DEB03C' },
    line: 'M 286.3 191.16 L 230 290 L 204 290',
    box: { x: 20, y: 268, width: 184, height: 46 },
    variant: 'light',
  },
  {
    regiaoId: 'sao-miguel-dos-campos',
    codigoIbge: '2708600',
    pin: { x: 371.8, y: 207.88, r: 5, core: '#DEB03C' },
    line: 'M 371.8 214.88 L 371.8 312',
    box: { x: 292, y: 312, width: 194, height: 42 },
    variant: 'light',
  },
]);

/** 21 polígonos reais de Alagoas extraídos do FigCraft V7.1.6 com cobertura total dos 102 municípios. */
export const ALAGOAS_MAP_REGIONS = Object.freeze([
  {
    "id": "delmiro-gouveia",
    "nome": "Delmiro Gouveia",
    "mesorregiao": "Sertão",
    "isCapital": false,
    "destaquePrincipal": "2702405",
    "municipiosIbge": [
      "2702405",
      "2700102",
      "2706422",
      "2705804",
      "2707107"
    ],
    "centroid": {
      "x": 78.41,
      "y": 154.43
    },
    "path": "M 53.8 125.52 L 112.1 105.64 L 106.8 162.44 L 90.9 205.04 L 37.9 176.64 Z"
  },
  {
    "id": "alto-sertao",
    "nome": "Alto Sertão",
    "mesorregiao": "Sertão",
    "isCapital": false,
    "destaquePrincipal": "2705002",
    "municipiosIbge": [
      "2705002",
      "2703304",
      "2701605",
      "2706109",
      "2704609",
      "2707206"
    ],
    "centroid": {
      "x": 142.21,
      "y": 134.12
    },
    "path": "M 112.1 105.64 L 175.7 99.96 L 170.4 168.12 L 106.8 162.44 Z"
  },
  {
    "id": "pao-de-acucar",
    "nome": "Pão de Açúcar",
    "mesorregiao": "Sertão",
    "isCapital": false,
    "destaquePrincipal": "2706406",
    "municipiosIbge": [
      "2706406",
      "2708402",
      "2706208",
      "2701803",
      "2708956",
      "2705408"
    ],
    "centroid": {
      "x": 129.79,
      "y": 191.02
    },
    "path": "M 106.8 162.44 L 170.4 168.12 L 143.9 227.76 L 90.9 205.04 Z"
  },
  {
    "id": "santana-do-ipanema",
    "nome": "Santana do Ipanema",
    "mesorregiao": "Sertão",
    "isCapital": false,
    "destaquePrincipal": "2708006",
    "municipiosIbge": [
      "2708006",
      "2702504",
      "2706000",
      "2705705",
      "2703403",
      "2704401"
    ],
    "centroid": {
      "x": 202.0,
      "y": 137.54
    },
    "path": "M 175.7 99.96 L 234.0 108.48 L 228.7 173.8 L 170.4 168.12 Z"
  },
  {
    "id": "batalha-traipu",
    "nome": "Batalha · Traipu",
    "mesorregiao": "Sertão / Agreste",
    "isCapital": false,
    "destaquePrincipal": "2700706",
    "municipiosIbge": [
      "2700706",
      "2709202",
      "2700904",
      "2703700",
      "2701209"
    ],
    "centroid": {
      "x": 201.14,
      "y": 204.81
    },
    "path": "M 170.4 168.12 L 228.7 173.8 L 271.1 202.2 L 196.9 244.8 L 143.9 227.76 Z"
  },
  {
    "id": "palmeira-dos-indios",
    "nome": "Palmeira dos Índios",
    "mesorregiao": "Agreste",
    "isCapital": false,
    "destaquePrincipal": "2706307",
    "municipiosIbge": [
      "2706307",
      "2702553",
      "2705309",
      "2703106",
      "2707602",
      "2706604",
      "2704906",
      "2700805",
      "2709004"
    ],
    "centroid": {
      "x": 263.5,
      "y": 134.61
    },
    "path": "M 234.0 108.48 L 297.6 99.96 L 297.6 153.92 L 228.7 173.8 Z"
  },
  {
    "id": "arapiraca",
    "nome": "Arapiraca",
    "mesorregiao": "Agreste",
    "isCapital": false,
    "destaquePrincipal": "2700300",
    "municipiosIbge": [
      "2700300",
      "2702355",
      "2702009",
      "2704104",
      "2702603",
      "2704203",
      "2709103"
    ],
    "centroid": {
      "x": 296.83,
      "y": 184.77
    },
    "path": "M 228.7 173.8 L 297.6 153.92 L 355.9 188.0 L 329.4 216.4 L 271.1 202.2 Z"
  },
  {
    "id": "girau-porto-real",
    "nome": "Girau · Porto Real",
    "mesorregiao": "Agreste / Baixo S. Francisco",
    "isCapital": false,
    "destaquePrincipal": "2702900",
    "municipiosIbge": [
      "2702900",
      "2701506",
      "2705903",
      "2708204",
      "2707503",
      "2708808",
      "2704005"
    ],
    "centroid": {
      "x": 265.5,
      "y": 233.86
    },
    "path": "M 271.1 202.2 L 329.4 216.4 L 302.9 247.64 L 239.3 264.68 L 196.9 244.8 Z"
  },
  {
    "id": "penedo",
    "nome": "Penedo",
    "mesorregiao": "Baixo São Francisco",
    "isCapital": false,
    "destaquePrincipal": "2706703",
    "municipiosIbge": [
      "2706703",
      "2703205"
    ],
    "centroid": {
      "x": 281.8,
      "y": 267.94
    },
    "path": "M 239.3 264.68 L 302.9 247.64 L 313.5 276.04 L 276.4 287.4 Z"
  },
  {
    "id": "piacabucu",
    "nome": "Piaçabuçu",
    "mesorregiao": "Litoral Sul",
    "isCapital": false,
    "destaquePrincipal": "2706802",
    "municipiosIbge": [
      "2706802",
      "2702702"
    ],
    "centroid": {
      "x": 313.5,
      "y": 286.93
    },
    "path": "M 276.4 287.4 L 313.5 276.04 L 350.6 267.52 L 313.5 307.28 Z"
  },
  {
    "id": "coruripe",
    "nome": "Coruripe",
    "mesorregiao": "Litoral Sul",
    "isCapital": false,
    "destaquePrincipal": "2702306",
    "municipiosIbge": [
      "2702306",
      "2709152",
      "2703759"
    ],
    "centroid": {
      "x": 336.1,
      "y": 246.77
    },
    "path": "M 329.4 216.4 L 377.1 236.28 L 350.6 267.52 L 313.5 276.04 L 302.9 247.64 Z"
  },
  {
    "id": "sao-miguel-dos-campos",
    "nome": "São Miguel dos Campos",
    "mesorregiao": "Litoral Sul",
    "isCapital": false,
    "destaquePrincipal": "2708600",
    "municipiosIbge": [
      "2708600",
      "2701407",
      "2700201",
      "2701001",
      "2707800"
    ],
    "centroid": {
      "x": 368.41,
      "y": 211.52
    },
    "path": "M 355.9 188.0 L 408.9 205.04 L 377.1 236.28 L 329.4 216.4 Z"
  },
  {
    "id": "marechal-deodoro",
    "nome": "Marechal Deodoro",
    "mesorregiao": "Litoral / Metropolitana",
    "isCapital": false,
    "destaquePrincipal": "2704708",
    "municipiosIbge": [
      "2704708",
      "2700607",
      "2702207",
      "2707909"
    ],
    "centroid": {
      "x": 401.83,
      "y": 187.17
    },
    "path": "M 408.9 173.8 L 440.7 173.8 L 408.9 205.04 L 355.9 188.0 Z"
  },
  {
    "id": "atalaia-pilar",
    "nome": "Atalaia · Pilar",
    "mesorregiao": "Zona da Mata / Metropolitana",
    "isCapital": false,
    "destaquePrincipal": "2700409",
    "municipiosIbge": [
      "2700409",
      "2706901",
      "2701308",
      "2701704",
      "2704807",
      "2708907"
    ],
    "centroid": {
      "x": 366.59,
      "y": 161.23
    },
    "path": "M 297.6 153.92 L 366.5 142.56 L 419.5 139.72 L 408.9 173.8 L 355.9 188.0 Z"
  },
  {
    "id": "vicosa",
    "nome": "Viçosa",
    "mesorregiao": "Zona da Mata",
    "isCapital": false,
    "destaquePrincipal": "2709400",
    "municipiosIbge": [
      "2709400",
      "2701902",
      "2707008",
      "2708105"
    ],
    "centroid": {
      "x": 330.53,
      "y": 122.36
    },
    "path": "M 297.6 99.96 L 361.2 91.44 L 366.5 142.56 L 297.6 153.92 Z"
  },
  {
    "id": "uniao-dos-palmares",
    "nome": "União dos Palmares",
    "mesorregiao": "Zona da Mata",
    "isCapital": false,
    "destaquePrincipal": "2709301",
    "municipiosIbge": [
      "2709301",
      "2703007",
      "2708303",
      "2701100",
      "2705507"
    ],
    "centroid": {
      "x": 390.59,
      "y": 105.94
    },
    "path": "M 361.2 91.44 L 424.8 77.24 L 419.5 111.32 L 366.5 142.56 Z"
  },
  {
    "id": "rio-largo",
    "nome": "Rio Largo",
    "mesorregiao": "Litoral / Metropolitana",
    "isCapital": false,
    "destaquePrincipal": "2707701",
    "municipiosIbge": [
      "2707701",
      "2705200"
    ],
    "centroid": {
      "x": 401.83,
      "y": 131.2
    },
    "path": "M 366.5 142.56 L 419.5 111.32 L 419.5 139.72 Z"
  },
  {
    "id": "porto-calvo",
    "nome": "Porto Calvo",
    "mesorregiao": "Litoral Norte / Mata",
    "isCapital": false,
    "destaquePrincipal": "2707305",
    "municipiosIbge": [
      "2707305",
      "2702108",
      "2705606",
      "2701357",
      "2703908",
      "2703502",
      "2703809"
    ],
    "centroid": {
      "x": 449.31,
      "y": 89.39
    },
    "path": "M 424.8 77.24 L 483.1 65.88 L 467.2 105.64 L 419.5 111.32 Z"
  },
  {
    "id": "sao-luis-do-quitunde",
    "nome": "São Luís do Quitunde",
    "mesorregiao": "Litoral Norte",
    "isCapital": false,
    "destaquePrincipal": "2708501",
    "municipiosIbge": [
      "2708501",
      "2702801",
      "2705101",
      "2706505",
      "2708709",
      "2700508",
      "2706448"
    ],
    "centroid": {
      "x": 460.72,
      "y": 124.24
    },
    "path": "M 419.5 111.32 L 467.2 105.64 L 514.9 111.32 L 477.8 145.4 L 419.5 139.72 Z"
  },
  {
    "id": "maragogi",
    "nome": "Maragogi",
    "mesorregiao": "Litoral Norte",
    "isCapital": false,
    "destaquePrincipal": "2704500",
    "municipiosIbge": [
      "2704500",
      "2703601",
      "2707404"
    ],
    "centroid": {
      "x": 500.54,
      "y": 88.28
    },
    "path": "M 483.1 65.88 L 536.1 71.56 L 514.9 111.32 L 467.2 105.64 Z"
  },
  {
    "id": "maceio",
    "nome": "Maceió",
    "mesorregiao": "Litoral · Capital",
    "isCapital": true,
    "destaquePrincipal": "2704302",
    "municipiosIbge": [
      "2704302"
    ],
    "centroid": {
      "x": 437.56,
      "y": 156.45
    },
    "path": "M 419.5 139.72 L 477.8 145.4 L 440.7 173.8 L 408.9 173.8 Z"
  }
]);

/** Lista oficial completa dos 102 municípios de Alagoas (IBGE 7 dígitos -> nome -> região do mapa). */
export const MUNICIPIOS_ALAGOAS = Object.freeze([
  {
    "codigoIbge": "2700102",
    "nome": "Água Branca",
    "regiaoId": "delmiro-gouveia",
    "mesorregiao": "Sertão"
  },
  {
    "codigoIbge": "2700201",
    "nome": "Anadia",
    "regiaoId": "sao-miguel-dos-campos",
    "mesorregiao": "Litoral Sul"
  },
  {
    "codigoIbge": "2700300",
    "nome": "Arapiraca",
    "regiaoId": "arapiraca",
    "mesorregiao": "Agreste"
  },
  {
    "codigoIbge": "2700409",
    "nome": "Atalaia",
    "regiaoId": "atalaia-pilar",
    "mesorregiao": "Zona da Mata / Metropolitana"
  },
  {
    "codigoIbge": "2700508",
    "nome": "Barra de Santo Antônio",
    "regiaoId": "sao-luis-do-quitunde",
    "mesorregiao": "Litoral Norte"
  },
  {
    "codigoIbge": "2700607",
    "nome": "Barra de São Miguel",
    "regiaoId": "marechal-deodoro",
    "mesorregiao": "Litoral / Metropolitana"
  },
  {
    "codigoIbge": "2700706",
    "nome": "Batalha",
    "regiaoId": "batalha-traipu",
    "mesorregiao": "Sertão / Agreste"
  },
  {
    "codigoIbge": "2700805",
    "nome": "Belém",
    "regiaoId": "palmeira-dos-indios",
    "mesorregiao": "Agreste"
  },
  {
    "codigoIbge": "2700904",
    "nome": "Belo Monte",
    "regiaoId": "batalha-traipu",
    "mesorregiao": "Sertão / Agreste"
  },
  {
    "codigoIbge": "2701001",
    "nome": "Boca da Mata",
    "regiaoId": "sao-miguel-dos-campos",
    "mesorregiao": "Litoral Sul"
  },
  {
    "codigoIbge": "2701100",
    "nome": "Branquinha",
    "regiaoId": "uniao-dos-palmares",
    "mesorregiao": "Zona da Mata"
  },
  {
    "codigoIbge": "2701209",
    "nome": "Cacimbinhas",
    "regiaoId": "batalha-traipu",
    "mesorregiao": "Sertão / Agreste"
  },
  {
    "codigoIbge": "2701308",
    "nome": "Cajueiro",
    "regiaoId": "atalaia-pilar",
    "mesorregiao": "Zona da Mata / Metropolitana"
  },
  {
    "codigoIbge": "2701357",
    "nome": "Campestre",
    "regiaoId": "porto-calvo",
    "mesorregiao": "Litoral Norte / Mata"
  },
  {
    "codigoIbge": "2701407",
    "nome": "Campo Alegre",
    "regiaoId": "sao-miguel-dos-campos",
    "mesorregiao": "Litoral Sul"
  },
  {
    "codigoIbge": "2701506",
    "nome": "Campo Grande",
    "regiaoId": "girau-porto-real",
    "mesorregiao": "Agreste / Baixo S. Francisco"
  },
  {
    "codigoIbge": "2701605",
    "nome": "Canapi",
    "regiaoId": "alto-sertao",
    "mesorregiao": "Sertão"
  },
  {
    "codigoIbge": "2701704",
    "nome": "Capela",
    "regiaoId": "atalaia-pilar",
    "mesorregiao": "Zona da Mata / Metropolitana"
  },
  {
    "codigoIbge": "2701803",
    "nome": "Carneiros",
    "regiaoId": "pao-de-acucar",
    "mesorregiao": "Sertão"
  },
  {
    "codigoIbge": "2701902",
    "nome": "Chã Preta",
    "regiaoId": "vicosa",
    "mesorregiao": "Zona da Mata"
  },
  {
    "codigoIbge": "2702009",
    "nome": "Coité do Nóia",
    "regiaoId": "arapiraca",
    "mesorregiao": "Agreste"
  },
  {
    "codigoIbge": "2702108",
    "nome": "Colônia Leopoldina",
    "regiaoId": "porto-calvo",
    "mesorregiao": "Litoral Norte / Mata"
  },
  {
    "codigoIbge": "2702207",
    "nome": "Coqueiro Seco",
    "regiaoId": "marechal-deodoro",
    "mesorregiao": "Litoral / Metropolitana"
  },
  {
    "codigoIbge": "2702306",
    "nome": "Coruripe",
    "regiaoId": "coruripe",
    "mesorregiao": "Litoral Sul"
  },
  {
    "codigoIbge": "2702355",
    "nome": "Craíbas",
    "regiaoId": "arapiraca",
    "mesorregiao": "Agreste"
  },
  {
    "codigoIbge": "2702405",
    "nome": "Delmiro Gouveia",
    "regiaoId": "delmiro-gouveia",
    "mesorregiao": "Sertão"
  },
  {
    "codigoIbge": "2702504",
    "nome": "Dois Riachos",
    "regiaoId": "santana-do-ipanema",
    "mesorregiao": "Sertão"
  },
  {
    "codigoIbge": "2702553",
    "nome": "Estrela de Alagoas",
    "regiaoId": "palmeira-dos-indios",
    "mesorregiao": "Agreste"
  },
  {
    "codigoIbge": "2702603",
    "nome": "Feira Grande",
    "regiaoId": "arapiraca",
    "mesorregiao": "Agreste"
  },
  {
    "codigoIbge": "2702702",
    "nome": "Feliz Deserto",
    "regiaoId": "piacabucu",
    "mesorregiao": "Litoral Sul"
  },
  {
    "codigoIbge": "2702801",
    "nome": "Flexeiras",
    "regiaoId": "sao-luis-do-quitunde",
    "mesorregiao": "Litoral Norte"
  },
  {
    "codigoIbge": "2702900",
    "nome": "Girau do Ponciano",
    "regiaoId": "girau-porto-real",
    "mesorregiao": "Agreste / Baixo S. Francisco"
  },
  {
    "codigoIbge": "2703007",
    "nome": "Ibateguara",
    "regiaoId": "uniao-dos-palmares",
    "mesorregiao": "Zona da Mata"
  },
  {
    "codigoIbge": "2703106",
    "nome": "Igaci",
    "regiaoId": "palmeira-dos-indios",
    "mesorregiao": "Agreste"
  },
  {
    "codigoIbge": "2703205",
    "nome": "Igreja Nova",
    "regiaoId": "penedo",
    "mesorregiao": "Baixo São Francisco"
  },
  {
    "codigoIbge": "2703304",
    "nome": "Inhapi",
    "regiaoId": "alto-sertao",
    "mesorregiao": "Sertão"
  },
  {
    "codigoIbge": "2703403",
    "nome": "Jacaré dos Homens",
    "regiaoId": "santana-do-ipanema",
    "mesorregiao": "Sertão"
  },
  {
    "codigoIbge": "2703502",
    "nome": "Jacuípe",
    "regiaoId": "porto-calvo",
    "mesorregiao": "Litoral Norte / Mata"
  },
  {
    "codigoIbge": "2703601",
    "nome": "Japaratinga",
    "regiaoId": "maragogi",
    "mesorregiao": "Litoral Norte"
  },
  {
    "codigoIbge": "2703700",
    "nome": "Jaramataia",
    "regiaoId": "batalha-traipu",
    "mesorregiao": "Sertão / Agreste"
  },
  {
    "codigoIbge": "2703759",
    "nome": "Jequiá da Praia",
    "regiaoId": "coruripe",
    "mesorregiao": "Litoral Sul"
  },
  {
    "codigoIbge": "2703809",
    "nome": "Joaquim Gomes",
    "regiaoId": "porto-calvo",
    "mesorregiao": "Litoral Norte / Mata"
  },
  {
    "codigoIbge": "2703908",
    "nome": "Jundiá",
    "regiaoId": "porto-calvo",
    "mesorregiao": "Litoral Norte / Mata"
  },
  {
    "codigoIbge": "2704005",
    "nome": "Junqueiro",
    "regiaoId": "girau-porto-real",
    "mesorregiao": "Agreste / Baixo S. Francisco"
  },
  {
    "codigoIbge": "2704104",
    "nome": "Lagoa da Canoa",
    "regiaoId": "arapiraca",
    "mesorregiao": "Agreste"
  },
  {
    "codigoIbge": "2704203",
    "nome": "Limoeiro de Anadia",
    "regiaoId": "arapiraca",
    "mesorregiao": "Agreste"
  },
  {
    "codigoIbge": "2704302",
    "nome": "Maceió",
    "regiaoId": "maceio",
    "mesorregiao": "Litoral · Capital"
  },
  {
    "codigoIbge": "2704401",
    "nome": "Major Isidoro",
    "regiaoId": "santana-do-ipanema",
    "mesorregiao": "Sertão"
  },
  {
    "codigoIbge": "2704500",
    "nome": "Maragogi",
    "regiaoId": "maragogi",
    "mesorregiao": "Litoral Norte"
  },
  {
    "codigoIbge": "2704609",
    "nome": "Maravilha",
    "regiaoId": "alto-sertao",
    "mesorregiao": "Sertão"
  },
  {
    "codigoIbge": "2704708",
    "nome": "Marechal Deodoro",
    "regiaoId": "marechal-deodoro",
    "mesorregiao": "Litoral / Metropolitana"
  },
  {
    "codigoIbge": "2704807",
    "nome": "Maribondo",
    "regiaoId": "atalaia-pilar",
    "mesorregiao": "Zona da Mata / Metropolitana"
  },
  {
    "codigoIbge": "2704906",
    "nome": "Mar Vermelho",
    "regiaoId": "palmeira-dos-indios",
    "mesorregiao": "Agreste"
  },
  {
    "codigoIbge": "2705002",
    "nome": "Mata Grande",
    "regiaoId": "alto-sertao",
    "mesorregiao": "Sertão"
  },
  {
    "codigoIbge": "2705101",
    "nome": "Matriz de Camaragibe",
    "regiaoId": "sao-luis-do-quitunde",
    "mesorregiao": "Litoral Norte"
  },
  {
    "codigoIbge": "2705200",
    "nome": "Messias",
    "regiaoId": "rio-largo",
    "mesorregiao": "Litoral / Metropolitana"
  },
  {
    "codigoIbge": "2705309",
    "nome": "Minador do Negrão",
    "regiaoId": "palmeira-dos-indios",
    "mesorregiao": "Agreste"
  },
  {
    "codigoIbge": "2705408",
    "nome": "Monteirópolis",
    "regiaoId": "pao-de-acucar",
    "mesorregiao": "Sertão"
  },
  {
    "codigoIbge": "2705507",
    "nome": "Murici",
    "regiaoId": "uniao-dos-palmares",
    "mesorregiao": "Zona da Mata"
  },
  {
    "codigoIbge": "2705606",
    "nome": "Novo Lino",
    "regiaoId": "porto-calvo",
    "mesorregiao": "Litoral Norte / Mata"
  },
  {
    "codigoIbge": "2705705",
    "nome": "Olho d'Água das Flores",
    "regiaoId": "santana-do-ipanema",
    "mesorregiao": "Sertão"
  },
  {
    "codigoIbge": "2705804",
    "nome": "Olho d'Água do Casado",
    "regiaoId": "delmiro-gouveia",
    "mesorregiao": "Sertão"
  },
  {
    "codigoIbge": "2705903",
    "nome": "Olho d'Água Grande",
    "regiaoId": "girau-porto-real",
    "mesorregiao": "Agreste / Baixo S. Francisco"
  },
  {
    "codigoIbge": "2706000",
    "nome": "Olivença",
    "regiaoId": "santana-do-ipanema",
    "mesorregiao": "Sertão"
  },
  {
    "codigoIbge": "2706109",
    "nome": "Ouro Branco",
    "regiaoId": "alto-sertao",
    "mesorregiao": "Sertão"
  },
  {
    "codigoIbge": "2706208",
    "nome": "Palestina",
    "regiaoId": "pao-de-acucar",
    "mesorregiao": "Sertão"
  },
  {
    "codigoIbge": "2706307",
    "nome": "Palmeira dos Índios",
    "regiaoId": "palmeira-dos-indios",
    "mesorregiao": "Agreste"
  },
  {
    "codigoIbge": "2706406",
    "nome": "Pão de Açúcar",
    "regiaoId": "pao-de-acucar",
    "mesorregiao": "Sertão"
  },
  {
    "codigoIbge": "2706422",
    "nome": "Pariconha",
    "regiaoId": "delmiro-gouveia",
    "mesorregiao": "Sertão"
  },
  {
    "codigoIbge": "2706448",
    "nome": "Paripueira",
    "regiaoId": "sao-luis-do-quitunde",
    "mesorregiao": "Litoral Norte"
  },
  {
    "codigoIbge": "2706505",
    "nome": "Passo de Camaragibe",
    "regiaoId": "sao-luis-do-quitunde",
    "mesorregiao": "Litoral Norte"
  },
  {
    "codigoIbge": "2706604",
    "nome": "Paulo Jacinto",
    "regiaoId": "palmeira-dos-indios",
    "mesorregiao": "Agreste"
  },
  {
    "codigoIbge": "2706703",
    "nome": "Penedo",
    "regiaoId": "penedo",
    "mesorregiao": "Baixo São Francisco"
  },
  {
    "codigoIbge": "2706802",
    "nome": "Piaçabuçu",
    "regiaoId": "piacabucu",
    "mesorregiao": "Litoral Sul"
  },
  {
    "codigoIbge": "2706901",
    "nome": "Pilar",
    "regiaoId": "atalaia-pilar",
    "mesorregiao": "Zona da Mata / Metropolitana"
  },
  {
    "codigoIbge": "2707008",
    "nome": "Pindoba",
    "regiaoId": "vicosa",
    "mesorregiao": "Zona da Mata"
  },
  {
    "codigoIbge": "2707107",
    "nome": "Piranhas",
    "regiaoId": "delmiro-gouveia",
    "mesorregiao": "Sertão"
  },
  {
    "codigoIbge": "2707206",
    "nome": "Poço das Trincheiras",
    "regiaoId": "alto-sertao",
    "mesorregiao": "Sertão"
  },
  {
    "codigoIbge": "2707305",
    "nome": "Porto Calvo",
    "regiaoId": "porto-calvo",
    "mesorregiao": "Litoral Norte / Mata"
  },
  {
    "codigoIbge": "2707404",
    "nome": "Porto de Pedras",
    "regiaoId": "maragogi",
    "mesorregiao": "Litoral Norte"
  },
  {
    "codigoIbge": "2707503",
    "nome": "Porto Real do Colégio",
    "regiaoId": "girau-porto-real",
    "mesorregiao": "Agreste / Baixo S. Francisco"
  },
  {
    "codigoIbge": "2707602",
    "nome": "Quebrangulo",
    "regiaoId": "palmeira-dos-indios",
    "mesorregiao": "Agreste"
  },
  {
    "codigoIbge": "2707701",
    "nome": "Rio Largo",
    "regiaoId": "rio-largo",
    "mesorregiao": "Litoral / Metropolitana"
  },
  {
    "codigoIbge": "2707800",
    "nome": "Roteiro",
    "regiaoId": "sao-miguel-dos-campos",
    "mesorregiao": "Litoral Sul"
  },
  {
    "codigoIbge": "2707909",
    "nome": "Santa Luzia do Norte",
    "regiaoId": "marechal-deodoro",
    "mesorregiao": "Litoral / Metropolitana"
  },
  {
    "codigoIbge": "2708006",
    "nome": "Santana do Ipanema",
    "regiaoId": "santana-do-ipanema",
    "mesorregiao": "Sertão"
  },
  {
    "codigoIbge": "2708105",
    "nome": "Santana do Mundaú",
    "regiaoId": "vicosa",
    "mesorregiao": "Zona da Mata"
  },
  {
    "codigoIbge": "2708204",
    "nome": "São Brás",
    "regiaoId": "girau-porto-real",
    "mesorregiao": "Agreste / Baixo S. Francisco"
  },
  {
    "codigoIbge": "2708303",
    "nome": "São José da Laje",
    "regiaoId": "uniao-dos-palmares",
    "mesorregiao": "Zona da Mata"
  },
  {
    "codigoIbge": "2708402",
    "nome": "São José da Tapera",
    "regiaoId": "pao-de-acucar",
    "mesorregiao": "Sertão"
  },
  {
    "codigoIbge": "2708501",
    "nome": "São Luís do Quitunde",
    "regiaoId": "sao-luis-do-quitunde",
    "mesorregiao": "Litoral Norte"
  },
  {
    "codigoIbge": "2708600",
    "nome": "São Miguel dos Campos",
    "regiaoId": "sao-miguel-dos-campos",
    "mesorregiao": "Litoral Sul"
  },
  {
    "codigoIbge": "2708709",
    "nome": "São Miguel dos Milagres",
    "regiaoId": "sao-luis-do-quitunde",
    "mesorregiao": "Litoral Norte"
  },
  {
    "codigoIbge": "2708808",
    "nome": "São Sebastião",
    "regiaoId": "girau-porto-real",
    "mesorregiao": "Agreste / Baixo S. Francisco"
  },
  {
    "codigoIbge": "2708907",
    "nome": "Satuba",
    "regiaoId": "atalaia-pilar",
    "mesorregiao": "Zona da Mata / Metropolitana"
  },
  {
    "codigoIbge": "2708956",
    "nome": "Senador Rui Palmeira",
    "regiaoId": "pao-de-acucar",
    "mesorregiao": "Sertão"
  },
  {
    "codigoIbge": "2709004",
    "nome": "Tanque d'Arca",
    "regiaoId": "palmeira-dos-indios",
    "mesorregiao": "Agreste"
  },
  {
    "codigoIbge": "2709103",
    "nome": "Taquarana",
    "regiaoId": "arapiraca",
    "mesorregiao": "Agreste"
  },
  {
    "codigoIbge": "2709152",
    "nome": "Teotônio Vilela",
    "regiaoId": "coruripe",
    "mesorregiao": "Litoral Sul"
  },
  {
    "codigoIbge": "2709202",
    "nome": "Traipu",
    "regiaoId": "batalha-traipu",
    "mesorregiao": "Sertão / Agreste"
  },
  {
    "codigoIbge": "2709301",
    "nome": "União dos Palmares",
    "regiaoId": "uniao-dos-palmares",
    "mesorregiao": "Zona da Mata"
  },
  {
    "codigoIbge": "2709400",
    "nome": "Viçosa",
    "regiaoId": "vicosa",
    "mesorregiao": "Zona da Mata"
  }
]);

/** Identificador explícito do Fundo Estadual de Saúde (estritamente separado de Maceió 2704302). */
export const FUNDO_ESTADUAL_AL = Object.freeze({
  codigo: 'AL',
  nome: 'Fundo Estadual de Saúde de Alagoas',
  nomeCurto: 'Fundo Estadual (AL)',
  foraDoMapaMunicipal: true,
});

function normalizarTexto(valor) {
  return String(valor ?? '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

const _regioesPorId = new Map(ALAGOAS_MAP_REGIONS.map((r) => [r.id, r]));
const _municipioPorIbge7 = new Map();
const _municipioPorIbge6 = new Map();
const _municipioPorNome = new Map();

for (const mun of MUNICIPIOS_ALAGOAS) {
  _municipioPorIbge7.set(mun.codigoIbge, mun);
  _municipioPorIbge6.set(mun.codigoIbge.slice(0, 6), mun);
  _municipioPorNome.set(normalizarTexto(mun.nome), mun);
}

/**
 * Busca um município alagoano pelo código IBGE (6 ou 7 dígitos) ou pelo nome (insensível a acentos/maiúsculas).
 * Retorna `null` para o Fundo Estadual (`AL`) ou valores inválidos.
 *
 * @param {string|number} codigoIbgeOuNome
 * @returns {{codigoIbge: string, nome: string, regiaoId: string, mesorregiao: string} | null}
 */
export function getMunicipioAlagoas(codigoIbgeOuNome) {
  if (codigoIbgeOuNome == null) return null;
  const raw = String(codigoIbgeOuNome).trim();
  if (!raw) return null;

  const upper = raw.toUpperCase();
  if (upper === 'AL' || normalizarTexto(raw).includes('fundo estadual')) {
    return null;
  }

  const digits = raw.replace(/\D/g, '');
  if (digits.length === 7 && _municipioPorIbge7.has(digits)) {
    return _municipioPorIbge7.get(digits);
  }
  if (digits.length === 6 && _municipioPorIbge6.has(digits)) {
    return _municipioPorIbge6.get(digits);
  }

  const norm = normalizarTexto(raw);
  if (_municipioPorNome.has(norm)) {
    return _municipioPorNome.get(norm);
  }
  return null;
}

/**
 * Retorna o objeto da região/polígono do mapa correspondente a um município (por IBGE 6/7 dígitos, nome ou id da região).
 * Retorna `null` para o Fundo Estadual (`AL`), preservando a separação estrita `AL ≠ Maceió (2704302)`.
 *
 * @param {string|number} codigoIbgeOuNome
 * @returns {(typeof ALAGOAS_MAP_REGIONS)[number] | null}
 */
export function getRegiaoPorMunicipio(codigoIbgeOuNome) {
  if (codigoIbgeOuNome == null) return null;
  const raw = String(codigoIbgeOuNome).trim();
  if (!raw) return null;

  const upper = raw.toUpperCase();
  if (upper === 'AL' || normalizarTexto(raw).includes('fundo estadual')) {
    return null;
  }

  if (_regioesPorId.has(raw)) {
    return _regioesPorId.get(raw);
  }

  const mun = getMunicipioAlagoas(raw);
  if (mun) {
    return _regioesPorId.get(mun.regiaoId) ?? null;
  }

  const norm = normalizarTexto(raw);
  for (const reg of ALAGOAS_MAP_REGIONS) {
    if (normalizarTexto(reg.nome) === norm) {
      return reg;
    }
  }
  return null;
}

/** Paleta oficial da Bandeira de Alagoas extraída do FigCraft V7.1.6 / V7.1.3 A02. */
export const ALAGOAS_FLAG_COLORS = Object.freeze({
  red: '#C82333',
  white: '#FFFFFF',
  blue: '#1D70B8',
  crestGold: '#DEB03C',
  crestStar: '#E5BE57',
  crestShieldBlue: '#1D70B8',
  crestLeavesGreen: '#3B8744',
  ink: '#22281E',
});

/**
 * Markup SVG limpo da Bandeira de Alagoas (proporção 30×22 / 150×110) pronta para:
 * - renderização estática ou `prefers-reduced-motion: reduce`;
 * - uso como fonte vetorial/imagem para a animação em tecido real no Canvas 2D HiDPI (`A02`, 24–40 fatias).
 */
export const ALAGOAS_FLAG_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 150 110" width="150" height="110" role="img" aria-label="Bandeira de Alagoas">
  <rect x="0" y="0" width="50" height="110" fill="#C82333" />
  <rect x="50" y="0" width="50" height="110" fill="#FFFFFF" />
  <rect x="100" y="0" width="50" height="110" fill="#1D70B8" />
  <g id="brasao-alagoas" transform="translate(75 56)">
    <rect x="-19" y="-4" width="4" height="18" rx="2" fill="#3B8744" stroke="#22281E" stroke-width="1.2" transform="rotate(-14 -17 5)" />
    <rect x="15" y="-4" width="4" height="18" rx="2" fill="#3B8744" stroke="#22281E" stroke-width="1.2" transform="rotate(14 17 5)" />
    <ellipse cx="0" cy="2" rx="14" ry="17" fill="#DEB03C" stroke="#22281E" stroke-width="1.8" />
    <rect x="-7.5" y="-6" width="15" height="16" rx="2.5" fill="#1D70B8" stroke="#22281E" stroke-width="1.4" />
    <path d="M -5.5 5 Q 0 1.5 5.5 5 L 5.5 8 L -5.5 8 Z" fill="#FFFFFF" opacity="0.9" />
    <circle cx="0" cy="-17" r="4.2" fill="#E5BE57" stroke="#22281E" stroke-width="1.4" />
  </g>
</svg>`;
