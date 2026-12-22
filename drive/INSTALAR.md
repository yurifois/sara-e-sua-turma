# Ligar o site ao Drive

Uma vez só, uns 10 minutos. Faça com a conta Google que vai ficar dona disso: de preferência a da
equipe (dona da pasta). Se for outra, ela precisa ter acesso de leitura à pasta compartilhada.

1. **Vercel**: projeto `sara-e-sua-turma` > Settings > Git > Deploy Hooks. Crie um para `main` e copie o endereço.
2. **Apps Script** (script.google.com > Novo projeto): cole `Drive.gs`; em Configurações, marque
   "Mostrar o arquivo de manifesto" e cole `appsscript.json`.
3. Configurações do projeto > **Propriedades do script**:
   - `RAIZ_ID`: o código no fim do endereço da pasta compartilhada
   - `DEPLOY_HOOK`: o endereço do passo 1
   - `EMAIL_CONTATO`: quem recebe os pedidos das escolas
4. Rode a função `instalar` e autorize. Ela cria a planilha de cadastros, as chaves e o relógio de 10 minutos.
5. **Implantar > Nova implantação > App da Web**: executar como "Eu", acesso "Qualquer pessoa". Copie o endereço `/exec`.
6. **Vercel** > Settings > Environment Variables (Production):
   - `PUBLIC_DRIVE_API`: o endereço `/exec`
   - `DRIVE_SEGREDO`: a propriedade `SEGREDO` que o passo 4 criou (marque como Sensitive)
7. Publique de novo. O registro da montagem mostra `Drive: N arquivos na pasta`.

O repositório é público: nunca grave nele o `SEGREDO`, o `DEPLOY_HOOK` ou o código da pasta.

- Mudou `Drive.gs`? Implantar > Gerenciar implantações > editar > Nova versão (o endereço continua o mesmo).
- Teste sem tocar no Google: `cd site && node scripts/testar-drive.mjs`.
- Trocar de dono: refaça os passos 2 a 6 na conta nova e apague a implantação antiga.
- Limites: Gmail comum manda 100 e-mails por dia. Passou disso, o pedido fica só na planilha.
