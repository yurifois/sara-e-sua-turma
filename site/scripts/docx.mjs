// Lê os parágrafos de um .docx e as linhas de um .xlsx (são zips com XML dentro), sem biblioteca.
import { inflateRawSync } from "node:zlib";

function abrirZip(b, nome) {
  let fim = b.length - 22;
  while (fim >= 0 && b.readUInt32LE(fim) !== 0x06054b50) fim--;
  if (fim < 0) throw new Error("não é um .docx");
  let p = b.readUInt32LE(fim + 16);
  for (let i = b.readUInt16LE(fim + 10); i > 0; i--) {
    const metodo = b.readUInt16LE(p + 10), tam = b.readUInt32LE(p + 20), nl = b.readUInt16LE(p + 28);
    if (b.toString("utf8", p + 46, p + 46 + nl) === nome) {
      const l = b.readUInt32LE(p + 42);
      const ini = l + 30 + b.readUInt16LE(l + 26) + b.readUInt16LE(l + 28);
      const dados = b.subarray(ini, ini + tam);
      return metodo === 8 ? inflateRawSync(dados, { maxOutputLength: 20e6 }) : dados;
    }
    p += 46 + nl + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32);
  }
  throw new Error(`sem ${nome}`);
}

const texto = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

/** @returns {{ texto: string, titulo: boolean }[]} */
export function paragrafos(buffer) {
  const xml = abrirZip(buffer, "word/document.xml").toString("utf8");
  return [...xml.matchAll(/<w:p[ >][\s\S]*?<\/w:p>/g)].flatMap(([p]) => {
    const titulo = /<w:pStyle w:val="(Heading|T[ií]?tulo|Title|Ttulo)/i.test(p);
    const t = [...p.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>|<w:(br|tab)\b[^>]*\/>/g)].map((m) => (m[2] === "br" ? "\n" : m[2] ? " " : texto(m[1]))).join("");
    return t.split("\n").map((x) => ({ texto: x.replace(/\s+/g, " ").trim(), titulo })).filter((x) => x.texto);
  });
}

/** Primeira aba de um .xlsx. @returns {string[][]} */
export function linhas(buffer) {
  const juntar = (x) => [...x.matchAll(/<(?:\w+:)?t(?: [^>]*)?>([^<]*)</g)].map((m) => texto(m[1])).join("");
  let comuns = [];
  try { comuns = [...abrirZip(buffer, "xl/sharedStrings.xml").toString("utf8").matchAll(/<(?:\w+:)?si>([\s\S]*?)<\/(?:\w+:)?si>/g)].map((m) => juntar(m[1])); } catch { /* planilha sem textos repetidos */ }
  const xml = abrirZip(buffer, "xl/worksheets/sheet1.xml").toString("utf8");
  return [...xml.matchAll(/<(?:\w+:)?row\b[^>]*>([\s\S]*?)<\/(?:\w+:)?row>/g)].map(([, r]) => {
    const l = [];
    for (const [, a, b = ""] of r.matchAll(/<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
      const col = [...(a.match(/\br="([A-Z]+)/)?.[1] ?? "")].reduce((n, x) => n * 26 + x.charCodeAt(0) - 64, 0) - 1;
      const v = texto(b.match(/<(?:\w+:)?v>([^<]*)</)?.[1] ?? "");
      l[col < 0 ? l.length : col] = (/\bt="s"/.test(a) ? comuns[Number(v)] ?? "" : /\bt="inlineStr"/.test(a) ? juntar(b) : v).replace(/\s+/g, " ").trim();
    }
    return Array.from(l, (x) => x ?? "");
  });
}

/**
 * Separa um documento em blocos: o nome numa linha, o texto embaixo (ou "Nome: texto" na mesma linha).
 * Uma linha abre um bloco quando é um nome conhecido, quando está com estilo de título ou quando o texto
 * repete o nome ("Poliana: Poliana gosta de cantar"): assim quem é novo não entra no texto do anterior.
 */
export function blocos(ps, conhecidos, chave) {
  const nomes = new Set(conhecidos.map(chave));
  const lista = [];
  for (const p of ps) {
    const [, antes, depois] = p.texto.match(/^([^:–]{2,60})\s*[:–]\s+(.+)$/) || [];
    if (nomes.has(chave(p.texto)) || (p.titulo && !(antes && nomes.has(chave(antes))))) lista.push({ nome: p.texto, texto: [] });
    else if (antes && (nomes.has(chave(antes)) || depois.includes(antes))) lista.push({ nome: antes.trim(), texto: [depois] });
    else lista.at(-1)?.texto.push(p.texto);
  }
  return lista.map((b) => ({ nome: b.nome, texto: b.texto.join("\n") })).filter((b) => b.texto);
}
