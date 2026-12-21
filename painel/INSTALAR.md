# Como instalar o painel do dono

Leva uns 30 minutos, uma vez só. Faça primeiro numa **conta Google de teste**. Depois de aprovado,
repita na conta do dono (ou transfira a planilha e a pasta para ele).

Ao final, o dono terá:
- um endereço do painel que só abre com a conta Google dele;
- uma planilha e uma pasta no Drive dele com todo o conteúdo do site;
- o botão "Publicar site", que atualiza o site em uns 2 minutos.

Custo mensal: zero (Google Apps Script, Google Drive e Cloudflare Pages no plano gratuito).

---

## 1. Planilha com o conteúdo atual
1. No Google Drive, clique em **Novo > Upload de arquivo** e envie
   `conteudo/planilha-modelo-sara-e-sua-turma.xlsx`.
2. Abra o arquivo e use **Arquivo > Salvar como Planilhas Google**.
3. Copie o **ID** da planilha: é o trecho do endereço entre `/d/` e `/edit`.
   Exemplo: `docs.google.com/spreadsheets/d/`**`1AbC...xyz`**`/edit`

## 2. O painel (Apps Script)
1. Na planilha, abra **Extensões > Apps Script**.
2. Apague o conteúdo de `Código.gs` e cole o conteúdo de `painel/Code.gs`.
3. Clique em **+ > HTML**, dê o nome `Painel` (sem `.html`) e cole o conteúdo de `painel/Painel.html`.
4. Em **Configurações do projeto** (engrenagem), marque **"Mostrar o arquivo de manifesto appsscript.json"**
   e cole nele o conteúdo de `painel/appsscript.json`.
5. Ainda em **Configurações do projeto > Propriedades do script**, adicione:

   | Propriedade | Valor |
   |---|---|
   | `PLANILHA_ID` | o ID copiado no passo 1 |
   | `LOJA_PADRAO` | `https://loja.umlivro.com.br/busca?fq=H:6489` |
   | `DEPLOY_HOOK` | (fica para o passo 4) |

6. Volte ao editor, escolha a função **`configurar`** e clique em **Executar**. O Google vai pedir
   permissão para a planilha e o Drive: é a própria conta autorizando o próprio script.
   Ao terminar, o registro mostra o endereço da pasta **"Sara e Sua Turma: imagens do site"**.

> O `configurar` deixa a planilha e a pasta de imagens **visíveis para quem tiver o link**, porque
> o site precisa lê-las para se montar. Ninguém consegue editar. Coloque ali só conteúdo público
> (capas, ilustrações, textos do site).

## 3. Imagens que já existem
1. Abra a pasta criada no passo 2.6. Dentro dela há `capas` e `personagens`.
2. Arraste para elas o conteúdo de `conteudo/drive/capas` e `conteudo/drive/personagens`
   (ou, melhor, os arquivos originais em alta resolução, **com os mesmos nomes**).
3. No Apps Script, execute a função **`vincularImagens`**. Ela liga cada imagem à linha da planilha.

## 4. Site no ar (Cloudflare Pages)
1. Suba a pasta `site/` para um repositório no GitHub (privado serve).
2. No Cloudflare: **Workers & Pages > Create > Pages > Connect to Git** e escolha o repositório.
   - Build command: `npm run build`
   - Build output directory: `dist`
   - Variável de ambiente: `PLANILHA_ID` = o ID do passo 1
   - Variável de ambiente: `NODE_VERSION` = `22`
3. Depois do primeiro deploy: **Settings > Builds > Deploy hooks > Add deploy hook**. Copie o endereço.
4. No Apps Script, cole esse endereço na propriedade **`DEPLOY_HOOK`**.
5. Para atualizar sozinho uma vez por dia (reserva, caso alguém esqueça de publicar): no Apps Script,
   **Acionadores > Adicionar acionador**, função `publicar`, baseado em tempo, diário.

## 5. Publicar o painel
1. No Apps Script, **Implantar > Nova implantação > Tipo: App da Web**.
2. "Executar como": **Usuário que acessa o app da Web**.
   "Quem pode acessar": **Qualquer pessoa com Conta do Google**.
   Isso não abre o conteúdo para todos: o painel roda com a conta de quem o abre, e só
   consegue ler e gravar quem é editor da planilha. Os outros veem a tela "Sem acesso ao painel".
3. Copie o endereço que termina em `/exec`. Esse é o painel. Salve nos favoritos do dono e,
   no celular, use "Adicionar à tela inicial".
4. Abra o painel, vá na aba **Administradores** e inclua o e-mail do dono.

## 6. Administradores
- Na aba **Administradores** do painel, qualquer administrador inclui ou tira e-mails
  (o dono, a mãe dele, quem ele quiser). Precisa ser uma conta Google.
- Incluir alguém = torná-lo editor da planilha e da pasta de imagens. O Google manda um
  e-mail avisando a pessoa.
- Na primeira vez que a pessoa abre o painel, o Google pede para ela autorizar. É normal.
- Ninguém consegue tirar o dono da planilha nem tirar a si mesmo (para ninguém se trancar fora).
- Como a planilha guarda o código do painel, os administradores também conseguem ver esse
  código e o endereço do deploy hook. Por isso, inclua só pessoas de confiança.
- Imagens enviadas por um administrador ficam na conta dele. Se alguém sair, transfira antes
  os arquivos dessa pessoa na pasta de imagens para o dono (no Drive: Compartilhar > Transferir propriedade).

> **Ao mudar o código do painel** depois, use **Implantar > Gerenciar implantações > Editar >
> Nova versão**, para o endereço continuar o mesmo.

---

## Como o dono usa
1. Abre o painel (já está logado na conta Google).
2. Escolhe a seção: Livros, Vídeos, Na mídia ou Personagens.
3. **Adicionar** ou **Editar**: preenche, envia a imagem, salva.
4. **Esconder**: tira do site sem apagar. **Mostrar** traz de volta.
5. **Publicar site**: em uns 2 minutos o site está atualizado.

Se algo der errado na montagem (uma imagem que não abre, por exemplo), o site que está no ar
continua como estava, e a Cloudflare mostra o erro em **Deployments**.

## Testar sem a conta Google
Rode o site em modo de desenvolvimento (`npm run dev` na pasta `site`) e abra
`http://localhost:4321/painel-demo/index.html`. É o mesmo painel com o conteúdo atual, mas nada é salvo.
