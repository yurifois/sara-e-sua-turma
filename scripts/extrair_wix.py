"""Extrai o conteúdo do site Wix antigo (saraeturma.com.br) para CSVs.

Uso: python -I extrair_wix.py <pasta_raw> <pasta_saida>
Baixa as páginas de personagem que faltarem em <pasta_raw>/personagens/.
"""
import csv, html, json, re, sys, unicodedata, urllib.parse, urllib.request
from pathlib import Path

RAW = Path(sys.argv[1]); OUT = Path(sys.argv[2]); OUT.mkdir(parents=True, exist_ok=True)
BASE = "https://www.saraeturma.com.br/"
MEDIA = "https://static.wixstatic.com/media/"

def slug(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")

def read(p): return Path(p).read_text(encoding="utf-8", errors="replace")

def rich_blocks(doc):
    """Blocos de texto rico do Wix, na ordem da página."""
    return re.findall(r'data-testid="richTextElement"[^>]*>(.*?)</div>', doc, re.S)

def strip(h):
    h = re.sub(r"<br\s*/?>", "\n", h)
    h = re.sub(r"</p>", "\n", h)
    t = html.unescape(re.sub(r"<[^>]+>", "", h))
    return re.sub(r"\n{3,}", "\n\n", t.replace("\xa0", " ")).strip()

def links(doc):
    out = []
    for blk in rich_blocks(doc):
        for href, txt in re.findall(r'<a[^>]*href="([^"]+)"[^>]*>(.*?)</a>', blk, re.S):
            t = strip(txt)
            if t: out.append((html.unescape(href), t))
    return out

def write(name, rows, cols):
    with open(OUT / name, "w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=cols); w.writeheader(); w.writerows(rows)
    print(f"{name}: {len(rows)} linhas")

# --- Livros: galeria Wix
doc = read(RAW / "livros.html")
items, seen = [], set()
for m in re.finditer(r'\{"itemId":"[^"]+".*?"mediaUrl":"([^"]+)"\}', doc):
    raw = m.group(0)
    if m.group(1) in seen: continue
    seen.add(m.group(1))
    d = re.search(r'"description":"((?:[^"\\]|\\.)*)"', raw)
    desc = json.loads('"' + d.group(1) + '"') if d else ""
    desc = desc.replace("\xa0", " ").strip()
    if "\n" in desc: titulo, _, resumo = desc.partition("\n")
    elif " - " in desc[:60]: titulo, _, resumo = desc.partition(" - ")
    else: titulo, resumo = "REVISAR: título", desc
    items.append({"id": (slug(titulo.strip()) if not titulo.startswith("REVISAR") else "") or m.group(1)[12:24], "titulo": titulo.strip(),
                  "resumo": resumo.strip(), "personagens": "", "faixa_etaria": "", "temas": "",
                  "link_compra": "https://loja.umlivro.com.br/busca?fq=H:6489",
                  "arquivo_capa": slug(titulo.strip()) + ".png", "capa_wix": MEDIA + m.group(1),
                  "ordem": len(items) + 1, "publicado": "sim"})
write("livros.csv", items, list(items[0]))

# --- Personagens: uma página cada (lista do sitemap)
locs = re.findall(r"<loc>([^<]+)</loc>", read(RAW / "pages-sitemap.xml"))
fixas = {"", "vídeos", "sara-na-mídia", "fale-conosco", "coleção", "personagens", "a-autora", "livros"}
pdir = RAW / "personagens"; pdir.mkdir(exist_ok=True)
header_imgs = set(re.findall(r'static\.wixstatic\.com/media/([a-z0-9_]+~mv2\.\w+)', read(RAW / "fale-conosco.html")))
pers = []
for loc in locs:
    path = loc[len(BASE):] if loc.startswith(BASE) else ""
    if path in fixas: continue
    f = pdir / (slug(path) + ".html")
    if not f.exists():
        req = urllib.request.Request(BASE + urllib.parse.quote(path), headers={"User-Agent": "Mozilla/5.0"})
        f.write_bytes(urllib.request.urlopen(req, timeout=30).read())
    d = read(f)
    textos = [strip(b) for b in rich_blocks(d)]
    textos = [t for t in textos if t and "Gisele Gama 2020" not in t and "Desenvolvido por" not in t]
    textos = [t for t in textos if t.strip() != "Personagens"]
    nome = " ".join(w if w in ("de",) else w[:1].upper() + w[1:] for w in path.split("-"))
    if textos and textos[0].split("\n")[0].strip().lower() == nome.lower():
        textos[0] = textos[0].split("\n", 1)[1].strip() if "\n" in textos[0] else ""
    imgs = [i for i in dict.fromkeys(re.findall(r'static\.wixstatic\.com/media/([a-z0-9_]+~mv2\.\w+)', d)) if i not in header_imgs]
    pers.append({"id": slug(path), "nome": nome, "historia": "\n\n".join(t for t in textos if t),
                 "arquivo_imagem": slug(path) + ".png", "imagem_wix": MEDIA + imgs[0] if imgs else "",
                 "url_antiga": "/" + path, "ordem": len(pers) + 1, "publicado": "sim"})
write("personagens.csv", pers, list(pers[0]))

# --- Mídia
mid = []
for href, t in links(read(RAW / "sara-na-midia.html")):
    if "saraeturma.com.br" in href or "wix.com" in href: continue
    mid.append({"titulo": "REVISAR: título" if t.startswith("http") else t,
                "veiculo": urllib.parse.urlparse(href).netloc.replace("www.", ""), "ano": "", "tipo": "video" if "youtu" in href else "materia",
                "url": href, "destaque": "", "publicado": "sim"})
write("midia.csv", mid, list(mid[0]))

# --- Vídeos: cada parágrafo é título ou link; o título é o último texto antes do link
vid, vseen, pend = [], set(), ""
for blk in rich_blocks(read(RAW / "videos.html")):
    for par in re.split(r"</p>", blk):
        txt = strip(par)
        a = re.search(r'href="([^"]+)"', par)
        m = re.search(r"(?:youtu\.be/|v=|embed/)([\w-]{11})", a.group(1)) if a else None
        if not m:
            if txt and txt.isupper() is False: pend = txt
            continue
        if not txt.startswith("http"): pend = txt
        if m.group(1) in vseen: continue
        vseen.add(m.group(1))
        vid.append({"titulo": pend or "REVISAR: título", "youtube_id": m.group(1),
                    "categoria": "clipe" if "clipe" in pend.lower() else "historia",
                    "ordem": len(vid) + 1, "publicado": "sim"})
        pend = ""
write("videos.csv", vid, list(vid[0]))

# --- Textos fixos
txt = {}
for n in ["colecao", "a-autora", "fale-conosco", "home"]:
    txt[n] = "\n\n".join(t for t in (strip(b) for b in rich_blocks(read(RAW / f"{n}.html")))
                         if t and "Gisele Gama 2020" not in t and "Desenvolvido por" not in t)
(OUT / "textos.json").write_text(json.dumps(txt, ensure_ascii=False, indent=2), encoding="utf-8")
print("textos.json:", {k: len(v) for k, v in txt.items()})
