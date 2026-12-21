// Vídeos do canal Sara e Sua Turma, sem chave de API.
// Na montagem do site lê a página pública da lista de vídeos do canal (os 100 mais recentes),
// o feed RSS (os 15 mais recentes) e a lista da planilha, e junta tudo sem repetir.
// Se o YouTube não responder, usa só a planilha: a montagem não falha.
// A TV toca a lista inteira do canal direto no player do YouTube, inclusive os mais antigos.
import { CANAL_ID, CANAL_PLAYLIST, videos as daPlanilha } from "./conteudo";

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

async function lerPagina(): Promise<VideoCanal[]> {
  try {
    const r = await fetch(`https://www.youtube.com/playlist?list=${CANAL_PLAYLIST}`, {
      headers: { "Accept-Language": "pt-BR", "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(10000),
    });
    if (!r.ok) return [];
    const html = await r.text();
    const json = html.match(/var ytInitialData = (\{.*?\});<\/script>/)?.[1];
    if (!json) return [];
    const achados: VideoCanal[] = [];
    const andar = (o: any): void => {
      if (Array.isArray(o)) { o.forEach(andar); return; }
      if (!o || typeof o !== "object") return;
      const l = o.lockupViewModel;
      if (l?.contentType?.endsWith("VIDEO")) {
        const t = l.metadata?.lockupMetadataViewModel?.title?.content;
        if (l.contentId && t) achados.push({ id: l.contentId, titulo: limpar(t) });
      }
      const v = o.playlistVideoRenderer;
      if (v?.videoId) achados.push({ id: v.videoId, titulo: limpar(v.title?.runs?.map((x: any) => x.text).join("") ?? "") });
      Object.values(o).forEach(andar);
    };
    andar(JSON.parse(json));
    return achados.filter((v) => v.titulo);
  } catch {
    return [];
  }
}

/** Mais recentes primeiro, sem repetir. */
export function videosDoCanal(): Promise<VideoCanal[]> {
  cache ??= Promise.all([lerFeed(), lerPagina()]).then(([feed, pagina]) => {
    const vistos = new Set<string>();
    const planilha = daPlanilha.map((v) => ({ id: v.youtubeId, titulo: v.titulo }));
    return [...feed, ...pagina, ...planilha].filter((v) => !vistos.has(v.id) && vistos.add(v.id));
  });
  return cache;
}
