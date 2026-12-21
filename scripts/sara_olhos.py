"""Gera a Sara "olhando" com os olhos vazios, para as pupilas serem desenhadas por cima no site
e seguirem o mouse. Fonte: conteudo/drive/marca/home-sara.png (Sara olhando para cima + logo).
Recorta só a Sara (sem a logo) e pinta o branco dos olhos por cima das pupilas originais.
Saída: conteudo/drive/marca/sara-olhando.png e as posições dos olhos em % (para o CSS)."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

RAIZ = Path(__file__).resolve().parent.parent
FONTE = RAIZ / "conteudo/drive/marca/home-sara.png"
SAIDA = RAIZ / "conteudo/drive/marca/sara-olhando.png"
RECORTE = (445, 0, 927, 590)
OLHOS = [(612, 291, 30, 29), (695, 329, 27, 29)]  # centro x, centro y, raio x, raio y (na imagem fonte)

im = Image.open(FONTE).convert("RGBA")
mascara = Image.new("L", im.size, 0)
d = ImageDraw.Draw(mascara)
for cx, cy, rx, ry in OLHOS:
    d.ellipse((cx - rx, cy - ry, cx + rx, cy + ry), fill=255)
mascara = mascara.filter(ImageFilter.GaussianBlur(1))
branco = Image.new("RGBA", im.size, (250, 248, 246, 255))
im.paste(branco, (0, 0), mascara)
sara = im.crop(RECORTE)
# Sobra da logo (vermelho) no canto de baixo, à esquerda
sara.paste((0, 0, 0, 0), (0, 470, 24, sara.height))
sara.save(SAIDA, optimize=True)

w, h = sara.size
print(f"{w}x{h}")
for cx, cy, rx, ry in OLHOS:
    x, y = cx - RECORTE[0], cy - RECORTE[1]
    print(f"left:{(x - rx) / w * 100:.2f}%; top:{(y - ry) / h * 100:.2f}%; width:{2 * rx / w * 100:.2f}%; height:{2 * ry / h * 100:.2f}%;")
