// Hospitais com pronto-atendimento e UPAs de Salvador e Lauro de Freitas, para a aba Emergência mostrar
// os mais próximos e a distância. É uma lista FIXA (funciona mesmo com o banco fora do ar), montada com
// dados abertos do OpenStreetMap (© contribuidores do OpenStreetMap, licença ODbL) em 01/12/2026 e
// revisada à mão. Não é uma lista oficial: pode faltar lugar ou ter mudado. Para corrigir, é só editar
// aqui (nome, tipo "Hospital" ou "UPA", latitude, longitude, telefone e, se for particular, particular: true).
// Conferir sempre pelo mapa; em caso grave, ligar para o SAMU (192).
window.SPX = window.SPX || {};

SPX.hospitais = [
  { nome: "Hospital 2 de Julho", tipo: "Hospital", lat: -13.00589, lng: -38.5326, particular: true },
  { nome: "Hospital Aliança", tipo: "Hospital", lat: -13.00079, lng: -38.48025, telefone: "+55 71 2108-5600", particular: true },
  { nome: "Hospital da Bahia", tipo: "Hospital", lat: -12.9877, lng: -38.45078, telefone: "+55 71 2109-1000", particular: true },
  { nome: "Hospital de Brotas", tipo: "Hospital", lat: -12.98992, lng: -38.48861, particular: true },
  { nome: "Hospital do Subúrbio", tipo: "Hospital", lat: -12.8643, lng: -38.4568, telefone: "+55 71 32178600" },
  { nome: "Hospital Geral do Estado (HGE)", tipo: "Hospital", lat: -12.99492, lng: -38.48826 },
  { nome: "Hospital Geral Ernesto Simões Filho", tipo: "Hospital", lat: -12.95832, lng: -38.48616, telefone: "+55 71 3117-1600" },
  { nome: "Hospital Geral Menandro de Faria", tipo: "Hospital", lat: -12.88136, lng: -38.31454 },
  { nome: "Hospital Geral Roberto Santos", tipo: "Hospital", lat: -12.95651, lng: -38.4512, telefone: "+55 71 3117-7500" },
  { nome: "Hospital Mater Dei", tipo: "Hospital", lat: -13.00721, lng: -38.49325, telefone: "+55 71 3330-7000", particular: true },
  { nome: "Hospital Metropolitano Lauro de Freitas", tipo: "Hospital", lat: -12.85331, lng: -38.35106 },
  { nome: "Hospital Municipal de Salvador", tipo: "Hospital", lat: -12.89761, lng: -38.38987, telefone: "+55 71 3202-3500" },
  { nome: "Hospital Pituba (Rede Grand)", tipo: "Hospital", lat: -12.993, lng: -38.46095, particular: true },
  { nome: "Hospital Português", tipo: "Hospital", lat: -13.00305, lng: -38.52487, particular: true },
  { nome: "Hospital Santa Izabel (Santa Casa)", tipo: "Hospital", lat: -12.97141, lng: -38.50286, telefone: "+55 71 2203 8444" },
  { nome: "Hospital São Rafael", tipo: "Hospital", lat: -12.92777, lng: -38.43007, telefone: "+55 71 3281-6000", particular: true },
  { nome: "Hospital Teresa de Lisieux", tipo: "Hospital", lat: -12.99212, lng: -38.47381, particular: true },
  { nome: "Pronto Atendimento Dr. Orlando Imbassahy", tipo: "UPA", lat: -12.93408, lng: -38.38049 },
  { nome: "Pronto Atendimento Dr. Rodrigo Argolo", tipo: "UPA", lat: -12.94532, lng: -38.44634 },
  { nome: "Pronto Atendimento Padre Nelson Barros (Centro)", tipo: "UPA", lat: -12.89833, lng: -38.32281 },
  { nome: "UPA Albergaria", tipo: "UPA", lat: -12.86788, lng: -38.47278 },
  { nome: "UPA de Brotas", tipo: "UPA", lat: -12.98641, lng: -38.48018, telefone: "+55 71 3044-0300" },
  { nome: "UPA de Itinga", tipo: "UPA", lat: -12.88926, lng: -38.35341 },
  { nome: "UPA do Curuzu", tipo: "UPA", lat: -12.94588, lng: -38.48728 },
  { nome: "UPA Dr. Hélio Machado", tipo: "UPA", lat: -12.94901, lng: -38.36629 },
  { nome: "UPA Jardim Santo Inácio (Estação Pirajá)", tipo: "UPA", lat: -12.92651, lng: -38.46113 },
  { nome: "UPA Paripe 24h", tipo: "UPA", lat: -12.83282, lng: -38.46528 },
  { nome: "UPA Parque São Cristóvão", tipo: "UPA", lat: -12.907, lng: -38.36447 },
  { nome: "UPA San Martin", tipo: "UPA", lat: -12.94694, lng: -38.48114 },
  { nome: "UPA Santo Antônio", tipo: "UPA", lat: -12.93514, lng: -38.50633 },
  { nome: "UPA Vale dos Barris", tipo: "UPA", lat: -12.98971, lng: -38.51188 }
];
