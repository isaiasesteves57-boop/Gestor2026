/* app.js — estado, telas e eventos. Cálculos em core.js. Valores internos sempre em BRL; a moeda só muda a exibição. */
'use strict';
const KEY = 'gestor_banca_proj_v1';
// Armazenamento isolado: para sincronizar na nuvem no futuro, basta trocar load/save (hoje é só localStorage).
const Store = { load() { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } }, save(s) { localStorage.setItem(KEY, JSON.stringify(s)); } };
let S = Store.load() || { v: 1, cfg: null, moeda: 'BRL', fx: null, lanc: {}, saques: {}, log: [] };
let tab = 'painel', diaSel = null, semSel = null;
S.saquesSemana = S.saquesSemana || {}; // retiradas registradas no fechamento de domingo
S.fechamentos = S.fechamentos || {}; // semanas já encerradas
if (S.cfg) S.cfg.wpct = 30; // percentual semanal fixo definido pelo usuário

const $ = q => document.querySelector(q);
const save = m => { if (m) { S.log.unshift({ t: new Date().toISOString(), m }); S.log.length = Math.min(S.log.length, 300); } Store.save(S); };
const hoje = () => Core.fmtISO(new Date());
const calc = () => Core.calcular(S, hoje());
const rate = () => S.moeda === 'USD' && S.fx && S.fx.rate > 0 ? S.fx.rate : 1;   // R$ por US$
const money = v => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: S.moeda }).format(v / rate());
const short = v => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: S.moeda, notation: 'compact', maximumFractionDigits: 1 }).format(v / rate());
const pc = v => v.toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + '%';
const cl = v => v > 0.005 ? 'pos' : v < -0.005 ? 'neg' : '';
const fd = iso => iso.split('-').reverse().join('/');
const dow = iso => new Date(iso + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
const num = s => { s = String(s).trim(); if (!s) return NaN; if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); return parseFloat(s); };
const inp = brl => (brl / rate()).toFixed(2).replace('.', ',');   // BRL -> texto editável na moeda atual
const tobrl = t => num(t) * rate();                               // texto na moeda atual -> BRL
const diaAtual = () => Math.min(Math.max(Core.difDias(S.cfg.inicio, hoje()) + 1, 0), S.cfg.dias);

const arred2 = v => Math.round((v + Number.EPSILON) * 100) / 100;
const semanaCorrente = () => {
  const C = calc(), c = S.cfg, dataHoje = hoje();
  const dt = new Date(dataHoje + 'T12:00:00');
  const desloc = dt.getDay() === 0 ? 6 : dt.getDay() - 1; // semana de segunda a domingo
  const inicio = Core.addDias(dataHoje, -desloc), domingo = Core.addDias(inicio, 6);
  const anteriores = C.dias.filter(x => x.data < inicio);
  const atuais = C.dias.filter(x => x.data <= dataHoje);
  const bancaInicial = anteriores.length ? anteriores[anteriores.length - 1].real : c.inicial;
  const bancaAtual = atuais.length ? atuais[atuais.length - 1].real : c.inicial;
  const resultado = arred2(bancaAtual - bancaInicial);
  const encerramento = S.fechamentos[domingo] || null;
  const domingoHoje = dataHoje === domingo;
  const proximoDomingo = domingoHoje && encerramento ? Core.addDias(domingo, 7) : domingo;
  const percentual = 30;
  return { inicio, domingo, proximoDomingo, bancaInicial, bancaAtual, resultado,
    valor30: arred2(resultado * percentual / 100), percentual, domingoHoje, encerramento };
};

const TAG = { proj: 'Projeção', real: 'Real', saq: 'Saque' };
const card = (k, l, v, x = '', c = '') => `<div class="card ${k}"><div class="k">${l} <span class="tag t-${k}">${TAG[k]}</span></div><div class="v ${c}">${v}</div><div class="k">${x}</div></div>`;

/* ---------- Gráfico SVG de linhas (sem dependências, funciona offline) ---------- */
function chart(series) {
  const W = 720, H = 260, P = { l: 62, r: 10, t: 10, b: 26 }, n = series[0].d.length;
  const vals = series.flatMap(s => s.d.filter(v => v != null));
  let mn = Math.min(...vals), mx = Math.max(...vals); if (mx === mn) { mx += 1; mn -= 1; }
  const x = i => P.l + (n <= 1 ? 0 : i * (W - P.l - P.r) / (n - 1)), y = v => P.t + (mx - v) * (H - P.t - P.b) / (mx - mn);
  let g = '';
  for (let k = 0; k <= 4; k++) { const v = mn + (mx - mn) * k / 4; g += `<line x1="${P.l}" x2="${W - P.r}" y1="${y(v)}" y2="${y(v)}" stroke="#263a30"/><text x="${P.l - 6}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="#879d91">${short(v)}</text>`; }
  [0, Math.floor((n - 1) / 2), n - 1].forEach(i => g += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle" font-size="11" fill="#879d91">Dia ${i}</text>`);
  const paths = series.map(s => {
    let d = '', pen = false;
    s.d.forEach((v, i) => { if (v == null) { pen = false; return; } d += (pen ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1); pen = true; });
    return `<path d="${d}" fill="none" stroke="${s.c}" stroke-width="2.5" ${s.dash ? 'stroke-dasharray="6 4"' : ''}/>`;
  }).join('');
  const lg = series.map(s => `<span><i style="background:${s.c}"></i>${s.n}</span>`).join('');
  return `<div class="lg">${lg}</div><svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Gráfico de evolução">${g}${paths}</svg>`;
}
const serieProj = C => ({ n: 'Projeção original', c: '#e7b943', dash: 1, d: [S.cfg.inicial, ...C.dias.map(x => x.saldo)] });
const serieReal = C => ({ n: 'Banca disponível (real)', c: '#20d878', d: [S.cfg.inicial, ...C.dias.map((x, i) => i <= C.tot.ultimo ? x.real : null)] });

/* ---------- Telas ---------- */
function vPainel() {
  const C = calc(), c = S.cfg, t = C.tot, da = diaAtual();
  const d = C.dias[Math.max(da, 1) - 1];
  const wk = semanaCorrente();
  const fechada = !!wk.encerramento;
  const valorSemana = fechada ? 0 : wk.valor30;
  const corSemana = valorSemana > 0.005 ? 'week-blue' : valorSemana < -0.005 ? 'neg' : 'week-muted';
  const tituloSemana = fechada ? 'Saque semanal registrado' : valorSemana < -0.005 ? 'Resultado semanal negativo (30%)' : valorSemana > 0.005 ? 'Saque previsto (30%)' : 'Resultado semanal';
  const situacao = fechada
    ? `Fechado em ${fd(wk.encerramento.data)} · novo ciclo na próxima semana`
    : wk.domingoHoje
      ? (wk.resultado > 0.005 ? 'Hoje é dia de fechamento. Registre seu saque.' : 'Fechamento de hoje: sem valor positivo para saque.')
      : `Fechamento domingo, ${fd(wk.domingo)}`;
  const botaoSaque = !fechada && wk.domingoHoje && wk.valor30 > 0.005
    ? '<button class="btn week-withdraw" data-a="registrarSaqueSemanal">Registrar saque de 30%</button>'
    : '';
  const dataProximo = fechada ? wk.proximoDomingo : wk.domingo;
  return `<section class="home-head">
      <div><div class="home-eyebrow">GESTÃO DE BANCA</div><h3>Seu painel</h3>
      <p>Acompanhe banca, meta diária e resultado semanal.</p></div>
      <div class="home-day">DIA <strong>${da}</strong> <span>DE ${c.dias}</span></div>
    </section>
    <div class="grid dashboard compact-dashboard">
      ${card('real', 'Resultado do dia', money(d.res), d.tem ? 'Resultado lançado hoje' : 'Sem operações hoje', cl(d.res))}
      ${card('real', 'Banca atual', money(t.banca), 'Saldo disponível após retiradas', cl(t.banca - c.inicial))}
      ${card('proj', 'Meta de hoje', money(d.meta), 'Metas anteriores já incluídas')}
      <div class="card weekly-tile">
        <div class="k">${tituloSemana}</div>
        <div class="v ${corSemana}">${money(valorSemana)}</div>
        <div class="k">${situacao}</div>
      </div>
    </div>
    <section class="card weekly-panel">
      <div class="weekly-top"><div><div class="home-eyebrow">CONTROLE SEMANAL · 30%</div><h3>${fechada ? 'Semana encerrada' : 'Próximo fechamento'}</h3></div>
      <div class="weekly-date"><strong>${fd(dataProximo)}</strong><span>${fechada ? 'Próximo domingo' : 'Domingo'}</span></div></div>
      <div class="weekly-values">
        <div><span>Resultado da semana</span><strong class="${cl(fechada ? wk.encerramento.resultado : wk.resultado)}">${money(fechada ? wk.encerramento.resultado : wk.resultado)}</strong></div>
        <div><span>${fechada ? 'Saque registrado' : wk.resultado < -0.005 ? '30% do negativo' : 'Saque previsto · 30%'}</span><strong class="${fechada ? 'week-muted' : corSemana}">${money(fechada ? wk.encerramento.valor : wk.valor30)}</strong></div>
      </div>
      ${botaoSaque}
      <p class="k">A referência é a banca no início da semana (segunda-feira). O saque só é liberado no domingo. Se o resultado for negativo, aparece em vermelho e não há saque.</p>
    </section>
    <section class="card home-chart"><div class="chart-title"><h3>Evolução da banca</h3><span>Planejamento</span></div>${chart([serieReal(C)])}</section>`;
}

function vLancar() {
  const C = calc(), c = S.cfg;
  if (diaSel == null || diaSel >= c.dias) diaSel = Math.min(Math.max(diaAtual() - 1, 0), c.dias - 1);
  const d = C.dias[diaSel], e = S.lanc[diaSel] || [];
  const opts = C.dias.map(x => `<option value="${x.i}" ${x.i === diaSel ? 'selected' : ''}>Dia ${x.dia} · ${fd(x.data)} (${dow(x.data)})${x.tem ? ' ✓' : ''}</option>`).join('');
  let f = ''; for (let k = 0; k < c.entradas; k++) { const o = typeof e[k] === 'number' ? inp(e[k]) : ''; f += `<label>Entrada ${k + 1} (lucro + / prejuízo −)<input class="en" inputmode="decimal" value="${o}" data-o="${o}" placeholder="0,00"></label>`; }
  return `<div class="card real"><div class="f"><label>Dia<select id="sel-dia">${opts}</select></label></div>
    <button class="btn sec" data-a="diaPrev">‹ Anterior</button><button class="btn sec" data-a="diaNext">Próximo ›</button></div>
  <div class="card real"><h3>Resultado de cada entrada <span class="tag t-real">Real</span></h3><div class="f">${f}</div>
    <p>Resultado do dia: <b id="soma" class="${cl(d.res)}">${money(d.res)}</b> · Meta necessária (inclui pendências): <b>${money(d.meta)}</b> <span class="tag t-proj">Meta ajustada</span></p>
    <button class="btn" data-a="salvarDia">Salvar lançamento</button><button class="btn sec" data-a="limparDia">Limpar dia</button>
    <p class="k">Cada campo guarda um único valor; salvar de novo substitui o anterior e nunca soma duas vezes. Ao corrigir um dia, todos os saldos seguintes são recalculados.</p></div>`;
}

function vProjecao() {
  const C = calc(), c = S.cfg, f = C.dias[c.dias - 1], mes = {};
  C.dias.forEach(d => { const k = d.data.slice(0, 7); (mes[k] = mes[k] || { meta: 0 }).meta += d.meta; mes[k].saldo = d.saldo; });
  const sem = C.semanas.map(s => `<tr><td>Semana ${s.w}</td><td>Dias ${s.a + 1}–${s.b + 1}</td><td>${money(s.meta)}</td><td>${money(C.dias[s.b].saldo)}</td></tr>`).join('');
  const mm = Object.keys(mes).map(k => `<tr><td>${k.split('-').reverse().join('/')}</td><td>${money(mes[k].meta)}</td><td>${money(mes[k].saldo)}</td></tr>`).join('');
  const dd = C.dias.map(d => `<tr><td>Dia ${d.dia} · ${fd(d.data)}</td><td>${pc(c.pct)}</td><td>${money(d.meta)}</td><td>${money(d.saldo)}</td><td>${pc((d.saldo / c.inicial - 1) * 100)}</td></tr>`).join('');
  return `<div class="grid">${card('proj', 'Valor projetado no último dia', money(f.saldo), 'Dia ' + c.dias + ' · ' + fd(f.data))}${card('proj', 'Crescimento acumulado', pc((f.saldo / c.inicial - 1) * 100), 'Sobre a banca inicial de ' + money(c.inicial))}</div>
  <div class="card proj"><h3>Evolução da projeção</h3>${chart([serieProj(C)])}</div>
  <div class="card proj"><h3>Projeção semanal</h3><div class="sc"><table><tr><th>Semana</th><th>Período</th><th>Meta da semana</th><th>Saldo ao fim</th></tr>${sem}</table></div></div>
  <div class="card proj"><h3>Projeção mensal (mês do calendário)</h3><div class="sc"><table><tr><th>Mês</th><th>Metas do mês</th><th>Saldo ao fim</th></tr>${mm}</table></div></div>
  <div class="card proj"><h3>Projeção diária</h3><div class="sc"><table><tr><th>Dia</th><th>%</th><th>Meta</th><th>Saldo projetado</th><th>Cresc. acumulado</th></tr>${dd}</table></div></div>`;
}

function vSemanas() {
  const wk = semanaCorrente();
  const historico = Object.keys(S.fechamentos || {}).sort().reverse().map(data => {
    const x = S.fechamentos[data];
    return `<tr><td>${fd(Core.addDias(data, -6))} a ${fd(data)}</td><td>${money(x.bancaInicial)}</td><td class="${cl(x.resultado)}">${money(x.resultado)}</td><td class="week-blue">${money(x.valor)}</td></tr>`;
  }).join('');
  const encerrada = !!wk.encerramento;
  const resultadoExibido = encerrada ? wk.encerramento.resultado : wk.resultado;
  const valorExibido = encerrada ? wk.encerramento.valor : wk.valor30;
  return `<div class="card weekly-panel">
    <div class="weekly-top"><div><div class="home-eyebrow">CONTROLE SEMANAL · 30%</div><h3>${encerrada ? 'Último fechamento registrado' : 'Semana atual'}</h3></div>
    <div class="weekly-date"><strong>${fd(encerrada ? wk.proximoDomingo : wk.domingo)}</strong><span>${encerrada ? 'Próximo domingo' : 'Fechamento domingo'}</span></div></div>
    <div class="weekly-values">
      <div><span>Banca no início da semana</span><strong>${money(wk.bancaInicial)}</strong></div>
      <div><span>Resultado da semana</span><strong class="${cl(resultadoExibido)}">${money(resultadoExibido)}</strong></div>
      <div><span>30% do resultado</span><strong class="${valorExibido > 0.005 ? 'week-blue' : valorExibido < -0.005 ? 'neg' : 'week-muted'}">${money(valorExibido)}</strong></div>
      <div><span>Situação</span><strong class="${encerrada ? 'week-muted' : wk.resultado < -0.005 ? 'neg' : 'week-blue'}">${encerrada ? 'Encerrada' : wk.resultado < -0.005 ? 'Negativa' : wk.resultado > 0.005 ? 'Positiva' : 'Sem resultado'}</strong></div>
    </div>
    <p class="k">Semana de segunda a domingo. O saque corresponde a 30% do resultado líquido positivo e é registrado no domingo. Resultado negativo aparece apenas como saldo negativo, sem depósito automático.</p>
  </div>
  <div class="card"><h3>Histórico de saques semanais</h3><div class="sc"><table><tr><th>Período</th><th>Banca inicial</th><th>Resultado</th><th>Saque 30%</th></tr>${historico || '<tr><td colspan="4">Nenhum saque semanal registrado ainda.</td></tr>'}</table></div></div>`;
}

function vEspelho() {
  const C = calc(), u = C.tot.ultimo;
  const rows = C.dias.map((d, i) => `<tr><td>Dia ${d.dia} · ${fd(d.data)}</td><td>${money(d.saldo)}</td><td>${money(d.meta)}</td><td class="${cl(d.res)}">${d.tem ? money(d.res) : '—'}</td><td>${i <= u ? money(d.real) : '—'}</td><td class="${cl(d.dif)}">${d.tem ? money(d.dif) : '—'}</td><td>${d.tem ? (d.res >= d.meta ? '<span class="pos">▲ Acima</span>' : '<span class="neg">▼ Abaixo</span>') : '—'}</td></tr>`).join('');
  return `<div class="card"><h3>Espelho: projeção original × banca real</h3>${chart([serieProj(C), serieReal(C)])}<p class="k">Os saques reduzem só a linha real; a projeção original não muda.</p></div>
  <div class="card"><div class="sc"><table><tr><th>Dia</th><th>Saldo projetado</th><th>Meta do dia</th><th>Resultado real</th><th>Banca disponível</th><th>Diferença (real − meta)</th><th>Situação</th></tr>${rows}</table></div>
  <p><button class="btn sec" data-a="csvEspelho">Exportar CSV</button></p></div>`;
}

function vConfig() {
  const c = S.cfg || { inicial: 0, dias: 30, pct: 5, entradas: 3, wpct: 30, inicio: hoje() }, fx = S.fx;
  const ents = [1, 2, 3, 4, 5, 6, 7].map(n => `<option ${n === c.entradas ? 'selected' : ''}>${n}</option>`).join('');
  const log = S.log.slice(0, 30).map(l => `<tr><td>${new Date(l.t).toLocaleString('pt-BR')}</td><td style="text-align:left">${l.m}</td></tr>`).join('');
  return `${S.cfg ? '' : '<div class="msg">Primeira utilização: configure o planejamento para começar. A moeda de exibição fica no topo da tela.</div>'}
  <div class="card"><h3>Planejamento</h3><div class="f">
    <label>Banca inicial (${S.moeda === 'USD' ? 'US$' : 'R$'})<input id="c-ini" inputmode="decimal" value="${S.cfg ? inp(c.inicial) : ''}"></label>
    <label>Quantidade de dias<input id="c-dias" inputmode="numeric" value="${c.dias}"></label>
    <label>Crescimento diário (%)<input id="c-pct" inputmode="decimal" value="${String(c.pct).replace('.', ',')}"></label>
    <label>Entradas por dia<select id="c-ent">${ents}</select></label>
    <label>Percentual semanal de saque<input id="c-wpct" value="30% (fixo)" readonly></label>
    <label>Data do dia 1<input id="c-inicio" type="date" value="${c.inicio}"></label></div>
    <button class="btn" data-a="salvarCfg">${S.cfg ? 'Salvar alterações' : 'Iniciar planejamento'}</button></div>
  <div class="card"><h3>Câmbio (US$)</h3>
    <p>${fx ? `1 US$ = R$ ${fx.rate.toFixed(4).replace('.', ',')} · ${fx.fonte} · atualizado em ${new Date(fx.data).toLocaleString('pt-BR')}` : 'Nenhuma cotação salva. Conecte-se para atualizar ou informe manualmente.'}</p>
    <div class="f"><label>Cotação manual (R$ por US$)<input id="fx-m" inputmode="decimal"></label></div>
    <button class="btn sec" data-a="cambioAuto">Atualizar automaticamente</button><button class="btn sec" data-a="cambioManual">Usar cotação manual</button>
    <p class="k">Só a exibição muda: percentuais e cálculos ficam em R$ (moeda-base).</p></div>
  <div class="card"><h3>Dados e backup</h3>
    <p class="k">Os dados ficam salvos neste navegador e neste dispositivo (armazenamento local). Não há sincronização na nuvem: faça backups.</p>
    <button class="btn" data-a="exportJSON">Fazer backup (JSON)</button><button class="btn sec" data-a="restaurar">Restaurar backup</button>
    <button class="btn sec" data-a="csvEspelho">CSV do espelho</button><button class="btn sec" data-a="csvSaques">CSV dos saques</button>
    <button class="btn sec" data-a="reset">Apagar tudo</button></div>
  <div class="card"><h3>Histórico de alterações</h3><div class="sc"><table>${log || '<tr><td>Nenhuma alteração registrada.</td></tr>'}</table></div></div>`;
}

const TELAS = { painel: ['Painel', vPainel], lancar: ['Lançar resultados', vLancar], projecao: ['Projeção original', vProjecao], semanas: ['Fechamento semanal', vSemanas], espelho: ['Espelho', vEspelho], config: ['Configurações', vConfig] };
function render() {
  if (!S.cfg) tab = 'config';
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.t === tab));
  $('#moeda').value = S.moeda; $('#tit').textContent = TELAS[tab][0]; $('#view').innerHTML = TELAS[tab][1]();
}

/* ---------- Câmbio ---------- */
async function atualizarCambio() {
  try {
    const j = await (await fetch('https://economia.awesomeapi.com.br/json/last/USD-BRL')).json(), v = parseFloat(j.USDBRL.bid);
    if (!(v > 0)) throw 0;
    S.fx = { rate: v, data: new Date().toISOString(), fonte: 'AwesomeAPI (automática)' }; save('Câmbio atualizado'); return true;
  } catch (e) { return false; }
}
async function setMoeda(m) {
  if (m === 'USD' && !(S.fx && S.fx.rate > 0) && !(await atualizarCambio())) { alert('Sem conexão e sem cotação salva. Informe a cotação manualmente em Configurações > Câmbio.'); m = 'BRL'; }
  S.moeda = m; save(); render();
}

/* ---------- Utilidades de arquivo ---------- */
function baixar(nome, txt, tipo) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: tipo })); a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
const br = v => v.toFixed(2).replace('.', ',');
const csv = linhas => '\ufeff' + linhas.map(l => l.join(';')).join('\n');

/* ---------- Ações ---------- */
const A = {
  tab(el) { tab = el.dataset.t; render(); },
  diaPrev() { diaSel = Math.max(0, diaSel - 1); render(); },
  diaNext() { diaSel = Math.min(S.cfg.dias - 1, diaSel + 1); render(); },
  salvarDia() {
    const arr = (S.lanc[diaSel] || []).slice();
    for (const el of document.querySelectorAll('.en')) {
      const k = [...document.querySelectorAll('.en')].indexOf(el);
      if (el.value === el.dataset.o) continue;
      if (el.value.trim() === '') { arr[k] = null; continue; }
      const v = tobrl(el.value); if (isNaN(v)) return alert('Valor inválido na entrada ' + (k + 1) + '.');
      arr[k] = v;
    }
    if (arr.some(v => typeof v === 'number')) S.lanc[diaSel] = arr; else delete S.lanc[diaSel];
    save('Lançamento do dia ' + (diaSel + 1) + ' salvo: ' + money(calc().dias[diaSel].res)); render();
  },
  limparDia() { if (!confirm('Limpar todos os lançamentos do dia ' + (diaSel + 1) + '?')) return; delete S.lanc[diaSel]; save('Dia ' + (diaSel + 1) + ' limpo'); render(); },
  sem(el) { semSel = +el.dataset.i; render(); },
  registrarSaqueSemanal() {
    const wk = semanaCorrente();
    if (!wk.domingoHoje) return alert('O saque semanal só pode ser registrado no domingo.');
    if (wk.encerramento) return alert('Esta semana já foi encerrada.');
    if (!(wk.valor30 > 0.005)) return alert('Não há lucro positivo para saque nesta semana.');
    const valor = wk.valor30;
    if (!confirm('Registrar o saque semanal de 30% no valor de ' + money(valor) + '? A banca restante será a referência da próxima semana.')) return;
    S.saquesSemana[wk.domingo] = { valor, pct: 30, data: hoje(), bancaInicial: wk.bancaInicial, resultado: wk.resultado };
    S.fechamentos[wk.domingo] = { valor, data: hoje(), bancaInicial: wk.bancaInicial, resultado: wk.resultado, pct: 30 };
    save('Saque semanal de 30% registrado: ' + money(valor)); render();
  },
  saque() {
    const s = calc().semanas[semSel - 1], el = $('#sq-v'), v = el.value === el.dataset.o ? s.sug : tobrl(el.value);
    if (!(v > 0)) return alert('Informe um valor de saque maior que zero.');
    if (v > s.disp + 0.005) return alert('O saque não pode ser maior que a banca disponível (' + money(s.disp) + ').');
    if (!confirm('Efetuar saque de ' + money(v) + ' da semana ' + semSel + '?')) return;
    S.saques[semSel] = { valor: v, pct: S.cfg.wpct, sug: s.sug, data: hoje() };
    save('Saque da semana ' + semSel + ': ' + money(v)); render();
  },
  cancelSaque() { if (!confirm('Cancelar o saque da semana ' + semSel + '? A banca disponível volta a incluir esse valor.')) return; delete S.saques[semSel]; save('Saque da semana ' + semSel + ' cancelado'); render(); },
  salvarCfg() {
    const g = id => $('#' + id).value, n = { inicial: tobrl(g('c-ini')), dias: parseInt(g('c-dias'), 10), pct: num(g('c-pct')), entradas: parseInt(g('c-ent'), 10), wpct: 30, inicio: g('c-inicio') };
    if (!(n.inicial > 0)) return alert('Informe uma banca inicial maior que zero.');
    if (!(n.dias >= 1 && n.dias <= 3650)) return alert('Dias: informe de 1 a 3650.');
    if (!(n.pct >= 0 && n.pct <= 1000)) return alert('Percentual diário inválido.');
    if (!(n.wpct >= 0 && n.wpct <= 100)) return alert('O saque semanal deve ficar entre 0% e 100%.');
    if (!n.inicio) return alert('Informe a data do dia 1.');
    if (S.cfg) {
      if (Object.keys(S.lanc).some(i => +i >= n.dias) || Object.keys(S.saques).some(w => +w > Math.ceil(n.dias / 7))) return alert('Há lançamentos ou saques além do novo número de dias.');
      if (Object.values(S.lanc).some(a => a.slice(n.entradas).some(v => typeof v === 'number' && v !== 0))) return alert('Há valores lançados nas entradas que você quer ocultar. Zere-os antes de reduzir.');
      if ((Object.keys(S.lanc).length || Object.keys(S.saques).length) && !confirm('Alterar o planejamento recalcula a projeção e os saldos. Lançamentos e saques são mantidos. Continuar?')) return;
    }
    const novo = !S.cfg; S.cfg = n; save(novo ? 'Planejamento criado' : 'Planejamento alterado'); tab = 'painel'; render();
  },
  async cambioAuto() { alert(await atualizarCambio() ? 'Cotação atualizada.' : 'Não foi possível atualizar agora. Mantida a última cotação salva ou informe manualmente.'); render(); },
  cambioManual() { const v = num($('#fx-m').value); if (!(v > 0)) return alert('Informe uma cotação válida.'); S.fx = { rate: v, data: new Date().toISOString(), fonte: 'manual' }; save('Cotação manual: ' + v); render(); },
  exportJSON() { baixar('backup-gestao-banca-' + hoje() + '.json', JSON.stringify(S, null, 1), 'application/json'); },
  restaurar() { $('#restore').click(); },
  csvEspelho() { const C = calc(); baixar('espelho.csv', csv([['Dia', 'Data', 'Saldo projetado (BRL)', 'Meta (BRL)', 'Resultado real (BRL)', 'Banca disponivel (BRL)', 'Diferenca (BRL)']].concat(C.dias.map((d, i) => [d.dia, fd(d.data), br(d.saldo), br(d.meta), d.tem ? br(d.res) : '', i <= C.tot.ultimo ? br(d.real) : '', d.tem ? br(d.dif) : '']))), 'text/csv'); },
  csvSaques() { const antigas = Object.keys(S.saques).map(w => ['Semana do planejamento ' + w, fd(S.saques[w].data), S.saques[w].pct, br(S.saques[w].sug), br(S.saques[w].valor)]); const novas = Object.keys(S.saquesSemana || {}).map(d => ['Fechamento domingo ' + fd(d), fd(S.saquesSemana[d].data), 30, br(S.saquesSemana[d].valor), br(S.saquesSemana[d].valor)]); baixar('saques.csv', csv([['Semana', 'Data do registro', 'Percentual', 'Sugerido (BRL)', 'Sacado (BRL)']].concat(antigas, novas)), 'text/csv'); },
  reset() { if (confirm('Apagar TODOS os dados deste navegador? Faça um backup antes.') && confirm('Tem certeza? Esta ação não pode ser desfeita.')) { localStorage.removeItem(KEY); S = { v: 1, cfg: null, moeda: 'BRL', fx: null, lanc: {}, saques: {}, saquesSemana: {}, fechamentos: {}, log: [] }; render(); } }
};
document.addEventListener('click', e => { const el = e.target.closest('[data-a]'); if (el && A[el.dataset.a]) A[el.dataset.a](el); });
document.addEventListener('change', e => {
  if (e.target.id === 'moeda') setMoeda(e.target.value);
  else if (e.target.id === 'sel-dia') { diaSel = +e.target.value; render(); }
  else if (e.target.id === 'restore') {
    const f = e.target.files[0]; if (!f) return; const r = new FileReader();
    r.onload = () => { try { const d = JSON.parse(r.result); if (!d || !d.lanc || !d.saques || !('cfg' in d)) throw 0; if (!confirm('Substituir os dados atuais pelo backup?')) return; S = d; S.saquesSemana = S.saquesSemana || {}; S.fechamentos = S.fechamentos || {}; if (S.cfg) S.cfg.wpct = 30; save('Backup restaurado'); render(); } catch (x) { alert('Arquivo de backup inválido.'); } e.target.value = ''; };
    r.readAsText(f);
  }
});
document.addEventListener('input', e => {   // soma ao vivo das entradas do dia
  if (!e.target.classList.contains('en')) return;
  const t = [...document.querySelectorAll('.en')].reduce((s, el) => s + (num(el.value) || 0), 0) * rate();
  const el = $('#soma'); el.textContent = money(t); el.className = cl(t);
});
if (S.fx && !S.fx.manual && S.fx.fonte !== 'manual' && Date.now() - Date.parse(S.fx.data) > 432e5) atualizarCambio().then(ok => ok && render());
render();
