# Levantamento do site atual (saraeturma.com.br, Wix)

Data: 17/12/2026. Os dados brutos estão em `raw/`, extraídos por `scripts/extrair_wix.py`.

## O que é

**Sara e Sua Turma** é uma coleção de livros infantis da autora **Gisele Gama**. Ela é professora, tem
mestrado pela PUC-Rio e doutorado e pós-doutorado pela UFRJ, e fez consultorias para o INEP, a UNESCO e a OCDE.
A protagonista, Sara, é uma menina negra. Os livros tratam de diversidade, inclusão (síndrome de Down,
deficiência auditiva), adoção, perda de alguém querido, racismo na escola e meio ambiente. A coleção virou
desenho animado e clipes musicais. A venda acontece fora do site, na loja.umlivro.com.br.

## Inventário

| Seção | Quantidade | Arquivo |
|---|---|---|
| Livros (título + resumo + capa) | 25 | `conteudo/livros.csv`, capas em `conteudo/drive/capas/` |
| Personagens (nome + história + ilustração) | 23, cada um com página própria | `conteudo/personagens.csv`, imagens em `conteudo/drive/personagens/` |
| Matérias e aparições na mídia | 61 links | `conteudo/midia.csv` |
| Vídeos no YouTube | 29 (16 histórias + 13 clipes) | `conteudo/videos.csv` |
| Textos fixos (Coleção, A Autora) | 2 | `conteudo/textos.json` |
| Redes | Instagram, Facebook, YouTube | aba `textos` da planilha |

## Para o dono conferir (amarelo na planilha)

- **1 livro sem título** no site antigo. O resumo começa com "Quando a professora de Sara propõe a escolha
  de um representante...".
- **1 vídeo marcado como "Vídeo indisponível"** (`FaFQu2thrVA`): decidir se sai do site.
- **1 matéria sem título** (o link do YouTube `EYcCiMR0AS8`).
- **Mídia:** as colunas `ano` e `tipo` estão vazias ou foram deduzidas. A coluna `veiculo` traz só o domínio
  do site e pode virar o nome do veículo (ex.: `correiobraziliense.com.br` vira "Correio Braziliense").
- **Livros:** as colunas `personagens`, `faixa_etaria` e `temas` estão vazias. Com elas preenchidas, o site
  filtra livros por tema e mostra "em quais livros este personagem aparece".
- **Imagens:** as do Wix são de baixa resolução (capas em 300 a 600 px). O dono tem os originais, que devem
  substituí-las.
- **Um link de mídia aponta para o domínio antigo** `saraesuaturma.com.br/prova-brasil...`: verificar se
  ainda funciona.

## Problemas do site atual

1. **A home não explica nada:** uma ilustração com links soltos em volta e nenhuma frase dizendo o que é a coleção.
2. **Mídia e Vídeos são listas cruas de links**, e são justamente a maior prova de credibilidade (Encontro,
   Record, Veja, Correio, EBC).
3. **Coleção e A Autora repetem a mesma história** em dois blocos longos de texto.
4. **Não há botão "Comprar" em cada livro**, só um link geral para a loja.
5. **Personagens:** a página tem um layout bagunçado e os textos ficam escondidos em 23 páginas soltas.
6. **Erro de digitação na página da personagem Belinha:** "Aspenger" deveria ser "Asperger".
7. **Rodapé de 2020**, com crédito ao Wix.
