"""Baixa o catálogo da coleção na loja Um Livro (VTEX, API pública) e as capas.

Saída: conteudo/loja-umlivro.json e conteudo/drive/loja/<id>.jpg
Rode de novo quando entrar livro novo na loja:  python -I scripts/buscar_loja.py
"""
import json, re, unicodedata, urllib.request
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
SAIDA = RAIZ / "conteudo" / "loja-umlivro.json"
CAPAS = RAIZ / "conteudo" / "drive" / "loja"
API = "https://loja.umlivro.com.br/api/catalog_system/pub/products/search?fq=productClusterIds:6489&_from={a}&_to={b}"
UA = {"User-Agent": "Mozilla/5.0"}


def baixar(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
        return r.read()


def slug(t):
    t = unicodedata.normalize("NFD", t.lower()).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", t).strip("-")


produtos, vistos = [], set()
for a in range(0, 500, 25):
    lote = json.loads(baixar(API.format(a=a, b=a + 24)))
    if not lote:
        break
    for p in lote:
        if p["productId"] in vistos:
            continue
        vistos.add(p["productId"])
        produtos.append(p)

CAPAS.mkdir(parents=True, exist_ok=True)
saida = []
for p in produtos:
    item = p["items"][0] if p.get("items") else {}
    oferta = (item.get("sellers") or [{}])[0].get("commertialOffer", {})
    img = (item.get("images") or [{}])[0].get("imageUrl", "")
    pid = slug(p["productName"]) or p["productId"]
    arq = f"{pid}.jpg"
    if img and not (CAPAS / arq).exists():
        # A VTEX devolve a imagem no tamanho pedido: 800x800
        url = re.sub(r"/ids/(\d+)(-\d+-\d+)?/", r"/ids/\1-800-800/", img)
        (CAPAS / arq).write_bytes(baixar(url))
    saida.append({
        "id": pid,
        "nome": p["productName"].strip(),
        "link": p.get("link"),
        "descricao": re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", p.get("description") or "")).strip(),
        "idioma": (p.get("Idioma") or [""])[0],
        "paginas": (p.get("Quantidade de Páginas") or [""])[0],
        "preco": oferta.get("Price"),
        "disponivel": (oferta.get("AvailableQuantity") or 0) > 0,
        "capa": arq if img else "",
        "lancamento": p.get("releaseDate"),
    })

SAIDA.write_text(json.dumps(saida, ensure_ascii=False, indent=1), encoding="utf-8")
por_idioma = {}
for s in saida:
    por_idioma[s["idioma"]] = por_idioma.get(s["idioma"], 0) + 1
print(len(saida), "livros:", por_idioma)
