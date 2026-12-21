# Sara e Sua Turma: plano do site educativo (v2)

21/12/2026. Substitui a visão de "site vitrine com 1 página" do PLANO.md.

## O que mudou no entendimento
- O site é **educativo**, não loja. A venda continua só como link para a loja Um Livro.
- Duas portas: **Alunos** (crianças) e **Professores** (adultos). A cara principal é infantil.
- **Sara** (figura central) e **a mãe dela** são as guias e apresentam as seções.
- Depois vira aplicativo, com chaves e tarefas para as crianças. Agora o orçamento é baixo: primeiro o site.

## Identidade (do esboço do dono)
- Cores: azul-noite `#1B1250` (texto e fundos fortes), amarelo `#FFDE0A`, roxo `#7429F5`, rosa `#FF4B9E`,
  azul `#19B5FE`, creme `#FFF8DC` (fundo). Verde `#2FDB72`, laranja `#FF8A1F` e vermelho `#E3202C` só em detalhes.
- Fontes: **Grandstander** (títulos, arredondada e infantil) e **Figtree** (texto).
- Sem vídeo de abertura. Uma ideia por seção, frases curtas.

## Mapa do site
| Página | Para quem | O que tem |
|---|---|---|
| `/` Início | todos | Sara e a mãe recebem e mandam para Alunos ou Professores |
| `/alunos` | crianças | atalhos grandes: livros, TV, turma, jogos (em breve) |
| `/livros` e `/livros/[livro]` | crianças e pais | os ~55 livros em português; cada um com resumo e botão para o produto certo na loja; traduções (ES, EN, FR, DE) listadas na página do livro |
| `/tv` | crianças | a TV da Sara tocando o canal |
| `/turma` e `/turma/[personagem]` | crianças | os 20+ personagens, um por página |
| `/professores` | educadores | vídeo da Gisele, cartilha, cadernos de atividades por livro, projetos para escolas e redes |
| `/projetos` | redes de ensino | projetos do IBAD e pedido de orçamento |
| `/autora` | todos | Gisele Gama |
| `/na-midia` | todos | matérias e TV |
| `/contato` | todos | contato@saraeturma.com.br e redes (YouTube, Instagram, Facebook, TikTok, Spotify) |

## Início: de 12 seções para 6
1. **Boas-vindas**: Sara grande no centro, a turma em volta, logo. Dois botões enormes: **Sou aluno** e **Sou professor**.
2. **TV da Sara**: a TV já tocando o canal (sem som até a criança tocar).
3. **A coleção**: alguns livros em destaque e "ver todos".
4. **Conheça a turma**: poucos personagens grandes, "ver todos" leva à página da turma.
5. **Para professores** (a mãe da Sara apresenta): cartilha, cadernos, projetos. Um bloco só.
6. **Confiança**: 5 milhões de livros, mais de 50 títulos, MEC e FENEP, Sara na mídia em uma faixa.

Rodapé: redes, contato, autora, IBAD. Fica de fora da Início: vídeo institucional, aplicativos, projetos repetidos,
cartões de contato.

## TV do canal (sem chave de API)
- O YouTube mantém sozinho uma lista com todos os vídeos do canal (`UUEdizMxL0baOiA_3wck6nNA`).
- O player oficial do YouTube toca essa lista em **ordem aleatória** e em sequência, sem repetir até acabar.
- Vídeo novo no canal entra na TV sozinho, sem publicar o site de novo.
- Abaixo da TV, os vídeos para escolher (lista montada pelo feed RSS do canal). A criança toca e muda o canal.
- O navegador só deixa começar tocando **sem som**: aparece um botão grande "Ligar o som".

## Livros e loja
- A loja Um Livro tem catálogo público: 87 livros (cerca de 55 em português), cada um com **link direto** e capa.
  Copiado em `conteudo/loja-umlivro.json`.
- Dos 25 livros do site antigo, 18 casam pelo título com a loja; os outros 7 não aparecem na lista da coleção
  (conferir com o dono se ainda são vendidos).
- O site lê esse catálogo na hora de montar: livro novo na loja aparece no site na próxima publicação.

## Sistema que se atualiza sozinho (fase 2, quando houver orçamento)
| O que muda | Como o site fica sabendo | Custo |
|---|---|---|
| Vídeo novo no YouTube | TV: na hora, pela lista do canal. Lista de vídeos: feed RSS lido a cada publicação | zero |
| Livro novo na loja | catálogo da loja lido a cada publicação | zero |
| Arquivo novo numa pasta do Drive (personagem, material de professor) | Apps Script confere as pastas a cada 15 min; se algo mudou, chama o endereço de publicação da Vercel | zero |
| Texto, link, ocultar algo | painel do dono (Apps Script) e botão Publicar | zero |
| Rede de segurança | publicação automática uma vez por dia | zero |

O Drive não avisa sozinho quando entra um arquivo numa pasta; por isso a conferência a cada 15 minutos.
Para o dono, o efeito é o mesmo: soltou na pasta, em até uns 20 minutos está no site. Sem servidor, sem banco de dados.

## Ordem de construção
1. Base: cores, fontes, cabeçalho, rodapé, Sara e a mãe como guias.
2. Início (6 seções) e a TV.
3. Livros ligados à loja (catálogo real).
4. Turma em páginas próprias.
5. Professores, projetos, autora, na mídia, contato.
6. Publicar na Vercel e revisar no celular.

## Pendências do dono
- Acesso ao Drive com as artes (Sara, mãe, turma em alta resolução, fundo transparente).
- Material de professores (cartilha, cadernos, vídeo da Gisele).
- Os 7 livros do site antigo que não estão na loja: ainda existem?
- Fotos dos projetos e documentos do MEC, FENEP e Sicoaching.
