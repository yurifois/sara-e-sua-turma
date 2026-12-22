# Ligar o site ao Drive

Uma vez só. A conta Google que instala precisa ler todas as pastas do site.

1. **Pastas**: a compartilhada da cliente e uma segunda, com `Parceiros`, `Press kit`, `Autora`, `Textos do site`
   e `Cadastros do site` (esta com uma planilha vazia dentro).
2. **Senha de ligação**: gere uma longa e aleatória. Ela vai só para a Vercel; o Google guarda o SHA-256 dela.
3. **Vercel** (Production, Sensitive): `DRIVE_SEGREDO` (a senha) e `DEPLOY_HOOK` (`vercel deploy-hooks create drive --git-branch main`).
4. **Apps Script** (script.google.com/create): cole `Drive.gs`; em Configurações, mostre o manifesto e cole `appsscript.json`.
5. **Propriedades do script**: `RAIZ_ID` (códigos das duas pastas, separados por vírgula), `PLANILHA_ID`,
   `EMAIL_CONTATO` e `SEGREDO_HASH` (SHA-256 da senha, em hexadecimal minúsculo).
6. Rode `instalar` e autorize. Ela cria as abas da planilha e os dois relógios.
7. **Implantar > Nova implantação > App da Web**: executar como "Eu", acesso "Qualquer pessoa".
   O endereço `/exec` vai para a Vercel como `PUBLIC_DRIVE_API`.
8. Publique de novo. O registro mostra `Drive: N arquivos na pasta`, e o site entrega sozinho o `DEPLOY_HOOK` ao Google.

O repositório é público: nunca grave nele a senha, o gancho ou os códigos das pastas.

- Mudou `Drive.gs`? Implantar > Gerenciar implantações > editar > Nova versão (o endereço continua o mesmo).
- Teste sem tocar no Google: `cd site && node scripts/testar-drive.mjs`.
- Trocar de conta: refaça os passos 4 a 8 na conta nova e apague a implantação antiga.
- Gmail comum manda cerca de 100 e-mails por dia. Passou disso, o pedido fica só na planilha.
