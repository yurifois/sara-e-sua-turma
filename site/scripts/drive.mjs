// Lê a pasta compartilhada do Drive na montagem do site e aplica o que mudou por cima de conteudo/.
//
// conteudo/drive-indice.json é a foto do Drive no dia em que as imagens foram tratadas e gravadas no
// projeto. Aqui só é baixado o que é novo ou mudou depois dela. O que saiu do Drive sai do site.
//
//   Personagens/<Nome>.jpg                      personagem novo ou imagem nova (fundo branco é recortado)
//   Capas dos livros em <língua>/<Título>.jpg   livro novo ou capa nova
//   Cadernos pedagógicos em <língua>/<Título>/  kit do professor (a lista e a 1ª página de cada PDF; os PDFs ficam no Drive)
//   Materiais infantis para imprimir/*.pdf      página Para imprimir (capa: nome parecido em Capas materiais infantis; sem capa, a 1ª página)
//   Parceiros/<Nome>.png                        logo em Nossos parceiros
//   Press kit/*                                 arquivos para a imprensa
//   Autora/*.jpg                                foto da Gisele
//   Textos do site/<Documento>                  Personagens, Livros, Projetos, Autora, Coleção (Word ou Google Docs)
//                                               Livros também pode ser planilha: título, texto, idade (língua no nome do arquivo)
//                                               Personagens, Livros/Catálogo e Autora valem mesmo soltos fora da pasta
//
// Falha de rede ou de acesso para a montagem: o site que já está no ar continua como estava.
// Um arquivo estranho só gera aviso.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import sharp from "sharp";
import { paragrafos, blocos, linhas } from "./docx.mjs";
import { recortar } from "./recorte.mjs";

export const chave = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const semExt = (n) => n.replace(/\.[a-z0-9]{2,5}$/i, "").trim();
const ehImagem = (a) => /^image\/(jpeg|png|webp)$/.test(a.tipo);
const LINGUAS = { "português": "pt", espanhol: "es", "inglês": "en", "francês": "fr", "alemão": "de" };
const palavras = (s) => new Set(chave(s).split("-").filter((p) => p.length > 2));
/** O item de título igual ou, na falta, o mais parecido ("Refúgio" = "O refúgio"). */
export function parecido(lista, titulo, de) {
  const igual = lista.find((x) => chave(de(x)) === chave(titulo));
  if (igual) return igual;
  const a = palavras(titulo);
  let melhor, nota = 0;
  for (const x of lista) {
    const b = palavras(de(x)), n = [...a].filter((p) => b.has(p)).length / new Set([...a, ...b]).size;
    if (n > nota) { nota = n; melhor = x; }
  }
  return nota >= 0.6 ? melhor : undefined;
}
/** Nome de material sem o que não é título: "Capa ", "Sara_", " - Sara e sua Turma", "(1)". */
const limpo = (n) => semExt(n).replace(/^capa[ _-]+/i, "").replace(/^sara[ _]e[ _]sua[ _]turma[ _-]+/i, "").replace(/^Sara_(?=[A-ZÀ-Ú])/, "")
  .replace(/\s*\(\d+\)$/, "").replace(/[ _-]+sara[ _]e[ _]sua[ _]turma$/i, "").replace(/[_\s-]+/g, " ").trim();
const PASTAS_VITAIS = ["Personagens", "Capas dos livros em português", "Cadernos pedagógicos em português", "Cadernos pedagógicos em espanhol"];
const MAX_IMAGEM = 25e6, MAX_PDF = 30e6;

const csv = (linhas) => {
  const cols = [...new Set(linhas.flatMap((l) => Object.keys(l)))];
  const c = (v) => (/[",\n\r]/.test(v ?? "") ? `"${v.replace(/"/g, '""')}"` : v ?? "");
  return [cols.join(","), ...linhas.map((l) => cols.map((k) => c(l[k])).join(","))].join("\n") + "\n";
};

export async function aplicarDrive({ url, segredo, gancho, dados, imagens, publicos, lerCsv, cache }) {
  async function pedir(corpo) {
    for (let i = 1; ; i++) {
      try {
        const r = await fetch(url, { method: "POST", body: JSON.stringify({ ...corpo, segredo }), signal: AbortSignal.timeout(120000) });
        const j = await r.json();
        if (!j.ok) throw new Error(j.erro);
        return j;
      } catch (e) {
        if (i >= 3) throw new Error(`Drive não respondeu (${corpo.acao}): ${e.message}`);
        await new Promise((ok) => setTimeout(ok, 1500 * i));
      }
    }
  }
  // O que já foi baixado numa publicação anterior fica guardado (a Vercel conserva node_modules/.cache)
  const usados = new Set();
  const guardado = (a, sufixo) => { const n = createHash("sha1").update(`${a.id}|${a.md5 || a.mod}`).digest("hex") + sufixo; usados.add(n); return cache && join(cache, n); };
  if (cache) mkdirSync(cache, { recursive: true });
  const baixar = async (a) => {
    const g = guardado(a, "");
    if (g && existsSync(g)) return readFileSync(g);
    const b = Buffer.from((await pedir({ acao: "arquivo", id: a.id })).dados, "base64");
    if (g) writeFileSync(g, b);
    return b;
  };
  /** Primeira página de cada PDF, em imagem. Sem ela o site mostra a capa do livro, então falha aqui só avisa. */
  const primeirasPaginas = async (lista) => {
    const r = new Map(), faltam = [];
    for (const a of lista) { const g = guardado(a, "-p1"); if (g && existsSync(g)) r.set(a.id, readFileSync(g)); else faltam.push(a); }
    const lotes = []; for (let i = 0; i < faltam.length; i += 40) lotes.push(faltam.slice(i, i + 40));
    const um = async () => {
      for (let l; (l = lotes.shift()); ) {
        try {
          const { imagens: m } = await pedir({ acao: "miniaturas", ids: l.map((a) => a.id) });
          for (const a of l) if (m[a.id]) { const b = Buffer.from(m[a.id], "base64"), g = guardado(a, "-p1"); r.set(a.id, b); if (g) writeFileSync(g, b); }
        } catch (e) { avisos.push(`primeiras páginas: ${e.message}`); }
      }
    };
    await Promise.all([um(), um(), um()]);
    return r;
  };
  const ler = (f) => JSON.parse(readFileSync(join(dados, f), "utf8"));
  const gravar = (f, v) => writeFileSync(join(dados, f), JSON.stringify(v, null, 1));
  const avisos = [], feitos = [];
  /** Um arquivo com defeito não derruba o site: avisa e segue. */
  const tentar = async (a, fazer) => {
    let b;
    if (a.tam > (a.tipo === "application/pdf" ? MAX_PDF : MAX_IMAGEM)) { avisos.push(`${a.cam}/${a.n}: grande demais`); return false; }
    b = await baixar(a);
    try { await fazer(b); feitos.push(`${a.cam}/${a.n}`); return true; } catch (e) { avisos.push(`${a.cam}/${a.n}: ${e.message}`); return false; }
  };
  const emWebp = (b, pasta, nome) => {
    mkdirSync(join(imagens, pasta), { recursive: true });
    return sharp(b).rotate().resize({ width: 900, height: 1200, fit: "inside", withoutEnlargement: true }).webp({ quality: 84 }).toFile(join(imagens, pasta, nome));
  };

  const foto = ler("drive-indice.json");
  const { arquivos: todos } = await pedir({ acao: "indice", gancho });
  // O mesmo PDF nas duas pastas do Drive (a da equipe e a do site) aparece uma vez só
  const jaVi = new Set(), arquivos = todos.filter((a) => a.tipo !== "application/pdf" || (!jaVi.has(`${a.cam}/${a.n}`) && jaVi.add(`${a.cam}/${a.n}`)));
  if (arquivos.length < foto.arquivos.length * 0.6) {
    throw new Error(`O Drive mostrou só ${arquivos.length} arquivos (eram ${foto.arquivos.length}). Pasta movida ou sem acesso? Não vou esvaziar o site.`);
  }
  // Pasta grande renomeada ou apagada sem querer: para aqui, e o site no ar continua completo
  for (const p of PASTAS_VITAIS) {
    if (foto.arquivos.some(([c]) => c.normalize("NFC").split("/")[0] === p) && !arquivos.some((a) => a.cam.split("/")[0] === p)) {
      throw new Error(`Não achei a pasta "${p}" no Drive. Mudaram o nome dela? Não vou tirar esse conteúdo do site.`);
    }
  }
  const antigos = new Set(foto.arquivos.map(([c, n]) => `${c}/${n}`.normalize("NFC")));
  const mudou = (a) => !antigos.has(`${a.cam}/${a.n}`) || Date.parse(a.mod) > Date.parse(foto.lidoEm);
  const em = (cam) => arquivos.filter((a) => a.cam === cam);

  /* Kits: cada PDF leva a imagem da própria primeira página, sem depender do nome das capas */
  const ehPdf = (a) => a.tipo === "application/pdf";
  const doKit = arquivos.filter((a) => /^Cadernos pedagógicos .+\//.test(a.cam) && ehPdf(a));
  const paraImprimir = em("Materiais infantis para imprimir").filter(ehPdf);
  const paginas = await primeirasPaginas([...doKit, ...paraImprimir]);
  const imagemDe = new Map();
  mkdirSync(join(imagens, "cadernos"), { recursive: true });
  for (const a of doKit) {
    if (!paginas.has(a.id)) continue;
    const arq = createHash("sha1").update(a.id).digest("hex").slice(0, 14) + ".webp";
    try { await sharp(paginas.get(a.id)).webp({ quality: 80 }).toFile(join(imagens, "cadernos", arq)); imagemDe.set(a.id, arq); } catch (e) { avisos.push(`${a.cam}/${a.n}: primeira página: ${e.message}`); }
  }
  const semPagina = doKit.filter((a) => !imagemDe.has(a.id)).length;
  if (semPagina) avisos.push(`${semPagina} PDFs dos kits ainda sem imagem da primeira página (aparece a capa do livro)`);
  for (const a of arquivos.filter((x) => /^Cadernos pedagógicos /.test(x.cam) && !ehPdf(x))) avisos.push(`${a.cam}/${a.n}: não é PDF, não entra no kit`);
  gravar("drive-indice.json", { lidoEm: foto.lidoEm, arquivos: arquivos.map((a) => (imagemDe.has(a.id) ? [a.cam, a.n, imagemDe.get(a.id)] : [a.cam, a.n])) });

  /* Personagens */
  const pers = lerCsv(readFileSync(join(dados, "personagens.csv"), "utf8"));
  // "Irmã do Paulinho (Ana Carolina)" é a Ana Carolina
  const nomeDe = (a) => semExt(a.n).match(/\(([^)\d]{2,})\)\s*$/)?.[1] ?? semExt(a.n).replace(/\s*\(\d+\)$/, "");
  const fotos = em("Personagens").filter(ehImagem);
  if (fotos.length) {
    const noDrive = new Set(fotos.map((a) => chave(nomeDe(a))));
    const eram = new Set(foto.arquivos.filter(([c]) => c === "Personagens").map(([, n]) => chave(nomeDe({ n: n.normalize("NFC") }))));
    for (const p of pers) if (eram.has(chave(p.nome)) && !noDrive.has(chave(p.nome))) p.publicado = "não";
    for (const a of fotos.filter(mudou)) {
      const nome = nomeDe(a), k = chave(nome);
      let p = pers.find((x) => chave(x.nome) === k);
      const id = p?.id || k, arq = `${id}.webp`;
      if (!(await tentar(a, (b) => recortar(b, join(imagens, "personagens", arq))))) continue;
      if (!p) pers.push((p = { id, nome, historia: "", ordem: "80" }));
      p.arquivo_imagem = arq; p.publicado = "sim";
    }
  }

  /* Livros e traduções */
  const livros = lerCsv(readFileSync(join(dados, "livros.csv"), "utf8"));
  const loja = ler("loja-umlivro.json");
  const ptLoja = loja.filter((p) => p.idioma.startsWith("Portugu"));
  const traducoes = [];
  for (const [nomeLingua, lingua] of Object.entries(LINGUAS)) {
    const pasta = `Capas dos livros em ${nomeLingua}`;
    for (const a of em(pasta).filter((x) => ehImagem(x) && mudou(x))) {
      const titulo = semExt(a.n), id = chave(titulo);
      if (lingua !== "pt") {
        const arq = `${lingua}-${id}.webp`;
        if (await tentar(a, (b) => emWebp(b, "capas", arq))) traducoes.push({ titulo, arquivo: arq, lingua });
        continue;
      }
      let r = livros.find((l) => chave(l.titulo) === id);
      const daLoja = ptLoja.find((p) => chave(p.nome) === id);
      const arq = `${r?.id || daLoja?.id || id}.webp`;
      if (!(await tentar(a, (b) => emWebp(b, "capas", arq)))) continue;
      if (!r) livros.push((r = { id: daLoja?.id || id, titulo: daLoja?.nome || titulo, resumo: "", ordem: "300" }));
      r.arquivo_capa = arq; r.capa_drive = "sim"; r.publicado = "sim";
    }
  }
  const capasPt = em("Capas dos livros em português").filter(ehImagem);
  if (capasPt.length) {
    const ha = new Set(capasPt.map((a) => chave(semExt(a.n))));
    const eram = new Set(foto.arquivos.filter(([c]) => c.normalize("NFC") === "Capas dos livros em português").map(([, n]) => chave(semExt(n))));
    for (const l of livros) if (eram.has(chave(l.titulo)) && !ha.has(chave(l.titulo))) l.publicado = "não";
  }
  gravar("traducoes.json", traducoes);

  /* Para imprimir */
  const pdfs = paraImprimir;
  if (pdfs.length) {
    const lista = ler("imprimir.json").filter((m) => pdfs.some((a) => a.n === m.drive));
    const capas = em("Capas materiais infantis").filter(ehImagem);
    for (const a of pdfs.filter(mudou)) {
      let m = lista.find((x) => x.drive === a.n);
      // "Capa Um dia na escola" é a capa de "Sara_Um_dia_na_escola.pdf"
      const c = parecido(capas, limpo(a.n), (x) => limpo(x.n));
      const igual = c && chave(limpo(c.n)) === chave(limpo(a.n));
      const titulo = limpo(igual ? c.n : a.n), arq = m?.arquivo || `${chave(titulo)}.pdf`;
      if (!(await tentar(a, (b) => {
        if (b.subarray(0, 5).toString() !== "%PDF-") throw new Error("não é um PDF");
        mkdirSync(join(publicos, "imprimir"), { recursive: true }); writeFileSync(join(publicos, "imprimir", arq), b);
      }))) continue;
      if (!m) lista.push((m = { titulo, tipo: "Para imprimir", arquivo: arq, capa: "", drive: a.n }));
      const capa = `${chave(titulo)}.webp`;
      if (c && (await tentar(c, (b) => emWebp(b, "imprimir", capa)))) m.capa = capa;
      else if (!m.capa && paginas.has(a.id)) { await emWebp(paginas.get(a.id), "imprimir", capa); m.capa = capa; }
      if (!m.capa) avisos.push(`${a.cam}/${a.n}: sem capa`);
    }
    gravar("imprimir.json", lista);
  }

  /* Parceiros, press kit e foto da autora */
  const parceiros = ler("parceiros.json");
  for (const a of em("Parceiros").filter(ehImagem)) {
    const nome = semExt(a.n), arq = `${chave(nome)}.webp`;
    mkdirSync(join(imagens, "parceiros"), { recursive: true });
    if (!(await tentar(a, (b) => sharp(b).resize({ width: 480, height: 200, fit: "inside", withoutEnlargement: true }).webp({ quality: 90 }).toFile(join(imagens, "parceiros", arq))))) continue;
    const p = parceiros.find((x) => chave(x.nome) === chave(nome));
    if (p) p.logo = arq; else parceiros.push({ nome, logo: arq });
  }
  gravar("parceiros.json", parceiros);

  const press = [];
  for (const a of arquivos.filter((x) => /^press ?kit$/i.test(x.cam))) {
    const ext = extname(a.n).toLowerCase();
    // Só tipos que o navegador baixa sem executar nada no endereço do site
    if (![".pdf", ".zip", ".jpg", ".jpeg", ".png", ".webp", ".docx", ".txt"].includes(ext)) { avisos.push(`${a.cam}/${a.n}: tipo não aceito no press kit`); continue; }
    const arq = chave(semExt(a.n)) + ext;
    if (await tentar(a, (b) => { mkdirSync(join(publicos, "presskit"), { recursive: true }); writeFileSync(join(publicos, "presskit", arq), b); })) press.push({ titulo: semExt(a.n).replace(/_+/g, " "), arquivo: arq });
  }
  gravar("presskit.json", press);

  const gisele = em("Autora").find(ehImagem);
  if (gisele) await tentar(gisele, (b) => emWebp(b, "autora", "gisele.webp"));

  /* Textos */
  const textos = ler("textos.json"), resumos = ler("resumos-traducoes.json");
  // Textos já revisados e gravados em conteudo/: só voltam a ser lidos se a equipe mexer no arquivo
  const lidos = ler("textos-lidos.json");
  const soltos = em("").filter((a) => /personage|livro|catalogo|autora/.test(chave(semExt(a.n))));
  for (const a of [...soltos, ...em("Textos do site")]) {
    if (Date.parse(a.mod) <= Date.parse(lidos[a.n])) continue;
    if (/spreadsheetml|google-apps\.spreadsheet/.test(a.tipo) && /livro|catalogo/.test(chave(semExt(a.n)))) {
      await tentar(a, (b) => {
        const [cab, ...resto] = linhas(b), col = (re) => cab.findIndex((c) => re.test(chave(c)));
        const t = col(/titul|title|titre|titel/), x = col(/text|resum|present|descri|beschreib|summary/), i = col(/idade|edad|faixa|\bage|alter/);
        if (t < 0 || x < 0) throw new Error("a primeira linha precisa ter as colunas título e texto");
        const q = chave(a.n), lingua = /espan|spanish/.test(q) ? "es" : /ingl|english/.test(q) ? "en" : /franc|french/.test(q) ? "fr" : /alem|deutsch|german/.test(q) ? "de" : "pt";
        for (const l of resto.filter((r) => r[t] && r[x])) {
          const idade = i < 0 ? "" : l[i] || "";
          if (lingua !== "pt") {
            const r = resumos.find((y) => y.lingua === lingua && chave(y.titulo) === chave(l[t]));
            if (r) Object.assign(r, { titulo: l[t], resumo: l[x], idade }); else resumos.push({ lingua, titulo: l[t], resumo: l[x], idade });
            continue;
          }
          const p = parecido(ptLoja, l[t], (y) => y.nome);
          let r = p ? livros.find((y) => chave(y.titulo) === chave(p.nome)) : parecido(livros, l[t], (y) => y.titulo);
          if (!r && p) livros.push((r = { id: p.id, titulo: p.nome, resumo: "", ordem: "500", publicado: "sim" }));
          if (r) { r.resumo_drive = l[x]; r.faixa_etaria = idade; } else avisos.push(`${a.n}: não achei o livro "${l[t]}"`);
        }
      });
      continue;
    }
    if (!/wordprocessingml|google-apps\.document/.test(a.tipo)) { avisos.push(`${a.cam}/${a.n}: use Word (.docx) ou Google Docs`); continue; }
    await tentar(a, (b) => {
      const ps = paragrafos(b), qual = chave(semExt(a.n));
      if (/personage/.test(qual)) {
        for (const x of blocos(ps, pers.map((p) => p.nome), chave)) {
          const p = pers.find((q) => chave(q.nome) === chave(x.nome));
          if (p) p.historia = x.texto;
          // Guarda o texto: o personagem aparece quando a imagem dele chegar
          else { pers.push({ id: chave(x.nome), nome: x.nome, historia: x.texto, ordem: "80", publicado: "não" }); avisos.push(`${a.n}: "${x.nome}" ainda não tem imagem na pasta Personagens`); }
        }
      } else if (/livro/.test(qual)) {
        const nomes = [...livros.map((l) => l.titulo), ...ptLoja.map((p) => p.nome)];
        for (const x of blocos(ps, nomes, chave)) {
          let r = livros.find((l) => chave(l.titulo) === chave(x.nome));
          const p = ptLoja.find((q) => chave(q.nome) === chave(x.nome));
          if (!r && p) livros.push((r = { id: p.id, titulo: p.nome, resumo: "", ordem: "500", publicado: "sim" }));
          if (r) r.resumo_drive = x.texto; else avisos.push(`${a.n}: não achei o livro "${x.nome}"`);
        }
      } else if (/projeto/.test(qual)) {
        const lista = ler("projetos.json");
        for (const x of blocos(ps, lista.map((p) => p.titulo), chave)) {
          const p = lista.find((q) => chave(q.titulo) === chave(x.nome));
          if (p) p.texto = x.texto; else lista.push({ titulo: x.nome, texto: x.texto });
        }
        gravar("projetos.json", lista);
      } else if (/autora/.test(qual)) textos["autora-drive"] = ps.map((p) => (p.titulo ? "## " : "") + p.texto).join("\n");
      else if (/colecao/.test(qual)) textos.colecao = ps.map((p) => p.texto).join("\n");
      else throw new Error("nome de documento desconhecido (use Personagens, Livros, Projetos, Autora ou Coleção)");
    });
  }
  gravar("textos.json", textos);
  gravar("resumos-traducoes.json", resumos);
  writeFileSync(join(dados, "personagens.csv"), csv(pers));
  writeFileSync(join(dados, "livros.csv"), csv(livros));

  // Guarda só o que esta publicação usou
  if (cache) for (const f of readdirSync(cache)) if (!usados.has(f)) rmSync(join(cache, f), { force: true });

  console.log(`Drive: ${arquivos.length} arquivos na pasta, ${feitos.length} novos ou mudados`);
  feitos.forEach((f) => console.log("  +", f));
  avisos.forEach((f) => console.warn("  ! ", f));
  return { feitos, avisos };
}
