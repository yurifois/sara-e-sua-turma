# Plano: novo site Sara e Sua Turma, alimentado pelo Google Drive

Objetivo: sair do Wix e ter um site bonito, rápido e bem posicionado no Google, que o próprio dono
atualiza por uma planilha, **sem custo mensal** (o único custo é o domínio por ano).

## Decisões já tomadas

| Tema | Decisão | Por quê |
|---|---|---|
| Fonte do conteúdo | Uma planilha Google Sheets (abas livros, personagens, midia, videos, textos) + uma pasta do Drive (`capas/`, `personagens/`) | O dono já sabe usar e não precisa pagar banco de dados |
| Como o site lê o Drive | **Na montagem do site, não a cada visita.** A planilha é publicada como CSV; as imagens são baixadas e otimizadas (WebP) na montagem | O Google indexa as páginas; o site não depende do Drive estar no ar nem bate no limite da API; não há chave exposta |
| Publicar uma mudança | Menu **"Sara e Sua Turma > Publicar site"** dentro da planilha (Apps Script) chama o deploy hook. Também há uma remontagem automática diária de reserva | O dono vê a mudança em uns 2 minutos, sem custo |
| Erro na planilha | A montagem confere a planilha. Se falta uma imagem ou um campo obrigatório, ela para, avisa o dono por e-mail e o site antigo continua no ar | Um erro de digitação não derruba o site |
| Histórico | O CSV lido em cada montagem é guardado no git | Permite desfazer mudanças, o que o Sheets não faz direito |
| Tecnologia | **Astro** (site estático) | Gera HTML puro, rápido e fácil de indexar |
| Hospedagem | **Cloudflare Pages** (grátis, 500 montagens por mês) | Também gerencia o DNS e os redirecionamentos |
| Comprar | Um botão em cada livro que leva à loja (link geral hoje; um link por livro se existir) | Resposta do cliente: só redirecionar |
| Identidade | Pode ser modernizada; o dono tem os arquivos originais | Resposta do cliente |
| Contato | Link de e-mail ou Formspree (grátis) quando o e-mail for definido | Sem servidor |

## Mapa do site novo

Menu: **Livros · Personagens · A Autora · Na Mídia · Vídeos · Contato** e o botão **Comprar** em destaque.

| Página | Conteúdo |
|---|---|
| `/` Home | A Sara em destaque com uma frase sobre a coleção, livros em destaque, uma faixa "visto em" (Encontro, Record, Veja...), personagens, um vídeo |
| `/livros` | Grade de capas com filtro por tema e idade |
| `/livros/[id]` | Capa grande, resumo, personagens que aparecem no livro, botão Comprar |
| `/personagens` | Grade com as ilustrações |
| `/personagens/[id]` | Ilustração, história do personagem, livros em que aparece |
| `/a-autora` | Biografia, com a história da coleção junto (seção `#colecao`) |
| `/na-midia` | Cards por ano e veículo, com os destaques no topo |
| `/videos` | Duas abas, Histórias e Clipes; o vídeo só carrega ao clicar |
| `/contato` | E-mail, redes sociais, vendas para outros países |

Os 30 endereços antigos do Wix redirecionam para os novos (`conteudo/_redirects`), para não perder a
posição no Google nem os links das matérias.

## Fases

### Fase 1: levantamento (feito)
- [x] Extrair todo o conteúdo do Wix: `conteudo/*.csv` e `conteudo/textos.json`
- [x] Planilha-modelo já preenchida: `conteudo/planilha-modelo-sara-e-sua-turma.xlsx`
- [x] Imagens atuais de reserva: `conteudo/drive/`
- [x] Mapa de redirecionamentos: `conteudo/_redirects`

### Fase 2: protótipo visual (para aprovar com o dono)
1. Montar a nova identidade a partir dos arquivos originais: paleta, tipografia e o lettering vetorizado.
2. Montar a Home e a página de um livro em Astro, lendo os CSVs locais.
3. Mostrar ao dono e ajustar. Critério de aceite: ele aprova o visual da Home e da página do livro.

### Fase 3: ligar ao Drive
1. O dono importa a planilha-modelo no Google Sheets (Arquivo > Importar), revisa as células amarelas e
   publica as abas como CSV (Arquivo > Compartilhar > Publicar na web).
2. O dono cria a pasta do Drive com `capas/` e `personagens/`, coloca os originais e compartilha a pasta
   como "qualquer pessoa com o link".
3. Script de montagem: lê os CSVs, confere os campos obrigatórios e se os arquivos de imagem existem,
   baixa e converte as imagens e gera o site. Se encontrar erro, gera um relatório legível e para.
4. Apps Script na planilha com o menu "Publicar site", que chama o deploy hook da Cloudflare.
5. Critério de aceite: o dono muda um resumo, clica em Publicar e vê a mudança no ar em menos de 5 minutos.

### Fase 4: páginas restantes e lançamento
1. Páginas de Personagens, A Autora, Na Mídia, Vídeos e Contato.
2. SEO: título e descrição de cada página, imagem de compartilhamento (Open Graph), sitemap e dados
   estruturados de livro (schema.org/Book).
3. Acessibilidade e celular: textos alternativos nas imagens, contraste e teste no celular.
4. **Migração do domínio:** apontar o DNS para a Cloudflare, aplicar os `_redirects`, testar os endereços
   antigos e só então cancelar o Wix.

## Riscos

| Risco | Como evitar |
|---|---|
| Perder a posição no Google na troca | Redirecionamentos 301 de todos os 30 endereços antigos; enviar o sitemap novo ao Google Search Console |
| Domínio preso ao Wix | Confirmar com o dono onde o domínio está registrado (Registro.br?) e se o plano do Wix tem fidelidade |
| CSV publicado demora uns 5 minutos para refletir uma edição | Avisar o dono: "salvar" não é "publicar na hora". O botão Publicar espera alguns minutos antes de montar |
| Pasta do Drive pública | Só material que já é público (capas e ilustrações) |
| Planilha editada por engano | Histórico no git e histórico de versões do Sheets |

## Em aberto
- E-mail que recebe as mensagens do Contato.
- Se cada livro tem um link próprio na loja (por enquanto, todos vão para a busca da coleção).
- Onde o domínio está registrado.
