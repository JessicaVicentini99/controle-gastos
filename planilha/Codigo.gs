/**
 * Conta Gastos — "servidor" que fica dentro da planilha do Google.
 *
 * Como instalar (uma vez só):
 *  1. Na planilha: Extensões > Apps Script. Apague o que estiver lá e cole este arquivo inteiro.
 *  2. Salve, escolha a função "configurar" no menu de cima e clique em Executar.
 *     Autorize o acesso. A chave secreta aparece no "Registro de execução".
 *  3. Implantar > Nova implantação > tipo "App da Web":
 *       Executar como: Eu   |   Quem pode acessar: Qualquer pessoa
 *     Copie o endereço que termina em /exec. Ele e a chave vão no app.
 *
 * Ao mudar este código depois: Implantar > Gerenciar implantações > editar (lápis) > Versão: Nova versão.
 */

// versão do script: o app usa para saber se a planilha já entende os recursos novos
// (2 = gastos que se repetem: colunas regra e serieId; 3 = coluna fatura, mês da fatura do cartão)
const VERSAO_SCRIPT = 3;

const TABELAS = {
  grupos: ['id', 'nome', 'criadoPor', 'criadoEm', 'atualizadoPor', 'atualizadoEm', 'apagado'],
  despesas: ['id', 'grupoId', 'tipo', 'descricao', 'valor', 'categoria', 'data', 'pagoPor', 'divisao', 'obs',
    'criadoPor', 'criadoEm', 'atualizadoPor', 'atualizadoEm', 'apagado', 'regra', 'serieId', 'fatura'],
  config: ['chave', 'valor'],
};

/** Rode uma vez pelo editor: cria as abas e a chave secreta. */
function configurar() {
  const props = PropertiesService.getScriptProperties();
  let chave = props.getProperty('CHAVE');
  if (!chave) {
    chave = Utilities.getUuid().replace(/-/g, '').slice(0, 24);
    props.setProperty('CHAVE', chave);
  }
  Object.keys(TABELAS).forEach(aba);
  Logger.log('Sua chave secreta: ' + chave);
}

/** Rode pelo editor se quiser trocar a chave (os celulares vão precisar da nova). */
function trocarChave() {
  PropertiesService.getScriptProperties().deleteProperty('CHAVE');
  configurar();
}

function doGet() {
  return saida({ ok: true, app: 'Conta Gastos', versao: VERSAO_SCRIPT });
}

function doPost(e) {
  let pedido;
  try {
    pedido = JSON.parse(e.postData.contents);
  } catch (err) {
    return saida({ ok: false, erro: 'Pedido inválido' });
  }
  const chave = PropertiesService.getScriptProperties().getProperty('CHAVE');
  if (!chave || pedido.chave !== chave) return saida({ ok: false, erro: 'chave' });

  const trava = LockService.getScriptLock();
  trava.waitLock(25000);
  try {
    (pedido.ops || []).forEach(aplicarOp);
    return saida({ ok: true, versao: VERSAO_SCRIPT, dados: lerTudo() });
  } catch (err) {
    return saida({ ok: false, erro: String((err && err.message) || err) });
  } finally {
    trava.releaseLock();
  }
}

function saida(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function aba(nome) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(nome);
  if (!sh) {
    sh = ss.insertSheet(nome);
    const cab = TABELAS[nome];
    sh.getRange(1, 1, 1, cab.length).setValues([cab]).setFontWeight('bold');
    sh.setFrozenRows(1);
  } else {
    // planilha criada por uma versão antiga: acrescenta as colunas novas no cabeçalho
    const cab = TABELAS[nome];
    if (sh.getLastColumn() < cab.length) sh.getRange(1, 1, 1, cab.length).setValues([cab]).setFontWeight('bold');
  }
  return sh;
}

function aplicarOp(op) {
  const nome = op && op.tabela;
  const r = (op && op.registro) || {};

  if (nome === 'config') {
    const sh = aba('config');
    const vals = sh.getDataRange().getValues();
    ['pessoaA', 'pessoaB'].forEach(k => {
      if (r[k] == null) return;
      const v = String(r[k]).slice(0, 40);
      let linha = -1;
      for (let i = 1; i < vals.length; i++) if (vals[i][0] === k) { linha = i + 1; break; }
      if (linha < 0) { sh.appendRow([k, v]); vals.push([k, v]); }
      else sh.getRange(linha, 2).setNumberFormat('@').setValue(v);
    });
    return;
  }

  const cab = TABELAS[nome];
  if (!cab || nome === 'config' || !r.id) return;
  const sh = aba(nome);
  const ultima = sh.getLastRow();
  let linha = -1;
  if (ultima > 1) {
    const ids = sh.getRange(2, 1, ultima - 1, 1).getValues();
    for (let i = 0; i < ids.length; i++) if (String(ids[i][0]) === String(r.id)) { linha = i + 2; break; }
  }
  if (linha > 0) {
    // se a planilha já tem uma versão mais nova desse registro, ignora a antiga
    const col = cab.indexOf('atualizadoEm') + 1;
    const atual = String(sh.getRange(linha, col).getValue() || '');
    if (atual && r.atualizadoEm && atual > String(r.atualizadoEm)) return;
  } else {
    linha = ultima + 1;
  }

  const valores = cab.map(c => {
    if (c === 'valor') return (Number(r.valor) || 0) / 100;
    if (c === 'apagado') return r.apagado ? 'sim' : '';
    const v = r[c];
    return v == null ? '' : String(v).slice(0, 500);
  });
  const formatos = cab.map(c => (c === 'valor' ? '#,##0.00' : '@'));
  const faixa = sh.getRange(linha, 1, 1, cab.length);
  faixa.setNumberFormats([formatos]);
  faixa.setValues([valores]);
}

function lerTudo() {
  const out = { config: {}, grupos: [], despesas: [] };
  const fuso = Session.getScriptTimeZone();
  ['grupos', 'despesas'].forEach(nome => {
    const sh = aba(nome);
    const n = sh.getLastRow();
    if (n < 2) return;
    const cab = TABELAS[nome];
    sh.getRange(2, 1, n - 1, cab.length).getValues().forEach(l => {
      if (!l[0]) return;
      const o = {};
      cab.forEach((c, i) => {
        let v = l[i];
        if (c === 'valor') v = Math.round(Number(v || 0) * 100);
        else if (c === 'apagado') v = v === 'sim' || v === true;
        else if (v instanceof Date) v = c === 'data' ? Utilities.formatDate(v, fuso, 'yyyy-MM-dd') : v.toISOString();
        else v = String(v);
        o[c] = v;
      });
      out[nome].push(o);
    });
  });
  const cfg = aba('config').getDataRange().getValues();
  for (let i = 1; i < cfg.length; i++) if (cfg[i][0]) out.config[cfg[i][0]] = String(cfg[i][1]);
  return out;
}
