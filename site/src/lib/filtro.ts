// Bandeiras + busca sobre uma grade só. Usado em Livros e no material do professor.
const limpo = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();

export function ligarFiltro(raiz: ParentNode = document) {
  const itens = [...raiz.querySelectorAll<HTMLElement>("[data-lingua]")];
  const botoes = [...raiz.querySelectorAll<HTMLButtonElement>("[data-bandeira]")];
  const campo = raiz.querySelector<HTMLInputElement>("[data-busca-campo]");
  const nada = raiz.querySelector<HTMLElement>("[data-nada]");
  const total = raiz.querySelector<HTMLElement>("[data-total]");
  let lingua = "pt";

  const aplicar = () => {
    const t = limpo(campo?.value || "");
    let achou = 0;
    itens.forEach((li) => {
      const ok = li.dataset.lingua === lingua && (!t || (li.dataset.busca || "").includes(t));
      li.hidden = !ok;
      if (ok) { achou++; li.classList.add("visto"); }
    });
    if (nada) nada.hidden = achou > 0;
    if (total) total.textContent = String(itens.filter((li) => li.dataset.lingua === lingua).length);
    botoes.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.bandeira === lingua)));
  };

  botoes.forEach((b) => b.addEventListener("click", () => {
    lingua = b.dataset.bandeira!;
    const url = new URL(location.href);
    if (lingua === "pt") url.searchParams.delete("lingua"); else url.searchParams.set("lingua", lingua);
    history.replaceState(null, "", url);
    aplicar();
  }));
  campo?.addEventListener("input", aplicar);
  const pedida = new URLSearchParams(location.search).get("lingua");
  if (pedida && botoes.some((b) => b.dataset.bandeira === pedida)) { lingua = pedida; aplicar(); }
}
