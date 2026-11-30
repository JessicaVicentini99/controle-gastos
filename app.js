'use strict';
/* Conta Gastos — app para dividir gastos entre duas pessoas.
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
// desenhos em icones.js (Phosphor): UI no peso regular, categorias no duotone
// (se icones.js ainda não carregou, por um index.html antigo em cache, o app funciona sem os desenhos)
const temIcones = typeof ICONES_UI !== 'undefined';
const ic = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 256 256" aria-hidden="true">${temIcones ? ICONES_UI[n] || '' : ''}</svg>`;
const catIc = id => `<svg class="ci" viewBox="0 0 256 256" aria-hidden="true">${temIcones ? ICONES_CAT[id] || ICONES_CAT.geral : ''}</svg>`;

// ---------------------------------------------------------------- temas e categorias
const TEMAS = {
  rosa: ['Rosa', '#FF4F9A', '#FF9BC8'],
  roxo: ['Roxo', '#7A4DFF', '#C77DFF'],
  laranja: ['Laranja', '#FF6A3D', '#FFB547'],
  azul: ['Azul', '#2F6BFF', '#38D0FF'],
  por: ['Pôr do sol', '#FF4F9A', '#FFB547'],
  galaxia: ['Galáxia', '#7A4DFF', '#38D0FF'],
  pessego: ['Pêssego', '#FF40C8', '#FF6B6B'],
  magenta: ['Magenta', '#B62AD0', '#F0129E'],
  neon: ['Neon', '#E040FB', '#2D3BFF'],
  chiclete: ['Chiclete', '#E6409C', '#F68BC4'],
  menta: ['Menta', '#8BF07A', '#2EE6D3', 'claro'],
  tropical: ['Tropical', '#F5D93A', '#FF7A6B', 'claro'],
};
function aplicarTema() {
  const t = TEMAS[cfg.tema] || TEMAS.rosa;
  document.documentElement.style.setProperty('--g1', t[1]);
  document.documentElement.style.setProperty('--g2', t[2]);
  document.documentElement.classList.toggle('glass', cfg.estilo === 'glass');
  const claro = cfg.modo === 'claro';
  document.documentElement.classList.toggle('claro', claro);
  // cor da barra do Android e dos controles nativos
  const meta = (n, v) => { const m = document.querySelector(`meta[name="${n}"]`); if (m) m.content = v; };
  meta('theme-color', claro ? '#F4F3F8' : '#111115');
  meta('color-scheme', claro ? 'light' : 'dark');
  // degradê claro: texto escuro por cima
  document.documentElement.style.setProperty('--on-grad', t[3] === 'claro' ? '#17171D' : '#fff');
}

const CATEGORIAS = [
  { grupo: 'Comidas e bebidas', itens: [['restaurante', 'Restaurante'], ['mercado', 'Mercado'], ['lanche', 'Lanche e café'], ['delivery', 'Delivery'], ['bebidas', 'Bebidas'], ['comida-outros', 'Outros']] },
  { grupo: 'Casa', itens: [['aluguel', 'Aluguel'], ['contas', 'Água, luz e gás'], ['internet', 'Internet e celular'], ['manutencao', 'Manutenção'], ['moveis', 'Móveis e eletrônicos'], ['limpeza', 'Limpeza'], ['pets', 'Pets'], ['casa-outros', 'Outros']] },
  { grupo: 'Lazer', itens: [['cinema', 'Filmes e séries'], ['jogos', 'Jogos'], ['musica', 'Música e shows'], ['passeios', 'Passeios'], ['esportes', 'Esportes'], ['lazer-outros', 'Outros']] },
  { grupo: 'Transporte', itens: [['uber', 'Uber e táxi'], ['combustivel', 'Combustível'], ['estacionamento', 'Estacionamento'], ['onibus', 'Ônibus e metrô'], ['aviao', 'Avião'], ['hotel', 'Hotel'], ['carro', 'Carro']] },
  { grupo: 'Vida', itens: [['saude', 'Saúde e farmácia'], ['presentes', 'Presentes'], ['roupas', 'Roupas'], ['beleza', 'Beleza'], ['educacao', 'Educação'], ['vida-outros', 'Outros']] },
  { grupo: 'Sem categoria', itens: [['geral', 'Geral']] },
];
const CAT = {};
CATEGORIAS.forEach(g => g.itens.forEach(([id, nome]) => { CAT[id] = { id, nome, em: catIc(id) }; }));
const cat = id => CAT[id] || CAT.geral;

// ---------------------------------------------------------------- estado
let cfg = lerJSON('cg-config', {});      // url, chave, demo, me, tema, vistoEm, ultimoGrupo
let dados = lerJSON('cg-dados', { pessoas: { A: '', B: '' }, grupos: [], despesas: [] });
let fila = lerJSON('cg-fila', []);       // alterações ainda não enviadas à planilha
const persistir = () => { gravarJSON('cg-config', cfg); gravarJSON('cg-dados', dados); gravarJSON('cg-fila', fila); };

// Gastos pessoais: outra planilha, só de quem usa este celular. O endereço e a chave dela
// ficam só aqui (nunca vão no link de configuração) e esses gastos nunca entram na planilha dos dois.
const PESSOAL = 'pessoal';                // grupoId dos gastos pessoais
let pesCfg = lerJSON('cg-p-config', {});  // url, chave, versao, semeado
const ehPessoal = d => !!d && d.grupoId === PESSOAL;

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
  return `<span class="quitado">${catIc('quitado')}<span class="gtext">Tudo quitado</span></span>`;
}
function textoSaldoCurto(s) {
  if (s > 0) return `<span class="pos">te devem ${dinheiro(s)}</span>`;
  if (s < 0) return `<span class="neg">você deve ${dinheiro(-s)}</span>`;
  return '<span class="cor-tema">tudo quitado</span>';
}

// ---------------------------------------------------------------- gravação e sincronização
// as duas "bases": a compartilhada (planilha dos dois) e a pessoal (planilha só sua)
const sinc = { rodando: false, deNovo: false, erro: '' };
const COMP = {
  get dados() { return dados; }, set dados(v) { dados = v; },
  get fila() { return fila; }, set fila(v) { fila = v; },
  get url() { return cfg.url; },
  sinc,
  gruposOk: () => new Set(gruposAtivos().map(g => g.id)),
  persistir: () => persistir(),
  sincronizar: () => sincronizar(),
};
const PES = {
  dados: lerJSON('cg-p-dados', { despesas: [] }),
  fila: lerJSON('cg-p-fila', []),   // sem planilha pessoal, as alterações esperam aqui até conectar
  get url() { return pesCfg.url; },
  sinc: { rodando: false, deNovo: false, erro: '' },
  gruposOk: () => new Set([PESSOAL]),
  persistir() { gravarJSON('cg-p-config', pesCfg); gravarJSON('cg-p-dados', PES.dados); gravarJSON('cg-p-fila', PES.fila); },
  sincronizar: () => sincronizarPessoal(),
};
const baseDe = d => (ehPessoal(d) ? PES : COMP);
// base só no aparelho (demonstração)? A pessoal vale de verdade quando tem planilha, mesmo no modo demonstração.
const soLocal = b => cfg.demo && !(b === PES && pesCfg.url);
const acharDespesa = id => dados.despesas.find(d => d.id === id) || PES.dados.despesas.find(d => d.id === id);
const gastosPessoais = () => PES.dados.despesas.filter(d => !d.apagado && ehPessoal(d));

function aplicar(tabela, reg, b = COMP) {
  if (tabela === 'config') {
    if (reg.pessoaA != null) dados.pessoas.A = reg.pessoaA;
    if (reg.pessoaB != null) dados.pessoas.B = reg.pessoaB;
    return;
  }
  const lista = b.dados[tabela];
  const i = lista.findIndex(x => x.id === reg.id);
  if (i >= 0) lista[i] = { ...lista[i], ...reg };
  else lista.push({ ...reg });
}

// gasto pessoal vai para a base pessoal; todo o resto, para a planilha dos dois
function salvar(tabela, reg) {
  const b = tabela === 'despesas' ? baseDe(reg) : COMP;
  const agora = agoraIso();
  if (!reg.criadoEm) { reg.criadoEm = agora; reg.criadoPor = cfg.me; }
  reg.atualizadoEm = agora;
  reg.atualizadoPor = cfg.me;
  aplicar(tabela, reg, b);
  if (!soLocal(b)) b.fila.push({ tabela, registro: { ...reg } });
  if (soLocal(b) || b === PES) gerarRepeticoes(b);
  b.persistir();
  b.sincronizar();
}

function salvarNomes(a, b) {
  const reg = { pessoaA: a, pessoaB: b };
  aplicar('config', reg);
  if (!cfg.demo) fila.push({ tabela: 'config', registro: reg });
  persistir();
  sincronizar();
}

// ---------------------------------------------------------------- gastos que se repetem
// O gasto "de origem" guarda a regra (campo `regra`, JSON):
//   { freq: 'dia'|'semana'|'mes'|'ano', intervalo: n, fim: { tipo: 'nunca'|'data'|'vezes', data?, vezes? } }
// As próximas vezes viram gastos normais, com id `<idOrigem>@<data>` e `serieId` = id da origem.
// O id fixo evita duplicar quando os dois celulares lançam a mesma vez.
const DIAS_SEMANA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const partesData = s => s.split('-').map(Number);
const diasNoMes = (y, m) => new Date(y, m, 0).getDate();
function somarData(dataStr, freq, n) {
  const [y, m, d] = partesData(dataStr);
  if (freq === 'dia' || freq === 'semana') {
    const x = new Date(y, m - 1, d + (freq === 'dia' ? n : 7 * n));
    return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
  }
  // mês/ano: dia 31 vira o último dia em meses mais curtos
  const t = y * 12 + (m - 1) + (freq === 'mes' ? n : 12 * n);
  const ny = Math.floor(t / 12), nm = (t % 12) + 1;
  return `${ny}-${pad(nm)}-${pad(Math.min(d, diasNoMes(ny, nm)))}`;
}
function lerRegra(r) {
  if (!r) return null;
  try {
    const o = typeof r === 'string' ? JSON.parse(r) : r;
    if (!['dia', 'semana', 'mes', 'ano'].includes(o.freq)) return null;
    o.intervalo = Math.max(1, parseInt(o.intervalo, 10) || 1);
    o.fim = o.fim || { tipo: 'nunca' };
    return o;
  } catch { return null; }
}
// datas das próximas vezes (sem contar a primeira) até `ate`
function datasDaSerie(origem, ate) {
  const r = lerRegra(origem.regra);
  if (!r) return [];
  const out = [];
  for (let k = 1; k < 1000; k++) {
    if (r.fim.tipo === 'vezes' && k >= r.fim.vezes) break;
    const dt = somarData(origem.data, r.freq, k * r.intervalo);
    if (dt > ate || (r.fim.tipo === 'data' && dt > r.fim.data)) break;
    if (r.desde && dt <= r.desde) continue;
    out.push(dt);
  }
  return out;
}
function textoRegra(r, dataStr) {
  if (!r) return 'Não se repete';
  const [y, m, d] = partesData(dataStr);
  const w = new Date(y, m - 1, d).getDay();
  const dia = DIAS_SEMANA[w];
  const n = r.intervalo;
  let t;
  if (r.freq === 'dia') t = n === 1 ? 'Todo dia' : `A cada ${n} dias`;
  else if (r.freq === 'semana') t = n === 1 ? `${w === 0 || w === 6 ? 'Todo' : 'Toda'} ${dia}` : `A cada ${n} semanas (${dia})`;
  else if (r.freq === 'mes') t = n === 1 ? `Todo mês no dia ${d}` : `A cada ${n} meses no dia ${d}`;
  else t = n === 1 ? `Todo ano em ${d} de ${MESES_LONGOS[m - 1]}` : `A cada ${n} anos em ${d} de ${MESES_LONGOS[m - 1]}`;
  if (r.fim.tipo === 'data') { const [fy, fm, fd] = partesData(r.fim.data); t += `, até ${fd} de ${MESES[fm - 1]} de ${fy}`; }
  if (r.fim.tipo === 'vezes') t += `, ${r.fim.vezes} vezes`;
  return t;
}
// encerra a série: nada é lançado depois de `data` (ou a partir dela, se incluirEsta).
// Também exclui os lançamentos que já existem nesse trecho.
function encerrarSerie(origem, data, incluirEsta) {
  const r = lerRegra(origem.regra);
  if (r) {
    r.fim = { tipo: 'data', data: incluirEsta ? somarData(data, 'dia', -1) : data };
    salvar('despesas', { ...origem, regra: JSON.stringify(r), apagado: origem.apagado || (incluirEsta && origem.data >= data) });
  }
  baseDe(origem).dados.despesas
    .filter(d => d.serieId === origem.id && !d.apagado && (incluirEsta ? d.data >= data : d.data > data))
    .forEach(d => salvar('despesas', { ...d, apagado: true }));
}
const origemDe = d => (d.serieId ? baseDe(d).dados.despesas.find(x => x.id === d.serieId) : d.regra ? d : null);

// lança as vezes que já chegaram. Com planilha, só roda depois de sincronizar sem pendências,
// para não recriar uma vez que o outro celular acabou de excluir.
function gerarRepeticoes(b = COMP) {
  const local = soLocal(b);
  if (!cfg.me || (!local && b.url && (b.fila.length || b.sinc.erro))) return 0;
  if (!local && b === COMP && !b.url) return 0;
  const { dados } = b;
  const hoje = hojeStr();
  const gruposOk = b.gruposOk();
  const ids = new Set(dados.despesas.map(d => d.id));
  // última vez já lançada de cada série (mesmo as excluídas): se a regra ou a data mudar, não relança o passado
  const ultima = {};
  dados.despesas.forEach(d => { if (d.serieId && !(ultima[d.serieId] >= d.data)) ultima[d.serieId] = d.data; });
  let novos = 0;
  for (const o of dados.despesas.filter(d => d.regra && !d.serieId && gruposOk.has(d.grupoId))) {
    for (const dt of datasDaSerie(o, hoje)) {
      const id = `${o.id}@${dt}`;
      if (ids.has(id) || (ultima[o.id] && dt <= ultima[o.id])) continue;
      // carimbo de tempo da própria data: se alguém excluir essa vez depois, a exclusão (mais nova) vence
      const ts = `${dt}T00:00:00.000Z`;
      const reg = { id, grupoId: o.grupoId, tipo: 'despesa', descricao: o.descricao, valor: o.valor, categoria: o.categoria, data: dt,
        pagoPor: o.pagoPor, divisao: o.divisao, obs: '', regra: '', serieId: o.id,
        criadoPor: o.criadoPor, criadoEm: ts, atualizadoPor: o.criadoPor, atualizadoEm: ts };
      aplicar('despesas', reg, b);
      if (!local) b.fila.push({ tabela: 'despesas', registro: { ...reg } });
      ids.add(id);
      novos++;
    }
  }
  if (novos) b.persistir();
  return novos;
}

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
    cfg.versaoPlanilha = j.versao || 1;
    persistir();
    if (gerarRepeticoes()) sinc.deNovo = true;   // envia as vezes recém-lançadas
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

// sincroniza a planilha pessoal (só deste celular)
async function sincronizarPessoal(avisar = false) {
  const s = PES.sinc;
  if (!pesCfg.url) return false;
  if (s.rodando) { s.deNovo = true; return false; }
  s.rodando = true;
  // na primeira vez só lê a planilha (sem enviar nada) para conferir que ela é mesmo pessoal
  const enviando = pesCfg.verificada ? PES.fila.length : 0;
  try {
    const r = await fetch(pesCfg.url, { method: 'POST', body: JSON.stringify({ chave: pesCfg.chave, ops: PES.fila.slice(0, enviando) }) });
    const j = await r.json();
    if (!j.ok) throw new Error(j.erro === 'chave' ? 'Chave secreta errada' : (j.erro || 'Erro na planilha'));
    // segurança: se for a planilha dos dois, não manda nada pessoal pra lá
    const c = j.dados.config || {};
    if ((j.dados.grupos || []).length || c.pessoaA || c.pessoaB) throw new Error('Essa é a planilha compartilhada. Use uma planilha só sua.');
    if (!pesCfg.verificada) { pesCfg.verificada = true; if (PES.fila.length) s.deNovo = true; }
    PES.fila = PES.fila.slice(enviando);
    PES.dados = { despesas: (j.dados.despesas || []).filter(ehPessoal) };
    for (const op of PES.fila) aplicar(op.tabela, op.registro, PES);
    s.erro = '';
    pesCfg.versao = j.versao || 1;
    PES.persistir();
    if (gerarRepeticoes(PES)) s.deNovo = true;
    redesenharSePuder();
  } catch (e) {
    s.erro = !navigator.onLine ? 'Sem internet' : (e instanceof SyntaxError || e instanceof TypeError) ? 'Não consegui falar com a planilha pessoal' : e.message;
    if (avisar) toast(s.erro);
  } finally {
    s.rodando = false;
    if (s.deNovo) { s.deNovo = false; sincronizarPessoal(); }
  }
  return !s.erro;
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
  if (['inicio', 'grupo', 'pessoal', 'atividade', 'resumo'].includes(topo().nome)) {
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
  marcarRolagem();
}
// a barra do topo só ganha fundo depois que a tela rola
const marcarRolagem = () => document.documentElement.classList.toggle('rolado', scrollY > 6);
addEventListener('scroll', marcarRolagem, { passive: true });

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
    `<button data-acao="aba" data-aba="${n}" class="${atual === n ? 'on' : ''}">${ic(atual === n ? i + '-on' : i)}${n === 'atividade' && novo ? '<span class="ponto"></span>' : ''}<span>${rot}</span></button>`).join('')}</div></nav>`;
}

function itemDespesa(d) {
  const [, m, dd] = d.data.split('-');
  const data = `<div class="item-data">${MESES[+m - 1]}<b>${+dd}</b></div>`;
  if (d.tipo === 'pagamento') {
    const cred = outro(d.pagoPor);
    return `<button class="item" data-acao="abrir" data-id="${d.id}">${data}<div class="item-ic">${catIc('pagamento')}</div>
      <div class="item-txt"><div class="item-tit">${esc(quem(d.pagoPor))} pagou ${cred === cfg.me ? 'você' : esc(nome(cred))}</div><div class="item-sub">Pagamento</div></div>
      <div class="item-val mt">acerto<b style="color:var(--tx)">${dinheiro(d.valor)}</b></div></button>`;
  }
  if (ehPessoal(d)) return `<button class="item" data-acao="abrir" data-id="${d.id}">${data}<div class="item-ic">${cat(d.categoria).em}</div>
    <div class="item-txt"><div class="item-tit">${esc(d.descricao)}</div><div class="item-sub">${d.regra || d.serieId ? ic('repetir') : ''}${esc(cat(d.categoria).nome)}${d.fatura ? ` · fatura ${faturaCurta(d.fatura)}` : ''}</div></div>
    <div class="item-val"><b style="color:var(--tx)">${dinheiro(d.valor)}</b></div></button>`;
  const meu = d.pagoPor === cfg.me;
  return `<button class="item" data-acao="abrir" data-id="${d.id}">${data}<div class="item-ic">${cat(d.categoria).em}</div>
    <div class="item-txt"><div class="item-tit">${esc(d.descricao)}</div><div class="item-sub">${d.regra || d.serieId ? ic('repetir') : ''}${meu ? 'Você' : esc(nome(d.pagoPor))} pagou ${dinheiro(d.valor)}</div></div>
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
function cartaoGrafico(pts, selYm, acao, extra = '', titulo = 'Gastos por mês', rotSel = mesLongo) {
  // média só dos meses que tiveram gastos (mês zerado não puxa a média pra baixo)
  const comGasto = pts.filter(p => p[1] > 0);
  const media = comGasto.length ? Math.round(comGasto.reduce((s, p) => s + p[1], 0) / comGasto.length) : 0;
  const sel = pts.find(p => p[0] === selYm);
  return `<section class="card-graf">
    <div class="cgf-cab"><span>${titulo}</span><span class="mt">média ${dinheiro(media)}</span></div>
    <div class="cgf-sel">${rotSel(selYm)}: <b>${dinheiro(sel ? sel[1] : 0)}</b></div>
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
const pesVista = { por: 'mes', fatura: null };   // relatórios de Meus gastos: por mês da compra ou por fatura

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
        <img class="logo" src="icons/carteira-512.png" alt="">
        <h1>Conta Gastos</h1>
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
      const doMes = gastosPessoais().filter(d => d.data.startsWith(ymHoje())).reduce((t, d) => t + d.valor, 0);
      const meus = `<button class="card-grupo card-pessoal" data-acao="ir" data-tela="pessoal">
          <div class="avatar grad">${catIc('pessoal')}</div>
          <div class="cg-txt"><div class="cg-nome">Meus gastos</div><div class="cg-saldo"><span class="mt">${ic('cadeado')}Só você vê · ${dinheiro(doMes)} este mês</span></div></div>
          ${ic('direita', 'mt')}</button>`;
      return `${topoRaiz('Conta Gastos')}
        ${gs.length ? `<section class="saldo-geral"><div class="rot">Saldo geral</div><div class="saldo-grande">${textoSaldo(saldo(null))}</div></section>` : ''}
        <div class="lista-grupos">${lista}</div>
        ${gs.length ? '' : '<p class="vazio">Crie o primeiro grupo para começar. Pode ser "Casa", "Rolês", "Viagem pra praia"…</p>'}
        <button class="btn-linha" data-acao="novoGrupo">${ic('mais')} Novo grupo</button>
        <div class="secao-tit">Pessoal</div>
        <div class="lista-grupos">${meus}</div>
        <button class="fab grad" data-acao="novaDespesa">${ic('recibo')}<span>Adicionar despesa</span></button>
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
            ${s !== 0 ? `<button class="pill" data-acao="ir" data-tela="quitar" data-grupo="${id}">${ic('quitar')}Quitar contas</button>` : ''}
            ${gastos.length ? `<button class="pill" data-acao="vistaGrupo" data-grupo="${id}" aria-pressed="${relatorio}">${relatorio ? ic('lista') + 'Gastos' : ic('grafico') + 'Relatórios'}</button>` : ''}
          </div>
        </div>
        <div class="saldo-grupo">${textoSaldo(s)}</div>
        ${conteudo}
        <button class="fab grad baixo" data-acao="novaDespesa" data-grupo="${id}">${ic('recibo')}<span>Adicionar despesa</span></button>`;
    },
  },

  // ---------- meus gastos (planilha pessoal, só deste celular)
  pessoal: {
    html() {
      const lista = gastosPessoais().sort((a, b) => b.data.localeCompare(a.data) || String(b.criadoEm).localeCompare(String(a.criadoEm)));
      let mesAtual = '';
      const itens = lista.map(d => {
        const ym = d.data.slice(0, 7);
        const cab = ym !== mesAtual ? `<div class="mes">${mesLongo(ym)}<span>${dinheiro(lista.filter(x => x.data.startsWith(ym)).reduce((t, x) => t + x.valor, 0))}</span></div>` : '';
        mesAtual = ym;
        return cab + itemDespesa(d);
      }).join('');
      const relatorio = grupoVista[PESSOAL] === 'relatorio' && lista.length > 0;
      const soma = ds => ds.reduce((t, d) => t + d.valor, 0);
      // faturas que existem; a "atual" é a primeira que ainda vai ser paga (ou a última, se todas já passaram)
      const faturas = [...new Set(lista.filter(d => d.fatura).map(d => d.fatura))].sort();
      const faturaAtual = faturas.find(f => f >= ymHoje()) || faturas[faturas.length - 1];
      let conteudo = itens || '<p class="vazio">Nenhum gasto pessoal ainda. Toque em "Adicionar gasto".</p>';
      if (relatorio) {
        const porFatura = pesVista.por === 'fatura' && faturas.length > 0;
        const seletor = faturas.length ? `<div class="segmento">${[['mes', 'Por mês da compra'], ['fatura', 'Por fatura']].map(([k, n]) =>
          `<button class="${(porFatura ? 'fatura' : 'mes') === k ? 'on' : ''}" data-acao="porPessoal" data-p="${k}">${n}</button>`).join('')}</div>` : '';
        if (porFatura) {
          if (!faturas.includes(pesVista.fatura)) pesVista.fatura = faturaAtual;
          const fim = faturas[faturas.length - 1] > pesVista.fatura ? faturas[faturas.length - 1] : pesVista.fatura;
          const meses = mesesAte(fim);
          if (!meses.includes(pesVista.fatura)) meses.splice(0, meses.length, ...mesesAte(pesVista.fatura));
          const pts = meses.map(m => [m, soma(lista.filter(d => d.fatura === m))]);
          const daFatura = lista.filter(d => d.fatura === pesVista.fatura);
          conteudo = seletor + cartaoGrafico(pts, pesVista.fatura, 'faturaPessoal', '', 'Gastos por fatura', ym => `Fatura de ${mesLongo(ym).toLowerCase()}`)
            + `<div class="secao-tit">Por categoria · fatura de ${faturaCurta(pesVista.fatura)}</div>${barrasCategoria(daFatura)}`
            + `<div class="secao-tit">Gastos da fatura</div>${daFatura.map(itemDespesa).join('')}`;
        } else {
          const ultimo = lista[0].data.slice(0, 7);
          const recente = mesesAte(ymHoje()).some(m => lista.some(d => d.data.startsWith(m)));
          const meses = mesesAte(recente ? ymHoje() : ultimo);
          if (!meses.includes(grupoMes[PESSOAL])) grupoMes[PESSOAL] = recente ? ymHoje() : ultimo;
          const doMes = lista.filter(d => d.data.startsWith(grupoMes[PESSOAL]));
          conteudo = seletor + cartaoGrafico(totaisPorMes(lista, meses), grupoMes[PESSOAL], 'mesGrupo', `data-grupo="${PESSOAL}"`)
            + `<div class="secao-tit">Por categoria · ${mesLongo(grupoMes[PESSOAL])}</div>${barrasCategoria(doMes)}`;
        }
      }
      const total = soma(lista.filter(d => d.data.startsWith(ymHoje())));
      const resumoTopo = `<div class="metricas resumo-pes">
          <button class="metrica" data-acao="verPessoal" data-p="mes"><div class="rot">Gastos em ${MESES_LONGOS[+ymHoje().slice(5) - 1]}</div><b class="gtext">${dinheiro(total)}</b></button>
          ${faturaAtual ? `<button class="metrica" data-acao="verPessoal" data-p="fatura" data-f="${faturaAtual}"><div class="rot">Fatura de ${faturaCurta(faturaAtual)}</div><b>${dinheiro(soma(lista.filter(d => d.fatura === faturaAtual)))}</b></button>`
            : '<div class="metrica"><div class="rot">Fatura</div><span class="mt">Importe uma fatura para ver aqui</span></div>'}
        </div>`;
      const aviso = cfg.demo || pesCfg.url ? (PES.sinc.erro ? `<p class="aviso">${esc(PES.sinc.erro)}${PES.fila.length ? ` · ${PES.fila.length} pendente${PES.fila.length > 1 ? 's' : ''}` : ''}</p>` : '')
        : `<button class="aviso aviso-btn" data-acao="ir" data-tela="ajustes">${ic('cadeado')}<span>Estes gastos estão só neste celular. <b>Conecte sua planilha pessoal</b> para guardar com segurança.</span></button>`;
      return `<div class="hero grad">
          <div class="hero-top"><button class="icon-btn claro" data-acao="voltar" aria-label="Voltar">${ic('voltar')}</button>
          <button class="icon-btn claro" data-acao="ir" data-tela="ajustes" aria-label="Ajustes">${ic('ajustes')}</button></div>
          <h1 class="hero-nome">Meus gastos</h1>
          <div class="hero-sub">${ic('cadeado')}Só você vê</div>
          <div class="pills">
            <button class="pill" data-acao="ir" data-tela="importar">${ic('importar')}Importar fatura</button>
            ${lista.length ? `<button class="pill" data-acao="vistaGrupo" data-grupo="${PESSOAL}" aria-pressed="${relatorio}">${relatorio ? ic('lista') + 'Gastos' : ic('grafico') + 'Relatórios'}</button>` : ''}
          </div>
        </div>
        ${resumoTopo}
        ${aviso}
        ${conteudo}
        <button class="fab grad baixo" data-acao="novaDespesa" data-grupo="${PESSOAL}">${ic('recibo')}<span>Adicionar gasto</span></button>`;
    },
  },

  // ---------- importar fatura (CSV) para os gastos pessoais
  importar: {
    html() {
      const im = importacao;
      if (!im) return `${topoTela('Importar fatura')}<div class="form">
        <p class="msg">Escolha o arquivo CSV da fatura do cartão (o Nubank manda nesse formato). Os gastos entram só nos seus gastos pessoais e você revisa tudo antes.</p>
        <label class="btn grad">${ic('importar')} Escolher arquivo<input type="file" id="i-arq" accept=".csv,text/csv,text/plain" hidden></label>
        <p class="erro" id="f-erro"></p></div>`;
      const sel = im.linhas.filter(l => l.on);
      const soma = sel.reduce((t, l) => t + l.valor, 0);
      const dups = im.linhas.filter(l => l.dup).length;
      return `${topoTela('Importar fatura')}<div class="form">
        <div class="url">${esc(im.nome)}</div>
        <label class="campo">Fatura<input type="month" id="i-fatura" value="${im.fatura}"><span class="dica">Cada gasto fica com a data real da compra e com essa fatura marcada.</span></label>
        ${avisoFatura()}
        <div class="rot imp-cab"><span>${sel.length} de ${im.linhas.length} selecionados</span><b>${dinheiro(soma)}</b></div>
        ${dups ? `<p class="aviso">${dups} ${dups > 1 ? 'já foram importados antes e ficaram desmarcados' : 'já foi importado antes e ficou desmarcado'}.</p>` : ''}
        <div class="lista-imp">${im.linhas.map((l, i) => `<div class="imp ${l.on ? '' : 'off'}">
          <button class="imp-chk ${l.on ? 'on' : ''}" data-acao="marcarImport" data-i="${i}" aria-pressed="${l.on}" aria-label="Importar ${esc(l.titulo)}">${l.on ? ic('check') : ''}</button>
          <button class="imp-cat" data-acao="catImport" data-i="${i}" aria-label="Categoria: ${esc(cat(l.cat).nome)}">${cat(l.cat).em}</button>
          <div class="imp-txt"><div class="item-tit">${esc(l.titulo)}</div><div class="item-sub">${dataBr(l.data)} · ${esc(cat(l.cat).nome)}${l.dup ? ' · já importado' : ''}</div></div>
          <b class="${l.valor < 0 ? 'pos' : ''}">${dinheiro(l.valor)}</b></div>`).join('')}</div>
        <p class="erro" id="f-erro"></p>
        <button class="btn grad" data-acao="concluirImport" ${sel.length ? '' : 'disabled'}>${ic('check')} Importar ${sel.length} ${sel.length === 1 ? 'gasto' : 'gastos'}</button>
        <button class="btn sec" data-acao="outroArquivo">Escolher outro arquivo</button></div>`;
    },
    montar() {
      const arq = $('#i-arq');
      if (arq) arq.addEventListener('change', async () => {
        const f = arq.files[0];
        if (!f) return;
        try { importacao = lerFatura(await f.text(), f.name); render(); }
        catch (e) { erro(e.message); }
      });
      const f = $('#i-fatura');
      if (f) f.addEventListener('change', () => { importacao.fatura = f.value; });
    },
  },

  // ---------- nova despesa / editar despesa
  despesa: {
    html({ id, grupoId }) {
      const ex = id && acharDespesa(id);
      form = ex ? { ...ex, regraObj: lerRegra(ex.regra) } : { tipo: 'despesa', grupoId, descricao: '', valor: 0, categoria: 'geral', data: hojeStr(), pagoPor: cfg.me, divisao: 'igual', obs: '', regraObj: null };
      const pes = ehPessoal(form);
      return `${topoTela(ex ? (pes ? 'Editar gasto' : 'Editar despesa') : 'Nova despesa', `<button class="icon-btn acao" data-acao="salvarDespesa" aria-label="Salvar">${ic('check')}</button>`)}
        <div class="form">
          <button class="chip" id="f-grupo" data-acao="escolherGrupo">${chipGrupo()}</button>
          <div class="linha-desc">
            <button class="cat-btn" id="f-cat" data-acao="escolherCategoria" aria-label="Categoria">${cat(form.categoria).em}</button>
            <input id="f-desc" placeholder="Descrição (ex.: Rodízio)" value="${esc(form.descricao)}" maxlength="80" autocomplete="off" enterkeyhint="next">
          </div>
          <div class="cat-nome" id="f-cat-nome">${esc(cat(form.categoria).nome)} · toque no ícone para trocar</div>
          <label class="campo-valor"><span>R$</span><input id="f-valor" inputmode="numeric" placeholder="0,00" value="${form.valor ? valorCampo(form.valor) : ''}" autocomplete="off"></label>
          <div id="f-dividir" ${pes ? 'hidden' : ''}>
            <div class="rot" style="margin-top:4px">Como dividir?</div>
            <div class="opcoes" id="f-opcoes">${opcoesDivisao()}</div>
            <div class="previa" id="f-previa"></div></div>
          <label class="campo">Data<input type="date" id="f-data" value="${form.data}"></label>
          <label class="campo" id="f-fatura-campo" ${pes ? '' : 'hidden'}>Fatura do cartão<input type="month" id="f-fatura" value="${esc(form.fatura || '')}"><span class="dica">Opcional: o mês da fatura em que esse gasto veio.</span></label>
          <div id="f-repetir-campo">${campoRepetir()}</div>
          <label class="campo">Observações<textarea id="f-obs" rows="2" placeholder="Opcional">${esc(form.obs)}</textarea></label>
          <p class="erro" id="f-erro"></p>
          <button class="btn grad" data-acao="salvarDespesa">${ic('check')} Salvar</button>
          ${ex && !pes ? `<p class="meta">Adicionada por ${esc(quem(ex.criadoPor))} · ${quando(ex.criadoEm)}${ex.atualizadoEm !== ex.criadoEm ? `<br>Alterada por ${esc(quem(ex.atualizadoPor))} · ${quando(ex.atualizadoEm)}` : ''}</p>
            ` : ''}${ex ? `<button class="btn perigo" data-acao="excluirDespesa">${ic('lixo')} Excluir ${pes ? 'gasto' : 'despesa'}</button>` : ''}
        </div>`;
    },
    montar({ id }) {
      $('#f-desc').addEventListener('input', e => { form.descricao = e.target.value; limparErro(); });
      mascaraValor($('#f-valor'), v => { form.valor = v; atualizarPrevia(); limparErro(); });
      $('#f-data').addEventListener('change', e => { form.data = e.target.value || hojeStr(); atualizarRepetir(); });
      $('#f-obs').addEventListener('input', e => { form.obs = e.target.value; });
      $('#f-fatura').addEventListener('change', e => { form.fatura = e.target.value; });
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
      if (!ex && !valor) return `${topoTela('Quitar contas')}<p class="vazio"><span class="quitado">${catIc('quitado')}<span class="gtext">Vocês estão quites neste grupo</span></span></p>`;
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
          icone = catIc('grupo');
          texto = `${autor} ${r.apagado ? 'excluiu' : r.criadoEm === r.atualizadoEm ? 'criou' : 'alterou'} o grupo “<b>${esc(r.nome)}</b>”.`;
        } else {
          const g = grupoPorId(r.grupoId);
          const emGrupo = `em “${esc(g ? g.nome : '?')}”`;
          if (r.tipo === 'pagamento') {
            icone = catIc('pagamento');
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
        <div class="bloco"><h2>Modo</h2><div class="dupla">
          ${[['escuro', 'Escuro'], ['claro', 'Claro']].map(([k, n]) => `<button class="escolha com-ic ${(cfg.modo || 'escuro') === k ? 'on' : ''}" data-acao="modo" data-m="${k}">${ic('modo-' + k)}${n}</button>`).join('')}</div></div>
        <div class="bloco"><h2>Estilo</h2><div class="dupla">
          ${[['normal', 'Normal'], ['glass', 'Vidro e brilho']].map(([k, n]) => `<button class="escolha com-ic ${(cfg.estilo || 'normal') === k ? 'on' : ''}" data-acao="estilo" data-e="${k}">${ic('estilo-' + k)}${n}</button>`).join('')}</div></div>
        <div class="bloco"><h2>Cor do app</h2><div class="temas">${temas}</div></div>
        <div class="bloco"><h2>Este celular é de</h2><div class="dupla">
          ${['A', 'B'].map(p => `<button class="escolha ${cfg.me === p ? 'on' : ''}" data-acao="souEu" data-p="${p}">${esc(nome(p))}</button>`).join('')}</div></div>
        <div class="bloco"><h2>Nomes</h2>
          <input id="n-a" value="${esc(dados.pessoas.A)}" maxlength="30" aria-label="Nome da pessoa 1">
          <input id="n-b" value="${esc(dados.pessoas.B)}" maxlength="30" aria-label="Nome da pessoa 2">
          <button class="btn sec" data-acao="salvarNomes">Salvar nomes</button></div>
        <div class="bloco"><h2>Planilha</h2>${conexao}</div>
        <div class="bloco"><h2>${ic('cadeado')} Planilha pessoal</h2>${blocoPessoal()}</div>
        <p class="vazio" style="padding:8px">Conta Gastos ${VERSAO}</p>`;
    },
  },
};

// ---------- importar fatura
let importacao = null;   // { nome, banco, fatura: 'AAAA-MM', linhas: [{ id, data, titulo, valor, cat, on, dup }] }
const dataBr = s => { const [y, m, d] = partesData(s); return `${pad(d)}/${pad(m)}/${y}`; };
const faturaCurta = ym => `${MESES[+ym.slice(5, 7) - 1]}/${ym.slice(0, 4)}`;
// a coluna "fatura" só existe no script da planilha a partir da versão 3
function avisoFatura() {
  return pesCfg.url && (pesCfg.versao || 1) < 3
    ? '<p class="aviso">Sua planilha pessoal ainda não guarda a fatura. Cole o Codigo.gs novo no Apps Script dela e publique uma nova versão (Implantar → Gerenciar implantações → editar → Nova versão).</p>' : '';
}
function lerCsv(txt) {
  const out = []; let linha = [], campo = '', q = false;
  txt = txt.replace(/^﻿/, '');
  for (let i = 0; i < txt.length; i++) {
    const c = txt[i];
    if (q) { if (c === '"') { if (txt[i + 1] === '"') { campo += '"'; i++; } else q = false; } else campo += c; }
    else if (c === '"') q = true;
    else if (c === ',' || c === ';') { linha.push(campo); campo = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && txt[i + 1] === '\n') i++; linha.push(campo); out.push(linha); linha = []; campo = ''; }
    else campo += c;
  }
  if (campo || linha.length) { linha.push(campo); out.push(linha); }
  return out.filter(l => l.some(x => x.trim()));
}
// "29,75", "- 140,50", "1.234,56" ou "29.75" → centavos
function lerValor(s) {
  let t = String(s).replace(/\s|R\$/g, '');
  const neg = t.startsWith('-');
  t = t.replace(/^[-+]/, '');
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  const v = Math.round(parseFloat(t) * 100);
  return isNaN(v) ? null : neg ? -v : v;
}
function lerDataCsv(s) {
  s = String(s).trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}
// palpite de categoria pelo nome da compra (dá pra trocar antes de importar)
const PALPITES = [
  [/supermerc|mercado|atacad|assai|carrefour|tauste|p[aã]o de a[cç]|hortifruti|sacol/i, 'mercado'],
  [/drogasil|raia|drogaria|farm[aá]cia|pague menos|panvel/i, 'saude'],
  [/ifood|rappi|z[eé] delivery/i, 'delivery'],
  [/uber|99 ?app|99 ?pop|cabify|taxi/i, 'uber'],
  [/posto|shell|ipiranga|petrobras|combust/i, 'combustivel'],
  [/netflix|prime video|disney|hbo|globoplay|cinema|cinemark/i, 'cinema'],
  [/spotify|deezer|youtube music|ingresso|sympla|eventim/i, 'musica'],
  [/steam|playstation|xbox|nintendo/i, 'jogos'],
  [/restaurante|lanchonete|padaria|caf[eé]|starbucks|burger|mc ?donald|outback|pizzaria/i, 'restaurante'],
  [/academia|smart ?fit|bluefit|gympass|wellhub|decathlon|centauro|netshoes/i, 'esportes'],
  [/renner|riachuelo|c&a|zara|shein|hering/i, 'roupas'],
  [/sephora|botic[aá]rio|natura|sal[aã]o|cabelei/i, 'beleza'],
  [/udemy|alura|curso|livraria|escola|faculdade/i, 'educacao'],
  [/\bvivo\b|\bclaro\b|\btim\b|internet/i, 'internet'],
  [/petz|cobasi|\bpet\b/i, 'pets'],
  [/estacion|zona azul|sem parar|conectcar|veloe/i, 'estacionamento'],
  [/latam|\bgol\b|azul linhas|decolar/i, 'aviao'],
  [/hotel|airbnb|booking/i, 'hotel'],
  [/rodap|leroy|telhanorte|madeira|tinta/i, 'manutencao'],
];
const palpiteCategoria = t => (PALPITES.find(([re]) => re.test(t)) || [null, 'geral'])[1];
// id fixo por compra: importar o mesmo arquivo de novo não duplica
const hashTxt = t => { let h = 5381; for (const c of t) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0; return h.toString(36); };
function lerFatura(txt, nomeArq) {
  const linhas = lerCsv(txt);
  if (linhas.length < 2) throw new Error('Não encontrei gastos nesse arquivo.');
  const cab = linhas[0].map(c => c.trim().toLowerCase());
  const col = nomes => cab.findIndex(c => nomes.includes(c));
  const iData = col(['date', 'data']), iTit = col(['title', 'descrição', 'descricao', 'estabelecimento']), iVal = col(['amount', 'valor']);
  if (iData < 0 || iTit < 0 || iVal < 0) throw new Error('Esse arquivo não parece uma fatura (procurei as colunas date, title e amount).');
  const banco = /nubank/i.test(nomeArq) ? 'Nubank' : 'cartão';
  const vistos = {};
  const existentes = new Map(PES.dados.despesas.map(d => [d.id, d]));
  const itens = linhas.slice(1).map(l => {
    const data = lerDataCsv(l[iData]), titulo = (l[iTit] || '').trim(), valor = lerValor(l[iVal]);
    if (!data || !titulo || !valor) return null;
    const chave = `${data}|${titulo}|${valor}`;
    vistos[chave] = (vistos[chave] || 0) + 1;
    const id = `imp-${hashTxt(`${chave}|${vistos[chave]}`)}`;
    const ex = existentes.get(id);
    const dup = !!ex && !ex.apagado;
    // o pagamento da própria fatura não é gasto
    const pagamento = valor < 0 && /pagamento recebido|pagamento de fatura/i.test(titulo);
    return { id, data, titulo, valor, cat: valor < 0 ? 'geral' : palpiteCategoria(titulo), on: !dup && !pagamento, dup };
  }).filter(Boolean);
  if (!itens.length) throw new Error('Não encontrei gastos nesse arquivo.');
  // a fatura vem do nome do arquivo (Nubank_AAAA-MM-DD); sem isso, a deste mês
  const mNome = nomeArq.match(/(\d{4})-(\d{2})-\d{2}/);
  return { nome: nomeArq, banco, fatura: mNome ? `${mNome[1]}-${mNome[2]}` : ymHoje(), linhas: itens };
}
function sheetCategorias(atual, acao, extra = '') {
  abrirSheet('Categoria', CATEGORIAS.map(g => `<div class="rot">${g.grupo}</div><div class="grade-cat">${g.itens.map(([id, n]) =>
    `<button class="cat-op ${atual === id ? 'on' : ''}" data-acao="${acao}" data-id="${id}" ${extra}>${catIc(id)}${esc(n)}</button>`).join('')}</div>`).join(''));
}

// ---------- ajustes: planilha pessoal
function blocoPessoal() {
  if (pesCfg.url) {
    const s = PES.sinc;
    return `<p>${s.erro ? `⚠️ ${esc(s.erro)}` : 'Conectado à sua planilha pessoal.'}${PES.fila.length ? ` ${PES.fila.length} alteração(ões) esperando para enviar.` : ''}</p>
      <div class="url">${esc(pesCfg.url)}</div>
      <button class="btn sec" data-acao="syncPessoal">${ic('sync')} Sincronizar agora</button>
      <p>Só este celular conhece essa planilha. Ela não vai no link que você manda para ${esc(nome(ele()))}.</p>
      <button class="btn perigo" data-acao="desconectarPessoal">Desconectar planilha pessoal</button>`;
  }
  return `${cfg.demo ? '<p class="aviso">Modo demonstração: ao conectar, os gastos pessoais de exemplo saem deste aparelho e só os seus de verdade aparecem.</p>' : ''}<p>Seus gastos pessoais ficam numa planilha só sua, separada da dos dois. ${esc(nome(ele()))} não tem acesso a ela.${PES.fila.length ? ` <b>${PES.fila.length} alteração(ões) estão só neste celular</b> e vão para a planilha quando você conectar.` : ''}</p>
    <details class="como"><summary>Como criar a planilha pessoal</summary><ol>
      <li>Na sua conta do Google, crie uma planilha nova (não use a dos dois).</li>
      <li>Extensões → Apps Script: cole o mesmo código da planilha compartilhada e salve.</li>
      <li>Escolha a função <b>configurar</b>, clique em Executar e copie a chave que aparece no registro.</li>
      <li>Implantar → Nova implantação → App da Web, executar como <b>você</b>, acesso <b>Qualquer pessoa</b>. Copie o endereço.</li>
    </ol></details>
    <label class="campo">Endereço do script<input id="p-url" placeholder="https://script.google.com/macros/s/…/exec" autocomplete="off"></label>
    <label class="campo">Chave secreta<input id="p-chave" autocomplete="off"></label>
    <p class="erro" id="p-erro"></p>
    <button class="btn grad" id="p-conectar" data-acao="conectarPessoal">Conectar planilha pessoal</button>`;
}

// ---------------------------------------------------------------- ajudantes do formulário
function chipGrupo() {
  if (ehPessoal(form)) return `${ic('cadeado')}<b class="gtext">Meus gastos</b>${form.criadoEm ? '' : ic('baixo')}`;
  const g = grupoPorId(form.grupoId);
  return `Grupo: <b class="gtext">${esc(g ? g.nome : '?')}</b>${form.criadoEm ? '' : ic('baixo')}`;
}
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
// ---------- campo "Repetir" do formulário
function campoRepetir() {
  if (form.serieId) {
    const o = origemDe(form);
    const r = o && lerRegra(o.regra);
    return `<div class="campo">Repetição
      <div class="info-serie">${ic('repetir')}<span>${r ? `Faz parte de: ${esc(textoRegra(r, o.data))}` : 'Fazia parte de uma repetição que foi encerrada'}</span></div>
      ${r ? '<button class="btn sec" data-acao="pararRepeticao">Parar de repetir depois desta</button>' : ''}</div>`;
  }
  const r = form.regraObj;
  let dica = '';
  if (r) {
    // próxima vez depois de hoje (ou da data do gasto, se ela for no futuro)
    const ref = form.data > hojeStr() ? form.data : hojeStr();
    const prox = datasDaSerie({ data: form.data, regra: { ...r, desde: '' } }, '9999-12-31').find(dt => dt > ref);
    if (prox) { const [py, pm, pd] = partesData(prox); dica = `Próxima vez: ${pd} de ${MESES[pm - 1]} de ${py}`; }
    else dica = 'Não há próximas vezes.';
    if (!form.id && form.data < hojeStr() && datasDaSerie({ data: form.data, regra: r }, hojeStr()).length) dica += '. As vezes que já passaram serão lançadas automaticamente.';
  }
  return `<div class="campo">Repetir
    <button class="campo-btn" data-acao="escolherRepeticao">${ic('repetir')}<span>${esc(textoRegra(r, form.data))}</span>${ic('baixo')}</button>
    ${dica ? `<span class="dica">${dica}</span>` : ''}</div>`;
}
const atualizarRepetir = () => { const el = $('#f-repetir-campo'); if (el) el.innerHTML = campoRepetir(); };
const mesmaRegra = (a, b) => (!a && !b) || (!!a && !!b && a.freq === b.freq && a.intervalo === b.intervalo && a.fim.tipo === 'nunca' && b.fim.tipo === 'nunca');
let opcoesRepeticao = [];
function avisoPlanilhaAntiga() {
  const versao = ehPessoal(form) ? (pesCfg.url ? pesCfg.versao || 2 : 2) : cfg.versaoPlanilha || 1;
  return !cfg.demo && versao < 2
    ? '<p class="aviso">A planilha ainda não guarda repetições. Atualize o script dela (Implantar → Gerenciar implantações → Nova versão).</p>' : '';
}
function formRepeticaoPersonalizada() {
  const r = form.regraObj || { freq: 'mes', intervalo: 1, fim: { tipo: 'nunca' } };
  const dataFim = r.fim.tipo === 'data' ? r.fim.data : somarData(form.data, 'mes', 3);
  const vezes = r.fim.tipo === 'vezes' ? r.fim.vezes : 12;
  const unid = [['dia', 'dias'], ['semana', 'semanas'], ['mes', 'meses'], ['ano', 'anos']];
  const marca = t => (r.fim.tipo === t ? 'checked' : '');
  return `<div class="rot">Repetir a cada</div>
    <div class="a-cada"><input id="r-n" inputmode="numeric" value="${r.intervalo}" aria-label="Intervalo">
      <select id="r-freq" aria-label="Unidade">${unid.map(([v, n]) => `<option value="${v}" ${r.freq === v ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
    <div class="rot">Termina</div>
    <label class="radio"><input type="radio" name="r-fim" value="nunca" ${marca('nunca')}> Nunca</label>
    <label class="radio"><input type="radio" name="r-fim" value="data" ${marca('data')}> Em <input type="date" id="r-data" value="${dataFim}"></label>
    <label class="radio"><input type="radio" name="r-fim" value="vezes" ${marca('vezes')}> Depois de <input id="r-vezes" class="mini" inputmode="numeric" value="${vezes}"> vezes</label>
    <p class="erro" id="r-erro"></p>
    <button class="btn grad" data-acao="concluirRepeticao">Concluir</button>${avisoPlanilhaAntiga()}`;
}

// pergunta com vários botões; devolve o índice escolhido ou null (cancelar/voltar)
function perguntar(titulo, msg, botoes) {
  return new Promise(res => {
    abrirSheet(titulo, `<p class="msg">${esc(msg).replace(/\n/g, '<br>')}</p>
      ${botoes.map((b, i) => `<button class="btn ${i === 0 ? 'grad' : 'sec'}" data-acao="respostaPergunta" data-i="${i}">${esc(b)}</button>`).join('')}
      <button class="btn sec" data-acao="voltar">Cancelar</button>`);
    aoFecharSheet = () => res(null);
    ACOES.respostaPergunta = d => fecharSheet(() => res(Number(d.i)));
  });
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

function semearPessoal() {
  const d = new Date();
  const dia = n => { const x = new Date(d); x.setDate(d.getDate() - n); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`; };
  const ex = [['Academia', 11990, 'esportes', 3], ['Livro', 5490, 'educacao', 5], ['Cabeleireiro', 8000, 'beleza', 9], ['Tênis novo', 29990, 'roupas', 20],
    ['Farmácia', 3870, 'saude', 38], ['Presente da mãe', 15000, 'presentes', 45], ['Academia', 11990, 'esportes', 64], ['Curso online', 19700, 'educacao', 80]];
  PES.dados.despesas = ex.map(([descricao, valor, categoria, n]) => {
    const quando = new Date(Date.now() - n * 864e5).toISOString();
    return { id: novoId(), grupoId: PESSOAL, tipo: 'despesa', descricao, valor, categoria, data: dia(n), pagoPor: cfg.me, divisao: 'pessoal', obs: '', criadoPor: cfg.me, criadoEm: quando, atualizadoPor: cfg.me, atualizadoEm: quando };
  });
  pesCfg.semeado = true;
  PES.persistir();
}

function zerarAparelho() {
  // os gastos pessoais de demonstração também saem; os de verdade ficam (são só deste celular)
  if (cfg.demo && !pesCfg.url) { pesCfg = {}; PES.dados = { despesas: [] }; PES.fila = []; PES.persistir(); }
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
    if (cfg.demo) { semearDemo(); semearPessoal(); }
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
    if (!gs.length && d.grupo !== PESSOAL) return ACOES.novoGrupo();
    const gid = d.grupo || (cfg.ultimoGrupo === PESSOAL || gs.some(g => g.id === cfg.ultimoGrupo) ? cfg.ultimoGrupo : gs[0].id);
    ir('despesa', { grupoId: gid });
  },
  abrir(d) {
    const x = acharDespesa(d.id);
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
    // um gasto já salvo não muda de planilha (a pessoal e a dos dois são separadas)
    if (form.criadoEm) return;
    abrirSheet('Escolher grupo', gruposAtivos().map(g => `<button class="linha-op ${g.id === form.grupoId ? 'on' : ''}" data-acao="pegarGrupo" data-id="${g.id}"><span class="avatar grad">${esc(inicial(g.nome))}</span>${esc(g.nome)}</button>`).join('')
      + `<div class="rot">Pessoal</div><button class="linha-op ${ehPessoal(form) ? 'on' : ''}" data-acao="pegarGrupo" data-id="${PESSOAL}"><span class="avatar grad">${catIc('pessoal')}</span>Meus gastos<span class="mt dica-op">${ic('cadeado')}só você vê</span></button>`);
  },
  pegarGrupo(d) {
    form.grupoId = d.id;
    $('#f-grupo').innerHTML = chipGrupo();
    $('#f-dividir').hidden = ehPessoal(form);
    $('#f-fatura-campo').hidden = !ehPessoal(form);
    fecharSheet();
  },
  escolherCategoria() { sheetCategorias(form.categoria, 'pegarCategoria'); },
  pegarCategoria(d) {
    form.categoria = d.id;
    $('#f-cat').innerHTML = cat(d.id).em;
    $('#f-cat-nome').textContent = cat(d.id).nome;
    fecharSheet();
  },
  salvarDespesa() {
    form.descricao = form.descricao.trim();
    if (!form.descricao) { erro('Escreva uma descrição.'); $('#f-desc').focus(); return; }
    const pes = ehPessoal(form);
    // estorno importado da fatura pode ser negativo
    if (!(form.valor > 0) && !(pes && form.valor < 0)) { erro('Coloque o valor.'); $('#f-valor').focus(); return; }
    if (!pes && !grupoPorId(form.grupoId)) { erro('Escolha um grupo.'); return; }
    if (pes) { form.pagoPor = cfg.me; form.divisao = 'pessoal'; } else delete form.fatura;
    const novo = !form.id;
    if (novo) form.id = novoId();
    // mudou a data ou a regra de uma repetição que já tem lançamentos: vale só daqui pra frente
    const ds = baseDe(form).dados.despesas;
    const antes = !novo && ds.find(d => d.id === form.id);
    if (antes && antes.regra && form.regraObj && ds.some(d => d.serieId === form.id)) {
      const ra = lerRegra(antes.regra);
      if (antes.data !== form.data || !ra || ra.freq !== form.regraObj.freq || ra.intervalo !== form.regraObj.intervalo) form.regraObj.desde = hojeStr();
      else if (ra.desde) form.regraObj.desde = ra.desde;
    }
    const reg = { ...form, regra: form.serieId ? '' : (form.regraObj ? JSON.stringify(form.regraObj) : '') };
    delete reg.regraObj;
    salvar('despesas', reg);
    cfg.ultimoGrupo = form.grupoId;
    persistir();
    toast(pes ? (novo ? 'Gasto adicionado' : 'Gasto salvo') : novo ? 'Despesa adicionada' : 'Despesa salva');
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
    const orig = acharDespesa(form.id);
    const origem = !pag && origemDe(orig);
    const recalc = ehPessoal(orig) ? '' : ' O saldo do grupo será recalculado.';
    if (origem) {
      // gasto que se repete: igual à agenda do Google
      const op = await perguntar(`Excluir "${form.descricao}"?`, `Este gasto se repete.${recalc}`, ['Só esta', 'Esta e as próximas']);
      if (op === null) return;
      if (op === 0) salvar('despesas', { ...orig, apagado: true });
      else encerrarSerie(origem, orig.data, true);
      toast(op === 0 ? 'Despesa excluída' : 'Repetição excluída a partir desta');
      voltar();
      return;
    }
    if (!await confirmar(pag ? 'Excluir este pagamento?' : `Excluir "${form.descricao}"?`, recalc.trim() || 'Ele sai dos seus gastos pessoais.', 'Excluir')) return;
    salvar('despesas', { ...orig, apagado: true });
    toast(pag ? 'Pagamento excluído' : ehPessoal(orig) ? 'Gasto excluído' : 'Despesa excluída');
    voltar();
  },
  async pararRepeticao() {
    const origem = origemDe(form);
    if (!origem) return;
    const depois = baseDe(origem).dados.despesas.filter(d => d.serieId === origem.id && !d.apagado && d.data > form.data).length;
    const msg = `Esta continua, mas as próximas não serão mais lançadas.${depois ? `\n\nTambém vou excluir ${depois} lançamento${depois > 1 ? 's' : ''} depois desta data.` : ''}`;
    if (!await confirmar('Parar de repetir?', msg, 'Parar de repetir')) return;
    encerrarSerie(origem, form.data, false);
    toast('Repetição encerrada');
    voltar();
  },

  // repetição
  escolherRepeticao() {
    const base = { fim: { tipo: 'nunca' } };
    opcoesRepeticao = [null, { freq: 'dia', intervalo: 1, ...base }, { freq: 'semana', intervalo: 1, ...base }, { freq: 'semana', intervalo: 2, ...base },
      { freq: 'mes', intervalo: 1, ...base }, { freq: 'ano', intervalo: 1, ...base }];
    if (form.regraObj && !opcoesRepeticao.some(o => mesmaRegra(o, form.regraObj))) opcoesRepeticao.splice(1, 0, form.regraObj);
    abrirSheet('Repetir', opcoesRepeticao.map((o, i) =>
      `<button class="linha-op ${mesmaRegra(o, form.regraObj) || o === form.regraObj ? 'on' : ''}" data-acao="pegarRepeticao" data-i="${i}">${esc(textoRegra(o, form.data))}</button>`).join('')
      + `<button class="linha-op" data-acao="repeticaoPersonalizada">Personalizado…</button>${avisoPlanilhaAntiga()}`);
  },
  pegarRepeticao(d) {
    const o = opcoesRepeticao[Number(d.i)];
    form.regraObj = o ? JSON.parse(JSON.stringify(o)) : null;
    atualizarRepetir();
    fecharSheet();
  },
  repeticaoPersonalizada() {
    if (!sheetEl) return;
    sheetEl.querySelector('.sheet-cab h2').textContent = 'Personalizado';
    sheetEl.querySelector('.sheet-corpo').innerHTML = formRepeticaoPersonalizada();
    const marcar = v => { sheetEl.querySelector(`input[name="r-fim"][value="${v}"]`).checked = true; };
    $('#r-data', sheetEl).addEventListener('focus', () => marcar('data'));
    $('#r-vezes', sheetEl).addEventListener('focus', () => marcar('vezes'));
  },
  concluirRepeticao() {
    const e = msg => { $('#r-erro').textContent = msg; };
    const n = parseInt($('#r-n').value, 10);
    if (!(n >= 1 && n <= 99)) return e('O intervalo precisa ser um número de 1 a 99.');
    const tipo = sheetEl.querySelector('input[name="r-fim"]:checked')?.value || 'nunca';
    const fim = { tipo };
    if (tipo === 'data') {
      fim.data = $('#r-data').value;
      if (!fim.data || fim.data <= form.data) return e('A data final precisa ser depois da data do gasto.');
    }
    if (tipo === 'vezes') {
      fim.vezes = parseInt($('#r-vezes').value, 10);
      if (!(fim.vezes >= 2 && fim.vezes <= 999)) return e('Coloque de 2 a 999 vezes.');
    }
    form.regraObj = { freq: $('#r-freq').value, intervalo: n, fim };
    atualizarRepetir();
    fecharSheet();
  },

  // importar fatura
  marcarImport(d) { const l = importacao.linhas[d.i]; l.on = !l.on; const y = scrollY; render(); scrollTo(0, y); },
  catImport(d) { sheetCategorias(importacao.linhas[d.i].cat, 'pegarCatImport', `data-i="${d.i}"`); },
  pegarCatImport(d) { importacao.linhas[d.i].cat = d.id; const y = scrollY; fecharSheet(() => { render(); scrollTo(0, y); }); },
  outroArquivo() { importacao = null; render(); },
  concluirImport() {
    const im = importacao;
    const sel = im.linhas.filter(l => l.on);
    if (!im.fatura) return erro('Escolha o mês da fatura.');
    for (const l of sel) {
      const ex = PES.dados.despesas.find(d => d.id === l.id);
      salvar('despesas', { ...(ex || {}), id: l.id, grupoId: PESSOAL, tipo: 'despesa', descricao: l.titulo, valor: l.valor, categoria: l.cat,
        data: l.data, fatura: im.fatura, pagoPor: cfg.me, divisao: 'pessoal',
        obs: (ex && ex.obs) || `Fatura ${im.banco}`, regra: '', serieId: '', apagado: false });
    }
    importacao = null;
    toast(`${sel.length} ${sel.length === 1 ? 'gasto importado' : 'gastos importados'}`);
    voltar();
  },

  // gráficos
  mesGrafico(d) { const y = scrollY; resumo.mes = d.mes; render(); scrollTo(0, y); },
  vistaGrupo(d) { grupoVista[d.grupo] = grupoVista[d.grupo] === 'relatorio' ? 'gastos' : 'relatorio'; render(); },
  porPessoal(d) { pesVista.por = d.p; render(); },
  faturaPessoal(d) { const y = scrollY; pesVista.fatura = d.mes; render(); scrollTo(0, y); },
  verPessoal(d) {
    grupoVista[PESSOAL] = 'relatorio';
    pesVista.por = d.p;
    if (d.f) pesVista.fatura = d.f;
    else grupoMes[PESSOAL] = ymHoje();
    render();
  },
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
  estilo(d) { cfg.estilo = d.e; persistir(); aplicarTema(); render(); },
  modo(d) { cfg.modo = d.m; persistir(); aplicarTema(); render(); },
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
      try { await navigator.share({ title: 'Conta Gastos', text: 'Abre esse link no Chrome do seu celular pra conectar o app:', url: link }); } catch { /* cancelado */ }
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
  syncPessoal: () => sincronizarPessoal(true).then(ok => { if (ok) toast('Tudo sincronizado'); if (topo().nome === 'ajustes') render(); }),
  async conectarPessoal() {
    const e = msg => { $('#p-erro').textContent = msg; };
    const url = $('#p-url').value.trim();
    const chave = $('#p-chave').value.trim();
    if (!/^https:\/\/script\.google(usercontent)?\.com\//.test(url)) return e('Esse endereço não parece ser de um script do Google. Ele começa com https://script.google.com/');
    if (!chave) return e('Falta a chave secreta.');
    if (url === cfg.url) return e('Esse é o endereço da planilha dos dois. Use uma planilha só sua.');
    // no modo demonstração, os gastos de exemplo não vão para a planilha de verdade
    const antes = cfg.demo && { dados: PES.dados, fila: PES.fila };
    if (antes) { PES.dados = { despesas: [] }; PES.fila = []; }
    Object.assign(pesCfg, { url, chave, verificada: false });
    PES.persistir();
    const b = $('#p-conectar');
    b.disabled = true; b.textContent = 'Conectando…';
    const ok = await sincronizarPessoal();
    if (!ok) {
      const msg = PES.sinc.erro;
      delete pesCfg.url; delete pesCfg.chave; PES.sinc.erro = '';
      if (antes) { PES.dados = antes.dados; PES.fila = antes.fila; }
      PES.persistir();
      b.disabled = false; b.textContent = 'Conectar planilha pessoal';
      return e(msg);
    }
    // espera enviar o que estava só no celular antes de mostrar
    while (PES.sinc.rodando) await new Promise(r => setTimeout(r, 100));
    toast('Planilha pessoal conectada');
    render();
  },
  async desconectarPessoal() {
    const pend = PES.fila.length ? `\n\n${PES.fila.length} alteração(ões) ainda não foram enviadas e serão perdidas.` : '';
    if (!await confirmar('Desconectar a planilha pessoal?', `Os gastos continuam na sua planilha. Neste celular, "Meus gastos" fica vazio até você conectar de novo.${pend}`, 'Desconectar')) return;
    pesCfg = {};
    PES.dados = { despesas: [] };
    PES.fila = [];
    PES.sinc.erro = '';
    PES.persistir();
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
  if (cfg.demo && cfg.me && !pesCfg.semeado && !PES.dados.despesas.length) semearPessoal();
  if (cfg.demo) gerarRepeticoes();
  if (cfg.me) gerarRepeticoes(PES);
  render();
  sincronizar();
  sincronizarPessoal();

  const sincTudo = () => { sincronizar(); sincronizarPessoal(); };
  setInterval(() => { if (document.visibilityState === 'visible') sincTudo(); }, 30000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (cfg.demo && gerarRepeticoes()) redesenharSePuder();
    if (cfg.me && gerarRepeticoes(PES)) redesenharSePuder();
    sincTudo();
  });
  addEventListener('online', sincTudo);

  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
}

iniciar();
