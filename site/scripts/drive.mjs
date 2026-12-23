// Lê a pasta compartilhada do Drive na montagem do site e aplica o que mudou por cima de conteudo/.
//
// conteudo/drive-indice.json é a foto do Drive no dia em que as imagens foram tratadas e gravadas no
// projeto. Aqui só é baixado o que é novo ou mudou depois dela. O que saiu do Drive sai do site.
//
//   Personagens/<Nome>.jpg                      personagem novo ou imagem nova (fundo branco é recortado)
//   Capas dos livros em <língua>/<Título>.jpg   livro novo ou capa nova
//   Cadernos pedagógicos em <língua>/<Título>/  kit do professor (só a lista; os PDFs ficam no Drive)
//   Materiais infantis para imprimir/*.pdf      página Para imprimir (capa: mesmo nome em Capas materiais infantis)
//   Parceiros/<Nome>.png                        logo em Nossos parceiros
//   Press kit/*                                 arquivos para a imprensa
//   Autora/*.jpg                                foto da Gisele
//   Textos do site/<Documento>                  Personagens, Livros, Projetos, Autora, Coleção (Word ou Google Docs)
//
// Falha de rede ou de acesso para a montagem: o site que já está no ar continua como estava.
// Um arquivo estranho só gera aviso.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import sharp from "sharp";
import { paragrafos, blocos } from "./docx.mjs";
import { recortar } from "./recorte.mjs";

export const chave = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const semExt = (n) => n.replace(/\.[a-z0-9]{2,5}$/i, "").trim();
const ehImagem = (a) => /^image\/(jpeg|png|webp)$/.test(a.tipo);
const LINGUAS = { "português": "pt", espanhol: "es", "inglês": "en", "francês": "fr", "alemão": "de" };
const PASTAS_VITAIS = ["Personagens", "Capas dos livros em português", "Cadernos pedagógicos em português", "Cadernos pedagógicos em espanhol"];
const MAX_IMAGEM = 25e6, MAX_PDF = 30e6;

const csv = (linhas) => {
  const cols = [...new Set(linhas.flatMap((l) => Object.keys(l)))];
  const c = (v) => (/[",\n\r]/.test(v ?? "") ? `"${v.replace(/"/g, '""')}"` : v ?? "");
  return [cols.join(","), ...linhas.map((l) => cols.map((k) => c(l[k])).join(","))].join("\n") + "\n";
};

export async function aplicarDrive({ url, segredo, gancho, dados, imagens, publicos, lerCsv }) {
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
  const baixar = async (a) => Buffer.from((await pedir({ acao: "arquivo", id: a.id })).dados, "base64");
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
  const { arquivos } = await pedir({ acao: "indice", gancho });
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
  gravar("drive-indice.json", { lidoEm: foto.lidoEm, arquivos: arquivos.map((a) => [a.cam, a.n]) });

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
  const pdfs = em("Materiais infantis para imprimir").filter((a) => a.tipo === "application/pdf");
  if (pdfs.length) {
    const lista = ler("imprimir.json").filter((m) => pdfs.some((a) => a.n === m.drive));
    const capas = em("Capas materiais infantis").filter(ehImagem);
    for (const a of pdfs.filter(mudou)) {
      let m = lista.find((x) => x.drive === a.n);
      const titulo = semExt(a.n).replace(/[_-]+/g, " ").trim(), arq = m?.arquivo || `${chave(titulo)}.pdf`;
      if (!(await tentar(a, (b) => {
        if (b.subarray(0, 5).toString() !== "%PDF-") throw new Error("não é um PDF");
        mkdirSync(join(publicos, "imprimir"), { recursive: true }); writeFileSync(join(publicos, "imprimir", arq), b);
      }))) continue;
      if (!m) lista.push((m = { titulo, tipo: "Para imprimir", arquivo: arq, capa: "", drive: a.n }));
      const c = capas.find((x) => chave(semExt(x.n)) === chave(semExt(a.n)));
      if (c && (await tentar(c, (b) => emWebp(b, "imprimir", `${chave(titulo)}.webp`)))) m.capa = `${chave(titulo)}.webp`;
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
    if (![".pdf", ".zip", ".jpg", ".jpeg", ".png", ".webp", ".docx"].includes(ext)) { avisos.push(`${a.cam}/${a.n}: tipo não aceito no press kit`); continue; }
    const arq = chave(semExt(a.n)) + ext;
    if (await tentar(a, (b) => { mkdirSync(join(publicos, "presskit"), { recursive: true }); writeFileSync(join(publicos, "presskit", arq), b); })) press.push({ titulo: semExt(a.n), arquivo: arq });
  }
  gravar("presskit.json", press);

  const gisele = em("Autora").find(ehImagem);
  if (gisele) await tentar(gisele, (b) => emWebp(b, "autora", "gisele.webp"));

  /* Textos */
  const textos = ler("textos.json");
  for (const a of em("Textos do site")) {
    if (!/wordprocessingml|google-apps\.document/.test(a.tipo)) { avisos.push(`${a.cam}/${a.n}: use Word (.docx) ou Google Docs`); continue; }
    await tentar(a, (b) => {
      const ps = paragrafos(b), qual = chave(semExt(a.n));
      if (/personage/.test(qual)) {
        for (const x of blocos(ps, pers.map((p) => p.nome), chave)) {
          const p = pers.find((q) => chave(q.nome) === chave(x.nome));
          if (p) p.historia = x.texto; else avisos.push(`${a.n}: não achei o personagem "${x.nome}"`);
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
      } else if (/autora/.test(qual)) textos["autora-drive"] = ps.map((p) => p.texto).join("\n");
      else if (/colecao/.test(qual)) textos.colecao = ps.map((p) => p.texto).join("\n");
      else throw new Error("nome de documento desconhecido (use Personagens, Livros, Projetos, Autora ou Coleção)");
    });
  }
  gravar("textos.json", textos);
  writeFileSync(join(dados, "personagens.csv"), csv(pers));
  writeFileSync(join(dados, "livros.csv"), csv(livros));

  console.log(`Drive: ${arquivos.length} arquivos na pasta, ${feitos.length} novos ou mudados`);
  feitos.forEach((f) => console.log("  +", f));
  avisos.forEach((f) => console.warn("  ! ", f));
  return { feitos, avisos };
}
