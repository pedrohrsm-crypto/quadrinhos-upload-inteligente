import { defineConfig, devices } from "@playwright/test";
const PORT = Number(process.env.PORT ?? 3100);
/** Porta do servidor em modo demonstração somente leitura (issue #28), usado só por `demo.spec.ts`. */
const PORTA_DEMO = Number(process.env.PORTA_DEMO ?? 3101);

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "off",
  },
  projects: [
    { name: "chromium", testIgnore: /demo\.spec\.ts/, use: { ...devices["Desktop Chrome"] } },
    {
      name: "demo",
      testMatch: /demo\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], baseURL: `http://127.0.0.1:${PORTA_DEMO}` },
    },
  ],
  // Os servidores sobem em sequência (o segundo build só começa depois que o primeiro responde).
  webServer: [
    {
      // Dados de demonstração para as suítes comuns: banco e armazenamento limpos, seed, build e servidor.
      command: `rm -rf ./.e2e-data && npm run seed && npm run build && npm run start -- -p ${PORT}`,
      url: `http://127.0.0.1:${PORT}`,
      reuseExistingServer: !process.env.CI,
      timeout: 240_000,
      env: { DATA_DIR: "./.e2e-data" },
    },
    {
      // Demonstração somente leitura: `build:demo` com DEMO_SOMENTE_LEITURA=1 numa pasta de build própria, e o servidor
      // de propósito SEM a variável (o pior caso da hospedagem: falha fechado pelo valor congelado no build)
      // e com um DATA_DIR que não existe.
      command: `npm run build:demo && env -u DEMO_SOMENTE_LEITURA npm run start -- -p ${PORTA_DEMO}`,
      url: `http://127.0.0.1:${PORTA_DEMO}`,
      reuseExistingServer: !process.env.CI,
      timeout: 240_000,
      env: { DEMO_SOMENTE_LEITURA: "1", NEXT_DIST_DIR: ".next-demo", DATA_DIR: "./.e2e-sem-dados" },
    },
  ],
});
