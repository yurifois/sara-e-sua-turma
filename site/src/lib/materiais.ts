// Material do professor: um kit por livro, montado a partir da lista de arquivos do Drive.
// Aqui entram os títulos, os nomes e a primeira página de cada PDF. Os PDFs não ficam no site: quem entrega
// é o Drive, depois do cadastro do professor (ver drive/Drive.gs).
import type { ImageMetadata } from "astro";
import indice from "../data/drive-indice.json";
import { livros, traducoes, chave, semelhanca, imagem, type Lingua } from "./conteudo";
import { classificar, type Tipo } from "./tipos-pdf.mjs";

export interface Doc { tipo: Tipo; nome: string; pasta: string; arquivo: string; capa?: ImageMetadata }
export interface Kit { id: string; titulo: string; lingua: Lingua; capa?: ImageMetadata; docs: Doc[] }

const NOMES: Record<Tipo, string> = {
  orientacoes: "Orientações pedagógicas", professor: "Caderno do professor", gabarito: "Gabarito comentado",
  atividades: "Caderno de atividades", extra: "Caderno extra", outro: "",
};
const PASTAS: Record<string, Lingua> = { portugues: "pt", espanhol: "es", ingles: "en", frances: "fr", alemao: "de" };

/** Livro com o nome mais parecido ("A representante de turma" = "A representante da turma"). */
function livroDe(titulo: string, lingua: Lingua) {
  const opcoes: { titulo: string; capa?: ImageMetadata }[] = lingua === "pt" ? livros : traducoes.filter((t) => t.lingua === lingua);
  let melhor: (typeof opcoes)[number] | undefined, nota = 0;
  for (const l of opcoes) {
    const n = semelhanca(l.titulo, titulo);
    if (l.capa && n > nota) { nota = n; melhor = l; }
  }
  return nota >= 0.6 ? melhor : undefined;
}

const porPasta = new Map<string, Kit>();
for (const [caminho, arquivo, pagina] of indice.arquivos as [string, string, string?][]) {
  const [raiz, titulo] = caminho.normalize("NFC").split("/");
  const lingua = PASTAS[chave(raiz).match(/^cadernos-pedagogicos-(?:em-)?([a-z]+)$/)?.[1] ?? ""];
  if (!lingua || !titulo) continue;
  const tipo = classificar(titulo, arquivo);
  if (!tipo) continue;
  let k = porPasta.get(`${lingua}/${titulo}`);
  if (!k) {
    // Vale o título do livro, não o nome da pasta ("Um gran lio" aparece como "Un gran lío")
    const livro = livroDe(titulo, lingua);
    k = { id: `${lingua}-${chave(titulo)}`, titulo: livro?.titulo || titulo.replace(/\s+/g, " "), lingua, capa: livro?.capa, docs: [] };
    porPasta.set(`${lingua}/${titulo}`, k);
  }
  // "X_Caderno_Extra_Alfabeto_Manual_de_Libras.pdf" aparece como "Caderno extra: Alfabeto Manual de Libras"
  const assunto = tipo === "extra" ? arquivo.replace(/\.pdf$/i, "").replace(/[_\s]+/g, " ").match(/\bextra\b[\s:-]*(.+)$/i)?.[1] : undefined;
  const repetidos = k.docs.filter((d) => d.tipo === tipo).length;
  k.docs.push({
    tipo, pasta: caminho, arquivo, capa: pagina ? imagem("cadernos", pagina) : undefined,
    nome: tipo === "outro" ? arquivo.replace(/\.pdf$/i, "").replace(/[_\s]+/g, " ") : NOMES[tipo] + (assunto ? `: ${assunto}` : repetidos ? ` ${repetidos + 1}` : ""),
  });
}

export const kits: Kit[] = [...porPasta.values()].sort((a, b) => a.titulo.localeCompare(b.titulo, "pt"));

for (const k of kits) {
  if (kits.some((o) => o !== k && o.lingua === k.lingua && o.titulo === k.titulo)) console.warn(`[material] duas pastas para o mesmo livro: ${k.titulo}`);
  if (!k.capa) console.warn(`[material] sem capa de livro parecida: ${k.titulo}`);
  for (const d of k.docs) if (d.tipo === "outro") console.warn(`[material] tipo não reconhecido, aparece com o próprio nome: ${d.pasta}/${d.arquivo}`);
}
