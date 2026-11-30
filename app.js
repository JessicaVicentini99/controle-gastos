'use strict';
/* Controle Gastos — app para dividir gastos entre duas pessoas.
   Os dados ficam numa planilha do Google (via Apps Script) e uma cópia fica no celular. */

const VERSAO = '1.0.0';

// ---------------------------------------------------------------- utilidades
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const dinheiro = c => BRL.format((c || 0) / 100);
const valorCampo = c => (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const agoraIso = () => new Date().toISOString();
const pad = n => String(n).padStart(2, '0');
const hojeStr = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MESES_LONGOS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const mesLongo = ym => { const [y, m] = ym.split('-').map(Number); const n = MESES_LONGOS[m - 1]; return `${n[0].toUpperCase()}${n.slice(1)} de ${y}`; };
const inicial = s => ([...String(s || '?').trim()][0] || '?').toUpperCase();

function quando(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return '';
  const h = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const hoje = new Date();
  const ontem = new Date(); ontem.setDate(hoje.getDate() - 1);
  if (d.toDateString() === hoje.toDateString()) return `Hoje, ${h}`;
  if (d.toDateString() === ontem.toDateString()) return `Ontem, ${h}`;
  const ano = d.getFullYear() !== hoje.getFullYear() ? ` ${d.getFullYear()}` : '';
  return `${d.getDate()} ${MESES[d.getMonth()]}${ano}, ${h}`;
}

const lerJSON = (k, padrao) => { try { return JSON.parse(localStorage.getItem(k)) ?? padrao; } catch { return padrao; } };
const gravarJSON = (k, v) => localStorage.setItem(k, JSON.stringify(v));

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('show'), 2400);
}

// ---------------------------------------------------------------- ícones
const ICONES = {
  voltar: '<path d="M15 6l-6 6l6 6"/>',
  check: '<path d="M5 12l5 5l10-10"/>',
  mais: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  direita: '<path d="M9 6l6 6l-6 6"/>',
  baixo: '<path d="M6 9l6 6l6-6"/>',
  editar: '<path d="M4 20h4l10.5-10.5a2.83 2.83 0 1 0-4-4L4 16v4"/><path d="M13.5 6.5l4 4"/>',
  lixo: '<path d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3"/>',
  sync: '<path d="M20 11a8.1 8.1 0 0 0-15.5-2M4 5v4h4"/><path d="M4 13a8.1 8.1 0 0 0 15.5 2M20 19v-4h-4"/>',
  ajustes: '<path d="M10.3 4.3c.4-1.8 2.9-1.8 3.4 0a1.7 1.7 0 0 0 2.6 1.1c1.5-.9 3.3.8 2.4 2.4a1.7 1.7 0 0 0 1 2.5c1.8.4 1.8 2.9 0 3.4a1.7 1.7 0 0 0-1 2.6c.9 1.5-.8 3.3-2.4 2.4a1.7 1.7 0 0 0-2.6 1c-.4 1.8-2.9 1.8-3.4 0a1.7 1.7 0 0 0-2.6-1c-1.5.9-3.3-.8-2.4-2.4a1.7 1.7 0 0 0-1-2.6c-1.8-.4-1.8-2.9 0-3.4a1.7 1.7 0 0 0 1-2.5c-.9-1.6.8-3.3 2.4-2.4a1.7 1.7 0 0 0 2.6-1.1z"/><circle cx="12" cy="12" r="3"/>',
  grupos: '<circle cx="9" cy="7" r="4"/><path d="M3 21v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2M16 3.1a4 4 0 0 1 0 7.8M21 21v-2a4 4 0 0 0-3-3.9"/>',
  sino: '<path d="M10 5a2 2 0 1 1 4 0a7 7 0 0 1 4 6v3a4 4 0 0 0 2 3H4a4 4 0 0 0 2-3v-3a7 7 0 0 1 4-6"/><path d="M9 17v1a3 3 0 0 0 6 0v-1"/>',
  grafico: '<path d="M10 3.2A9 9 0 1 0 20.8 14a1 1 0 0 0-1-1H13a2 2 0 0 1-2-2V4a.9.9 0 0 0-1-.8"/><path d="M15 3.5A9 9 0 0 1 20.5 9H16a1 1 0 0 1-1-1V3.5"/>',
  recibo: '<path d="M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16l-3-2l-2 2l-2-2l-2 2l-2-2l-3 2"/><path d="M9 7h6M9 11h6M9 15h4"/>',
  seta: '<path d="M5 12h14M13 18l6-6M13 6l6 6"/>',
  compartilhar: '<circle cx="6" cy="12" r="3"/><circle cx="18" cy="6" r="3"/><circle cx="18" cy="18" r="3"/><path d="M8.7 10.7l6.6-3.4M8.7 13.3l6.6 3.4"/>',
};
const ic = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONES[n] || ''}</svg>`;

// ---------------------------------------------------------------- temas e categorias
const TEMAS = {
  rosa: ['Rosa', '#FF4F9A', '#FF9BC8'],
  roxo: ['Roxo', '#7A4DFF', '#C77DFF'],
  laranja: ['Laranja', '#FF6A3D', '#FFB547'],
  azul: ['Azul', '#2F6BFF', '#38D0FF'],
  por: ['Pôr do sol', '#FF4F9A', '#FFB547'],
  galaxia: ['Galáxia', '#7A4DFF', '#38D0FF'],
};
function aplicarTema() {
  const t = TEMAS[cfg.tema] || TEMAS.rosa;
  document.documentElement.style.setProperty('--g1', t[1]);
  document.documentElement.style.setProperty('--g2', t[2]);
}

const CATEGORIAS = [
  { grupo: 'Comidas e bebidas', itens: [['restaurante', 'Restaurante', '🍽️'], ['mercado', 'Mercado', '🛒'], ['lanche', 'Lanche e café', '☕'], ['delivery', 'Delivery', '🛵'], ['bebidas', 'Bebidas', '🍷'], ['comida-outros', 'Outros', '🍴']] },
  { grupo: 'Casa', itens: [['aluguel', 'Aluguel', '🏠'], ['contas', 'Água, luz e gás', '💡'], ['internet', 'Internet e celular', '📶'], ['manutencao', 'Manutenção', '🛠️'], ['moveis', 'Móveis e eletrônicos', '🛋️'], ['limpeza', 'Limpeza', '🧽'], ['pets', 'Pets', '🐾'], ['casa-outros', 'Outros', '🏡']] },
  { grupo: 'Lazer', itens: [['cinema', 'Filmes e séries', '🎬'], ['jogos', 'Jogos', '🎮'], ['musica', 'Música e shows', '🎵'], ['passeios', 'Passeios', '🎡'], ['esportes', 'Esportes', '⚽'], ['lazer-outros', 'Outros', '🎉']] },
  { grupo: 'Transporte', itens: [['uber', 'Uber e táxi', '🚕'], ['combustivel', 'Combustível', '⛽'], ['estacionamento', 'Estacionamento', '🅿️'], ['onibus', 'Ônibus e metrô', '🚌'], ['aviao', 'Avião', '✈️'], ['hotel', 'Hotel', '🏨'], ['carro', 'Carro', '🚗']] },
  { grupo: 'Vida', itens: [['saude', 'Saúde e farmácia', '💊'], ['presentes', 'Presentes', '🎁'], ['roupas', 'Roupas', '👕'], ['beleza', 'Beleza', '💅'], ['educacao', 'Educação', '📚'], ['vida-outros', 'Outros', '✨']] },
  { grupo: 'Sem categoria', itens: [['geral', 'Geral', '🧾']] },
];
const CAT = {};
CATEGORIAS.forEach(g => g.itens.forEach(([id, nome, em]) => { CAT[id] = { id, nome, em }; }));
const cat = id => CAT[id] || CAT.geral;

// ---------------------------------------------------------------- estado
let cfg = lerJSON('cg-config', {});      // url, chave, demo, me, tema, vistoEm, ultimoGrupo
let dados = lerJSON('cg-dados', { pessoas: { A: '', B: '' }, grupos: [], despesas: [] });
let fila = lerJSON('cg-fila', []);       // alterações ainda não enviadas à planilha
const persistir = () => { gravarJSON('cg-config', cfg); gravarJSON('cg-dados', dados); gravarJSON('cg-fila', fila); };

const outro = p => (p === 'A' ? 'B' : 'A');
const nome = p => dados.pessoas[p] || (p === 'A' ? 'Pessoa 1' : 'Pessoa 2');
const ele = () => outro(cfg.me);
const quem = p => (p === cfg.me ? 'Você' : nome(p));

const gruposAtivos = () => dados.grupos.filter(g => !g.apagado).sort((a, b) => String(a.criadoEm).localeCompare(String(b.criadoEm)));
const grupoPorId = id => dados.grupos.find(g => g.id === id);
const despesasAtivas = () => {
  const ok = new Set(gruposAtivos().map(g => g.id));
  return dados.despesas.filter(d => !d.apagado && ok.has(d.grupoId));
};
// quanto quem NÃO pagou deve a quem pagou
const parteDoOutro = d => (d.divisao === 'total' ? d.valor : Math.round(d.valor / 2));
const minhaParte = d => (d.tipo === 'pagamento' ? 0 : d.pagoPor === cfg.me ? d.valor - parteDoOutro(d) : parteDoOutro(d));

// saldo do ponto de vista deste celular: > 0 o outro me deve, < 0 eu devo
function saldo(grupoId) {
  let s = 0;
  for (const d of despesasAtivas()) {
    if (grupoId && d.grupoId !== grupoId) continue;
    const p = parteDoOutro(d);
    s += d.pagoPor === cfg.me ? p : -p;
  }
  return s;
}
function textoSaldo(s, cor = true) {
  const pos = cor ? 'class="pos"' : '';
  const neg = cor ? 'class="neg"' : '';
  if (s > 0) return `${esc(nome(ele()))} te deve <b ${pos}>${dinheiro(s)}</b>`;
  if (s < 0) return `Você deve a ${esc(nome(ele()))} <b ${neg}>${dinheiro(-s)}</b>`;
  return 'Tudo quitado ✨';
}
function textoSaldoCurto(s) {
  if (s > 0) return `<span class="pos">te devem ${dinheiro(s)}</span>`;
  if (s < 0) return `<span class="neg">você deve ${dinheiro(-s)}</span>`;
  return 'tudo quitado';
}

// ---------------------------------------------------------------- gravação e sincronização
function aplicar(tabela, reg) {
  if (tabela === 'config') {
    if (reg.pessoaA != null) dados.pessoas.A = reg.pessoaA;
    if (reg.pessoaB != null) dados.pessoas.B = reg.pessoaB;
    return;
  }
  const lista = dados[tabela];
  const i = lista.findIndex(x => x.id === reg.id);
  if (i >= 0) lista[i] = { ...lista[i], ...reg };
  else lista.push({ ...reg });
}

function salvar(tabela, reg) {
  const agora = agoraIso();
  if (!reg.criadoEm) { reg.criadoEm = agora; reg.criadoPor = cfg.me; }
  reg.atualizadoEm = agora;
  reg.atualizadoPor = cfg.me;
  aplicar(tabela, reg);
  if (!cfg.demo) fila.push({ tabela, registro: { ...reg } });
  persistir();
  sincronizar();
}

function salvarNomes(a, b) {
  const reg = { pessoaA: a, pessoaB: b };
  aplicar('config', reg);
  if (!cfg.demo) fila.push({ tabela: 'config', registro: reg });
  persistir();
  sincronizar();
}

const sinc = { rodando: false, deNovo: false, erro: '' };

async function sincronizar(avisar = false) {
  if (cfg.demo || !cfg.url) return false;
  if (sinc.rodando) { sinc.deNovo = true; return false; }
  sinc.rodando = true;
  atualizarStatus();
  const enviando = fila.length;
  try {
    const r = await fetch(cfg.url, {
      method: 'POST',
      body: JSON.stringify({ chave: cfg.chave, ops: fila.slice(0, enviando) }),
    });
    const j = await r.json();
    if (!j.ok) throw new Error(j.erro === 'chave' ? 'Chave secreta errada' : (j.erro || 'Erro na planilha'));
    fila = fila.slice(enviando);
    const c = j.dados.config || {};
    dados = { pessoas: { A: c.pessoaA || '', B: c.pessoaB || '' }, grupos: j.dados.grupos || [], despesas: j.dados.despesas || [] };
    for (const op of fila) aplicar(op.tabela, op.registro);
    sinc.erro = '';
    persistir();
    redesenharSePuder();
  } catch (e) {
    sinc.erro = !navigator.onLine ? 'Sem internet' : (e instanceof SyntaxError || e instanceof TypeError) ? 'Não consegui falar com a planilha' : e.message;
    if (avisar) toast(sinc.erro);
  } finally {
    sinc.rodando = false;
    atualizarStatus();
    if (sinc.deNovo) { sinc.deNovo = false; sincronizar(); }
  }
  return !sinc.erro;
}

function atualizarStatus() {
  const el = $('#status');
  if (el) {
    const pend = fila.length ? `${fila.length} pendente${fila.length > 1 ? 's' : ''}` : '';
    el.textContent = sinc.rodando ? '' : sinc.erro ? [sinc.erro.length > 22 ? 'Offline' : sinc.erro, pend].filter(Boolean).join(' · ') : pend;
  }
  document.querySelectorAll('.btn-sync').forEach(b => b.classList.toggle('girando', sinc.rodando));
}

function redesenharSePuder() {
  if (sheetEl || !pilha.length) return;
  if (['inicio', 'grupo', 'atividade', 'resumo'].includes(topo().nome)) {
    const y = scrollY;
    render();
    scrollTo(0, y);
  }
}

// ---------------------------------------------------------------- navegação
let pilha = [];
const topo = () => pilha[pilha.length - 1];
let sheetEl = null;
let aoFecharSheet = null;

function ir(nomeTela, params = {}) {
  pilha.push({ nome: nomeTela, params });
  history.pushState({ n: pilha.length }, '');
  render();
  scrollTo(0, 0);
}
const voltar = () => history.back();
function aba(nomeTela) { pilha = [{ nome: nomeTela, params: {} }]; render(); scrollTo(0, 0); }

addEventListener('popstate', () => {
  if (sheetEl) {
    sheetEl.remove();
    sheetEl = null;
    const f = aoFecharSheet; aoFecharSheet = null;
    if (f) f();
    return;
  }
  if (pilha.length > 1) { pilha.pop(); render(); }
});

function abrirSheet(titulo, corpo) {
  if (sheetEl) sheetEl.remove();
  sheetEl = document.createElement('div');
  sheetEl.className = 'sheet-fundo';
  sheetEl.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(titulo)}">
    <div class="sheet-cab"><h2>${esc(titulo)}</h2><button class="icon-btn" data-acao="voltar" aria-label="Fechar">${ic('x')}</button></div>
    <div class="sheet-corpo">${corpo}</div></div>`;
  sheetEl.addEventListener('click', e => { if (e.target === sheetEl) voltar(); });
  document.body.appendChild(sheetEl);
  history.pushState({ sheet: 1 }, '');
  return sheetEl;
}
function fecharSheet(depois) { aoFecharSheet = depois || null; voltar(); }

// confirmação dentro do app (as janelinhas do navegador podem ser bloqueadas)
function confirmar(titulo, msg, botao = 'Confirmar') {
  return new Promise(res => {
    abrirSheet(titulo, `<p class="msg">${esc(msg).replace(/\n/g, '<br>')}</p>
      <button class="btn grad" data-acao="confirmarSim">${esc(botao)}</button>
      <button class="btn sec" data-acao="voltar">Cancelar</button>`);
    aoFecharSheet = () => res(false);
    ACOES.confirmarSim = () => fecharSheet(() => res(true));
  });
}

function render() {
  const t = topo();
  const tela = TELAS[t.nome];
  $('#app').innerHTML = tela.html(t.params);
  if (tela.montar) tela.montar(t.params);
  atualizarStatus();
}

document.addEventListener('click', e => {
  const el = e.target.closest('[data-acao]');
  if (!el) return;
  const fn = ACOES[el.dataset.acao];
  if (fn) { e.preventDefault(); fn(el.dataset, el); }
});

// ---------------------------------------------------------------- pedaços de tela
function topoRaiz(titulo) {
  return `<header class="topbar"><h1>${titulo}</h1><span id="status" class="status"></span>
    ${cfg.demo ? '' : `<button class="icon-btn btn-sync" data-acao="sync" aria-label="Sincronizar">${ic('sync')}</button>`}
    <button class="icon-btn" data-acao="ir" data-tela="ajustes" aria-label="Ajustes">${ic('ajustes')}</button></header>
    ${cfg.demo ? '<div class="faixa-demo">Modo demonstração: os dados ficam só neste aparelho.</div>' : ''}`;
}
function topoTela(titulo, extra = '') {
  return `<header class="topbar"><button class="icon-btn" data-acao="voltar" aria-label="Voltar">${ic('voltar')}</button><h1>${titulo}</h1>${extra}</header>`;
}
function temNovidade() {
  const visto = cfg.vistoEm || '';
  return [...dados.despesas, ...dados.grupos].some(r => r.atualizadoPor && r.atualizadoPor !== cfg.me && String(r.atualizadoEm) > visto);
}
function nav(atual) {
  const abas = [['inicio', 'Grupos', 'grupos'], ['atividade', 'Atividade', 'sino'], ['resumo', 'Resumo', 'grafico']];
  const novo = atual !== 'atividade' && temNovidade();
  return `<nav class="nav"><div class="nav-in">${abas.map(([n, rot, i]) =>
    `<button data-acao="aba" data-aba="${n}" class="${atual === n ? 'on' : ''}">${ic(i)}${n === 'atividade' && novo ? '<span class="ponto"></span>' : ''}<span>${rot}</span></button>`).join('')}</div></nav>`;
}

function itemDespesa(d) {
  const [, m, dd] = d.data.split('-');
  const data = `<div class="item-data">${MESES[+m - 1]}<b>${+dd}</b></div>`;
  if (d.tipo === 'pagamento') {
    const cred = outro(d.pagoPor);
    return `<button class="item" data-acao="abrir" data-id="${d.id}">${data}<div class="item-ic">💸</div>
      <div class="item-txt"><div class="item-tit">${esc(quem(d.pagoPor))} pagou ${cred === cfg.me ? 'você' : esc(nome(cred))}</div><div class="item-sub">Pagamento</div></div>
      <div class="item-val mt">acerto<b style="color:var(--tx)">${dinheiro(d.valor)}</b></div></button>`;
  }
  const meu = d.pagoPor === cfg.me;
  return `<button class="item" data-acao="abrir" data-id="${d.id}">${data}<div class="item-ic">${cat(d.categoria).em}</div>
    <div class="item-txt"><div class="item-tit">${esc(d.descricao)}</div><div class="item-sub">${meu ? 'Você' : esc(nome(d.pagoPor))} pagou ${dinheiro(d.valor)}</div></div>
    <div class="item-val ${meu ? 'pos' : 'neg'}">${meu ? 'te devem' : 'você deve'}<b>${dinheiro(parteDoOutro(d))}</b></div></button>`;
}

// ---------------------------------------------------------------- gráfico de gastos por mês
const ymHoje = () => hojeStr().slice(0, 7);
function mesesAte(fimYm, n = 6) {
  const [y, m] = fimYm.split('-').map(Number);
  const out = [];
  for (let i = n - 1; i >= 0; i--) { const x = new Date(y, m - 1 - i, 1); out.push(`${x.getFullYear()}-${pad(x.getMonth() + 1)}`); }
  return out;
}
function totaisPorMes(ds, meses) {
  const t = Object.fromEntries(meses.map(m => [m, 0]));
  ds.forEach(d => { const k = d.data.slice(0, 7); if (d.tipo !== 'pagamento' && k in t) t[k] += d.valor; });
  return meses.map(m => [m, t[m]]);
}
const dinheiroCurto = c => {
  const r = c / 100;
  return r >= 1000 ? `R$ ${(r / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil` : `R$ ${Math.round(r).toLocaleString('pt-BR')}`;
};
const mesAbrev = ym => MESES[+ym.slice(5) - 1];
// barras: o mês selecionado fica destacado e com o valor em cima; tocar numa barra chama `acao`
function graficoMeses(pts, selYm, acao, extra = '') {
  const max = Math.max(...pts.map(p => p[1]), 1);
  return `<div class="gf-barras" role="group" aria-label="Gastos por mês">${pts.map(([m, v]) => {
    const h = v ? Math.max(3, Math.round(v / max * 100)) : 0;
    const sel = m === selYm;
    return `<button class="gf-col ${sel ? 'sel' : ''}" data-acao="${acao}" data-mes="${m}" ${extra} title="${mesLongo(m)}: ${dinheiro(v)}" aria-label="${mesLongo(m)}: ${dinheiro(v)}" aria-pressed="${sel}">
      <span class="gf-val">${sel && v ? dinheiroCurto(v) : ''}</span>
      <span class="gf-area"><span class="gf-barra" style="height:${h}%"></span></span>
      <span class="gf-mes">${mesAbrev(m)}</span></button>`;
  }).join('')}</div>`;
}
function cartaoGrafico(pts, selYm, acao, extra = '') {
  const media = Math.round(pts.reduce((s, p) => s + p[1], 0) / pts.length);
  const sel = pts.find(p => p[0] === selYm);
  return `<section class="card-graf">
    <div class="cgf-cab"><span>Gastos por mês</span><span class="mt">média ${dinheiro(media)}</span></div>
    <div class="cgf-sel">${mesLongo(selYm)}: <b>${dinheiro(sel ? sel[1] : 0)}</b></div>
    ${graficoMeses(pts, selYm, acao, extra)}</section>`;
}
// total por categoria, maior primeiro (ds = gastos já filtrados, sem pagamentos)
function barrasCategoria(ds) {
  const porCat = {};
  ds.forEach(d => { porCat[d.categoria] = (porCat[d.categoria] || 0) + d.valor; });
  const cats = Object.entries(porCat).sort((a, b) => b[1] - a[1]);
  const max = cats.length ? cats[0][1] : 1;
  return `<div class="cats">${cats.map(([c, v]) => `<div class="cat-linha"><span class="em">${cat(c).em}</span><span class="nm">${esc(cat(c).nome)}</span><span class="vl">${dinheiro(v)}</span>
    <span class="barra"><i style="width:${Math.max(3, Math.round(v / max * 100))}%"></i></span></div>`).join('') || '<p class="vazio">Nenhum gasto neste mês.</p>'}</div>`;
}
const grupoMes = {};          // mês selecionado no gráfico de cada grupo
const grupoVista = {};        // 'gastos' (lista) ou 'relatorio' (gráficos), por grupo

// ---------------------------------------------------------------- telas
let form = null;              // formulário aberto (despesa ou pagamento)
let etapa = 'inicio';         // etapa da configuração inicial
const resumo = { mes: hojeStr().slice(0, 7), grupo: 'todos' };

const TELAS = {
  // ---------- configuração inicial
  setup: {
    html() {
      if (etapa === 'conectar') return `<div class="boas">
        <h1>Conectar à planilha</h1>
        <p>Cole o endereço do script da planilha e a chave secreta. Se você recebeu um link de configuração, eles já vêm preenchidos.</p>
        <label class="campo">Endereço do script<input id="s-url" placeholder="https://script.google.com/macros/s/…/exec" value="${esc(cfg.url || '')}" autocomplete="off"></label>
        <label class="campo">Chave secreta<input id="s-chave" value="${esc(cfg.chave || '')}" autocomplete="off"></label>
        <p class="erro" id="s-erro"></p>
        <button class="btn grad" id="s-conectar" data-acao="conectar">Conectar</button>
        <button class="link" data-acao="etapa" data-etapa="inicio">Voltar</button></div>`;
      if (etapa === 'nomes') return `<div class="boas">
        <h1>Como vocês se chamam?</h1>
        <p>Os nomes aparecem nos gastos ("Fulano pagou…"). Dá pra mudar depois nos ajustes.</p>
        <label class="campo">Seu nome<input id="s-a" maxlength="30" autocomplete="off"></label>
        <label class="campo">Nome da outra pessoa<input id="s-b" maxlength="30" autocomplete="off"></label>
        <p class="erro" id="s-erro"></p>
        <button class="btn grad" data-acao="salvarNomesSetup">Continuar</button></div>`;
      if (etapa === 'quem') return `<div class="boas">
        <h1>Quem está usando este celular?</h1>
        <p>Assim o app sabe quando é "você" e quando é a outra pessoa.</p>
        ${['A', 'B'].map(p => `<button class="grande-escolha" data-acao="souEuSetup" data-p="${p}"><span class="avatar redondo grad">${esc(inicial(nome(p)))}</span>${esc(nome(p))}</button>`).join('')}</div>`;
      return `<div class="boas">
        <div class="logo grad">R$</div>
        <h1>Controle Gastos</h1>
        <p>Lancem os gastos que vocês dividem e vejam na hora quem deve quanto. Os dados ficam numa planilha do Google de vocês.</p>
        <button class="btn grad" data-acao="etapa" data-etapa="conectar">Conectar à planilha</button>
        <button class="btn sec" data-acao="demo">Testar sem planilha</button></div>`;
    },
    montar() { const i = $('#s-url') || $('#s-a'); if (i && !i.value) i.focus(); },
  },

  // ---------- grupos
  inicio: {
    html() {
      const gs = gruposAtivos();
      const lista = gs.map(g => `<button class="card-grupo" data-acao="ir" data-tela="grupo" data-id="${g.id}">
          <div class="avatar grad">${esc(inicial(g.nome))}</div>
          <div class="cg-txt"><div class="cg-nome">${esc(g.nome)}</div><div class="cg-saldo">${textoSaldoCurto(saldo(g.id))}</div></div>
          ${ic('direita', 'mt')}</button>`).join('');
      return `${topoRaiz('Controle Gastos')}
        ${gs.length ? `<section class="saldo-geral"><div class="rot">Saldo geral</div><div class="saldo-grande">${textoSaldo(saldo(null))}</div></section>` : ''}
        <div class="lista-grupos">${lista}</div>
        ${gs.length ? '' : '<p class="vazio">Crie o primeiro grupo para começar. Pode ser "Casa", "Rolês", "Viagem pra praia"…</p>'}
        <button class="btn-linha" data-acao="novoGrupo">${ic('mais')} Novo grupo</button>
        ${gs.length ? `<button class="fab grad" data-acao="novaDespesa">${ic('recibo')}<span>Adicionar despesa</span></button>` : ''}
        ${nav('inicio')}`;
    },
  },

  grupo: {
    html({ id }) {
      const g = grupoPorId(id);
      if (!g || g.apagado) return `${topoTela('Grupo')}<p class="vazio">Esse grupo foi excluído.</p>`;
      const s = saldo(id);
      const lista = despesasAtivas().filter(d => d.grupoId === id)
        .sort((a, b) => b.data.localeCompare(a.data) || String(b.criadoEm).localeCompare(String(a.criadoEm)));
      let mesAtual = '';
      const itens = lista.map(d => {
        const ym = d.data.slice(0, 7);
        const cab = ym !== mesAtual ? `<div class="mes">${mesLongo(ym)}</div>` : '';
        mesAtual = ym;
        return cab + itemDespesa(d);
      }).join('');
      // gráfico do grupo: últimos 6 meses até hoje; se o grupo não teve gastos nesse período
      // (uma viagem antiga, por exemplo), a janela termina no último mês com gasto
      const gastos = lista.filter(d => d.tipo !== 'pagamento');
      const relatorio = grupoVista[id] === 'relatorio' && gastos.length > 0;
      let conteudo = itens || '<p class="vazio">Nenhuma despesa ainda. Toque em "Adicionar despesa".</p>';
      if (relatorio) {
        const ultimo = gastos[0].data.slice(0, 7);
        const recente = mesesAte(ymHoje()).some(m => gastos.some(d => d.data.startsWith(m)));
        const meses = mesesAte(recente ? ymHoje() : ultimo);
        if (!meses.includes(grupoMes[id])) grupoMes[id] = recente ? ymHoje() : ultimo;
        const doMes = gastos.filter(d => d.data.startsWith(grupoMes[id]));
        conteudo = cartaoGrafico(totaisPorMes(gastos, meses), grupoMes[id], 'mesGrupo', `data-grupo="${id}"`)
          + `<div class="secao-tit">Por categoria · ${mesLongo(grupoMes[id])}</div>${barrasCategoria(doMes)}`;
      }
      return `<div class="hero grad">
          <div class="hero-top"><button class="icon-btn claro" data-acao="voltar" aria-label="Voltar">${ic('voltar')}</button>
          <button class="icon-btn claro" data-acao="editarGrupo" data-id="${id}" aria-label="Editar grupo">${ic('editar')}</button></div>
          <h1 class="hero-nome">${esc(g.nome)}</h1>
          <div class="pills">
            ${s !== 0 ? `<button class="pill" data-acao="ir" data-tela="quitar" data-grupo="${id}">Quitar contas</button>` : ''}
            ${gastos.length ? `<button class="pill" data-acao="vistaGrupo" data-grupo="${id}" aria-pressed="${relatorio}">${relatorio ? 'Gastos' : 'Relatórios'}</button>` : ''}
          </div>
        </div>
        <div class="saldo-grupo">${textoSaldo(s)}</div>
        ${conteudo}
        <button class="fab grad baixo" data-acao="novaDespesa" data-grupo="${id}">${ic('recibo')}<span>Adicionar despesa</span></button>`;
    },
  },

  // ---------- nova despesa / editar despesa
  despesa: {
    html({ id, grupoId }) {
      const ex = id && dados.despesas.find(d => d.id === id);
      form = ex ? { ...ex } : { tipo: 'despesa', grupoId, descricao: '', valor: 0, categoria: 'geral', data: hojeStr(), pagoPor: cfg.me, divisao: 'igual', obs: '' };
      const g = grupoPorId(form.grupoId);
      return `${topoTela(ex ? 'Editar despesa' : 'Nova despesa', `<button class="icon-btn acao" data-acao="salvarDespesa" aria-label="Salvar">${ic('check')}</button>`)}
        <div class="form">
          <button class="chip" id="f-grupo" data-acao="escolherGrupo">Grupo: <b class="gtext">${esc(g ? g.nome : '?')}</b>${ic('baixo')}</button>
          <div class="linha-desc">
            <button class="cat-btn" id="f-cat" data-acao="escolherCategoria" aria-label="Categoria">${cat(form.categoria).em}</button>
            <input id="f-desc" placeholder="Descrição (ex.: Rodízio)" value="${esc(form.descricao)}" maxlength="80" autocomplete="off" enterkeyhint="next">
          </div>
          <div class="cat-nome" id="f-cat-nome">${esc(cat(form.categoria).nome)} · toque no ícone para trocar</div>
          <label class="campo-valor"><span>R$</span><input id="f-valor" inputmode="numeric" placeholder="0,00" value="${form.valor ? valorCampo(form.valor) : ''}" autocomplete="off"></label>
          <div class="rot" style="margin-top:4px">Como dividir?</div>
          <div class="opcoes" id="f-opcoes">${opcoesDivisao()}</div>
          <div class="previa" id="f-previa"></div>
          <label class="campo">Data<input type="date" id="f-data" value="${form.data}"></label>
          <label class="campo">Observações<textarea id="f-obs" rows="2" placeholder="Opcional">${esc(form.obs)}</textarea></label>
          <p class="erro" id="f-erro"></p>
          <button class="btn grad" data-acao="salvarDespesa">${ic('check')} Salvar</button>
          ${ex ? `<p class="meta">Adicionada por ${esc(quem(ex.criadoPor))} · ${quando(ex.criadoEm)}${ex.atualizadoEm !== ex.criadoEm ? `<br>Alterada por ${esc(quem(ex.atualizadoPor))} · ${quando(ex.atualizadoEm)}` : ''}</p>
            <button class="btn perigo" data-acao="excluirDespesa">${ic('lixo')} Excluir despesa</button>` : ''}
        </div>`;
    },
    montar({ id }) {
      $('#f-desc').addEventListener('input', e => { form.descricao = e.target.value; limparErro(); });
      mascaraValor($('#f-valor'), v => { form.valor = v; atualizarPrevia(); limparErro(); });
      $('#f-data').addEventListener('change', e => { form.data = e.target.value || hojeStr(); });
      $('#f-obs').addEventListener('input', e => { form.obs = e.target.value; });
      $('#f-desc').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('#f-valor').focus(); } });
      atualizarPrevia();
      if (!id) setTimeout(() => $('#f-desc')?.focus(), 60);
    },
  },

  // ---------- quitar contas / ver pagamento
  quitar: {
    html({ grupo, id }) {
      const ex = id && dados.despesas.find(d => d.id === id);
      const gid = ex ? ex.grupoId : grupo;
      let devedor, valor;
      if (ex) { devedor = ex.pagoPor; valor = ex.valor; }
      else { const s = saldo(gid); devedor = s > 0 ? ele() : cfg.me; valor = Math.abs(s); }
      const credor = outro(devedor);
      form = ex ? { ...ex } : { tipo: 'pagamento', grupoId: gid, descricao: 'Pagamento', categoria: 'geral', pagoPor: devedor, divisao: 'total', valor, data: hojeStr(), obs: '' };
      if (!ex && !valor) return `${topoTela('Quitar contas')}<p class="vazio">Vocês estão quites neste grupo ✨</p>`;
      return `${topoTela(ex ? 'Pagamento' : 'Quitar contas')}
        <div class="quitar">
          <div class="pq"><div class="avatar redondo neutro">${esc(inicial(nome(devedor)))}</div>${ic('seta', 'mt')}<div class="avatar redondo grad">${esc(inicial(nome(credor)))}</div></div>
          <p class="pq-txt"><b>${esc(quem(devedor))}</b> ${ex ? 'pagou' : 'paga'} <b>${credor === cfg.me ? 'você' : esc(nome(credor))}</b></p>
          <label class="campo-valor"><span>R$</span><input id="f-valor" inputmode="numeric" value="${valorCampo(form.valor)}" autocomplete="off"></label>
          <label class="campo">Data<input type="date" id="f-data" value="${form.data}"></label>
          <p class="erro" id="f-erro"></p>
          <button class="btn grad" data-acao="salvarPagamento">${ic('check')} ${ex ? 'Salvar' : 'Registrar pagamento'}</button>
          ${ex ? `<p class="meta">Registrado por ${esc(quem(ex.criadoPor))} · ${quando(ex.criadoEm)}</p><button class="btn perigo" data-acao="excluirDespesa">${ic('lixo')} Excluir pagamento</button>`
              : '<p class="meta">Registre aqui quando um passar o dinheiro pro outro (Pix, dinheiro…). O saldo do grupo volta pra zero.</p>'}
        </div>`;
    },
    montar() {
      const v = $('#f-valor');
      if (!v) return;
      mascaraValor(v, c => { form.valor = c; limparErro(); });
      $('#f-data').addEventListener('change', e => { form.data = e.target.value || hojeStr(); });
    },
  },

  // ---------- atividade
  atividade: {
    html() {
      const visto = cfg.vistoEm || '';
      const regs = [...dados.despesas.map(r => ({ t: 'd', r })), ...dados.grupos.map(r => ({ t: 'g', r }))]
        .filter(x => x.r.atualizadoEm)
        .sort((a, b) => String(b.r.atualizadoEm).localeCompare(String(a.r.atualizadoEm)))
        .slice(0, 150);
      const itens = regs.map(({ t, r }) => {
        const nova = r.atualizadoPor !== cfg.me && String(r.atualizadoEm) > visto;
        const verbo = r.apagado ? 'excluiu' : r.criadoEm === r.atualizadoEm ? 'adicionou' : 'alterou';
        const autor = `<b>${esc(quem(r.atualizadoPor))}</b>`;
        const selo = `<span class="ativ-quem ${r.atualizadoPor === cfg.me ? 'grad' : 'selo-outro'}">${esc(inicial(nome(r.atualizadoPor)))}</span>`;
        let icone, texto, sub = '';
        if (t === 'g') {
          icone = '👥';
          texto = `${autor} ${r.apagado ? 'excluiu' : r.criadoEm === r.atualizadoEm ? 'criou' : 'alterou'} o grupo “<b>${esc(r.nome)}</b>”.`;
        } else {
          const g = grupoPorId(r.grupoId);
          const emGrupo = `em “${esc(g ? g.nome : '?')}”`;
          if (r.tipo === 'pagamento') {
            icone = '💸';
            texto = `${autor} ${r.apagado ? 'excluiu um pagamento' : verbo === 'adicionou' ? 'registrou um pagamento' : 'alterou um pagamento'} ${emGrupo}.`;
            sub = `${esc(quem(r.pagoPor))} pagou ${outro(r.pagoPor) === cfg.me ? 'você' : esc(nome(outro(r.pagoPor)))} ${dinheiro(r.valor)}`;
          } else {
            icone = cat(r.categoria).em;
            texto = `${autor} ${verbo} “<b>${esc(r.descricao)}</b>” ${emGrupo}.`;
            const p = parteDoOutro(r);
            sub = r.pagoPor === cfg.me ? `<span class="pos">Você recebe ${dinheiro(p)}</span>` : `<span class="neg">Você deve ${dinheiro(p)}</span>`;
          }
        }
        if (r.apagado) sub = '';
        const clicavel = t === 'd' && !r.apagado;
        return `<${clicavel ? 'button' : 'div'} class="ativ ${nova ? 'nova' : ''} ${r.apagado ? 'apagada' : ''}" ${clicavel ? `data-acao="abrir" data-id="${r.id}"` : ''}>
          <div class="item-ic">${icone}${selo}</div>
          <div class="ativ-txt">${texto}${sub ? `<div class="sub">${sub}</div>` : ''}<div class="hora">${quando(r.atualizadoEm)}</div></div></${clicavel ? 'button' : 'div'}>`;
      }).join('');
      return `${topoRaiz('Atividade')}${itens || '<p class="vazio">Nada por aqui ainda.</p>'}${nav('atividade')}`;
    },
    montar() { cfg.vistoEm = agoraIso(); persistir(); },
  },

  // ---------- resumo do mês
  resumo: {
    html() {
      const gs = gruposAtivos();
      if (resumo.grupo !== 'todos' && !gs.some(g => g.id === resumo.grupo)) resumo.grupo = 'todos';
      const ds = despesasAtivas().filter(d => d.tipo !== 'pagamento' && d.data.startsWith(resumo.mes) && (resumo.grupo === 'todos' || d.grupoId === resumo.grupo));
      const soma = f => ds.reduce((t, d) => t + f(d), 0);
      const total = soma(d => d.valor);
      // gráfico: últimos 6 meses até hoje; se o mês escolhido estiver fora, a janela vai até ele
      const fim = mesesAte(ymHoje()).includes(resumo.mes) ? ymHoje() : resumo.mes;
      const doFiltro = despesasAtivas().filter(d => resumo.grupo === 'todos' || d.grupoId === resumo.grupo);
      const grafico = cartaoGrafico(totaisPorMes(doFiltro, mesesAte(fim)), resumo.mes, 'mesGrafico');
      return `${topoRaiz('Resumo')}
        <div class="mes-nav"><button class="icon-btn" data-acao="mes" data-delta="-1" aria-label="Mês anterior">${ic('voltar')}</button>
          <b>${mesLongo(resumo.mes)}</b>
          <button class="icon-btn" data-acao="mes" data-delta="1" aria-label="Próximo mês">${ic('direita')}</button></div>
        <div class="filtro"><select id="r-grupo" aria-label="Grupo"><option value="todos">Todos os grupos</option>
          ${gs.map(g => `<option value="${g.id}" ${resumo.grupo === g.id ? 'selected' : ''}>${esc(g.nome)}</option>`).join('')}</select></div>
        ${grafico}
        <div class="metricas">
          <div class="metrica destaque"><div class="rot">Total gasto juntos</div><b class="gtext">${dinheiro(total)}</b></div>
          <div class="metrica"><div class="rot">Sua parte</div><b>${dinheiro(soma(minhaParte))}</b></div>
          <div class="metrica"><div class="rot">Parte de ${esc(nome(ele()))}</div><b>${dinheiro(total - soma(minhaParte))}</b></div>
          <div class="metrica"><div class="rot">Você pagou</div><b>${dinheiro(soma(d => (d.pagoPor === cfg.me ? d.valor : 0)))}</b></div>
          <div class="metrica"><div class="rot">${esc(nome(ele()))} pagou</div><b>${dinheiro(soma(d => (d.pagoPor !== cfg.me ? d.valor : 0)))}</b></div>
        </div>
        <div class="secao-tit">Por categoria</div>
        ${barrasCategoria(ds)}
        ${nav('resumo')}`;
    },
    montar() { $('#r-grupo').addEventListener('change', e => { resumo.grupo = e.target.value; render(); }); },
  },

  // ---------- ajustes
  ajustes: {
    html() {
      const temas = Object.entries(TEMAS).map(([k, [n, a, b]]) =>
        `<button class="tema ${(cfg.tema || 'rosa') === k ? 'on' : ''}" data-acao="tema" data-t="${k}"><span class="amostra" style="background:linear-gradient(120deg,${a},${b})"></span>${n}</button>`).join('');
      const conexao = cfg.demo
        ? `<p>Você está no modo demonstração. Os gastos ficam só neste aparelho e não aparecem no outro celular.</p>
           <button class="btn grad" data-acao="sairDemo">Conectar a uma planilha</button>`
        : `<p>${sinc.erro ? `⚠️ ${esc(sinc.erro)}` : 'Conectado à planilha.'}${fila.length ? ` ${fila.length} alteração(ões) esperando para enviar.` : ''}</p>
           <div class="url">${esc(cfg.url)}</div>
           <button class="btn sec" data-acao="sync">${ic('sync')} Sincronizar agora</button>
           <button class="btn sec" data-acao="compartilhar">${ic('compartilhar')} Enviar link para ${esc(nome(ele()))}</button>
           <p>O link já leva o endereço e a chave secreta. Mande só para ${esc(nome(ele()))}.</p>
           <button class="btn perigo" data-acao="desconectar">Desconectar este celular</button>`;
      return `${topoTela('Ajustes')}
        <div class="bloco"><h2>Cor do app</h2><div class="temas">${temas}</div></div>
        <div class="bloco"><h2>Este celular é de</h2><div class="dupla">
          ${['A', 'B'].map(p => `<button class="escolha ${cfg.me === p ? 'on' : ''}" data-acao="souEu" data-p="${p}">${esc(nome(p))}</button>`).join('')}</div></div>
        <div class="bloco"><h2>Nomes</h2>
          <input id="n-a" value="${esc(dados.pessoas.A)}" maxlength="30" aria-label="Nome da pessoa 1">
          <input id="n-b" value="${esc(dados.pessoas.B)}" maxlength="30" aria-label="Nome da pessoa 2">
          <button class="btn sec" data-acao="salvarNomes">Salvar nomes</button></div>
        <div class="bloco"><h2>Planilha</h2>${conexao}</div>
        <p class="vazio" style="padding:8px">Controle Gastos ${VERSAO}</p>`;
    },
  },
};

// ---------------------------------------------------------------- ajudantes do formulário
function opcoesDivisao() {
  const o = nome(ele());
  const ops = [
    [cfg.me, 'igual', 'Você pagou, dividir igualmente'],
    [cfg.me, 'total', `Você pagou, ${o} deve tudo`],
    [ele(), 'igual', `${o} pagou, dividir igualmente`],
    [ele(), 'total', `${o} pagou, você deve tudo`],
  ];
  return ops.map(([p, d, txt]) => `<button class="opcao ${form.pagoPor === p && form.divisao === d ? 'on' : ''}" data-acao="divisao" data-p="${p}" data-d="${d}"><span class="bolinha"></span><span>${esc(txt)}</span></button>`).join('');
}
function atualizarPrevia() {
  const el = $('#f-previa');
  if (!el) return;
  if (!form.valor) { el.innerHTML = ''; return; }
  const p = parteDoOutro(form);
  el.innerHTML = form.pagoPor === cfg.me
    ? `${esc(nome(ele()))} vai te dever <b class="pos">${dinheiro(p)}</b>`
    : `Você vai dever <b class="neg">${dinheiro(p)}</b> a ${esc(nome(ele()))}`;
}
function mascaraValor(input, aoMudar) {
  input.addEventListener('input', () => {
    const dig = input.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 9);
    const c = parseInt(dig || '0', 10);
    input.value = c ? valorCampo(c) : '';
    aoMudar(c);
  });
}
const erro = msg => { const e = $('#f-erro') || $('#s-erro'); if (e) e.textContent = msg; };
const limparErro = () => erro('');

function concluirSetup() {
  cfg.vistoEm = agoraIso();
  persistir();
  pilha = [{ nome: 'inicio', params: {} }];
  render();
  sincronizar();
}

function semearDemo() {
  const d = new Date();
  const dia = n => { const x = new Date(d); x.setDate(d.getDate() - n); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`; };
  const base = { criadoPor: 'A', atualizadoPor: 'A' };
  const t = agoraIso();
  const g1 = { id: novoId(), nome: 'Nós dois', criadoEm: t, atualizadoEm: t, ...base };
  const g2 = { id: novoId(), nome: 'Viagem', criadoEm: t, atualizadoEm: t, ...base };
  dados.grupos = [g1, g2];
  const ex = [
    [g1, 'Rodízio', 27986, 'restaurante', 1, 'B', 'igual'],
    [g1, 'Café do lado', 34848, 'lanche', 2, 'A', 'igual'],
    [g1, 'Mercado da semana', 21290, 'mercado', 3, 'A', 'igual'],
    [g1, 'Lanche', 1990, 'lanche', 5, 'B', 'total'],
    [g1, 'Uber pra casa', 3240, 'uber', 6, 'B', 'igual'],
    [g1, 'Saquê', 8800, 'bebidas', 7, 'A', 'igual'],
    [g1, 'Mercado', 18750, 'mercado', 34, 'B', 'igual'],
    [g1, 'Pizza', 9800, 'delivery', 40, 'A', 'igual'],
    [g1, 'Cinema', 7600, 'cinema', 66, 'A', 'igual'],
    [g1, 'Mercado do mês', 31200, 'mercado', 72, 'B', 'igual'],
    [g1, 'Jantar fora', 15400, 'restaurante', 101, 'A', 'igual'],
    [g1, 'Farmácia', 4500, 'saude', 130, 'B', 'total'],
    [g2, 'Hotel', 48000, 'hotel', 12, 'A', 'igual'],
    [g2, 'Gasolina', 22000, 'combustivel', 13, 'B', 'igual'],
  ];
  dados.despesas = ex.map(([g, desc, valor, categoria, n, pagoPor, divisao]) => {
    const quando = new Date(Date.now() - n * 864e5).toISOString();
    return { id: novoId(), grupoId: g.id, tipo: 'despesa', descricao: desc, valor, categoria, data: dia(n), pagoPor, divisao, obs: '', criadoPor: pagoPor, criadoEm: quando, atualizadoPor: pagoPor, atualizadoEm: quando };
  });
}

function zerarAparelho() {
  const tema = cfg.tema;
  cfg = { tema };
  dados = { pessoas: { A: '', B: '' }, grupos: [], despesas: [] };
  fila = [];
  sinc.erro = '';
  persistir();
}

// ---------------------------------------------------------------- ações (botões)
const ACOES = {
  voltar,
  aba: d => aba(d.aba),
  ir: d => ir(d.tela, { id: d.id, grupo: d.grupo }),
  sync: () => sincronizar(true).then(ok => { if (ok) toast('Tudo sincronizado'); if (topo().nome === 'ajustes') render(); }),

  // configuração
  etapa: d => { etapa = d.etapa; render(); },
  demo: () => { cfg.demo = true; etapa = 'nomes'; persistir(); render(); },
  async conectar() {
    const url = $('#s-url').value.trim();
    const chave = $('#s-chave').value.trim();
    if (!/^https:\/\/script\.google(usercontent)?\.com\//.test(url)) return erro('Esse endereço não parece ser de um script do Google. Ele começa com https://script.google.com/');
    if (!chave) return erro('Falta a chave secreta.');
    Object.assign(cfg, { url, chave, demo: false });
    persistir();
    const b = $('#s-conectar');
    b.disabled = true; b.textContent = 'Conectando…';
    const ok = await sincronizar();
    if (!ok) { b.disabled = false; b.textContent = 'Conectar'; return erro(sinc.erro); }
    etapa = dados.pessoas.A ? 'quem' : 'nomes';
    render();
  },
  salvarNomesSetup() {
    const a = $('#s-a').value.trim(), b = $('#s-b').value.trim();
    if (!a || !b) return erro('Preencha os dois nomes.');
    cfg.me = 'A';
    dados.pessoas = { A: a, B: b };
    if (cfg.demo) semearDemo();
    else fila.push({ tabela: 'config', registro: { pessoaA: a, pessoaB: b } });
    concluirSetup();
  },
  souEuSetup: d => { cfg.me = d.p; concluirSetup(); },

  // grupos
  novoGrupo() {
    const s = abrirSheet('Novo grupo', `<input id="g-nome" placeholder="Nome do grupo" maxlength="40" autocomplete="off" enterkeyhint="done"><p class="erro" id="g-erro"></p><button class="btn grad" data-acao="criarGrupo">Criar grupo</button>`);
    const i = $('#g-nome', s);
    i.focus();
    i.addEventListener('keydown', e => { if (e.key === 'Enter') ACOES.criarGrupo(); });
  },
  criarGrupo() {
    const n = $('#g-nome').value.trim();
    if (!n) { $('#g-erro').textContent = 'Dê um nome ao grupo.'; return; }
    const g = { id: novoId(), nome: n };
    salvar('grupos', g);
    render();
    fecharSheet(() => ir('grupo', { id: g.id }));
  },
  editarGrupo(d) {
    const g = grupoPorId(d.id);
    const s = abrirSheet('Editar grupo', `<input id="g-nome" value="${esc(g.nome)}" maxlength="40" autocomplete="off"><p class="erro" id="g-erro"></p>
      <button class="btn grad" data-acao="renomearGrupo" data-id="${g.id}">Salvar nome</button>
      <button class="btn perigo" data-acao="excluirGrupo" data-id="${g.id}">${ic('lixo')} Excluir grupo</button>`);
    $('#g-nome', s).focus();
  },
  renomearGrupo(d) {
    const n = $('#g-nome').value.trim();
    if (!n) { $('#g-erro').textContent = 'Dê um nome ao grupo.'; return; }
    salvar('grupos', { ...grupoPorId(d.id), nome: n });
    render();
    fecharSheet();
  },
  excluirGrupo(d) {
    const g = grupoPorId(d.id);
    const s = saldo(g.id);
    const aviso = s ? `Atenção: este grupo ainda tem saldo em aberto (${dinheiro(Math.abs(s))}). Ele deixa de contar no saldo geral.\n\n` : '';
    fecharSheet(async () => {
      if (!await confirmar(`Excluir "${g.nome}"?`, `${aviso}Os gastos continuam guardados na planilha.`, 'Excluir grupo')) return;
      salvar('grupos', { ...g, apagado: true });
      voltar();
    });
  },

  // despesas
  novaDespesa(d) {
    const gs = gruposAtivos();
    if (!gs.length) return ACOES.novoGrupo();
    const gid = d.grupo || (gs.some(g => g.id === cfg.ultimoGrupo) ? cfg.ultimoGrupo : gs[0].id);
    ir('despesa', { grupoId: gid });
  },
  abrir(d) {
    const x = dados.despesas.find(e => e.id === d.id);
    if (!x) return;
    if (x.tipo === 'pagamento') ir('quitar', { id: x.id });
    else ir('despesa', { id: x.id });
  },
  divisao(d) {
    form.pagoPor = d.p; form.divisao = d.d;
    $('#f-opcoes').innerHTML = opcoesDivisao();
    atualizarPrevia();
  },
  escolherGrupo() {
    abrirSheet('Escolher grupo', gruposAtivos().map(g => `<button class="linha-op ${g.id === form.grupoId ? 'on' : ''}" data-acao="pegarGrupo" data-id="${g.id}"><span class="avatar grad">${esc(inicial(g.nome))}</span>${esc(g.nome)}</button>`).join(''));
  },
  pegarGrupo(d) {
    form.grupoId = d.id;
    $('#f-grupo b').textContent = grupoPorId(d.id).nome;
    fecharSheet();
  },
  escolherCategoria() {
    abrirSheet('Categoria', CATEGORIAS.map(g => `<div class="rot">${g.grupo}</div><div class="grade-cat">${g.itens.map(([id, n, em]) =>
      `<button class="cat-op ${form.categoria === id ? 'on' : ''}" data-acao="pegarCategoria" data-id="${id}"><span>${em}</span>${esc(n)}</button>`).join('')}</div>`).join(''));
  },
  pegarCategoria(d) {
    form.categoria = d.id;
    $('#f-cat').textContent = cat(d.id).em;
    $('#f-cat-nome').textContent = cat(d.id).nome;
    fecharSheet();
  },
  salvarDespesa() {
    form.descricao = form.descricao.trim();
    if (!form.descricao) { erro('Escreva uma descrição.'); $('#f-desc').focus(); return; }
    if (!(form.valor > 0)) { erro('Coloque o valor.'); $('#f-valor').focus(); return; }
    if (!grupoPorId(form.grupoId)) { erro('Escolha um grupo.'); return; }
    const novo = !form.id;
    if (novo) form.id = novoId();
    salvar('despesas', { ...form });
    cfg.ultimoGrupo = form.grupoId;
    persistir();
    toast(novo ? 'Despesa adicionada' : 'Despesa salva');
    voltar();
  },
  salvarPagamento() {
    if (!(form.valor > 0)) { erro('Coloque o valor.'); return; }
    const novo = !form.id;
    if (novo) form.id = novoId();
    salvar('despesas', { ...form });
    toast(novo ? 'Pagamento registrado' : 'Pagamento salvo');
    voltar();
  },
  async excluirDespesa() {
    const pag = form.tipo === 'pagamento';
    if (!await confirmar(pag ? 'Excluir este pagamento?' : `Excluir "${form.descricao}"?`, 'O saldo do grupo será recalculado.', 'Excluir')) return;
    const orig = dados.despesas.find(d => d.id === form.id);
    salvar('despesas', { ...orig, apagado: true });
    toast(pag ? 'Pagamento excluído' : 'Despesa excluída');
    voltar();
  },

  // gráficos
  mesGrafico(d) { const y = scrollY; resumo.mes = d.mes; render(); scrollTo(0, y); },
  vistaGrupo(d) { grupoVista[d.grupo] = grupoVista[d.grupo] === 'relatorio' ? 'gastos' : 'relatorio'; render(); },
  mesGrupo(d) { const y = scrollY; grupoMes[d.grupo] = d.mes; render(); scrollTo(0, y); },

  // resumo
  mes(d) {
    const [y, m] = resumo.mes.split('-').map(Number);
    const x = new Date(y, m - 1 + Number(d.delta), 1);
    resumo.mes = `${x.getFullYear()}-${pad(x.getMonth() + 1)}`;
    render();
  },

  // ajustes
  tema(d) { cfg.tema = d.t; persistir(); aplicarTema(); render(); },
  souEu(d) { cfg.me = d.p; persistir(); render(); toast(`Este celular agora é de ${nome(d.p)}`); },
  salvarNomes() {
    const a = $('#n-a').value.trim(), b = $('#n-b').value.trim();
    if (!a || !b) return toast('Preencha os dois nomes');
    salvarNomes(a, b);
    render();
    toast('Nomes salvos');
  },
  async compartilhar() {
    const cod = btoa(unescape(encodeURIComponent(JSON.stringify({ u: cfg.url, c: cfg.chave }))));
    const link = `${location.origin}${location.pathname}#cfg=${cod}`;
    if (navigator.share) {
      try { await navigator.share({ title: 'Controle Gastos', text: 'Abre esse link no Chrome do seu celular pra conectar o app:', url: link }); } catch { /* cancelado */ }
    } else {
      try { await navigator.clipboard.writeText(link); toast('Link copiado'); }
      catch { abrirSheet('Link de configuração', `<p class="msg">Copie e mande para ${esc(nome(ele()))}:</p><textarea rows="4" readonly>${esc(link)}</textarea>`); }
    }
  },
  async desconectar() {
    if (!await confirmar('Desconectar este celular?', 'Os dados continuam na planilha. Para voltar, use o link de configuração de novo.', 'Desconectar')) return;
    zerarAparelho();
    etapa = 'inicio';
    pilha = [{ nome: 'setup', params: {} }];
    render();
  },
  async sairDemo() {
    if (!await confirmar('Conectar a uma planilha', 'Os gastos de demonstração serão apagados deste aparelho.', 'Continuar')) return;
    zerarAparelho();
    etapa = 'conectar';
    pilha = [{ nome: 'setup', params: {} }];
    render();
  },
};

// ---------------------------------------------------------------- início
function iniciar() {
  aplicarTema();

  // link de configuração enviado pelo outro celular: #cfg=...
  const m = location.hash.match(/^#cfg=(.+)$/);
  let veioDeLink = false;
  if (m) {
    try {
      const o = JSON.parse(decodeURIComponent(escape(atob(m[1]))));
      if (o.u && o.c) {
        if (cfg.me && !cfg.demo) { cfg.url = o.u; cfg.chave = o.c; persistir(); toast('Conexão atualizada'); }
        else { zerarAparelho(); cfg.url = o.u; cfg.chave = o.c; persistir(); veioDeLink = true; }
      }
    } catch { toast('Link de configuração inválido'); }
    history.replaceState(null, '', location.pathname);
  }

  if (!cfg.me) { etapa = veioDeLink ? 'conectar' : 'inicio'; pilha = [{ nome: 'setup', params: {} }]; }
  else pilha = [{ nome: 'inicio', params: {} }];
  render();
  sincronizar();

  setInterval(() => { if (document.visibilityState === 'visible') sincronizar(); }, 30000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sincronizar(); });
  addEventListener('online', () => sincronizar());

  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
}

iniciar();
