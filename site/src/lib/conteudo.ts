import lojaJson from "../data/loja-umlivro.json";
// Lê o conteúdo (CSVs da planilha + imagens do Drive) na montagem do site.
import type { ImageMetadata } from "astro";
import livrosCsv from "../data/livros.csv?raw";
import personagensCsv from "../data/personagens.csv?raw";
import midiaCsv from "../data/midia.csv?raw";
import videosCsv from "../data/videos.csv?raw";
import textosJson from "../data/textos.json";
import traducoesJson from "../data/traducoes.json";
import resumosJson from "../data/resumos-traducoes.json";

/** CSV simples com aspas (padrão do Google Sheets). */
function parseCsv(texto: string): Record<string, string>[] {
  const linhas: string[][] = [];
  let campo = "", linha: string[] = [], aspas = false;
  const t = texto.replace(/^\uFEFF/, "");
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (aspas) {
      if (c === '"' && t[i + 1] === '"') { campo += '"'; i++; }
      else if (c === '"') aspas = false;
      else campo += c;
    } else if (c === '"') aspas = true;
    else if (c === ",") { linha.push(campo); campo = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      linha.push(campo); campo = "";
      if (linha.some((v) => v !== "")) linhas.push(linha);
      linha = [];
    } else campo += c;
  }
  if (campo || linha.length) { linha.push(campo); linhas.push(linha); }
  const [cab, ...resto] = linhas;
  return resto.map((l) => Object.fromEntries(cab.map((h, i) => [h.trim(), (l[i] ?? "").trim()])));
}

// A linha 2 da planilha é explicação para quem edita à mão ("sim / não"): não é conteúdo
const publicado = (r: Record<string, string>) =>
  !String(r.publicado).includes("/") && (r.publicado || "sim").toLowerCase() !== "não";
const porOrdem = (a: { ordem: number }, b: { ordem: number }) => a.ordem - b.ordem;

const imagensDrive = import.meta.glob<{ default: ImageMetadata }>(
  "../assets/drive/**/*.{png,jpg,jpeg,webp}", { eager: true },
);
export function imagem(pasta: string, arquivo: string): ImageMetadata | undefined {
  return imagensDrive[`../assets/drive/${pasta}/${arquivo}`]?.default;
}

// Catálogo da loja Um Livro (scripts/buscar_loja.py): link direto, descrição e capa de cada livro
interface ProdutoLoja {
  id: string; nome: string; link: string; descricao: string; idioma: string; paginas: string;
  preco: number | null; disponivel: boolean; capa: string; lancamento?: string;
}
export const chave = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export const loja = lojaJson as ProdutoLoja[];
const porTitulo = new Map(loja.map((p) => [chave(p.nome), p]));
export const produtoDaLoja = (titulo: string) => porTitulo.get(chave(titulo));
export const LOJA_COLECAO = "https://loja.umlivro.com.br/6489?map=productClusterIds";

export interface Personagem { id: string; nome: string; base: string; historia: string; imagem?: ImageMetadata; ordem: number }
export const personagens: Personagem[] = parseCsv(personagensCsv).filter(publicado).map((r) => ({
  id: r.id,
  nome: r.nome,
  base: r.nome.replace(/\s+(Adulto|Adulta|Criança)$/, ""),
  historia: r.historia,
  imagem: imagem("personagens", r.arquivo_imagem),
  ordem: Number(r.ordem) || 999,
})).sort(porOrdem);

export interface Livro {
  id: string; numero: number; titulo: string; resumo: string; linkCompra: string; naLoja: boolean;
  capa?: ImageMetadata; ordem: number; personagens: Personagem[]; revisar: boolean; paginas: string; idioma: string;
  /** "6 a 10 anos" */ idade: string;
}

/** Personagens citados pelo nome no resumo (até a coluna "personagens" ser preenchida). */
function citados(texto: string, ids: string): Personagem[] {
  if (ids) {
    const lista = ids.split(",").map((s) => s.trim());
    return personagens.filter((p) => lista.includes(p.id));
  }
  const vistos = new Set<string>();
  return personagens.filter((p) => {
    if (p.base === "Sara" || vistos.has(p.base)) return false;
    const ok = new RegExp(`(^|[^\\p{L}])${p.base}([^\\p{L}]|$)`, "u").test(texto);
    if (ok) vistos.add(p.base);
    return ok;
  });
}

// Livros em português: a loja manda (link certo de cada um). A planilha completa o que a loja
// não tem (personagens, ordem) e traz os livros que não estão à venda agora.
const daPlanilha = parseCsv(livrosCsv).filter(publicado).filter((r) => !r.titulo.startsWith("REVISAR"));
const planilhaPorTitulo = new Map(daPlanilha.map((r) => [chave(r.titulo), r]));
const tirados = new Set(parseCsv(livrosCsv).filter((r) => r.publicado === "não").map((r) => chave(r.titulo)));
const ehPortugues = (p: ProdutoLoja) => p.idioma.startsWith("Portugu");

const daLoja: Livro[] = loja.filter(ehPortugues).filter((p) => !tirados.has(chave(p.nome))).map((p) => {
  const r = planilhaPorTitulo.get(chave(p.nome));
  // O texto que a equipe escreveu no Drive vale mais que o da loja
  const resumo = r?.resumo_drive || p.descricao || r?.resumo || "";
  return {
    id: r?.id || p.id, numero: 0, titulo: p.nome.replace(/^E de menino/, "É de menino"), resumo, linkCompra: p.link, naLoja: true,
    capa: (r?.capa_drive ? imagem("capas", r.arquivo_capa) : undefined) || imagem("loja", p.capa) || (r ? imagem("capas", r.arquivo_capa) : undefined),
    ordem: Number(r?.ordem) || 500, personagens: citados(resumo, r?.personagens || ""),
    revisar: false, paginas: p.paginas, idioma: "Português", idade: r?.faixa_etaria || "",
  };
});
const foraDaLoja: Livro[] = daPlanilha.filter((r) => !porTitulo.has(chave(r.titulo))).map((r) => ({
  id: r.id, numero: 0, titulo: r.titulo, resumo: r.resumo_drive || r.resumo, linkCompra: "", naLoja: false,
  capa: imagem("capas", r.arquivo_capa), ordem: 900 + (Number(r.ordem) || 0),
  personagens: citados(r.resumo_drive || r.resumo, r.personagens), revisar: false, paginas: "", idioma: "Português", idade: r.faixa_etaria || "",
}));

export const livros: Livro[] = [...daLoja, ...foraDaLoja]
  .sort((a, b) => a.ordem - b.ordem || a.titulo.localeCompare(b.titulo, "pt"))
  .map((l, i) => ({ ...l, numero: i + 1 }));

export type Lingua = "pt" | "es" | "en" | "fr" | "de";
export const LINGUAS: { id: Lingua; nome: string; pais: string }[] = [
  { id: "pt", nome: "Português", pais: "Brasil" },
  { id: "es", nome: "Espanhol", pais: "Espanha" },
  { id: "en", nome: "Inglês", pais: "Estados Unidos" },
  { id: "fr", nome: "Francês", pais: "França" },
  { id: "de", nome: "Alemão", pais: "Alemanha" },
];
const linguaDaLoja = (idioma: string): Lingua =>
  LINGUAS.find((l) => idioma.startsWith(l.nome.slice(0, 5)))?.id
  // A loja cadastrou os dois livros em alemão como "Nenhum conteúdo linguístico"
  ?? "de";

/** Livros em outras línguas: aparecem na lista pela bandeira. Com texto, têm página própria; sem texto, o link vai para a loja. */
export interface Traducao { titulo: string; link: string; capa?: ImageMetadata; lingua: Lingua; id: string; resumo: string; idade: string; paginas: string }
// "Kaetzchen" e "Kätzchen" são a mesma palavra
const semSinais = (s: string) => s.replace(/['’]/g, "").normalize("NFC").replace(/([äöü])e/gi, "$1").normalize("NFD").replace(/([aou])\u0308?e/gi, "$1").normalize("NFC");
export const palavras = (s: string) => new Set(chave(semSinais(s)).split("-").filter((p) => p.length > 2));
/** De 0 a 1, quanto dois títulos se parecem ("El Saci en el huerto" e "El saci en huerto"). Iguais: 2. */
export function semelhanca(x: string, y: string) {
  if (chave(semSinais(x)) === chave(semSinais(y))) return 2;
  const a = palavras(x), b = palavras(y);
  return [...a].filter((p) => b.has(p)).length / new Set([...a, ...b]).size;
}
const resumosFora = resumosJson as { lingua: Lingua; titulo: string; resumo: string; idade: string }[];
function comTexto(titulo: string, lingua: Lingua) {
  const r = resumosFora.filter((x) => x.lingua === lingua).map((x) => ({ x, n: semelhanca(x.titulo, titulo) })).sort((a, b) => b.n - a.n)[0];
  const ok = r && r.n >= 0.6 ? r.x : undefined;
  // O título certo é o da planilha da equipe: a loja escreve "Saras kitten", e a pasta pode ter erro. O endereço da página não muda.
  return { id: `${lingua}-${chave(titulo)}`, titulo: ok?.titulo || titulo, resumo: ok?.resumo || "", idade: ok?.idade || "" };
}
const traducoesLoja: Traducao[] = loja.filter((p) => !ehPortugues(p)).map((p) => ({
  link: p.link, capa: imagem("loja", p.capa), lingua: linguaDaLoja(p.idioma), paginas: p.paginas,
  ...comTexto(p.nome, linguaDaLoja(p.idioma)),
}));
// Capas em outra língua que chegaram pelo Drive e ainda não estão na loja (escritas pelo sync)
const traducoesDrive: Traducao[] = (traducoesJson as { titulo: string; arquivo: string; lingua: Lingua }[]).map((t) => ({
  link: "", capa: imagem("capas", t.arquivo), lingua: t.lingua, paginas: "", ...comTexto(t.titulo, t.lingua),
}));
// O mesmo livro na loja e no Drive é um só: vale o link da loja com a capa que a equipe mandou
const doDrive = (l: Traducao) => traducoesDrive.find((d) => d.lingua === l.lingua && semelhanca(d.titulo, l.titulo) >= 0.6);
export const traducoes: Traducao[] = [
  ...traducoesLoja.map((l) => ({ ...l, capa: doDrive(l)?.capa || l.capa })),
  ...traducoesDrive.filter((d) => !traducoesLoja.some((l) => doDrive(l) === d)),
];

export interface Materia { titulo: string; veiculo: string; url: string; tipo: string }
export const midia: Materia[] = parseCsv(midiaCsv).filter(publicado)
  .filter((r) => !r.titulo.startsWith("REVISAR"))
  .map((r) => ({ titulo: r.titulo, veiculo: r.veiculo, url: r.url, tipo: r.tipo }));

export interface Video { titulo: string; youtubeId: string; categoria: string; ordem: number }
export const videos: Video[] = parseCsv(videosCsv).filter(publicado)
  .filter((r) => r.titulo !== "Vídeo indisponível")
  .map((r) => ({ titulo: r.titulo.replace(/\s*\(Clipe Infantil\)/i, ""), youtubeId: r.youtube_id,
    categoria: r.categoria, ordem: Number(r.ordem) || 999 })).sort(porOrdem);

export const textos = textosJson as Record<string, string>;

/** Apresentação da Gisele (documento "Autora" do Drive). Linhas com "## " são os títulos do documento. */
const partes = (textos["autora-drive"] || "").split("\n").map((l) => l.trim()).filter(Boolean).reduce((s, l) => {
  if (l.startsWith("## ")) s.push({ titulo: l.slice(3), paragrafos: [] }); else s.at(-1)!.paragrafos.push(l);
  return s;
}, [{ titulo: "", paragrafos: [] }] as { titulo: string; paragrafos: string[] }[]).filter((s) => s.paragrafos.length);
export const autoraCurta = partes.find((s) => chave(s.titulo) === "versao-curta")?.paragrafos ?? [];
const longa = partes.filter((s) => chave(s.titulo) !== "versao-curta");
export const autoraFrase = longa[0]?.paragrafos[0] ?? "";
export const autoraPartes = longa.map((s, i) => (i ? s : { titulo: "A educadora", paragrafos: s.paragrafos.slice(1) })).filter((s) => s.paragrafos.length);
export const LOJA = "https://loja.umlivro.com.br/busca?fq=H:6489";
export const REDES = [
  { nome: "Instagram", url: "https://www.instagram.com/saraeturma/" },
  { nome: "Facebook", url: "https://www.facebook.com/saraesuaturma/" },
  { nome: "YouTube", url: "https://www.youtube.com/channel/UCEdizMxL0baOiA_3wck6nNA" },
  // O endereço do TikTok ainda vai chegar: sem ele, o nome aparece sem link
  { nome: "TikTok", url: "" },
];
export const pad = (n: number) => String(n).padStart(2, "0");
export const CONTATO = "contato@saraeturma.com.br";
export const CANAL_ID = "UCEdizMxL0baOiA_3wck6nNA";
/** Lista que o YouTube mantém com todos os vídeos do canal (UC... vira UU...). */
export const CANAL_PLAYLIST = "UU" + CANAL_ID.slice(2);
