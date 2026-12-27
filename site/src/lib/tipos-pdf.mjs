// Descobre o que é cada PDF pelo nome do arquivo. Os nomes no Drive variam bastante
// ("X_Caderno_de_Atividades", "03_Caderno_do_Estudante", "Solucionario"...).
// Nome que não diz o que é vira "outro" e aparece no site com o próprio nome: nenhum PDF some em silêncio.
// Quem entrega o arquivo é o drive/Drive.gs, pela pasta e pelo nome exatos (não depende desta regra).

/** @typedef {"orientacoes" | "professor" | "gabarito" | "atividades" | "extra" | "outro"} Tipo */

const limpo = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/**
 * @param {string} titulo pasta do livro
 * @param {string} arquivo nome do PDF
 * @returns {Tipo | null}
 */
export function classificar(titulo, arquivo) {
  if (!/\.pdf$/i.test(arquivo)) return null;
  let n = limpo(arquivo.replace(/\.pdf$/i, ""));
  // "El_intruso_profesor": tira o título do livro da frente
  if (n.startsWith(limpo(titulo) + " ")) n = n.slice(limpo(titulo).length + 1);
  // Caderno de outro livro guardado na pasta errada: não oferece
  if (n.includes("sara vai ao japao") && !limpo(titulo).includes("japao")) return null;
  if (/\bextra\b/.test(n)) return "extra";
  if (/gabarito|solucionario|\banswers?\b|\bsolutions?\b|corrige|l(o|oe)sung|antwort/.test(n)) return "gabarito";
  if (/orientac|guidelines|\borientations?\b|guide pedagogique|leitfaden|hinweise|leitlinien|orientierung/.test(n)) return "orientacoes";
  if (/(caderno|cuaderno)( (do|del|de))?( la| el)? (professor|profesor|docente)/.test(n)) return "professor";
  if (/(caderno|cuaderno).*(atividade|actividad|estudante|estudiante|aluno|alumno)/.test(n)) return "atividades";
  if (/^\d* ?(professor|profesor|docente)\b/.test(n)) return "professor";
  // Inglês, francês e alemão. O do professor vem antes: "Arbeitsheft für Lehrer" é do professor
  if (/teacher|professeur|enseignant|lehrer|lehrkra|handbuch/.test(n)) return "professor";
  if (/student|activity book|\bactivit(y|ies|es)\b|\beleve|sch(u|ue)ler|arbeitsheft|aktivitat|(u|ue)bungsheft|aufgaben/.test(n)) return "atividades";
  if (/^\d* ?(estudante|estudiante|aluno|alumno|atividades?|actividad(es)?)\b/.test(n)) return "atividades";
  return "outro";
}
