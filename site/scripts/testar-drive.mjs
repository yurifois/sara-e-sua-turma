// Testa a ligação com o Drive sem tocar no Google: roda o drive/Drive.gs de verdade sobre um Google simulado
// e aplica scripts/drive.mjs numa pasta temporária.   node scripts/testar-drive.mjs [pasta temporária]
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import sharp from "sharp";
import { classificar } from "../src/lib/tipos-pdf.mjs";
import { aplicarDrive } from "./drive.mjs";
import { paragrafos, blocos } from "./docx.mjs";

const aqui = dirname(fileURLToPath(import.meta.url)), projeto = join(aqui, "..", ".."), conteudo = join(projeto, "conteudo");
const tmp = process.argv[2] || join(aqui, "..", ".astro", "teste-drive");
rmSync(tmp, { recursive: true, force: true }); mkdirSync(join(tmp, "dados"), { recursive: true });

/* ---- um .docx mínimo (zip sem compressão) ---- */
const crc = (b) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
function docx(linhas) {
  if (linhas.planilha) return zip("xl/worksheets/sheet1.xml", `<x:worksheet><x:sheetData>${linhas.planilha.map((l, i) => `<x:row r="${i + 1}">${l.map((v, k) => `<x:c r="${"ABC"[k]}${i + 1}" t="str"><x:v>${v}</x:v></x:c>`).join("")}</x:row>`).join("")}</x:sheetData></x:worksheet>`);
  const p = linhas.map((l) => { const [t, est] = Array.isArray(l) ? l : [l]; return `<w:p>${est ? `<w:pPr><w:pStyle w:val="${est}"/></w:pPr>` : ""}<w:r><w:t xml:space="preserve">${t.replace(/&/g, "&amp;")}</w:t></w:r></w:p>`; }).join("");
  return zip("word/document.xml", `<?xml version="1.0"?><w:document xmlns:w="x"><w:body>${p}</w:body></w:document>`);
}
function zip(nome, conteudoXml) {
  const d = Buffer.from(conteudoXml), n = Buffer.from(nome);
  const l = Buffer.alloc(30); l.writeUInt32LE(0x04034b50); l.writeUInt32LE(crc(d), 14); l.writeUInt32LE(d.length, 18); l.writeUInt32LE(d.length, 22); l.writeUInt16LE(n.length, 26);
  const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50); c.writeUInt32LE(d.length, 20); c.writeUInt32LE(d.length, 24); c.writeUInt16LE(n.length, 28);
  const e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50); e.writeUInt16LE(1, 8); e.writeUInt16LE(1, 10); e.writeUInt32LE(46 + n.length, 12); e.writeUInt32LE(30 + n.length + d.length, 16);
  return Buffer.concat([l, n, d, c, n, e]);
}

/* ---- o Drive simulado: a foto atual + novidades ---- */
const foto = JSON.parse(readFileSync(join(conteudo, "drive-indice.json"), "utf8"));
const PASTA = "application/vnd.google-apps.folder", PDF = "application/pdf", DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const nos = new Map([["raiz", { id: "raiz", name: "raiz", mimeType: PASTA, parents: ["fora"] }], ["fora", { id: "fora", name: "x", mimeType: PASTA, parents: [] }]]);
nos.set("extra", { id: "extra", name: "extra", mimeType: PASTA, parents: ["fora"] });
const pastas = new Map([["", "raiz"]]);
// As pastas novas moram numa segunda raiz
for (const n of ["Parceiros", "Press kit", "Autora", "Textos do site", "Cadastros do site"]) { nos.set(`x-${n}`, { id: `x-${n}`, name: n, mimeType: PASTA, parents: ["extra"] }); pastas.set(n, `x-${n}`); }
const pasta = (cam) => {
  if (pastas.has(cam)) return pastas.get(cam);
  const i = cam.lastIndexOf("/"), pai = pasta(i < 0 ? "" : cam.slice(0, i)), id = `p${nos.size}`;
  nos.set(id, { id, name: cam.slice(i + 1), mimeType: PASTA, parents: [pai] }); pastas.set(cam, id); return id;
};
const por = (cam, name, mimeType, dados, mod = "2026-12-01T00:00:00Z", criado = mod) => {
  const id = `f${nos.size}`; nos.set(id, { id, name, mimeType, parents: [pasta(cam)], createdTime: criado, modifiedTime: mod, md5Checksum: dados ? createHash("md5").update(dados).digest("hex") : `m${id}`, size: String(dados?.length ?? 1000), dados }); return id;
};
const tipoDe = (n) => (/\.pdf$/i.test(n) ? PDF : /\.png$/i.test(n) ? "image/png" : /\.jpe?g$/i.test(n) ? "image/jpeg" : "application/octet-stream");
for (const [c, n] of foto.arquivos) if (n !== "Hirano.jpeg" && n.normalize("NFC") !== "Baú.jpeg") por(c.normalize("NFC"), n, tipoDe(n));

const HOJE = new Date(Date.parse(foto.lidoEm) + 864e5).toISOString();
const boneco = await sharp({ create: { width: 600, height: 900, channels: 3, background: "#fff" } })
  .composite([{ input: Buffer.from('<svg width="600" height="900"><ellipse cx="300" cy="840" rx="190" ry="22" fill="#d8d8d8"/><rect x="180" y="120" width="240" height="710" rx="90" fill="#c04020"/><rect x="230" y="350" width="140" height="160" fill="#fff"/></svg>') }]).jpeg().toBuffer();
por("Personagens", "Tio Novo.jpg", "image/jpeg", boneco, HOJE);
// Trocada hoje por uma foto antiga: a data do arquivo é velha, a do envio é nova
por("Personagens", "Baú.jpeg", "image/jpeg", boneco, "2025-01-01T00:00:00.000Z", HOJE);
por("Capas dos livros em português", "O livro que chegou hoje.jpg", "image/jpeg", boneco, HOJE);
por("Capas dos livros em português", "Estragado.jpg", "image/jpeg", Buffer.from("isto não é imagem"), HOJE);
por("Capas dos livros em francês", "Un nouveau livre.png", "image/png", await sharp(boneco).png().toBuffer(), HOJE);
const pdfNovo = Buffer.from("%PDF-1.4 kit novo");
por("Cadernos pedagógicos em português/O livro que chegou hoje", "Caderno_de_Atividades.pdf", PDF, pdfNovo, HOJE);
por("Materiais infantis para imprimir", "Caderno de desenhos.pdf", PDF, pdfNovo, HOJE);
por("Capas materiais infantis", "Caderno de desenhos.jpg", "image/jpeg", boneco, HOJE);
// Nomes reais de 24/12/2026: capa com "Capa" na frente, PDF com "Sara_"; e um PDF sem capa nenhuma
por("Materiais infantis para imprimir", "Sara_Brincando_no_condominio.pdf", PDF, pdfNovo, HOJE);
por("Capas materiais infantis", "Capa Brincando no Condomínio.jpg", "image/jpeg", boneco, HOJE);
por("Materiais infantis para imprimir", "Sara_Sem_capa.pdf", PDF, pdfNovo, HOJE);
por("Cadernos pedagógicos em alemão/Die zuflucht", "01_Leitfaden.pdf", PDF, pdfNovo, HOJE);
por("Cadernos pedagógicos em alemão/Die zuflucht", "02_Lehrerhandbuch_Cover(1).jpg", "image/jpeg", boneco, HOJE);
// 28/12/2026: a mesma pasta também na raiz do site, com um PDF que faltava e um repetido
nos.set("gemea", { id: "gemea", name: "Cadernos pedagógicos em alemão", mimeType: PASTA, parents: ["extra"] }); nos.set("gemea2", { id: "gemea2", name: "Die zuflucht", mimeType: PASTA, parents: ["gemea"] });
for (const n of ["01_Leitfaden.pdf", "03_Arbeitsheft.pdf"]) nos.get(por("Cadernos pedagógicos em alemão/Die zuflucht", n, PDF, pdfNovo, HOJE)).parents = ["gemea2"];
por("", "Catalogo_English.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", docx({ planilha: [["Book title", "Book description", "Recommended age"], ["The trap", "English text.", "8 to 12 years"]] }), HOJE);
por("", "Catalogo_Deutsch.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", docx({ planilha: [["Buchtitel", "Buchbeschreibung", "Empfohlenes Alter"], ["Die Zuflucht", "Deutscher Text.", "ab 7 Jahren"]] }), HOJE);
por("Parceiros", "Árvore.png", "image/png", await sharp(boneco).png().toBuffer(), HOJE);
por("Press kit", "Release da coleção.pdf", PDF, pdfNovo, HOJE);
por("Press kit", "pagina.html", "text/html", Buffer.from("<script>"), HOJE);
por("Textos do site", "Personagens.docx", DOCX, docx(["Descrições", "Baú", "Texto novo do Baú.", "Segunda linha.", "Lia: A vizinha & amiga.", "Nina: Nina ainda não tem imagem."]), HOJE);
por("Textos do site", "Livros.docx", DOCX, docx([["A cilada", "Heading1"], "Resumo novo.", "O livro que chegou hoje", "Resumo do livro novo."]), HOJE);
por("Textos do site", "Projetos.docx", DOCX, docx(["Viajando na Leitura: Japão", "Explicação.", ["Projeto inédito", "Ttulo1"], "Outra."]), HOJE);
por("Textos do site", "Autora.docx", DOCX, docx(["Texto novo da Gisele.", "Segundo parágrafo."]), HOJE);
const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
// Soltos na raiz: a planilha vale; a já revisada (textos-lidos.json) só volta se mudar
por("", "Catalogo_novo.xlsx", XLSX, docx({ planilha: [["Título do livro", "Texto de apresentação", "Idade recomendada"], ["Refúgio", "Texto &amp; planilha.", "7 a 11 anos"], ["Livro que não existe mesmo", "x", ""]] }), HOJE);
por("", "Catalogo_Espanol.xlsx", XLSX, docx({ planilha: [["Título del libro", "Texto de presentación", "Edad"], ["La trampa", "Nuevo.", "8 a 12 años"]] }), HOJE);
por("", "Catalogo_Sara_e_sua_turma.xlsx", XLSX, docx({ planilha: [["Título", "Texto"], ["A mentira", "NÃO PODE ENTRAR"]] }), "2026-12-23T17:10:07.962Z");
por("", "Guia do site.docx", DOCX, docx(["Baú", "NÃO PODE ENTRAR"]), HOJE);
por("Autora", "Gisele.jpg", "image/jpeg", boneco, HOJE);
const deFora = (nos.set("espiao", { id: "espiao", name: "Particular.pdf", mimeType: PDF, parents: ["fora"], size: "9", dados: pdfNovo }), "espiao");

/* ---- o Google simulado ---- */
const segredo = createHash("sha1").update(String(Math.random())).digest("hex"), GANCHO = "https://api.vercel.com/v1/integrations/deploy/prj_teste/abc";
const props = new Map([["RAIZ_ID", "raiz, extra"], ["PLANILHA_ID", "s"], ["SEGREDO_HASH", createHash("sha256").update(segredo).digest("hex")], ["EMAIL_CONTATO", "equipe@exemplo.test"]]);
const planilha = {}, emails = [], hooks = [], cache = new Map(); let consultas = 0, baixados = 0;
const aba = (n) => ({ setName(x) { this.n = x; return this; }, n, appendRow(l) { planilha[this.n].push(l); return this; } });
const google = {
  console: { error() {} }, Date, JSON, Map, Math, Number, String, Object, Error,
  PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props.get(k) ?? null, setProperty: (k, v) => props.set(k, v), deleteProperty: (k) => props.delete(k) }) },
  CacheService: { getScriptCache: () => ({ get: (k) => cache.get(k) ?? null, put: (k, v) => cache.set(k, v) }) },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  Utilities: {
    getUuid: randomUUID, base64Encode: (b) => Buffer.from(b).toString("base64"), base64EncodeWebSafe: (b) => Buffer.from(b).toString("base64").replace(/\+/g, "-").replace(/\//g, "_"),
    computeDigest: (_, t) => [...createHash("sha256").update(t).digest()].map((b) => (b > 127 ? b - 256 : b)), computeHmacSha256Signature: (t, k) => createHmac("sha256", k).update(t).digest(), DigestAlgorithm: {}, Charset: {},
  },
  ScriptApp: { getOAuthToken: () => "t", getProjectTriggers: () => [], deleteTrigger() {}, newTrigger: () => ({ timeBased() { return this; }, everyMinutes() { return this; }, atHour() { return this; }, everyDays() { return this; }, create() {} }) },
  SpreadsheetApp: { openById: () => ({ getSheetByName: (n) => (n in planilha ? aba(n) : null), insertSheet: (n) => { planilha[n] = []; return aba(n); } }) },
  MailApp: { sendEmail: (m) => emails.push(m) },
  ContentService: { MimeType: {}, createTextOutput: (t) => ({ t, setMimeType() { return this; } }) },
  UrlFetchApp: { fetchAll: (l) => (baixados += l.length, l).map(({ url }) => ({ getResponseCode: () => (/=w640$/.test(url) ? 200 : 500), getContent: () => boneco })), fetch: (u) => { if (u === GANCHO) { hooks.push(u); return { getResponseCode: () => 201 }; } baixados++; return { getContent: () => nos.get(u.match(/files\/([^/?]+)/)[1]).dados }; } },
  Drive: { Files: {
    list: ({ q, pageToken }) => {
      consultas++; const pais = [...q.matchAll(/'([^']+)' in parents/g)].map((m) => m[1]); assert.ok(pais.length <= 40);
      const todos = [...nos.values()].filter((f) => pais.includes(f.parents[0])), i = Number(pageToken || 0);
      return { files: todos.slice(i, i + 100).map((f) => (f.mimeType === PDF ? { ...f, thumbnailLink: `https://lh3.googleusercontent.com/d/${f.id}=s220` } : f)), nextPageToken: i + 100 < todos.length ? String(i + 100) : undefined };
    },
    get: (id) => nos.get(id),
  } },
};
vm.createContext(google); vm.runInContext(readFileSync(join(projeto, "drive", "Drive.gs"), "utf8"), google);
const chamar = (d) => JSON.parse(google.doPost({ postData: { contents: JSON.stringify(d) } }).t);

/* ---- instalação e vigia ---- */
google.instalar(); assert.throws(() => google.publicar(), /endereço de publicação/);
chamar({ acao: "indice", segredo: "errado", gancho: GANCHO }); chamar({ acao: "indice", segredo, gancho: "https://outro.test/deploy" }); assert.equal(props.has("DEPLOY_HOOK"), false);
assert.equal(chamar({ acao: "indice", segredo, gancho: GANCHO }).ok, true); assert.equal(props.get("DEPLOY_HOOK"), GANCHO);
google.vigiar(); assert.equal(hooks.length, 0, "nada mudou: não publica");
const cadastros = por("Cadastros do site", "Cadastros", "application/vnd.google-apps.spreadsheet", null, HOJE); google.vigiar(); google.vigiar(); assert.equal(hooks.length, 0, "cadastro novo não publica");
assert.match(chamar({ acao: "arquivo", segredo, id: cadastros }).erro, /fora da pasta/);
por("Personagens", "Mais Um.jpg", "image/jpeg", boneco, HOJE);
google.vigiar(); assert.equal(hooks.length, 0, "acabou de mudar: espera"); google.vigiar(); assert.equal(hooks.length, 1, "parou de mudar: publica"); google.vigiar(); assert.equal(hooks.length, 1);
const guiaSolto = [...nos.values()].find((f) => f.name === "Guia do site.docx"); guiaSolto.md5Checksum = "outro"; google.vigiar(); google.vigiar(); assert.equal(hooks.length, 1, "guia solto não publica");
const catSolto = [...nos.values()].find((f) => f.name === "Catalogo_novo.xlsx"); catSolto.md5Checksum = "outro"; google.vigiar(); google.vigiar(); assert.equal(hooks.length, 2, "planilha solta publica");

/* ---- acesso ---- */
assert.equal(chamar({ acao: "indice" }).ok, false); assert.equal(chamar({ acao: "indice", segredo: "x".repeat(segredo.length) }).ok, false);
assert.match(chamar({ acao: "arquivo", segredo, id: deFora }).erro, /fora da pasta/);
assert.equal(chamar({ acao: "constructor" }).ok, false); assert.equal(google.doPost({}).t.includes('"ok":false'), true);
const pedido = { lingua: "pt", titulo: "O livro que chegou hoje", tipo: "atividades" };
assert.equal(chamar({ acao: "baixar", ...pedido }).codigo, "passe"); assert.equal(chamar({ acao: "baixar", passe: `a.${Date.now() + 1e9}.b`, ...pedido }).codigo, "passe");
const prof = { nome: "=HYPERLINK(1)", email: "prof@escola.test", escola: "Escola", telefone: "+55 (81) 99999-0000", material: "A cilada: Gabarito", aceite: "sim" };
assert.match(chamar({ acao: "cadastro", ...prof, telefone: "123" }).erro, /telefone/);
assert.match(chamar({ acao: "cadastro", ...prof, aceite: "" }).erro, /concorda/); assert.match(chamar({ acao: "cadastro", ...prof, email: "a@b" }).erro, /e-mail/); assert.equal(chamar({ acao: "cadastro", ...prof, site: "x" }).ok, false);
const { passe } = chamar({ acao: "cadastro", ...prof });
assert.equal(planilha.Professores.at(-1)[1], "'=HYPERLINK(1)"); assert.deepEqual([...planilha.Professores.at(-1)].slice(2), ["'+55 (81) 99999-0000", "Escola", "prof@escola.test", "A cilada: Gabarito", "sim", "não"]); assert.equal(chamar({ acao: "cadastro", ...prof, email: "" }).ok, true);
assert.equal(Buffer.from(chamar({ acao: "baixar", passe, ...pedido }).pdf, "base64").toString(), String(pdfNovo));
assert.equal(chamar({ acao: "baixar", passe, ...pedido, tipo: "gabarito" }).ok, false); assert.equal(chamar({ acao: "baixar", passe, ...pedido, titulo: "../Personagens" }).ok, false);
const peloNome = (pasta, arquivo) => chamar({ acao: "baixar", passe, pasta, arquivo });
assert.equal(Buffer.from(peloNome("Cadernos pedagógicos em alemão/Die zuflucht", "01_Leitfaden.pdf").pdf, "base64").toString(), String(pdfNovo), "nome fora do padrão baixa");
assert.equal(peloNome("Press kit", "Release da coleção.pdf").ok, false); assert.equal(peloNome("Cadernos pedagógicos em alemão/Die zuflucht", "02_Lehrerhandbuch_Cover(1).jpg").ok, false);
assert.equal(chamar({ acao: "miniaturas", segredo: "errado", ids: ["f1"] }).ok, false);
assert.deepEqual(chamar({ acao: "miniaturas", segredo, ids: [deFora] }).imagens, {}, "nada de fora da pasta");
let r; for (let i = 0; i < 61; i++) r = chamar({ acao: "baixar", passe, ...pedido }); assert.match(r.erro, /Muitos/);
const escola = { acao: "escola", nome: "Ana", escola: "E.M.\r\nBcc: x@y.z", email: "ana@escola.test", cidade: "Natal", uf: "RN", aceite: "sim", projeto: "Levar", mensagem: "Oi" };
assert.equal(chamar(escola).ok, true); assert.equal(emails.length, 1); assert.ok(!/[\r\n]/.test(emails[0].subject)); assert.equal(emails[0].to, "equipe@exemplo.test"); assert.equal(planilha.Escolas.length, 2);
assert.match(chamar({ ...escola, email: "a@b.com,c@d.com" }).erro, /e-mail/);

/* ---- o tipo de cada PDF, pelo nome ---- */
let pares = 0;
for (const [c, n] of foto.arquivos) if (/^Cadernos/.test(c) && /pdf$/i.test(n)) { assert.notEqual(classificar(c.split("/")[1], n), "outro", n); pares++; }
for (const [t, n, tipo] of [
  ["Sara's family", "Sara_s_Family_Students_Activity_Book.pdf", "atividades"], ["The trap", "The_Trap_Teachers_Workbook.pdf", "professor"], ["The trap", "The_Trap_Teaching_Guidelines.pdf", "orientacoes"],
  ["The girl who liked to know", "The_Girl_Who_Liked_to_Know_Pedagogical_Guidelines.pdf", "orientacoes"], ["The trap", "The_Trap_Annotated_Answer_Key.pdf", "gabarito"],
  ["Le refuge", "Le_Refuge_Cahier_d_activites_de_l_eleve.pdf", "atividades"], ["Le refuge", "Le_Refuge_Cahier_de_l_enseignant.pdf", "professor"], ["Le refuge", "Le_Refuge_Orientations_pédagogiques.pdf", "orientacoes"], ["Le refuge", "Le_Refuge_Corrigé_commenté.pdf", "gabarito"],
  ["Die Zuflucht", "Die_Zuflucht_Arbeitsheft_für_Schüler.pdf", "atividades"], ["Die Zuflucht", "Die_Zuflucht_Lehrerheft.pdf", "professor"], ["Die Zuflucht", "Die_Zuflucht_Pädagogische_Hinweise.pdf", "orientacoes"], ["Die Zuflucht", "Die_Zuflucht_Kommentierte_Lösungen.pdf", "gabarito"],
  // Nomes reais que ficaram de fora em 23/12/2026
  ["Sara goes to Japan", "Japan_answers.pdf", "gabarito"], ["Sara goes to Japan", "Japan_student.pdf", "atividades"], ["Sara goes to Japan", "Japan_guidelines.pdf", "orientacoes"], ["The Nerds", "The_Nerds_Activities.pdf", "atividades"], ["Grandma Zoé", "Teacher_Guide.pdf", "professor"],
  ["Le refuge", "Refuge_Orientations.pdf", "orientacoes"], ["Le refuge", "Refuge_Activites.pdf", "atividades"], ["Le refuge", "Refuge_Corrige.pdf", "gabarito"], ["Le chaton de Sara", "01_guide_pedagogique.pdf", "orientacoes"], ["Le chaton de Sara", "03_cahier_eleve.pdf", "atividades"],
  ["Saras käetzchen", "Saras_Kaetzchen_Leitfaden.pdf", "orientacoes"], ["Saras käetzchen", "Saras_Kaetzchen_Handbuch.pdf", "professor"], ["Saras käetzchen", "Saras_Kaetzchen_Loesungen.pdf", "gabarito"], ["Saras käetzchen", "Saras_Kaetzchen_Arbeitsheft.pdf", "atividades"],
  // Nomes de 28/12/2026
  ["Die Zuflucht", "02_Lehrerhandbuch.pdf", "professor"], ["Die Zuflucht", "03_Arbeitsheft.pdf", "atividades"], ["Die Zuflucht", "04_Loesungen.pdf", "gabarito"], ["Sara goes to the beach", "04_Annotated_Answer_Key.pdf", "gabarito"],
  ["The trap", "Bonus.pdf", "outro"],
]) { assert.equal(classificar(t, n), tipo, n); pares++; }
assert.equal(classificar("A decisão de Ágatha", "03_Caderno_do_Estudante_Sara_vai_ao_Japao.pdf"), null);

/* ---- montagem ---- */
const dados = join(tmp, "dados"), imagens = join(tmp, "img"), publicos = join(tmp, "pub");
for (const f of ["livros.csv", "personagens.csv", "textos.json", "loja-umlivro.json", "projetos.json", "parceiros.json", "imprimir.json", "drive-indice.json", "resumos-traducoes.json", "textos-lidos.json"]) cpSync(join(conteudo, f), join(dados, f));
mkdirSync(join(imagens, "personagens"), { recursive: true });
const servidor = createServer((q, s) => { let b = ""; s.setHeader("access-control-allow-origin", "*"); q.on("data", (c) => (b += c)).on("end", () => s.end(google.doPost({ postData: { contents: b } }).t)); });
await new Promise((ok) => servidor.listen(Number(process.env.PORTA || 0), "127.0.0.1", ok));
const fonte = readFileSync(join(aqui, "sync-conteudo.mjs"), "utf8"), ini = fonte.indexOf("function lerCsv"), lerCsv = new Function(fonte.slice(ini, fonte.indexOf("\nasync function baixar")) + ";return lerCsv")();
const op = { url: `http://127.0.0.1:${servidor.address().port}`, segredo, dados, imagens, publicos, lerCsv, cache: join(tmp, "cache") };
const { feitos, avisos } = await aplicarDrive(op);
assert.ok(feitos.includes("Personagens/Baú.jpeg"), "foto antiga enviada hoje precisa entrar no lugar da outra");
const j = (f) => JSON.parse(readFileSync(join(dados, f), "utf8")), t = (f) => lerCsv(readFileSync(join(dados, f), "utf8"));
const pers = t("personagens.csv"), liv = t("livros.csv"), P = (id) => pers.find((p) => p.id === id);
assert.equal(P("tio-novo").publicado, "sim"); assert.equal(P("hirano").publicado, "não"); assert.equal(P("lia").historia, "A vizinha & amiga."); assert.equal(P("bau").historia, "Texto novo do Baú.\nSegunda linha.");
assert.equal(pers.filter((p) => p.publicado === "sim").length, 30 + 2 - 1);
const px = await sharp(join(imagens, "personagens", "tio-novo.webp")).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), alfa = (x, y) => px.data[(Math.round(y * (px.info.height - 1)) * px.info.width + Math.round(x * (px.info.width - 1))) * 4 + 3];
assert.equal(alfa(0, 0), 0, "fundo sai"); assert.equal(alfa(0.5, 0.4), 255, "roupa branca fica"); assert.ok(alfa(0.02, 0.97) < 30, "sombra sai");
const novo = liv.find((l) => l.id === "o-livro-que-chegou-hoje"); assert.equal(novo.resumo_drive, "Resumo do livro novo."); assert.ok(existsSync(join(imagens, "capas", novo.arquivo_capa)));
assert.equal(liv.find((l) => l.titulo.toLowerCase() === "a cilada").resumo_drive, "Resumo novo."); assert.ok(!liv.some((l) => l.titulo === "Estragado"));
assert.equal(liv.find((l) => l.titulo === "O refúgio").resumo_drive, "Texto & planilha."); assert.equal(liv.find((l) => l.titulo === "O refúgio").faixa_etaria, "7 a 11 anos");
assert.ok(liv.find((l) => l.titulo === "A mentira").resumo_drive.startsWith("Depois de um feriado")); assert.equal(j("resumos-traducoes.json").find((x) => x.titulo === "La trampa").resumo, "Nuevo."); assert.equal(j("resumos-traducoes.json").find((x) => x.lingua === "en").resumo, "English text."); assert.equal(j("resumos-traducoes.json").find((x) => x.lingua === "de").idade, "ab 7 Jahren");
assert.equal(P("nina").publicado, "não"); assert.equal(P("poliana").publicado, "não");
assert.equal(liv.filter((l) => l.publicado === "não").length, t("livros.csv").filter((l) => l.publicado === "não").length);
assert.deepEqual(j("traducoes.json"), [{ titulo: "Un nouveau livre", arquivo: "fr-un-nouveau-livre.webp", lingua: "fr" }]);
const imp = j("imprimir.json"), doPdf = (n) => imp.find((m) => m.drive === n);
assert.equal(doPdf("Caderno de desenhos.pdf").capa, "caderno-de-desenhos.webp"); assert.deepEqual([doPdf("Sara_Brincando_no_condominio.pdf").titulo, doPdf("Sara_Brincando_no_condominio.pdf").capa], ["Brincando no Condomínio", "brincando-no-condominio.webp"]);
assert.equal(doPdf("Sara_Sem_capa.pdf").capa, "sem-capa.webp"); assert.ok(imp.every((m) => m.capa), "todo material tem capa");
assert.deepEqual(j("drive-indice.json").arquivos.filter(([c]) => c.endsWith("Die zuflucht")).map(([, n]) => n).filter((n) => /pdf$/.test(n)).sort(), ["01_Leitfaden.pdf", "03_Arbeitsheft.pdf"], "pasta gêmea soma, sem repetir");
const kitDe = j("drive-indice.json").arquivos.find(([, n]) => n === "01_Leitfaden.pdf"); assert.ok(existsSync(join(imagens, "cadernos", kitDe[2])), "primeira página do PDF");
 assert.ok(existsSync(join(publicos, "imprimir", "caderno-de-desenhos.pdf")));
assert.equal(j("parceiros.json").length, 4); assert.equal(j("parceiros.json")[0].logo, "arvore.webp"); assert.deepEqual(j("presskit.json").map((p) => p.arquivo), ["release-da-colecao.pdf"]);
assert.equal(j("textos.json")["autora-drive"], "Texto novo da Gisele.\nSegundo parágrafo."); assert.ok(existsSync(join(imagens, "autora", "gisele.webp")));
assert.equal(j("projetos.json")[1].texto, "Explicação."); assert.equal(j("projetos.json")[3].titulo, "Projeto inédito");
assert.ok(j("drive-indice.json").arquivos.some(([c]) => c.endsWith("O livro que chegou hoje"))); assert.ok(!/"f\d+"/.test(JSON.stringify(j("drive-indice.json"))), "sem ids");
assert.equal(avisos.length, 5, avisos.join("\n"));
const antes = baixados; assert.ok(antes > 10); await aplicarDrive(op); assert.equal(baixados, antes, "a segunda publicação usa o que já baixou");
// --servir: deixa o Google simulado no ar para montar o site contra ele
if (process.argv.includes("--servir")) { console.log(`SERVINDO ${op.url} ${segredo}`); await new Promise(() => {}); }
// Pasta importante com o nome mudado: para, e o site continua como estava
const cad = nos.get(pasta("Cadernos pedagógicos em português")), nomeCerto = cad.name;
cad.name = "Cadernos novos"; await assert.rejects(aplicarDrive(op), /Mudaram o nome/); cad.name = nomeCerto;
// Drive vazio ou sem acesso: para, não esvazia o site
for (const [id, n] of nos) if (n.dados === undefined && n.mimeType !== PASTA) nos.delete(id);
await assert.rejects(aplicarDrive(op), /Não vou esvaziar/);
await assert.rejects(aplicarDrive({ ...op, segredo: "errado" }), /Acesso negado/);
servidor.close();
void blocos; void paragrafos;
console.log(`ok: ${feitos.length} arquivos aplicados, ${pares} nomes conferidos, ${consultas} consultas ao Drive`);
