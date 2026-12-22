import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://www.saraeturma.com.br",
  redirects: { "/alunos": "/criancas" },
  trailingSlash: "ignore",
  devToolbar: { enabled: false },
});
