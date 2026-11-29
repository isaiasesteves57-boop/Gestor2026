/* core.js — cálculos financeiros puros (sem DOM). Todos os valores internos ficam em BRL. */
(function (root) {
  'use strict';
  const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
  const ok = v => typeof v === 'number' && !isNaN(v);
  const fmtISO = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const addDias = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); return fmtISO(new Date(y, m - 1, d + n)); };
  const difDias = (a, b) => { const f = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); }; return Math.round((f(b) - f(a)) / 864e5); };

  // Projeção ORIGINAL: juros compostos diários sobre dias corridos. Não depende de resultados nem de saques.
  function projecao(inicial, dias, pct) {
    const out = []; let s = inicial;
    for (let i = 0; i < dias; i++) {
      const abertura = s, meta = abertura * pct / 100; s = abertura + meta;
      out.push({ i, dia: i + 1, semana: Math.floor(i / 7) + 1, abertura, meta, saldo: s });
    }
    return out;
  }

  // Banca REAL + semanas. S = { cfg, lanc:{diaIdx:[valores]}, saques:{semana:{valor,pct,sug,data}} }
  function calcular(S, hoje) {
    const c = S.cfg, n = c.entradas, proj = projecao(c.inicial, c.dias, c.pct), nS = Math.ceil(c.dias / 7);
    let cum = 0, saq = 0, lucro = 0, prej = 0, ultimo = -1; const dias = [], semanas = [];
    for (let w = 1; w <= nS; w++) {
      const a = (w - 1) * 7, b = Math.min(w * 7, c.dias) - 1, bancaIni = c.inicial + cum - saq;
      let res = 0, meta = 0, lanc = 0;
      for (let i = a; i <= b; i++) {
        const e = (S.lanc[i] || []).slice(0, n), tem = e.some(ok), r = e.reduce((s, v) => s + (ok(v) ? v : 0), 0);
        if (tem) { lanc++; ultimo = Math.max(ultimo, i); }
        if (r > 0) lucro += r; else prej += r;
        cum += r; res += r; meta += proj[i].meta;
        dias.push(Object.assign({}, proj[i], { data: addDias(c.inicio, i), tem, res: r, dif: r - proj[i].meta, real: c.inicial + cum - saq }));
      }
      const disp = c.inicial + cum - saq, sw = (S.saques[w] && S.saques[w].valor) || 0, lp = Math.max(0, res);
      if (sw > 0) { ultimo = Math.max(ultimo, b); dias[b].real -= sw; saq += sw; }
      semanas.push({
        w, a, b, n: b - a + 1, bancaIni, meta, res, dif: res - meta, lanc, lucroPos: lp,
        sug: Math.min(r2(lp * c.wpct / 100), Math.max(0, r2(disp))), disp, saque: sw, saqueInfo: S.saques[w] || null,
        apos: disp - sw, completa: lanc === b - a + 1 || addDias(c.inicio, b) <= hoje, alerta: sw > disp + 0.005
      });
    }
    return { proj, dias, semanas, tot: { inicial: c.inicial, banca: c.inicial + cum - saq, res: cum, lucro, prej, saques: saq, final: proj[c.dias - 1].saldo, ultimo } };
  }

  const api = { projecao, calcular, addDias, fmtISO, difDias, r2 };
  if (typeof module !== 'undefined') module.exports = api; else root.Core = api;
})(this);
