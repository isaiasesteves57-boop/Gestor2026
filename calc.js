/* Gestor de Banca v2 — regras de cálculo (puras, sem DOM, sem Firebase).
   Todo dinheiro é INTEIRO EM CENTAVOS. Datas são strings ISO "AAAA-MM-DD".
   Usado pelo app (window.GB) e pelos testes (module.exports). */
(function (root) {
  "use strict";
  var GB = {};

  /* ---------- DATAS ---------- */
  var DIA = 86400000;
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function toMs(iso) { var p = iso.split("-"); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }
  function fromMs(ms) { var d = new Date(ms); return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate()); }
  GB.hojeISO = function () { var d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
  GB.addDias = function (iso, n) { return fromMs(toMs(iso) + n * DIA); };
  GB.diffDias = function (a, b) { return Math.round((toMs(b) - toMs(a)) / DIA); }; // b - a
  GB.isoValido = function (s) { return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && fromMs(toMs(s)) === s; };
  // semana de segunda a domingo
  GB.semanaDe = function (iso) {
    var dow = new Date(toMs(iso)).getUTCDay(); // 0=dom
    var desdeSeg = (dow + 6) % 7;
    var ini = GB.addDias(iso, -desdeSeg);
    return { ini: ini, fim: GB.addDias(ini, 6) };
  };
  GB.mesDe = function (iso) {
    var p = iso.split("-"); var y = +p[0], m = +p[1];
    var ini = y + "-" + pad(m) + "-01";
    var ultimo = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return { ini: ini, fim: y + "-" + pad(m) + "-" + pad(ultimo) };
  };
  GB.fmtData = function (iso) { var p = iso.split("-"); return p[2] + "/" + p[1] + "/" + p[0]; };
  GB.fmtDataCurta = function (iso) { var p = iso.split("-"); return p[2] + "/" + p[1]; };
  var MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  GB.nomeMes = function (iso) { var p = iso.split("-"); return MESES[+p[1] - 1] + "/" + p[0].slice(2); };

  /* ---------- DINHEIRO (centavos) ---------- */
  GB.parseMoney = function (str) {
    if (typeof str === "number") return isFinite(str) ? Math.round(str * 100) : null;
    if (typeof str !== "string") return null;
    var s = str.replace(/R\$/gi, "").replace(/\s/g, "").replace(/−/g, "-");
    if (!s) return null;
    var neg = false;
    if (s[0] === "-") { neg = true; s = s.slice(1); } else if (s[0] === "+") { s = s.slice(1); }
    if (!s || /[^0-9.,]/.test(s)) return null;
    if (s.indexOf(",") >= 0) {
      s = s.replace(/\./g, "").replace(",", ".");
    } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
      s = s.replace(/\./g, "");           // 1.000 / 1.234.567 = milhar
    }
    if ((s.match(/\./g) || []).length > 1) return null;
    var n = Number(s);
    if (!isFinite(n)) return null;
    var c = Math.round(n * 100);
    return neg ? -c : c;
  };
  function milhar(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, "."); }
  // Moeda de exibição: valores são SEMPRE guardados em reais (centavos); US$ só converte para mostrar/digitar.
  GB.MOEDA = { usd: false, taxa: 5.5 };
  function emMoeda(c) { return GB.MOEDA.usd && GB.MOEDA.taxa > 0 ? Math.round(c / GB.MOEDA.taxa) : c; }
  // "R$ 1.234,56" ou "US$ 224,45" (com sinal "-")
  GB.fmt = function (c) {
    c = emMoeda(Math.round(c || 0));
    var neg = c < 0; var a = Math.abs(c);
    var s = (GB.MOEDA.usd ? "US$ " : "R$ ") + milhar(Math.floor(a / 100)) + "," + pad(a % 100);
    return neg ? "-" + s : s;
  };
  // "+ R$ 50,00" / "- R$ 30,00" / "R$ 0,00"
  GB.fmtSinal = function (c) {
    c = Math.round(c || 0);
    if (c > 0) return "+ " + GB.fmt(c);
    if (c < 0) return "- " + GB.fmt(-c);
    return GB.fmt(0);
  };
  // texto digitado pelo usuário -> centavos em REAIS (se o modo é US$, converte pela cotação)
  GB.parseEntrada = function (str) {
    var c = GB.parseMoney(str);
    if (c === null) return null;
    return GB.MOEDA.usd ? Math.round(c * GB.MOEDA.taxa) : c;
  };
  // centavos -> texto editável "1234,56"
  GB.paraInput = function (c) { var a = Math.abs(emMoeda(Math.round(c || 0))); return Math.floor(a / 100) + "," + pad(a % 100); };

  /* ---------- LISTAS ---------- */
  function vivos(map) {
    var out = [];
    for (var k in (map || {})) { var x = map[k]; if (x && !x.del) out.push(x); }
    return out;
  }
  GB.vivos = vivos;
  // lançamentos ordenados por data: [{d, v, obs}]
  GB.listaLancs = function (lancs) {
    var out = [];
    for (var d in (lancs || {})) { var x = lancs[d]; if (x && !x.del) out.push({ d: d, v: x.v, obs: x.obs || "" }); }
    out.sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : 0; });
    return out;
  };
  function soma(list, ini, fim) {
    var s = 0;
    for (var i = 0; i < list.length; i++) { var x = list[i]; if (x.d >= ini && x.d <= fim) s += x.v; }
    return s;
  }
  GB.somaPeriodo = soma;
  // lucro (soma dos dias positivos), prejuízo (soma dos negativos, positivo), líquido
  GB.periodo = function (list, ini, fim) {
    var lucro = 0, prej = 0, dias = 0;
    for (var i = 0; i < list.length; i++) {
      var x = list[i];
      if (x.d < ini || x.d > fim) continue;
      dias++;
      if (x.v > 0) lucro += x.v; else if (x.v < 0) prej += -x.v;
    }
    return { lucro: lucro, prejuizo: prej, liquido: lucro - prej, dias: dias };
  };

  /* ---------- BANCA ---------- */
  GB.banca = function (cfg, list, saques, deps) {
    var inicial = (cfg && cfg.bancaInicial) || 0;
    var p = GB.periodo(list, "0000-01-01", "9999-12-31");
    var sq = 0, dp = 0, i;
    var ls = vivos(saques), ld = vivos(deps);
    for (i = 0; i < ls.length; i++) sq += ls[i].v;
    for (i = 0; i < ld.length; i++) dp += ld[i].v;
    var resultado = p.liquido;
    return {
      inicial: inicial, resultado: resultado, lucro: p.lucro, prejuizo: p.prejuizo,
      saques: sq, depositos: dp,
      atual: inicial + resultado - sq + dp          // saque NÃO é prejuízo; depósito NÃO é lucro
    };
  };

  /* ---------- OBJETIVO (META) ---------- */
  function divRound(a, b) { return b > 0 ? Math.round(a / b) : 0; }
  GB.metaAtiva = function (metas) {
    var l = vivos(metas).filter(function (m) { return m.status === "ativa"; });
    l.sort(function (a, b) { return a.ini < b.ini ? 1 : -1; });
    return l[0] || null;
  };
  GB.metasEncerradas = function (metas) {
    var l = vivos(metas).filter(function (m) { return m.status !== "ativa"; });
    l.sort(function (a, b) { return a.ini < b.ini ? 1 : -1; });
    return l;
  };
  /* Estado do objetivo.
     hoje: ISO de "hoje". ate (opcional): calcula o estado como estava ao fim desse dia (histórico). */
  GB.estadoMeta = function (meta, list, hoje, ate) {
    var ini = meta.ini, dias = meta.dias, objetivo = meta.valor;
    var fimPrazo = GB.addDias(ini, dias - 1);
    var fimEf = meta.fimReal && meta.fimReal < fimPrazo ? meta.fimReal : fimPrazo;
    var corte = fimEf;
    if (ate && ate < corte) corte = ate;
    var refHoje = ate ? GB.addDias(ate, 1) : hoje;   // dias < refHoje estão "fechados"

    var ls = [], i;
    for (i = 0; i < list.length; i++) { var x = list[i]; if (x.d >= ini && x.d <= corte) ls.push(x); }
    var acumulado = 0; for (i = 0; i < ls.length; i++) acumulado += ls[i].v;

    // dias fechados: todo dia anterior a hoje dentro do prazo + dias com lançamento a partir de hoje
    var janela = GB.diffDias(ini, fimEf) + 1;                       // nº de dias da janela efetiva
    var passados = Math.max(0, Math.min(janela, GB.diffDias(ini, refHoje)));
    var futurosComLanc = 0;
    for (i = 0; i < ls.length; i++) if (ls[i].d >= refHoje) futurosComLanc++;
    var decorridos = Math.min(dias, passados + futurosComLanc);
    var diasRest = Math.max(0, dias - decorridos);

    var restante = objetivo - acumulado;
    var alcancada = objetivo > 0 && restante <= 0;
    var status = meta.status === "encerrada" ? "encerrada"
      : alcancada ? "alcancada"
      : diasRest <= 0 ? "prazoEncerrado"
      : "andamento";
    // dia em que cruzou o objetivo (último cruzamento)
    var diaAlcance = null, diasNecessarios = null;
    if (alcancada) {
      var run = 0, prev = 0;
      for (i = 0; i < ls.length; i++) {
        prev = run; run += ls[i].v;
        if (run >= objetivo && prev < objetivo) diaAlcance = ls[i].d;
      }
      if (diaAlcance) diasNecessarios = GB.diffDias(ini, diaAlcance) + 1;
    }
    var metaDiaria = (!alcancada && diasRest > 0) ? divRound(restante, diasRest) : null;
    var metaInicial = divRound(objetivo, dias);
    var pct = objetivo > 0 ? (acumulado / objetivo) * 100 : 0;
    var planejado = divRound(objetivo * decorridos, dias);          // acumulado linear esperado
    var jaLancouHoje = false;
    if (!ate) for (i = 0; i < ls.length; i++) if (ls[i].d === hoje) jaLancouHoje = true;

    return {
      objetivo: objetivo, dias: dias, ini: ini, fimPrazo: fimPrazo, fimEfetivo: fimEf,
      acumulado: acumulado, restante: Math.max(0, restante), excedente: Math.max(0, -restante),
      decorridos: decorridos, diasRestantes: diasRest,
      metaDiaria: metaDiaria, metaInicial: metaInicial,
      pct: pct, status: status, alcancada: alcancada,
      diaAlcance: diaAlcance, diasNecessarios: diasNecessarios,
      planejado: planejado, diffPlano: acumulado - planejado,
      iniciaFuturo: !ate && hoje < ini, jaLancouHoje: jaLancouHoje
    };
  };

  /* Histórico: para cada lançamento, situação da meta naquele dia */
  GB.historico = function (list, metas, hoje) {
    var todas = vivos(metas);
    var out = [], acum = 0, i, j;
    for (i = 0; i < list.length; i++) {
      var x = list[i]; acum += x.v;
      var sit = null;
      for (j = 0; j < todas.length; j++) {
        var m = todas[j];
        var fimPrazo = GB.addDias(m.ini, m.dias - 1);
        var fimEf = m.fimReal && m.fimReal < fimPrazo ? m.fimReal : fimPrazo;
        if (x.d >= m.ini && x.d <= fimEf) {
          var e = GB.estadoMeta(m, list, hoje, x.d);
          sit = { alcancada: e.alcancada, restante: e.restante, excedente: e.excedente, metaDiaria: e.metaDiaria, diasRestantes: e.diasRestantes, pct: e.pct };
          break;
        }
      }
      out.push({ d: x.d, v: x.v, obs: x.obs, acumulado: acum, meta: sit });
    }
    return out;
  };

  /* ---------- ESPELHO (projeções) ---------- */
  GB.PERIODOS = [
    { id: "sem", nome: "Semanal", dias: 7 },
    { id: "mes", nome: "Mensal", dias: 30 },
    { id: "tri", nome: "Trimestral", dias: 90 },
    { id: "sms", nome: "Semestral", dias: 180 },
    { id: "ano", nome: "Anual", dias: 365 }
  ];
  // média real = resultado total ÷ dias corridos do 1º ao último lançamento (dia sem lançamento conta como 0)
  GB.mediaReal = function (list) {
    if (!list.length) return null;
    var s = 0; for (var i = 0; i < list.length; i++) s += list[i].v;
    var dias = GB.diffDias(list[0].d, list[list.length - 1].d) + 1;
    return { media: divRound2(s, dias), dias: dias, total: s };
  };
  function divRound2(a, b) { return b > 0 ? Math.round(a / b) : 0; }
  /* saque: {modo:"fixo", valor:cents/semana} | {modo:"pct", valor:percentual do lucro semanal} | null */
  GB.projetar = function (diaria, bancaAtual, saque, dias) {
    var bruto = diaria * dias;
    var semanas = Math.floor(dias / 7);
    var sq = 0;
    if (saque) {
      if (saque.modo === "pct") sq = Math.round(Math.max(0, diaria * 7) * (saque.valor / 100)) * semanas;
      else sq = Math.max(0, saque.valor) * semanas;
    }
    return { dias: dias, bruto: bruto, saques: sq, permanece: bruto - sq, banca: bancaAtual + bruto - sq };
  };

  /* ---------- SÉRIES PARA GRÁFICOS ---------- */
  // banca ao fim de cada dia com movimento
  GB.serieBanca = function (cfg, list, saques, deps) {
    var porDia = {}, i;
    function add(d, v) { porDia[d] = (porDia[d] || 0) + v; }
    for (i = 0; i < list.length; i++) add(list[i].d, list[i].v);
    var ls = vivos(saques), ld = vivos(deps);
    for (i = 0; i < ls.length; i++) add(ls[i].d, -ls[i].v);
    for (i = 0; i < ld.length; i++) add(ld[i].d, ld[i].v);
    var datas = Object.keys(porDia).sort();
    var saldo = (cfg && cfg.bancaInicial) || 0, out = [];
    for (i = 0; i < datas.length; i++) { saldo += porDia[datas[i]]; out.push({ d: datas[i], v: saldo }); }
    return out;
  };
  GB.serieAcumulada = function (list) {
    var s = 0; return list.map(function (x) { s += x.v; return { d: x.d, v: s }; });
  };
  // agrupa por semana/mês: [{k, rotulo, lucro, prejuizo, liquido}], do mais antigo ao mais novo, sem buracos
  GB.agrupar = function (list, tipo) {
    if (!list.length) return [];
    var f = tipo === "mes" ? GB.mesDe : GB.semanaDe;
    var out = [], cur = f(list[0].d), fimTotal = f(list[list.length - 1].d).ini;
    while (cur.ini <= fimTotal) {
      var p = GB.periodo(list, cur.ini, cur.fim);
      out.push({ k: cur.ini, ini: cur.ini, fim: cur.fim, lucro: p.lucro, prejuizo: p.prejuizo, liquido: p.liquido, dias: p.dias });
      cur = f(GB.addDias(cur.fim, 1));
    }
    return out;
  };
  // saques por semana
  GB.saquesPorSemana = function (saques) {
    var l = vivos(saques); if (!l.length) return [];
    var map = {}, i;
    for (i = 0; i < l.length; i++) { var s = GB.semanaDe(l[i].d).ini; map[s] = (map[s] || 0) + l[i].v; }
    var ks = Object.keys(map).sort(), out = [], cur = ks[0];
    while (cur <= ks[ks.length - 1]) { out.push({ k: cur, v: map[cur] || 0 }); cur = GB.addDias(cur, 7); }
    return out;
  };
  // meta × real: acumulado planejado (linear) e real, dia a dia da janela do objetivo (até hoje)
  GB.serieMetaReal = function (meta, list, hoje) {
    var fim = GB.addDias(meta.ini, meta.dias - 1);
    var ate = meta.fimReal && meta.fimReal < fim ? meta.fimReal : fim;
    if (hoje < ate) ate = hoje;
    var out = [], run = 0, idx = 0, n = GB.diffDias(meta.ini, ate) + 1;
    var porDia = {}; for (var i = 0; i < list.length; i++) porDia[list[i].d] = list[i].v;
    for (var k = 0; k < n; k++) {
      var d = GB.addDias(meta.ini, k);
      run += porDia[d] || 0;
      out.push({ d: d, plano: divRound2(meta.valor * (k + 1), meta.dias), real: run });
    }
    return out;
  };

  /* ---------- MESCLAGEM (sincronização entre aparelhos) ---------- */
  // Cada item tem "u" (timestamp da última alteração); exclusão = {del:true,u}. Vence o mais recente.
  function mergeMapa(a, b) {
    var out = {}, k;
    a = a || {}; b = b || {};
    for (k in a) out[k] = a[k];
    for (k in b) { if (!out[k] || (b[k].u || 0) > (out[k].u || 0)) out[k] = b[k]; }
    return out;
  }
  GB.estadoVazio = function () { return { v: 2, cfg: { u: 0 }, lancs: {}, saques: {}, deps: {}, metas: {} }; };
  GB.mesclar = function (a, b) {
    a = a || GB.estadoVazio(); b = b || GB.estadoVazio();
    var cfg = ((b.cfg && b.cfg.u) || 0) > ((a.cfg && a.cfg.u) || 0) ? b.cfg : (a.cfg || { u: 0 });
    return { v: 2, cfg: cfg, lancs: mergeMapa(a.lancs, b.lancs), saques: mergeMapa(a.saques, b.saques), deps: mergeMapa(a.deps, b.deps), metas: mergeMapa(a.metas, b.metas) };
  };
  function estavel(v) {
    if (Array.isArray(v)) return v.map(estavel);
    if (v && typeof v === "object") { var o = {}, ks = Object.keys(v).sort(); for (var i = 0; i < ks.length; i++) o[ks[i]] = estavel(v[ks[i]]); return o; }
    return v;
  }
  // comparação independente da ordem das chaves (o Firestore devolve chaves ordenadas)
  GB.iguais = function (a, b) { return JSON.stringify(estavel(a)) === JSON.stringify(estavel(b)); };

  if (typeof module !== "undefined" && module.exports) module.exports = GB; else root.GB = GB;
})(typeof window !== "undefined" ? window : this);
