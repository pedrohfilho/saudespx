// Testes da distância e da ordem dos hospitais mais próximos. Rodar: node tests/proximos.test.js
const fs = require('fs');
const path = require('path');
const assert = require('assert');

global.window = global;
['core/proximos', 'config/hospitais'].forEach((n) => {
  eval(fs.readFileSync(path.join(__dirname, '../js/' + n + '.js'), 'utf8'));
});

const P = SPX.proximos;
let ok = 0;
function teste(nome, fn) {
  try { fn(); console.log('ok  ' + nome); ok++; } catch (e) { console.log('FALHOU  ' + nome + '\n   ' + e.message); process.exitCode = 1; }
}

teste('distância: 1 grau de longitude no equador tem cerca de 111 km', () => {
  assert.ok(Math.abs(P.distancia(0, 0, 0, 1) - 111195) < 100);
  assert.strictEqual(P.distancia(-12.9, -38.4, -12.9, -38.4), 0);
});

const lista = [
  { nome: 'Longe', tipo: 'Hospital', lat: -12.99, lng: -38.5 },
  { nome: 'Perto UPA', tipo: 'UPA', lat: -12.9005, lng: -38.461 },
  { nome: 'Meio', tipo: 'Hospital', lat: -12.93, lng: -38.46 }
];

teste('mais próximos: ordem do mais perto ao mais longe, com a distância em metros', () => {
  const r = P.maisProximos(lista, -12.8998, -38.4611);
  assert.deepStrictEqual(r.map(x => x.nome), ['Perto UPA', 'Meio', 'Longe']);
  assert.ok(r[0].metros < 100 && r[0].metros < r[1].metros && r[1].metros < r[2].metros);
});

teste('filtra por tipo e respeita o limite', () => {
  assert.deepStrictEqual(P.maisProximos(lista, -12.9, -38.46, { tipo: 'Hospital' }).map(x => x.nome), ['Meio', 'Longe']);
  assert.strictEqual(P.maisProximos(lista, -12.9, -38.46, { limite: 1 }).length, 1);
});

teste('posição inválida não devolve nada', () => {
  assert.deepStrictEqual(P.maisProximos(lista, 'abc', 1), []);
  assert.deepStrictEqual(P.maisProximos(lista, NaN, NaN), []);
});

teste('a lista não é alterada pela busca', () => {
  P.maisProximos(lista, -12.9, -38.46);
  assert.ok(!('metros' in lista[0]));
});

teste('formatar distância em m e km', () => {
  assert.strictEqual(P.formatarDistancia(0), '0 m');
  assert.strictEqual(P.formatarDistancia(852), '850 m');
  assert.strictEqual(P.formatarDistancia(3412), '3,4 km');
  assert.strictEqual(P.formatarDistancia(12600), '13 km');
});

teste('lista fixa: campos obrigatórios, tipos válidos, coordenadas em Salvador e sem repetição', () => {
  assert.ok(SPX.hospitais.length >= 20);
  const vistos = new Set();
  SPX.hospitais.forEach((h) => {
    assert.ok(h.nome && ['Hospital', 'UPA'].includes(h.tipo), h.nome);
    assert.ok(h.lat < -12.7 && h.lat > -13.1 && h.lng < -38.2 && h.lng > -38.6, h.nome + ' fora da área');
    assert.ok(!vistos.has(h.nome), 'repetido: ' + h.nome);
    vistos.add(h.nome);
  });
});

teste('perto da base (Pirajá) aparecem UPAs e hospitais da região', () => {
  global.SPX.base = { lat: -12.89979, lng: -38.46111 };
  const r = P.maisProximos(SPX.hospitais, SPX.base.lat, SPX.base.lng, { limite: 5 });
  assert.ok(r.every(x => x.metros < 15000));
  assert.ok(r.some(x => x.tipo === 'UPA') && r.some(x => x.tipo === 'Hospital'), r.map(x => x.nome).join(', '));
});

console.log('\n' + ok + ' testes ok');
