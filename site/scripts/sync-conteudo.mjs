// Traz o conteúdo para dentro do site antes de montar.
//
// Dois lugares de onde ele vem:
//   1. Conta Google do dono (quando PLANILHA_ID está definido): lê as abas da planilha
//      como CSV e baixa as imagens do Drive pelo id gravado pelo painel.
//   2. Pasta local ../conteudo (protótipo, sem PLANILHA_ID).
// Com --demo, também monta o painel em modo demonstração em /painel-demo (só no dev).
//
// Se algo falhar na leitura do Google, o script para com erro: a montagem falha e o
// site que já está no ar continua como estava.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const projeto = join(raiz, "..");
const local = join(projeto, "conteudo");
const dados = join(raiz, "src", "data");
const imagens = join(raiz, "src", "assets", "drive");
const demo = join(raiz, "public", "painel-demo");
const ABAS = ["livros", "personagens", "midia", "videos"];
const PLANILHA = process.env.PLANILHA_ID;

rmSync(dados, { recursive: true, force: true });
rmSync(imagens, { recursive: true, force: true });
mkdirSync(dados, { recursive: true });
mkdirSync(imagens, { recursive: true });
// A marca (logo, ilustração da home) fica no projeto, não no Drive
cpSync(join(local, "drive", "marca"), join(imagens, "marca"), { recursive: true });

/** CSV simples com aspas (padrão do Google Sheets). */
function lerCsv(texto) {
  const linhas = []; let campo = "", linha = [], aspas = false;
  const t = texto.replace(/^\uFEFF/, "");
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (aspas) {
      if (c === '"' && t[i + 1] === '"') { campo += '"'; i++; }
      else if (c === '"') aspas = false; else campo += c;
    } else if (c === '"') aspas = true;
    else if (c === ",") { linha.push(campo); campo = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      linha.push(campo); campo = ""; if (linha.some((v) => v !== "")) linhas.push(linha); linha = [];
    } else campo += c;
  }
  if (campo || linha.length) { linha.push(campo); linhas.push(linha); }
  const [cab, ...resto] = linhas;
  return resto.map((l) => Object.fromEntries(cab.map((h, i) => [h.trim(), (l[i] ?? "").trim()])));
}

async function baixar(url, tentativas = 3) {
  for (let i = 1; ; i++) {
    const r = await fetch(url, { redirect: "follow" });
    if (r.ok) return r;
    if (i >= tentativas) throw new Error(`Falha ao baixar ${url}: ${r.status}`);
    await new Promise((ok) => setTimeout(ok, 1500 * i));
  }
}

if (PLANILHA) {
  const base = `https://docs.google.com/spreadsheets/d/${PLANILHA}/gviz/tq?tqx=out:csv&headers=1&sheet=`;
  for (const aba of ABAS) {
    const texto = await (await baixar(base + aba)).text();
    if (texto.trimStart().startsWith("<")) throw new Error(`A planilha não está aberta para leitura (aba ${aba}).`);
    writeFileSync(join(dados, `${aba}.csv`), texto);
  }
  // Textos fixos: aba "textos" com colunas chave, texto
  const linhasTextos = lerCsv(await (await baixar(base + "textos")).text());
  const textos = Object.fromEntries(linhasTextos.map((l) => [l.chave, l.texto]));
  textos["a-autora"] ??= textos.autora_bio ?? "";
  textos.colecao ??= textos.colecao_historia ?? "";
  writeFileSync(join(dados, "textos.json"), JSON.stringify(textos, null, 2));

  // Imagens do Drive (o painel grava o id do arquivo na planilha)
  let n = 0;
  for (const [aba, pasta, colId, colArq] of [["livros", "capas", "capa_id", "arquivo_capa"], ["personagens", "personagens", "imagem_id", "arquivo_imagem"]]) {
    mkdirSync(join(imagens, pasta), { recursive: true });
    for (const l of lerCsv(readFileSync(join(dados, `${aba}.csv`), "utf8"))) {
      if (!l[colId] || !l[colArq] || l[colArq].includes(" ")) continue;
      const r = await baixar(`https://drive.google.com/uc?export=download&id=${encodeURIComponent(l[colId])}`);
      writeFileSync(join(imagens, pasta, l[colArq]), Buffer.from(await r.arrayBuffer()));
      n++;
    }
  }
  console.log(`conteúdo lido da planilha ${PLANILHA} (${n} imagens do Drive)`);
} else {
  for (const f of ["livros.csv", "personagens.csv", "midia.csv", "videos.csv", "textos.json"]) cpSync(join(local, f), join(dados, f));
  cpSync(join(local, "drive"), imagens, { recursive: true });
  console.log("conteúdo sincronizado de", local);
}

// Catálogo da loja (links diretos e capas de cada livro) e as perguntas da Sara: ficam no projeto,
// valem com ou sem a planilha
cpSync(join(local, "loja-umlivro.json"), join(dados, "loja-umlivro.json"));
cpSync(join(local, "drive", "loja"), join(imagens, "loja"), { recursive: true });
cpSync(join(local, "perguntas.json"), join(dados, "perguntas.json"));
for (const f of ["playlists.json", "projetos.json", "parceiros.json", "imprimir.json", "resumos-traducoes.json", "textos-lidos.json"]) cpSync(join(local, f), join(dados, f));
cpSync(join(local, "drive-indice.json"), join(dados, "drive-indice.json"));
for (const f of ["traducoes.json", "presskit.json"]) writeFileSync(join(dados, f), "[]");
// Material gratuito das crianças e vídeos: arquivos servidos como estão
const publicos = join(raiz, "public", "arquivos");
rmSync(publicos, { recursive: true, force: true });
for (const pasta of ["imprimir", "videos"]) {
  cpSync(join(local, "drive", pasta), join(publicos, pasta), { recursive: true });
}

// O Drive como painel: aplica o que mudou na pasta compartilhada (scripts/drive.mjs)
if (process.env.PUBLIC_DRIVE_API && process.env.DRIVE_SEGREDO) {
  const { aplicarDrive } = await import("./drive.mjs");
  await aplicarDrive({ url: process.env.PUBLIC_DRIVE_API, segredo: process.env.DRIVE_SEGREDO, gancho: process.env.DEPLOY_HOOK, dados, imagens, publicos, lerCsv, cache: join(raiz, "node_modules", ".cache", "drive") });
}

// Painel em modo demonstração (só com --demo; nunca vai para o site publicado)
rmSync(demo, { recursive: true, force: true });
if (process.argv.includes("--demo") && existsSync(join(projeto, "painel", "Painel.html"))) {
  mkdirSync(join(demo, "img"), { recursive: true });
  cpSync(join(projeto, "painel", "Painel.html"), join(demo, "index.html"));
  const imgUrl = (pasta, arq) => {
    if (!arq || !existsSync(join(imagens, pasta, arq))) return "";
    cpSync(join(imagens, pasta, arq), join(demo, "img", `${pasta}-${arq}`));
    return `img/${pasta}-${arq}`;
  };
  const ler = (aba) => lerCsv(readFileSync(join(dados, `${aba}.csv`), "utf8")).filter((l) => !String(l.publicado).includes("/"));
  const pacote = {
    livros: ler("livros").map(({ capa_wix, ...l }) => ({ ...l, imagem: imgUrl("capas", l.arquivo_capa) })),
    personagens: ler("personagens").map(({ imagem_wix, url_antiga, ...p }) => ({ ...p, imagem: imgUrl("personagens", p.arquivo_imagem) })),
    midia: ler("midia"),
    videos: ler("videos"),
    lojaPadrao: "https://loja.umlivro.com.br/busca?fq=H:6489",
  };
  writeFileSync(join(demo, "dados.json"), JSON.stringify(pacote));
  console.log("painel de demonstração em /painel-demo/");
}
