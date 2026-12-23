import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://www.saraesuaturma.com.br",
  redirects: { "/alunos": "/criancas" },
  trailingSlash: "ignore",
  devToolbar: { enabled: false },
});
