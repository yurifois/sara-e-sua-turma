// Conversa com o Drive (web app do Apps Script, ver drive/Drive.gs).
// Enquanto o endereço não estiver configurado, os formulários abrem o e-mail da pessoa com o pedido pronto.
const API: string = import.meta.env.PUBLIC_DRIVE_API || "";
export const conectado = API !== "";

export async function chamar<T = Record<string, unknown>>(dados: Record<string, unknown>): Promise<T> {
  // Sem cabeçalho de tipo: o Apps Script não responde à consulta prévia (CORS) que um JSON provocaria
  const pedir = () => fetch(API, { method: "POST", body: JSON.stringify(dados) }).then((r) => r.json());
  let j;
  try {
    // Só o download se repete sozinho: repetir um cadastro gravaria a pessoa duas vezes
    j = await pedir().catch((e) => { if (dados.acao !== "baixar") throw e; return pedir(); });
  } catch {
    throw new Error("A conexão falhou no meio do caminho. Tente de novo, por favor.");
  }
  if (!j.ok) throw Object.assign(new Error(j.erro || "Não deu certo. Tente de novo em alguns minutos."), { codigo: j.codigo });
  return j as T;
}

export const lerForm = (f: HTMLFormElement) => Object.fromEntries([...new FormData(f)].map(([k, v]) => [k, String(v).trim()]));

export function porEmail(contato: string, assunto: string, linhas: [string, string | undefined][]) {
  const corpo = linhas.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join("\n");
  location.href = `mailto:${contato}?subject=${encodeURIComponent(assunto)}&body=${encodeURIComponent(corpo)}`;
}
