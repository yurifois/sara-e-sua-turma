"""Monta a planilha-modelo (para importar no Google Sheets) a partir dos CSVs extraídos
e baixa as imagens atuais do Wix como reserva.

Uso: python -I montar_planilha.py <pasta_conteudo>
"""
import csv, json, sys, urllib.request
from pathlib import Path
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.worksheet.datavalidation import DataValidation

C = Path(sys.argv[1])
AMARELO = PatternFill("solid", fgColor="FFF2B3")
VERMELHO = PatternFill("solid", fgColor="E8333A")
CINZA = PatternFill("solid", fgColor="EEEEEE")

# coluna -> (largura, explicação mostrada na linha 2)
ABAS = {
    "livros": {
        "id": (22, "Não mude depois de publicado. Vira o endereço: /livros/id"),
        "titulo": (34, "Título do livro"),
        "resumo": (70, "Resumo que aparece na página do livro"),
        "personagens": (28, "ids dos personagens, separados por vírgula (ex.: sara, lia)"),
        "faixa_etaria": (14, "ex.: 3 a 6 anos"),
        "temas": (28, "separados por vírgula (ex.: inclusão, amizade)"),
        "link_compra": (40, "Link do botão Comprar"),
        "arquivo_capa": (30, "Nome do arquivo na pasta Drive > capas"),
        "ordem": (8, "Número: menor aparece primeiro"),
        "publicado": (11, "sim / não"),
    },
    "personagens": {
        "id": (22, "Não mude depois de publicado. Vira o endereço: /personagens/id"),
        "nome": (24, "Nome exibido"),
        "historia": (70, "Texto sobre o personagem"),
        "arquivo_imagem": (30, "Nome do arquivo na pasta Drive > personagens"),
        "ordem": (8, "Número: menor aparece primeiro"),
        "publicado": (11, "sim / não"),
    },
    "midia": {
        "titulo": (60, "Título da matéria ou programa"),
        "veiculo": (26, "Ex.: Correio Braziliense, TV Globo"),
        "ano": (8, "Ex.: 2017"),
        "tipo": (12, "materia / video / tv"),
        "url": (50, "Link da matéria"),
        "destaque": (10, "sim = aparece em destaque no topo"),
        "publicado": (11, "sim / não"),
    },
    "videos": {
        "titulo": (44, "Título do vídeo"),
        "youtube_id": (16, "O código depois de youtu.be/ (11 caracteres)"),
        "categoria": (12, "historia / clipe"),
        "ordem": (8, "Número: menor aparece primeiro"),
        "publicado": (11, "sim / não"),
    },
}

LEIA_ME = [
    "COMO ATUALIZAR O SITE",
    "",
    "1. Cada aba é uma seção do site: livros, personagens, midia, videos, textos.",
    "2. Para incluir algo, escreva numa linha nova. Para tirar do site sem apagar, mude 'publicado' para não.",
    "3. Imagens: coloque o arquivo na pasta do Drive (capas/ ou personagens/) e escreva o nome exato do arquivo na coluna.",
    "4. Não mude a coluna 'id' de algo que já está no ar: ela é o endereço da página.",
    "5. Não renomeie nem mude a ordem das colunas da linha 1.",
    "6. A linha 2 de cada aba é só explicação: não apague.",
    "7. Células amarelas = conferir (vieram do site antigo com algo faltando).",
    "8. Quando terminar, use o menu Sara e Sua Turma > Publicar site. Em uns 2 minutos o site está atualizado.",
    "   Se algo estiver errado (ex.: imagem que não existe), o site antigo continua no ar e você recebe um aviso.",
]


def ler(nome):
    with open(C / nome, encoding="utf-8-sig") as f:
        return list(csv.DictReader(f))


def aba(wb, nome, cols, linhas):
    ws = wb.create_sheet(nome)
    for i, (col, (larg, ajuda)) in enumerate(cols.items(), 1):
        h = ws.cell(1, i, col); h.font = Font(bold=True, color="FFFFFF"); h.fill = VERMELHO
        a = ws.cell(2, i, ajuda); a.font = Font(italic=True, color="777777", size=9); a.fill = CINZA
        a.alignment = Alignment(wrap_text=True, vertical="top")
        ws.column_dimensions[h.column_letter].width = larg
    for r, linha in enumerate(linhas, 3):
        for i, col in enumerate(cols, 1):
            v = linha.get(col, "")
            if col == "ordem" and str(v).isdigit(): v = int(v)
            c = ws.cell(r, i, v); c.alignment = Alignment(wrap_text=True, vertical="top")
            if isinstance(v, str) and v.startswith("REVISAR") or v == "Vídeo indisponível":
                c.fill = AMARELO
    ws.freeze_panes = "B3"
    if "publicado" in cols:
        col = list(cols).index("publicado") + 1
        dv = DataValidation(type="list", formula1='"sim,não"', allow_blank=False)
        ws.add_data_validation(dv)
        letra = ws.cell(1, col).column_letter
        dv.add(f"{letra}3:{letra}500")
    return ws


wb = Workbook(); ws = wb.active; ws.title = "LEIA-ME"
for i, t in enumerate(LEIA_ME, 1):
    c = ws.cell(i, 1, t)
    if i == 1: c.font = Font(bold=True, size=14, color="E8333A")
ws.column_dimensions["A"].width = 110

aba(wb, "livros", ABAS["livros"], ler("livros.csv"))
aba(wb, "personagens", ABAS["personagens"], ler("personagens.csv"))
aba(wb, "midia", ABAS["midia"], ler("midia.csv"))
aba(wb, "videos", ABAS["videos"], ler("videos.csv"))

textos = json.loads((C / "textos.json").read_text(encoding="utf-8"))
wt = wb.create_sheet("textos")
for i, h in enumerate(["chave", "texto"], 1):
    c = wt.cell(1, i, h); c.font = Font(bold=True, color="FFFFFF"); c.fill = VERMELHO
fixos = [("home_chamada", "Sara e Sua Turma: livros infantis sobre diversidade, inclusão e respeito. REVISAR"),
         ("autora_bio", textos.get("a-autora", "")),
         ("colecao_historia", textos.get("colecao", "")),
         ("contato_email", "REVISAR: e-mail que recebe as mensagens"),
         ("loja_url", "https://loja.umlivro.com.br/busca?fq=H:6489"),
         ("instagram", "https://www.instagram.com/saraeturma/"),
         ("facebook", "https://www.facebook.com/saraesuaturma/"),
         ("youtube", "https://www.youtube.com/channel/UCEdizMxL0baOiA_3wck6nNA")]
for r, (k, v) in enumerate(fixos, 2):
    wt.cell(r, 1, k)
    c = wt.cell(r, 2, v); c.alignment = Alignment(wrap_text=True, vertical="top")
    if "REVISAR" in v: c.fill = AMARELO
wt.column_dimensions["A"].width = 20; wt.column_dimensions["B"].width = 110

out = C / "planilha-modelo-sara-e-sua-turma.xlsx"
wb.save(out); print("salvo:", out)

# Imagens atuais do Wix (reserva até chegarem os originais)
for csvn, pasta, col_arq, col_url in [("livros.csv", "capas", "arquivo_capa", "capa_wix"),
                                       ("personagens.csv", "personagens", "arquivo_imagem", "imagem_wix")]:
    d = C / "drive" / pasta; d.mkdir(parents=True, exist_ok=True)
    n = 0
    for l in ler(csvn):
        url, arq = l[col_url], l[col_arq]
        if not url or not arq or arq.startswith(".") or (d / arq).exists(): continue
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        (d / arq).write_bytes(urllib.request.urlopen(req, timeout=30).read()); n += 1
    print(pasta, "baixadas:", n)
