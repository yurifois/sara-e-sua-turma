// Álbum de figurinhas da turma, guardado só no aparelho (localStorage): sem cadastro, sem login,
// sem nenhum dado da criança saindo do navegador.
// Como num álbum de verdade, a figurinha é sorteada e pode vir repetida
// (mas a chance de vir uma nova é maior, para dar para completar).

export interface Figurinha { id: string; nome: string; img: string }
interface Estado { tem: Record<string, number>; usados: string[] }

const CHAVE = "sara-album-v1";
const CHANCE_NOVA = 0.75;

export function lerAlbum(): Estado {
  try {
    const e = JSON.parse(localStorage.getItem(CHAVE) || "");
    return { tem: e.tem || {}, usados: e.usados || [] };
  } catch {
    return { tem: {}, usados: [] };
  }
}
const salvar = (e: Estado) => { try { localStorage.setItem(CHAVE, JSON.stringify(e)); } catch { /* modo privado: não guarda */ } };

export function lerFigurinhas(): Figurinha[] {
  const el = document.getElementById("figurinhas");
  return el ? JSON.parse(el.textContent || "[]") : [];
}

/** Sorteia uma figurinha. "chave" impede ganhar duas vezes pela mesma coisa (ex.: o mesmo vídeo). */
export function sortear(chave?: string): { fig: Figurinha; nova: boolean } | null {
  const figs = lerFigurinhas();
  if (!figs.length) return null;
  const e = lerAlbum();
  if (chave) {
    if (e.usados.includes(chave)) return null;
    e.usados = [...e.usados.slice(-300), chave];
  }
  const faltam = figs.filter((f) => !e.tem[f.id]);
  const deFaltam = faltam.length > 0 && Math.random() < CHANCE_NOVA;
  const pote = deFaltam ? faltam : figs;
  const fig = pote[Math.floor(Math.random() * pote.length)];
  const nova = !e.tem[fig.id];
  e.tem[fig.id] = (e.tem[fig.id] || 0) + 1;
  salvar(e);
  return { fig, nova };
}

/** Pede uma figurinha: o aviso de prêmio (Premio.astro) mostra o que veio. */
export function ganharFigurinha(motivo: string, chave?: string) {
  document.dispatchEvent(new CustomEvent("sara:ganhar", { detail: { motivo, chave } }));
}

/** Chuva de confete colorido (some sozinha). */
export function confete(qtd = 80) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const cores = ["#ffde0a", "#ff4b9e", "#19b5fe", "#2fdb72", "#ff8a1f", "#7429f5"];
  const caixa = document.createElement("div");
  caixa.className = "confete";
  for (let i = 0; i < qtd; i++) {
    const p = document.createElement("i");
    p.style.cssText = `left:${Math.random() * 100}%;background:${cores[i % cores.length]};animation-delay:${Math.random() * 0.6}s;animation-duration:${1.6 + Math.random() * 1.4}s;--gira:${Math.random() * 720 - 360}deg;--vai:${Math.random() * 160 - 80}px`;
    caixa.appendChild(p);
  }
  document.body.appendChild(caixa);
  setTimeout(() => caixa.remove(), 3600);
}
