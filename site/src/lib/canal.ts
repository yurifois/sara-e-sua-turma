// Vídeos do canal Sara e Sua Turma, sem chave de API.
// Na montagem do site lê a página pública da lista de vídeos do canal (os 100 mais recentes),
// o feed RSS (os 15 mais recentes) e a lista da planilha, e junta tudo sem repetir.
// Se o YouTube não responder, usa só a planilha: a montagem não falha.
// A TV toca a lista inteira do canal direto no player do YouTube, inclusive os mais antigos.
import { CANAL_ID, CANAL_PLAYLIST, videos as daPlanilha } from "./conteudo";
import reserva from "../data/playlists.json";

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

export interface Playlist { id: string; titulo: string; capa: string; qtd: number }
let cachePl: Promise<Playlist[]> | undefined;

async function lerPlaylists(): Promise<Playlist[]> {
  try {
    const r = await fetch(`https://www.youtube.com/channel/${CANAL_ID}/playlists?view=1`, {
      headers: { "Accept-Language": "pt-BR", "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(10000),
    });
    const json = r.ok ? (await r.text()).match(/var ytInitialData = (\{.*?\});<\/script>/)?.[1] : undefined;
    if (!json) return reserva;
    const achadas = new Map<string, Playlist>();
    const andar = (o: any): void => {
      if (Array.isArray(o)) { o.forEach(andar); return; }
      if (!o || typeof o !== "object") return;
      const l = o.lockupViewModel;
      if (l?.contentId?.startsWith("PL")) {
        const titulo = limpar(l.metadata?.lockupMetadataViewModel?.title?.content ?? "");
        const texto = JSON.stringify(l.contentImage ?? {});
        const capa = texto.match(/ytimg\.com\/vi\/([\w-]{11})/)?.[1] ?? "";
        const qtd = Number(texto.match(/"(\d+) v[íi]deos?"/)?.[1] ?? 0);
        // Duas listas com o mesmo nome: fica a maior
        const igual = achadas.get(titulo.toLowerCase());
        if (titulo && capa && (!igual || igual.qtd < qtd)) achadas.set(titulo.toLowerCase(), { id: l.contentId, titulo, capa, qtd });
      }
      Object.values(o).forEach(andar);
    };
    andar(JSON.parse(json));
    return achadas.size ? [...achadas.values()] : reserva;
  } catch {
    return reserva;
  }
}

/** Playlists do canal. As de professor (pelo nome) ficam fora da TV das crianças. */
export async function playlistsDoCanal(para: "crianca" | "professor"): Promise<Playlist[]> {
  cachePl ??= lerPlaylists();
  const deProfessor = (p: Playlist) => /professor|escola|pais\b/i.test(p.titulo);
  // Desenhos e músicas abrem a lista; o resto fica na ordem do canal
  const peso = (p: Playlist) => (/desenho|cante/i.test(p.titulo) ? 0 : 1);
  return (await cachePl).filter((p) => deProfessor(p) === (para === "professor")).sort((a, b) => peso(a) - peso(b));
}
