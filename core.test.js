// Testes dos cenários obrigatórios sobre js/core.js. Rodar: node tests/core.test.js
const assert = require('assert'), Core = require('../js/core.js');
const near = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-6, m + ' (esperado ' + b + ', obtido ' + a + ')');
const mk = (o = {}) => ({ cfg: Object.assign({ inicial: 100, dias: 14, pct: 10, entradas: 3, wpct: 30, inicio: '2026-07-04' }, o), lanc: {}, saques: {}, moeda: 'BRL' });
const H = '2026-12-31';

// T1 — projeção: 100, 10%, 7 dias, juros compostos
let p = Core.projecao(100, 7, 10); near(p[0].saldo, 110, 'T1 dia1'); near(p[6].saldo, 100 * Math.pow(1.1, 7), 'T1 dia7 = 194,87');
p.forEach((d, i) => near(d.meta, d.abertura * 0.1, 'T1 meta sobre saldo anterior'));
console.log('T1 ok: saldo dia 7 =', p[6].saldo.toFixed(2));

// T2 — saque: lucro semanal 200, 30% -> 60
let S = mk(); S.lanc[0] = [200, null, null];
let C = Core.calcular(S, H); near(C.semanas[0].sug, 60, 'T2 saque sugerido'); console.log('T2 ok: sugerido =', C.semanas[0].sug);

// T3 — separação: sacar 60 reduz a banca, projeção idêntica
const antes = JSON.stringify(Core.calcular(S, H).proj), bancaAntes = C.tot.banca;
S.saques[1] = { valor: 60, pct: 30, sug: 60, data: H }; C = Core.calcular(S, H);
near(C.tot.banca, bancaAntes - 60, 'T3 banca -60'); assert.strictEqual(JSON.stringify(C.proj), antes, 'T3 projeção inalterada'); console.log('T3 ok: banca', bancaAntes, '->', C.tot.banca, '| projeção idêntica');

// T4 — prejuízo
S = mk(); S.lanc[0] = [-30, null, null]; C = Core.calcular(S, H);
near(C.tot.banca, 70, 'T4 banca 70'); near(C.semanas[0].sug, 0, 'T4 sem saque sugerido'); console.log('T4 ok: banca', C.tot.banca, '| sugerido', C.semanas[0].sug);

// T5 — 3 entradas: soma; o 4º valor guardado é ignorado
S = mk(); S.lanc[0] = [50, -20, 10, 999]; C = Core.calcular(S, H); near(C.dias[0].res, 40, 'T5 soma'); console.log('T5 ok: resultado do dia =', C.dias[0].res);

// T6 — calendário: sábado/domingo contam; semana fecha em 7 dias corridos; 30 dias = 4 semanas + 2 dias
S = mk({ dias: 30 }); C = Core.calcular(S, H);
assert.strictEqual(C.dias[0].data, '2026-07-04'); assert.strictEqual(new Date('2026-07-04T12:00:00').getDay(), 6, 'dia 1 é sábado');
assert.strictEqual(C.dias[1].data, '2026-07-05'); assert.strictEqual(C.semanas[0].b, 6); assert.strictEqual(C.semanas[1].a, 7);
assert.strictEqual(C.semanas.length, 5); assert.strictEqual(C.semanas[4].n, 2); console.log('T6 ok: sáb/dom contados; semanas =', C.semanas.length, '(última com', C.semanas[4].n, 'dias)');

// T7 — moeda não altera valores-base
S = mk(); S.lanc[0] = [200, 0, 0]; const brl = JSON.stringify(Core.calcular(S, H)); S.moeda = 'USD'; S.fx = { rate: 5.5 };
assert.strictEqual(JSON.stringify(Core.calcular(S, H)), brl, 'T7'); console.log('T7 ok: cálculo idêntico com moeda USD (só a exibição converte)');

// T8 — persistência (ida e volta em JSON, o mesmo formato gravado no localStorage)
S = mk(); S.lanc[2] = [10, -3, 0]; S.saques[1] = { valor: 5, pct: 30, sug: 5, data: H };
const S2 = JSON.parse(JSON.stringify(S)); assert.deepStrictEqual(Core.calcular(S2, H), Core.calcular(S, H)); console.log('T8 ok: estado serializado recalcula igual');

// T9 — correção: editar lançamento anterior recalcula sem duplicar
S = mk(); S.lanc[0] = [200, 0, 0]; S.lanc[1] = [20, 0, 0]; S.saques[1] = { valor: 60, pct: 30, sug: 60, data: H };
C = Core.calcular(S, H); near(C.tot.banca, 100 + 220 - 60, 'T9 antes');
S.lanc[0] = [150, 0, 0]; C = Core.calcular(S, H); near(C.tot.banca, 100 + 170 - 60, 'T9 depois: saque mantido, sem duplicar');
near(C.dias[1].real, 100 + 170, 'T9 saldo do dia 2 recalculado (saque só no fim da semana)'); near(C.dias[6].real, 100 + 170 - 60, 'T9 saldo no fim da semana'); console.log('T9 ok: banca', C.tot.banca);
console.log('\nTODOS OS TESTES PASSARAM');
