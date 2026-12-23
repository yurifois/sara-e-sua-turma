// Material do professor: um kit por livro, montado a partir da lista de arquivos do Drive.
// Aqui entram só os títulos e quais PDFs existem. Os PDFs não ficam no site: quem entrega é o Drive,
// depois do cadastro do professor (ver drive/Drive.gs).
import type { ImageMetadata } from "astro";
import indice from "../data/drive-indice.json";
import { livros, traducoes, chave, semelhanca, type Lingua } from "./conteudo";
import { classificar, type Tipo } from "./tipos-pdf.mjs";

export interface Kit { id: string; titulo: string; lingua: Lingua; capa?: ImageMetadata; tipos: Tipo[] }

const PASTAS: Record<string, Lingua> = {
  "Cadernos pedagógicos em português": "pt",
  "Cadernos pedagógicos em espanhol": "es",
  "Cadernos pedagógicos em inglês": "en",
  "Cadernos pedagógicos em francês": "fr",
  "Cadernos pedagógicos em alemão": "de",
};

/** Capa do livro com o nome mais parecido ("A representante de turma" = "A representante da turma"). */
function capaDe(titulo: string, lingua: Lingua) {
  const opcoes = lingua === "pt" ? livros : traducoes.filter((t) => t.lingua === lingua);
  let melhor: { capa?: ImageMetadata } | undefined, nota = 0;
  for (const l of opcoes) {
    if (!l.capa) continue;
    const n = semelhanca(l.titulo, titulo);
    if (n > nota) { nota = n; melhor = l; }
  }
  return nota >= 0.6 ? melhor?.capa : undefined;
}

// O robô no ar (Drive.gs v5) só entrega português e espanhol. Publicada a v6, incluir "en", "fr" e "de"
const NO_ROBO = new Set<Lingua>(["pt", "es"]);
const porPasta = new Map<string, { titulo: string; lingua: Lingua; tipos: Set<Tipo> }>();
for (const [caminho, arquivo] of indice.arquivos as [string, string][]) {
  const [raiz, titulo] = caminho.normalize("NFC").split("/");
  const lingua = PASTAS[raiz];
  if (!lingua || !titulo || !NO_ROBO.has(lingua)) continue;
  const tipo = classificar(titulo, arquivo);
  if (!tipo) continue;
  const k = `${lingua}/${titulo}`;
  if (!porPasta.has(k)) porPasta.set(k, { titulo, lingua, tipos: new Set() });
  porPasta.get(k)!.tipos.add(tipo);
}

export const kits: Kit[] = [...porPasta.values()]
  .map((k) => ({ id: `${k.lingua}-${chave(k.titulo)}`, titulo: k.titulo, lingua: k.lingua, capa: capaDe(k.titulo, k.lingua), tipos: [...k.tipos] }))
  .sort((a, b) => a.titulo.localeCompare(b.titulo, "pt"));

for (const k of kits) if (!k.capa) console.warn(`[material] sem capa de livro parecida: ${k.titulo}`);
