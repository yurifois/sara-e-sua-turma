/**
 * Painel do site Sara e Sua Turma: back-end (Google Apps Script).
 *
 * Roda dentro da conta Google do dono. Guarda o conteúdo numa planilha e as imagens numa
 * pasta do Drive, e manda o site se atualizar (deploy hook da Cloudflare) quando ele clica
 * em "Publicar site". Não há servidor nem banco de dados pago.
 *
 * Instalação: veja INSTALAR.md. Uma vez só: rode a função configurar() no editor.
 *
 * Quem pode usar: os administradores. Ser administrador = ser editor da planilha e da pasta de
 * imagens. O painel roda com a conta de quem o abre ("executar como quem acessa"), então quem
 * não é editor não consegue ler nem gravar nada. Os próprios administradores incluem e tiram
 * e-mails na aba "Administradores" do painel.
 */

// Aba -> colunas, coluna-chave e pasta de imagem
const ABAS = {
  livros: {
    chave: 'id', pasta: 'capas', colImagem: 'capa_id', colArquivo: 'arquivo_capa',
    colunas: ['id', 'titulo', 'resumo', 'personagens', 'faixa_etaria', 'temas', 'link_compra',
      'arquivo_capa', 'ordem', 'publicado', 'capa_id'],
  },
  personagens: {
    chave: 'id', pasta: 'personagens', colImagem: 'imagem_id', colArquivo: 'arquivo_imagem',
    colunas: ['id', 'nome', 'historia', 'arquivo_imagem', 'ordem', 'publicado', 'imagem_id'],
  },
  midia: {
    chave: 'url',
    colunas: ['titulo', 'veiculo', 'ano', 'tipo', 'url', 'destaque', 'publicado'],
  },
  videos: {
    chave: 'youtube_id',
    colunas: ['titulo', 'youtube_id', 'categoria', 'ordem', 'publicado'],
  },
};
const NOME_PASTA = 'Sara e Sua Turma: imagens do site';
const IMAGENS_INICIAIS = 'https://raw.githubusercontent.com/yurifois/sara-e-sua-turma/main/conteudo/drive/';
const LINHA_AJUDA = 2;     // a linha 2 de cada aba é explicação para quem edita à mão
const PRIMEIRA_LINHA = 3;  // dados começam na linha 3
const props = PropertiesService.getScriptProperties();

/* ------------------------------------------------------------------ Página */

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Painel')
    .setTitle('Painel do site | Sara e Sua Turma')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setFaviconUrl('https://www.saraeturma.com.br/favicon.png');
}

/* ------------------------------------------------------------- Instalação */

/**
 * Rodar UMA vez pelo editor do Apps Script (menu Executar).
 * Antes, preencha a propriedade PLANILHA_ID (a planilha importada do modelo).
 * Cria as pastas de imagem, acrescenta colunas que faltarem, libera a leitura pública
 * (o site precisa ler para se montar) e liga as imagens já existentes à planilha.
 */
function configurar() {
  // Script ligado à planilha (Extensões > Apps Script): descobre a planilha sozinho
  if (!props.getProperty('PLANILHA_ID')) {
    const ativa = SpreadsheetApp.getActiveSpreadsheet();
    if (ativa) props.setProperty('PLANILHA_ID', ativa.getId());
  }
  const planilha = abrirPlanilha_();
  Object.keys(ABAS).forEach((nome) => {
    let aba = planilha.getSheetByName(nome);
    if (!aba) aba = planilha.insertSheet(nome);
    const cab = cabecalho_(aba);
    ABAS[nome].colunas.forEach((col) => {
      if (cab.indexOf(col) === -1) {
        const c = aba.getLastColumn() + 1;
        aba.getRange(1, c).setValue(col);
        if (aba.getLastRow() < LINHA_AJUDA) aba.getRange(LINHA_AJUDA, 1).setValue('');
        aba.getRange(LINHA_AJUDA, c).setValue('Preenchido pelo painel');
        cab.push(col);
      }
    });
  });

  let raiz = props.getProperty('PASTA_ID') && DriveApp.getFolderById(props.getProperty('PASTA_ID'));
  if (!raiz) {
    const achadas = DriveApp.getFoldersByName(NOME_PASTA);
    raiz = achadas.hasNext() ? achadas.next() : DriveApp.createFolder(NOME_PASTA);
    props.setProperty('PASTA_ID', raiz.getId());
  }
  ['capas', 'personagens'].forEach((n) => subpasta_(n));
  const trazidas = importarImagensIniciais_();

  raiz.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  DriveApp.getFileById(planilha.getId()).setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

  const ligadas = vincularImagens();
  Logger.log('Pronto. Pasta de imagens: %s | imagens trazidas: %s | ligadas: %s', raiz.getUrl(), trazidas, ligadas);
}

/**
 * Instalação: traz para as pastas as imagens do site antigo que estão no repositório
 * (conteudo/drive). Só baixa o que ainda não está na pasta, então pode rodar de novo.
 */
function importarImagensIniciais_() {
  let n = 0;
  ['livros', 'personagens'].forEach((nome) => {
    const def = ABAS[nome];
    const pasta = subpasta_(def.pasta);
    const existentes = {};
    const it = pasta.getFiles();
    while (it.hasNext()) existentes[it.next().getName()] = true;
    lerAba_(abrirPlanilha_().getSheetByName(nome)).forEach((r) => {
      const arq = r[def.colArquivo];
      if (!arq || existentes[arq]) return;
      const resp = UrlFetchApp.fetch(IMAGENS_INICIAIS + def.pasta + '/' + encodeURIComponent(arq), { muteHttpExceptions: true });
      if (resp.getResponseCode() !== 200) return;
      pasta.createFile(resp.getBlob().setName(arq));
      existentes[arq] = true;
      n++;
    });
  });
  return n;
}

/**
 * Liga à planilha as imagens que já estão nas pastas (pelo nome do arquivo).
 * Use depois de arrastar as imagens antigas para as pastas capas/ e personagens/.
 */
function vincularImagens() {
  let n = 0;
  ['livros', 'personagens'].forEach((nome) => {
    const def = ABAS[nome];
    const pasta = subpasta_(def.pasta);
    const porNome = {};
    const it = pasta.getFiles();
    while (it.hasNext()) {
      const f = it.next();
      f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      porNome[f.getName()] = f.getId();
    }
    const aba = abrirPlanilha_().getSheetByName(nome);
    const cab = cabecalho_(aba);
    const cArq = cab.indexOf(def.colArquivo), cImg = cab.indexOf(def.colImagem);
    const ult = aba.getLastRow();
    if (ult < PRIMEIRA_LINHA) return;
    const faixa = aba.getRange(PRIMEIRA_LINHA, 1, ult - PRIMEIRA_LINHA + 1, cab.length);
    const valores = faixa.getValues();
    valores.forEach((l) => {
      const id = porNome[l[cArq]];
      if (id && l[cImg] !== id) { l[cImg] = id; n++; }
    });
    faixa.setValues(valores);
  });
  return n;
}

/* ------------------------------------------------------- Chamadas da tela */

/** Tudo o que o painel mostra. */
function listar() {
  const planilha = abrirPlanilha_();
  const dados = {};
  Object.keys(ABAS).forEach((nome) => {
    dados[nome] = lerAba_(planilha.getSheetByName(nome)).map((r) => {
      const def = ABAS[nome];
      if (def.colImagem && r[def.colImagem]) r.imagem = 'https://drive.google.com/thumbnail?sz=w400&id=' + r[def.colImagem];
      return r;
    });
  });
  dados.quem = Session.getActiveUser().getEmail();
  dados.ultimaPublicacao = props.getProperty('ULTIMA_PUBLICACAO') || '';
  dados.pendentes = Number(props.getProperty('PENDENTES') || 0);
  dados.lojaPadrao = props.getProperty('LOJA_PADRAO') || 'https://loja.umlivro.com.br/busca?fq=H:6489';
  return dados;
}

/** Cria ou atualiza um item. `item` traz só as colunas da aba. */
function salvar(nome, item) {
  const def = ABAS[nome];
  if (!def) throw new Error('Seção desconhecida: ' + nome);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const aba = abrirPlanilha_().getSheetByName(nome);
    const cab = cabecalho_(aba);
    const linhas = lerAba_(aba);

    if (nome === 'videos') item.youtube_id = idYoutube(item.youtube_id || item.link || '');
    if (!item[def.chave] && def.chave === 'id') item.id = idUnico_(slug_(item.titulo || item.nome), linhas);
    if (!item[def.chave]) throw new Error('Preencha os campos obrigatórios.');

    const i = linhas.findIndex((r) => String(r[def.chave]) === String(item[def.chave]));
    const atual = i >= 0 ? linhas[i] : {};
    const novo = Object.assign({}, atual, item);
    if (!novo.publicado) novo.publicado = 'sim';
    if (!novo.ordem && cab.indexOf('ordem') >= 0) {
      novo.ordem = linhas.reduce((m, r) => Math.max(m, Number(r.ordem) || 0), 0) + 1;
    }
    const valores = [cab.map((c) => (novo[c] === undefined ? '' : novo[c]))];
    const linha = i >= 0 ? PRIMEIRA_LINHA + i : Math.max(aba.getLastRow() + 1, PRIMEIRA_LINHA);
    aba.getRange(linha, 1, 1, cab.length).setValues(valores);
    marcarPendente_();
    return novo;
  } finally {
    lock.releaseLock();
  }
}

/** Mostra ou esconde um item no site, sem apagar. */
function alternarPublicado(nome, chave) {
  const def = ABAS[nome];
  const aba = abrirPlanilha_().getSheetByName(nome);
  const cab = cabecalho_(aba);
  const linhas = lerAba_(aba);
  const i = linhas.findIndex((r) => String(r[def.chave]) === String(chave));
  if (i < 0) throw new Error('Item não encontrado.');
  const valor = String(linhas[i].publicado).toLowerCase() === 'não' ? 'sim' : 'não';
  aba.getRange(PRIMEIRA_LINHA + i, cab.indexOf('publicado') + 1).setValue(valor);
  marcarPendente_();
  return valor;
}

/** Recebe a imagem da tela (base64) e guarda na pasta certa do Drive. */
function enviarImagem(nome, nomeArquivo, base64, tipo) {
  const def = ABAS[nome];
  if (!def || !def.pasta) throw new Error('Esta seção não tem imagem.');
  if (!/^image\/(png|jpe?g|webp)$/.test(tipo)) throw new Error('Envie uma imagem PNG, JPG ou WEBP.');
  const bytes = Utilities.base64Decode(base64);
  if (bytes.length > 15 * 1024 * 1024) throw new Error('A imagem passa de 15 MB. Diminua antes de enviar.');
  const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/webp': 'webp' }[tipo];
  const arquivo = slug_(nomeArquivo.replace(/\.[^.]+$/, '')) + '-' + Date.now().toString(36) + '.' + ext;
  const f = subpasta_(def.pasta).createFile(Utilities.newBlob(bytes, tipo, arquivo));
  f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return { id: f.getId(), arquivo: arquivo, imagem: 'https://drive.google.com/thumbnail?sz=w400&id=' + f.getId() };
}

/** Título do vídeo direto do YouTube, a partir do link. */
function dadosYoutube(link) {
  const id = idYoutube(link);
  if (!id) throw new Error('Este link não parece ser de um vídeo do YouTube.');
  try {
    const r = UrlFetchApp.fetch('https://www.youtube.com/oembed?format=json&url=' +
      encodeURIComponent('https://www.youtube.com/watch?v=' + id), { muteHttpExceptions: true });
    const j = r.getResponseCode() === 200 ? JSON.parse(r.getContentText()) : {};
    return { youtube_id: id, titulo: j.title || '' };
  } catch (e) {
    return { youtube_id: id, titulo: '' };
  }
}

/** Manda a Cloudflare montar o site de novo com o conteúdo atual. */
function publicar() {
  abrirPlanilha_(); // só administradores publicam
  const hook = props.getProperty('DEPLOY_HOOK');
  if (!hook) throw new Error('O endereço de publicação (DEPLOY_HOOK) ainda não foi configurado.');
  const r = UrlFetchApp.fetch(hook, { method: 'post', muteHttpExceptions: true });
  if (r.getResponseCode() >= 300) throw new Error('A Cloudflare recusou a publicação (' + r.getResponseCode() + ').');
  const agora = new Date().toISOString();
  props.setProperties({ ULTIMA_PUBLICACAO: agora, PENDENTES: '0' });
  return { ultimaPublicacao: agora };
}

/* -------------------------------------------------------- Administradores */

/** Quem administra: o dono da planilha e os editores dela. */
function listarAdmins() {
  const arquivo = DriveApp.getFileById(abrirPlanilha_().getId());
  const eu = (Session.getActiveUser().getEmail() || '').toLowerCase();
  const dono = arquivo.getOwner();
  const lista = [dono].concat(arquivo.getEditors()).filter(Boolean);
  const vistos = {};
  return lista.filter((u) => {
    const e = u.getEmail().toLowerCase();
    if (!e || vistos[e]) return false;
    vistos[e] = true;
    return true;
  }).map((u) => ({
    email: u.getEmail(),
    nome: u.getName() || '',
    dono: dono && u.getEmail() === dono.getEmail(),
    voce: u.getEmail().toLowerCase() === eu,
  }));
}

/** Dá acesso de administrador: editor da planilha e da pasta de imagens. O Google avisa a pessoa por e-mail. */
function adicionarAdmin(email) {
  email = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Este e-mail não parece válido.');
  const planilha = abrirPlanilha_();
  DriveApp.getFileById(planilha.getId()).addEditor(email);
  DriveApp.getFolderById(props.getProperty('PASTA_ID')).addEditor(email);
  return listarAdmins();
}

/** Tira o acesso. Não deixa tirar o dono nem a própria conta (para ninguém se trancar fora). */
function removerAdmin(email) {
  email = String(email || '').trim().toLowerCase();
  const admin = listarAdmins().find((a) => a.email.toLowerCase() === email);
  if (!admin) throw new Error('Este e-mail não é administrador.');
  if (admin.dono) throw new Error('O dono da planilha não pode ser removido.');
  if (admin.voce) throw new Error('Você não pode remover a si mesmo. Peça a outro administrador.');
  const planilha = abrirPlanilha_();
  DriveApp.getFileById(planilha.getId()).removeEditor(email);
  try { DriveApp.getFolderById(props.getProperty('PASTA_ID')).removeEditor(email); } catch (e) { /* já não era editor da pasta */ }
  return listarAdmins();
}

/* ---------------------------------------------------------------- Apoio */

function idYoutube(texto) {
  const m = String(texto).trim().match(/(?:youtu\.be\/|v=|embed\/|shorts\/|live\/)([\w-]{11})/) ||
    String(texto).trim().match(/^([\w-]{11})$/);
  return m ? m[1] : '';
}

function abrirPlanilha_() {
  const id = props.getProperty('PLANILHA_ID');
  if (!id) throw new Error('Falta configurar a propriedade PLANILHA_ID (veja INSTALAR.md).');
  try {
    return SpreadsheetApp.openById(id);
  } catch (e) {
    throw new Error('SEM_ACESSO: ' + (Session.getActiveUser().getEmail() || 'esta conta') + ' não é administrador.');
  }
}

function subpasta_(nome) {
  const raiz = DriveApp.getFolderById(props.getProperty('PASTA_ID'));
  const it = raiz.getFoldersByName(nome);
  return it.hasNext() ? it.next() : raiz.createFolder(nome);
}

function cabecalho_(aba) {
  if (aba.getLastColumn() === 0) return [];
  return aba.getRange(1, 1, 1, aba.getLastColumn()).getValues()[0].map(String);
}

function lerAba_(aba) {
  const cab = cabecalho_(aba);
  const ult = aba.getLastRow();
  if (ult < PRIMEIRA_LINHA || !cab.length) return [];
  return aba.getRange(PRIMEIRA_LINHA, 1, ult - PRIMEIRA_LINHA + 1, cab.length).getValues()
    .filter((l) => l.some((v) => v !== ''))
    .map((l) => Object.fromEntries(cab.map((c, i) => [c, l[i] instanceof Date ? l[i].toISOString() : l[i]])));
}

function marcarPendente_() {
  props.setProperty('PENDENTES', String(Number(props.getProperty('PENDENTES') || 0) + 1));
}

function slug_(s) {
  return String(s || 'item').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'item';
}

function idUnico_(base, linhas) {
  const usados = new Set(linhas.map((r) => String(r.id)));
  let id = base, n = 2;
  while (usados.has(id)) id = base + '-' + n++;
  return id;
}
