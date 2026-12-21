# Design system: Sara e Sua Turma (v2, "livro aberto")

**Objetivo:** quem entra são pais, professores e escolas. O site venceu quando a pessoa abre um livro
e clica em Comprar, ou quando uma escola chama a autora para um evento.
**Dose de efeitos:** média/alta. É uma marca infantil e a experiência faz parte do produto, mas o botão
Comprar fica sempre visível no topo.

## Cores
| Token | Hex | Uso |
|---|---|---|
| `--sol` | `#FFC93C` | Amarelo do letreiro. Fundo do hero e dos vídeos |
| `--papel` | `#FFF4DC` | Fundo de leitura (livros, turma) |
| `--tinta` | `#1D1033` | Texto e seções escuras (autora, mídia, rodapé) |
| `--vermelho` | `#E8333A` | Vermelho do letreiro. Botão principal, números, destaque |
| `--roxo` | `#8E3FD0` | Roxo da blusa da Sara. Só em detalhes (balões, sublinhados) |

O fundo da página muda de cor conforme a pessoa rola: sol, papel, tinta, sol, vermelho.

## Tipografia
- Títulos: **Bricolage Grotesque** variável, peso 800, títulos de 8 a 14vw, espaçamento entre letras -0.04em.
- Texto: **Figtree** variável, 400 e 600, 18 px.

## Forma
- Cantos de 20 a 28 px nos cartões, 999 px nos botões.
- Sombra "de papel": `0 18px 40px -18px rgba(29,16,51,.45)`.
- Leve inclinação (de -3° a 3°) em capas e faixas: o site parece montado à mão, como um livro infantil.

## Motivo
O **ponto de interrogação**: o cabelo da Sara, "a menina que gostava de saber". Os pontos de interrogação
flutuam no hero e reagem ao mouse.

## Movimento
- Entradas de 600 a 900 ms, `cubic-bezier(.2,.8,.2,1)`, com 70 ms entre elementos irmãos.
- Salto dos personagens: `cubic-bezier(.34,1.56,.64,1)`.
- Com `prefers-reduced-motion` ligado, tudo fica parado e visível.
