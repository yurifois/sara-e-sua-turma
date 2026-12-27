/**
 * O Drive como painel do site Sara e Sua Turma (Google Apps Script).
 *
 * 1. vigiar(): de 10 em 10 minutos olha a pasta compartilhada. Mudou alguma coisa e parou de mudar:
 *    manda o site se montar de novo (deploy hook da Vercel).
 * 2. doPost(): atende o site.
 *      indice, arquivo, miniaturas   só para a montagem do site, com a senha da Vercel
 *      cadastro, baixar  professor se cadastra, recebe um passe e baixa os PDFs
 *      escola            pedido de orçamento: vai para a planilha e para o e-mail da equipe
 *
 * O Drive continua privado: nenhum arquivo vira link público.
 * Instalação em INSTALAR.md. As chaves ficam nas Propriedades do script, nunca neste arquivo.
 */
const P = PropertiesService.getScriptProperties();
const PASTA = 'application/vnd.google-apps.folder';
const DOCUMENTO = 'application/vnd.google-apps.document';
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const PLANILHA = 'application/vnd.google-apps.spreadsheet';
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
// Pasta da planilha de cadastros: fica fora do site (senão cada cadastro novo mandaria publicar de novo)
const FORA_DO_SITE = 'Cadastros do site';
const ABAS = {
  Professores: ['Data', 'Nome', 'Telefone', 'Escola', 'E-mail', 'Primeiro material', 'Aceitou o uso dos dados', 'Quer novidades'],
  Escolas: ['Data', 'Nome', 'Escola', 'E-mail', 'Telefone', 'Cidade', 'Estado', 'Alunos', 'Projeto', 'Mensagem', 'Aceitou o uso dos dados'],
};
const DIAS_DO_PASSE = 180;
const LINGUAS = new Map([['pt', 'português'], ['es', 'espanhol'], ['en', 'inglês'], ['fr', 'francês'], ['de', 'alemão']]);

/* ---------------------------------------------------------------- Instalação */

/**
 * Rodar uma vez. Antes, preencher nas Propriedades do script:
 * RAIZ_ID (uma ou mais pastas, separadas por vírgula), PLANILHA_ID, EMAIL_CONTATO e
 * SEGREDO_HASH (SHA-256 da senha que só a Vercel guarda). O DEPLOY_HOOK chega sozinho, na primeira montagem do site.
 */
function instalar() {
  ['RAIZ_ID', 'PLANILHA_ID', 'EMAIL_CONTATO', 'SEGREDO_HASH'].forEach((k) => { if (!P.getProperty(k)) throw new Error('Falta a propriedade ' + k); });
  if (!P.getProperty('CHAVE_PASSE')) P.setProperty('CHAVE_PASSE', Utilities.getUuid() + Utilities.getUuid());
  const s = SpreadsheetApp.openById(P.getProperty('PLANILHA_ID'));
  Object.keys(ABAS).forEach((nome) => { if (!s.getSheetByName(nome)) s.insertSheet(nome).appendRow(ABAS[nome]); });
  P.setProperty('PUBLICADO', assinatura_(listar_()));
  ScriptApp.getProjectTriggers().forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('vigiar').timeBased().everyMinutes(10).create();
  ScriptApp.newTrigger('publicar').timeBased().atHour(5).everyDays(1).create(); // vídeos novos do YouTube
}

/* ------------------------------------------------------------ Vigia da pasta */

function vigiar() {
  const agora = assinatura_(listar_());
  if (agora === P.getProperty('PUBLICADO')) { P.deleteProperty('VISTO'); return; }
  // Só publica quando duas olhadas seguidas são iguais: ninguém está mais no meio de um envio
  if (agora !== P.getProperty('VISTO')) { P.setProperty('VISTO', agora); return; }
  publicar();
  P.setProperty('PUBLICADO', agora);
  P.deleteProperty('VISTO');
}

function publicar() {
  if (!P.getProperty('DEPLOY_HOOK')) throw new Error('O site ainda não mandou o endereço de publicação. Publique uma vez pela Vercel.');
  const r = UrlFetchApp.fetch(P.getProperty('DEPLOY_HOOK'), { method: 'post', muteHttpExceptions: true });
  if (r.getResponseCode() >= 300) throw new Error('A Vercel não aceitou o pedido de publicação: ' + r.getResponseCode());
}

const raizes_ = () => P.getProperty('RAIZ_ID').split(',').map((s) => s.trim()).filter(Boolean);

/** Todos os arquivos das pastas do site, com o caminho. Pergunta por até 40 pastas de uma vez (são mais de 100). */
function listar_(so) {
  const arquivos = [];
  let nivel = raizes_().map((id) => ({ id: id, cam: '' }));
  for (let fundo = 0; nivel.length && fundo < 6; fundo++) {
    const proximo = [];
    for (let i = 0; i < nivel.length; i += 40) {
      const lote = nivel.slice(i, i + 40);
      const camDe = {};
      lote.forEach((p) => { camDe[p.id] = p.cam; });
      let pagina;
      do {
        const r = Drive.Files.list({
          q: '(' + lote.map((p) => "'" + p.id + "' in parents").join(' or ') + ') and trashed = false',
          fields: 'nextPageToken, files(id,name,mimeType,createdTime,modifiedTime,md5Checksum,size,parents,thumbnailLink)',
          pageSize: 1000, pageToken: pagina, supportsAllDrives: true, includeItemsFromAllDrives: true,
        });
        (r.files || []).forEach((f) => {
          const pai = (f.parents || []).filter((id) => id in camDe)[0];
          if (!pai) return;
          const nome = f.name.normalize('NFC');
          if (f.mimeType === PASTA) {
            const cam = camDe[pai] ? camDe[pai] + '/' + nome : nome;
            if (cam !== FORA_DO_SITE && (!so || cam.split('/')[0] === so)) proximo.push({ id: f.id, cam: cam });
          // Foto antiga enviada hoje: o Drive guarda a data do computador em modifiedTime, então vale a mais recente das duas
          } else arquivos.push({ id: f.id, cam: camDe[pai], n: nome, tipo: f.mimeType, mod: [f.createdTime || '', f.modifiedTime].sort().pop(), md5: f.md5Checksum || '', tam: Number(f.size || 0), mini: f.thumbnailLink || '' });
        });
        pagina = r.nextPageToken;
      } while (pagina);
    }
    nivel = proximo;
  }
  return arquivos;
}

function assinatura_(arquivos) {
  // Solto fora das pastas, só contam os textos do site que a equipe deixou ali (o guia, por exemplo, não publica nada)
  const t = arquivos.filter((a) => a.cam || /personage|livro|cat[aá]logo|autora/i.test(a.n)).map((a) => [a.cam, a.n, a.md5 || a.mod].join('|')).sort().join('\n');
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, t, Utilities.Charset.UTF_8));
}

/* ------------------------------------------------------------- Pedidos do site */

function doPost(e) {
  let r;
  try {
    const d = JSON.parse(e.postData.contents);
    const acao = new Map([['indice', indice_], ['arquivo', arquivo_], ['miniaturas', miniaturas_], ['cadastro', cadastro_], ['baixar', baixar_], ['escola', escola_]]).get(d.acao);
    if (!acao) throw aviso_('Pedido desconhecido.');
    r = Object.assign({ ok: true }, acao(d));
  } catch (erro) {
    // Só mensagens escritas por nós vão para a tela; o resto fica no registro
    if (!erro.aviso) console.error(erro);
    r = { ok: false, erro: erro.aviso ? erro.message : 'Não deu certo agora. Tente de novo em alguns minutos.', codigo: erro.codigo || '' };
  }
  return ContentService.createTextOutput(JSON.stringify(r)).setMimeType(ContentService.MimeType.JSON);
}

function aviso_(texto, codigo) { const e = new Error(texto); e.aviso = true; e.codigo = codigo; return e; }

function soMontagem_(d) {
  const s = P.getProperty('SEGREDO_HASH');
  if (!s || !d.segredo || !iguais_(resumo_(String(d.segredo)), s)) throw aviso_('Acesso negado.');
}

function resumo_(t) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, t, Utilities.Charset.UTF_8).map((b) => ('0' + (b & 255).toString(16)).slice(-2)).join('');
}

function indice_(d) {
  soMontagem_(d);
  if (/^https:\/\/api\.vercel\.com\/v1\/integrations\/deploy\/[\w-]+\/[\w-]+$/.test(String(d.gancho || ''))) P.setProperty('DEPLOY_HOOK', d.gancho);
  return { arquivos: listar_().map((a) => { delete a.mini; return a; }) };
}

/** A primeira página de cada PDF, como imagem (o próprio Drive faz). Até 40 por vez. */
function miniaturas_(d) {
  soMontagem_(d);
  const pedidos = (Array.isArray(d.ids) ? d.ids : []).slice(0, 40).map(String);
  const prontas = listar_().filter((a) => pedidos.includes(a.id) && /^https:\/\/[\w-]+\.googleusercontent\.com\//.test(a.mini));
  const imagens = {};
  if (!prontas.length) return { imagens: imagens };
  UrlFetchApp.fetchAll(prontas.map((a) => ({
    url: a.mini.replace(/=s\d+$/, '=w640'), headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true,
  }))).forEach((r, i) => { if (r.getResponseCode() === 200) imagens[prontas[i].id] = Utilities.base64Encode(r.getContent()); });
  return { imagens: imagens };
}

function arquivo_(d) {
  soMontagem_(d);
  const f = Drive.Files.get(String(d.id), { fields: 'id,name,mimeType,parents', supportsAllDrives: true });
  if (!naPasta_(f)) throw aviso_('Arquivo fora da pasta do site.');
  return { dados: Utilities.base64Encode(bytes_(f.id, f.mimeType)) };
}

/** Sobe de pasta em pasta até a raiz do site. */
function naPasta_(f) {
  const raizes = raizes_();
  for (let i = 0; f && i < 7; i++) {
    const pai = (f.parents || [])[0];
    if (!pai) return false;
    if (raizes.includes(pai)) return true;
    f = Drive.Files.get(pai, { fields: 'id,name,parents', supportsAllDrives: true });
    if (f.name === FORA_DO_SITE) return false; // os cadastros nunca saem por aqui
  }
  return false;
}

function bytes_(id, tipo) {
  const base = 'https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(id);
  const exportar = tipo === DOCUMENTO ? DOCX : tipo === PLANILHA ? XLSX : '';
  const url = exportar ? base + '/export?mimeType=' + encodeURIComponent(exportar) : base + '?alt=media&supportsAllDrives=true';
  return UrlFetchApp.fetch(url, { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() } }).getContent();
}

/* ------------------------------------------------------------------ Professor */

function cadastro_(d) {
  robo_(d);
  const nome = campo_(d.nome, 120, 'o nome'), tel = telefone_(d.telefone), escola = campo_(d.escola, 160, 'a escola');
  const email = d.email ? email_(d.email) : '';
  if (d.aceite !== 'sim') throw aviso_('Marque que concorda com o uso dos dados.');
  limite_('cadastros', 200);
  guardar_('Professores', [new Date(), nome, tel, escola, email, corta_(d.material, 160), 'sim', d.novidades === 'sim' ? 'sim' : 'não']);
  return { passe: criarPasse_() };
}

function baixar_(d) {
  const quem = lerPasse_(String(d.passe || ''));
  if (!quem) throw aviso_('Seu cadastro venceu. Preencha de novo.', 'passe');
  limite_('passe:' + quem, 60);
  limite_('downloads', 600);
  const f = d.arquivo ? peloNome_(d) : peloTipo_(d);
  if (!f) throw aviso_('Este material saiu do lugar. Avise a equipe.');
  if (f.tam > 30e6) throw aviso_('Este arquivo é grande demais para baixar por aqui. Escreva para a equipe.');
  return { nome: f.n, pdf: Utilities.base64Encode(bytes_(f.id, f.tipo)) };
}

/** O site diz a pasta e o nome exatos do PDF: nome fora do padrão não atrapalha. */
function peloNome_(d) {
  const pasta = String(d.pasta || '').normalize('NFC'), nome = String(d.arquivo).normalize('NFC'), raiz = pasta.split('/')[0];
  if (!/^Cadernos pedagógicos /.test(raiz)) throw aviso_('Material não encontrado.');
  return listar_(raiz).filter((a) => a.cam === pasta && a.n === nome && /\.pdf$/i.test(a.n))[0];
}

/** Jeito antigo, para quem estava com a página aberta antes de 26/12/2026. Só português e espanhol. */
function peloTipo_(d) {
  const lingua = LINGUAS.get(d.lingua), titulo = String(d.titulo || '').normalize('NFC');
  if (!lingua || !titulo || !d.tipo) throw aviso_('Material não encontrado.');
  const raiz = 'Cadernos pedagógicos em ' + lingua;
  return listar_(raiz).filter((a) => a.cam === raiz + '/' + titulo && classificar_(titulo, a.n) === d.tipo)[0];
}

/** Passe assinado: código aleatório + validade. Não leva nenhum dado da pessoa. */
function criarPasse_() {
  const corpo = Utilities.getUuid() + '.' + (Date.now() + DIAS_DO_PASSE * 864e5);
  return corpo + '.' + assinar_(corpo);
}
function lerPasse_(passe) {
  const p = passe.split('.');
  if (p.length !== 3 || !iguais_(p[2], assinar_(p[0] + '.' + p[1]))) return null;
  return Number(p[1]) > Date.now() ? p[0] : null;
}
function assinar_(t) { return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(t, P.getProperty('CHAVE_PASSE'))).replace(/=+$/, ''); }
function iguais_(a, b) {
  if (a.length !== b.length) return false;
  let dif = 0;
  for (let i = 0; i < a.length; i++) dif |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return dif === 0;
}

/* --------------------------------------------------------------------- Escola */

function escola_(d) {
  robo_(d);
  const nome = campo_(d.nome, 120, 'o nome'), escola = campo_(d.escola, 160, 'a escola'), email = email_(d.email), cidade = campo_(d.cidade, 100, 'a cidade');
  const uf = String(d.uf || '');
  if (!/^[A-Z]{2}$/.test(uf)) throw aviso_('Escolha o estado.');
  if (d.aceite !== 'sim') throw aviso_('Marque que concorda com o uso dos dados.');
  const tel = corta_(d.telefone, 40), alunos = corta_(d.alunos, 10), projeto = corta_(d.projeto, 120), msg = String(d.mensagem || '').slice(0, 2000);
  limite_('escolas', 30);
  guardar_('Escolas', [new Date(), nome, escola, email, tel, cidade, uf, alunos, projeto, msg, 'sim']);
  // A planilha já guardou: se a cota de e-mail do dia acabou, o pedido não se perde
  try {
    MailApp.sendEmail({
      to: P.getProperty('EMAIL_CONTATO'), replyTo: email, name: 'Site Sara e Sua Turma',
      subject: 'Pedido de orçamento: ' + escola + ' (' + cidade + '/' + uf + ')',
      body: ['Nome: ' + nome, 'Escola: ' + escola, 'E-mail: ' + email, 'Telefone: ' + tel, 'Cidade: ' + cidade + '/' + uf, 'Alunos: ' + alunos, 'Pedido: ' + projeto, '', msg].join('\n'),
    });
  } catch (erro) { console.error(erro); }
  return {};
}

/* --------------------------------------------------------------------- Ajudas */

function robo_(d) { if (d.site) throw aviso_('Não deu certo. Escreva para a equipe por e-mail.'); }
function corta_(v, max) { return String(v || '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, max); }
function campo_(v, max, qual) { const t = corta_(v, max); if (!t) throw aviso_('Preencha ' + qual + '.'); return t; }
function email_(v) {
  const t = corta_(v, 160);
  if (!/^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]{2,}$/.test(t)) throw aviso_('Confira o e-mail.');
  return t;
}
function telefone_(v) {
  const t = corta_(v, 40);
  if (t.replace(/\D/g, '').length < 10) throw aviso_('Confira o telefone, com DDD.');
  return t;
}
function guardar_(aba, linha) {
  // Texto que começa com = + - @ viraria fórmula na planilha
  const segura = linha.map((v) => (typeof v === 'string' && /^[=+\-@]/.test(v) ? "'" + v : v));
  const trava = LockService.getScriptLock();
  trava.waitLock(15000);
  try { SpreadsheetApp.openById(P.getProperty('PLANILHA_ID')).getSheetByName(aba).appendRow(segura); } finally { trava.releaseLock(); }
}
/** No máximo "max" vezes por hora. */
function limite_(nome, max) {
  const c = CacheService.getScriptCache(), k = 'lim:' + nome + ':' + Math.floor(Date.now() / 36e5);
  const n = Number(c.get(k) || 0) + 1;
  if (n > max) throw aviso_('Muitos pedidos agora. Tente de novo daqui a uma hora.');
  c.put(k, String(n), 3700);
}

/** Só para peloTipo_. A regra que vale para o site é a de site/src/lib/tipos-pdf.mjs. */
function classificar_(titulo, arquivo) {
  const limpo = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  if (!/\.pdf$/i.test(arquivo)) return null;
  let n = limpo(arquivo.replace(/\.pdf$/i, ''));
  // 'El_intruso_profesor': tira o título do livro da frente
  if (n.startsWith(limpo(titulo) + ' ')) n = n.slice(limpo(titulo).length + 1);
  if (n.includes('sara vai ao japao') && !limpo(titulo).includes('japao')) return null;
  if (/\bextra\b/.test(n)) return 'extra';
  if (/gabarito|solucionario|answer key|corriges?\b|losung|antwortschlussel/.test(n)) return 'gabarito';
  if (/orientac|guidelines|orientations? pedagogiques?|(padagogische|didaktische)\w* (hinweise|leitlinien|orientierung)/.test(n)) return 'orientacoes';
  if (/(caderno|cuaderno)( (do|del|de))?( la| el)? (professor|profesor|docente)/.test(n)) return 'professor';
  if (/(caderno|cuaderno).*(atividade|actividad|estudante|estudiante|aluno|alumno)/.test(n)) return 'atividades';
  if (/^\d* ?(professor|profesor|docente)\b/.test(n)) return 'professor';
  // Inglês, francês e alemão. O do professor vem antes: "Arbeitsheft für Lehrer" é do professor
  if (/teacher|professeur|enseignant|lehrer|lehrkra/.test(n)) return 'professor';
  if (/student|activity book|\beleve|cahier d activites|schuler|arbeitsheft|aktivitat|ubungsheft/.test(n)) return 'atividades';
  if (/^\d* ?(estudante|estudiante|aluno|alumno|atividades?|actividad(es)?)\b/.test(n)) return 'atividades';
  return null;
}
