// Vídeos do canal Sara e Sua Turma, sem chave de API.
// Na montagem do site lê o feed RSS público do canal (os 15 mais recentes) e junta com a
// lista da planilha. Se o YouTube não responder, usa só a planilha: a montagem não falha.
import { CANAL_ID, videos as daPlanilha } from "./conteudo";

export interface VideoCanal { id: string; titulo: string; data?: string }

const limpar = (t: string) =>
  t.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/\s*#\S+/g, "").replace(/\s*\(Clipe Infantil\)/i, "").trim();

let cache: Promise<VideoCanal[]> | undefined;

async function lerFeed(): Promise<VideoCanal[]> {
  try {
    const r = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${CANAL_ID}`, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) return [];
    const xml = await r.text();
    return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(([, e]) => ({
      id: e.match(/<yt:videoId>([^<]+)/)?.[1] ?? "",
      titulo: limpar(e.match(/<title>([^<]+)/)?.[1] ?? ""),
      data: e.match(/<published>([^<]+)/)?.[1],
    })).filter((v) => v.id && v.titulo);
  } catch {
    return [];
  }
}

/** Mais recentes primeiro, sem repetir. */
export function videosDoCanal(): Promise<VideoCanal[]> {
  cache ??= lerFeed().then((feed) => {
    const vistos = new Set(feed.map((v) => v.id));
    const resto = daPlanilha.filter((v) => !vistos.has(v.youtubeId)).map((v) => ({ id: v.youtubeId, titulo: v.titulo }));
    return [...feed, ...resto];
  });
  return cache;
}
